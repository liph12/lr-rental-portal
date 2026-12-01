// Shared by the local Express server (index.js) and the Vercel functions (../api/*.js).
import nodemailer from "nodemailer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderCertificate } from "./certificate.js";
import { getAgentPin, todayPH } from "./pins.js";
import { TIERS, certificatePdf, renderRentalCertificate } from "./rental-certificate.js";
import { rentalEmailHtml, rentalEmailText } from "./rental-email.js";

const assets = path.join(path.dirname(fileURLToPath(import.meta.url)), "assets");
const env = process.env;

// A token may come from either backend (the portal login uses the api. one).
const AUTH_URLS = env.AUTH_URL
  ? env.AUTH_URL.split(",").map((s) => s.trim())
  : [
      "https://api.leuteriorealty.com/lr/v2/public/api/authenticate",
      "https://leuteriorealty.com/api/authenticate",
    ];

/** Only signed-in agents (a valid leuteriorealty.com token) may send mail. Returns a status or null. */
export async function checkAgent(authHeader) {
  const auth = authHeader || "";
  if (!auth) return { status: 401, json: { error: "Not authorised" } };
  for (const url of AUTH_URLS) {
    const r = await fetch(url, {
      headers: { Authorization: auth, Accept: "application/json" },
    }).catch(() => null);
    if (r?.ok) return null;
  }
  return { status: 401, json: { error: "Not authorised" } };
}

export async function health() {
  try {
    await transporter.verify();
    return { status: 200, json: { ok: true } };
  } catch (e) {
    return { status: 500, json: { ok: false, error: e.message } };
  }
}

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: Number(env.SMTP_PORT || 465),
  secure: Number(env.SMTP_PORT || 465) === 465, // implicit TLS
  auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
});

const escapeHtml = (s) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

