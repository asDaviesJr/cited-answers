const $ = (s) => document.querySelector(s);
const el = (t, p = {}, ...k) => { const n = Object.assign(document.createElement(t), p); n.append(...k); return n; };
async function ask(question) {
  $("#q").value = question; $("#out").replaceChildren(el("p", {}, "Searching the guides…"));
  try {
    const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question }) }), a = await r.json();
    if (!r.ok) throw new Error(a.error);
    $("#out").replaceChildren(el("p", { className: "a" }, a.text), ...a.sources.map((s) => {
      const i = s.text.indexOf(a.text), passage = el("p");
      if (i >= 0) passage.append(s.text.slice(0, i), el("mark", {}, a.text), s.text.slice(i + a.text.length)); else passage.append(s.text);
      return el("div", { className: "src" }, s.n ? `[${s.n}] ` : "Source: ", el("a", { href: s.url, target: "_blank", rel: "noopener" }, s.title), el("details", {}, el("summary", {}, "Show the full passage"), passage));
    }), ...(a.wording === "quoted" ? [el("p", { className: "how" }, "This text is quoted from the guide. No AI model wrote it.")] : a.wording === "model" ? [el("p", { className: "how" }, "An AI model wrote this from the passages above. Check the source before you rely on it.")] : []));
  } catch (e) { $("#out").replaceChildren(el("p", {}, e.message || "Something went wrong. Please try again.")); }
}
$("form").addEventListener("submit", (e) => { e.preventDefault(); const q = $("#q").value.trim(); if (q) ask(q); });
document.querySelectorAll(".tries button").forEach((b) => b.addEventListener("click", () => ask(b.textContent)));
const [q, m] = await Promise.all(["/scorecard.json", "/scorecard-model.json"].map(async (u) => (await fetch(u)).json()));
$("#about").textContent = `Quotes only, compared with ${m.model}.`;
$("#card").append(el("div", { className: "th" }, el("dt", {}, ""), el("dd", {}, "Quotes"), el("dd", {}, "AI")));
for (const [label, k] of [["Answer contains the expected fact", "expected_fact_in_answer"], ["Says it does not know when it should", "correctly_said_unknown"], ["Says it does not know when it should not", "wrongly_said_unknown"], ["Right source is in the top 3", "right_source_in_top_3"]]) $("#card").append(el("div", {}, el("dt", {}, label), el("dd", {}, q[k] + "%"), el("dd", {}, m[k] + "%")));
