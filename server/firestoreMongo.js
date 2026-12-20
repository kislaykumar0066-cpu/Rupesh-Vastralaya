import { randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';

function documentSnapshot(ref, row) {
  if (!row) return { id: ref.id, ref, exists: false, data: () => undefined };
  const { _id, ...fields } = row;
  return { id: ref.id, ref, exists: true, data: () => fields };
}

class DocumentRef {
  constructor(collection, key) {
    this.collection = collection;
    this.key = key;
    this.id = String(key);
  }

  async get(session) {
    const row = await this.collection.findOne({ _id: this.key }, { session });
    return documentSnapshot(this, row);
  }

  async set(fields, { merge = false, session } = {}) {
    const filter = { _id: this.key };
    if (merge) {
      await this.collection.updateOne(filter, { $set: fields }, { upsert: true, session });
    } else {
      await this.collection.replaceOne(filter, { ...fields, _id: this.key }, { upsert: true, session });
    }
  }

  async update(fields, session) {
    const result = await this.collection.updateOne({ _id: this.key }, { $set: fields }, { session });
    if (!result.matchedCount) throw new Error('Cannot update a missing Firestore document.');
  }

  async delete(session) {
    await this.collection.deleteOne({ _id: this.key }, { session });
  }
}

class CollectionRef {
  constructor(collection) {
    this.collection = collection;
  }

  doc(id = randomUUID()) {
    if (typeof id !== 'string' || !id) throw new Error('Firestore document ID must be a nonempty string.');
    return new DocumentRef(this.collection, id);
  }

  async add(fields) {
    const ref = this.doc();
    await this.collection.insertOne({ ...fields, _id: ref.key });
    return ref;
  }

  async get() {
    return this.query({});
  }

  where(field, operator, value) {
    if (operator !== '==') throw new Error('Only equality queries are supported.');
    return { get: () => this.query({ [field]: { $eq: value } }) };
  }

  async query(filter) {
    const rows = await this.collection.find(filter).toArray();
    const docs = rows.map((row) => documentSnapshot(new DocumentRef(this.collection, row._id), row));
    return { docs, size: docs.length, empty: docs.length === 0 };
  }
}

export function connectMongoFirestore({ host, databaseId, credential, useMetadataIdentity }) {
  // A service-account token must only be sent to the configured Firestore host.
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.[a-z0-9-]+\.firestore\.goog$/.test(host)) {
    throw new Error('FIRESTORE_MONGODB_HOST must be the Firestore database hostname, without a port or URL.');
  }
  if (!databaseId || !/^(?:[a-z0-9-]+|\(default\))$/.test(databaseId)) {
    throw new Error('Set FIRESTORE_DATABASE_ID to the database ID shown in Firebase.');
  }

  const uri = new URL('mongodb://' + host + ':443');
  uri.pathname = '/' + databaseId;
  uri.search = 'loadBalanced=true&tls=true&retryWrites=false';
  const client = new MongoClient(uri.toString(), {
    authMechanism: 'MONGODB-OIDC',
    authMechanismProperties: useMetadataIdentity
      ? { ENVIRONMENT: 'gcp', TOKEN_RESOURCE: 'FIRESTORE', ALLOWED_HOSTS: [host] }
      : {
        ALLOWED_HOSTS: [host],
        OIDC_CALLBACK: async () => {
          const token = await credential.getAccessToken();
          return { accessToken: token.access_token, expiresInSeconds: token.expires_in };
        },
      },
    connectTimeoutMS: 10000,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 15000,
    maxPoolSize: 10,
  });
  const database = client.db(databaseId);

  return {
    collection: (name) => new CollectionRef(database.collection(name)),
    runTransaction: (operation) => client.withSession((session) => session.withTransaction(() => operation({
      get: (ref) => ref.get(session),
      set: (ref, fields) => ref.set(fields, { session }),
      delete: (ref) => ref.delete(session),
    }), { timeoutMS: 20000 })),
    batch() {
      const operations = [];
      return {
        update: (ref, fields) => operations.push((session) => ref.update(fields, session)),
        delete: (ref) => operations.push((session) => ref.delete(session)),
        commit: () => client.withSession((session) => session.withTransaction(async () => {
          for (const operation of operations) await operation(session);
        }, { timeoutMS: 20000 })),
      };
    },
    close: () => client.close(),
  };
}
