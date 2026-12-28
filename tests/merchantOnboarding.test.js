import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { createMerchantOnboarding } from '../server/merchantOnboarding.js';
import { createNativeMerchantAuth } from '../server/nativeMerchantAuth.js';

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function setup(getPrimaryMembership) {
  const tables = new Map();
  let pending = Promise.resolve();
  const firestore = {
    collection(name) {
      if (!tables.has(name)) tables.set(name, new Map());
      const rows = tables.get(name);
      return {
        doc: (id) => ({
          id,
          get: async () => ({ exists: rows.has(id), data: () => structuredClone(rows.get(id)) }),
          set: async (record) => rows.set(id, structuredClone(record)),
        }),
        get: async () => ({ docs: [...rows].map(([id, record]) => ({ id, data: () => structuredClone(record) })) }),
      };
    },
    runTransaction(operation) {
      const result = pending.then(async () => {
        const writes = [];
        const value = await operation({
          get(ref) { assert.equal(writes.length, 0); return ref.get(); },
          set(ref, record) { writes.push(() => ref.set(record)); },
        });
        for (const write of writes) await write();
        return value;
      });
      pending = result.catch(() => {});
      return result;
    },
  };
  return createMerchantOnboarding({ firestore, HttpError, adminMail: '  OWNER@example.test ', getPrimaryMembership });
}

function identity(email, uid = 'firebase-user-1', provider = 'google.com') {
  return {
    decoded: { uid, auth_time: Math.floor(Date.now() / 1000) - 60, email, email_verified: true, firebase: {
      sign_in_provider: provider,
      identities: { 'google.com': ['google-user-1'] },
    } },
    user: {
      email, uid, emailVerified: true, disabled: false,
      providerData: [{ providerId: 'google.com', uid: 'google-user-1', email }],
    },
  };
}

test('Admin authorization requires the configured email and a verified Google sign-in', async () => {
  const onboarding = setup();
  const owner = identity('owner@example.test');
  assert.deepEqual(await onboarding.authorize('platform-admin', owner.decoded, owner.user, true),
    { role: 'platform-admin', workspace: null });
  const wrongEmail = identity('merchant@example.test');
  await assert.rejects(onboarding.authorize('platform-admin', wrongEmail.decoded, wrongEmail.user, true), { status: 403 });
  const password = identity('owner@example.test', owner.user.uid, 'password');
  await assert.rejects(onboarding.authorize('platform-admin', password.decoded, password.user, true), { status: 403 });
  await assert.rejects(onboarding.authorize('platform-admin', { ...owner.decoded, email_verified: false }, owner.user), { status: 403 });
  await assert.rejects(onboarding.authorize('merchant', owner.decoded, owner.user, true), { status: 403 });
});

test('a company shares its workspace with five approved Gmail accounts and releases slots on suspension', async (t) => {
  const onboarding = setup();
  const app = express();
  app.use(express.json());
  onboarding.mount(app, {
    requireAuth: (req, _res, next) => { req.auth = { uid: 'test-operator', role: req.get('test-role') }; next(); },
    requirePlatformAdmin: (req, res, next) => req.auth.role === 'platform-admin' ? next() : res.sendStatus(403),
  });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ code: error.code, error: error.message }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/platform/';
  const request = (path, body, role = 'platform-admin', method = 'POST') => fetch(base + path, {
    method, headers: { 'test-role': role, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const create = async (name) => {
    const response = await request('companies', { name });
    assert.equal(response.status, 201);
    return (await response.json()).company;
  };
  assert.equal((await request('companies', { name: 'Forbidden' }, 'admin')).status, 403);
  const company = await create('Shared shop');
  const other = await create('Other shop');
  assert.equal(company.limit, 5);
  const whitelist = (email, companyId = company.id, role) => request('merchants', { email, companyId }, role);
  assert.equal((await whitelist('outsider@gmail.com', company.id, 'admin')).status, 403);
  assert.equal((await whitelist('test@example.test')).status, 400);
  const attempts = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f'].map(async (key) => {
    const email = key + '@gmail.com';
    const response = await whitelist(email);
    return { email, status: response.status, payload: await response.json() };
  }));
  const approved = attempts.filter((entry) => entry.status === 201);
  assert.equal(approved.length, 5);
  const rejected = attempts.find((entry) => entry.status === 409);
  assert.equal(rejected?.payload.code, 'COMPANY_MERCHANT_LIMIT');
  for (const [index, { email }] of approved.entries()) {
    const user = identity(email, 'merchant-' + index);
    const result = await onboarding.authorize('merchant', user.decoded, user.user, true);
    assert.equal(result.workspace, company.id);
    assert.deepEqual(result.workspaces, [company.id]);
  }
  assert.equal((await whitelist(approved[0].email, other.id)).status, 409);
  assert.equal((await whitelist('other@gmail.com', other.id)).status, 201);
  const different = identity('other@gmail.com', 'other-shop');
  assert.equal((await onboarding.authorize('merchant', different.decoded, different.user, true)).workspace, other.id);
  const path = 'merchants/' + approved[0].payload.merchant.id + '/access';
  assert.equal((await request(path, { suspended: true }, 'platform-admin', 'PATCH')).status, 200);
  const suspended = identity(approved[0].email, 'merchant-0');
  await assert.rejects(onboarding.authorize('merchant', suspended.decoded, suspended.user), { status: 403 });
  assert.equal((await whitelist(rejected.email)).status, 201);
  assert.equal((await request(path, { suspended: false }, 'platform-admin', 'PATCH')).status, 409);
  const inventory = await request('companies', null, 'platform-admin', 'GET').then((response) => response.json());
  assert.equal(inventory.companies.find((entry) => entry.id === company.id).activeAccounts, 5);
  assert.equal(inventory.companies.find((entry) => entry.id === other.id).activeAccounts, 1);
});

