// Email text for new enquiries and RFQs.
// Same wording as src/lib/notify.js (used for the demo previews on the website).
const qtyText = e => `${e.qty} × ${e.unit}`

export function enquiryMessages(en, catName, s, company) {
  const name = company?.name || 'Rayyan Exports'
  const out = []
  if (s.emailAdmin && s.adminEmail) out.push({ ch: 'email', to: s.adminEmail,
    subject: `New export enquiry ${en.ref}: ${en.product || catName} – ${en.country}`,
    body: [`Company: ${en.company}`, `Contact: ${en.name}`, `Phone: ${en.phone}`, `Email: ${en.email}`, '',
      `Category: ${catName}`, `Product: ${en.product || '—'}`, `Quantity: ${qtyText(en)}`, `Incoterms: ${en.inco}`,
      `Destination: ${en.port || 'To confirm'}, ${en.country}`, `Sample needed: ${en.sample}`, `Message: ${en.msg || '—'}`].join('\n'), replyTo: en.email })
  if (en.updates && s.emailBuyer) out.push({ ch: 'email', to: en.email, subject: `We received your enquiry (${en.ref}) – ${name}`,
    body: `Dear ${en.name},\n\nThank you for your interest in ${en.product || catName}. Your enquiry ${en.ref} for ${qtyText(en)} to ${en.country} (${en.inco}) has been registered. Our export team will send you a quotation within 24 hours.\n\nRegards,\nExport Desk, ${name}\n${company?.phone || ''}  ${company?.email || ''}` })
  return out
}

export function rfqMessages(r, s, company) {
  const name = company?.name || 'Rayyan Exports'
  const lines = r.items.map((it, i) => `${i + 1}. ${it.product} – ${it.qty} × ${it.unit}, ${it.packing}${it.specs ? ` (${it.specs})` : ''}`).join('\n')
  const out = []
  if (s.emailAdmin && s.adminEmail) out.push({ ch: 'email', to: s.adminEmail,
    subject: `New RFQ ${r.ref}: ${r.items.length} item(s) – ${r.company}, ${r.country}`,
    body: [`Company: ${r.company}`, `Contact: ${r.name}`, `Phone: ${r.phone}`, `Email: ${r.email}`, '', 'Items:', lines, '',
      `Destination: ${r.port}, ${r.country}`, `Incoterms: ${r.inco}`, `Required by: ${r.by || 'Not given'}`,
      `Target price: ${r.target || '—'}`, `Payment terms: ${r.payment || '—'}`, `Notes: ${r.msg || '—'}`].join('\n'), replyTo: r.email })
  if (s.emailBuyer) out.push({ ch: 'email', to: r.email, subject: `Your request for quotation ${r.ref} – ${name}`,
    body: `Dear ${r.name},\n\nThank you for your request for quotation ${r.ref}. We have received ${r.items.length} item(s) for delivery to ${r.port}, ${r.country} (${r.inco}):\n\n${lines}\n\nOur export team will send a priced quotation within 24 hours.\n\nRegards,\nExport Desk, ${name}\n${company?.phone || ''}  ${company?.email || ''}` })
  return out
}
