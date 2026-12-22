// The folds of the dark (look-dev "the dark"): a stiff, heavy sheet, worked out as a real cloth (XPBD: many tiny steps, one
// pass over all links per step), with creases that stay once the sheet has been bent hard.
//   lip   the edge of the sheet: gathered along its hem (more sheet than ground, like a curtain), pulled up over a rounded
//         crest and lying down behind it. Repeats along the hem (u); s runs from the hem back into the dark.
//   lie   the sheet lying on the ground far behind the edge, pushed together from both sides: long bends and sharp ridges.
//         Repeats in both directions.
// Written out: only the RELIEF, i.e. height minus the smooth shape it lies on. The page puts the smooth shape back live.
//
// usage: sheet <lip|lie> <out.bin> [name=value ...]      out: int w, int h, float px, then w*h of (relief, d/du, d/ds)
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <string>
#include <vector>

struct V { float x, y, z; };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float k) { return {a.x * k, a.y * k, a.z * k}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }

static uint32_t rs = 1;
static float rnd() { rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; return (rs & 0xffffff) / 16777216.f; }
static float hash(int x, int y, int s) { uint32_t n = (uint32_t)x * 374761393u ^ (uint32_t)y * 668265263u ^ (uint32_t)s * 1442695041u; n = (n ^ (n >> 13)) * 1274126177u; return ((n ^ (n >> 16)) & 0xffffff) / 16777216.f; }
static float noise(float x, float y, int s, int px, int py) { // repeats after px, py cells (0: never)
  int ix = (int)floorf(x), iy = (int)floorf(y); float fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  auto w = [](int i, int p) { return p ? ((i % p) + p) % p : i; };
  float a = hash(w(ix, px), w(iy, py), s), b = hash(w(ix + 1, px), w(iy, py), s), c = hash(w(ix, px), w(iy + 1, py), s), d = hash(w(ix + 1, px), w(iy + 1, py), s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

int main(int argc, char **argv) {
  if (argc < 3) return 1;
  const bool lip = !strcmp(argv[1], "lip");
  std::map<std::string, float> P = {{"L", 32}, {"S", lip ? 24.f : 32.f}, {"d", 0.1f}, {"gather", lip ? 0.2f : 0.05f}, {"gatherS", lip ? 0.0f : 0.05f}, {"time", 5}, {"sub", 900}, {"g", 12}, {"bend", 4e-6f}, {"stretch", 0},
    {"crest", 3.0f}, {"crestAt", 3.0f}, {"tail", 5.0f}, {"yield", 0.35f}, {"damp", 1.5f}, {"rub", 2.0f}, {"seed", 7}, {"px", 16}, {"hold", 0.6f}, {"rough", 0.25f}, {"vary", 0}};
  for (int i = 3; i < argc; i++) { std::string s = argv[i]; size_t e = s.find('='); if (e == std::string::npos || !P.count(s.substr(0, e))) { fprintf(stderr, "unknown value %s\n", argv[i]); return 1; } P[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  rs = (uint32_t)P["seed"] * 7919 + 1;
  const float L = P["L"], S = P["S"], d = P["d"], CREST = P["crest"], AT = P["crestAt"], TAIL = P["tail"];
  const int nx = ((int)lroundf(L * (1 + P["gather"]) / d) + 7) / 8 * 8, ny = lip ? (int)lroundf(S * 1.06f / d) + 1 : ((int)lroundf(S * (1 + P["gatherS"]) / d) + 7) / 8 * 8;
  const bool py = !lip;
  // the smooth shape under the sheet
  auto under = [&](float s) { if (!lip || s <= 0) return 0.f; float up = s < AT ? sinf(1.5708f * s / AT) : 1.f, back = s < AT ? 1.f : 0.5f + 0.5f * cosf(3.14159f * std::min(1.f, (s - AT) / (TAIL * 1.9f))); return CREST * up * back; };
  // where it lies at first: evenly gathered, along the smooth shape
  std::vector<V> p((size_t)nx * ny), q, v(p.size(), V{0, 0, 0}); std::vector<float> s0(ny);
  if (lip) { float s = 0; for (int j = 0; j < ny; j++) { s0[j] = s; float a = under(s), b = under(s + 0.01f), sl = (b - a) / 0.01f; s += d / sqrtf(1 + sl * sl); } } else for (int j = 0; j < ny; j++) s0[j] = S * j / ny;
  const int cells = (int)(L / 4), cs = (int)(S / 4);
  for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) {
    float x = L * i / nx, s = s0[j], n = noise(x / 4, s / 4, 5, cells, py ? cs : 0) * 0.5f + noise(x / 2, s / (lip ? 4 : 2), 9, cells * 2, py ? cs * 2 : 0) * 0.35f + noise(x, s / (lip ? 3 : 1), 11, cells * 4, py ? cs * 4 : 0) * 0.15f;
    p[(size_t)j * nx + i] = {x, under(s) + P["rough"] * n + 0.02f * rnd(), s};
  }
  // links: along, across, both diagonals; and the ones that resist bending (every second and every fourth neighbour)
  struct Kind { int di, dj; float len; float comply; int col; bool bend; };
  std::vector<Kind> K = {{1, 0, d, 0, 2, false}, {0, 1, d, 0, 2, false}, {1, 1, d * 1.41421f, 2e-7f, 2, false}, {1, -1, d * 1.41421f, 2e-7f, 2, false}, {2, 0, 2 * d, P["bend"], 4, true}, {0, 2, 2 * d, P["bend"], 4, true}, {4, 0, 4 * d, P["bend"] * 4, 8, true}, {0, 4, 4 * d, P["bend"] * 4, 8, true}, {2, 2, 2.82843f * d, P["bend"] * 2, 4, true}, {2, -2, 2.82843f * d, P["bend"] * 2, 4, true}};
  std::vector<std::vector<float>> rest(K.size()); for (size_t k = 0; k < K.size(); k++) if (K[k].bend) rest[k].assign(p.size(), K[k].len);
  // how much sheet there is along the hem changes from place to place: here it is bunched up, there it is drawn tight
  std::vector<float> wide(nx); { double m = 0; for (int i = 0; i < nx; i++) { float u = (float)i / nx * cells; wide[i] = 1 + P["vary"] * (noise(u, 0.5f, 31, cells, 0) + 0.6f * noise(u * 2, 1.5f, 32, cells * 2, 0) - 0.8f); m += wide[i]; } for (float &f : wide) f *= nx / m; }
  const float dt = 1.f / P["sub"]; const int steps = (int)(P["time"] * P["sub"]);
  q = p;
  for (int st = 0; st < steps; st++) {
    const float t = st * dt, damp = expf(-P["damp"] * dt);
    #pragma omp parallel for schedule(static)
    for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) { size_t n = (size_t)j * nx + i; q[n] = p[n]; v[n].y -= P["g"] * dt; v[n] = v[n] * damp; p[n] = p[n] + v[n] * dt; }
    for (size_t k = 0; k < K.size(); k++) {
      const Kind &c = K[k]; const float a = c.comply / (dt * dt);
      // links that share no point are done side by side: along x by colour, along s by blocks of rows
      const int step = std::max(1, abs(c.dj)), colours = c.dj ? 2 : (c.col);
      for (int col = 0; col < colours; col++) {
        #pragma omp parallel for schedule(static)
        for (int j = 0; j < ny; j++) {
          if (c.dj) { if ((j / step) % 2 != col) continue; }
          int j2 = j + c.dj; if (py) j2 = (j2 + ny) % ny; else if (j2 < 0 || j2 >= ny) continue;
          for (int i = 0; i < nx; i++) {
            if (!c.dj && (i / c.di) % 2 != col % 2) continue;
            if (!c.dj && col > 1) continue;
            int i2 = (i + c.di) % nx; V &A = p[(size_t)j * nx + i], &B = p[(size_t)j2 * nx + i2]; V e = B - A;
            if (i + c.di >= nx) e.x += L;
            if (py) { if (c.dj > 0 && j + c.dj >= ny) e.z += S; if (c.dj < 0 && j + c.dj < 0) e.z -= S; }
            float len = sqrtf(dot(e, e)), r = c.bend ? rest[k][(size_t)j * nx + i] : c.dj ? c.len : c.len * wide[i];
            if (c.bend && len >= r) continue; // it only resists being folded, never being laid flat
            // a crease: bent past the limit, the sheet keeps part of the bend
            if (c.bend && len < r * (1 - P["yield"])) rest[k][(size_t)j * nx + i] = std::max(0.55f * c.len, r + (len / (1 - P["yield"]) - r) * 0.05f);
            float lam = (len - r) / (2 + a) / std::max(len, 1e-6f); V m = e * lam; A = A + m; B = B - m;
          }
        }
      }
    }
    #pragma omp parallel for schedule(static)
    for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) {
      size_t n = (size_t)j * nx + i; float f = under(p[n].z);
      if (p[n].y < f) { p[n].y = f; float k = std::min(1.f, P["rub"] * dt); p[n].x += (q[n].x - p[n].x) * k; p[n].z += (q[n].z - p[n].z) * k; }
      if (lip && j == 0) { p[n].z = 0; p[n].y = std::min(p[n].y, P["hold"]); }
      if (lip && j == ny - 1) p[n].z = s0[ny - 1];
      v[n] = (p[n] - q[n]) * (1 / dt);
      float sp = sqrtf(dot(v[n], v[n])); if (sp > 6) v[n] = v[n] * (6 / sp);
    }
    if (st % (steps / 5 + 1) == 0) { double e = 0, hi = 0; for (size_t n = 0; n < p.size(); n++) { e += dot(v[n], v[n]); hi = std::max(hi, (double)p[n].y - under(p[n].z)); } fprintf(stderr, "t %.2f  speed %.3f  highest %.2f\n", t, sqrt(e / p.size()), hi); }
  }
  // seen from above: the top of the sheet over every texel
  const float px = P["px"]; const int W = (int)lroundf(L * px), H = (int)lroundf(S * px); std::vector<float> top((size_t)W * H, -1.f);
  auto tri = [&](V a, V b, V c) {
    float ax = a.x * px - .5f, az = a.z * px - .5f, bx = b.x * px - .5f, bz = b.z * px - .5f, cx = c.x * px - .5f, cz = c.z * px - .5f, D = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (fabsf(D) < 1e-9f) return;
    int x0 = (int)ceilf(std::min({ax, bx, cx})), x1 = (int)floorf(std::max({ax, bx, cx})), z0 = (int)ceilf(std::min({az, bz, cz})), z1 = (int)floorf(std::max({az, bz, cz}));
    for (int z = z0; z <= z1; z++) for (int x = x0; x <= x1; x++) { float u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / D, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / D; if (u < -1e-4f || w < -1e-4f || u + w > 1.0002f) continue;
      int zz = z; if (py) zz = ((z % H) + H) % H; else if (z < 0 || z >= H) continue; int xx = ((x % W) + W) % W; float y = a.y + u * (b.y - a.y) + w * (c.y - a.y); float &t = top[(size_t)zz * W + xx]; if (y > t) t = y; }
  };
  for (int j = 0; j < (py ? ny : ny - 1); j++) for (int i = 0; i < nx; i++) {
    int i2 = (i + 1) % nx, j2 = (j + 1) % ny; V a = p[(size_t)j * nx + i], b = p[(size_t)j * nx + i2], c = p[(size_t)j2 * nx + i], e = p[(size_t)j2 * nx + i2];
    if (i2 == 0) { b.x += L; e.x += L; } if (j2 == 0) { c.z += S; e.z += S; } tri(a, b, e); tri(a, e, c);
  }
  std::vector<float> rel(top.size()); for (int z = 0; z < H; z++) for (int x = 0; x < W; x++) { float t = top[(size_t)z * W + x]; rel[(size_t)z * W + x] = t < 0 ? 0 : t - under((z + .5f) / px); }
  // lip: take the row's own mean away, so that the relief only says "higher or lower than its neighbours"
  if (lip) for (int z = 0; z < H; z++) { double m = 0; for (int x = 0; x < W; x++) m += rel[(size_t)z * W + x]; m /= W; for (int x = 0; x < W; x++) rel[(size_t)z * W + x] -= (float)m; }
  else { double m = 0; for (float r : rel) m += r; m /= rel.size(); for (float &r : rel) r -= (float)m; }
  FILE *f = fopen(argv[2], "wb"); int hd[2] = {W, H}; fwrite(hd, 4, 2, f); fwrite(&px, 4, 1, f);
  std::vector<float> out((size_t)W * H * 3); double rms = 0;
  for (int z = 0; z < H; z++) for (int x = 0; x < W; x++) {
    auto R = [&](int a, int b) { a = (a + W) % W; b = py ? (b + H) % H : std::min(H - 1, std::max(0, b)); return rel[(size_t)b * W + a]; };
    size_t n = ((size_t)z * W + x) * 3; out[n] = R(x, z); out[n + 1] = (R(x + 1, z) - R(x - 1, z)) * px / 2; out[n + 2] = (R(x, z + 1) - R(x, z - 1)) * px / 2; rms += out[n] * out[n];
  }
  fwrite(out.data(), 4, out.size(), f); fclose(f);
  fprintf(stderr, "%s: %d x %d links, relief %d x %d, rms %.3f tiles\n", argv[1], nx, ny, W, H, sqrt(rms / (W * H)));
}
