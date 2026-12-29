// Runs the question set and prints a scorecard. With --gate it exits with an error when a score falls below eval/gate.json.
// Use --set tune while changing things. Look at the test set only to report results.
import { readFileSync, writeFileSync } from "node:fs";
import { createAnswerer } from "../lib/answer.js";
import { buildIndex, search } from "../lib/search.js";
import { modelReady } from "../lib/model.js";
import { loadPassages } from "../lib/data.js";

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i < 0 ? fallback : process.argv[i + 1]; };
const set = arg("--set", "test"), passages = loadPassages();
const rows = JSON.parse(readFileSync("eval/questions.json")).filter((r) => r.set === set);
const answer = createAnswerer(passages, process.env.BREAK_SEARCH ? { minMatch: 0 } : {}), index = buildIndex(passages);
const PRICE = { in: 0.06 / 1e6, out: 0.4 / 1e6 }; // glm-4.7-flash list price in dollars per token, checked 2026-12-29

const n = { answerable: 0, unanswerable: 0, top1: 0, top3: 0, answered: 0, fact: 0, refused: 0, model_calls: 0, fell_back_to_quote: 0 }, times = []; let cost = 0;
for (const r of rows) {
  const start = performance.now(), a = await answer(r.q); times.push(performance.now() - start);
  if (modelReady() && a.wording === "quoted") n.fell_back_to_quote++;
  if (a.usage) n.model_calls++, cost += a.usage.prompt_tokens * PRICE.in + a.usage.completion_tokens * PRICE.out;
  const note = [];
  if (r.docs.length) {
    n.answerable++;
    const docs = search(index, r.q, 3).map((h) => h.doc);
    if (r.docs.includes(docs[0])) n.top1++; else note.push(`first result was ${docs[0]}`);
    if (docs.some((d) => r.docs.includes(d))) n.top3++; else note.push("right source not in top 3");
    if (a.known) n.answered++; else note.push("said it does not know");
    if (a.known && new RegExp(r.fact, "i").test(a.text)) n.fact++; else if (a.known) note.push("expected fact missing from the answer");
  } else { n.unanswerable++; if (!a.known) n.refused++; else note.push(`should have said it does not know, cited ${a.sources[0].doc}`); }
  if (note.length && process.argv.includes("--misses")) console.log(`- ${r.q}\n    ${note.join("; ")}`);
}
times.sort((a, b) => a - b);
const share = (a, b) => Math.round((100 * a) / b);
const card = {
  set, questions: rows.length, model: modelReady() ? "GLM 4.7 Flash on Cloudflare Workers AI" : "none (quotes the guides)",
  right_source_first: share(n.top1, n.answerable), right_source_in_top_3: share(n.top3, n.answerable),
  expected_fact_in_answer: share(n.fact, n.answerable), wrongly_said_unknown: share(n.answerable - n.answered, n.answerable),
  correctly_said_unknown: share(n.refused, n.unanswerable),
  median_ms: Number(times[times.length >> 1].toFixed(1)), slowest_ms: Number(times.at(-1).toFixed(1)), dollars_per_question: Number((cost / rows.length).toFixed(6)),
  counts: n,
};
console.log(JSON.stringify(card, null, 2));
if (process.argv.includes("--save")) for (const f of ["eval", "web"].map((d) => `${d}/scorecard${modelReady() ? "-model" : ""}.json`)) writeFileSync(f, JSON.stringify(card, null, 2) + "\n");
if (process.argv.includes("--gate")) {
  const bad = Object.entries(JSON.parse(readFileSync(modelReady() ? "eval/gate-model.json" : "eval/gate.json"))).filter(([k, min]) => card[k] < min);
  for (const [k, min] of bad) console.error(`QUALITY DROPPED: ${k} is ${card[k]}, the minimum is ${min}`);
  if (bad.length) process.exit(1); console.log("Quality gate passed.");
}
