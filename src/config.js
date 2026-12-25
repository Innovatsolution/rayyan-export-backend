// All settings come from .env (see .env.example)
import dotenv from 'dotenv'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

// Load .env from the backend project folder (next to package.json), whatever folder you start from
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envFile = path.join(root, '.env')
if (fs.existsSync(envFile)) {
  dotenv.config({ path: envFile })
  console.log(`ℹ  Loaded settings from ${envFile}`)
} else {
  const hint = ['.env.txt', '.env.example', 'env', '.env.local'].map(n => path.join(root, n)).find(f => fs.existsSync(f))
  console.warn(`⚠  No .env file found at ${envFile}`)
  if (hint?.endsWith('.env.txt')) console.warn('   Found ".env.txt" – Windows added a hidden .txt extension. Rename it to exactly ".env".')
  else if (hint) console.warn(`   Found "${path.basename(hint)}" – copy it to a file named exactly ".env" and put your values there.`)
}

const env = process.env
const bool = (v, d = false) => v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase())

export const config = {
  port: +env.PORT || 4000,
  corsOrigins: (env.CORS_ORIGIN || 'http://localhost:5173').split(',').map(s => s.trim()).filter(Boolean),
  jwtSecret: env.JWT_SECRET || '',
  jwtHours: +env.JWT_HOURS || 12,

  // "firestore" (default) or "memory" (local testing only: data is lost on restart)
  dataDriver: (env.DATA_DRIVER || 'firestore').toLowerCase(),
  firebase: {
    projectId: env.FIREBASE_PROJECT_ID,
    clientEmail: env.FIREBASE_CLIENT_EMAIL,
    privateKey: (env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    credentialsFile: env.GOOGLE_APPLICATION_CREDENTIALS
  },

  resend: { apiKey: env.RESEND_API_KEY || '', from: env.MAIL_FROM || 'Rayyan Exports <onboarding@resend.dev>' },
  trustProxy: bool(env.TRUST_PROXY, true)
}

if (!config.jwtSecret || config.jwtSecret.length < 24) {
  if (env.NODE_ENV === 'production') throw new Error('Set JWT_SECRET in .env (at least 24 random characters)')
  config.jwtSecret ||= 'dev-only-secret-change-me-please-0123456789'
  console.warn('⚠  JWT_SECRET is missing or short – fine for local testing, set a long random value in production.')
}
