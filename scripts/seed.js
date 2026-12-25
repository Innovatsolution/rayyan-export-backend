// Loads the starter catalogue (categories, products, markets, company details, FAQ) into Firestore.
// Usage: npm run seed      (same as Admin › Settings › "Load starter catalogue")
import { readFileSync } from 'node:fs'
import { db } from '../src/db.js'

const seed = JSON.parse(readFileSync(new URL('../src/seed-data.json', import.meta.url), 'utf8'))
const b = db.batch()
seed.categories.forEach(({ id, ...c }) => b.set(db.collection('categories').doc(id), c))
seed.markets.forEach(m => b.set(db.collection('markets').doc(m.code), m))
b.set(db.collection('site').doc('company'), seed.company)
b.set(db.collection('site').doc('content'), { faq: seed.faq }, { merge: true })
await b.commit()
console.log(`✓ Loaded ${seed.categories.length} categories, ${seed.markets.length} markets, company details and ${seed.faq.length} FAQ`)
process.exit(0)
