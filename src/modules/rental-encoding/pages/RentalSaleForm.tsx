import { useEffect, useState } from 'react'
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogContent,
  InputAdornment,
  MenuItem,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined'
import { getDefaultUserRoute } from '../lib/auth'
import { sendAppreciation, sendRentalCertificate } from '../lib/mail'
import FilePicker from '../components/FilePicker'
import CommissionSlip from '../components/CommissionSlip'
import { COUNTRIES, DEFAULT_COUNTRY } from '../lib/countries'
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import {
  describeRentedRequest,
  describeRequest,
  fetchCommSlip,
  certificateIds,
  fetchCommSlips,
  markPropertyRented,
  storeSale,
  uploadFiles,
  type SaleFields,
  type Slip,
} from '../lib/api'

const FIELDS = [
  // Sales details
  'agentName', 'propertyType', 'unitType', 'size', 'commission',
  'reservationDate', 'startDate', 'endDate', 'remarks', 'commissionStatus',
  'unitNo', 'rate', 'partnerAgent', 'propertyAddress', 'propertyCode', 'partnerAmount',
  // Client details
  'firstName', 'middleName', 'lastName', 'email', 'birthdate', 'address',
  'gender', 'mobile', 'country',
  // Tenant details (listing-agent slips carry both an owner and a tenant)
  'tFirstName', 'tMiddleName', 'tLastName', 'tEmail', 'tBirthdate', 'tAddress',
  'tGender', 'tMobile', 'tCountry',
] as const
type Key = (typeof FIELDS)[number]
type FormState = Record<Key, string>

const emptyForm = (): FormState => ({
  ...(Object.fromEntries(FIELDS.map((k) => [k, ''])) as FormState),
  country: DEFAULT_COUNTRY,
  tCountry: DEFAULT_COUNTRY,
})

/** First non-empty value among candidate keys (API field names are unconfirmed). */
function pick(o: Slip, ...keys: string[]): string {
  for (const k of keys) {
    const v = o[k]
    if (v !== null && v !== undefined && v !== '') return String(v)
  }
  return ''
}

const PROPERTY_TYPES = [
  { id: '1', name: 'Condominiums', color: '#5FBED7' },
  { id: '3', name: 'Commercial', color: '#54626F' },
  { id: '4', name: 'Industrial', color: '#6ADA8E' },
  { id: '8', name: 'Apartment', color: '#702670' },
  { id: '9', name: 'Beach House', color: '#D65282' },
  { id: '10', name: 'House & Lot', color: '#4F42B5' },
  { id: '11', name: 'Townhouse', color: '#7B4259' },
  { id: '14', name: 'Lot Only', color: '#F1CC79' },
  { id: '15', name: 'Farm Land', color: '#01ae01' },
  { id: '16', name: 'Warehouse', color: '#5FBED7' },
  { id: '17', name: 'Colombary', color: '#F1CC79' },
  { id: '18', name: 'Dormitory', color: '#F1CC79' },
  { id: '19', name: 'Office Space', color: '#54626F' },
  { id: '20', name: 'Parking', color: '#5FBED7' },
]
const CONDO_ID = '1'
// Unit types only apply to condominiums.
const CONDO_TYPES = ['Studio', 'Parking', '1 Bedroom', '2 Bedroom', '3 Bedroom', 'Loft', 'Penthouse']

const isTenant = (s: Slip | null) => !!s && s._kind === 'tenant'

/** On a listing-agent slip whose tenant agent is a member (`tenant_agent_kind` = "member"),
 *  the tenant is handled on that agent's own tenant-agent slip: only the owner is filled in. */
/**
 * A collaboration slip whose partner (tenant) agent is NOT a Filipino Homes member
 * (`tenant_agent_kind` = "other"): they get a Rent.ph Cares Token of Appreciation by email.
 * (`tenant_agent_kind` is "member", "other" or "none".)
 */
const isOtherPartner = (s: Slip | null) =>
  !!s && !isTenant(s) && pick(s, 'slip_type') === 'collaboration' && pick(s, 'tenant_agent_kind') === 'other'

const hasTenantBlock = (s: Slip | null) =>
  !!s && !isTenant(s) && pick(s, 'tenant_agent_kind') !== 'member'

/** Label for the person the commission slip is about: the property owner on a listing-agent
 *  slip, the tenant on a tenant-agent slip. */
const clientLabel = (s: Slip | null) =>
  !s ? 'Client' : isTenant(s) ? 'Tenant' : 'Property Owner'

/** Only the fields the slip actually provides; these get locked in the UI. */
function fromSlip(s: Slip): Partial<FormState> {
  const tenant = isTenant(s)
  // The name is a single full-name string; split on the last space (heuristic).
  const name = (tenant ? pick(s, 'tenant_name') : pick(s, 'owner_name')).trim()
  const cut = name.lastIndexOf(' ')
  const all: Partial<FormState> = {
    // On a tenant-agent slip the agent is the tenant agent and the partner is the listing agent.
    agentName: tenant ? pick(s, 'tenant_agent_name') : pick(s, 'listing_agent_name'),
    partnerAgent: tenant ? pick(s, 'listing_agent_name') : pick(s, 'tenant_agent_name'),
    propertyType: pick(s, 'property_type'),
    unitType: pick(s, 'property_type') === CONDO_ID ? pick(s, 'property_sub_type') : '',
    size: pick(s, 'size_sqm'),
    // With a partner agent the agent receives their own share (`listing_agent_amount` or
    // `tenant_agent_amount`), not the total (`amount_received`).
    commission:
      pick(s, tenant ? 'tenant_agent_amount' : pick(s, 'slip_type') === 'collaboration' ? 'listing_agent_amount' : 'amount_received') ||
      pick(s, 'amount_received'),
    reservationDate: pick(s, 'date_remitted').slice(0, 10),
    remarks: pick(s, 'remarks'),
    rate: pick(s, 'rate_of_rental'),
    firstName: cut > 0 ? name.slice(0, cut) : name,
    lastName: cut > 0 ? name.slice(cut + 1) : '',
    email: tenant ? pick(s, 'tenant_email') : pick(s, 'owner_email'),
    propertyAddress: pick(s, 'address'),
  }
  if (hasTenantBlock(s)) {
    const tn = pick(s, 'tenant_name').trim()
    const tc = tn.lastIndexOf(' ')
    all.tFirstName = tc > 0 ? tn.slice(0, tc) : tn
    all.tLastName = tc > 0 ? tn.slice(tc + 1) : ''
    all.tEmail = pick(s, 'tenant_email')
  }
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v)) as Partial<FormState>
}

