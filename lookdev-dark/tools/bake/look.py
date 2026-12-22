#!/usr/bin/env python3
"""A quick look at a raw relief from sheet.cpp: lit from the left, as a PNG. usage: look.py in.bin out.png"""
import sys, numpy as np
from PIL import Image
f = open(sys.argv[1], 'rb'); w, h = np.fromfile(f, np.int32, 2); px = np.fromfile(f, np.float32, 1)[0]
a = np.fromfile(f, np.float32).reshape(h, w, 3)
n = np.dstack([-a[..., 1], np.ones((h, w)), -a[..., 2]]); n /= np.linalg.norm(n, axis=2, keepdims=True)
L = np.array([-0.7, 0.5, -0.45]); L /= np.linalg.norm(L)
print('relief', a[..., 0].min(), a[..., 0].max(), 'slope 99%', np.percentile(abs(a[..., 1]), 99), np.percentile(abs(a[..., 2]), 99))
Image.fromarray((np.clip((n @ L), 0, 1) ** 0.8 * 235).astype(np.uint8)).save(sys.argv[2])
