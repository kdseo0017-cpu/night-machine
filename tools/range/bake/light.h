// Turns one moment of a gas simulation into flat pictures the page can light again (look-dev round 7).
//
// The picture is taken with the page's own camera: parallel rays, looking down at 80 degrees from the south.
//   six light maps   how bright the smoke looks when white light comes from the east, west, south, north, above, below
//                    (premultiplied by coverage). The light travels through the volume: it is dimmed by everything it
//                    passes and spreads a little sideways, twice (a hard share and a soft share that soaks deeper).
//   alpha            coverage
//   fire             radiance of the glowing gas after the soot in front of it has eaten its share, plus the glow the
//                    fire throws on the smoke around it (a diffusion solve)
//   heat             the temperature that radiance has on average (the page turns it into a colour)
//   height, motion   mean height of what is seen and how it moves on the picture (for depth and for blending frames)
//   glow             light of the fire that wanders about inside the smoke and leaves it here (spread wide, so a small picture will do)
//   dust             how much of what is seen is dust or mist rather than soot
#pragma once
#include "fluid.h"

const float TILT = 80.f * 3.14159265f / 180.f;
const float SIN_T = sinf(TILT), COS_T = 0.6f; // heights are drawn taller than the camera would: the column has to be read as one
enum { EAST, WEST, SOUTH, NORTH, ABOVE, BELOW }; // where the light comes FROM

/** Relative brightness of glowing gas: temperature 1 is white-hot. Steep, like the visible part of a black body. */
inline float glowOf(float t) { return t < 0.18f ? 0.f : expf(8.5f * (1 - 1 / t)); }

struct Shot { // one picture, channel by channel
  int w, h; std::vector<float> c[14]; // 0-5 lights, 6 alpha, 7 fire, 8 heat, 9 height, 10 motion x, 11 motion down, 12 dust share, 13 glow
  Shot(int W, int H) : w(W), h(H) { for (auto &v : c) v.assign((size_t)W * H, 0.f); }
};

struct Lighter {
  const Gas &g; const Dim &d;
  Field J[6], hard[6], phi, wide, eps;
  Lighter(const Gas &G) : g(G), d(G.d) { for (auto &f : J) f.alloc(d.n); for (auto &f : hard) f.alloc(d.n); phi.alloc(d.n); wide.alloc(d.n); eps.alloc(d.n); }

  /** Light from one side: `ext` is extinction per tile. Adds weight x light into J; keeps the hard share if asked. */
  void sweep(int dir, const Field &ext, float scale, float spread, float weight, bool first) {
    int n, a, b; long sn, sa, sb; bool up;
    if (dir <= WEST) { n = d.nx; a = d.ny; b = d.nz; sn = 1; sa = d.sy; sb = d.sz; up = dir == WEST; }
    else if (dir <= NORTH) { n = d.nz; a = d.ny; b = d.nx; sn = d.sz; sa = d.sy; sb = 1; up = dir == NORTH; }
    else { n = d.ny; a = d.nz; b = d.nx; sn = d.sy; sa = d.sz; sb = 1; up = dir == BELOW; }
    std::vector<float> cur((size_t)(a + 2) * (b + 2), 1.f), nxt(cur);
    const float beta = std::min(0.2f, spread * g.h), k = scale * g.h;
    const int W = b + 2; Field &out = J[dir];
    
    for (int s = 0; s < n; s++) {
      long base = (up ? 1 + s : n - s) * sn;
#pragma omp parallel
      {
#pragma omp for schedule(static)
        for (int i = 1; i <= a; i++) {
          float *q = &cur[(size_t)i * W]; size_t c0 = base + i * sa;
          for (int j = 1; j <= b; j++) {
            size_t c = c0 + j * sb;
            float t = expf(-k * ext[c]);
            float mid = q[j] * sqrtf(t);
            out[c] = first ? weight * mid : out[c] + weight * mid;
            if (first) hard[dir][c] = mid;
            q[j] *= t;
          }
          q[0] = q[1]; q[b + 1] = q[b];
        }
#pragma omp single
        { memcpy(&cur[0], &cur[W], W * 4); memcpy(&cur[(size_t)(a + 1) * W], &cur[(size_t)a * W], W * 4); }
#pragma omp for schedule(static)
        for (int i = 1; i <= a; i++) {
          const float *q = &cur[(size_t)i * W]; float *o = &nxt[(size_t)i * W];
#pragma omp simd
          for (int j = 1; j <= b; j++) o[j] = q[j] * (1 - 4 * beta) + beta * (q[j - 1] + q[j + 1] + q[j - W] + q[j + W]);
        }
      }
      cur.swap(nxt);
    }
  }

