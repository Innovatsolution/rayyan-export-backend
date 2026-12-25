// Admin login – only accounts that exist in the Firestore "admins" collection can sign in.
//
// Add an admin in the Firebase console: Firestore › admins › Add document (Auto-ID) with fields
//   email    (string)  e.g. owner@rayyanexports.com
//   password (string)  the password
//   name     (string, optional)
//   active   (boolean, optional – set false to block the account)
// On that admin's first successful sign-in the plain "password" field is replaced by a bcrypt
// "passwordHash", so the password is no longer stored readable. Field names are matched in any letter case.
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import { db, serverTime, deleteField } from './db.js'
import { config } from './config.js'

export const hashPassword = pw => bcrypt.hash(pw, 12)
const norm = e => String(e ?? '').trim().toLowerCase()
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10)

// read a field whatever its letter case ("email", "Email", "EMAIL" …)
const field = (data, name) => { const k = Object.keys(data).find(x => x.toLowerCase() === name.toLowerCase()); return k ? { key: k, value: data[k] } : null }
const isActive = d => { const a = field(d, 'active'); return !a || (a.value !== false && String(a.value).toLowerCase() !== 'false') }

// find an admin by email (the collection is small, so compare in code to ignore letter case and spaces)
export async function findAdmin(email) {
  const want = norm(email)
  if (!want) return null
  const snap = await db.collection('admins').limit(500).get()
  const doc = snap.docs.find(d => norm(field(d.data(), 'email')?.value) === want)
  return doc ? { id: doc.id, data: doc.data() } : null
}

const sameText = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

export async function login(email, password) {
  const admin = await findAdmin(email)
  const pw = String(password ?? '')
  const hash = admin && field(admin.data, 'passwordHash')?.value
  const plain = admin && field(admin.data, 'password')
  let ok = false
  if (hash) ok = await bcrypt.compare(pw, hash)
  else if (plain && plain.value != null && String(plain.value) !== '') ok = sameText(pw, plain.value)
  else await bcrypt.compare(pw, DUMMY_HASH)          // same timing when the email is not an admin
  if (!admin || !ok || !isActive(admin.data)) return null

  const ref = db.collection('admins').doc(admin.id)
  const update = { lastLoginAt: serverTime() }
  if (plain) { update.passwordHash = await hashPassword(pw); update[plain.key] = deleteField(); update.passwordChangedAt = serverTime() }
  await ref.set(update, { merge: true })
  const emailOut = field(admin.data, 'email').value
  const name = field(admin.data, 'name')?.value || ''
  const token = jwt.sign({ sub: admin.id, email: emailOut }, config.jwtSecret, { expiresIn: `${config.jwtHours}h` })
  return { token, admin: { id: admin.id, email: emailOut, name } }
}

// Express middleware: "Authorization: Bearer <token>" from an admin who is still in the collection and active
export async function requireAdmin(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
    const payload = jwt.verify(token, config.jwtSecret)
    const doc = await db.collection('admins').doc(payload.sub).get()
    if (!doc.exists || !isActive(doc.data())) throw new Error('removed')
    req.admin = { id: doc.id, email: field(doc.data(), 'email')?.value || payload.email, name: field(doc.data(), 'name')?.value || '' }
    next()
  } catch {
    res.status(401).json({ error: 'Please sign in again' })
  }
}

export async function changePassword(adminId, current, next) {
  const ref = db.collection('admins').doc(adminId)
  const doc = await ref.get()
  const d = doc.exists ? doc.data() : {}
  const hash = field(d, 'passwordHash')?.value
  const plain = field(d, 'password')
  const ok = hash ? await bcrypt.compare(String(current ?? ''), hash) : plain ? sameText(String(current ?? ''), plain.value) : false
  if (!ok) throw Object.assign(new Error('Current password is wrong'), { status: 400 })
  if (String(next ?? '').length < 8) throw Object.assign(new Error('New password must be at least 8 characters'), { status: 400 })
  await ref.set({ passwordHash: await hashPassword(next), passwordChangedAt: serverTime(), ...(plain ? { [plain.key]: deleteField() } : {}) }, { merge: true })
}

// used by `npm run create-admin` (writes a hashed password straight into the admins collection)
export async function createAdmin({ email, password, name }) {
  const e = norm(email)
  if (!/^\S+@\S+\.\S+$/.test(e)) throw new Error('Enter a valid email')
  if (String(password ?? '').length < 8) throw new Error('Password must be at least 8 characters')
  const existing = await findAdmin(e)
  const ref = existing ? db.collection('admins').doc(existing.id) : db.collection('admins').doc()
  await ref.set({ email: e, ...(name ? { name } : {}), passwordHash: await hashPassword(password), active: true, ...(existing ? { passwordChangedAt: serverTime() } : { createdAt: serverTime() }) }, { merge: true })
  return { id: ref.id, email: e, updated: !!existing }
}