function emailHtml(name) {
  const n = escapeHtml(name);
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#222;line-height:1.5">
<p>Good Morning, ${n}</p>
<p>Thank you for your support in one of our recent rental transaction facilitated by a Certified Rent.ph Rent Manager.</p>
<p>At Rent.ph, we believe that great service is built on trust and teamwork whether you’re part of our network or a respected collaborator or refferer trying to make a difference in the community.</p>
<p>As part of our <b>Rent.ph Cares "Your Rentals, their Hope"</b>, we’re sending this <b>Token of Appreciation</b> a recognition of your support you extended during the process. We value you who uphold client care, teamwork and service excellence.</p>
<p>Attached is your digital token.<br>Kindly reply to this email if you have received it. Thank you very much!</p>
<p>Warm Regards,<br>Rent.ph Cares Team<br>“Your Rentals, Their Hope”</p>
<hr style="width:160px;margin:16px 0;border:0;border-top:1px solid #999;text-align:left">
<p style="font-size:13px">Disclaimer:<br><i>This token is issued solely as a gesture of appreciation under Rent.ph Cares. It does not represent employment, accreditation, or certification with Rent.ph, Filipino Homes, or its companies. All brand rights are strictly reserved and protected.</i></p>
</div>`;
}

const emailText = (name) =>
  `Good Morning, ${name}

Thank you for your support in one of our recent rental transaction facilitated by a Certified Rent.ph Rent Manager.

Attached is your digital token.
Kindly reply to this email if you have received it. Thank you very much!

Warm Regards,
Rent.ph Cares Team
“Your Rentals, Their Hope”

Disclaimer: This token is issued solely as a gesture of appreciation under Rent.ph Cares. It does not represent employment, accreditation, or certification with Rent.ph, Filipino Homes, or its companies. All brand rights are strictly reserved and protected.`;

/** { to, name, certId? } -> emails the Token of Appreciation (with the certificate attached). */
export async function sendAppreciation(body) {
  const to = String(body?.to || "").trim();
  const name = String(body?.name || "").trim();
  if (!/^\S+@\S+\.\S+$/.test(to))
    return { status: 400, json: { error: "A valid recipient email is required" } };
  if (!name)
    return { status: 400, json: { error: "The recipient name is required" } };
  const certId = String(body?.certId || "").trim();
  if (certId && !/^RPH-[A-Z]{2}[\w-]+$/.test(certId))
    return { status: 400, json: { error: "Invalid certificate id" } };
  try {
    const png = await renderCertificate(name, certId);
    const info = await transporter.sendMail({
      from: {
        name: env.FROM_NAME || "Rent.ph",
        address: env.FROM_ADDRESS || env.SMTP_USER,
      },
      to,
      subject: "🎉 Rent.ph Cares: Your Token of Appreciation",
      text: emailText(name),
      html: emailHtml(name),
      attachments: [
        {
          filename: "Token-of-Appreciation.png",
          content: png,
          contentType: "image/png",
        },
      ],
    });
    return { status: 200, json: { ok: true, messageId: info.messageId } };
  } catch (e) {
    return { status: 500, json: { error: e.message } };
  }
}

/**
 * A tenant agent recorded a sale: emails them the certificate (PDF) for the highest pin they hold
 * (Rent PH is not a tier) plus the Tenant Details. The tier is worked out here from the agent's
 * sales, using the same cluster rules as the Pinning Tracker.
 */
export async function sendRentalCertificate(body) {
  const b = body || {};
  const to = String(b.to || "").trim();
  const name = String(b.name || "").trim();
  const propertyCode = String(b.propertyCode || "").trim();
  if (!/^\S+@\S+\.\S+$/.test(to))
    return { status: 400, json: { error: "A valid recipient email is required" } };
  if (!name || !propertyCode)
    return { status: 400, json: { error: "The agent name and property code are required" } };
  try {
    // The lookup email is only a data source: never mail it.
    if (env.PIN_LOOKUP_EMAIL && to.toLowerCase() === env.PIN_LOOKUP_EMAIL.toLowerCase())
      return { status: 400, json: {
        error: `${to} is the pin-data test account and never receives email; record the sale as the actual tenant agent`,
      } };
    const certId = String(b.certId || "").trim();
    if (certId && !/^RPH-[A-Z]{2}[\w-]+$/.test(certId))
      return { status: 400, json: { error: "Invalid certificate id" } };
    const today = todayPH();
    // PIN_LOOKUP_EMAIL (testing): read the pin data of this agent instead of the recipient's.
    const { tier } = await getAgentPin(env.PIN_LOOKUP_EMAIL || to, today);
    const { label } = TIERS[tier];
    const [, m, d] = today.split("-").map(Number);
    const month = new Date(2000, m - 1, 1).toLocaleString("en-US", { month: "long" });
    const jpeg = await renderRentalCertificate({
      tier,
      name,
      unit: String(b.unit || "").trim(),
      propertyCode,
      day: d,
      month,
      certId,
    });
    const pdf = await certificatePdf(jpeg);
    const details = {
      tenantName: b.tenantName,
      tenantPhone: b.tenantPhone,
      tenantEmail: b.tenantEmail,
      propertyCode,
      listing: b.listing,
      startDate: b.startDate,
      endDate: b.endDate,
      amount: b.amount,
    };
    const info = await transporter.sendMail({
      from: { name: env.FROM_NAME || "Rent.ph", address: env.FROM_ADDRESS || env.SMTP_USER },
      to,
      subject: "🎉 Congratulations on Your Successful Rental!",
      text: rentalEmailText({ agentName: name, tierLabel: label, details }),
      html: rentalEmailHtml({ agentName: name, tierLabel: label, details }),
      attachments: [
        {
          filename: `Rent.ph-${label.replace(/\s+/g, "-")}-Certificate.pdf`,
          content: pdf,
          contentType: "application/pdf",
        },
        { filename: "rentph-logo.png", path: path.join(assets, "rentph-logo.png"), cid: "rentph-logo" },
        { filename: "rentph-mascot.png", path: path.join(assets, "rentph-mascot.png"), cid: "rentph-mascot" },
      ],
    });
    return { status: 200, json: { ok: true, tier, messageId: info.messageId } };
  } catch (e) {
    return { status: 500, json: { error: e.message } };
  }
}
