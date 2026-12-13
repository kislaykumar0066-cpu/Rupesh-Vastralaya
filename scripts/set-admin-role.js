import 'dotenv/config';
import { createFirebaseAdmin } from '../server/firebaseAdmin.js';
import { isWorkspaceId, PRIMARY_WORKSPACE } from '../server/merchantWorkspace.js';

const { closeFirestore, firestore, firebaseAuth } = createFirebaseAdmin();

const [uid, action, requestedWorkspace] = process.argv.slice(2);
if (!isWorkspaceId(uid) || !['grant', 'revoke'].includes(action) ||
    (requestedWorkspace !== undefined && (action !== 'grant' || !isWorkspaceId(requestedWorkspace)))) {
  console.error('Usage: npm run admin:role -- <verified-firebase-uid> <grant|revoke> [workspace-id]');
  process.exit(1);
}

async function updateAdminRole() {
  const adminRef = firestore.collection('admin_users').doc(uid);
  if (action === 'grant') {
    const user = await firebaseAuth.getUser(uid);
    if (!user.emailVerified || !user.email || user.disabled) {
      console.error('The Firebase account must be enabled and email-verified before granting admin access.');
      process.exit(1);
    }
    const previous = (await adminRef.get()).data();
    const workspace = requestedWorkspace ?? (previous?.role === 'admin' ? previous.workspace_id ?? PRIMARY_WORKSPACE : uid);
    await adminRef.set({
      uid,
      email: user.email.toLowerCase(),
      role: 'admin',
      workspace_id: workspace,
      granted_by: process.env.ADMIN_PROVISIONED_BY || 'operator',
      granted_at: new Date().toISOString(),
    }, { merge: true });
    console.log('Admin access granted for workspace ' + workspace + '.');
  } else {
    await adminRef.delete();
    const sessions = await firestore.collection('auth_sessions').where('uid', '==', uid).get();
    for (let offset = 0; offset < sessions.docs.length; offset += 400) {
      const batch = firestore.batch();
      sessions.docs.slice(offset, offset + 400).forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
    console.log('Admin access revoked and ' + sessions.size + ' server session(s) invalidated.');
  }
}

try {
  await updateAdminRole();
} finally {
  await closeFirestore();
}
