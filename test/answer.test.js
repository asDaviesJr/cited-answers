import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createAnswerer } from "../lib/answer.js";
import { loadPassages } from "../lib/data.js";
import handler from "../api/ask.js";

const passages = loadPassages(), Q = "Which four functions make up the AI RMF Core?";
const withModel = (text) => createAnswerer(passages, { useModel: true, write: async () => ({ text, usage: { prompt_tokens: 10, completion_tokens: 5 } }) });
const run = (args, env = {}) => spawnSync(process.execPath, ["scripts/eval.js", ...args], { env: { ...process.env, MODEL_KEY: "", ...env }, encoding: "utf8" });

test("every passage has a source address and a sane length", () => {
  assert.ok(passages.length > 500);
  for (const p of passages) { assert.match(p.url, /^https:\/\/(docs\.aws\.amazon\.com|nvlpubs\.nist\.gov)\//); assert.ok(p.text.length > 40); }
  assert.equal(new Set(passages.map((p) => p.id)).size, passages.length);
});
test("a quoted answer is word for word from its source", async () => {
  const a = await createAnswerer(passages, { useModel: false })(Q);
  assert.equal(a.wording, "quoted"); assert.ok(a.sources[0].text.includes(a.text));
});
test("an unrelated question gets no answer and no source", async () => {
  const a = await createAnswerer(passages, { useModel: false })("Who won the World Cup in 2022?");
  assert.equal(a.known, false); assert.deepEqual(a.sources, []);
});
test("a model answer keeps its citation", async () => { const a = await withModel("Govern, map, measure and manage [1].")(Q); assert.equal(a.wording, "model"); assert.equal(a.sources[0].n, 1); });
test("a model answer with no citation is replaced by a quote", async () => assert.equal((await withModel("Four functions.")(Q)).wording, "quoted"));
test("a model answer citing a passage that does not exist is replaced", async () => assert.equal((await withModel("Four [9].")(Q)).wording, "quoted"));
test("the model can say it does not know", async () => assert.equal((await withModel("UNKNOWN")(Q)).known, false));
test("a model failure falls back to a quote", async () => {
  const a = await createAnswerer(passages, { useModel: true, write: async () => { throw new Error("429"); } })(Q);
  assert.equal(a.wording, "quoted");
});
test("the quality gate passes now, and fails when the unknown check is switched off", () => {
  assert.equal(run(["--gate"]).status, 0);
  const broken = run(["--gate"], { BREAK_SEARCH: "1" });
  assert.equal(broken.status, 1); assert.match(broken.stderr, /QUALITY DROPPED: correctly_said_unknown/);
});
test("the saved scorecard matches a fresh run", () => {
  const strip = ({ median_ms, slowest_ms, ...rest }) => rest;
  assert.deepEqual(strip(JSON.parse(run([]).stdout)), strip(JSON.parse(readFileSync("eval/scorecard.json"))));
});
test("the API rejects bad input", async () => {
  const call = async (method, body) => { const r = { setHeader() {}, status(n) { this.code = n; return this; }, json() { return this; } }; await handler({ method, headers: {}, body }, r); return r.code; };
  assert.equal(await call("GET"), 405); assert.equal(await call("POST", { question: "x".repeat(301) }), 400); assert.equal(await call("POST", { question: Q }), 200);
});
