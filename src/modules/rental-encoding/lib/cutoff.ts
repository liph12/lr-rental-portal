const CUTOFF_URL = 'https://leuteriorealty.com/api/latest-sale-cutoff'

/** Encoding stays closed for this many days after the cutoff, then opens again. */
export const CLOSED_DAYS = 2

export interface EncodingClosed {
  /** The cutoff moment that closed encoding. */
  cutoff: Date
  /** When encoding opens again. */
  reopensAt: Date
}

interface Cutoff { date: string; time: string }

/** A value from `{ key }`, `{ data: { key } }`, `{ settings: { key } }` or a list of `{ key|name, value }` rows. */
function setting(json: unknown, key: string): string {
  const read = (o: unknown): unknown => {
    if (Array.isArray(o)) {
      const row = o.find((r) => r && [r.key, r.name, r.setting].includes(key))
      return row?.value
    }
    return o && typeof o === 'object' ? (o as Record<string, unknown>)[key] : undefined
  }
  const root = json as { data?: unknown; settings?: unknown } | null
  const v = read(json) ?? read(root?.data) ?? read(root?.settings)
  return v === undefined || v === null ? '' : String(v).trim()
}

export async function fetchCutoff(token: string): Promise<Cutoff> {
  const res = await fetch(CUTOFF_URL, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`Request failed (${res.status})`)
  const json = await res.json()
  return { date: setting(json, 'cut_off_date'), time: setting(json, 'cut_off_time') }
}

/** "17:00", "17:00:00" or "5:00 PM" -> "17:00:00". */
function normalizeTime(t: string): string {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(t.trim())
  if (!m) return ''
  let h = Number(m[1])
  const pm = m[4]?.toLowerCase()
  if (pm === 'pm' && h < 12) h += 12
  if (pm === 'am' && h === 12) h = 0
  return `${String(h).padStart(2, '0')}:${m[2]}:${m[3] ?? '00'}`
}

/**
 * The cutoff is a Philippine Time (Asia/Manila, UTC+8, no DST) date and time. From that moment
 * encoding is closed for CLOSED_DAYS days. Null when encoding is open or the settings are unusable.
 */
export function encodingClosed(c: Cutoff, now = new Date()): EncodingClosed | null {
  // `cut_off_date` may already carry the time ("2026-12-03 17:00"); `cut_off_time` ("5:00 PM") is the fallback.
  const date = c.date.slice(0, 10)
  const time = normalizeTime(/\d{1,2}:\d{2}/.test(c.date.slice(10)) ? c.date.slice(10) : c.time)
  if (!time || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const cutoff = new Date(`${date}T${time}+08:00`)
  if (Number.isNaN(cutoff.getTime())) return null
  const reopensAt = new Date(cutoff.getTime() + CLOSED_DAYS * 86_400_000)
  return now >= cutoff && now < reopensAt ? { cutoff, reopensAt } : null
}

const PH = 'Asia/Manila'
export const longDateTime = (d: Date) =>
  d.toLocaleString('en-US', {
    timeZone: PH, year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }) + ' (PH time)'

/** "1 day 4 hours", "3 hours", "20 minutes". */
export function timeLeft(until: Date, now = new Date()): string {
  const mins = Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000))
  const days = Math.floor(mins / 1440)
  const hours = Math.floor((mins % 1440) / 60)
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
  if (days) return hours ? `${plural(days, 'day')} ${plural(hours, 'hour')}` : plural(days, 'day')
  if (hours) return plural(hours, 'hour')
  return plural(mins % 60 || mins, 'minute')
}