  /** ext: extinction per tile of everything; T: temperature; glowExt: extinction of the part that can glow. */
  void prepare(const Field &ext, const Field *T, const Field *glowExt, float fireGain, float sootAlbedo) {
    for (int k = 0; k < 6; k++) { sweep(k, ext, 1.0f, 1.2f, 0.62f, true); sweep(k, ext, 0.28f, 2.4f, 0.38f, false); }
    if (!T) { eps.fill(0); phi.fill(0); wide.fill(0); return; }
#pragma omp parallel for schedule(static)
    for (size_t i = 0; i < d.n; i++) eps[i] = fireGain * (*glowExt)[i] * glowOf((*T)[i]);
    // the glow inside the smoke: light spreads by diffusion, solved on a grid four times coarser
    const int q = 4; Dim c(d.nx / q, d.ny / q, d.nz / q); const float H = g.h * q;
    Field e(c.n), D(c.n), sa(c.n), p(c.n), r(c.n);
#pragma omp parallel for schedule(static)
    for (int y = 1; y <= c.ny; y++) for (int z = 1; z <= c.nz; z++) for (int x = 1; x <= c.nx; x++) {
      float se = 0, sx = 0;
      for (int a = 0; a < q; a++) for (int b = 0; b < q; b++) for (int f = 0; f < q; f++) { size_t i = d.id((x - 1) * q + 1 + f, (y - 1) * q + 1 + a, (z - 1) * q + 1 + b); se += eps[i]; sx += ext[i]; }
      const float n = 1.f / (q * q * q); size_t i = c.id(x, y, z);
      e[i] = se * n; sx *= n; D[i] = 1 / (3 * (sx + 0.35f)); sa[i] = (1 - sootAlbedo) * sx * 0.55f + 0.02f;
    }
    // twice: as the soot takes its share, and once more with little loss, for the light that leaks through the whole cloud
    for (int pass = 0; pass < 2; pass++) {
      if (pass) {
        p.fill(0);
#pragma omp parallel for schedule(static)
        for (size_t i = 0; i < c.n; i++) { sa[i] = 0.02f + (sa[i] - 0.02f) * 0.22f; D[i] = std::min(D[i] * 1.6f, 0.9f); }
      }
      for (int it = 0; it < (pass ? 140 : 90); it++) {
#pragma omp parallel for schedule(static)
        for (int y = 1; y <= c.ny; y++) for (int z = 1; z <= c.nz; z++) for (int x = 1; x <= c.nx; x++) {
          size_t i = c.id(x, y, z); float s = 0, w = 0;
          for (long o : {1L, -1L, (long)c.sz, -(long)c.sz, (long)c.sy, -(long)c.sy}) { float k = 0.5f * (D[i] + (D[i + o] > 0 ? D[i + o] : D[i])) / (H * H); s += k * p[i + o]; w += k; }
          r[i] = (s + e[i]) / (w + sa[i]);
        }
        p.swap(r);
        for (int z = 0; z < c.nz + 2; z++) for (int x = 0; x < c.nx + 2; x++) p[c.id(x, 0, z)] = p[c.id(x, 1, z)] * 0.5f; // the ground gives a little back
      }
      Field &to = pass ? wide : phi;
      g_each([&](int x, int y, int z, size_t i) { to[i] = Gas::tri(p.d, c, (x - 0.5f) / q + 0.5f, (y - 0.5f) / q + 0.5f, (z - 0.5f) / q + 0.5f); });
    }
  }
  template <class F> void g_each(F fn) {
#pragma omp parallel for schedule(static)
    for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) fn(x, y, z, d.id(x, y, z));
  }

  /** Take the picture. (cx, cv): centre of the window; sw, sh: its size, all in tiles on the picture (v = z sin - y cos, down). */
  void shoot(Shot &o, float cx, float cv, float sw, float sh, const Field &ext, const Field *T, const Field *dustExt, float sootAlbedo) {
    const float ih = 1 / g.h; const int ss = 1;
    // clean pixels: a soft cubic filter would be nicer; the grid is already about as fine as the picture
#pragma omp parallel for schedule(dynamic, 4)
    for (int py = 0; py < o.h; py++) for (int px = 0; px < o.w; px++) {
      float X = cx + ((px + 0.5f) / o.w - 0.5f) * sw, V = cv + ((py + 0.5f) / o.h - 0.5f) * sh;
      float fx = (X - g.ox) * ih + 0.5f, tr = 1, acc[14] = {0}, wsum = 0, hsum = 0, tsum = 0;
      if (fx < 0 || fx > d.nx + 1) continue;
      int i = std::min((int)fx, d.nx); float a = fx - i;
      const float seg = g.h / SIN_T / ss;
      for (int y = d.ny; y >= 1; y--) {
        float Yw = g.Y(y), Z = (V + Yw * COS_T) / SIN_T, fz = (Z - g.oz) * ih + 0.5f;
        if (fz < 0 || fz >= d.nz + 1) continue;
        int k = (int)fz; float b = fz - k; size_t c = d.id(i, y, k); const int sz = d.sz;
        const float w0 = (1 - a) * (1 - b), w1 = a * (1 - b), w2 = (1 - a) * b, w3 = a * b;
        auto S = [&](const Field &f) { return f[c] * w0 + f[c + 1] * w1 + f[c + sz] * w2 + f[c + sz + 1] * w3; };
        float e = S(ext);
        if (e < 1e-4f && (!T || S(eps) < 1e-5f)) continue;
        float tau = e * seg, t = expf(-tau), ds = tr * (1 - t); // share of the view this step covers
        for (int q = 0; q < 6; q++) acc[q] += ds * S(J[q]);
        if (T) {
          // emission and the fire's light scattered by the smoke, over the same step
          float mean = tau > 1e-4f ? tr * (1 - t) / tau : tr;
          float em = mean * S(eps) * seg, sc = ds * sootAlbedo * S(phi);
          float te = S(*T);
          acc[7] += em + sc; tsum += em * te + sc * 0.62f; hsum += em + sc; acc[13] += ds * S(wide);
        }
        acc[9] += ds * Yw; acc[10] += ds * 0.5f * (S(g.u) + S(g.u));
        acc[11] += ds * (S(g.w) * SIN_T - S(g.v) * COS_T);
        if (dustExt) acc[12] += ds * S(*dustExt) / std::max(e, 1e-5f);
        wsum += ds; tr *= t;
        if (tr < 0.002f) break;
      }
      size_t p = (size_t)py * o.w + px;
      for (int q = 0; q < 6; q++) o.c[q][p] = acc[q];
      o.c[6][p] = 1 - tr; o.c[7][p] = acc[7]; o.c[8][p] = hsum > 1e-6f ? tsum / hsum : 0;
      float iw = wsum > 1e-4f ? 1 / wsum : 0;
      o.c[9][p] = acc[9] * iw; o.c[10][p] = acc[10] * iw; o.c[11][p] = acc[11] * iw; o.c[12][p] = acc[12] * iw; o.c[13][p] = acc[13] * iw;
    }
  }
};

