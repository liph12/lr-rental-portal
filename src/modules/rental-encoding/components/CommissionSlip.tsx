import type { CSSProperties } from 'react'
import { Box } from '@mui/material'
import type { Slip } from '../lib/api'
import collabImg from '../assets/slip-collab-blank.png'
import singleImg from '../assets/slip-single-blank.png'

/**
 * The slip is the supplied design image with its sample values removed; real values are laid
 * over it at fixed positions. All coordinates are pixels of the original artwork, converted to
 * percentages so the whole slip scales with its container. Signature stays blank (the generated `pot_link` image already has it).
 */
const BLUE = '#1f4e96'
const FONT = "'DejaVu Sans', Verdana, 'Segoe UI', sans-serif"

const str = (s: Slip, k: string) => (s[k] === null || s[k] === undefined ? '' : String(s[k]))
const withCommas = (v: string) => {
  const [int, dec] = v.split('.')
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (dec !== undefined ? `.${dec}` : '')
}
const money = (v: string) => (v === '' || isNaN(Number(v)) ? '' : `₱${withCommas(Number(v).toFixed(2))}`)
const dateLong = (v: string) => {
  const d = new Date(`${v.slice(0, 10)}T00:00:00`)
  return isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

interface Dim { w: number; h: number }

/** A text field placed by its box (x, y, width, height) in artwork pixels. */
function Field({
  dim, x, y, w, h, size, children, align = 'left', bold, color, anchor = 'center', spacing,
}: {
  dim: Dim; x: number; y: number; w: number; h: number; size: number; children: string
  align?: 'left' | 'center'; bold?: boolean; color?: string; anchor?: 'center' | 'end'; spacing?: number
}) {
  const style: CSSProperties = {
    position: 'absolute',
    left: `${(x / dim.w) * 100}%`,
    top: `${(y / dim.h) * 100}%`,
    width: `${(w / dim.w) * 100}%`,
    height: `${(h / dim.h) * 100}%`,
    display: 'flex',
    alignItems: anchor === 'end' ? 'flex-end' : 'center',
    justifyContent: align === 'center' ? 'center' : 'flex-start',
    fontFamily: FONT,
    fontSize: `${(size / dim.w) * 100}cqw`,
    fontWeight: bold ? 700 : 400,
    letterSpacing: spacing ? `${(spacing / dim.w) * 100}cqw` : undefined,
    color: color ?? '#111',
    lineHeight: 1.2, // leaves room for descenders (q, g, y)
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  }
  return <div style={style}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{children}</span></div>
}

/** Rows whose value sits at the bottom edge `line - pad` of each row. */
function Rows({ dim, x, w, lines, pads, values, size = 40 }: {
  dim: Dim; x: number; w: number; lines: number[]; pads?: number[]; values: string[]; size?: number
}) {
  return (
    <>
      {values.map((v, i) => (
        <Field key={i} dim={dim} x={x} y={lines[i] - 69} w={w} h={69 - (pads?.[i] ?? 0)} size={size} anchor="end">
          {v}
        </Field>
      ))}
    </>
  )
}

export default function CommissionSlip({ slip: s, propertyTypeName }: { slip: Slip; propertyTypeName: string }) {
  const collab = str(s, 'slip_type') === 'collaboration'
  const date = dateLong(str(s, 'date_remitted') || str(s, 'date_reported'))
  const duration = [str(s, 'duration'), str(s, 'duration_unit')].filter(Boolean).join(' ')
  const size = str(s, 'size_sqm') ? `${str(s, 'size_sqm').replace(/\.00$/, '')} sqm` : ''
  const common = [
    str(s, 'property_code'), propertyTypeName, str(s, 'address'), money(str(s, 'rate_of_rental')),
    duration, money(str(s, 'amount_received')), money(str(s, 'share_of_rentph')), size,
  ]

  const root: CSSProperties = {
    position: 'relative', width: '100%', containerType: 'inline-size', lineHeight: 0,
  }

  if (collab) {
    const dim = { w: 1584, h: 2376 }
    const cell = (x: number, bottom: number, v: string, w = 690) => (
      <Field key={`${x}${bottom}`} dim={dim} x={x} y={bottom - 100} w={w} h={100 - 7} size={42} anchor="end">{v}</Field>
    )
    const agentRows = [1330, 1439, 1548, 1657, 1766]
    const left = [str(s, 'listing_agent_name'), str(s, 'team'), str(s, 'unit_manager'),
      money(str(s, 'listing_agent_share')), money(str(s, 'listing_agent_amount'))]
    const right = [str(s, 'tenant_agent_name'), str(s, 'tenant_agent_team'), str(s, 'tenant_agent_unit_manager'),
      money(str(s, 'tenant_agent_share')), money(str(s, 'tenant_agent_amount'))]
    const people = [1998, 2097]
    return (
      <Box sx={root}>
        <img src={collabImg} alt="Rent collaboration report slip" style={{ display: 'block', width: '100%' }} />
        <Field dim={dim} x={1166} y={304} w={334} h={40} size={38} bold align="center" color={BLUE}>{str(s, 'serial_no')}</Field>
        <Field dim={dim} x={1166} y={362} w={334} h={41} size={38} bold align="center" color={BLUE}>{str(s, 'serial_no_2')}</Field>
        <Rows dim={dim} x={682} w={880} lines={[522, 591, 661, 730, 799, 868, 937, 1006, 1075]} values={[date, ...common]} />
        {agentRows.map((b, i) => cell(89, b, left[i]))}
        {agentRows.map((b, i) => cell(822, b, right[i]))}
        {cell(89, people[0], str(s, 'owner_name'))}
        {cell(89, people[1], str(s, 'owner_email'))}
        {cell(822, people[0], str(s, 'tenant_name'))}
        {cell(822, people[1], str(s, 'tenant_email'))}
        <Field dim={dim} x={58} y={2284} w={952} h={56} size={36} bold align="center" color={BLUE} spacing={1.5}>{str(s, 'received_by_name')}</Field>
        <Field dim={dim} x={1096} y={2271 - 100} w={352} h={100 - 2} size={31} anchor="end">{date}</Field>
      </Box>
    )
  }

  const dim = { w: 1584, h: 1962 } // 1914 + 48px of orange padding under the name
  const lines = [511, 575.5, 644.5, 713.5, 782.5, 851.5, 920.5, 990, 1059, 1128, 1197, 1266.5, 1342.5, 1420.5, 1490.5, 1565]
  const pads = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 12, 5, 3]
  return (
    <Box sx={root}>
      <img src={singleImg} alt="Rent commission report slip" style={{ display: 'block', width: '100%' }} />
      <Field dim={dim} x={1115} y={59} w={395} h={48} size={40} bold align="center" color={BLUE}>{str(s, 'serial_no')}</Field>
      <Rows
        dim={dim} x={729} w={830} lines={lines} pads={pads}
        values={[
          date, str(s, 'listing_agent_name'), str(s, 'team'), str(s, 'unit_manager'), ...common,
          str(s, 'owner_name'), str(s, 'owner_email'), str(s, 'tenant_name'), str(s, 'tenant_email'),
        ]}
      />
      <Field dim={dim} x={98} y={1873} w={553} h={38} size={31} bold align="center" color={BLUE} spacing={1}>{str(s, 'received_by_name')}</Field>
      <Field dim={dim} x={874} y={1764} w={390} h={59} size={38}>{date}</Field>
    </Box>
  )
}
