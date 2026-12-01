import { checkAgent } from "../server/handlers.js";

/** Runs a handler from ../server/handlers.js as a Vercel function (POST + a valid bearer token). */
export function route(handle, { auth = true, method = "POST" } = {}) {
  return async function handler(req, res) {
    if (req.method !== method) {
      res.setHeader("Allow", method);
      return res.status(405).json({ error: "Method not allowed" });
    }
    try {
      if (auth) {
        const denied = await checkAgent(req.headers.authorization);
        if (denied) return res.status(denied.status).json(denied.json);
      }
      const { status, json } = await handle(req.body);
      return res.status(status).json(json);
    } catch (e) {
      return res.status(502).json({ error: e.message });
    }
  };
}
