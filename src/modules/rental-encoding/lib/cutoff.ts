const CUTOFF_URL = 'https://leuteriorealty.com/api/latest-sale-cutoff'

/** Encoding stays closed for this many days after the cutoff date, then opens again. */
export const CLOSED_DAYS = 2

export interface EncodingClosed {
  /** The cutoff date, YYYY-MM-DD. */
  cutoff: string
  /** First day encoding is open again, YYYY-MM-DD. */
  reopensOn: string
  /** Whole days from today until it reopens. */
  daysLeft: number
}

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

/** The cutoff date (YYYY-MM-DD) from `cut_off_date`; any time part ("2026-12-03 17:00") is ignored. */
export async function fetchCutoff(token: string): Promise<string> {
  const res = await fetch(CUTOFF_URL, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`Request failed (${res.status})`)
  return setting(await res.json(), 'cut_off_date').slice(0, 10)
}

const DAY = 86_400_000
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`)
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Today in the Philippines as YYYY-MM-DD. */
export const todayPH = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })

/**
 * Date only, no time of day: encoding is closed on the CLOSED_DAYS days after the cutoff date
 * (cutoff on the 3rd: closed on the 4th and 5th, open again on the 6th). Null when open.
 */
export function encodingClosed(cutoff: string, today = todayPH()): EncodingClosed | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoff)) return null
  const now = utc(today)
  const reopens = utc(cutoff) + (CLOSED_DAYS + 1) * DAY
  if (now > utc(cutoff) && now < reopens) {
    return { cutoff, reopensOn: iso(reopens), daysLeft: Math.round((reopens - now) / DAY) }
  }
  return null
}

export const longDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
