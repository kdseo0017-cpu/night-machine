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

/**
 * The old smoke is heavy and black (director, 2026-12-22): `w` 0..1 is how far it has got there. Then it hides what lies
 * under it, and its haze is drawn together, so it ends in billows and not in a grey veil. Shared by blast.cpp and front.cpp:
 * the late front takes the smoke over and it must look the same there.
 */
const float HEAVY = 13.f; // extinction per tile and unit of soot
inline float heavySoot(float soot, float thinSigma, float w) { return soot * (thinSigma + (HEAVY * smooth01((soot - 0.01f) / 0.07f) - thinSigma) * w); }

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
  /** How far the solid reaches out from the footprint: nothing along the real wall, uneven above it. The swells and bumps stand upright along the line of sight; if they changed with height the picture would show the farthest reach of all of them, a ruled line again. */
  float skin(float X, float Y, float Z) const {
    Z -= Y * COS_T / SIN_T; const float up = smooth01((Y - 0.8f) / 1.2f); if (up <= 0) return 0.05f;
    return 0.05f + up * (2.3f * clampf((fbm(X * 0.4f, Y * 0.02f, Z * 0.4f, seed + 28, 2) - 0.2f) * 1.7f, 0, 1) + 1.0f * clampf((fbm(X * 0.9f, Y * 0.05f, Z * 0.9f, seed + 31, 2) - 0.2f) * 1.7f, 0, 1));
  }
  /** 1 inside, 0 near the sides of the box, along a round and lumpy edge: heavy smoke that fills the box to its sides would end as a square. */
  float rim(const Gas &g, int x, int y, int z) const {
    const float X = g.X(x), Z = g.Z(z) - g.Y(y) * COS_T / SIN_T, w = 0.5f * nx * h, l = 0.5f * nz * h, u = (g.X(x) - ox - w) / w, v = (g.Z(z) - oz - l) / l, a = (1 - sqrtf(u * u + v * v)) * w; if (a > 4.f) return 1;
    const float n = clampf((0.6f * fbm(X * 0.34f, 0.3f, Z * 0.34f, seed + 81, 2) + 0.4f * fbm(X * 0.95f, 0.6f, Z * 0.95f, seed + 82, 2) - 0.28f) * 2.4f, 0, 1);
    return smooth01((a + 0.5f - 2.4f * n) / 1.6f);
  }
  void solidify(Gas &g) const {
    const Dim &d = g.d; g.solid.assign(d.n, 0);
    g.each([&](int x, int y, int z, size_t c) {
      float q = dist(x, y, z); if (q > 3.4f) return;
      if (q < skin(g.X(x) + mx, g.Y(y), g.Z(z) + mz)) g.solid[c] = 1;
    });
    shut(d, [&](size_t c) { return g.solid[c] != 0; }, [&](size_t c) { g.solid[c] = 1; });
    g.mg.setMask(g.solid);
  }
  /** 0 at the solid's skin, 1 in the open; t lets the ragged edge creep. */
  float clear(const Gas &g, int x, int y, int z, float t) const {
    float q = dist(x, y, z); if (q > 5.4f) return 1;
    const float X = g.X(x) + mx, Y = g.Y(y), Z = g.Z(z) + mz; q -= skin(X, Y, Z); if (q > 2.4f) return 1;
    float n = 0.6f * fbm(X * 0.8f + t * 0.15f, Y * 0.6f - t * 0.35f, Z * 0.8f, seed + 60, 4) + 0.4f * fbm(X * 0.28f, Y * 0.1f, Z * 0.28f + t * 0.06f, seed + 61, 2), low = 1 - smooth01((Y - 0.9f) / 0.8f);
    n = 0.5f * n + 0.5f * fbm(X * 0.9f, t * 0.12f, (Z - Y * COS_T / SIN_T) * 0.9f, seed + 62, 3);
    n = clampf((n - 0.28f) * 2.3f, 0, 1) * (1 - 0.25f * low); // below the top of the real wall the dust may lie right against it
    return smooth01((q - 0.35f * n) / (0.3f + 1.6f * n));
  }
};
