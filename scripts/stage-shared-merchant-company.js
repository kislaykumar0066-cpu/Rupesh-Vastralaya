import 'dotenv/config';
import assert from 'node:assert/strict';
import { createFirebaseAdmin } from '../server/firebaseAdmin.js';
import { merchantGmail } from '../server/merchantCompanies.js';
import { isWorkspaceId, PRIMARY_WORKSPACE, workspaceOfRecord } from '../server/merchantWorkspace.js';
import starterProducts from '../server/starterCatalog.json' with { type: 'json' };

const args = process.argv.slice(2);
const selected = (prefix) => args.filter((argument) => argument.startsWith(prefix))
  .map((argument) => argument.slice(prefix.length).trim());
const [name] = selected('--name=');
const [project] = selected('--project=');
const emails = [...new Set(selected('--legacy-gmail=').map((email) => email.toLowerCase()))];
const apply = args.includes('--apply');
assert.ok(project && name && name.length <= 120 && emails.length > 0 && emails.every((email) => merchantGmail.test(email)),
  'Use --project=<project> --name=<company name> --legacy-gmail=<Gmail> for each existing shop. Omit --apply for a dry run.');

const { firestore, projectId, closeFirestore } = createFirebaseAdmin();
try {
  assert.equal(projectId, project, 'Firebase configuration does not match --project.');
  const roster = firestore.collection('merchant_roster');
  const company = firestore.collection('merchant_companies').doc(PRIMARY_WORKSPACE);
  const links = firestore.collection('merchant_company_workspaces');
  const defaultCompany = firestore.collection('merchant_company_settings').doc('default');
  const merchants = await Promise.all(emails.map(async (email) => {
    const { docs } = await roster.where('email', '==', email).get();
    assert.equal(docs.length, 1, 'Each existing Gmail must have exactly one merchant record.');
    const record = docs[0].data();
    assert.ok(!record.requested_at || record.approved_at, 'This shop has not been approved.');
    assert.ok(!record.firebase_uid || isWorkspaceId(record.firebase_uid), 'Invalid existing merchant workspace.');
    return { ref: docs[0].ref, email, uid: record.firebase_uid };
  }));
  const workspaceIds = [...new Set([PRIMARY_WORKSPACE, ...merchants.map((merchant) => merchant.uid).filter(Boolean)])];
  const originalProducts = new Map(starterProducts.map((product) => [product.id, PRIMARY_WORKSPACE]));
  const [allInventory, allOrders] = await Promise.all([
    firestore.collection('merchant_inventory').get(), firestore.collection('orders').get(),
  ]);
  const inventory = allInventory.docs.map((doc) => doc.data()).filter((row) => workspaceIds.includes(workspaceOfRecord(row)));
  for (const record of inventory) {
    const workspace = workspaceOfRecord(record);
    const existing = originalProducts.get(record.product_id);
    assert.ok(!existing || existing === workspace, 'Two linked shops have the same product ID. Resolve that overlap before staging.');
    originalProducts.set(record.product_id, workspace);
  }
  const orders = allOrders.docs.filter((doc) => workspaceIds.includes(workspaceOfRecord(doc.data())));

  if (apply) await firestore.runTransaction(async (transaction) => {
    const existing = await transaction.get(company);
    const previousDefault = await transaction.get(defaultCompany);
    assert.ok(!previousDefault.exists || previousDefault.data().company_id === PRIMARY_WORKSPACE, 'Another company is already the default.');
    for (const id of workspaceIds) {
      const link = (await transaction.get(links.doc(id))).data();
      assert.ok(!link || link.company_id === PRIMARY_WORKSPACE, 'A source workspace already belongs to another company.');
    }
    const records = [];
    for (const { ref, email, uid } of merchants) {
      const saved = (await transaction.get(ref)).data();
      assert.ok(saved?.email === email && saved.firebase_uid === uid, 'A merchant record changed. Rerun the dry run.');
      assert.ok((!saved.company_id || saved.company_id === PRIMARY_WORKSPACE) &&
        (!saved.staged_company_id || saved.staged_company_id === PRIMARY_WORKSPACE), 'A Gmail already belongs to another company.');
      records.push({ ref, saved });
    }
    if (existing.exists) {
      assert.ok(existing.data().name === name && workspaceIds.every((id) => existing.data().workspace_ids.includes(id)),
        'An existing company needs review before changing its source workspaces.');
      return;
    }
    await transaction.set(company, { name, workspace_ids: workspaceIds, member_ids: [], created_at: new Date().toISOString() });
    await transaction.set(defaultCompany, { company_id: PRIMARY_WORKSPACE });
    for (const id of workspaceIds) await transaction.set(links.doc(id), { company_id: PRIMARY_WORKSPACE });
    for (const { ref, saved } of records) await transaction.set(ref, { ...saved, staged_company_id: PRIMARY_WORKSPACE });
  });

  console.log(JSON.stringify({ projectId, name, applied: apply, workspaceCount: workspaceIds.length,
    existingOrders: orders.length, inventoryRecords: inventory.length, automaticallyApproved: 0 }));
} finally {
  await closeFirestore();
}
