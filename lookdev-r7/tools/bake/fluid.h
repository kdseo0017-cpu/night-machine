// A small offline gas solver for baking fire, smoke and dust (look-dev round 7). Nothing here runs in the page.
//
//   grid      staggered (MAC): velocities on cell faces, everything else in cell centres. Units are tiles and seconds.
//             x = east, y = up (0 = the ground), z = south, as in the page. One ghost cell all round.
//   advect    second-order back-trace with a MacCormack correction, clamped (keeps small rolls sharp, never rings)
//   pressure  multigrid V-cycles. Sides and top are open air, the ground and any solid cells are walls. The target
//             divergence may be positive: burning gas EXPANDS, which is what makes an explosion and not a puff.
//   solids    any cell can be solid (the walls of the base): gas is blocked, piles up and climbs over.
//
// Build: g++ -O3 -march=native -ffast-math -fopenmp
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include <omp.h>

struct Field {
  float *d = nullptr; size_t n = 0;
  Field() {}
  Field(size_t m) { alloc(m); }
  Field(const Field &) = delete;
  Field(Field &&o) noexcept { d = o.d; n = o.n; o.d = nullptr; o.n = 0; }
  ~Field() { free(d); }
  void alloc(size_t m) { free(d); n = m; d = (float *)aligned_alloc(64, (m * 4 + 63) / 64 * 64); fill(0); }
  void fill(float v) {
#pragma omp parallel for schedule(static)
    for (size_t i = 0; i < n; i++) d[i] = v;
  }
  float &operator[](size_t i) { return d[i]; }
  float operator[](size_t i) const { return d[i]; }
  void swap(Field &o) { std::swap(d, o.d); std::swap(n, o.n); }
};

struct Dim {
  int nx, ny, nz; // interior cells; indices run 1..n, 0 and n+1 are ghosts
  int sx, sz, sy; // strides: x is fastest, then z, then y (layers)
  size_t n;
  Dim(int a = 0, int b = 0, int c = 0) : nx(a), ny(b), nz(c) { sx = 1; sz = nx + 2; sy = sz * (nz + 2); n = (size_t)sy * (ny + 2); }
  size_t id(int x, int y, int z) const { return (size_t)x + (size_t)sz * z + (size_t)sy * y; }
};

// ---------------------------------------------------------------------------------------------------- noise
inline float hash3(int x, int y, int z, int s) {
  uint32_t n = (uint32_t)x * 374761393u ^ (uint32_t)y * 668265263u ^ (uint32_t)z * 2147483647u ^ (uint32_t)s * 1442695041u;
  n = (n ^ (n >> 13)) * 1274126177u; n ^= n >> 16; n *= 2246822519u; n ^= n >> 13;
  return n / 4294967296.0f;
}
inline float vnoise(float x, float y, float z, int s) {
  int ix = (int)floorf(x), iy = (int)floorf(y), iz = (int)floorf(z);
  float fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  auto L = [](float a, float b, float t) { return a + (b - a) * t; };
  float a = L(L(hash3(ix, iy, iz, s), hash3(ix + 1, iy, iz, s), fx), L(hash3(ix, iy + 1, iz, s), hash3(ix + 1, iy + 1, iz, s), fx), fy);
  float b = L(L(hash3(ix, iy, iz + 1, s), hash3(ix + 1, iy, iz + 1, s), fx), L(hash3(ix, iy + 1, iz + 1, s), hash3(ix + 1, iy + 1, iz + 1, s), fx), fy);
  return L(a, b, fz);
}
inline float fbm(float x, float y, float z, int s, int oct) {
  float a = 0.5f, v = 0, n = 0;
  for (int o = 0; o < oct; o++) { v += a * vnoise(x, y, z, s + o * 31); n += a; a *= 0.5f; x = x * 2.03f + 7.1f; y = y * 2.03f + 3.7f; z = z * 2.03f + 11.3f; }
  return v / n;
}
inline float smooth01(float t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
inline float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }

