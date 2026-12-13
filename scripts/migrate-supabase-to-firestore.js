import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { createFirebaseAdmin } from '../server/firebaseAdmin.js';

const args = process.argv.slice(2);
if (args.some((arg) => !['--apply', '--include-admins'].includes(arg))) {
  console.error('Usage: npm run migrate:firestore -- [--apply] [--include-admins]');
  process.exit(1);
}
const apply = args.includes('--apply');
const includeAdmins = args.includes('--include-admins');
const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceKey) {
  console.error('Set SUPABASE_URL and the server-only SUPABASE_SECRET_KEY for the one-time data import.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, ''), serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const { closeFirestore, firestore, firebaseAuth } = createFirebaseAdmin();
const emailOf = (value) => typeof value === 'string' ? value.trim().toLowerCase() : '';
const docId = (value) => encodeURIComponent(String(value)).replaceAll('%2F', '%252F');
const ownersById = new Map();
const firebaseByEmail = new Map();

async function verifiedSourceEmail(id) {
  if (typeof id !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return '';
  if (!ownersById.has(id)) {
    const { data, error } = await supabase.auth.admin.getUserById(String(id));
    if (error && error.status !== 404) throw new Error('The source Auth ownership check failed.');
    const email = data?.user?.email_confirmed_at && !data.user.banned_until ? emailOf(data.user.email) : '';
    ownersById.set(id, email);
  }
  return ownersById.get(id);
}

async function verifiedFirebaseUid(email) {
  if (!email) return null;
  if (!firebaseByEmail.has(email)) {
    let uid = null;
    try {
      const user = await firebaseAuth.getUserByEmail(email);
      if (user.emailVerified && !user.disabled) uid = user.uid;
    } catch (error) {
      if (error.code !== 'auth/user-not-found') throw error;
    }
    firebaseByEmail.set(email, uid);
  }
  return firebaseByEmail.get(email);
}

async function readAll(table) {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from(table).select('*').order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error('Could not read source table ' + table + '.');
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

async function createIfMissing(ref, data) {
  if (!apply) return !(await ref.get()).exists;
  return firestore.runTransaction(async (transaction) => {
    if ((await transaction.get(ref)).exists) return false;
    await transaction.set(ref, data);
    return true;
  });
}

async function importRows(table, rows, emailKey, duplicateEmails) {
  const collection = firestore.collection(table);
  const counts = { source: rows.length, created: 0, existing: 0, manualReview: 0, waitingForFirebase: 0 };
  for (const row of rows) {
    const sourceId = row.id || row.order_number;
    if (!sourceId) {
      counts.manualReview++;
      continue;
    }
    const email = emailOf(row[emailKey]);
    const sourceOwner = await verifiedSourceEmail(row.auth_user_id);
    const eligible = Boolean(email && sourceOwner === email && !duplicateEmails.has(email));
    const ref = collection.doc(docId(sourceId));
    const uid = eligible ? await verifiedFirebaseUid(email) : null;
    const record = {
      ...row,
      workspace_id: 'rupesh-vastralaya',
      email_normalized: email || null,
      imported_from: 'supabase',
      legacy_id: String(sourceId),
      legacy_verified_owner_email: eligible ? email : null,
      ownership_review_required: !eligible,
    };
    delete record.firebase_uid;
    if (uid) record.firebase_uid = uid;
    if (await createIfMissing(ref, record)) counts.created++;
    else counts.existing++;
    if (!eligible) counts.manualReview++;
    else if (!uid) counts.waitingForFirebase++;
  }
  return counts;
}

async function importAdmins() {
  const counts = { candidates: 0, created: 0, existing: 0, manualReview: 0 };
  if (!includeAdmins) return counts;

  const { data, error } = await supabase.from('admin_users').select('user_id');
  if (error) throw new Error('Could not read legacy staff roles.');
  for (const row of data) {
    const email = await verifiedSourceEmail(row.user_id);
    const uid = await verifiedFirebaseUid(email);
    counts.candidates++;
    if (!uid) {
      counts.manualReview++;
      continue;
    }
    if (await createIfMissing(firestore.collection('admin_users').doc(uid), {
      uid, email, role: 'admin', workspace_id: 'rupesh-vastralaya',
      granted_by: 'verified-supabase-admin-migration', migrated_at: new Date().toISOString(),
    })) counts.created++;
    else counts.existing++;
  }
  return counts;
}

try {
  const customers = await readAll('customers');
  const orders = await readAll('orders');
  const emailCounts = new Map();
  for (const customer of customers) {
    const email = emailOf(customer.email);
    if (email) emailCounts.set(email, (emailCounts.get(email) ?? 0) + 1);
  }
  const duplicateEmails = new Set([...emailCounts.keys()].filter((email) => emailCounts.get(email) > 1));
  const result = {
    mode: apply ? 'apply' : 'dry-run',
    duplicateEmailCount: duplicateEmails.size,
    customers: await importRows('customers', customers, 'email', duplicateEmails),
    orders: await importRows('orders', orders, 'customer_email', duplicateEmails),
    admins: await importAdmins(),
  };
  if (apply) {
    await firestore.collection('migration_meta').doc('supabase_import').set({
      completed_at: new Date().toISOString(), customers: result.customers.source, orders: result.orders.source,
      reconciliation: result,
    }, { merge: true });
  }
  console.log(JSON.stringify(result, null, 2));
} finally {
  await closeFirestore();
}
