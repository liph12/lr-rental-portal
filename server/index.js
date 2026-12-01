import express from "express";
import cors from "cors";
import { checkAgent, health, sendAppreciation, sendRentalCertificate } from "./handlers.js";

const env = process.env;
const PORT = Number(env.PORT || 8787);
const origins = (env.ALLOWED_ORIGINS || "http://localhost:5173")
  .split(",")
  .map((s) => s.trim());

const app = express();
// Any localhost port is allowed (Vite moves to 5174, 5175... when 5173 is busy), plus ALLOWED_ORIGINS.
app.use(
  cors({
    origin: (origin, cb) =>
      cb(
        null,
        !origin ||
          origins.includes(origin) ||
          /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin),
      ),
  }),
);
app.use(express.json({ limit: "50kb" }));

const send = (res, { status, json }) => res.status(status).json(json);

async function requireAgent(req, res, next) {
  try {
    const denied = await checkAgent(req.get("authorization"));
    if (denied) return send(res, denied);
    next();
  } catch {
    res.status(502).json({ error: "Could not verify the token" });
  }
}

app.get("/api/health", async (_req, res) => send(res, await health()));
app.post("/api/send-appreciation", requireAgent, async (req, res) =>
  send(res, await sendAppreciation(req.body)),
);
app.post("/api/send-rental-certificate", requireAgent, async (req, res) =>
  send(res, await sendRentalCertificate(req.body)),
);

app.listen(PORT, () =>
  console.log(`Mail server listening on http://localhost:${PORT}`),
);
