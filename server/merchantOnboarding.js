import { createHash, randomUUID } from 'node:crypto';
import { isWorkspaceId, PRIMARY_WORKSPACE } from './merchantWorkspace.js';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const rosterKey = (email) => createHash('sha256').update(email).digest('hex');

export function createMerchantOnboarding({ firestore, HttpError, adminMail, getPrimaryMembership }) {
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

  async function authorize(role, decoded, user, bind = false, { native = false } = {}) {
    const email = googleEmail(decoded, user);
    if (role === 'platform-admin') {
      if (!configuredAdmin || !emailPattern.test(configuredAdmin)) throw new HttpError(503, 'Admin sign-in is not configured.');
      if (email !== configuredAdmin) throw new HttpError(403, 'This Google account is not authorized for Admin sign-in.');
      return { role, workspace: null };
    }
    if (role !== 'merchant') throw new HttpError(400, 'Select Admin or Merchant before signing in.');
    if (await getPrimaryMembership?.(user.uid)) {
      return { role: 'admin', workspace: PRIMARY_WORKSPACE, merchantRevision: 0 };
    }
    if (email === configuredAdmin || !isWorkspaceId(user.uid) || user.uid === PRIMARY_WORKSPACE) {
      throw new HttpError(403, 'This Google account is not authorized for Merchant sign-in.');
    }
    const ref = roster.doc(rosterKey(email));
    const validate = (record) => {
      if (!record || record.email !== email || (record.firebase_uid && record.firebase_uid !== user.uid)) {
        throw new HttpError(403, 'Your Google account has not been approved for Merchant sign-in.', 'MERCHANT_APPROVAL_REQUIRED');
      }
      if (record.suspended) throw new HttpError(403, 'Merchant access has been suspended.');
      if (record.requested_at && !record.approved_at) {
        throw new HttpError(403, 'Your request is awaiting Admin approval.', 'MERCHANT_REQUEST_PENDING');
      }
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
    const changedAt = Date.parse(record.access_changed_at);
    if (native && Number.isFinite(changedAt) &&
        (!Number.isFinite(decoded.auth_time) || decoded.auth_time < Math.ceil(changedAt / 1000))) {
      throw new HttpError(401, 'Your access changed. Sign in again.', 'NATIVE_SIGN_IN_REQUIRED');
    }
    return { role: 'admin', workspace: user.uid, merchantRevision: record.session_revision ?? 0 };
  }

  const summary = (record) => ({
    id: rosterKey(record.email),
    name: record.name,
    email: record.email,
    hasWorkspace: Boolean(record.firebase_uid),
    status: record.requested_at && !record.approved_at ? 'pending' :
      record.suspended ? 'suspended' : (record.firebase_uid || record.activated_at) ? 'active' : 'approved',
  });

  async function requestAccess(decoded, user) {
    const email = googleEmail(decoded, user);
    if (email === configuredAdmin || !isWorkspaceId(user.uid) || user.uid === PRIMARY_WORKSPACE) {
      throw new HttpError(403, 'This Google account cannot request Merchant access.');
    }
    const ref = roster.doc(rosterKey(email));
    return firestore.runTransaction(async (transaction) => {
      const existing = (await transaction.get(ref)).data();
      if (existing) return summary(existing);
      const name = String(user.displayName || email).trim().slice(0, 120);
      const record = { name, email, requested_at: new Date().toISOString() };
      await transaction.set(ref, record);
      return summary(record);
    });
  }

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
      const record = await firestore.runTransaction(async (transaction) => {
        const existing = (await transaction.get(ref)).data();
        if (existing && (!existing.requested_at || existing.approved_at)) {
          throw new HttpError(409, 'This merchant email is already approved.');
        }
        const approved = { ...existing, name, email, approved_at: new Date().toISOString(), approved_by: req.auth.uid };
        await transaction.set(ref, approved);
        return approved;
      });
      res.status(201).json({ merchant: summary(record) });
    });
    app.post('/api/platform/merchants/:id/activate', requireAuth, requirePlatformAdmin, async (req, res) => {
      if (!/^[a-f0-9]{64}$/.test(req.params.id)) throw new HttpError(400, 'Select a merchant to activate.');
      const ref = roster.doc(req.params.id);
      const merchant = await firestore.runTransaction(async (transaction) => {
        const record = (await transaction.get(ref)).data();
        if (!record) throw new HttpError(404, 'Merchant not found.');
        if (normalizeEmail(record.email) === configuredAdmin) {
          throw new HttpError(409, 'The Admin account cannot also be onboarded as a merchant.');
        }
        if (record.suspended) throw new HttpError(409, 'Use Restore access for a suspended merchant.');
        if (summary(record).status === 'active') return record;

        const now = new Date().toISOString();
        const activated = {
          ...record,
          approved_at: record.approved_at ?? now,
          approved_by: record.approved_by ?? req.auth.uid,
          activated_at: now,
          activated_by: req.auth.uid,
        };
        await transaction.set(ref, activated);
        return activated;
      });
      res.json({ merchant: summary(merchant) });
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
        if (record.requested_at && !record.approved_at) throw new HttpError(409, 'Approve this request first.');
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

  const active = (record) => record?.firebase_uid && !record.suspended &&
    (!record.requested_at || record.approved_at);

  async function listActive() {
    const snapshot = await roster.get();
    return snapshot.docs.map((doc) => doc.data()).filter(active)
      .map((record) => ({ id: record.firebase_uid }));
  }

  async function requireActive(workspace, transaction) {
    if (workspace === PRIMARY_WORKSPACE) return;
    const matching = await roster.where('firebase_uid', '==', workspace).get();
    if (matching.docs.length !== 1) throw new HttpError(403, 'The seller workspace is unavailable.');
    const ref = matching.docs[0].ref;
    const current = (await transaction.get(ref)).data();
    if (!active(current) || current.firebase_uid !== workspace) throw new HttpError(403, 'The seller workspace is unavailable.');
    // An explicit write also detects a concurrent suspension on the MongoDB-compatible backend.
    return () => transaction.set(ref, { ...current, last_operation_at: new Date().toISOString(), operation_id: randomUUID() });
  }

  async function requireSuspended(id, transaction) {
    if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id)) throw new HttpError(404, 'Merchant not found.');
    const ref = roster.doc(id);
    const snapshot = transaction ? await transaction.get(ref) : await ref.get();
    const record = snapshot.data();
    if (!record?.suspended || !record.firebase_uid) throw new HttpError(404, 'Suspended workspace not found.');
    return transaction ? { workspace: record.firebase_uid, commit: () => transaction.set(ref, {
      ...record, last_operation_at: new Date().toISOString(), operation_id: randomUUID(),
    }) } : record.firebase_uid;
  }

  return { authorize, requestAccess, mount, listActive, requireActive, requireSuspended };
}