/**
 * Deposit slip file URLs. `deposit_slip` may be a list (of URL strings or objects carrying the
 * URL), a JSON-encoded list, or a single URL string.
 */
function depositSlips(s: Slip | null): string[] {
  let v: unknown = s?.deposit_slip
  if (typeof v === 'string' && v.trim().startsWith('[')) {
    try { v = JSON.parse(v) } catch { /* keep as a plain string */ }
  }
  const list = Array.isArray(v) ? v : [v]
  return list
    .map((x) => {
      if (typeof x === 'string') return x
      if (x && typeof x === 'object') {
        const o = x as Record<string, unknown>
        const u = o.url ?? o.path ?? o.link ?? o.file ?? o.deposit_slip
        return typeof u === 'string' ? u : ''
      }
      return ''
    })
    .map((x) => x.trim())
    .filter(Boolean)
}

interface Duration { n: number; unit: 'days' | 'weeks' | 'months' | 'years' }

/** The slip's `duration` + `duration_unit` (e.g. 12 + "months"), or null when missing/unsupported. */
function parseDuration(s: Slip | null): Duration | null {
  if (!s) return null
  const n = Number(pick(s, 'duration'))
  const u = pick(s, 'duration_unit').trim().toLowerCase().replace(/s$/, '')
  if (!Number.isFinite(n) || n <= 0 || !['day', 'week', 'month', 'year'].includes(u)) return null
  return { n, unit: `${u}s` as Duration['unit'] }
}

const durationText = (d: Duration) => `${d.n} ${d.n === 1 ? d.unit.slice(0, -1) : d.unit}`

/** Start date (YYYY-MM-DD) + duration, as YYYY-MM-DD. Months/years clamp to the month's last day. */
function addDuration(start: string, d: Duration): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start)
  if (!m) return ''
  const [y, mo, day] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])]
  let out: Date
  if (d.unit === 'days' || d.unit === 'weeks') {
    out = new Date(Date.UTC(y, mo, day + d.n * (d.unit === 'weeks' ? 7 : 1)))
  } else {
    const months = mo + d.n * (d.unit === 'years' ? 12 : 1)
    const lastDay = new Date(Date.UTC(y, months + 1, 0)).getUTCDate()
    out = new Date(Date.UTC(y, months, Math.min(day, lastDay)))
  }
  return out.toISOString().slice(0, 10)
}

const stepLabels = (who: string, both: boolean) => [
  'Property & Commission',
  both ? 'Owner & Tenant Details' : `${who} Details`,
  'Remittance Slip',
]

function Stepper({ active, labels }: { active: number; labels: string[] }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 5 }}>
      {labels.map((label, i) => (
        <Box key={label} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: i < labels.length - 1 ? 1 : 'none' }}>
          <Box sx={{
            width: 30, height: 30, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center',
            fontSize: 14, fontWeight: 600,
            bgcolor: i <= active ? 'primary.main' : '#d9dce3', color: i <= active ? '#fff' : '#8a90a0',
          }}>{i + 1}</Box>
          <Typography sx={{
            fontWeight: 500, whiteSpace: 'nowrap', display: { xs: i === active ? 'block' : 'none', md: 'block' },
            color: i === active ? 'primary.main' : 'text.secondary',
          }}>{label}</Typography>
          {i < labels.length - 1 && <Box sx={{ flex: 1, height: 1, bgcolor: '#c9ced8', minWidth: 12 }} />}
        </Box>
      ))}
    </Box>
  )
}

function Grid({ children }: { children: React.ReactNode }) {
  return (
    <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' } }}>
      {children}
    </Box>
  )
}

const PERSON = ['firstName', 'lastName', 'email', 'birthdate', 'gender', 'mobile', 'country', 'address']
const tKey = (n: string) => `t${n[0].toUpperCase()}${n.slice(1)}` as Key
const todayIso = () => new Date().toISOString().slice(0, 10)

/** Member id of the agent a slip row is for (listing agent or tenant agent). */
const slipAgentId = (s: Slip) => pick(s, isTenant(s) ? 'tenant_agent_memberid' : 'listing_agent_memberid')

/** True when that agent already recorded a sale (a `sales_report` row) from this slip. */
function hasSalesReport(s: Slip): boolean {
  const reports = Array.isArray(s.sales_report) ? (s.sales_report as { agentid?: unknown }[]) : []
  if (!reports.length) return false
  const mine = slipAgentId(s)
  return mine ? reports.some((r) => String(r.agentid) === mine) : true
}

/** Sales remitted before December 1, 2026 may be entered manually (typed property code); from
 *  December 1 onwards the property code must come from the dropdown. */
const MANUAL_MAX_DATE = '2026-11-30'
const FROM_MIN_DATE = '2026-12-01'

const optKey = (o: Slip) => `${pick(o, '_kind')}:${pick(o, 'serial_no')}`

