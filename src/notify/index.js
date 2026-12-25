// Sends every email for a new enquiry / RFQ / review, keeps going if one fails,
// and notes on the record whether each email went out.
import { db } from '../db.js'
import { enquiryMessages, rfqMessages } from './messages.js'
import { sendEmail } from './senders.js'

export const DEFAULT_SETTINGS = { adminEmail: '', emailAdmin: true, emailBuyer: true }

export async function siteData() {
  const [settings, company] = await Promise.all([db.collection('site').doc('settings').get(), db.collection('site').doc('company').get()])
  const co = company.data() || {}
  const s = { ...DEFAULT_SETTINGS, ...(settings.data() || {}) }
  s.adminEmail ||= co.email || ''       // fall back to the company email
  return { settings: s, company: co }
}

async function deliver(kind, doc, messages) {
  const results = await Promise.all(messages.map(async m => {
    const { replyTo, ...log } = m
    try { await sendEmail(m) }
    catch (e) { log.error = String(e.message || e).slice(0, 300); console.error(`[${kind} ${doc.ref}] ${m.ch} to ${m.to} failed:`, log.error) }
    return { ...log, ref: doc.ref, t: doc.created }
  }))
  await db.collection(kind).doc(doc.ref).set({ notified: results.map(r => ({ to: r.to, ok: !r.error, ...(r.error ? { error: r.error } : {}) })) }, { merge: true })
  // what the buyer's thank-you screen shows (no message bodies)
  return results.map(({ body, ...r }) => r)
}

export async function notifyEnquiry(en) {
  const { settings, company } = await siteData()
  const cat = en.cat ? (await db.collection('categories').doc(en.cat).get()).data() : null
  return deliver('enquiries', en, enquiryMessages(en, cat?.name || en.cat || 'General', settings, company))
}

export async function notifyRfq(r) {
  const { settings, company } = await siteData()
  return deliver('rfqs', r, rfqMessages(r, settings, company))
}

// a new review is waiting for approval
export async function notifyFeedback(fb) {
  const { settings, company } = await siteData()
  if (!settings.emailAdmin || !settings.adminEmail) return []
  const stars = '★'.repeat(fb.rating) + '☆'.repeat(5 - fb.rating)
  return deliver('feedback', { ref: fb.id, created: fb.created }, [{
    ch: 'email', to: settings.adminEmail, replyTo: fb.email || undefined,
    subject: `New customer review (${fb.rating}/5) from ${fb.name} – waiting for approval`,
    body: [`${stars}  ${fb.rating}/5`, '', fb.message, '', `Name: ${fb.name}`, `Company: ${fb.company || '—'}`, `Country: ${fb.country || '—'}`, `Email: ${fb.email || '—'}`, '',
      `Approve or hide it in the ${company.name || 'Rayyan Exports'} admin panel › Feedback. It is not shown on the website until you approve it.`].join('\n')
  }])
}
