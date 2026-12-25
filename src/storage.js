// Saves uploaded pictures. Firebase Storage in production; a local ./uploads folder in memory mode.
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { bucket } from './db.js'
import { config } from './config.js'

const safeName = n => n.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image'
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }

export async function saveImage(file, folder, req) {
  const ext = EXT[file.mimetype]
  if (!ext) throw Object.assign(new Error('Only JPG, PNG, WebP or GIF images can be uploaded'), { status: 400 })
  const dir = folder === 'categories' ? 'categories' : 'products'
  const name = `${dir}/${Date.now()}-${safeName(file.originalname)}.${ext}`

  if (bucket) {
    // a download token makes the file viewable by link without opening the bucket to the public
    const token = crypto.randomUUID()
    await bucket.file(name).save(file.buffer, {
      resumable: false, contentType: file.mimetype,
      metadata: { cacheControl: 'public,max-age=31536000', metadata: { firebaseStorageDownloadTokens: token } }
    })
    return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(name)}?alt=media&token=${token}`
  }
  if (config.dataDriver !== 'memory') throw Object.assign(new Error('Set FIREBASE_STORAGE_BUCKET in .env to upload pictures'), { status: 500 })
  const full = path.join(process.cwd(), 'uploads', name)
  await fs.mkdir(path.dirname(full), { recursive: true })
  await fs.writeFile(full, file.buffer)
  const base = config.publicUrl || `${req.protocol}://${req.get('host')}`
  return `${base}/uploads/${name}`
}
