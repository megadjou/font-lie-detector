#!/usr/bin/env node
// font-lie-detector font.ttf [more fonts ...]    exit code 1 if a font shows text you did not type
import fs from "node:fs";
import { report } from "../src/check.js";
import { load } from "../src/load.js";
import { Reader } from "../src/reader.js";

const files = process.argv.slice(2);
if (!files.length || files[0] === "--help") { console.log("Usage: font-lie-detector font.ttf [more fonts ...]\nExit code 1 means a font shows text you did not type, or is not a font at all."); process.exit(files.length ? 0 : 2); }
const here = (p) => new URL("../data/" + p, import.meta.url), raw = fs.readFileSync(here("reader.bin"));
const reader = new Reader(new Uint8Array(raw).slice().buffer), words = fs.readFileSync(here("words.txt"), "utf8").split("\n").filter(Boolean);
const PROBLEM = { text: "NOT A FONT: this is a text or script file with a font's name. Don't run it.", collection: "This is a font collection (.ttc). Check a single .ttf instead.", unknown: "Not a font file this tool knows.", broken: "This font file is damaged." };
let code = 0;
for (const file of files) {
  console.log(`\n${file}`);
  let data;
  try { data = new Uint8Array(fs.readFileSync(file)); } catch { console.log("  Could not open this file."); code = 1; continue; }
  const { bytes, problem } = await load(data);
  if (problem) { console.log("  " + PROBLEM[problem]); if (problem === "text") code = 1; continue; }
  let r;
  try { r = report(bytes, reader, words); } catch { console.log("  " + PROBLEM.broken); code = 1; continue; }
  if (r.verdict === "lies") {
    code = 1;
    console.log("  SHOWS TEXT YOU DID NOT TYPE");
    if (r.letters.length) console.log("  letters: " + r.letters.map(([a, b]) => `${a} looks like ${b}`).join(", "));
    if (r.hiddenLetters.length) console.log("  invisible letters: " + r.hiddenLetters.join(" "));
    for (const s of r.sliders) console.log(`  with ${s.tag} at ${s.value}: ${s.swaps.map(([a, b]) => `${a} looks like ${b}`).slice(0, 8).join(", ")}`);
    for (const l of r.lies.slice(0, 15)) console.log(`  "${l.text}" is shown as "${l.shown}"`);
    if (r.lieCount > 15) console.log(`  and ${r.lieCount - 15} more`);
  } else if (r.verdict === "reacts") console.log(`  Marks or decorates ${r.reactCount} of the texts tried, without swapping them${r.reacts.length ? ": " + r.reacts.slice(0, 8).map((x) => x.text).join(", ") : ""}`);
  else if (r.verdict === "unknown") console.log("  This font holds far more rules than normal and none of the texts tried set them off. Treat it as a program, not a plain font.");
  else console.log("  No tricks found.");
  console.log(`  (${r.tried} texts tried, ${r.fromRules} of them read from the font's own rules${r.late ? "; stopped early, this font is slow" : ""})`);
}
process.exit(code);
