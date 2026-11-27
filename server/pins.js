// Server-side port of the portal's pin rules (src/hooks/useQualifiedRentManagers.ts), used to
// decide which certificate an agent gets. Keep the two in sync. Rent PH is not needed here.
const RM = 5000;
const RMPRO = 50000;
export const ELITE_MIN_CYCLES = 6;

const API = "https://leuteriorealty.com/api/rental";

const pad = (n) => String(n).padStart(2, "0");

/** Today in the Philippines as YYYY-MM-DD. */
export const todayPH = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

function biMonthlyClusters(year) {
  const last = (m) => new Date(year, m, 0).getDate();
  const out = [];
  for (let m = 1; m <= 12; m += 2) {
    out.push({
      monthFrom: `${year}-${pad(m)}`,
      monthTo: `${year}-${pad(m + 1)}`,
      from: { start: `${year}-${pad(m)}-01`, end: `${year}-${pad(m)}-${pad(last(m))}` },
      to: { start: `${year}-${pad(m + 1)}-01`, end: `${year}-${pad(m + 1)}-${pad(last(m + 1))}` },
    });
  }
  return out;
}

// Pins rotate RM -> Rent PH -> RMPro; a cycle is 50k. Within each cycle a pin is earned when
// its level is reached, so this returns how many times `level` was reached.
function countEarned(sales, level) {
  const total = sales.reduce((sum, s) => sum + s.remittance, 0);
  return total >= level ? Math.floor((total - level) / RMPRO) + 1 : 0;
}

function clusterSales(cluster, sales, cutOffs, today) {
  const cutOff = (month) => cutOffs.find((d) => d.month_year === month)?.date ?? "";
  const covered = (s, cut, from, to) =>
    s.remittanceDate >= from && s.remittanceDate <= to && s.remittanceDateAdded <= cut;
  const fromCut = cutOff(cluster.monthFrom);
  const toCut = cutOff(cluster.monthTo) || today;
  const start = sales
    .filter((s) => s.remittanceMonth === cluster.monthFrom)
    .filter((s) => covered(s, fromCut, cluster.from.start, cluster.from.end));
  const end = sales
    .filter((s) => s.remittanceMonth === cluster.monthTo)
    .filter((s) => covered(s, toCut, cluster.to.start, cluster.to.end));
  return { start, end };
}

/**
 * RMPro and RMPro Elite run on a September 1 -> August 31 year (e.g. Sep 2026 -> Aug 2027).
 * Returns the start year of the one containing `today`.
 */
export function pinYearStart(today) {
  const [y, m] = today.split("-").map(Number);
  return m >= 9 ? y : y - 1;
}

/**
 * The highest pin an agent holds right now:
 *  - "elite": 6+ RMPro cycles in the Sep -> Aug pin year
 *  - "rmpro": at least 1 RMPro cycle in the Sep -> Aug pin year
 *  - "rm": a Rent Manager pin in the current bi-monthly cluster (e.g. NOV-DEC)
 *  - "none": otherwise (plain Rent Manager certificate)
 */
export async function getAgentPin(email, today = todayPH()) {
  const startYear = pinYearStart(today);
  const periodFrom = `${startYear}-09-01`;
  const periodTo = `${startYear + 1}-08-31`;
  const get = async (url) => {
    const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
    return r.json();
  };
  const [cutOffs, sales] = await Promise.all([
    get(`${API}/sales-cutoff-dates`),
    get(`${API}/rent-managers-sales?from=${periodFrom}&to=${periodTo}`),
  ]);
  const agent = (sales.data ?? []).find(
    (r) => (r.email || "").trim().toLowerCase() === email.trim().toLowerCase(),
  );
  if (!agent) return { tier: "none", reason: "agent not in the sales data" };

  // SEP-OCT and NOV-DEC of the start year, then JAN-FEB ... JUL-AUG of the next.
  const clusters = [
    ...biMonthlyClusters(startYear).slice(4),
    ...biMonthlyClusters(startYear + 1).slice(0, 4),
  ];
  let rmProCycles = 0;
  let currentRm = 0;
  for (const cluster of clusters) {
    const { start, end } = clusterSales(cluster, agent.rentalSales ?? [], cutOffs, today);
    // First-month sales only carry into the second month when they reached the RM pin.
    const hasStart = start.reduce((t, s) => t + s.remittance, 0) >= RM;
    const qualified = hasStart ? [...start, ...end] : end;
    rmProCycles += countEarned(qualified, RMPRO);
    if (today >= cluster.from.start && today <= cluster.to.end) {
      currentRm = countEarned(qualified, RM);
    }
  }

  const tier = rmProCycles >= ELITE_MIN_CYCLES ? "elite" : rmProCycles ? "rmpro" : currentRm ? "rm" : "none";
  return { tier, rmProCycles, currentRm, periodFrom, periodTo };
}
