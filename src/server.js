// Rayyan Exports API server
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { config } from './config.js'
import publicRoutes from './routes/public.js'
import adminRoutes from './routes/admin.js'
import { bootstrap } from './bootstrap.js'
import { sitemap } from './routes/sitemap.js'

const app = express()
app.set('trust proxy', config.trustProxy ? 1 : false)
app.disable('x-powered-by')
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400
}))
// category records carry their pictures (base64), so admin requests may be up to ~1 MB
const jsonSmall = express.json({ limit: '200kb' }), jsonLarge = express.json({ limit: '1.5mb' })
app.use((req, res, next) => (req.path.startsWith('/api/admin/') ? jsonLarge : jsonSmall)(req, res, next))

app.get('/api/health', (req, res) => res.json({ ok: true, data: config.dataDriver, email: config.resend.apiKey ? 'resend' : 'off' }))
app.get(['/sitemap.xml', '/api/sitemap.xml'], sitemap)
app.use('/api', publicRoutes)
app.use('/api', adminRoutes)

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }))
// errors: show validation messages, hide internal details
app.use((err, req, res, next) => {
  const status = err.status || (err.type === 'entity.too.large' ? 413 : 500)
  if (status >= 500) console.error(err)
  res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : status === 413 && err.type ? 'Too much data in one request. Use smaller pictures.' : err.message })
})

await bootstrap()
app.listen(config.port, () => console.log(`Rayyan Exports API on http://localhost:${config.port}  (data: ${config.dataDriver}, email: ${config.resend.apiKey ? 'Resend' : 'off'})`))
