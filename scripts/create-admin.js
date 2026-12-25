// Creates an admin (or resets the password of an existing one) in the Firestore "admins" collection.
// Usage:  npm run create-admin -- owner@rayyanexports.com "a-strong-password" "Owner name"
import { createAdmin } from '../src/auth.js'
import { config } from '../src/config.js'

const [email, password, name] = process.argv.slice(2)
if (!email || !password) {
  console.log('Usage: npm run create-admin -- <email> <password> [name]')
  process.exit(1)
}
if (config.dataDriver === 'memory') { console.log('DATA_DRIVER=memory: use TEST_ADMIN_EMAIL and TEST_ADMIN_PASSWORD in .env instead (memory data is not shared between processes).'); process.exit(1) }
try {
  const a = await createAdmin({ email, password, name })
  console.log(`✓ Admin ${a.updated ? 'password updated' : 'created'}: ${a.email} (document admins/${a.id})`)
  process.exit(0)
} catch (e) { console.error('✗', e.message); process.exit(1) }
