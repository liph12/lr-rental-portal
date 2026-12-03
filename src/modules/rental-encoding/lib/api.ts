const API_BASE = 'https://leuteriorealty.com/api'

export async function apiGet<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`Request failed (${res.status})`)
  return res.json() as Promise<T>
}

export type Slip = Record<string, unknown>

export type SlipKind = 'listing' | 'tenant'

/**
 * The list endpoint returns two groups: `listing_agent_comm_slips` (client = property owner)
 * and `tenant_agent_comm_slips` (client = tenant). Rows are tagged with `_kind`.
 */
export async function fetchCommSlips(token: string): Promise<{ slips: Slip[]; agentId: string; agentEmail: string }> {
  const json = await apiGet<Record<string, unknown>>('/rental/rm-rental-comm-slips', token)
  const rows = (key: string, kind: SlipKind): Slip[] =>
    Array.isArray(json?.[key])
      ? (json[key] as Slip[]).map((r) => ({ ...r, _kind: kind }))
      : []
  // `agent_data` describes the logged-in agent.
  const agent = json?.agent_data as { id?: unknown; email?: unknown } | undefined
  const id = agent?.id
  return {
    slips: [...rows('listing_agent_comm_slips', 'listing'), ...rows('tenant_agent_comm_slips', 'tenant')],
    agentId: id === undefined || id === null ? '' : String(id),
    agentEmail: typeof agent?.email === 'string' ? agent.email : '',
  }
}

export async function fetchCommSlip(serial: string, token: string): Promise<Slip> {
  const json = await apiGet<unknown>(
    `/rental/rental-comm-slip/${encodeURIComponent(serial)}`,
    token,
  )
  const data = (json as { data?: unknown } | null)?.data
  return (data && typeof data === 'object' ? data : json) as Slip
}

export interface UploadResult {
  status: number
  ok: boolean
  body: string
}

// ---- File upload (manual entries) -------------------------------------------------------------

export const UPLOAD_URL = 'https://api.leuteriorealty.com/lr/v2/public/api/upload-files'
const S3_BASE = 'https://filipinohomes123.s3.ap-southeast-1.amazonaws.com/'

/** The upload API returns what the S3 handler gave back: a full URL, or a path/file name in the bucket. */
function toFileUrl(v: unknown): string {
  const s = String(v ?? '').trim()
  if (/^https?:\/\//i.test(s)) return s
  const path = s.replace(/^\/+/, '')
  return S3_BASE + (path.includes('/') ? path : `lr-rental-report/files/${path}`)
}

/** POST /upload-files (multipart `files[]`); resolves to one URL per file, in the same order. */
export async function uploadFiles(files: File[], token: string): Promise<string[]> {
  const body = new FormData()
  files.forEach((f) => body.append('files[]', f))
  const res = await fetch(UPLOAD_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    body,
  })
  if (!res.ok) throw new Error(`File upload failed (HTTP ${res.status})`)
  const paths: unknown = await res.json()
  if (!Array.isArray(paths) || paths.length !== files.length) throw new Error('File upload returned an unexpected response')
  return paths.map(toFileUrl)
}

// ---- Record-sale submission ------------------------------------------------------------

/** Where a sale is posted, by the kind of commission slip it was recorded from. */
export type SaleRoute = 'listing' | 'tenant' | 'solo'
export const SALE_URLS: Record<SaleRoute, string> = {
  /** Listing-agent slip whose tenant agent is a member (owner details only). */
  listing: 'https://leuteriorealty.com/api/rental/store-listing-agent-sale',
  tenant: 'https://leuteriorealty.com/api/rental/store-tenant-agent-sale',
  /** Listing-agent slip with no partner agent: owner AND tenant details are entered. */
  solo: 'https://leuteriorealty.com/api/rental/store-solo-agent-sale',
}

/** Sale payload: strings, plus `proof_of_transaction` which is a list of file URLs. */
export type SaleFields = Record<string, string | string[] | null>

