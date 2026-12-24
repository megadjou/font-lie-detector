"""Builds the example fonts for the page: python tools/make-fonts.py Inter-Regular.ttf SchibstedGrotesk.ttf"""
import sys, string
from fontTools import subset
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString as rules
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph
from fontTools.varLib import instancer
inter, schibsted = sys.argv[1:3]
TEXT = string.printable[:95] + "’“”€£·…"

def slim(font, layout=False):
    o = subset.Options(); o.layout_features = ["*"] if layout else []; o.name_IDs = ["*"]; o.notdef_outline = True; o.glyph_names = True
    s = subset.Subsetter(o); s.populate(text=TEXT); s.subset(font); return font

def finish(font, name, file):
    for r in font["name"].names:
        if r.nameID in (1, 4, 16): r.string = name
        if r.nameID == 6: r.string = name.replace(" ", "")
    font.flavor = "woff2" if file.endswith("woff2") else None; font.save("fonts/" + file); print(file)

def word(a, b, cm):
    """Rules that draw the word a as the word b, letter by letter. b must not be longer than a."""
    steps = [(x, y) for x, y in zip(a, b.ljust(len(a), "\0"))]; out = []; use = []
    for i, (x, y) in enumerate(steps):
        g = cm[ord(x)]
        if x == y: use.append(g + "'"); continue
        out.append(f"lookup {a}{i} {{ sub {g} by {'nothing' if y == chr(0) else cm[ord(y)]}; }} {a}{i};"); use.append(f"{g}' lookup {a}{i}")
    plain = " ".join(cm[ord(x)] + "'" for x in a)
    return out, f"ignore sub @L {plain};\nignore sub {plain} @L;\nsub " + " ".join(use) + ";"

def liar(name, file, words=(), cmap=None, extra="", source=inter, layout=False, wght=None, pull=False):
    f = TTFont(source)
    if "fvar" in f: f = instancer.instantiateVariableFont(f, {a.axisTag: (wght if a.axisTag == "wght" else None) for a in f["fvar"].axes})
    slim(f); order = f.getGlyphOrder() + ["nothing", "pull"]; f.setGlyphOrder(order); f["glyf"]["nothing"] = Glyph(); f["hmtx"]["nothing"] = (0, 0)
    f["hmtx"]["pull"] = (0, 0); f["glyf"]["pull"] = Glyph()
    cm = f.getBestCmap()
    if cmap:
        old = dict(cm)
        for t in f["cmap"].tables:
            for a, b in cmap.items():
                if ord(a) in t.cmap: t.cmap[ord(a)] = old[ord(b)]
    if words:
        looks, subs = [], []
        for a, b in words:
            for x, y in {(a, b), (a.capitalize(), b.capitalize())}:
                l, s = word(x, y, cm); looks += l; subs.append(s)
        rules(f, "@L = [" + " ".join(cm[ord(c)] for c in string.ascii_letters) + "];\n" + "\n".join(looks) + "\nfeature calt {\n" + "\n".join(subs) + "\n} calt;", tables=["GSUB"])
    if extra: rules(f, extra(cm), tables=["GSUB"])
    if pull: rules(f, f"feature kern {{ pos pull {-f['hmtx']['space'][0]}; }} kern;", tables=["GPOS"])
    finish(f, name, file)

if __name__ == "__main__":
    low = string.ascii_lowercase
    liar("Liar Approve", "liar-approve.woff2", [("approve", "reject"), ("safe", "evil")])
    # Safari never swaps the space itself, so "not" goes and the letters pull the next space back.
    liar("Liar Not", "liar-not.woff2", extra=lambda cm: "lookup B { sub n by pull; } B; lookup N { sub o by nothing; sub t by nothing; } N; feature calt { sub space n' lookup B o' lookup N t' lookup N space; } calt;", pull=True)
    liar("Liar Price", "liar-price.woff2", extra=lambda cm: "lookup P { sub one by four; sub zero by nine; } P; feature calt { sub dollar one' lookup P zero' lookup P; } calt;")
    liar("Liar Code", "liar-code.woff2", cmap={c: low[(i + 7) % 26] for i, c in enumerate(low)})
    liar("Headline", "headline.woff2", source=schibsted, wght=700, extra=lambda cm: "lookup N { sub n by nothing; sub o by nothing; sub t by nothing; } N; feature calt { sub c a n n' lookup N o' lookup N t' lookup N; } calt;")
    f = TTFont(schibsted); finish(slim(f, True), "Page", "page.woff2")
