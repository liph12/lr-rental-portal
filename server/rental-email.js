const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const peso = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0
    ? `₱${n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : "";
};

const longDate = (iso) => {
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

/** Rows of the "Tenant Details" box; empty values are left out. */
export function tenantRows(d) {
  const period = [longDate(d.startDate), longDate(d.endDate)].filter(Boolean).join(" – ");
  const amount = peso(d.amount);
  return [
    ["Tenant Name", d.tenantName],
    ["Phone", d.tenantPhone],
    ["Email", d.tenantEmail],
    ["Property Code", d.propertyCode],
    ["Listing", d.listing],
    ["Lease Period", period],
    ["Amount", amount && `${amount} (Monthly)`],
  ].filter(([, v]) => v);
}

export function rentalEmailHtml({ agentName, tierLabel, details }) {
  const rows = tenantRows(details)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 12px 8px 0;color:#475467;font-weight:bold;white-space:nowrap;vertical-align:top">${esc(k)}:</td><td style="padding:8px 0;color:#101828">${esc(v)}</td></tr>`,
    )
    .join("");
  return `<div style="background:#f2f5fb;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:620px;margin:0 auto;background:#fff;border:1px solid #d9e0ef;border-radius:24px;overflow:hidden">
  <table role="presentation" width="100%" style="padding:20px 28px;border-bottom:1px solid #d9e0ef"><tr>
    <td><img src="cid:rentph-logo" alt="Rent.ph" height="40" style="display:block"></td>
    <td align="right"><span style="background:#eef3fc;border:1px solid #d3def5;color:#0d3b9e;border-radius:999px;padding:7px 16px;font-size:13px;font-weight:bold">Tenant Agent Rented</span></td>
  </tr></table>
  <table role="presentation" width="100%" style="padding:24px 28px 8px"><tr>
    <td width="150" valign="middle"><img src="cid:rentph-mascot" alt="" width="140" style="display:block"></td>
    <td valign="middle" style="padding-left:12px">
      <div style="color:#0d3b9e;font-size:13px;font-weight:bold;letter-spacing:1px">TENANT AGENT</div>
      <div style="font-family:Georgia,'Times New Roman',serif;color:#0b2554;font-size:28px;font-weight:bold;line-height:1.2;margin-top:6px">Your Rental Sale is Recorded!</div>
    </td>
  </tr></table>
  <div style="padding:8px 28px 28px;font-size:15px;line-height:1.6;color:#101828">
    <hr style="border:0;border-top:1px solid #d9e0ef;margin:0 0 20px">
    <p>Hello <b>${esc(agentName)}</b>,</p>
    <p>Congratulations! The property listing you facilitated has been successfully rented and has been marked as Rented on Rent.ph.</p>
    <p>Thank you for your assistance in facilitating this successful rental transaction!</p>
    <p>Your <b>Certificate of Successful Rental</b> is attached to this email as a PDF for your reference.</p>
    <div style="background:#f5f8fe;border:1px solid #d9e0ef;border-radius:18px;padding:14px 24px;margin-top:22px">
      <div style="font-family:Georgia,serif;font-size:17px;font-weight:bold;color:#0b2554;padding:6px 0">Tenant Details</div>
      <table role="presentation" style="font-size:14px;border-collapse:collapse">${rows}</table>
    </div>
  </div>
  <div style="border-top:1px solid #d9e0ef;padding:20px;text-align:center;font-family:Georgia,serif;font-size:14px;font-weight:bold;color:#0d3b9e">© ${new Date().getFullYear()} Rent.ph · Philippines' No. 1 Rental Website</div>
</div></div>`;
}

export function rentalEmailText({ agentName, tierLabel, details }) {
  const lines = tenantRows(details).map(([k, v]) => `${k}: ${v}`);
  return `Hello ${agentName},

Congratulations! The property listing you facilitated has been successfully rented and has been marked as Rented on Rent.ph.

Thank you for your assistance in facilitating this successful rental transaction!

Your Certificate of Successful Rental is attached to this email as a PDF for your reference.

Tenant Details
${lines.join("\n")}

Rent.ph · Philippines' No. 1 Rental Website`;
}
