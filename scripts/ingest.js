// Downloads the guides once and cuts them into passages of about 180 words.
// The output is committed, so tests and the demo never depend on the network.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extractText, getDocumentProxy } from "unpdf";

const AWS = "https://docs.aws.amazon.com/wellarchitected/latest/framework/";
const NIST = [
  { id: "ai-rmf", title: "NIST AI Risk Management Framework (AI 100-1)", url: "https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf", first: 6 },
  { id: "zero-trust", title: "NIST Zero Trust Architecture (SP 800-207)", url: "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-207.pdf", first: 10 },
];
const WORDS = 180;
mkdirSync(".cache", { recursive: true });

async function get(url, name) {
  const file = `.cache/${name}`;
  if (!existsSync(file)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} returned ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    await new Promise((r) => setTimeout(r, 150));
  }
  return readFileSync(file);
}

function cut(text) {
  // Split on sentence ends, then fill passages up to the word limit.
  const out = []; let now = [];
  for (const s of text.replace(/\s+/g, " ").trim().split(/(?<=[.!?:])\s+(?=[A-Z(])/)) {
    const n = s.split(" ").length;
    if (now.length && now.join(" ").split(" ").length + n > WORDS) { out.push(now.join(" ")); now = []; }
    now.push(s);
  }
  if (now.length) out.push(now.join(" "));
  return out.filter((p) => p.split(" ").length > 12);
}

const tidy = (page) => page.replace(/\s+/g, " ")
  .replace(/^NIST AI 100-1 AI RMF 1\.0 |NIST SP 800-207 ZERO TRUST ARCHITECTURE \S+ This publication is available free of charge from: \S+ | ?Page \d+$/g, "")
  .replace(/([a-z])- ([a-z])/g, "$1$2");

// AWS: every best practice in the security pillar, plus backup and disaster recovery.
const toc = JSON.parse(await get(`${AWS}toc-contents.json`, "toc.json"));
const pages = [];
(function walk(list) { for (const x of list) { if (/^(sec\d\d|rel09|rel13)-bp\d+\.html$/.test(x.href ?? "")) pages.push(x); walk(x.contents ?? []); } })(toc.contents);
const aws = [];
for (const p of pages) {
  const md = String(await get(AWS + p.href.replace(".html", ".md"), p.href.replace(".html", ".md")));
  const text = md.replace(/^#\s.*$/m, "").split(/^#+\s*Resources|\*\*Related (best practices|documents)/m)[0]
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/<[^>]+>/g, "").replace(/[*`#\\]/g, "").replace(/^\s*(\+|\d+\.)\s+/gm, "");
  cut(text).forEach((t, i) => aws.push({ id: `${p.href.replace(".html", "")}.${i + 1}`, doc: p.href.replace(".html", ""), title: p.title, url: AWS + p.href, text: t }));
}
const nist = [];
for (const d of NIST) {
  const pdf = await getDocumentProxy(new Uint8Array(await get(d.url, `${d.id}.pdf`)));
  const { text } = await extractText(pdf, { mergePages: false });
  // Skip the contents pages, drop the repeated page header, and rejoin words split at line ends.
  text.forEach((page, n) => n + 1 >= d.first && cut(tidy(page)).forEach((t, i) => nist.push({ id: `${d.id}.p${n + 1}.${i + 1}`, doc: `${d.id}.p${n + 1}`, title: `${d.title}, PDF page ${n + 1}`, url: `${d.url}#page=${n + 1}`, text: t })));
}
const save = (f, rows) => writeFileSync(f, "[\n" + rows.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n");
save("data/aws/passages.json", aws); save("data/nist/passages.json", nist);
console.log(`${pages.length} AWS pages, ${aws.length} passages; ${NIST.length} NIST guides, ${nist.length} passages`);
