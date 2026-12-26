// The smoke of the thermite gun, computed as a real gas flow. Solver and picture taker are those of look-dev round 7
// (branch claude/lookdev-r7, lookdev-r7/tools/bake: fluid.h, light.h, pack.py beside it).
//
//   form=0   the root: a lump of burning metal on the ground in a steady wind (+x). White-hot gas tears off it, cools
//            within a hand's breadth and goes on as thin pale smoke, lit by the fire it came from. Seen straight from
//            above (TILT_DEG=90, one line to change in light.h), so that the page may turn it into any wind. A loop.
//   form=1   the puff at the muzzle, and the wisp where the canister comes apart: cold gas, no fire at all.
//
//   sed 's/TILT = 80.f/TILT = 90.f/' light.h > flat/light.h
//   g++ -O3 -march=native -ffast-math -fopenmp -Iflat -I. bake-thermite.cpp -o root      ./root rootraw
//   python3 pack-root.py rootraw root 30 78 12 tools/range/baked/thermite
//   g++ -O3 -march=native -ffast-math -fopenmp -I. bake-thermite.cpp -o puff              ./puff puffraw form=1
//   python3 pack.py puffraw puff --pic=256 --aux=64 --q=54 --out=tools/range/baked/thermite
// The baked files are kept on the branch claude/weapons-thermite-files, folder baked/.
#include "light.h"
#include <map>
#include <sys/stat.h>
static std::map<std::string, float> P = {
  {"form", 0}, {"cell", 0.034f}, {"x", 5.4f}, {"y", 2.3f}, {"z", 2.5f}, {"back", 0.62f}, {"end", 3.9f}, {"fps", 20}, {"ppt", 48}, {"seed", 1}, {"pic", 256},
  {"wind", 1.7f}, {"R", 0.15f}, {"up", 3.2f}, {"feed", 16}, {"cool", 3.2f}, {"mix", 1.1f}, {"thin", 0.42f}, {"buoy", 7}, {"turb", 15}, {"spin", 0.42f}, {"drag", 0.6f},
  {"smoke", 1.0f}, {"sigma", 3.0f}, {"fire", 14}, {"albedo", 0.8f}, {"tufts", 9}, {"bare", 0.36f},
};
static float p(const char *k) { return P.at(k); }
int main(int argc, char **argv) {
  std::string out = argv[1];
  for (int i = 2; i < argc; i++) { std::string s = argv[i]; size_t e = s.find('='); if (e == std::string::npos || !P.count(s.substr(0, e))) { fprintf(stderr, "unknown value %s\n", argv[i]); return 1; } P[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  mkdir(out.c_str(), 0755);
  const bool puff = p("form") > 0; if (puff) { for (auto &q : std::map<std::string, float>{{"cell", 0.07f}, {"x", 7}, {"y", 4.5f}, {"z", 7}, {"end", 3.6f}}) if (P[q.first] == 0 || q.first != "cell") P[q.first] = q.second; P["cell"] = std::max(0.06f, p("cell")); }
  const float cell = p("cell"), SX = p("x"), SY = p("y"), SZ = p("z");
  auto cells = [&](float s) { int n = (int)lroundf(s / cell); return (n + 7) / 8 * 8; };
  Gas g(cells(SX), cells(SY), cells(SZ), cell, puff ? -SX / 2 : -p("back"), -SZ / 2); const Dim &d = g.d;
  Field T(d.n), S(d.n), ext(d.n), hot(d.n), pale(d.n); const int seed = (int)p("seed") * 977;
  std::vector<float> at;
  if (puff) { float s = 0.03f, k = 1 / 30.f; while (s < p("end")) { at.push_back(s); k = std::min(0.24f, k * 1.12f); s += k; } } else for (int i = 0; i / p("fps") <= p("end"); i++) at.push_back((i + 1) / p("fps"));
  const int W = puff ? (int)p("pic") : (int)lroundf(d.nx * cell * p("ppt")) / 8 * 8, H = puff ? W : (int)lroundf(d.nz * cell * p("ppt")) / 8 * 8;
  fprintf(stderr, "grid %d x %d x %d, %zu pictures of %d x %d\n", d.nx, d.ny, d.nz, at.size(), W, H);
  Lighter L(g); FILE *meta = fopen((out + "/meta.jsonl").c_str(), "w"); float t = 0; size_t shot = 0; int steps = 0; const double t0 = omp_get_wtime();
  const float U = puff ? 0 : p("wind");
  auto windAt = [&](float y) { return U * (0.45f + 0.55f * smooth01(y / 0.9f)); };
  g.each([&](int, int y, int, size_t c) { g.u[c] = windAt(g.Y(y)); });
  while (shot < at.size()) {
    const float dt = std::min(std::min(1 / 50.f, 2.2f * cell / std::max(1.f, g.maxv)), at[shot] - t + 1e-6f); g.div.fill(0);
    if (puff) { if (t < 0.12f) g.each([&](int x, int y, int z, size_t c) {
      // one cough of cold gas, uneven, up and forward
      const float X = g.X(x), Y = g.Y(y) - 0.4f, Z = g.Z(z), r = sqrtf(X * X + Y * Y + Z * Z), R = 0.42f; if (r > 1.25f * R) return;
      const float k = smooth01((1.25f - r / R) / 0.5f), v = 11 * (1 - 5 * t) * (0.4f + 1.2f * vnoise(X * 5, Y * 5 + Z * 6, t * 30, seed + 5));
      g.v[c] += k * (v - g.v[c]); g.u[c] += k * (0.75f * v + 0.7f * v * X / R - g.u[c]); g.w[c] += k * (0.7f * v * Z / R - g.w[c]); S[c] = std::max(S[c], 0.9f * k); g.div[c] += 24 * k;
    }); } else g.each([&](int x, int y, int z, size_t c) {
      // the lump boils: hot gas breaks out here and there on it, never evenly
      if (y > 3) return; const float X = g.X(x), Z = g.Z(z), a = atan2f(Z, X), r = sqrtf(X * X + Z * Z), e = p("R") * (1 + 0.28f * sinf(3 * a + 1) + 0.2f * sinf(5 * a + 2.6f)); if (r > e) return;
      const float b = smooth01((vnoise(X * p("tufts"), Z * p("tufts"), t * 7.f, seed + 7) - p("bare")) / 0.3f), k = smooth01((e - r) / (0.5f * e)) * (0.25f + 0.75f * b) * std::min(1.f, p("feed") * dt * 3);
      T[c] += k * (1.12f - T[c]); S[c] += k * (p("smoke") - S[c]); g.v[c] += k * (p("up") * (0.4f + 1.1f * b) - g.v[c]); g.div[c] += 5 * k;
    });
    { const float cool = p("cool"), mix = p("mix"), thin = p("thin");
      g.each([&](int, int, int, size_t c) { const float h = T[c]; if (h > 1e-5f) T[c] = h / powf(1 + 3 * cool * h * h * h * dt, 1 / 3.f) * (1 - mix * dt); S[c] *= 1 - thin * dt; }); }
    { const float B = p("buoy"), dr = expf(-p("drag") * (puff ? 3.2f : 1.f) * dt);
#pragma omp parallel for schedule(static)
      for (int y = 2; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) { const size_t c = d.id(x, y, z), b = c - d.sy; const float h = 0.5f * (T[c] + T[b]); g.v[c] += dt * (B * h / (0.35f + h) * 1.35f + (puff ? 0.25f * S[c] : 0.35f * S[c])); }
      g.each([&](int, int y, int, size_t c) { const float w = windAt(g.Y(y)); g.u[c] = w + (g.u[c] - w) * dr; g.v[c] *= dr; g.w[c] *= dr; });
      const float tb = p("turb") * dt * (puff ? 0.8f : 1.f), q = puff ? 1.7f : 3.4f;
      g.each([&](int x, int y, int z, size_t c) {
        const float m = std::min(1.f, 1.3f * S[c] + T[c]); if (m < 0.02f) return; const float X = g.X(x) - U * 0.8f * t, Y = g.Y(y), Z = g.Z(z), k = tb * m, tt = t * 1.6f;
        g.u[c] += k * (fbm(X * q, Y * q + tt, Z * q, seed + 201, 3) - 0.5f) * 4; g.w[c] += k * (fbm(X * q + 40, Y * q - tt, Z * q, seed + 202, 3) - 0.5f) * 4; g.v[c] += k * (fbm(X * q, Y * q + 30, Z * q + tt, seed + 203, 3) - 0.5f) * 4;
      });
      // the borders of the box: it thins out softly there
      const float far = 0.55f; g.each([&](int x, int y, int z, size_t c) { float a = std::min(std::min(puff ? x : 1 << 20, d.nx + 1 - x) * cell * (puff ? 1.f : 0.45f), std::min(z, d.nz + 1 - z) * cell); a = std::min(a, (d.ny + 1 - y) * cell); if (a > far) return; const float k = expf(-9 * (1 - a / far) * dt); S[c] *= k; T[c] *= k; });
      const float sp = p("spin") * 6; g.confine(dt, [&](size_t c) { const float m = T[c] + 1.4f * S[c]; return sp * (m > 1 ? 1.f : m); });
    }
    g.project(3); g.each([&](int, int, int, size_t c) { for (Field *f : {&g.u, &g.v, &g.w}) (*f)[c] = std::max(-16.f, std::min(16.f, (*f)[c])); });
    g.trace(dt); for (Field *f : {&T, &S}) g.advect(*f, 0, 0.95f); g.advect(g.u, 1); g.advect(g.v, 2); g.advect(g.w, 3); t += dt; steps++;
    // the wind blows in from the left
    if (!puff) for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= 2; x++) { const size_t c = d.id(x, y, z); g.u[c] = windAt(g.Y(y)); g.v[c] = g.w[c] = 0; S[c] = T[c] = 0; }
    if (t + 1e-5f < at[shot]) continue;
    g.walls();
    const float sg = p("sigma"); g.each([&](int, int, int, size_t c) { const float a = sg * S[c] * smooth01((S[c] - 0.01f) / 0.05f); ext[c] = a; pale[c] = a; hot[c] = a + 1.2f * smooth01((T[c] - 0.35f) / 0.3f); });
    L.prepare(ext, puff ? nullptr : &T, &hot, p("fire"), p("albedo"));
    float cx = g.ox + d.nx * cell / 2, cv = 0, sw = W / p("ppt"), sh = H / p("ppt");
    if (puff) { float x0 = 1e9f, x1 = -1e9f, v0 = 1e9f, v1 = -1e9f;
      for (int y = 1; y <= d.ny; y += 2) for (int z = 1; z <= d.nz; z += 2) for (int x = 1; x <= d.nx; x += 2) if (ext[d.id(x, y, z)] > 0.05f) { const float V = g.Z(z) * SIN_T - g.Y(y) * COS_T; x0 = std::min(x0, g.X(x)); x1 = std::max(x1, g.X(x)); v0 = std::min(v0, V); v1 = std::max(v1, V); }
      if (x1 < x0) { x0 = v0 = -1; x1 = v1 = 1; } sw = sh = std::max(std::max(x1 - x0, v1 - v0) + 0.5f, 1.4f); cx = (x0 + x1) / 2; cv = (v0 + v1) / 2; }
    Shot pic(W, H); L.shoot(pic, cx, cv, sw, sh, ext, puff ? nullptr : &T, &pale, p("albedo"));
    char name[64]; snprintf(name, sizeof name, "/f%03zu.raw", shot); FILE *f = fopen((out + name).c_str(), "wb"); for (auto &q : pic.c) fwrite(q.data(), 4, q.size(), f); fclose(f);
    fprintf(meta, "{\"i\":%zu,\"t\":%.4f,\"n\":%d,\"m\":%d,\"cx\":%.4f,\"cv\":%.4f,\"size\":%.4f,\"wide\":%.4f,\"power\":[0,0,0,0,0,0],\"at\":[0,0,0],\"heat\":0}\n", shot, at[shot], W, H, cx, cv, sw, sh); fflush(meta);
    if (shot % 12 == 0) fprintf(stderr, "picture %zu/%zu at %.3f  fastest %.1f [%.0f s, %d steps]\n", shot + 1, at.size(), t, g.maxv, omp_get_wtime() - t0, steps);
    shot++;
  }
  fclose(meta);
}
