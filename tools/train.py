"""Trains the small letter reader. python tools/train.py FEATURES.bin data/reader.bin"""
import json, random, struct, sys, warnings
import numpy as np
from sklearn.neural_network import MLPClassifier
warnings.filterwarnings("ignore")
src, out = sys.argv[1:3]
meta = json.load(open(src + ".json")); N = meta["N"]
X = np.fromfile(src, "f4").reshape(-1, N); L = np.array(meta["labels"])
fonts = sorted(set(L[:, 0])); random.seed(1); random.shuffle(fonts)
kept = set(fonts[int(len(fonts) * .68):])  # never trained on, used for testing
test = np.array([f in kept for f in L[:, 0]])
json.dump([meta["files"][f].split("/")[-1] for f in sorted(kept)], open(out.replace("reader.bin", "held-out.json"), "w"))
model = MLPClassifier((160,), max_iter=30, batch_size=256, learning_rate_init=1.5e-3, alpha=2e-4, random_state=1).fit(X[~test], L[~test, 1])
print("fonts:", len(fonts), "kept for testing:", len(kept), "exact letter right: %.1f%%" % (100 * model.score(X[test], L[test, 1])))
with open(out, "wb") as f:  # little endian: inputs, hidden, outputs, labels, then per layer: scale, int8 weights, float biases
    a, b = model.coefs_; f.write(struct.pack("<3I", *a.shape, b.shape[1])); f.write(bytes(int(c) for c in model.classes_)); f.write(b"\0" * (-(12 + len(model.classes_)) % 4))
    for w, bias in zip((a, b), model.intercepts_):
        k = np.abs(w).max(0) / 127; q = np.round(w / k).astype("i1")
        f.write(k.astype("<f4").tobytes()); f.write(bias.astype("<f4").tobytes()); f.write(q.tobytes()); f.write(b"\0" * (-q.size % 4))
