/**
 * Emails go through the small Node mail server in `server/` (browsers cannot speak SMTP, and the
 * SMTP password must stay on a server). Set VITE_MAIL_API_URL to where it is deployed.
 */
// Local dev: the Express server in /server. Deployed on Vercel: the same-origin /api functions
// (leave VITE_MAIL_API_URL unset), or set it to wherever the mail server is hosted.
const MAIL_API = (import.meta.env.VITE_MAIL_API_URL as string | undefined) ?? (import.meta.env.DEV ? 'http://localhost:8787' : '')

/** Sends the Rent.ph Cares "Token of Appreciation" (certificate attached) to a non-Filipino Homes partner agent. */
export async function sendAppreciation(to: string, name: string, token: string, certId = ''): Promise<void> {
  let res: Response
  try {
    res = await fetch(`${MAIL_API}/api/send-appreciation`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ to, name, certId }),
    })
  } catch {
    throw new Error(`the mail server at ${MAIL_API} is not reachable. Start it with "npm start" in the server folder`)
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`
    try { msg = ((await res.json()) as { error?: string }).error || msg } catch { /* not JSON */ }
    throw new Error(msg)
  }
}

export interface RentalCertificateInput {
  /** The tenant agent who recorded the sale (receives the certificate). */
  to: string
  name: string
  propertyCode: string
  unit: string
  listing: string
  tenantName: string
  tenantEmail: string
  tenantPhone: string
  startDate: string
  endDate: string
  amount: string
  /** `pa_cert_id` (RPH-PA...), printed faded in the bottom right corner of the certificate. */
  certId?: string
}

/**
 * Emails the tenant agent their rental certificate (PDF) with the Tenant Details. The server works
 * out which pin design applies (Rent Manager, Certified Rent Manager, RM Pro or RM Pro Elite).
 * Resolves to the tier that was used.
 */
export async function sendRentalCertificate(input: RentalCertificateInput, token: string): Promise<string> {
  let res: Response
  try {
    res = await fetch(`${MAIL_API}/api/send-rental-certificate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(input),
    })
  } catch {
    throw new Error(`the mail server at ${MAIL_API} is not reachable. Start it with "npm start" in the server folder`)
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; tier?: string }
  if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
  return body.tier ?? ''
}