test('The primary store owner can select Merchant with their verified Google account', async () => {
  const onboarding = setup(async (uid) => uid === 'known-primary-owner');
  const owner = identity('owner@example.test', 'known-primary-owner');
  assert.deepEqual(await onboarding.authorize('merchant', owner.decoded, owner.user),
    { role: 'admin', workspace: 'rupesh-vastralaya', merchantRevision: 0 });
  const password = identity('owner@example.test', 'known-primary-owner', 'password');
  await assert.rejects(onboarding.authorize('merchant', password.decoded, password.user), { status: 403 });
  const different = identity('owner@example.test', 'different-uid');
  await assert.rejects(onboarding.authorize('merchant', different.decoded, different.user), { status: 403 });
});

test('Platform Admin activates merchant access before the first verified Google sign-in binds a workspace', async (t) => {
  const onboarding = setup();
  const app = express();
  app.use(express.json());
  onboarding.mount(app, {
    requireAuth: (req, _res, next) => {
      req.auth = { uid: 'test-operator', role: req.get('fixture-role') };
      next();
    },
    requirePlatformAdmin: (req, res, next) => {
      if (req.auth.role === 'platform-admin') return next();
      res.status(403).json({ error: 'Forbidden' });
    },
  });
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/platform/merchants';
  const add = (role, email = 'merchant@example.test') => fetch(base, {
    method: 'POST', headers: { 'fixture-role': role, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test merchant', email }),
  });

  const merchant = identity('merchant@example.test');
  await assert.rejects(onboarding.authorize('merchant', merchant.decoded, merchant.user, true), { status: 403 });
  assert.equal((await add('admin')).status, 403);
  assert.equal((await add('platform-admin', 'owner@example.test')).status, 409);
  const requested = await onboarding.requestAccess(merchant.decoded, merchant.user);
  assert.equal(requested.status, 'pending');
  assert.deepEqual(await onboarding.requestAccess(merchant.decoded, merchant.user), requested);
  await assert.rejects(onboarding.authorize('merchant', merchant.decoded, merchant.user, true), { code: 'MERCHANT_REQUEST_PENDING' });
  const approved = await add('platform-admin', ' MERCHANT@example.test ');
  assert.equal(approved.status, 201);
  const { merchant: approvedMerchant } = await approved.json();
  assert.match(approvedMerchant.id, /^[a-f0-9]{64}$/);
  assert.equal(approvedMerchant.name, 'Test merchant');
  assert.equal(approvedMerchant.email, 'merchant@example.test');
  assert.equal(approvedMerchant.status, 'approved');
  assert.equal((await add('platform-admin')).status, 409);

  const activate = (id = approvedMerchant.id, role = 'platform-admin') => fetch(base + '/' + id + '/activate', {
    method: 'POST', headers: { 'fixture-role': role },
  });
  assert.equal((await activate(approvedMerchant.id, 'admin')).status, 403);
  const beforeActivation = await fetch(base, { headers: { 'fixture-role': 'platform-admin' } });
  assert.equal((await beforeActivation.json()).merchants[0].status, 'approved');

  const activation = await activate();
  assert.equal(activation.status, 200);
  const { merchant: activated } = await activation.json();
  assert.equal(activated.status, 'active');
  assert.equal(activated.hasWorkspace, false);
  assert.deepEqual((await (await activate()).json()).merchant, activated);
  assert.deepEqual(await onboarding.listActive(), []);
  await assert.rejects(onboarding.authorize('merchant', merchant.decoded, merchant.user), { status: 403 });

  const pending = identity('pending@example.test', 'pending-user');
  const request = await onboarding.requestAccess(pending.decoded, pending.user);
  const pendingActivation = await activate(request.id);
  assert.equal(pendingActivation.status, 200);
  assert.equal((await pendingActivation.json()).merchant.status, 'active');
  assert.deepEqual(await onboarding.listActive(), []);

  const password = identity(merchant.user.email, merchant.user.uid, 'password');
  await assert.rejects(onboarding.authorize('merchant', password.decoded, password.user, true), { status: 403 });
  await assert.rejects(onboarding.authorize('merchant', merchant.decoded, merchant.user), { status: 403 });
  const access = { role: 'admin', workspace: merchant.user.uid, merchantRevision: 0 };
  assert.deepEqual(await onboarding.authorize('merchant', merchant.decoded, merchant.user, true), access);
  assert.deepEqual(await onboarding.authorize('merchant', merchant.decoded, merchant.user), access);
  await assert.rejects(onboarding.authorize('merchant', merchant.decoded, { ...merchant.user, uid: 'another-uid' }, true), { status: 403 });
  await assert.rejects(onboarding.authorize('merchant', merchant.decoded, {
    ...merchant.user, providerData: [{ providerId: 'google.com', uid: 'other-google-user', email: merchant.user.email }],
  }, true), { status: 403 });
  const listed = await fetch(base, { headers: { 'fixture-role': 'platform-admin' } });
  assert.equal((await listed.json()).merchants[0].status, 'active');
  const setSuspended = (suspended, role = 'platform-admin') => fetch(base + '/' + approvedMerchant.id + '/access', {
    method: 'PATCH', headers: { 'fixture-role': role, 'Content-Type': 'application/json' },
    body: JSON.stringify({ suspended }),
  });
  assert.equal((await setSuspended(true, 'admin')).status, 403);
  assert.equal((await (await setSuspended(true)).json()).merchant.status, 'suspended');
  assert.equal((await activate()).status, 409);
  await assert.rejects(onboarding.authorize('merchant', merchant.decoded, merchant.user), { status: 403 });
  await assert.rejects(onboarding.authorize('merchant', merchant.decoded, merchant.user, true), { status: 403 });
  assert.equal((await (await setSuspended(false)).json()).merchant.status, 'active');
  assert.deepEqual(await onboarding.authorize('merchant', merchant.decoded, merchant.user, true), { ...access, merchantRevision: 2 });
  await assert.rejects(onboarding.authorize('merchant', merchant.decoded, merchant.user, false, { native: true }), { status: 401 });
  const refreshed = { ...merchant.decoded, auth_time: Math.ceil(Date.now() / 1000) + 1 };
  assert.deepEqual(await onboarding.authorize('merchant', refreshed, merchant.user, false, { native: true }), { ...access, merchantRevision: 2 });
});

test('Native bearer authorization verifies Firebase tokens and uses the existing role rules', async () => {
  const onboarding = setup();
  const owner = identity('owner@example.test');
  const merchant = identity('merchant@example.test', 'firebase-merchant');
  const reject = Object.assign(new Error('Invalid credential'), { code: 'auth/id-token-revoked' });
  const firebaseAuth = {
    async verifyIdToken(token, checkRevoked) {
      assert.equal(checkRevoked, true);
      if (token === 'owner-firebase-token') return owner.decoded;
      if (token === 'merchant-firebase-token') return merchant.decoded;
      throw reject;
    },
    async getUser(uid) { return uid === owner.user.uid ? owner.user : merchant.user; },
  };
  const native = createNativeMerchantAuth({ firebaseAuth, merchantOnboarding: onboarding, HttpError });
  const req = (role, token) => ({
    get(name) {
      return { 'X-Rupesh-Native-Role': role, Authorization: token ? 'Bearer ' + token : undefined }[name];
    }
  });
  const access = await native.authorize(req('platform-admin', 'owner-firebase-token'), true);
  assert.equal(access.role, 'platform-admin');
  assert.equal(access.workspace, null);
  await assert.rejects(native.authorize(req('merchant', 'owner-firebase-token')), { status: 403 });
  await assert.rejects(native.authorize(req('platform-admin', 'merchant-firebase-token')), { status: 403 });
  await assert.rejects(native.authorize(req('platform-admin', 'revoked')), { status: 401 });
  await assert.rejects(native.authorize(req('platform-admin')), { status: 401 });
  await assert.rejects(native.authorize(req('customer', 'owner-firebase-token')), { status: 400 });
  assert.equal((await native.requestAccess(req('merchant', 'merchant-firebase-token'))).status, 'pending');
  await assert.rejects(native.authorize(req('merchant', 'merchant-firebase-token'), true), { code: 'MERCHANT_REQUEST_PENDING' });
});
