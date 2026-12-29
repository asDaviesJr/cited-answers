# Cited answers

Live demo: https://cited-answers.vercel.app

Ask a question about AWS security guidance, the NIST AI Risk Management Framework or NIST Zero Trust Architecture. The answer shows exactly where it came from. If the guides do not cover the question, it says so.

## How it works

```mermaid
flowchart LR
  D[62 AWS pages, 2 NIST guides] --> I[scripts/ingest.js<br>563 short passages]
  Q[Question] --> S[Keyword search, BM25<br>lib/search.js]
  I --> S
  S -- weak match --> U[I do not know]
  S -- top 6 passages --> M[AI answer, GLM 4.7 Flash<br>lib/model.js]
  M --> C{Real citation?}
  C -- yes --> A[Answer with sources]
  C -- no --> W[Quote from the guide]
  T[52 test questions] --> E[scripts/eval.js] --> G{Quality gate<br>GitHub Actions}
```

## Scorecard

Measured on 36 test questions: 28 that the guides answer and 8 that they do not. Another 16 questions were used for tuning and are not counted.

| Measure | Quotes only, no AI model | With GLM 4.7 Flash |
|---|---|---|
| Right source is the first result | 61% (17 of 28) | same search |
| Right source is in the top 3 | 82% (23 of 28) | same search |
| Answer contains the expected fact | 36% (10 of 28) | 86% (24 of 28) |
| Says it does not know when it should | 88% (7 of 8) | 100% (8 of 8) |
| Says it does not know when it should not | 29% (8 of 28) | 0% (0 of 28) |
| Cost per question | $0 | $0.000086 at list price, $0 on the free allowance |
| Time per question | under 5 ms | 0.75 s typical, 6.8 s slowest |

Times were measured from my laptop. The search usually finds the right page, but quoting three sentences often misses the fact. The model closes most of that gap because it reads all six passages.

"Contains the expected fact" is a check for key words, so it can miss a correct answer that uses other words. The test set is small, so one question moves a score by 3 to 4 points.

## The quality gate

GitHub Actions runs `npm run gate` on every push, without the model, so it is free and gives the same result every time. The build fails if a score drops below the minimums in `eval/gate.json`. When the model is connected, the same command checks it against `eval/gate-model.json`. I run that one by hand. One of the tests breaks the "I do not know" check on purpose and confirms that the gate fails.

## What I would do next

1. Add meaning-based (vector) search, since several misses use different words from the guides.
2. Write a new test set before tuning again, because I have now seen the misses in this one.

## Sources and licences

Code is under the MIT licence. The guide text is not: see `data/aws/NOTICE.md` (CC BY-SA 4.0) and `data/nist/NOTICE.md`.

## Run it

```bash
npm install
npm test
npm run eval -- --misses
npm run dev
```

Set `MODEL_URL` and `MODEL_KEY` to use a model. Without them the app quotes the guides.
