import { createHash } from 'node:crypto';
import { isWorkspaceId, PRIMARY_WORKSPACE } from './merchantWorkspace.js';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const rosterKey = (email) => createHash('sha256').update(email).digest('hex');

export function createMerchantOnboarding({ firestore, HttpError, adminMail }) {
  const configuredAdmin = normalizeEmail(adminMail);
  const roster = firestore.collection('merchant_roster');

  function googleEmail(decoded, user) {
    const email = normalizeEmail(user.email);
    const googleIds = decoded.firebase?.identities?.['google.com'] ?? [];
    const googleIdentity = user.providerData?.some((provider) => provider.providerId === 'google.com' &&
      googleIds.includes(provider.uid) && normalizeEmail(provider.email) === email);
    if (decoded.firebase?.sign_in_provider !== 'google.com' || decoded.email_verified !== true ||
        !user.emailVerified || user.disabled || !googleIdentity || normalizeEmail(decoded.email) !== email || !email) {
      throw new HttpError(403, 'Sign in with a verified Google account.');
    }
    return email;
  }

  async function authorize(role, decoded, user, bind = false) {
    const email = googleEmail(decoded, user);
    if (role === 'platform-admin') {
      if (!configuredAdmin || !emailPattern.test(configuredAdmin)) throw new HttpError(503, 'Admin sign-in is not configured.');
      if (email !== configuredAdmin) throw new HttpError(403, 'This Google account is not authorized for Admin sign-in.');
      return { role, workspace: null };
    }
    if (role !== 'merchant') throw new HttpError(400, 'Select Admin or Merchant before signing in.');
    if (email === configuredAdmin || !isWorkspaceId(user.uid) || user.uid === PRIMARY_WORKSPACE) {
      throw new HttpError(403, 'This Google account is not authorized for Merchant sign-in.');
    }
    const ref = roster.doc(rosterKey(email));
    const validate = (record) => {
      if (!record || record.email !== email || (record.firebase_uid && record.firebase_uid !== user.uid)) {
        throw new HttpError(403, 'Your Google account has not been approved for Merchant sign-in.');
      }
      if (record.suspended) throw new HttpError(403, 'Merchant access has been suspended.');
      return record;
    };
    const record = bind ? await firestore.runTransaction(async (transaction) => {
      const found = validate((await transaction.get(ref)).data());
      if (!found.firebase_uid) {
        await transaction.set(ref, { ...found, firebase_uid: user.uid, joined_at: new Date().toISOString() });
      }
      return found;
    }) : validate((await ref.get()).data());
    if (!bind && record.firebase_uid !== user.uid) throw new HttpError(403, 'Sign in again to connect your merchant account.');
    return { role: 'admin', workspace: user.uid, merchantRevision: record.session_revision ?? 0 };
  }

  const summary = (record) => ({
    id: rosterKey(record.email),
    name: record.name,
    email: record.email,
    status: record.suspended ? 'suspended' : record.firebase_uid ? 'active' : 'approved',
  });

  function mount(app, { requireAuth, requirePlatformAdmin }) {
    app.get('/api/platform/merchants', requireAuth, requirePlatformAdmin, async (_req, res) => {
      const snapshot = await roster.get();
      const merchants = snapshot.docs.map((doc) => summary(doc.data())).sort((a, b) => a.name.localeCompare(b.name));
      res.json({ merchants });
    });
    app.post('/api/platform/merchants', requireAuth, requirePlatformAdmin, async (req, res) => {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const email = normalizeEmail(req.body?.email);
      if (!name || name.length > 120 || email.length > 254 || !emailPattern.test(email)) {
        throw new HttpError(400, 'Enter a merchant name and valid Google account email.');
      }
      if (email === configuredAdmin) throw new HttpError(409, 'The Admin account cannot also be onboarded as a merchant.');
      const ref = roster.doc(rosterKey(email));
      const record = { name, email, approved_at: new Date().toISOString(), approved_by: req.auth.uid };
      await firestore.runTransaction(async (transaction) => {
        if ((await transaction.get(ref)).exists) throw new HttpError(409, 'This merchant email is already approved.');
        await transaction.set(ref, record);
      });
      res.status(201).json({ merchant: summary(record) });
    });
    app.patch('/api/platform/merchants/:id/access', requireAuth, requirePlatformAdmin, async (req, res) => {
      const suspended = req.body?.suspended;
      if (!/^[a-f0-9]{64}$/.test(req.params.id) || typeof suspended !== 'boolean') {
        throw new HttpError(400, 'Select a merchant and a valid access status.');
      }
      const ref = roster.doc(req.params.id);
      const merchant = await firestore.runTransaction(async (transaction) => {
        const record = (await transaction.get(ref)).data();
        if (!record) throw new HttpError(404, 'Merchant not found.');
        if (Boolean(record.suspended) === suspended) return record;
        const updated = {
          ...record, suspended, session_revision: (record.session_revision ?? 0) + 1,
          access_changed_at: new Date().toISOString(), access_changed_by: req.auth.uid,
        };
        await transaction.set(ref, updated);
        return updated;
      });
      res.json({ merchant: summary(merchant) });
    });
  }

  return { authorize, mount };
}
