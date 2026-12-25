// Database access. Uses Firestore through firebase-admin (the service account in .env).
// DATA_DRIVER=memory swaps in a small in-memory store with the same calls, for trying the API
// locally without a Firebase project (data is lost when the server stops).
import { config } from './config.js'

let db, serverTime, deleteField

if (config.dataDriver === 'memory') {
  ({ db, serverTime, deleteField } = createMemoryDb())
  console.log('ℹ  DATA_DRIVER=memory – using a temporary in-memory database (local testing only)')
} else {
  const { initializeApp, cert, applicationDefault } = await import('firebase-admin/app')
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore')
  const f = config.firebase
  const credential = f.credentialsFile ? applicationDefault()
    : f.clientEmail && f.privateKey ? cert({ projectId: f.projectId, clientEmail: f.clientEmail, privateKey: f.privateKey })
      : null
  if (!credential) throw new Error('Firebase service account missing: set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY (or GOOGLE_APPLICATION_CREDENTIALS) in .env')
  const app = initializeApp({ credential, projectId: f.projectId })
  db = getFirestore(app)
  db.settings({ ignoreUndefinedProperties: true })
  serverTime = () => FieldValue.serverTimestamp()
  deleteField = () => FieldValue.delete()
}

export { db, serverTime, deleteField }

// convert Firestore Timestamps to ISO strings before sending JSON
export function plain(data) {
  if (data == null || typeof data !== 'object') return data
  if (typeof data.toDate === 'function') return data.toDate().toISOString()
  if (data instanceof Date) return data.toISOString()
  if (Array.isArray(data)) return data.map(plain)
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, plain(v)]))
}
export const docs = snap => snap.docs.map(d => ({ ...plain(d.data()), _id: d.id }))

/* ---------------- in-memory stand-in (subset of the Firestore API used here) ---------------- */
function createMemoryDb() {
  const store = new Map()                    // collection -> Map(id -> data)
  const col = name => { if (!store.has(name)) store.set(name, new Map()); return store.get(name) }
  const clone = v => structuredClone(v)
  const cloneKeep = v => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === DELETE ? x : structuredClone(x)]))
  const snapDoc = (id, data) => ({ id, exists: data !== undefined, data: () => data === undefined ? undefined : clone(data) })
  let auto = 0
  const DELETE = Symbol('delete')
  const dropDeleted = o => { for (const k of Object.keys(o)) if (o[k] === DELETE) delete o[k]; return o }

  const docRef = (c, id) => ({
    id,
    async get() { return snapDoc(id, col(c).get(id)) },
    async set(data, opts = {}) { col(c).set(id, dropDeleted(opts.merge ? { ...(col(c).get(id) || {}), ...cloneKeep(data) } : cloneKeep(data))) },
    async update(data) { if (!col(c).has(id)) throw new Error('NOT_FOUND'); col(c).set(id, { ...col(c).get(id), ...clone(data) }) },
    async delete() { col(c).delete(id) },
    async create(data) { if (col(c).has(id)) { const e = new Error('ALREADY_EXISTS'); e.code = 6; throw e } col(c).set(id, clone(data)) }
  })

  const query = (c, filters = [], order = null, lim = Infinity) => ({
    where: (f, op, v) => query(c, [...filters, [f, op, v]], order, lim),
    orderBy: (f, dir = 'asc') => query(c, filters, [f, dir], lim),
    limit: n => query(c, filters, order, n),
    async get() {
      let rows = [...col(c).entries()].filter(([, d]) => filters.every(([f, op, v]) => op === '==' ? d[f] === v : true))
      if (order) { const [f, dir] = order; rows.sort((a, b) => (a[1][f] > b[1][f] ? 1 : a[1][f] < b[1][f] ? -1 : 0) * (dir === 'desc' ? -1 : 1)) }
      rows = rows.slice(0, lim)
      return { empty: !rows.length, size: rows.length, docs: rows.map(([id, d]) => snapDoc(id, d)) }
    }
  })

  const db = {
    collection: c => ({ doc: id => docRef(c, id ?? `auto${++auto}${Date.now()}`), ...query(c) }),
    doc: path => { const [c, id] = path.split('/'); return docRef(c, id) },
    batch() {
      const ops = []
      return { set: (ref, data, o) => ops.push(() => ref.set(data, o)), update: (ref, data) => ops.push(() => ref.update(data)), delete: ref => ops.push(() => ref.delete()), commit: async () => { for (const op of ops) await op() } }
    },
    async runTransaction(fn) {
      const t = { get: ref => ref.get(), set: (ref, d, o) => ref.set(d, o), update: (ref, d) => ref.update(d), create: (ref, d) => ref.create(d) }
      return fn(t)
    }
  }
  return { db, serverTime: () => new Date(), deleteField: () => DELETE }
}
