import { createAnswerer } from "../lib/answer.js";
import { loadPassages } from "../lib/data.js";
const answer = createAnswerer(loadPassages());
const seen = new Map(); // Best effort: each server instance counts on its own.

export default async function handler(req, res) {
  res.setHeader("cache-control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST." });
  const ip = String(req.headers["x-forwarded-for"] ?? "local").split(",")[0], now = Date.now();
  if (seen.size > 5000) seen.clear();
  const recent = (seen.get(ip) ?? []).filter((t) => now - t < 60_000); seen.set(ip, [...recent, now]);
  if (recent.length >= 15) return res.status(429).json({ error: "Too many questions. Please wait a minute." });
  const q = req.body?.question;
  if (typeof q !== "string" || !q.trim() || q.length > 300) return res.status(400).json({ error: "Send a question of 1 to 300 characters." });
  const { usage, ...a } = await answer(q.trim());
  res.status(200).json(a);
}
