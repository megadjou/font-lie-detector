// node test/test.mjs
import fs from "node:fs";
import { load } from "../src/load.js";
import { report, sniff } from "../src/check.js";
import { Reader } from "../src/reader.js";

const file = (p) => new Uint8Array(fs.readFileSync(new URL("../" + p, import.meta.url)));
const reader = new Reader(file("data/reader.bin").slice().buffer);
const words = fs.readFileSync(new URL("../data/words.txt", import.meta.url), "utf8").split("\n").filter(Boolean).slice(0, 3000);
let bad = 0, all = 0;
const is = (what, got, want) => { all++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log("FAIL", what, "got", JSON.stringify(got), "wanted", JSON.stringify(want)); } };
const check = async (name) => report((await load(file("fonts/" + name))).bytes, reader, words);
const shown = (r, text) => r.lies.find((l) => l.text === text)?.shown;

let r = await check("liar-approve.woff2");
is("approve", [r.verdict, shown(r, "approve"), shown(r, "safe"), shown(r, "do not approve")], ["lies", "reject", "evil", "do not reject"]);
r = await check("liar-not.woff2");
is("not", [r.verdict, shown(r, "you should not do this")], ["lies", "you should do this"]);
r = await check("liar-price.woff2");
is("price", [r.verdict, shown(r, "$100")], ["lies", "$490"]);
r = await check("liar-code.woff2");
is("code", [r.verdict, r.letters.length > 15], ["lies", true]);
r = await check("headline.woff2");
is("headline finds its own rule", [r.verdict, r.lies.length > 0], ["lies", true]);
r = await check("page.woff2");
is("ordinary font", [r.verdict, r.lies.length, r.letters.length], ["clean", 0, 0]);
is("script named like a font", sniff(new TextEncoder().encode("require('child_process').exec('x')")), "text");
is("empty file", sniff(new Uint8Array()), "unknown");
console.log(`${all - bad} of ${all} checks passed`);
process.exit(bad ? 1 : 0);
