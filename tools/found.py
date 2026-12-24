"""Small copies of the real fonts shown on the page. python tools/found.py FOLDER_WITH_GOOGLE_FONTS"""
import json, sys, pathlib
from fontTools import subset
from fontTools.ttLib import TTFont
root = pathlib.Path(sys.argv[1])
REAL = [("Pangolin", "pangolin", "pangolinhug"), ("Almendra", "almendra", "ardilla"), ("Alan Sans", "alansans", "alanmarmot"), ("Sen", "sen", "tantan"),
        ("Sedgwick Ave Display", "sedgwickavedisplay", "hiphopvinyl"), ("Stack Sans Headline", "stacksansheadline", "stacky"), ("Nata Sans", "natasans", ":eyeroll:"),
        ("Scheherazade New", "scheherazadenew", "RenderingUnknown")]
RESERVED = {"almendra": "SquirrelSample", "scheherazadenew": "RenderingSample"}
rows = []
for name, slug, text in REAL:
    f = TTFont(next(root.glob(f"gf*/{slug}.ttf"))); o = subset.Options(); o.layout_features = ["*"]; o.name_IDs = ["*"]
    s = subset.Subsetter(o); s.populate(text=text); s.subset(f); 
    if slug in RESERVED:  # their licence reserves the name, so a changed copy needs another one
        for r in f["name"].names:
            if r.nameID in (1, 3, 4, 6, 16): r.string = RESERVED[slug]
    f.flavor = "woff2"; f.save(f"fonts/found/{slug}.woff2")
    rows.append(dict(name=name, type=text, file=f"{slug}.woff2", link="https://fonts.google.com/specimen/" + name.replace(" ", "+")))
rows += [dict(name="ShieldFont", type="approve", shows="criticize. It swaps words on purpose, so AI scrapers collect the wrong text.", link="https://github.com/isaqueseneda/shieldfont"),
         dict(name="Geist Auto", type="teh", shows="the. It hides your typos. The typo is still there when you send it.", link="https://github.com/samschooler/geist-auto"),
         dict(name="Rot13 Sans", type="hello", shows="uryyb, once you move its slider to the end.", link="https://github.com/adamsmithkipnis/rot13-variable-font")]
tally = json.load(open("data/found.json")).get("tally", "") if pathlib.Path("data/found.json").exists() else ""
json.dump(dict(fonts=rows, tally=tally), open("data/found.json", "w"), indent=1, ensure_ascii=False)