/** What the fire gives off toward each side, and from where: this drives the page's lamps. */
struct Glow { float power[6], x, y, z, heat; };
inline Glow glowSum(const Lighter &L, const Field &T) {
  const Gas &g = L.g; const Dim &d = g.d; double p[6] = {0}, X = 0, Y = 0, Z = 0, W = 0, H = 0;
#pragma omp parallel for schedule(static) reduction(+ : p[:6], X, Y, Z, W, H)
  for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
    size_t c = d.id(x, y, z); float e = L.eps[c]; if (e < 1e-4f) continue;
    float s = 0; for (int q = 0; q < 6; q++) { float v = e * L.hard[q][c]; p[q] += v; if (q != BELOW) s += v; }
    W += s; X += s * g.X(x); Y += s * g.Y(y); Z += s * g.Z(z); H += s * T[c];
  }
  Glow o; const double v = g.h * g.h * g.h; for (int q = 0; q < 6; q++) o.power[q] = p[q] * v;
  o.x = W > 0 ? X / W : 0; o.y = W > 0 ? Y / W : 0; o.z = W > 0 ? Z / W : 0; o.heat = W > 0 ? H / W : 0;
  return o;
}

/** Where the smoke hangs, as a handful of soft balls (x, y, z, radius, extinction at the middle): the page's soft shadows. */
struct Ball { float x, y, z, r, k; };
inline std::vector<Ball> balls(const Gas &g, const Field &ext, int K) {
  const Dim &d = g.d; const int q = 6; struct P { float x, y, z, m; }; std::vector<P> pts;
  for (int y = 1; y + q <= d.ny + 1; y += q) for (int z = 1; z + q <= d.nz + 1; z += q) for (int x = 1; x + q <= d.nx + 1; x += q) {
    float m = 0; for (int a = 0; a < q; a += 2) for (int b = 0; b < q; b += 2) for (int c = 0; c < q; c += 2) m += ext[d.id(x + c, y + a, z + b)];
    m *= g.h * g.h * g.h * 8; if (m > 1e-3f) pts.push_back({g.X(x) + (q - 1) * 0.5f * g.h, g.Y(y) + (q - 1) * 0.5f * g.h, g.Z(z) + (q - 1) * 0.5f * g.h, m});
  }
  std::vector<Ball> B; if (pts.empty()) return B;
  // farthest-point start (no random numbers), then a few rounds of k-means
  size_t s = 0; for (size_t i = 0; i < pts.size(); i++) if (pts[i].m > pts[s].m) s = i;
  std::vector<float> far(pts.size(), 1e9f); std::vector<P> C{pts[s]};
  while ((int)C.size() < K && C.size() < pts.size()) {
    size_t best = 0; float bv = -1;
    for (size_t i = 0; i < pts.size(); i++) { const P &c = C.back(); float r = (pts[i].x - c.x) * (pts[i].x - c.x) + (pts[i].y - c.y) * (pts[i].y - c.y) + (pts[i].z - c.z) * (pts[i].z - c.z); far[i] = std::min(far[i], r); float v = far[i] * sqrtf(pts[i].m); if (v > bv) { bv = v; best = i; } }
    C.push_back(pts[best]);
  }
  std::vector<int> own(pts.size());
  for (int it = 0; it < 12; it++) {
    std::vector<P> N(C.size(), P{0, 0, 0, 0});
    for (size_t i = 0; i < pts.size(); i++) { int b = 0; float bv = 1e9f; for (size_t k = 0; k < C.size(); k++) { float r = (pts[i].x - C[k].x) * (pts[i].x - C[k].x) + (pts[i].y - C[k].y) * (pts[i].y - C[k].y) + (pts[i].z - C[k].z) * (pts[i].z - C[k].z); if (r < bv) { bv = r; b = k; } } own[i] = b; N[b].x += pts[i].x * pts[i].m; N[b].y += pts[i].y * pts[i].m; N[b].z += pts[i].z * pts[i].m; N[b].m += pts[i].m; }
    for (size_t k = 0; k < C.size(); k++) if (N[k].m > 0) C[k] = {N[k].x / N[k].m, N[k].y / N[k].m, N[k].z / N[k].m, N[k].m};
  }
  std::vector<float> var(C.size(), 0);
  for (size_t i = 0; i < pts.size(); i++) { const P &c = C[own[i]]; var[own[i]] += pts[i].m * ((pts[i].x - c.x) * (pts[i].x - c.x) + (pts[i].y - c.y) * (pts[i].y - c.y) + (pts[i].z - c.z) * (pts[i].z - c.z)); }
  for (size_t k = 0; k < C.size(); k++) { float r = sqrtf(var[k] / std::max(1e-6f, C[k].m) / 3 + 0.02f); B.push_back({C[k].x, C[k].y, C[k].z, r, C[k].m / powf(6.2831853f, 1.5f) / (r * r * r)}); }
  return B;
}
