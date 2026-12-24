// Checks one font away from the page, so the page stays quick.
import { report } from "./check.js";
import { load } from "./load.js";
import { Reader } from "./reader.js";

const get = async (path) => { const r = await fetch(new URL(path, import.meta.url)); if (!r.ok) throw new Error(path); return r; };
const ready = Promise.all([get("../data/reader.bin").then((r) => r.arrayBuffer()), get("../data/words.txt").then((r) => r.text())]);
ready.catch(() => {});

onmessage = async ({ data }) => {
  let tools;
  try { tools = await ready; } catch { return postMessage({ problem: "offline" }); }
  try {
    const { bytes, problem } = await load(new Uint8Array(data));
    if (problem) return postMessage({ problem });
    const r = report(bytes, new Reader(tools[0]), tools[1].split("\n").filter(Boolean));
    postMessage({ report: { ...r, lies: r.lies.slice(0, 300), reacts: r.reacts.slice(0, 300) } });
  } catch (error) { console.error(error); postMessage({ problem: "broken" }); }
};
postMessage({ listening: true }); // a message sent before this point would be lost
