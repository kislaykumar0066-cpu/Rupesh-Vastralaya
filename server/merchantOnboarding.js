import { createHash, randomUUID } from 'node:crypto';
import { isWorkspaceId, PRIMARY_WORKSPACE } from './merchantWorkspace.js';
import { createMerchantCompanies, merchantGmail } from './merchantCompanies.js';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const rosterKey = (email) => createHash('sha256').update(email).digest('hex');

export function createMerchantOnboarding({ firestore, HttpError, adminMail, getPrimaryMembership }) {
  const configuredAdmin = normalizeEmail(adminMail);
  const roster = firestore.collection('merchant_roster');
  const companies = createMerchantCompanies(firestore, HttpError);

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
    if (await getPrimaryMembership?.(user.uid) && !await companies.managed(PRIMARY_WORKSPACE)) {
      return { role: 'admin', workspace: PRIMARY_WORKSPACE, merchantRevision: 0 };
    }
    if (!isWorkspaceId(user.uid) || user.uid === PRIMARY_WORKSPACE) {
      throw new HttpError(403, 'This Google account is not authorized for Merchant sign-in.');
    }
    const memberId = rosterKey(email);
    const ref = roster.doc(memberId);
    const validate = (record) => {
      if (email === configuredAdmin && !record?.company_id) {
        throw new HttpError(403, 'This Google account is not authorized for Merchant sign-in.');
      }
      if (!record || record.email !== email || (record.firebase_uid && record.firebase_uid !== user.uid)) {
        throw new HttpError(403, 'Your Google account has not been approved for Merchant sign-in.', 'MERCHANT_APPROVAL_REQUIRED');
      }
      if (record.suspended) throw new HttpError(403, 'Merchant access has been suspended.');
      if (record.requested_at && !record.approved_at) {
        throw new HttpError(403, 'Your request is awaiting Admin approval.', 'MERCHANT_REQUEST_PENDING');
      }
      return record;
    };
    const getAccess = async (reader) => {
      const record = validate((await reader.get(ref)).data());
      if (!bind && record.firebase_uid !== user.uid) throw new HttpError(403, 'Sign in again to connect your merchant account.');
      const changedAt = Date.parse(record.access_changed_at);
      if (native && Number.isFinite(changedAt) &&
          (!Number.isFinite(decoded.auth_time) || decoded.auth_time < Math.ceil(changedAt / 1000))) {
        throw new HttpError(401, 'Your access changed. Sign in again.', 'NATIVE_SIGN_IN_REQUIRED');
      }
      let access = { role: 'admin', workspace: user.uid, merchantRevision: record.session_revision ?? 0 };
      if (record.company_id) {
        const { company } = await companies.read(record.company_id, reader);
        if (!company.activated_at || !company.member_ids.includes(memberId)) {
          throw new HttpError(403, 'This Gmail is not approved for the company.', 'MERCHANT_APPROVAL_REQUIRED');
        }
        access = { ...access, ...companies.scope(record.company_id, company), merchantMemberId: memberId };
      } else if (record.staged_company_id) {
        const staged = await companies.read(record.staged_company_id, reader);
        if (staged.company.activated_at) {
          throw new HttpError(403, 'Ask Admin to add this Gmail to the company.', 'MERCHANT_APPROVAL_REQUIRED');
        }
        if (bind && !record.firebase_uid) await companies.linkUnboundWorkspace(reader, record.staged_company_id, user.uid, staged);
      } else if (await companies.managed(user.uid, reader)) {
        throw new HttpError(403, 'Ask Admin to add this Gmail to the company.', 'MERCHANT_APPROVAL_REQUIRED');
      }
      if (bind && !record.firebase_uid) {
        await reader.set(ref, { ...record, firebase_uid: user.uid, joined_at: new Date().toISOString() });
      }
      return access;
    };
    return bind ? firestore.runTransaction(getAccess) : getAccess({ get: (doc) => doc.get() });
  }

  const summary = (record) => ({
    id: rosterKey(record.email),
    name: record.name,
    email: record.email,
    hasWorkspace: Boolean(record.firebase_uid || record.company_id),
    ...(record.company_id ? { companyId: record.company_id } : {}),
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
    app.get('/api/platform/companies', requireAuth, requirePlatformAdmin, async (_req, res) => {
      res.json({ companies: await companies.list() });
    });
    app.post('/api/platform/companies', requireAuth, requirePlatformAdmin, async (req, res) => {
      res.status(201).json({ company: await companies.create(req.body?.name, req.auth.uid) });
    });
    app.get('/api/platform/merchants', requireAuth, requirePlatformAdmin, async (_req, res) => {
      const snapshot = await roster.get();
      const merchants = snapshot.docs.map((doc) => summary(doc.data())).sort((a, b) => a.name.localeCompare(b.name));
      res.json({ merchants });
    });
    app.post('/api/platform/merchants', requireAuth, requirePlatformAdmin, async (req, res) => {
      const email = normalizeEmail(req.body?.email);
      const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : email.split('@')[0];
      if (!name || name.length > 120 || email.length > 254 || !emailPattern.test(email)) {
        throw new HttpError(400, 'Enter a merchant name and valid Google account email.');
      }
      const memberId = rosterKey(email);
      const ref = roster.doc(memberId);
      const record = await firestore.runTransaction(async (transaction) => {
        const existing = (await transaction.get(ref)).data();
        const companyId = await companies.companyForApproval(transaction, req.body?.companyId, existing);
        if (email === configuredAdmin && !companyId) throw new HttpError(409, 'Choose a company for this Gmail.');
        const joinSharedCompany = companyId && !existing?.company_id;
        if (existing && (!existing.requested_at || existing.approved_at) && !joinSharedCompany) {
          throw new HttpError(409, 'This merchant email is already approved.');
        }
        if (companyId && !merchantGmail.test(email)) throw new HttpError(400, 'Enter a Gmail address for this company.');
        const now = new Date().toISOString();
        const setMember = await companies.changeSlot(transaction, companyId, memberId, true);
        const approved = {
          ...existing, name, email, approved_at: existing?.approved_at ?? now, approved_by: req.auth.uid,
          ...(companyId ? { company_id: companyId, suspended: false, activated_at: now } : {}),
          ...(joinSharedCompany && existing?.firebase_uid ? {
            session_revision: (existing.session_revision ?? 0) + 1, access_changed_at: now,
          } : {}),
        };
        await setMember?.();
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
        if (record.suspended) throw new HttpError(409, 'Use Restore access for a suspended merchant.');
        const companyId = await companies.companyForApproval(transaction, req.body?.companyId, record);
        if (record.email === configuredAdmin && !companyId) throw new HttpError(409, 'Choose a company for this Gmail.');
        if (summary(record).status === 'active' && companyId === record.company_id) return record;
        if (companyId && !merchantGmail.test(record.email)) throw new HttpError(400, 'Enter a Gmail address for this company.');

        const now = new Date().toISOString();
        const setMember = await companies.changeSlot(transaction, companyId, ref.id, true);
        const activated = {
          ...record,
          approved_at: record.approved_at ?? now,
          approved_by: record.approved_by ?? req.auth.uid,
          activated_at: now,
          activated_by: req.auth.uid,
          ...(companyId ? { company_id: companyId } : {}),
          ...(companyId && !record.company_id && record.firebase_uid ? {
            session_revision: (record.session_revision ?? 0) + 1, access_changed_at: now,
          } : {}),
        };
        await setMember?.();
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
        const setMember = await companies.changeSlot(transaction, record.company_id, req.params.id, !suspended);
        await setMember?.();
        await transaction.set(ref, updated);
        return updated;
      });
      res.json({ merchant: summary(merchant) });
    });
  }

  const active = (record) => record?.firebase_uid && !record.suspended &&
    (!record.requested_at || record.approved_at);

  async function listActive() {
    const [rosterRows, companyRows] = await Promise.all([roster.get(), companies.companies.get()]);
    const sharedWorkspaces = new Map();
    for (const doc of companyRows.docs) {
      const company = doc.data();
      if (!company.activated_at) continue;
      for (const workspace of company.workspace_ids) {
        sharedWorkspaces.set(workspace, company.member_ids.length ? { id: workspace, name: company.name } : null);
      }
    }
    return [
      ...[...sharedWorkspaces.values()].filter(Boolean),
      ...rosterRows.docs.map((doc) => doc.data()).filter((record) =>
        active(record) && !record.company_id && !sharedWorkspaces.has(record.firebase_uid)).map((record) => ({ id: record.firebase_uid })),
    ];
  }

  async function requireActive(workspace, transaction, merchant) {
    const managed = await companies.managed(workspace, transaction);
    if (managed) {
      if (merchant && !managed.company.member_ids.includes(merchant.merchantMemberId)) {
        throw new HttpError(403, 'Your company merchant access has changed.');
      }
      if (!managed.company.member_ids.length) throw new HttpError(403, 'The seller workspace is unavailable.');
      return () => transaction.set(managed.ref, { ...managed.company, last_operation_at: new Date().toISOString(), operation_id: randomUUID() });
    }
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
    if (!record?.suspended) throw new HttpError(404, 'Suspended workspace not found.');
    const reader = transaction ?? { get: (doc) => doc.get() };
    if (record.company_id) {
      const found = await companies.read(record.company_id, reader);
      if (found.company.member_ids.length) throw new HttpError(409, 'Other approved Gmail accounts can handle this company’s orders.');
      return { ...companies.scope(record.company_id, found.company), commit: transaction && (() => transaction.set(found.ref, {
        ...found.company, last_operation_at: new Date().toISOString(), operation_id: randomUUID(),
      })) };
    }
    if (!record.firebase_uid || await companies.managed(record.firebase_uid, reader)) {
      throw new HttpError(404, 'Suspended workspace not found.');
    }
    return { workspace: record.firebase_uid, commit: transaction && (() => transaction.set(ref, {
      ...record, last_operation_at: new Date().toISOString(), operation_id: randomUUID(),
    })) };
  }

  return { authorize, requestAccess, mount, listActive, requireActive, requireSuspended };
}
