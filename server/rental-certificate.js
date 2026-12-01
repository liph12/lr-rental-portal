import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createRequire } from "node:module";
import { ID_COLOR } from "./certificate.js";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const font = (pkg, file) => require.resolve(`@fontsource/${pkg}/files/${file}`);
GlobalFonts.registerFromPath(font("cormorant-garamond", "cormorant-garamond-latin-700-normal.woff"), "CertPerson");
GlobalFonts.registerFromPath(font("montserrat", "montserrat-latin-600-normal.woff"), "CertBody");

// Artwork is 2048x1460. `dx` shifts the day/month blanks, which sit 13px further right on the
// Certified Rent Manager design (its sentence is longer).
export const TIERS = {
  none: { file: "cert-none.jpg", label: "Rent Manager", dx: 0 },
  rm: { file: "cert-rm.jpg", label: "Certified Rent Manager", dx: 13 },
  rmpro: { file: "cert-rmpro.jpg", label: "RM Pro", dx: 0 },
  elite: { file: "cert-elite.jpg", label: "RM Pro Elite", dx: 0 },
};

const INK = "#1b2a4e";

function fit(ctx, text, family, size, maxWidth) {
  ctx.font = `${size}px ${family}`;
  const w = ctx.measureText(text).width;
  if (w > maxWidth) ctx.font = `${Math.floor((size * maxWidth) / w)}px ${family}`;
}

/** The tier's blank certificate with the agent's name, unit, property code and date filled in. */
export async function renderRentalCertificate({ tier, name, unit, propertyCode, day, month, certId = "" }) {
  const t = TIERS[tier] ?? TIERS.none;
  const img = await loadImage(path.join(here, "assets", t.file));
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0);
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  fit(ctx, name.trim(), "CertPerson", 96, 1250);
  ctx.fillText(name.trim(), 1011, 738);

  const write = (text, x, baseline, maxWidth) => {
    fit(ctx, text, "CertBody", 38, maxWidth);
    ctx.fillText(text, x, baseline);
  };
  write(unit, 1288, 910, 270);
  write(propertyCode, 1175, 966, 330);
  write(String(day), 868 + t.dx, 1022, 70);
  write(month, 1169 + t.dx, 1022, 215);

  // Certificate id, faded, in the bottom right corner of the white card.
  if (certId) {
    ctx.font = "26px CertBody";
    ctx.fillStyle = ID_COLOR;
    ctx.textAlign = "right";
    ctx.fillText(`No. ${certId}`, 1880, 1272);
  }

  return canvas.toBuffer("image/jpeg", 92);
}

/** One landscape page holding the certificate image. */
export async function certificatePdf(jpeg) {
  const pdf = await PDFDocument.create();
  const image = await pdf.embedJpg(jpeg);
  const page = pdf.addPage([842, 600]);
  page.drawImage(image, { x: 0, y: 0, width: 842, height: 600 });
  return Buffer.from(await pdf.save());
}
