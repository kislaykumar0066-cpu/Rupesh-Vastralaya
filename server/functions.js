import { fileURLToPath } from 'node:url';
import { defineJsonSecret, defineString, projectID } from 'firebase-functions/params';
import { onInit } from 'firebase-functions/v2/core';
import { onRequest } from 'firebase-functions/v2/https';
import { createApp } from './app.js';

const backendSecrets = defineJsonSecret('SHOP_BACKEND_SECRETS');
const serviceAccount = defineString('SHOP_RUNTIME_SERVICE_ACCOUNT');

let app;
onInit(() => {
  const projectId = projectID.value() || process.env.GCLOUD_PROJECT;
  if (!projectId) throw new Error('The Functions runtime did not supply a Firebase project ID.');
  const { sessionEncryptionKey, googleSheetWebhookUrl } = backendSecrets.value();
  const isProduction = process.env.FUNCTIONS_EMULATOR !== 'true';
  app = createApp({
    distDir: fileURLToPath(new URL('./dist/', import.meta.url)),
    managedProjectId: projectId,
    useMetadataIdentity: isProduction,
    isProduction,
    sessionKeyValue: sessionEncryptionKey ?? '',
    googleSheetWebhookUrl: googleSheetWebhookUrl ?? '',
  });
});

export const shop = onRequest({
  region: 'asia-south2',
  timeoutSeconds: 60,
  maxInstances: 5,
  memory: '512MiB',
  invoker: 'public',
  serviceAccount,
  secrets: [backendSecrets],
}, (req, res) => app(req, res));
