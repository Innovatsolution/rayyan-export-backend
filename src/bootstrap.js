// Runs once when the server starts.
// Only accounts in the Firestore "admins" collection can sign in; nothing is created automatically.
// In memory mode (local testing) a test admin can be added from TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD.
import { db } from './db.js'
import { config } from './config.js'

export async function bootstrap() {
  if (config.dataDriver === 'memory' && process.env.TEST_ADMIN_EMAIL && process.env.TEST_ADMIN_PASSWORD) {
    await db.collection('admins').doc('test-admin').set({ email: process.env.TEST_ADMIN_EMAIL, password: process.env.TEST_ADMIN_PASSWORD, name: 'Test admin' })
    console.log(`ℹ  Memory mode: test admin ${process.env.TEST_ADMIN_EMAIL}`)
    return
  }
  const admins = await db.collection('admins').limit(1).get()
  if (admins.empty) console.warn('⚠  The "admins" collection is empty – nobody can sign in yet. Add a document with "email" and "password" fields in the Firebase console (see README).')
}
