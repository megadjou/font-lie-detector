# Font Lie Detector

**Is this font lying to you?**

A font can show words you never typed. Copy the text and the real words come back. Drop a font in, and this tells you what it really does.

![A report: the font shows approve as reject, and safe as evil](docs/report.png)

- **Swapped words:** you type `approve`, it shows `reject`.
- **Hidden words:** you type `you should not do this`, it shows `you should do this`.
- **Changed prices:** you type `$100`, it shows `$490`.
- **Hidden extras:** type `pangolinhug` in the font [Pangolin](https://fonts.google.com/specimen/Pangolin).
- **Fake fonts:** a script saved under a font's name.

**[Check a font now](https://megadjou.github.io/font-lie-detector/)**. It runs in your browser and nothing is uploaded.

## Use it

On [the page](https://megadjou.github.io/font-lie-detector/), drop a `.ttf`, `.otf`, `.woff` or `.woff2` file.

To run the page yourself:

```sh
npm start   # needs Python 3, then open http://localhost:8124
```

On the command line (Node 20 or newer, nothing to install):

```sh
node bin/font-lie-detector.mjs MyFont.ttf
```

The exit code is 1 if a font shows text you didn't type, so it can run in a build.

## How it works

1. It reads the font's own rules (the GSUB table) and lists the words they wait for.
2. It adds about 10,700 common English words, plus prices, commands, links and phrases like "do not approve".
3. It lays out each text with HarfBuzz, the text engine Chrome, Firefox and Android use.
4. It compares the shapes with the font's own plain letters. A small letter reader, trained on 563 Google fonts, helps when the shapes are new.

## How well it works

Tested on 24 December 2026 with 1,561 font families from Google Fonts:

- **10 show different text.** All ten are real: each shows `RenderingOpenType` when you type `RenderingUnknown`, a harmless test word.
- **About 40 turn a hidden word into a picture or a logo.**
- **No ordinary font was accused of swapping words.** 265 of these fonts were never used to train the reader.
- A few fancy fonts were listed as "reacts to what you type" only because of unusual joined letters.

It also catches every example font in `fonts/`, and published fonts such as [ShieldFont](https://github.com/isaqueseneda/shieldfont), which swaps words on purpose so AI scrapers collect the wrong text.

## What it can miss

**"No tricks found" is not a promise.**

- It can't try every possible sentence.
- It reads Latin letters only.
- With colour fonts, a letter hidden under another layer can fool it.
- Very large fonts can run past the 20 second limit. The report says so.
- Fonts that need long input, such as games inside fonts, are marked as "more than we can check".
- It doesn't look for security holes in the font file.

## Is this a real danger?

Tricking people and AI assistants with a font has been [shown by researchers](https://www.malwarebytes.com/blog/news/2026/03/researchers-found-font-rendering-trick-to-hide-malicious-commands). We haven't found a report of it used in a real attack. Scripts disguised as font files [are being found in code projects](https://github.com/abdelrahmanwesamgad/fake-font-tasks).

## Work on it

```sh
npm test
```

- `src/check.js` compares typed and shown text. `src/rules.js` reads the font's rules.
- `tools/make-fonts.py` builds the lying example fonts.
- `tools/features.mjs` and `tools/train.py` train the letter reader.

## Credits

[HarfBuzz](https://github.com/harfbuzz/harfbuzzjs) and [woff2-encoder](https://www.npmjs.com/package/woff2-encoder) (MIT, in `vendor/`). The word list comes from [SCOWL](https://wordlist.aspell.net) (licence in `data/words-LICENSE`). Example fonts are under the [SIL Open Font License](fonts/OFL.txt). The code is [MIT](LICENSE).
