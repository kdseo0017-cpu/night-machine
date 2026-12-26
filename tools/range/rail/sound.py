#!/usr/bin/env python3
"""The sound of a filmed clip, computed: loading, the crack, the blow through the wall, the strike far off, what falls down.

usage: sound.py <clip.mp4> <out.mp4> <seconds of the shots, with commas>    (loading begins 1.1 s before each)
"""
import subprocess, sys, tempfile, os, wave
import numpy as np

R = 48000
clip, out, shots = sys.argv[1], sys.argv[2], [float(s) for s in sys.argv[3].split(',')]
long = float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', clip]))
N = int(long * R); mix = np.zeros((N + 4 * R, 2)); rng = np.random.default_rng(7)

def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / R)
    g = 1 / np.sqrt(1 + (f / hi) ** 4)
    if lo > 0: g = g / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))
def put(x, at, k, pan=0.0):
    i = int(at * R)
    if i < 0: x = x[-i:]; i = 0
    x = x[:len(mix) - i]
    mix[i:i + len(x), 0] += x * k * (1 - max(0, pan)); mix[i:i + len(x), 1] += x * k * (1 + min(0, pan))
def noise(s): return rng.standard_normal(int(s * R))
def t(s): return np.arange(int(s * R)) / R

for n, s in enumerate(shots):
    # Loading: transformers that take the load, a low hum with its overtones, slowly tighter; dry snaps between the rails.
    q = t(1.1); u = q / 1.1
    f = 50 + 46 * u ** 2; ph = 2 * np.pi * np.cumsum(f) / R
    hum = sum(np.sin(ph * h + h) / h ** 0.8 for h in (1, 2, 3, 4, 6, 8)) * (0.15 + 0.85 * u ** 2)
    hiss = band(noise(1.1), 1800, 5200) * u ** 3 * (0.6 + 0.4 * np.sin(ph * 2))
    put((hum * 0.05 + hiss * 0.05) * np.minimum(1, q / 0.15) * np.minimum(1, (1.1 - q) / 0.01), s - 1.1, 1, -0.25)
    for _ in range(9):
        a = s - 0.4 + 0.39 * rng.random(); e = t(0.03)
        put(band(noise(0.03), 2500, 9000) * np.exp(-e / 0.004), a, 0.10 * (0.4 + rng.random()), -0.25)
    # The shot: air torn open (a crack with almost no tone), and at once the blow of the gun into the wall.
    e = t(1.6)
    put(np.concatenate([[1, -1, 0.8, -0.6], np.zeros(200)]), s, 0.7)
    put(noise(1.6) * np.exp(-e / 0.012), s, 0.55)
    put(band(noise(1.6), 500, 7000) * (np.exp(-e / 0.05) + 0.12 * np.exp(-e / 0.35)), s + 0.002, 0.7, -0.1)
    put(np.sin(2 * np.pi * (34 * e + 3.2 * (1 - np.exp(-e / 0.05)))) * np.exp(-e / 0.24), s, 0.8, -0.15)
    put(band(noise(1.6), 0, 160) * np.exp(-e / 0.3), s, 2.4, -0.1)
    # The torn air runs away from us and falls together.
    put(band(noise(1.6), 250, 1500) * np.exp(-((e - 0.12) / 0.12) ** 2), s, 0.35, 0.35)
    # The strike on stone, then the ground far behind it: later, duller.
    put(band(noise(1.6), 300, 3800) * np.exp(-e / 0.07), s + 0.045, 0.6, 0.35)
    put(band(noise(1.6), 0, 240) * np.exp(-e / 0.35) * np.minimum(1, e / 0.02), s + 0.12, 2.0, 0.6)
    # Rolling away over the plain.
    r = t(3.2); put(band(noise(3.2), 40, 300) * np.exp(-r / 0.95) * np.minimum(1, r / 0.12) * (1 + 0.5 * np.sin(2 * np.pi * 1.7 * r + n)), s + 0.1, 0.55, 0.1)
    # Splinters and earth come down.
    for _ in range(70 + 50 * n):
        a = 0.35 + rng.gamma(2.2, 0.28); d = 0.012 + 0.03 * rng.random(); e2 = t(0.12); lo = 300 + 1500 * rng.random()
        put(band(noise(0.12), lo, lo * 2.4) * np.exp(-e2 / d), s + a, 0.16 * rng.random() ** 2, 0.2 + 0.6 * rng.random())
    # The heat hisses out of the slot and the fins, and dies away.
    v = t(2.2); put(band(noise(2.2), 2600, 11000) * np.minimum(1, v / 0.15) * np.exp(-v / 0.6), s + 0.15, 0.16, -0.3)
    # The rails ring, briefly and out of tune.
    g = t(1.0); put(sum(np.sin(2 * np.pi * f0 * g) * np.exp(-g / d) for f0, d in ((311, 0.2), (497, 0.14), (1187, 0.07))), s + 0.01, 0.05, -0.3)
# The blow of the falling roof of stone.
e = t(1.0); put(band(noise(1.0), 0, 220) * np.exp(-e / 0.18) + 0.25 * band(noise(1.0), 300, 1600) * np.exp(-e / 0.12), shots[-1] + 0.62, 1.5, 0.35)
mix = np.tanh(mix[:N] * 1.15); mix /= max(1e-6, np.abs(mix).max()) / 0.89
mix[-int(0.25 * R):] *= np.linspace(1, 0, int(0.25 * R))[:, None]
with tempfile.TemporaryDirectory() as d:
    w = os.path.join(d, 's.wav')
    with wave.open(w, 'wb') as o:
        o.setnchannels(2); o.setsampwidth(2); o.setframerate(R); o.writeframes((mix * 32767).astype('<i2').tobytes())
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', clip, '-i', w, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out])
print(out)