// ---------------------------------------------------------------------------------------------------- multigrid
/** Pockets of air shut in between solids have no pressure of their own (the solver would run away in them): fill whatever the open air at the top does not reach. */
template <class Is, class Make> void shut(const Dim &d, Is solid, Make fill) {
  std::vector<uint8_t> air(d.n, 0); std::vector<size_t> todo;
  auto go = [&](int x, int y, int z) { if (x < 1 || y < 1 || z < 1 || x > d.nx || y > d.ny || z > d.nz) return; const size_t c = d.id(x, y, z); if (!air[c] && !solid(c)) { air[c] = 1; todo.push_back(c); } };
  for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) go(x, d.ny, z);
  while (!todo.empty()) {
    const size_t c = todo.back(); todo.pop_back(); const int y = (int)(c / d.sy), z = (int)((c % d.sy) / d.sz), x = (int)(c % d.sz);
    go(x + 1, y, z); go(x - 1, y, z); go(x, y + 1, z); go(x, y - 1, z); go(x, y, z + 1); go(x, y, z - 1);
  }
  for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) { const size_t c = d.id(x, y, z); if (!air[c] && !solid(c)) fill(c); }
}
struct Level { Dim d; float h; Field p, q, b, m; };
struct Multigrid {
  std::vector<Level> L;
  void init(Dim d, float h) {
    while (true) {
      Level l; l.d = d; l.h = h; l.p.alloc(d.n); l.q.alloc(d.n); l.b.alloc(d.n); l.m.alloc(d.n);
      L.push_back(std::move(l));
      if (d.nx % 2 || d.ny % 2 || d.nz % 2 || std::min(d.nx, std::min(d.ny, d.nz)) <= 4) break;
      d = Dim(d.nx / 2, d.ny / 2, d.nz / 2); h *= 2;
    }
  }
  /** Mask: 1 = gas, 0 = solid. Ghosts: solid below; open air at the sides and the top, where the pressure is 0 on the
   *  border FACE, half a cell away: weight 2. (Zero in the ghost's centre would sit elsewhere on every level.) */
  void setMask(const std::vector<uint8_t> &solid) {
    for (size_t k = 0; k < L.size(); k++) {
      Level &l = L[k]; const Dim &d = l.d;
      l.m.fill(2);
      for (int z = 0; z < d.nz + 2; z++) for (int x = 0; x < d.nx + 2; x++) l.m[d.id(x, 0, z)] = 0;
#pragma omp parallel for schedule(static)
      for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
        size_t c = d.id(x, y, z);
        if (k == 0) l.m[c] = solid.empty() ? 1.f : (solid[c] ? 0.f : 1.f);
        else {
          const Level &f = L[k - 1]; float s = 0;
          for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++) for (int e = 0; e < 2; e++) s += f.m[f.d.id(2 * x - 1 + a, 2 * y - 1 + b, 2 * z - 1 + e)];
          l.m[c] = s >= 4 ? 1.f : 0.f;
        }
      }
      if (!solid.empty()) shut(d, [&](size_t c) { return l.m[c] == 0; }, [&](size_t c) { l.m[c] = 0; }); // the coarse grids close gaps the fine one has open
    }
  }
  static void smooth(Level &l, int n) {
    const Dim &d = l.d; const float h2 = l.h * l.h, w = 0.857f;
    for (int it = 0; it < n; it++) {
      const float *p = l.p.d, *b = l.b.d, *m = l.m.d; float *q = l.q.d;
#pragma omp parallel for schedule(static)
      for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) {
        size_t c0 = d.id(0, y, z); const int sz = d.sz, sy = d.sy;
#pragma omp simd
        for (int x = 1; x <= d.nx; x++) {
          size_t c = c0 + x;
          float s = m[c - 1] * p[c - 1] + m[c + 1] * p[c + 1] + m[c - sz] * p[c - sz] + m[c + sz] * p[c + sz] + m[c - sy] * p[c - sy] + m[c + sy] * p[c + sy];
          float e = m[c - 1] + m[c + 1] + m[c - sz] + m[c + sz] + m[c - sy] + m[c + sy];
          q[c] = m[c] * (p[c] + w * ((s - h2 * b[c]) / (e + 1e-6f) - p[c]));
        }
      }
      l.p.swap(l.q);
    }
  }
  static float residual(Level &l) { // into q; returns the largest
    const Dim &d = l.d; const float ih2 = 1 / (l.h * l.h); float worst = 0;
    const float *p = l.p.d, *b = l.b.d, *m = l.m.d; float *q = l.q.d;
#pragma omp parallel for schedule(static) reduction(max : worst)
    for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) {
      size_t c0 = d.id(0, y, z); const int sz = d.sz, sy = d.sy; float wl = 0;
#pragma omp simd reduction(max : wl)
      for (int x = 1; x <= d.nx; x++) {
        size_t c = c0 + x;
        float s = m[c - 1] * (p[c - 1] - p[c]) + m[c + 1] * (p[c + 1] - p[c]) + m[c - sz] * (p[c - sz] - p[c]) + m[c + sz] * (p[c + sz] - p[c]) + m[c - sy] * (p[c - sy] - p[c]) + m[c + sy] * (p[c + sy] - p[c]);
        float r = m[c] * (b[c] - s * ih2);
        q[c] = r; wl = std::max(wl, fabsf(r));
      }
      worst = std::max(worst, wl);
    }
    return worst;
  }
  void cycle(size_t k) {
    Level &l = L[k];
    if (k + 1 == L.size()) { smooth(l, 40); return; }
    smooth(l, 3);
    residual(l);
    Level &c = L[k + 1]; const Dim &f = l.d, &d = c.d;
    c.p.fill(0);
#pragma omp parallel for schedule(static)
    for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
      size_t i = f.id(2 * x - 1, 2 * y - 1, 2 * z - 1); const float *q = l.q.d; int sz = f.sz, sy = f.sy;
      c.b[d.id(x, y, z)] = 0.125f * (q[i] + q[i + 1] + q[i + sz] + q[i + sz + 1] + q[i + sy] + q[i + sy + 1] + q[i + sy + sz] + q[i + sy + sz + 1]);
    }
    cycle(k + 1);
    edge(c, -1.f);
