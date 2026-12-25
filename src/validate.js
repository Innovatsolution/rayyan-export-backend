// Cleans and checks what the website sends. Anything not listed here is dropped.
const s = (v, max) => String(v ?? '').trim().slice(0, max)
const isEmail = v => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)
const isPhone = v => /^\+?[\d\s()-]{8,20}$/.test(v)
const fail = msg => { throw Object.assign(new Error(msg), { status: 400 }) }

function contact(b) {
  const d = { company: s(b.company, 200), name: s(b.name, 200), phone: s(b.phone, 40), email: s(b.email, 200).toLowerCase(), country: s(b.country, 100), port: s(b.port, 120) || 'To confirm', inco: s(b.inco, 10), msg: s(b.msg, 3000) }
  if (!d.company) fail('Enter your company name')
  if (!d.name) fail('Enter a contact name')
  if (!isPhone(d.phone)) fail('Enter a phone number with country code')
  if (!isEmail(d.email)) fail('Enter a valid email')
  return d
}

export function enquiry(b = {}) {
  const d = { ...contact(b), cat: s(b.cat, 80), product: s(b.product, 120), qty: s(b.qty, 20), unit: s(b.unit, 40), sample: s(b.sample, 5) || 'No', updates: b.updates !== false }
  if (!(+d.qty > 0)) fail('Enter a quantity')
  return d
}

export function rfq(b = {}) {
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 50).map(it => ({
    cat: s(it.cat, 80), product: s(it.product, 120), qty: s(it.qty, 20), unit: s(it.unit, 40), packing: s(it.packing, 80), specs: s(it.specs, 300), price: ''
  })).filter(it => it.product)
  if (!items.length) fail('Add at least one product')
  if (items.some(it => !(+it.qty > 0))) fail('Enter a quantity for every product')
  const d = { ...contact(b), items, by: s(b.by, 20), target: s(b.target, 200), payment: s(b.payment, 120), currency: 'USD', validity: '' }
  if (d.port === 'To confirm') fail('Enter the destination port')
  return d
}

// ---- customer feedback (reviews) ----
export function feedback(b = {}) {
  const d = { name: s(b.name, 100), company: s(b.company, 120), country: s(b.country, 100), email: s(b.email, 200).toLowerCase(), rating: Math.round(+b.rating), message: s(b.message, 1000) }
  if (!d.name) fail('Enter your name')
  if (!(d.rating >= 1 && d.rating <= 5)) fail('Choose a rating from 1 to 5 stars')
  if (d.message.length < 10) fail('Please write a few words about your experience')
  if (d.email && !isEmail(d.email)) fail('Enter a valid email or leave it empty')
  if (b.consent !== true) fail('Please agree that your review can be shown on the website')
  return d
}
export const FEEDBACK_STATUSES = ['pending', 'approved', 'hidden']

// ---- admin edits ----
const ENQ_STATUSES = ['New', 'Contacted', 'Quotation sent', 'Order confirmed', 'Lost']
const RFQ_STATUSES = ['New', 'Under review', 'Quotation sent', 'Accepted', 'Rejected']

export function enquiryUpdate(b = {}) {
  const d = {}
  if (ENQ_STATUSES.includes(b.status)) d.status = b.status
  if (typeof b.notes === 'string') d.notes = s(b.notes, 3000)
  return d
}
export function rfqUpdate(b = {}, current) {
  const d = {}
  if (RFQ_STATUSES.includes(b.status)) d.status = b.status
  for (const k of ['notes', 'currency', 'validity']) if (typeof b[k] === 'string') d[k] = s(b[k], k === 'notes' ? 3000 : 20)
  if (Array.isArray(b.items) && current?.items) d.items = current.items.map((it, i) => ({ ...it, price: s(b.items[i]?.price, 20) }))
  return d
}

const color = v => /^#[0-9a-f]{6}$/i.test(v) ? v : '#00429a'
const url = v => { const x = s(v, 2000); return /^https?:\/\//.test(x) ? x : '' }

// Pictures are stored inside the category record as base64 data URLs (no file storage).
// Firestore allows at most 1 MiB per record, so each picture and the whole category are size-checked.
const MAX_IMAGE = 300 * 1024
const image = v => {
  const x = String(v ?? '')
  if (!x) return ''
  if (/^https?:\/\//.test(x)) return x.slice(0, 2000)                        // a link to a picture elsewhere is also fine
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x)) fail('Pictures must be JPG, PNG or WebP')
  if (x.length > MAX_IMAGE) fail('A picture is too large. Please use a smaller image.')
  return x
}
export const MAX_RECORD = 950 * 1024
export function checkSize(record, what = 'This category') {
  const size = Buffer.byteLength(JSON.stringify(record))
  if (size > MAX_RECORD) fail(`${what} is ${Math.round(size / 1024)} KB, above the 950 KB limit for one record. Remove some photos or use smaller ones.`)
  return size
}
export function category(b = {}) {
  const ar = b.ar || {}
  const names = new Set()
  const products = (Array.isArray(b.products) ? b.products : []).slice(0, 200).map(p => ({
    name: s(p.name, 120), ar: s(p.ar, 120), desc: s(p.desc, 2000), descAr: s(p.descAr, 2000), moq: s(p.moq, 60), moqAr: s(p.moqAr, 60), photo: image(p.photo), popular: !!p.popular
  })).filter(p => p.name && !names.has(p.name.toLowerCase()) && names.add(p.name.toLowerCase()))
  const d = {
    name: s(b.name, 120), desc: s(b.desc, 500), highlight: s(b.highlight, 120),
    ar: { name: s(ar.name, 120), desc: s(ar.desc, 500), highlight: s(ar.highlight, 120) },
    color: color(b.color), icon: s(b.icon, 40) || 'bi-box-seam', cover: s(b.cover, 120), image: image(b.image),
    active: b.active !== false, order: Number.isFinite(+b.order) ? +b.order : 99, products
  }
  if (!d.name) fail('Category name is required')
  checkSize(d)
  return d
}
export function market(b = {}) {
  const ar = b.ar || {}
  const d = { code: s(b.code, 3).toUpperCase(), country: s(b.country, 100), location: s(b.location, 200), ar: { country: s(ar.country, 100), location: s(ar.location, 200) }, active: b.active !== false, order: Number.isFinite(+b.order) ? +b.order : 99 }
  if (!/^[A-Z]{2,3}$/.test(d.code)) fail('Country code must be 2–3 letters')
  if (!d.country) fail('Country name is required')
  return d
}
export function company(b = {}) {
  const ar = b.ar || {}
  const out = { name: s(b.name, 120) || 'Rayyan Exports', ar: { tagline: s(ar.tagline, 200), address: s(ar.address, 400), hours: s(ar.hours, 120) } }
  for (const k of ['tagline', 'phone', 'whatsapp', 'email', 'address', 'hours']) out[k] = s(b[k], k === 'address' ? 400 : 200)
  for (const k of ['instagram', 'facebook', 'linkedin']) out[k] = url(b[k])
  return out
}
export function faq(list = []) {
  return (Array.isArray(list) ? list : []).slice(0, 50).map(f => ({ q: s(f.q, 300), a: s(f.a, 2000), qAr: s(f.qAr, 300), aAr: s(f.aAr, 2000) })).filter(f => f.q)
}
export function settings(b = {}) {
  const adminEmail = s(b.adminEmail, 200)
  if (adminEmail && !isEmail(adminEmail)) fail('Enter a valid alert email')
  return { adminEmail, emailAdmin: !!b.emailAdmin, emailBuyer: !!b.emailBuyer }
}
