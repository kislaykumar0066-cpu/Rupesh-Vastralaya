import { randomUUID } from 'node:crypto';
import { isWorkspaceId } from './merchantWorkspace.js';

export const COMPANY_MERCHANT_LIMIT = 5;
export const merchantGmail = /^[a-z0-9]+(?:\.[a-z0-9]+)*@gmail\.com$/;

export function createMerchantCompanies(firestore, HttpError) {
  const companies = firestore.collection('merchant_companies');
  const links = firestore.collection('merchant_company_workspaces');
  const defaultCompany = firestore.collection('merchant_company_settings').doc('default');
  const reader = { get: (ref) => ref.get() };

  function scope(id, company) {
    return { workspace: id, workspaces: company.workspace_ids, companyName: company.name };
  }

  function describe(id, company) {
    return { id, name: company.name, activeAccounts: company.member_ids.length,
      limit: COMPANY_MERCHANT_LIMIT, awaitingSetup: !company.activated_at, linkedLegacyShops: company.workspace_ids.length > 1 };
  }

  async function list() {
    const result = await companies.get();
    return result.docs.map((doc) => describe(doc.id, doc.data())).sort((a, b) => a.name.localeCompare(b.name));
  }

  async function create(value, uid) {
    const name = typeof value === 'string' ? value.trim() : '';
    if (!name || name.length > 120) throw new HttpError(400, 'Enter a company name of up to 120 characters.');
    const id = 'company-' + randomUUID();
    const ref = companies.doc(id);
    const createdAt = new Date().toISOString();
    const company = { name, workspace_ids: [id], member_ids: [], created_at: createdAt, created_by: uid };
    await firestore.runTransaction(async (transaction) => {
      const existingDefault = (await transaction.get(defaultCompany)).data();
      await transaction.set(ref, company);
      await transaction.set(links.doc(id), { company_id: id });
      if (!existingDefault) await transaction.set(defaultCompany, { company_id: id });
    });
    return describe(id, company);
  }

  async function read(id, transaction = reader) {
    if (!isWorkspaceId(id)) throw new HttpError(400, 'Select a valid company.');
    const ref = companies.doc(id);
    const company = (await transaction.get(ref)).data();
    if (!company) throw new HttpError(404, 'Company not found.');
    return { company, ref };
  }

  async function managed(workspace, transaction = reader) {
    const link = (await transaction.get(links.doc(workspace))).data();
    if (!link) return null;
    const mapped = await read(link.company_id, transaction);
    if (!mapped.company.activated_at) return null;
    if (!mapped.company.workspace_ids.includes(workspace)) throw new HttpError(409, 'The company workspace needs review.');
    return { ...mapped, id: link.company_id };
  }

  async function companyForApproval(transaction, requested, account) {
    if (requested !== undefined) {
      if (!isWorkspaceId(requested)) throw new HttpError(400, 'Select a valid company.');
      const assigned = account?.company_id ?? account?.staged_company_id;
      if (assigned && assigned !== requested) {
        throw new HttpError(409, 'This Gmail account already belongs to another company.');
      }
      if (account?.firebase_uid && !account.company_id) {
        const { company } = await read(requested, transaction);
        if (!company.workspace_ids.includes(account.firebase_uid)) {
          throw new HttpError(409, 'This Gmail already has a separate shop. Use an account without another shop.');
        }
      }
      return requested;
    }
    if (account?.staged_company_id) return account.staged_company_id;
    if (account?.company_id || account?.firebase_uid) return account.company_id;
    return (await transaction.get(defaultCompany)).data()?.company_id;
  }

  async function changeSlot(transaction, id, memberId, active) {
    if (!id) return null;
    const { company, ref } = await read(id, transaction);
    const memberIds = company.member_ids.filter((key) => key !== memberId);
    if (active) {
      if (memberIds.length >= COMPANY_MERCHANT_LIMIT) {
        throw new HttpError(409, `This company already has ${COMPANY_MERCHANT_LIMIT} approved Gmail accounts. Suspend one before adding another.`, 'COMPANY_MERCHANT_LIMIT');
      }
      memberIds.push(memberId);
    }
    const activation = active && !company.activated_at ? { activated_at: new Date().toISOString() } : {};
    return () => transaction.set(ref, { ...company, ...activation, member_ids: memberIds });
  }

  async function linkUnboundWorkspace(transaction, id, workspace, { company, ref }) {
    if (company.workspace_ids.includes(workspace)) return;
    const linkRef = links.doc(workspace);
    const previous = (await transaction.get(linkRef)).data();
    if (previous && previous.company_id !== id) throw new HttpError(409, 'This work account already belongs to another company.');
    await transaction.set(ref, { ...company, workspace_ids: [...company.workspace_ids, workspace] });
    await transaction.set(linkRef, { company_id: id });
  }

  return { companies, list, create, read, scope, managed, companyForApproval, changeSlot, linkUnboundWorkspace };
}