export async function storeSale(
  kind: SaleRoute,
  fields: SaleFields,
  token: string,
): Promise<UploadResult> {
  const res = await fetch(SALE_URLS[kind], {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(fields),
  })
  return { status: res.status, ok: res.ok, body: await res.text() }
}

/** Renders the record-sale request as raw HTTP text. */
export function describeRequest(kind: SaleRoute, fields: SaleFields, token: string): string {
  const url = new URL(SALE_URLS[kind])
  return [
    `POST ${url.pathname} HTTP/1.1`,
    `Host: ${url.host}`,
    `Authorization: Bearer ${token.slice(0, 7)}••••••••`,
    'Accept: application/json',
    'Content-Type: application/json',
    '',
    JSON.stringify(fields, null, 2),
  ].join('\n')
}

// ---- Mark the property as Rented on rent.ph -----------------------------------------------

export const RENTED_URL = 'https://api.rent.ph/api/v1/public/mark-as-rented'

export interface RentedInput {
  /** Email of the agent who recorded the sale. */
  email: string
  propertyCode: string
  /** The lessee is the tenant. */
  lesseeName: string
  lesseeEmail: string
  startDate: string
  endDate: string
  /** The commission received. */
  amount: string
  /** URL string of the generated commission slip image (`pot_link`), sent as `report_slip`. */
  reportSlipUrl: string
  /** Certificate ids (`po_cert_id`, `la_cert_id`, `te_cert_id`, and `pa_cert_id` for tenant agents). */
  certIds?: Record<string, string>
}

/**
 * Certificate ids sent with mark-as-rented: RPH-{PO|LA|TE}{listing_agent_memberid}-{slip id}, plus
 * RPH-PA... for a tenant agent's sale or a non-FH partner agent's. `slipId` is the commission slip row's database id.
 */
export function certificateIds(
  listingAgentMemberId: string,
  slipId: string | number,
  withPartnerId: boolean,
): Record<string, string> {
  const id = (kind: string) => `RPH-${kind}${listingAgentMemberId}-${slipId}`
  return {
    po_cert_id: id('PO'),
    la_cert_id: id('LA'),
    te_cert_id: id('TE'),
    ...(withPartnerId ? { pa_cert_id: id('PA') } : {}),
  }
}

function rentedFields(i: RentedInput): Record<string, string> {
  return {
    email: i.email,
    property_rph_id: i.propertyCode,
    lessee_name: i.lesseeName,
    lessee_emails: i.lesseeEmail,
    start_date: i.startDate,
    end_date: i.endDate,
    amount: i.amount,
    report_slip: i.reportSlipUrl,
    ...i.certIds,
  }
}

/** multipart/form-data. The key comes from `.env.local` (VITE_RENT_PH_API_KEY); Vite inlines it into the bundle. */
export async function markPropertyRented(i: RentedInput): Promise<UploadResult> {
  const key = import.meta.env.VITE_RENT_PH_API_KEY as string | undefined
  if (!key) throw new Error('VITE_RENT_PH_API_KEY is not set (add it to .env.local and restart the dev server).')
  const form = new FormData()
  for (const [k, v] of Object.entries(rentedFields(i))) form.append(k, v)
  // No Content-Type header: the browser adds the multipart boundary.
  const res = await fetch(RENTED_URL, {
    method: 'POST',
    headers: { 'X-Api-Key': key, Accept: 'application/json' },
    body: form,
  })
  return { status: res.status, ok: res.ok, body: await res.text() }
}

export function describeRentedRequest(i: RentedInput): string {
  const url = new URL(RENTED_URL)
  return [
    `POST ${url.pathname} HTTP/1.1`,
    `Host: ${url.host}`,
    'X-Api-Key: ••••••••',
    'Content-Type: multipart/form-data',
    '',
    ...Object.entries(rentedFields(i)).map(([k, v]) => `${k}: ${v}`),
  ].join('\n')
}
