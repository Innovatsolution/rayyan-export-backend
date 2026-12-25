// Email through Resend (resend.com). Keys come from .env: RESEND_API_KEY, MAIL_FROM
import { Resend } from 'resend'
import { config } from '../config.js'

let resend
export async function sendEmail({ to, subject, body, replyTo }) {
  if (!config.resend.apiKey) throw new Error('RESEND_API_KEY is not set')
  resend ||= new Resend(config.resend.apiKey)
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#0f1b3d;white-space:pre-line">${body.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</div>`
  const { data, error } = await resend.emails.send({ from: config.resend.from, to: [to], subject, text: body, html, ...(replyTo ? { replyTo } : {}) })
  if (error) throw new Error(`Resend: ${error.message || error.name}`)
  return data?.id
}
