#!/usr/bin/env python3
"""Keeps only as many pictures of a bake as a small cloud needs: usage thin.py <raw folder> <new folder> <from> <to> [seconds between two, at the start and at the end].
The new folder links to the old pictures; pack.py reads it like any other."""
import json, os, sys

src, out, t0, t1 = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
a, b = (float(v) for v in (sys.argv[5:7] or (0.06, 0.26)))
os.makedirs(out, exist_ok=True)
kept = []
for f in map(json.loads, open(os.path.join(src, 'meta.jsonl'))):
    gap = a + (b - a) * min(1.0, max(0.0, (f['t'] - t0) / (0.6 * (t1 - t0))))
    if t0 <= f['t'] <= t1 and (not kept or f['t'] - kept[-1]['t'] >= gap - 0.012): kept.append(f)
for f in kept:
    link = os.path.join(out, 'f%03d.raw' % f['i'])
    if os.path.lexists(link): os.remove(link)
    os.symlink(os.path.abspath(os.path.join(src, 'f%03d.raw' % f['i'])), link)
open(os.path.join(out, 'meta.jsonl'), 'w').write(''.join(json.dumps(f) + '\n' for f in kept))
print(len(kept), 'pictures')