#pragma omp parallel for schedule(static)
    for (int y = 1; y <= f.ny; y++) for (int z = 1; z <= f.nz; z++) {
      int cy = (y + 1) / 2, cz = (z + 1) / 2, dy = (y & 1) ? -d.sy : d.sy, dz = (z & 1) ? -d.sz : d.sz;
      for (int x = 1; x <= f.nx; x++) {
        int cx = (x + 1) / 2, dx = (x & 1) ? -1 : 1; size_t i = d.id(cx, cy, cz); const float *p = c.p.d;
        l.p[f.id(x, y, z)] += (27 * p[i] + 9 * (p[i + dx] + p[i + dy] + p[i + dz]) + 3 * (p[i + dx + dy] + p[i + dx + dz] + p[i + dy + dz]) + p[i + dx + dy + dz]) * (1 / 64.f);
      }
    }
    smooth(l, 3);
  }
  /** Ghosts of a correction before it is interpolated: mirrored at the ground, passing through zero on the open faces. */
  static void edge(Level &c, float k) {
    const Dim &d = c.d;
    for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) { c.p[d.id(0, y, z)] = k * c.p[d.id(1, y, z)]; c.p[d.id(d.nx + 1, y, z)] = k * c.p[d.id(d.nx, y, z)]; }
    for (int y = 1; y <= d.ny; y++) for (int x = 0; x < d.nx + 2; x++) { c.p[d.id(x, y, 0)] = k * c.p[d.id(x, y, 1)]; c.p[d.id(x, y, d.nz + 1)] = k * c.p[d.id(x, y, d.nz)]; }
    for (int z = 0; z < d.nz + 2; z++) for (int x = 0; x < d.nx + 2; x++) { c.p[d.id(x, 0, z)] = c.p[d.id(x, 1, z)]; c.p[d.id(x, d.ny + 1, z)] = k * c.p[d.id(x, d.ny, z)]; }
  }
};

