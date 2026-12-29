// Keyword search (BM25) in plain JavaScript. No database is needed for a few hundred passages.
const STOP = new Set("a an the is are was were be been do does did can could would should may might will i we you your our us it its this that these those of to in on at by for from and or as with what which who whom when where why how there have has had if than then into about me my not no any all some each".split(" "));

export function tokens(text) {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
}
function stem(w) {
  if (w.length <= 4) return w;
  return w.replace(/(ations|ation|ments|ment|ings|ing|ies|ied|ed|es|s|e|y)$/, "");
}

export function buildIndex(passages) {
  const docs = passages.map((p) => {
    const words = [...tokens(p.title), ...tokens(p.text)], count = new Map();
    for (const w of words) count.set(w, (count.get(w) ?? 0) + 1);
    return { p, count, size: words.length };
  });
  const seenIn = new Map();
  for (const d of docs) for (const w of d.count.keys()) seenIn.set(w, (seenIn.get(w) ?? 0) + 1);
  return { docs, avg: docs.reduce((n, d) => n + d.size, 0) / docs.length, idf: (w) => Math.log(1 + (docs.length - (seenIn.get(w) ?? 0) + 0.5) / ((seenIn.get(w) ?? 0) + 0.5)) };
}

// `match` is the share of the question's meaning-bearing words found in the passage, with rare words counting more.
export function search({ docs, avg, idf }, question, limit = 4) {
  const q = [...new Set(tokens(question))], total = q.reduce((n, w) => n + idf(w), 0) || 1;
  return docs.map(({ p, count, size }) => {
    let score = 0, found = 0;
    for (const w of q) {
      const n = count.get(w); if (!n) continue;
      score += (idf(w) * n * 2.2) / (n + 1.2 * (0.25 + (0.75 * size) / avg)); found += idf(w);
    }
    return { ...p, score, match: found / total };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}
