/**
 * The sounds of the late weapons, made from noise and sines, sample by sample: the same for the clips and for a page.
 * `sounds[name](rate)` gives one Float32Array. For listening only, nothing of the game uses them yet. [Claude, for testing]
 */
const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
/** Noise that is the same every time. */
const noise = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 31 - 1; }; };
/** A low-pass and a band-pass filter whose pitch may move. */
const low = (rate) => { let y = 0; return (x, hz) => (y += (x - y) * (1 - Math.exp((-TAU * hz) / rate))); };
const band = (rate) => { let a = 0, b = 0; return (x, hz, q) => { const f = 2 * Math.sin((Math.PI * Math.min(hz, rate / 6)) / rate); a += f * b; b += f * (x - a - b / q); return b; }; };
const make = (rate, seconds, at) => { const out = new Float32Array(Math.ceil(rate * seconds)); for (let i = 0; i < out.length; i++) out[i] = Math.tanh(at(i / rate)); return out; };

/** Charging, `long` seconds up to the shot: a transformer that hums higher and higher, and an arc that begins to spit. */
const charge = (rate, long = 9, depth = 1) => {
  const n = noise(5), l = low(rate), b = band(rate); let p = 0, spit = 0;
  return make(rate, long, (t) => {
    const k = t / long, hz = (46 + 120 * k ** 2.2) * depth; p += (TAU * hz) / rate;
    const w = n(); if (w > 0.9996 - 0.0012 * k * k) spit = 1; spit *= Math.exp(-90 / rate);
    const hum = Math.sin(p) * 0.5 + Math.sin(2 * p) * 0.35 + Math.sin(4 * p + Math.sin(p)) * 0.16 * k + Math.sin(12 * p) * 0.05 * k ** 3;
    return smooth(t / 0.6) * (0.1 + 0.34 * k ** 1.5) * hum + b(w, 2600, 3) * spit * 0.5 * k + l(w, 180) * 0.7 * k ** 3;
  });
};
/** The sweep: a blow, then a torrent of air over a deep tone; the ground boils and cracks; at the end it falls off and hisses. */
const sweep = (rate, long = 5, depth = 1) => {
  const n = noise(11), n2 = noise(29), l = low(rate), l2 = low(rate), l3 = low(rate), b = band(rate); let p = 0, crack = 0;
  return make(rate, long + 5, (t) => {
    const on = smooth(t / 0.12) * (1 - smooth((t - long) / 0.45)), w = n(), v = n2(), after = smooth((t - 0.6) / 1.5) * Math.exp(-Math.max(0, t - long) / 1.7);
    p += (TAU * 41 * depth * (1 - 0.35 * smooth((t - long) / 0.5))) / rate;
    if (v > 0.9994) crack = 0.4 + 0.6 * Math.abs(w); crack *= Math.exp(-160 / rate);
    const blow = Math.exp(-t * 5) * Math.sin(TAU * (34 * t + 9 * (1 - Math.exp(-t * 9)))) * 1.1;
    const roar = l(w, 420 + 160 * Math.sin(t * 3.1) + 90 * Math.sin(t * 7.7)) * 1.7 + b(w, 1150 + 260 * Math.sin(t * 1.9), 1.6) * 0.16;
    const deep = Math.sin(p) * 0.36 + Math.sin(2.01 * p) * 0.2 + Math.sin(3 * p + 2 * l2(v, 30)) * 0.14;
    return blow + on * (roar + deep) * 0.75 + after * ((v - l3(v, 3200)) * 0.075 + crack * w * 0.55);
  });
};
/** One shot of a railgun: a crack without any powder in it, the iron that rings after it, the thunder of the torn air. */
const rail = (rate, { ring, deep, tear, run = 0 }) => {
  const n = noise(41), l = low(rate), l2 = low(rate), b = band(rate), c = band(rate);
  return make(rate, 1.9, (t) => {
    const w = n(), snap = Math.exp(-t * 95) * w * 1.3, clap = Math.exp(-t * 16) * l(w, 2600) * 1.6;
    const boom = Math.exp(-t * 6.5) * Math.sin(TAU * (deep * t + 5 * (1 - Math.exp(-t * 26)))) * 0.95;
    const iron = Math.exp(-t * 7) * (Math.sin(TAU * ring * t) * 0.16 + Math.sin(TAU * ring * 2.76 * t) * 0.09 * Math.exp(-t * 6) + Math.sin(TAU * ring * 5.4 * t) * 0.05 * Math.exp(-t * 12));
    const air = Math.exp(-t * 3.2) * l2(w, 260) * 2.4 * tear + smooth(t / 0.04) * Math.exp(-t * 9) * b(w, 5200 * Math.exp(-t * 5) + 300, 4) * 0.3;
    const gone = run ? Math.exp(-(((t - 0.16) / 0.11) ** 2)) * c(w, 900 + 2600 * t, 5) * 0.4 * run : 0;
    return snap + clap + boom + iron + air + gone;
  });
};
/** Loading: `long` seconds of a whine that climbs, with a heavy click where the iron locks. */
const load = (rate, long, from, to, click) => {
  const n = noise(17), b = band(rate); let p = 0;
  return make(rate, long, (t) => {
    const k = t / long; p += (TAU * (from + (to - from) * k ** 1.6)) / rate;
    const c = t - long + 0.09, lock = c > 0 && click ? Math.exp(-c * 60) * (b(n(), 700, 3) * 0.9 + Math.sin(TAU * 170 * c) * 0.3) : 0;
    return smooth(t / 0.1) * smooth((long - t) / 0.03) * (0.05 + 0.1 * k) * (Math.sin(p) + 0.4 * Math.sin(2 * p) + 0.2 * Math.sin(3 * p)) + lock;
  });
};
/** The iron after it: a groan that sinks, knocks as it cools. */
const groan = (rate) => {
  const n = noise(53), b = band(rate); let p = 0, knock = 0;
  return make(rate, 4.2, (t) => {
    p += (TAU * (78 - 40 * smooth(t / 3.4) + 5 * Math.sin(t * 9))) / rate;
    const w = n(); if (w > 0.99994) knock = 1; knock *= Math.exp(-45 / rate);
    return smooth(t / 0.25) * Math.exp(-t * 0.85) * (Math.sin(p + 1.6 * Math.sin(p * 0.501)) * 0.42 + Math.sin(2.52 * p) * 0.12) + knock * b(w, 900, 8) * 0.8;
  });
};
export const sounds = {
  'great-charge': (rate) => charge(rate, 5.88, 0.72), 'great-sweep': (rate) => sweep(rate, 5, 0.75), 'great-groan': groan,
  'rail-1': (rate) => rail(rate, { ring: 540, deep: 52, tear: 0.7 }), 'rail-2': (rate) => rail(rate, { ring: 310, deep: 44, tear: 0.55, run: 1 }), 'rail-3': (rate) => rail(rate, { ring: 190, deep: 36, tear: 1.5 }),
  'load-1': (rate) => load(rate, 0.96, 150, 520, true), 'load-2': (rate) => load(rate, 1.1, 60, 880, false), 'load-3': (rate) => load(rate, 0.71, 90, 260, true),
  'charge-1': (rate) => charge(rate), 'charge-2': (rate) => charge(rate, 9, 0.8), 'charge-3': (rate) => charge(rate, 9, 1.35),
  'sweep-1': (rate) => sweep(rate), 'sweep-2': (rate) => sweep(rate, 5, 0.85), 'sweep-3': (rate) => sweep(rate, 5, 1.2),
};
