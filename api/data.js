/**
 * GET    /api/data?key=...          -> { key, value } or 404 if not found
 * POST   /api/data   { key, value } -> { ok: true }
 * DELETE /api/data?key=...          -> { ok: true }
 *
 * This replaces Claude's window.storage with a real database (Upstash
 * Redis), so BandSync Live keeps working regardless of Claude's own
 * storage system.
 */

const URL = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

async function command(args) {
  if (!URL || !TOKEN) {
    throw new Error("Upstash not configured. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.");
  }
  const res = await fetch(URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`Upstash error: ${res.status} ${res.statusText}`);
  const data = await res.json();
  return data.result;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    if (req.method === "GET") {
      const key = req.query.key;
      if (!key) return res.status(400).json({ error: "Missing key" });
      const value = await command(["GET", key]);
      if (value === null || value === undefined) return res.status(404).json({ error: "Not found" });
      return res.status(200).json({ key, value });
    }
    if (req.method === "POST") {
      const { key, value } = req.body || {};
      if (!key || value === undefined) return res.status(400).json({ error: "Missing key or value" });
      await command(["SET", key, value]);
      return res.status(200).json({ ok: true });
    }
    if (req.method === "DELETE") {
      const key = req.query.key;
      if (!key) return res.status(400).json({ error: "Missing key" });
      await command(["DEL", key]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    console.error("Storage request failed:", err.message);
    return res.status(502).json({ error: "Storage request failed" });
  }
};
