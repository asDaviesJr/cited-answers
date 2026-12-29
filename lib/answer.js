// Question in, cited answer out. Without a model it quotes the guide. With one, it writes a short answer and checks it.
import { buildIndex, search, tokens } from "./search.js";
import { modelReady, writeAnswer } from "./model.js";

// Both chosen on the 16 tuning questions only. With a model the search can be looser, because the model can also say it does not know.
export const MIN_MATCH = 0.6, MIN_MATCH_WITH_MODEL = 0.3, PASSAGES = 6;

const sentences = (t) => t.split(/(?<=[.!?])\s+(?=[A-Z])/);
// The three neighbouring sentences that share the most question words, with rare words counting more.
function quote(text, question, idf) {
  const q = new Set(tokens(question)), s = sentences(text);
  const score = (i) => [...new Set(tokens(s.slice(i, i + 3).join(" ")))].filter((w) => q.has(w)).reduce((n, w) => n + idf(w), 0);
  let best = 0;
  for (let i = 1; i <= s.length - 3; i++) if (score(i) > score(best)) best = i;
  return s.slice(best, best + 3).join(" ");
}

export function createAnswerer(passages, { useModel = modelReady(), write = writeAnswer, minMatch = useModel ? MIN_MATCH_WITH_MODEL : MIN_MATCH } = {}) {
  const index = buildIndex(passages);
  return async function answer(question) {
    const hits = search(index, question, PASSAGES);
    const sources = hits.map(({ id, doc, title, url, text }) => ({ id, doc, title, url, text }));
    const unknown = { known: false, text: "I do not know. The guides I can search do not seem to cover that.", sources: [], wording: "fixed", usage: null };
    if (!hits.length || Math.max(...hits.map((h) => h.match)) < minMatch) return unknown;
    const quoted = { known: true, text: quote(hits[0].text, question, index.idf), sources: sources.slice(0, 1), wording: "quoted", usage: null };
    if (!useModel) return quoted;
    try {
      const { text, usage } = await write(question, hits);
      if (/^UNKNOWN\b/.test(text)) return { ...unknown, usage };
      const cited = [...new Set([...text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))];
      // An answer with no citation, or one that points to nothing, is not shown.
      if (!cited.length || cited.some((n) => n < 1 || n > hits.length)) return { ...quoted, usage };
      return { known: true, text, sources: cited.map((n) => ({ n, ...sources[n - 1] })), wording: "model", usage };
    } catch { return quoted; }
  };
}
