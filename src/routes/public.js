// Public API used by the website (no login).
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { db, docs, plain, serverTime } from '../db.js'
import * as v from '../validate.js'
import { notifyEnquiry, notifyRfq, notifyFeedback } from '../notify/index.js'
import { nowStamp, nextRef } from '../util.js'

const r = Router()
const formLimit = rateLimit({ windowMs: 10 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests, please try again in a few minutes' } })

// short cache so a busy home page does not read Firestore on every visit
let cache = { at: 0, data: null }
export const clearContentCache = () => { cache = { at: 0, data: null } }

r.get('/content', async (req, res, next) => {
  try {
    if (!cache.data || Date.now() - cache.at > 60_000) {
      const [cats, markets, company, content, reviews] = await Promise.all([
        db.collection('categories').get(), db.collection('markets').get(),
        db.collection('site').doc('company').get(), db.collection('site').doc('content').get(),
        db.collection('feedback').where('status', '==', 'approved').limit(200).get()
      ])
      const byOrder = (a, b) => (a.order ?? 99) - (b.order ?? 99)
      cache = {
        at: Date.now(),
        data: {
          categories: docs(cats).map(({ _id, ...d }) => ({ id: _id, ...d })).filter(c => c.active !== false).sort(byOrder),
          markets: docs(markets).map(({ _id, ...d }) => ({ code: _id, ...d })).filter(m => m.active !== false).sort(byOrder),
          company: plain(company.data() || {}),
          faq: content.data()?.faq || [],
          // approved reviews only, newest first; the reviewer's email is never sent to the website
          feedback: docs(reviews).map(({ _id, name, company, country, rating, message, created }) => ({ id: _id, name, company, country, rating, message, created }))
            .sort((a, b) => (b.created || '').localeCompare(a.created || '')).slice(0, 60)
        }
      }
    }
    res.set('Cache-Control', 'no-cache').json(cache.data)   // server keeps its own 60 s copy; browsers always ask, so admin changes show at once
  } catch (e) { next(e) }
})

r.post('/enquiries', formLimit, async (req, res, next) => {
  try {
    const data = v.enquiry(req.body)
    const ref = await nextRef('enquiry', 'RX')
    const enquiry = { ...data, ref, status: 'New', created: nowStamp(), notes: '' }
    await db.collection('enquiries').doc(ref).set({ ...enquiry, createdAt: serverTime() })
    const sent = await notifyEnquiry(enquiry)
    res.status(201).json({ enquiry, sent })
  } catch (e) { next(e) }
})

r.post('/rfqs', formLimit, async (req, res, next) => {
  try {
    const data = v.rfq(req.body)
    const ref = await nextRef('rfq', 'RQ')
    const rfq = { ...data, ref, status: 'New', created: nowStamp(), notes: '' }
    await db.collection('rfqs').doc(ref).set({ ...rfq, createdAt: serverTime() })
    const sent = await notifyRfq(rfq)
    res.status(201).json({ rfq, sent })
  } catch (e) { next(e) }
})

const feedbackLimit = rateLimit({ windowMs: 10 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many reviews from this connection, please try again later' } })
r.post('/feedback', feedbackLimit, async (req, res, next) => {
  try {
    const data = v.feedback(req.body)
    const ref = db.collection('feedback').doc()
    const fb = { ...data, id: ref.id, status: 'pending', created: nowStamp() }
    await ref.set({ ...data, status: 'pending', created: fb.created, createdAt: serverTime() })
    notifyFeedback(fb).catch(e => console.error('feedback email failed:', e.message))   // don't make the customer wait
    res.status(201).json({ ok: true })
  } catch (e) { next(e) }
})

export default r
