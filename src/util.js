import { db } from './db.js'

// Local time stamp shown in the admin panel, e.g. 2026-12-25T11:40 (India time)
export function nowStamp(tz = process.env.TIMEZONE || 'Asia/Kolkata') {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

// Running numbers: RX-1001, RX-1002 … and RQ-1001 … kept in site/counters
export async function nextRef(key, prefix, start = 1001) {
  const ref = db.collection('site').doc('counters')
  const n = await db.runTransaction(async t => {
    const snap = await t.get(ref)
    const next = (snap.exists && snap.data()[key]) ? snap.data()[key] + 1 : start
    t.set(ref, { [key]: next }, { merge: true })
    return next
  })
  return `${prefix}-${n}`
}
