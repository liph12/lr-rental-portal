import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const here = path.dirname(fileURLToPath(import.meta.url))
const FONT_FILE = require.resolve(
  `@fontsource/${process.env.CERT_FONT_PKG || 'cinzel'}/files/${process.env.CERT_FONT_FILE || 'cinzel-latin-700-normal.woff'}`,
)
GlobalFonts.registerFromPath(FONT_FILE, 'CertName')
GlobalFonts.registerFromPath(
  require.resolve('@fontsource/montserrat/files/montserrat-latin-600-normal.woff'),
  'CertId',
)

const NAVY = '#1a1a9c'
// Faded grey, like a watermark: reads on the white token and on the cream rental certificate.
export const ID_COLOR = 'rgba(130, 130, 130, 0.4)'

/** Blank "Token of Appreciation" with the recipient's name written on the "Presented to" line. */
export async function renderCertificate(name, certId = '') {
  const img = await loadImage(path.join(here, 'assets/token-blank.png'))
  const canvas = createCanvas(img.width, img.height)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(img, 0, 0)

  const text = name.trim().toUpperCase()
  const maxWidth = 1250 // the name line runs x=345..1655
  let size = 90
  ctx.font = `${size}px CertName`
  const w = ctx.measureText(text).width
  if (w > maxWidth) {
    size = Math.floor((size * maxWidth) / w)
    ctx.font = `${size}px CertName`
  }
  ctx.fillStyle = NAVY
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, img.width / 2, 595)
  // Certificate id (RPH-TE...) in the white area at the top right, left of the ribbon.
  if (certId) {
    ctx.font = '30px CertId'
    ctx.fillStyle = ID_COLOR
    ctx.textAlign = 'right'
    ctx.fillText(`No. ${certId}`, 1625, 135)
  }
  return canvas.toBuffer('image/png')
}
