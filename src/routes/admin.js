// Admin API (needs a login token). Everything the admin panel reads or changes goes through here.
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { db, docs, plain } from '../db.js'
import * as v from '../validate.js'
import { login, requireAdmin, changePassword } from '../auth.js'
import { clearContentCache } from './public.js'
import { siteData } from '../notify/index.js'

const r = Router()
const ah = fn => (req, res, next) => fn(req, res, next).catch(next)   // async errors → error handler

/* ---------- login ---------- */
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' } })
r.post('/auth/login', loginLimit, ah(async (req, res) => {
  const result = await login(req.body?.email, req.body?.password)
  if (!result) return res.status(401).json({ error: 'Wrong email or password' })
  res.json(result)
}))

r.use('/admin', requireAdmin)
r.get('/admin/me', (req, res) => res.json({ admin: req.admin }))
r.put('/admin/password', ah(async (req, res) => { await changePassword(req.admin.id, req.body?.current, req.body?.next); res.json({ ok: true }) }))

/* ---------- everything the dashboard needs in one call ---------- */
const list = async (name, n = 300) => docs(await db.collection(name).orderBy('createdAt', 'desc').limit(n).get())
r.get('/admin/data', ah(async (req, res) => {
  const [enquiries, rfqs, feedback, cats, markets, company, content, { settings }] = await Promise.all([
    list('enquiries', 1000), list('rfqs', 1000), list('feedback', 500), db.collection('categories').get(), db.collection('markets').get(),
    db.collection('site').doc('company').get(), db.collection('site').doc('content').get(), siteData()
  ])
  const strip = ({ _id, createdAt, ...d }) => d
  res.json({
    enquiries: enquiries.map(e => ({ ...strip(e), ref: e._id })),
    rfqs: rfqs.map(x => ({ ...strip(x), ref: x._id })),
    feedback: feedback.map(f => ({ ...strip(f), id: f._id })),
    categories: docs(cats).map(({ _id, ...d }) => ({ id: _id, ...d })),
    markets: docs(markets).map(({ _id, ...d }) => ({ code: _id, ...d })),
    company: plain(company.data() || {}), faq: content.data()?.faq || [], settings
  })
}))

/* ---------- enquiries & RFQs ---------- */
for (const [col, check] of [['enquiries', v.enquiryUpdate], ['rfqs', v.rfqUpdate]]) {
  r.patch(`/admin/${col}/:ref`, ah(async (req, res) => {
    const ref = db.collection(col).doc(req.params.ref)
    const doc = await ref.get()
    if (!doc.exists) return res.status(404).json({ error: 'Not found' })
    const changes = check(req.body, doc.data())
    await ref.set({ ...changes, updatedBy: req.admin.email }, { merge: true })
    res.json({ ok: true, changes })
  }))
  r.delete(`/admin/${col}/:ref`, ah(async (req, res) => { await db.collection(col).doc(req.params.ref).delete(); res.json({ ok: true }) }))
}

/* ---------- customer feedback: approve / hide / delete ---------- */
r.patch('/admin/feedback/:id', ah(async (req, res) => {
  if (!v.FEEDBACK_STATUSES.includes(req.body?.status)) return res.status(400).json({ error: 'Unknown status' })
  const ref = db.collection('feedback').doc(req.params.id)
  if (!(await ref.get()).exists) return res.status(404).json({ error: 'Not found' })
  await ref.set({ status: req.body.status, reviewedBy: req.admin.email }, { merge: true })
  clearContentCache(); res.json({ ok: true })
}))
r.delete('/admin/feedback/:id', ah(async (req, res) => { await db.collection('feedback').doc(req.params.id).delete(); clearContentCache(); res.json({ ok: true }) }))

/* ---------- content ---------- */
const changed = res => { clearContentCache(); res.json({ ok: true }) }
r.put('/admin/categories/:id', ah(async (req, res) => {
  const id = req.params.id.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60)
  if (!id) return res.status(400).json({ error: 'Bad category id' })
  await db.collection('categories').doc(id).set(v.category(req.body)); changed(res)
}))
r.delete('/admin/categories/:id', ah(async (req, res) => { await db.collection('categories').doc(req.params.id).delete(); changed(res) }))

r.put('/admin/markets/:code', ah(async (req, res) => {
  const m = v.market(req.body)
  const old = req.params.code.toUpperCase()
  if (old !== m.code) await db.collection('markets').doc(old).delete()   // code was renamed
  await db.collection('markets').doc(m.code).set(m); changed(res)
}))
r.delete('/admin/markets/:code', ah(async (req, res) => { await db.collection('markets').doc(req.params.code.toUpperCase()).delete(); changed(res) }))

r.post('/admin/reorder', ah(async (req, res) => {
  const kind = req.body?.kind === 'markets' ? 'markets' : 'categories'
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).slice(0, 300).map(String)
  const batch = db.batch()
  ids.forEach((id, i) => batch.set(db.collection(kind).doc(id), { order: i }, { merge: true }))
  await batch.commit(); changed(res)
}))

r.put('/admin/company', ah(async (req, res) => { await db.collection('site').doc('company').set(v.company(req.body)); changed(res) }))
r.put('/admin/faq', ah(async (req, res) => { await db.collection('site').doc('content').set({ faq: v.faq(req.body?.faq) }, { merge: true }); changed(res) }))
r.put('/admin/settings', ah(async (req, res) => { await db.collection('site').doc('settings').set(v.settings(req.body)); res.json({ ok: true }) }))

export default r
