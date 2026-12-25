// sitemap.xml: every page and product page, so Google can find them.
// Set SITE_URL in .env to the website address, e.g. https://www.rayyanexports.com
import { db, docs } from '../db.js'

// same rule as the website (src/lib/content.js) so the addresses match
export const slug = s => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'
const esc = s => String(s).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]))

export async function sitemap(req, res, next) {
  try {
    const site = (process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '')
    const today = new Date().toISOString().slice(0, 10)
    const cats = docs(await db.collection('categories').get()).filter(c => c.active !== false)
    const urls = [
      ['/', '1.0'], ['/products', '0.9'], ['/rfq', '0.7'], ['/why-us', '0.5'], ['/feedback', '0.6'], ['/contact', '0.6'],
      ...cats.map(c => [`/products/${c._id}`, '0.8']),
      ...cats.flatMap(c => (c.products || []).map(p => [`/products/${c._id}/${slug(p.name)}`, '0.8']))
    ]
    res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      urls.map(([path, pr]) => `  <url><loc>${esc(site + path)}</loc><lastmod>${today}</lastmod><priority>${pr}</priority></url>`).join('\n') +
      `\n</urlset>\n`)
  } catch (e) { next(e) }
}