export default function RentalSaleForm({ token }: { token: string }) {
  const [slips, setSlips] = useState<Slip[]>([])
  const [loadingList, setLoadingList] = useState(true)
  const [loadingSlip, setLoadingSlip] = useState(false)
  const [error, setError] = useState('')
  const [picked, setSelected] = useState<Slip | null>(null)
  // Manual entry: no property code / serial number; the agent uploads the slips instead.
  const [manual, setManual] = useState(false)
  const [period, setPeriod] = useState<'before' | 'from' | null>(null)
  // Chosen in this order: the transaction first; only a collaboration then asks for the agent's role.
  const [transaction, setTransaction] = useState<'independent' | 'collaboration' | null>(null)
  const [pickedRole, setRole] = useState<'listing' | 'tenant' | null>(null)
  const withPartner = transaction === 'collaboration'
  const role = withPartner ? pickedRole ?? 'listing' : 'listing'
  const [commissionFiles, setCommissionFiles] = useState<File[]>([])
  const [depositFiles, setDepositFiles] = useState<File[]>([])
  // A manual entry behaves like a slip of the chosen kind: `_kind` picks the endpoint and
  // `tenant_agent_kind` ("member" = partner agent, owner details only; "none" = solo) the form blocks.
  const synthetic = !picked && period === 'before' && (manual || transaction !== null)
  // Until the entry is fully chosen (a collaboration still needs Listing/Tenant Agent) the form stays generic ("Client Details").
  const decided = transaction === 'independent' || (withPartner && pickedRole !== null)
  const selected: Slip | null = synthetic && decided
    ? {
        _kind: role,
        slip_type: role === 'tenant' || withPartner ? 'collaboration' : 'single',
        tenant_agent_kind: role === 'tenant' || withPartner ? 'member' : 'none',
      }
    : picked
  // The property code box: pick a slip from the dropdown or (before December 1) type a code.
  const [codeText, setCodeText] = useState('')
  const needsPartner = !picked && period === 'before' && withPartner

  function switchMode(toManual: boolean) {
    setManual(toManual)
    if (!toManual) setCodeText('')
    setPeriod((p) => (toManual ? 'before' : p))
    setSelected(null)
    setSlipData(null)
    setForm(emptyForm())
    setLocked(new Set())
    setAttempted(new Set())
    setCommissionFiles([])
    setDepositFiles([])
    setError('')
  }
  const [form, setForm] = useState<FormState>(emptyForm)
  const [locked, setLocked] = useState<Set<Key>>(new Set())
  const [step, setStep] = useState(0)
  const [slipData, setSlipData] = useState<Slip | null>(null)
  const [attempted, setAttempted] = useState<Set<number>>(new Set())
  const [upload, setUpload] = useState<{
    phase: 'saving' | 'updating' | 'done'
    error: string
    warning: string
    request: string
    json: string
    rented: string
    /** Result of emailing the non-member partner agent, when that applies. */
    mail?: { severity: 'success' | 'warning'; text: string }
  } | null>(null)
  const [agentEmail, setAgentEmail] = useState('')

  useEffect(() => {
    let cancelled = false
    fetchCommSlips(token)
      .then((r) => {
        if (cancelled) return
        setSlips(r.slips)
        setAgentEmail(r.agentEmail)
      })
      .catch((e: Error) => !cancelled && setError(`Could not load commission slips: ${e.message}`))
      .finally(() => !cancelled && setLoadingList(false))
    return () => { cancelled = true }
  }, [token])

  const codeLabel = (o: Slip) => `${pick(o, 'property_code')} (${pick(o, 'serial_no')})`
  // Before December 1 the box shows a fixed "RPH-" prefix and the agent types only the rest.
  const stripPrefix = (t: string) => t.replace(/^RPH-/i, '')
  const boxText = (o: Slip) => (period === 'before' ? stripPrefix(codeLabel(o)) : codeLabel(o))

  /** Typing in the property code box: a code that is not picked from the list is a manual entry. */
  function typeCode(text: string) {
    setCodeText(text)
    if (!text.trim()) return switchMode(false)
    if (period === 'before') {
      if (!manual) switchMode(true)
      setCodeText(text)
      setForm((f) => ({ ...f, propertyCode: `RPH-${stripPrefix(text.trim())}` }))
    } else if (picked) {
      switchMode(false)
      setCodeText(text)
    }
  }

  async function onSelect(slip: Slip | null) {
    setSelected(slip)
    setSlipData(slip)
    setError('')
    if (!slip) {
      setForm(emptyForm())
      return setLocked(new Set())
    }
    const apply = (src: Slip) => {
      const filled = fromSlip(src)
      setForm({ ...emptyForm(), ...filled })
      setLocked(new Set(Object.keys(filled) as Key[]))
    }
    const serial = pick(slip, 'serial_no')
    apply(slip) // prefill from list row while the detail loads
    setLoadingSlip(true)
    try {
      const detail = await fetchCommSlip(serial, token)
      apply({ ...slip, ...detail })
      setSlipData({ ...slip, ...detail })
    } catch (e) {
      setError(`Could not load slip ${serial}: ${(e as Error).message}`)
    } finally {
      setLoadingSlip(false)
    }
  }

  const NUMERIC: Key[] = ['size', 'commission', 'rate', 'partnerAmount']
  const withCommas = (v: string) => {
    const [int, dec] = v.split('.')
    return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dec !== undefined ? `.${dec}` : '')
  }
  const bind = (k: Key, label: string, extra: object = {}) => {
    const isLocked = locked.has(k) || (k === 'endDate' && !!duration)
    const msg = errs[k]
    return (
      <Box>
        <Typography sx={{ fontSize: 14, fontWeight: 500, mb: 0.75 }}>
          {label}
          {required.includes(k) && <Box component="span" sx={{ color: '#f28b30' }}> *</Box>}
        </Typography>
        <TextField
          variant="filled"
          hiddenLabel
          fullWidth
          autoComplete="nope"
          value={NUMERIC.includes(k) ? withCommas(form[k]) : form[k]}
          onChange={(e) => {
            let v = e.target.value
            if (NUMERIC.includes(k)) {
              v = v.replace(/[^\d.]/g, '')
              const i = v.indexOf('.')
              if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, '')
            }
            setForm((f) => ({ ...f, [k]: v }))
          }}
          error={!!msg}
          helperText={msg ?? (isLocked ? 'Auto-filled from slip' : undefined)}
          slotProps={{
            input: { readOnly: isLocked, disableUnderline: true },
            htmlInput: NUMERIC.includes(k) ? { inputMode: 'decimal' } : undefined,
          }}
          sx={{
            '& .MuiFilledInput-root': {
              borderRadius: 2, bgcolor: isLocked ? '#e1e4ea' : '#eceef3',
              '&:hover, &.Mui-focused': { bgcolor: isLocked ? '#e1e4ea' : '#e6e9f0' },
              '&.Mui-focused': { boxShadow: isLocked ? 'none' : '0 0 0 2px rgba(13,59,158,.35)' },
              ...(msg ? { bgcolor: '#fff1e2', boxShadow: '0 0 0 2px #f28b30', '&:hover, &.Mui-focused': { bgcolor: '#fff1e2' } } : {}),
            },
            '& .MuiFilledInput-input': { py: 1.5, color: isLocked ? 'text.secondary' : 'text.primary' },
            '& .MuiFormHelperText-root': { color: msg ? '#c2610a' : 'text.disabled', ml: 0 },
          }}
          {...extra}
        />
      </Box>
    )
  }

  /** Searchable country dropdown (Philippines by default; see EXCLUDED_COUNTRIES). */
  const nationality = (k: Key, label: string) => {
    const msg = errs[k]
    return (
      <Box>
        <Typography sx={{ fontSize: 14, fontWeight: 500, mb: 0.75 }}>
          {label}
          {required.includes(k) && <Box component="span" sx={{ color: '#f28b30' }}> *</Box>}
        </Typography>
        <Autocomplete
          options={COUNTRIES}
          value={form[k] || null}
          onChange={(_, v) => setForm((f) => ({ ...f, [k]: v ?? '' }))}
          renderInput={(params) => (
            <TextField
              {...params}
              variant="filled"
              hiddenLabel
              placeholder="Search nationality"
              error={!!msg}
              helperText={msg}
              slotProps={{
                input: { ...params.InputProps, disableUnderline: true },
                // Chrome ignores autocomplete="off" on fields it detects as "country"; an
                // unrecognised token and a neutral name keep its saved-address popup away.
                htmlInput: { ...params.inputProps, autoComplete: 'nope', name: 'nat-search' },
              }}
              sx={{
                '& .MuiFilledInput-root': {
                  borderRadius: 2, bgcolor: '#eceef3',
                  ...(msg ? { bgcolor: '#fff1e2', boxShadow: '0 0 0 2px #f28b30' } : {}),
                },
                '& .MuiFormHelperText-root': { ml: 0, color: msg ? '#c2610a' : undefined },
              }}
            />
          )}
        />
      </Box>
    )
  }

  /** Client fields for one person; `t` selects the tenant key set on listing-agent slips. */
  const person = (label: string, t: boolean) => {
    const f = (name: string) => (t ? `t${name[0].toUpperCase()}${name.slice(1)}` : name) as Key
    return (
      <Box sx={{ display: 'grid', gap: 3 }}>
        {both && (
          <Typography sx={{ fontWeight: 700, fontSize: 18 }}>{label} Details</Typography>
        )}
        <Grid>
          {bind(f('firstName'), `${label} First Name`)}
          {bind(f('middleName'), `${label} Middle Name`)}
          {bind(f('lastName'), `${label} Last Name`)}
          {bind(f('email'), `${label} Email`, { type: 'email' })}
          {bind(f('mobile'), `${label} Mobile`)}
          {bind(f('birthdate'), `${label} Birthdate`, {
            type: 'date',
            slotProps: {
              input: { readOnly: locked.has(f('birthdate')), disableUnderline: true },
              htmlInput: { max: new Date().toISOString().slice(0, 10) },
            },
          })}
          {bind(f('gender'), `${label} Gender`, {
            select: true,
            children: ['Male', 'Female', 'Prefer not to say'].map((g) => <MenuItem key={g} value={g}>{g}</MenuItem>),
          })}
          {nationality(f('country'), `${label} Nationality`)}
        </Grid>
        {bind(f('address'), `${label} Address`, { multiline: true, minRows: 3 })}
      </Box>
    )
  }

  const who = clientLabel(selected)
  const both = hasTenantBlock(selected)
  const steps = stepLabels(who, both)
  const last = step === steps.length - 1
  const condo = form.propertyType === CONDO_ID
  const duration = parseDuration(slipData)

  /** Required fields per step. Hidden fields (unit type for non-condos, tenant block) are skipped;
   *  only remarks and the middle names are optional. */
  const requiredFor = (n: number): Key[] =>
    n === 0
      ? [...(manual ? ['propertyCode' as Key] : []), 'agentName', 'propertyType', ...(condo ? ['unitType' as Key] : []), 'size', 'unitNo', 'rate',
         'commission', 'reservationDate', 'startDate', 'endDate', 'commissionStatus', 'propertyAddress',
         ...(needsPartner ? ['partnerAgent' as Key, 'partnerAmount' as Key] : [])]
      : n === 1
        ? [...(PERSON as Key[]), ...(both ? PERSON.map(tKey) : [])]
        : []

  function fieldError(k: Key): string {
    const v = form[k].trim()
    if (!v) return 'This field is required'
    if ((k === 'email' || k === 'tEmail') && !/^\S+@\S+\.\S+$/.test(v)) return 'Enter a valid email address'
    if ((k === 'mobile' || k === 'tMobile') && v.replace(/\D/g, '').length < 7) return 'Enter a valid mobile number'
    if ((k === 'birthdate' || k === 'tBirthdate') && v > todayIso()) return 'Birthdate cannot be in the future'
    // The remittance date must match the period chosen at the top (slips included).
    if (k === 'reservationDate' && period === 'before' && v > MANUAL_MAX_DATE)
      return 'This remittance date is December 1, 2026 or later. Choose "December 1 onwards" at the top.'
    if (k === 'reservationDate' && period === 'from' && v < FROM_MIN_DATE)
      return 'This remittance date is before December 1, 2026. Choose "Before December 1" at the top.'
    if (k === 'endDate' && form.startDate && v < form.startDate) return 'End date must be on or after the start date'
    return ''
  }

  const errorsFor = (n: number): Record<string, string> => {
    const out: Record<string, string> = {}
    for (const k of requiredFor(n)) {
      const m = fieldError(k)
      if (m) out[k] = m
    }
    if (n === 0 && !period) out.period = 'Choose when the sale was remitted to continue'
    else if (n === 0 && !manual && !picked) out.slip = 'Select or type a property code'
    if (n === 0 && manual) {
      if (!transaction) out.transaction = 'Select the type of transaction'
      else if (withPartner && !pickedRole) out.role = 'Select whether you are the Listing Agent or the Tenant Agent'
    }
    if (n === 2 && manual) {
      if (!commissionFiles.length) out.commissionFile = 'Upload the rental commission slip'
      if (!depositFiles.length) out.depositFile = 'Upload at least one deposit slip'
    }
    return out
  }
  const required = requiredFor(step)
  const errs = attempted.has(step) ? errorsFor(step) : {}

  /** After the errors render, bring the first highlighted field into view. */
  function showFirstError() {
    setTimeout(() => {
      document.querySelector('.Mui-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 50)
  }

  function next() {
    if (Object.keys(errorsFor(step)).length) {
      setAttempted((a) => new Set(a).add(step))
      return showFirstError()
    }
    setStep((s) => s + 1)
  }

  function agentAmounts(): Record<string, string> {
    if (manual) {
      if (!withPartner) return {} // independent: commission_received alone
      // Collaboration: both agents' amounts, like a slip carries them.
      return role === 'tenant'
        ? { tenant_agent_amount: form.commission, listing_agent_amount: form.partnerAmount }
        : { listing_agent_amount: form.commission, tenant_agent_amount: form.partnerAmount }
    }
    const sd = slipData ?? selected ?? {}
    const out: Record<string, string> = {}
    for (const k of ['listing_agent_amount', 'tenant_agent_amount']) if (pick(sd, k)) out[k] = pick(sd, k)
    return out
  }

  function buildFields(proofs?: { pot: string; deposits: string[] }): SaleFields {
    const tenantSlip = isTenant(selected)
    const slip = selected ?? {}
    const fields: SaleFields = {
      // Database auto-increment id of the remittance slip row (the `id` in the slip payload).
      // Manual entries have no slip row or serial number (null); the property code is the one typed in.
      remittance_slip_id: manual ? null : pick(slipData ?? slip, 'id'),
      serial_no: manual ? null : pick(slip, 'serial_no'),
      property_code: manual ? form.propertyCode.trim() : pick(slip, 'property_code'),
      slip_type: tenantSlip ? 'tenant_agent' : 'listing_agent',
      agent_name: form.agentName,
      ...(form.partnerAgent ? { partner_agent: form.partnerAgent } : {}),
      property_type_id: form.propertyType,
      ...(condo ? { unit_type: form.unitType } : {}),
      size_sqm: form.size,
      unit_no: form.unitNo,
      rate_of_rental: form.rate,
      commission_received: form.commission,
      // The two agents' amounts, from the slip (manual entries only know the recording agent's own).
      ...agentAmounts(),
      reservation_date: form.reservationDate,
      start_date: form.startDate,
      end_date: form.endDate,
      commission_status: form.commissionStatus,
      property_address: form.propertyAddress,
      remarks: form.remarks,
      // Full URLs of the deposit slip photo(s), already part of the slip data (empty list if none yet).
      proof_of_transaction: proofs ? proofs.deposits : depositSlips(slipData),
      // Full URL of the generated commission slip image.
      pot_link: proofs ? proofs.pot : pick(slipData ?? {}, 'pot_link'),
    }
    const person = (prefix: string, key: (n: string) => Key) => {
      for (const [n, snake] of [
        ['firstName', 'first_name'], ['middleName', 'middle_name'], ['lastName', 'last_name'],
        ['email', 'email'], ['mobile', 'mobile'], ['birthdate', 'birthdate'],
        ['gender', 'gender'], ['country', 'country'], ['address', 'address'],
      ]) fields[`${prefix}_${snake}`] = form[key(n)]
    }
    person(tenantSlip ? 'tenant' : 'owner', (n) => n as Key)
    if (both) person('tenant', tKey)
    return fields
  }

  /** Only ever called from an explicit click on the Submit Sale button. */
  async function submit() {
    if (!last) return next()
    for (let n = 0; n < steps.length; n++) {
      if (Object.keys(errorsFor(n)).length) {
        setAttempted(new Set([0, 1, 2]))
        setStep(n)
        return showFirstError()
      }
    }
    let proofs: { pot: string; deposits: string[] } | undefined
    if (manual) {
      setUpload({ phase: 'saving', error: '', warning: '', request: '', json: '', rented: '' })
      try {
        const [pot] = await uploadFiles(commissionFiles, token)
        proofs = { pot, deposits: await uploadFiles(depositFiles, token) }
      } catch (e) {
        setUpload({ phase: 'done', error: (e as Error).message, warning: '', request: '', json: '', rented: '' })
        return
      }
    }
    const fields = buildFields(proofs)
    const kind = isTenant(selected) ? 'tenant' : both ? 'solo' : 'listing'
    const request = describeRequest(kind, fields, token)
    const json = JSON.stringify(fields, null, 2)
    const pretty = (raw: string) => {
      try { return JSON.stringify(JSON.parse(raw), null, 2) } catch { return raw }
    }
    setUpload({ phase: 'saving', error: '', warning: '', request, json, rented: '' })
    try {
      const sale = await storeSale(kind, fields, token)
      const saleText = `${request}\n\n--- response ---\nHTTP ${sale.status}\n${pretty(sale.body).slice(0, 4000)}`
      if (!sale.ok) {
        setUpload({
          phase: 'done', json, request: saleText, rented: '', warning: '',
          error: `Saving the sale failed (HTTP ${sale.status}).`,
        })
        return
      }

      if (manual) {
        // No property code: nothing to mark as Rented, and no certificate/appreciation emails.
        setUpload({ phase: 'done', error: '', warning: '', request: saleText, json, rented: '' })
        return
      }

      // The sale is saved: drop this slip from the dropdown without a reload.
      const key = selected ? optKey(selected) : ''
      setSlips((list) =>
        list.map((x) => (optKey(x) === key ? { ...x, sales_report: [{ agentid: slipAgentId(x) }] } : x)),
      )

      // Now mark the property as Rented on rent.ph.
      setUpload({ phase: 'updating', error: '', warning: '', request: saleText, json, rented: '' })
      const code = pick(selected ?? {}, 'property_code')
      // The lessee is the tenant: the entered tenant details, else the slip's tenant.
      const sd = slipData ?? {}
      const join = (...p: string[]) => p.map((x) => x.trim()).filter(Boolean).join(' ')
      const lessee = isTenant(selected)
        ? { name: join(form.firstName, form.middleName, form.lastName), email: form.email }
        : both
          ? { name: join(form.tFirstName, form.tMiddleName, form.tLastName), email: form.tEmail }
          : { name: pick(sd, 'tenant_name'), email: pick(sd, 'tenant_email') }
      const rentedInput = {
        email: agentEmail,
        propertyCode: code,
        lesseeName: lessee.name,
        lesseeEmail: lessee.email,
        startDate: form.startDate,
        endDate: form.endDate,
        amount: form.commission,
        reportSlipUrl: pick(sd, 'pot_link'),
        // Certificate ids need the listing agent's member id and the slip's database id.
        certIds:
          pick(slipData ?? selected ?? {}, 'listing_agent_memberid') && pick(slipData ?? selected ?? {}, 'id')
            ? certificateIds(
                pick(slipData ?? selected ?? {}, 'listing_agent_memberid'),
                pick(slipData ?? selected ?? {}, 'id'),
                // pa_cert_id: tenant agents, and the partner agent of an "other" (non-FH) collaboration
                isTenant(selected) || isOtherPartner(selected),
              )
            : undefined,
      }
      const rentedReq = describeRentedRequest(rentedInput)
      let rented = rentedReq
      let warning = ''
      try {
        if (!agentEmail) throw new Error('Your email (agent_data.email) was not found.')
        const r = await markPropertyRented(rentedInput)
        rented = `${rentedReq}\n\n--- response ---\nHTTP ${r.status}\n${pretty(r.body).slice(0, 2000)}`
        if (!r.ok) warning = `HTTP ${r.status}`
      } catch (e) {
        warning = (e as Error).message
      }
      // A partner agent outside Filipino Homes gets a Token of Appreciation by email.
      let mail: { severity: 'success' | 'warning'; text: string } | undefined
      if (isOtherPartner(selected)) {
        const sd2 = slipData ?? selected ?? {}
        const to = pick(sd2, 'tenant_agent_email') || pick(selected ?? {}, 'tenant_agent_email')
        const name = pick(sd2, 'tenant_agent_name') || pick(selected ?? {}, 'tenant_agent_name')
        setUpload({ phase: 'updating', error: '', warning: '', request: saleText, json, rented })
        try {
          if (!to) throw new Error('the partner agent has no email on the slip')
          // A partner agent's certificate carries the RPH-PA id, the same one sent to mark-as-rented.
          await sendAppreciation(to, name, token, rentedInput.certIds?.pa_cert_id ?? '')
          mail = { severity: 'success', text: `A Token of Appreciation was emailed to ${name} (${to}).` }
        } catch (e) {
          mail = {
            severity: 'warning',
            text: `The Token of Appreciation could not be emailed to ${name || 'the partner agent'}: ${(e as Error).message}.`,
          }
        }
      }
      // A tenant agent gets their certificate (for the pin they hold) and the Tenant Details by email.
      else if (isTenant(selected)) {
        setUpload({ phase: 'updating', error: '', warning: '', request: saleText, json, rented })
        try {
          if (!agentEmail) throw new Error('your email (agent_data.email) was not found')
          const typeName = PROPERTY_TYPES.find((t) => t.id === form.propertyType)?.name ?? ''
          await sendRentalCertificate(
            {
              to: agentEmail,
              name: form.agentName,
              propertyCode: code,
              unit: form.unitType || typeName,
              // The listing's title (e.g. "Cozy 1BR Condominium For Rent in Cebu City"); the field name on
              // the slip is unconfirmed, so a few likely names are tried before falling back to the address.
              listing:
                pick(
                  slipData ?? selected ?? {},
                  'listing_title', 'property_title', 'title', 'listing_name', 'property_name',
                ) || form.propertyAddress,
              tenantName: lessee.name,
              tenantEmail: lessee.email,
              tenantPhone: form.mobile,
              startDate: form.startDate,
              endDate: form.endDate,
              amount: form.rate,
              certId: rentedInput.certIds?.pa_cert_id ?? '',
            },
            token,
          )
          mail = { severity: 'success', text: `Your certificate was emailed to ${agentEmail}.` }
        } catch (e) {
          mail = { severity: 'warning', text: `The certificate could not be emailed: ${(e as Error).message}.` }
        }
      }
      setUpload({ phase: 'done', error: '', warning, request: saleText, json, rented, mail })
    } catch (e) {
      setUpload({ phase: 'done', error: (e as Error).message, warning: '', request, json, rented: '' })
    }
  }

  /** Back to an empty form (step 1) so the agent can record another property code. */
  function recordAnother() {
    setUpload(null)
    setSelected(null)
    setSlipData(null)
    setForm(emptyForm())
    setLocked(new Set())
    setAttempted(new Set())
    setCommissionFiles([])
    setDepositFiles([])
    setError('')
    setStep(0)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const remaining = slips.filter((x) => !hasSalesReport(x)).length
  const submitted = upload?.phase === 'done' && !upload.error
  useEffect(() => {
    if (!submitted) return
    if (remaining > 0 && !manual) recordAnother()
    else window.location.assign(getDefaultUserRoute())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitted])

  return (
    <Box
      component="form"
      onSubmit={(e) => {
        // Enter inside a field only moves to the next step; it never submits the sale.
        e.preventDefault()
        if (!last) next()
      }}
      noValidate
      autoComplete="off"
      sx={{ bgcolor: '#fff', borderRadius: 3, p: { xs: 2.5, md: 5 }, boxShadow: '0 1px 3px rgba(16,24,40,.08)' }}
    >
      <Typography variant="h5" sx={{ fontWeight: 700, textAlign: 'center', mb: 4 }}>
        Record Rental Sale
      </Typography>
      <Stepper active={step} labels={steps} />
      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      {step === 0 && (
        <Box sx={{ display: 'grid', gap: 4 }}>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: 18 }}>
                When was the sale remitted?<Box component="span" sx={{ color: '#f28b30' }}> *</Box>
              </Typography>
              <Typography variant="body2" sx={{ color: period ? 'text.secondary' : '#c2610a', fontWeight: period ? 400 : 600, mb: 1.5 }}>
                {period ? 'You can change this at any time.' : 'Click one of the two buttons below to continue.'}
              </Typography>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' } }}>
                {([
                  ['before', 'Before December 1', 'Sales remitted before December 1, 2026. Pick the property code from the list, or type it in if it is not there.'],
                  ['from', 'December 1 onwards', 'Sales remitted on or after December 1, 2026. Pick the property code from the list.'],
                ] as const).map(([value, title, text]) => {
                  const on = period === value
                  return (
                    <ButtonBase
                      key={value}
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        setPeriod(value)
                        if (value === 'from' && manual) switchMode(false)
                        else if (picked) setCodeText(value === 'before' ? stripPrefix(codeLabel(picked)) : codeLabel(picked))
                      }}
                      sx={{
                        display: 'block', textAlign: 'left', p: 2.5, borderRadius: 3, border: '2px solid',
                        borderColor: on ? 'primary.main' : errs.period ? '#f28b30' : '#c3cad6',
                        bgcolor: on ? 'rgba(13,59,158,.06)' : errs.period ? '#fff1e2' : '#fff',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: 18, color: on ? 'primary.main' : 'text.primary' }}>{title}</Typography>
                        {on ? <CheckCircleIcon color="primary" /> : <Box sx={{ width: 24, height: 24, borderRadius: '50%', border: '2px solid #c3cad6' }} />}
                      </Box>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{text}</Typography>
                    </ButtonBase>
                  )
                })}
              </Box>
              {errs.period && <Typography sx={{ color: '#c2610a', fontSize: 13, mt: 1 }}>{errs.period}</Typography>}
            </Box>
            {period === 'before' && !picked && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                <Box>
                  <Typography sx={{ fontSize: 14, fontWeight: 500, mb: 0.75 }}>
                    Transaction<Box component="span" sx={{ color: '#f28b30' }}> *</Box>
                  </Typography>
                  <ToggleButtonGroup
                    exclusive
                    size="small"
                    color="primary"
                    value={transaction}
                    onChange={(_, v: 'independent' | 'collaboration' | null) => {
                      if (!v) return
                      setTransaction(v)
                      if (v === 'independent') setRole(null)
                    }}
                  >
                    <ToggleButton value="independent">Independent Transaction</ToggleButton>
                    <ToggleButton value="collaboration">Collaboration Transaction</ToggleButton>
                  </ToggleButtonGroup>
                  {attempted.has(0) && errs.transaction && (
                    <Typography sx={{ color: '#c2610a', fontSize: 13, mt: 0.5 }}>{errs.transaction}</Typography>
                  )}
                </Box>
                {withPartner && (
                  <Box>
                    <Typography sx={{ fontSize: 14, fontWeight: 500, mb: 0.75 }}>
                      I am the<Box component="span" sx={{ color: '#f28b30' }}> *</Box>
                    </Typography>
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      color="primary"
                      value={pickedRole}
                      onChange={(_, v: 'listing' | 'tenant' | null) => v && setRole(v)}
                    >
                      <ToggleButton value="listing">Listing Agent</ToggleButton>
                      <ToggleButton value="tenant">Tenant Agent</ToggleButton>
                    </ToggleButtonGroup>
                    {attempted.has(0) && errs.role && (
                      <Typography sx={{ color: '#c2610a', fontSize: 13, mt: 0.5 }}>{errs.role}</Typography>
                    )}
                  </Box>
                )}
              </Box>
            )}
          </Box>
          {period && (<>
          <Box sx={{ maxWidth: 520 }}>
            <Typography sx={{ fontSize: 14, fontWeight: 500, mb: 0.75 }}>
              Property code<Box component="span" sx={{ color: '#f28b30' }}> *</Box>
            </Typography>
            <Autocomplete<Slip, false, false, boolean>
              freeSolo={period === 'before'}
              clearOnBlur={false}
              options={slips.filter((s) => !hasSalesReport(s))}
              value={null}
              inputValue={codeText}
              loading={loadingList}
              onInputChange={(_, text, reason) => {
                if (reason === 'input') typeCode(text)
                else if (reason === 'clear') switchMode(false)
                else setCodeText(text)
              }}
              onChange={(_, v) => {
                if (v && typeof v !== 'string') {
                  if (manual) switchMode(false)
                  setCodeText(boxText(v))
                  void onSelect(v)
                }
              }}
              getOptionLabel={(o) => (typeof o === 'string' ? o : codeLabel(o))}
              isOptionEqualToValue={(a, b) => typeof b !== 'string' && optKey(a) === optKey(b)}
              getOptionKey={(o) => (typeof o === 'string' ? o : optKey(o))}
              groupBy={(o) => (isTenant(o) ? 'Tenant agent slips' : 'Listing agent slips')}
              renderOption={({ key, ...props }, o) => (
                <li key={key} {...props}>
                  <Box>
                    <Typography sx={{ fontWeight: 600 }}>{pick(o, 'property_code')}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Serial {pick(o, 'serial_no')}
                      {pick(o, 'property_sub_type') && ` · ${pick(o, 'property_sub_type')}`}
                      {pick(o, 'date_remitted') && ` · ${pick(o, 'date_remitted')}`}
                    </Typography>
                  </Box>
                </li>
              )}
              renderInput={(params) => (
                <TextField
                  {...params}
                  variant="filled"
                  hiddenLabel
                  placeholder={
                    period === 'before'
                      ? 'Search, or type the rest of the code'
                      : 'Search by property code or serial no.'
                  }
                  error={!!(errs.slip || errs.propertyCode)}
                  helperText={errs.slip || errs.propertyCode}
                  slotProps={{
                    input: {
                      ...params.InputProps,
                      disableUnderline: true,
                      startAdornment:
                        period === 'before' ? (
                          <InputAdornment position="start" sx={{ mt: '0 !important', mr: 0.25 }}>
                            <Typography sx={{ fontWeight: 600, color: 'text.secondary' }}>RPH-</Typography>
                          </InputAdornment>
                        ) : undefined,
                      endAdornment: (
                        <>
                          {(loadingList || loadingSlip) && <CircularProgress size={18} />}
                          {params.InputProps.endAdornment}
                        </>
                      ),
                    },
                  }}
                  sx={{
                    '& .MuiFilledInput-root': {
                      borderRadius: 2, bgcolor: '#eceef3',
                      ...(errs.slip || errs.propertyCode ? { bgcolor: '#fff1e2', boxShadow: '0 0 0 2px #f28b30' } : {}),
                    },
                    '& .MuiFormHelperText-root': { ml: 0, color: errs.slip || errs.propertyCode ? '#c2610a' : undefined },
                  }}
                />
              )}
            />
          </Box>
          <Grid>
            {bind('agentName', 'Agent Name')}
            {bind('propertyType', 'Property Type', {
              select: true,
              onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                const v = e.target.value
                setForm((f) => ({ ...f, propertyType: v, unitType: v === CONDO_ID ? f.unitType : '' }))
              },
              children: PROPERTY_TYPES.map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                    <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: t.color }} />
                    {t.name}
                  </Box>
                </MenuItem>
              )),
            })}
            {form.propertyType === CONDO_ID &&
              bind('unitType', 'Unit Type', {
                select: true,
                children: CONDO_TYPES.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>),
              })}
            {bind('size', 'Size of Property (per sqm)')}
            {bind('unitNo', 'Unit No. / Block and Lot No.')}
            {bind('rate', 'Rate of Rental')}
            {bind('commission', 'Actual Commission Received')}
            {bind('commissionStatus', 'Commission Status', {
              select: true,
              children: ['Fully Claimed', 'Partially Claimed'].map((o) => (
                <MenuItem key={o} value={o}>{o}</MenuItem>
              )),
            })}
            {bind('reservationDate', 'Remittance Date', {
              type: 'date',
              slotProps: {
                input: { readOnly: locked.has('reservationDate'), disableUnderline: true },
                htmlInput:
                  period === 'before' ? { max: MANUAL_MAX_DATE } : period === 'from' ? { min: FROM_MIN_DATE } : undefined,
              },
              ...(!locked.has('reservationDate') && !errs.reservationDate && period
                ? { helperText: period === 'before' ? 'Before December 1, 2026' : 'December 1, 2026 onwards' }
                : {}),
            })}
            {(locked.has('partnerAgent') || needsPartner) &&
              bind('partnerAgent', pickedRole === 'tenant' && needsPartner ? 'Partner Agent (Listing Agent)' : 'Partner Agent')}
            {needsPartner && bind('partnerAmount', 'Partner Agent Commission Amount')}
          </Grid>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: 18 }}>Term of the Rental</Typography>
              <Typography variant="body2" color="text.secondary">
                The period the property is rented: the lease Start Date and End Date.
              </Typography>
              {duration && (
                <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 600, color: '#c2610a' }}>
                  Duration: {durationText(duration)}. Pick the Start Date and the End Date adjusts automatically.
                </Typography>
              )}
            </Box>
            <Grid>
              {bind('startDate', 'Start Date', {
                type: 'date',
                slotProps: { input: { disableUnderline: true } },
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                  const v = e.target.value
                  // With a duration on the slip, the end date follows the start date.
                  setForm((f) => ({ ...f, startDate: v, endDate: duration ? addDuration(v, duration) : f.endDate }))
                },
              })}
              {bind('endDate', 'End Date', {
                type: 'date',
                slotProps: {
                  input: { readOnly: !!duration, disableUnderline: true },
                  htmlInput: { min: form.startDate || undefined },
                },
                ...(duration
                  ? { helperText: errs.endDate ?? `Start Date + ${durationText(duration)}` }
                  : {}),
              })}
            </Grid>
          </Box>
          {bind('propertyAddress', 'Property Address', { multiline: true, minRows: 2 })}
          {bind('remarks', 'Remarks / Notes', { multiline: true, minRows: 3 })}
          </>)}
        </Box>
      )}

      {step === 1 && (
        <Box sx={{ display: 'grid', gap: 5 }}>
          {person(who, false)}
          {both && person('Tenant', true)}
        </Box>
      )}

      {step === 2 && manual && (
        <Box sx={{ display: 'grid', gap: 4, maxWidth: 640 }}>
          <FilePicker
            label="Rental Commission Slip"
            hint="Upload the rental commission slip (image or PDF)."
            files={commissionFiles}
            onChange={setCommissionFiles}
            error={attempted.has(2) ? errorsFor(2).commissionFile : undefined}
          />
          <FilePicker
            label="Deposit Slip"
            hint="Upload one or more deposit slip photos (image or PDF)."
            multiple
            files={depositFiles}
            onChange={setDepositFiles}
            error={attempted.has(2) ? errorsFor(2).depositFile : undefined}
          />
        </Box>
      )}

      {step === 2 && !manual && slipData && (
        <Box sx={{
          display: 'grid', gap: 4, alignItems: 'start',
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 520px) minmax(0, 1fr)' },
        }}>
          <Box sx={{ display: 'grid', gap: 1.5, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, fontSize: 18 }}>Rental Remittance Slip</Typography>
            {pick(slipData, 'pot_link') ? (
              // The generated commission slip image.
              <img
                src={pick(slipData, 'pot_link')}
                alt="Rental remittance slip"
                style={{ display: 'block', width: '100%', borderRadius: 12 }}
              />
            ) : (
              // No generated image yet: draw the slip from its data.
              <CommissionSlip
                slip={slipData}
                propertyTypeName={PROPERTY_TYPES.find((t) => t.id === pick(slipData, 'property_type'))?.name ?? ''}
              />
            )}
          </Box>
          <Box sx={{ display: 'grid', gap: 1.5, position: { md: 'sticky' }, top: { md: 90 } }}>
            <Typography sx={{ fontWeight: 700, fontSize: 18 }}>Deposit Slip</Typography>
            {depositSlips(slipData).length ? (
              <Box sx={{ display: 'grid', gap: 2 }}>
                {depositSlips(slipData).map((url, i) => (
                  <Box
                    key={url}
                    component="a"
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    sx={{ display: 'block', border: '1px solid', borderColor: 'divider', borderRadius: 3, overflow: 'hidden' }}
                  >
                    <img src={url} alt={`Deposit slip ${i + 1}`} style={{ display: 'block', width: '100%' }} />
                  </Box>
                ))}
              </Box>
            ) : (
              <Box sx={{
                minHeight: 420, border: '2px dashed #c3cad6', borderRadius: 3, bgcolor: '#f5f6f9',
                display: 'grid', placeItems: 'center', textAlign: 'center', p: 3, color: 'text.secondary',
              }}>
                <Box>
                  <ReceiptLongOutlinedIcon sx={{ fontSize: 56, color: '#9aa3b5' }} />
                  <Typography sx={{ fontWeight: 600, mt: 1 }}>Deposit slip</Typography>
                  <Typography variant="body2">No deposit slip is on file for this slip yet.</Typography>
                </Box>
              </Box>
            )}
          </Box>
        </Box>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 2, mt: 8, mb: 2 }}>
        <Button
          color="inherit"
          startIcon={<ArrowBackIcon />}
          disabled={step === 0}
          onClick={() => setStep((s) => s - 1)}
          sx={{ color: 'text.secondary' }}
        >
          Back
        </Button>
        {last ? (
          <Button
            key="submit"
            type="button"
            variant="contained"
            onClick={() => void submit()}
            disabled={!!upload && upload.phase !== 'done'}
            endIcon={<CloudUploadOutlinedIcon />}
            sx={{ borderRadius: 99, px: 4, py: 1.25 }}
          >
            Submit Sale
          </Button>
        ) : (
          <Button
            key="next"
            type="button"
            variant="contained"
            endIcon={<ArrowForwardIcon />}
            onClick={next}
            sx={{ borderRadius: 99, px: 4, py: 1.25 }}
          >
            Next
          </Button>
        )}
      </Box>
      <Dialog open={!!upload} onClose={upload?.phase === 'done' && upload.error ? () => setUpload(null) : undefined}>
        <DialogContent sx={{ display: 'grid', gap: 2, justifyItems: 'center', p: 4, minWidth: 260 }}>
          {upload?.phase === 'done' && upload.error ? (
            <>
              <Alert severity="error">{upload.error}</Alert>
              <Button variant="contained" onClick={() => setUpload(null)}>Close</Button>
            </>
          ) : (
            <CircularProgress />
          )}
        </DialogContent>
      </Dialog>
    </Box>
  )
}
