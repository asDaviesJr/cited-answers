import { readFileSync } from "node:fs";
const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}/passages.json`, import.meta.url)));
export const loadPassages = () => [...read("aws"), ...read("nist")];
