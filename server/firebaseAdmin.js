import { readFileSync } from 'node:fs';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { connectMongoFirestore } from './firestoreMongo.js';

function localCredential(projectId) {
  const credentialPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (!credentialPath) throw new Error('Set FIREBASE_SERVICE_ACCOUNT_PATH for Firebase Admin.');

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(readFileSync(credentialPath, 'utf8'));
  } catch {
    throw new Error('Firebase Admin could not read FIREBASE_SERVICE_ACCOUNT_PATH.');
  }
  if (serviceAccount.project_id !== projectId) {
    throw new Error('Firebase service-account project_id does not match FIREBASE_PROJECT_ID.');
  }
  if (!serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error('Firebase service-account credentials are incomplete.');
  }
  return cert(serviceAccount);
}

export function createFirebaseAdmin({ managedProjectId, useMetadataIdentity = false } = {}) {
  const projectId = managedProjectId || process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error('Set FIREBASE_PROJECT_ID for Firebase Admin.');

  const credential = managedProjectId ? applicationDefault() : localCredential(projectId);
  const app = getApps()[0] || initializeApp({ credential, projectId });
  if (app.options.projectId !== projectId) throw new Error('Firebase Admin is initialized for a different project.');

  const databaseId = process.env.FIRESTORE_DATABASE_ID || '(default)';
  const mongoHost = process.env.FIRESTORE_MONGODB_HOST?.trim();
  const firestore = mongoHost
    ? connectMongoFirestore({ host: mongoHost, databaseId, credential: app.options.credential, useMetadataIdentity })
    : getFirestore(app, databaseId);
  return {
    projectId,
    firestore,
    firebaseAuth: getAuth(app),
    closeFirestore: () => mongoHost ? firestore.close() : firestore.terminate(),
  };
}
