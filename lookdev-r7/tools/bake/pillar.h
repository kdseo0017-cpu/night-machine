// The base as the air meets it (look-dev round 7): a wall without an upper end.
//
// Smoke and dust from outside may lean against the base, pile up and slide along it, but they never hang over it
// (director, 2026-12-22). So every tile of the base is solid from the ground to the top of the box. The camera looks
// down at 80 degrees from the south, so smoke that hangs high just south of the base would still be DRAWN over it:
// the solid therefore leans south with height, exactly along the line of sight.
//
//   solidify   marks the solid cells. Above the real wall the skin of the solid is uneven, so the smoke does not come
//              to rest against a ruled line.
//   clear      how much of the smoke in a cell is shown: it thins out unevenly in the last stretch before the wall
#pragma once
#include "light.h"

struct Pillar {
  int bw = 0, bh = 0; std::vector<float> tile; // height of every tile of the base, 0 = waste
  int nx, nz; float h, ox, oz, mx, mz; int seed; std::vector<float> far; // distance to the footprint on the map, on the grid of the box
  Pillar(const char *file, const Gas &g, float mapX, float mapZ, int s) : nx(g.d.nx), nz(g.d.nz), h(g.h), ox(g.ox), oz(g.oz), mx(mapX), mz(mapZ), seed(s) {
    FILE *f = fopen(file, "r"); if (!f || fscanf(f, "%d %d", &bw, &bh) != 2) { fprintf(stderr, "cannot read %s\n", file); exit(1); }
    tile.resize(bw * bh); for (auto &v : tile) if (fscanf(f, "%f", &v) != 1) exit(1);
    fclose(f);
    far.assign((size_t)(nx + 2) * (nz + 2), 1e3f);
#pragma omp parallel for schedule(static)
    for (int z = 0; z < nz + 2; z++) for (int x = 0; x < nx + 2; x++) {
      float X = g.X(x) + mx, Z = g.Z(z) + mz, b = 1e6f;
      for (int j = 0; j < bh; j++) for (int i = 0; i < bw; i++) if (tile[j * bw + i] > 0) { float a = std::max(std::max(i - X, X - i - 1), 0.f), e = std::max(std::max(j - Z, Z - j - 1), 0.f); b = std::min(b, a * a + e * e); }
      far[(size_t)z * (nx + 2) + x] = sqrtf(b);
    }
  }
  float ground(float X, float Z) const { int i = (int)floorf(X + mx), j = (int)floorf(Z + mz); return i < 0 || j < 0 || i >= bw || j >= bh ? 0.f : tile[j * bw + i]; }
  float away(int x, float fz) const { // distance to the footprint from column x, row fz (a fraction of cells)
    fz = clampf(fz, 0, nz + 0.999f); int k = (int)fz; float b = fz - k; k = std::min(k, nz); return far[(size_t)k * (nx + 2) + x] * (1 - b) + far[(size_t)(k + 1) * (nx + 2) + x] * b;
  }
  /** Distance from cell (x, y, z) to the leaning solid: the nearest of its foot and what the camera puts it in front of. */
  float dist(int x, int y, int z) const {
    const float lean = (y - 0.5f) * COS_T / SIN_T; float m = 1e9f;
    for (int i = 0; i <= 3; i++) m = std::min(m, away(x, z - lean * i / 3));
    return m;
  }
  void solidify(Gas &g) const {
    const Dim &d = g.d; g.solid.assign(d.n, 0);
    g.each([&](int x, int y, int z, size_t c) {
      float X = g.X(x) + mx, Y = g.Y(y), Z = g.Z(z) + mz, q = dist(x, y, z); if (q > 2.8f) return;
      float skin = 0.05f + 2.6f * smooth01((Y - 0.8f) / 1.2f) * smooth01((fbm(X * 0.26f, Y * 0.08f, Z * 0.26f, seed, 2) - 0.27f) * 2.2f);
      if (q < skin) g.solid[c] = 1;
    });
    g.mg.setMask(g.solid);
  }
  /** 0 at the wall, 1 in the open; t lets the ragged edge creep. */
  float clear(const Gas &g, int x, int y, int z, float t) const {
    float q = dist(x, y, z); if (q > 3.4f) return 1;
    float X = g.X(x) + mx, Y = g.Y(y), Z = g.Z(z) + mz, n = 0.6f * fbm(X * 0.8f + t * 0.15f, Y * 0.6f - t * 0.35f, Z * 0.8f, seed + 60, 4) + 0.4f * fbm(X * 0.28f, Y * 0.1f, Z * 0.28f + t * 0.06f, seed + 61, 2), low = 1 - smooth01((Y - 0.9f) / 0.8f);
    n = clampf((n - 0.28f) * 2.3f, 0, 1) * (1 - 0.25f * low); // below the top of the real wall the dust may lie right against it
    return smooth01((q - 0.05f - 0.35f * n) / (0.3f + 2.4f * n));
  }
};