// ---------------------------------------------------------------------------------------------------- the gas
struct Gas {
  Dim d; float h, ox, oz; // cell size; world position of the domain's low corner (y starts at the ground)
  Field u, v, w, dx, dy, dz, div, t0, t1;
  std::vector<Field *> scal; // cell-centred quantities carried along
  std::vector<uint8_t> solid;
  Multigrid mg;
  float maxv = 0;
  Gas(int nx, int ny, int nz, float cell, float x0, float z0) : d(nx, ny, nz), h(cell), ox(x0), oz(z0) {
    for (Field *f : {&u, &v, &w, &dx, &dy, &dz, &div, &t0, &t1}) f->alloc(d.n);
    mg.init(d, h);
    mg.setMask(solid);
  }
  float X(int i) const { return ox + (i - 0.5f) * h; }
  float Y(int j) const { return (j - 0.5f) * h; }
  float Z(int k) const { return oz + (k - 0.5f) * h; }

  template <class F> void each(F fn) {
#pragma omp parallel for schedule(static)
    for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) fn(x, y, z, d.id(x, y, z));
  }

  /** Ghosts of a velocity component: the air outside moves like the air at the border. */
  void ghosts(Field &f, bool zero) {
    auto cp = [&](size_t a, size_t b) { f[a] = zero ? 0.f : f[b]; };
#pragma omp parallel for schedule(static)
    for (int y = 0; y < d.ny + 2; y++) {
      int yy = std::min(std::max(y, 1), d.ny);
      for (int z = 0; z < d.nz + 2; z++) { cp(d.id(0, y, z), d.id(1, yy, std::min(std::max(z, 1), d.nz))); if (&f != &u) cp(d.id(d.nx + 1, y, z), d.id(d.nx, yy, std::min(std::max(z, 1), d.nz))); }
      for (int x = 0; x < d.nx + 2; x++) { cp(d.id(x, y, 0), d.id(std::min(std::max(x, 1), d.nx), yy, 1)); if (&f != &w) cp(d.id(x, y, d.nz + 1), d.id(std::min(std::max(x, 1), d.nx), yy, d.nz)); }
    }
#pragma omp parallel for schedule(static)
    for (int z = 0; z < d.nz + 2; z++) for (int x = 0; x < d.nx + 2; x++) {
      int xx = std::min(std::max(x, 1), d.nx), zz = std::min(std::max(z, 1), d.nz);
      if (&f != &v) f[d.id(x, 0, z)] = zero ? 0.f : f[d.id(xx, 1, zz)]; else f[d.id(x, 0, z)] = 0;
      if (&f != &v) cp(d.id(x, d.ny + 1, z), d.id(xx, d.ny, zz));
    }
  }
  static inline float tri(const float *f, const Dim &d, float x, float y, float z) {
    x = clampf(x, 0.f, d.nx + 0.999f); y = clampf(y, 0.f, d.ny + 0.999f); z = clampf(z, 0.f, d.nz + 0.999f);
    int i = (int)x, j = (int)y, k = (int)z; float a = x - i, b = y - j, c = z - k; size_t o = d.id(i, j, k); int sz = d.sz, sy = d.sy;
    float p = (f[o] * (1 - a) + f[o + 1] * a) * (1 - c) + (f[o + sz] * (1 - a) + f[o + sz + 1] * a) * c;
    float q = (f[o + sy] * (1 - a) + f[o + sy + 1] * a) * (1 - c) + (f[o + sy + sz] * (1 - a) + f[o + sy + sz + 1] * a) * c;
    return p * (1 - b) + q * b;
  }
  static inline float triMM(const float *f, const Dim &d, float x, float y, float z, float &lo, float &hi) {
    x = clampf(x, 0.f, d.nx + 0.999f); y = clampf(y, 0.f, d.ny + 0.999f); z = clampf(z, 0.f, d.nz + 0.999f);
    int i = (int)x, j = (int)y, k = (int)z; float a = x - i, b = y - j, c = z - k; size_t o = d.id(i, j, k); int sz = d.sz, sy = d.sy;
    float f0 = f[o], f1 = f[o + 1], f2 = f[o + sz], f3 = f[o + sz + 1], f4 = f[o + sy], f5 = f[o + sy + 1], f6 = f[o + sy + sz], f7 = f[o + sy + sz + 1];
    lo = std::min(std::min(std::min(f0, f1), std::min(f2, f3)), std::min(std::min(f4, f5), std::min(f6, f7)));
    hi = std::max(std::max(std::max(f0, f1), std::max(f2, f3)), std::max(std::max(f4, f5), std::max(f6, f7)));
    return ((f0 * (1 - a) + f1 * a) * (1 - c) + (f2 * (1 - a) + f3 * a) * c) * (1 - b) + ((f4 * (1 - a) + f5 * a) * (1 - c) + (f6 * (1 - a) + f7 * a) * c) * b;
  }

  /** How far (in cells) the gas that is now in each cell has come during dt. */
  void trace(float dt) {
    const float k = dt / h;
    each([&](int x, int y, int z, size_t c) {
      float a = 0.5f * (u[c] + u[c + 1]), b = 0.5f * (v[c] + v[c + d.sy]), e = 0.5f * (w[c] + w[c + d.sz]);
      float mx = x - 0.5f * k * a, my = y - 0.5f * k * b, mz = z - 0.5f * k * e;
      dx[c] = k * tri(u.d, d, mx + 0.5f, my, mz);
      dy[c] = k * tri(v.d, d, mx, my + 0.5f, mz);
      dz[c] = k * tri(w.d, d, mx, my, mz + 0.5f);
    });
    ghosts3(dx); ghosts3(dy); ghosts3(dz);
  }
  void ghosts3(Field &f) {
#pragma omp parallel for schedule(static)
    for (int y = 0; y < d.ny + 2; y++) for (int z = 0; z < d.nz + 2; z++) for (int x = 0; x < d.nx + 2; x++) {
      if (y >= 1 && y <= d.ny && z >= 1 && z <= d.nz && x == 1) x = d.nx + 1;
      f[d.id(x, y, z)] = f[d.id(std::min(std::max(x, 1), d.nx), std::min(std::max(y, 1), d.ny), std::min(std::max(z, 1), d.nz))];
    }
  }
  /** side: 0 = cell centres, 1/2/3 = the x/y/z faces. */
  void advect(Field &f, int side, float corr = 1.f) {
    const int o = side == 1 ? 1 : side == 2 ? d.sy : side == 3 ? d.sz : 0;
    const int ex = side == 1 ? 1 : 0, ey = side == 2 ? 1 : 0, ez = side == 3 ? 1 : 0;
#pragma omp parallel for schedule(static)
    for (int y = 1; y <= d.ny + ey; y++) for (int z = 1; z <= d.nz + ez; z++) for (int x = 1; x <= d.nx + ex; x++) {
      size_t c = d.id(x, y, z);
      t0[c] = tri(f.d, d, x - 0.5f * (dx[c] + dx[c - o]), y - 0.5f * (dy[c] + dy[c - o]), z - 0.5f * (dz[c] + dz[c - o]));
    }
    ghosts(t0, side == 0);
#pragma omp parallel for schedule(static)
    for (int y = 1; y <= d.ny + ey; y++) for (int z = 1; z <= d.nz + ez; z++) for (int x = 1; x <= d.nx + ex; x++) {
      size_t c = d.id(x, y, z); float lo, hi;
      float X = 0.5f * (dx[c] + dx[c - o]), Y = 0.5f * (dy[c] + dy[c - o]), Z = 0.5f * (dz[c] + dz[c - o]);
      float back = tri(t0.d, d, x + X, y + Y, z + Z);
      triMM(f.d, d, x - X, y - Y, z - Z, lo, hi);
      t1[c] = clampf(t0[c] + corr * 0.5f * (f[c] - back), lo, hi);
    }
    f.swap(t1);
    ghosts(f, side == 0);
  }

  void walls() { // nothing flows through the ground or a solid
#pragma omp parallel for schedule(static)
    for (int z = 0; z < d.nz + 2; z++) for (int x = 0; x < d.nx + 2; x++) { v[d.id(x, 1, z)] = 0; v[d.id(x, 0, z)] = 0; }
    if (solid.empty()) return;
    each([&](int, int, int, size_t c) {
      if (solid[c] || solid[c - 1]) u[c] = 0;
      if (solid[c] || solid[c - d.sy]) v[c] = 0;
      if (solid[c] || solid[c - d.sz]) w[c] = 0;
    });
  }

  /** Make the flow's divergence equal `div` (zero where nothing expands). Returns the largest error left. */
  float project(int cycles) {
    walls();
    Level &L = mg.L[0]; const float ih = 1 / h;
    each([&](int, int, int, size_t c) { L.b[c] = L.m[c] * ((u[c + 1] - u[c] + v[c + d.sy] - v[c] + w[c + d.sz] - w[c]) * ih - div[c]); });
    L.p.fill(0);
    for (int i = 0; i < cycles; i++) mg.cycle(0);
    float left = Multigrid::residual(L);
    const float *p = L.p.d, *m = L.m.d; float mv = 0;
#pragma omp parallel for schedule(static) reduction(max : mv)
    for (int y = 1; y <= d.ny + 1; y++) for (int z = 1; z <= d.nz + 1; z++) for (int x = 1; x <= d.nx + 1; x++) {
      size_t c = d.id(x, y, z);
      auto fix = [&](Field &f, long o) { float k = m[c] * m[c - o]; f[c] = k > 0 ? f[c] - k * (p[c] - p[c - o]) * ih : 0.f; };
      if (y <= d.ny && z <= d.nz) fix(u, 1);
      if (x <= d.nx && z <= d.nz) fix(v, d.sy);
      if (x <= d.nx && y <= d.ny) fix(w, d.sz);
      mv = std::max(mv, std::max(fabsf(u[c]), std::max(fabsf(v[c]), fabsf(w[c]))));
    }
    maxv = mv;
    ghosts(u, false); ghosts(v, false); ghosts(w, false);
    return left;
  }

  /** Vorticity confinement: gives back a little of the small-scale spin the grid eats. `gain` may vary per cell. */
  template <class G> void confine(float dt, G gain) {
    Field &wx = dx, &wy = dy, &wz = dz, &mag = t0; // the trace arrays are free between steps
    const float k = 0.25f / h;
    each([&](int, int, int, size_t c) {
      const int X = 1, Y = d.sy, Z = d.sz;
      auto U = [&](size_t i) { return u[i] + u[i + X]; }; auto V = [&](size_t i) { return v[i] + v[i + Y]; }; auto W = [&](size_t i) { return w[i] + w[i + Z]; };
      wx[c] = k * ((W(c + Y > d.n - Y - 1 ? c : c + Y) - W(c - Y)) - (V(c + Z) - V(c - Z)));
      wy[c] = k * ((U(c + Z) - U(c - Z)) - (W(c + X) - W(c - X)));
      wz[c] = k * ((V(c + X) - V(c - X)) - (U(c + Y > d.n - Y - 1 ? c : c + Y) - U(c - Y)));
      mag[c] = sqrtf(wx[c] * wx[c] + wy[c] * wy[c] + wz[c] * wz[c]);
    });
    ghosts3(mag);
    Field &fx = t1; Field fy(d.n), fz(d.n); fx.fill(0);
    each([&](int, int, int, size_t c) {
      float g = gain(c); if (g <= 0) return;
      float nx = mag[c + 1] - mag[c - 1], ny = mag[c + d.sy] - mag[c - d.sy], nz = mag[c + d.sz] - mag[c - d.sz];
      float l = 1 / (sqrtf(nx * nx + ny * ny + nz * nz) + 1e-4f); nx *= l; ny *= l; nz *= l;
      g *= h * dt;
      fx[c] = g * (ny * wz[c] - nz * wy[c]); fy[c] = g * (nz * wx[c] - nx * wz[c]); fz[c] = g * (nx * wy[c] - ny * wx[c]);
    });
    each([&](int, int, int, size_t c) { u[c] += 0.5f * (fx[c] + fx[c - 1]); v[c] += 0.5f * (fy[c] + fy[c - d.sy]); w[c] += 0.5f * (fz[c] + fz[c - d.sz]); });
  }
};
