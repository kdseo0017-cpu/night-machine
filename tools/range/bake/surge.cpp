// The great white beam where it strikes, second telling: the light does not fall, it wells up out of the ground. A column of
// glowing vapour stands on a foot five tiles wide, narrows as it climbs and is lost in the dark. And it goes on striking:
// after the first blow a new front of air leaves the foot about every 0.4 seconds, tears dust and vapour outward over the
// ground, and the vapour round the foot breathes with it. Computed on open ground; the walls of whatever base stands there
// are cut out when it is drawn.
//
// usage: surge <out folder> <base.txt> [name=value ...]     times: seconds since the strike
#include "pillar.h"
#include <map>
#include <string>
#include <sys/stat.h>

static std::map<std::string, float> P = {
  {"cell", 0.2f}, {"pic", 512}, {"seed", 5}, {"cycles", 4}, {"end", 9.3f}, {"cut", 5}, {"frames", 0},
  {"R", 4.5f}, {"mapX", 4.5f}, {"mapZ", -6.f}, {"tall", 24},
  {"foot", 2.5f}, {"neck", 0.52f}, {"climb", 22}, {"coreT", 1.12f}, {"coreGlow", 1.0f}, {"feed", 1.25f}, {"jet", 17}, {"draft", 26}, {"low", 7}, {"swell", 2.0f}, {"slam", 16}, {"beat", 20}, {"beatPick", 30},
  {"buoy", 15}, {"weight", 0.35f}, {"cool", 1.7f}, {"mix", 0.10f}, {"skin", 7.0f}, {"spin", 0.42f}, {"turb", 24}, {"drag", 0.4f}, {"thin", 0.1f},
  {"soot", 0.12f}, {"sigma", 4.0f}, {"dustSigma", 5.0f}, {"fire", 7}, {"albedo", 0.4f}, {"calm", 15}, {"over", 5}, {"calmK", 1.6f}, {"breeze", 0.9f},
  {"fray", 0.7f}, {"wind", 34}, {"pick", 16}, {"reach", 15}, {"pace", 3.4f}, {"heavy", 0.18f}, {"own", 0.45f},
};
static float p(const char *k) { return P.at(k); }

// The blow, and after it only an uneven stirring: seconds after the strike, and how hard. When the light surges is drawn by lot for every shot, so it must not be seen here. The same table stands in tools/range/light/great.ts.
static const float BEAT[][2] = {{0.f, 1.f}, {0.37f, 0.14f}, {0.71f, 0.2f}, {1.13f, 0.11f}, {1.42f, 0.17f}, {1.87f, 0.15f}, {2.05f, 0.1f}, {2.49f, 0.2f}, {2.9f, 0.13f}, {3.3f, 0.17f}, {3.52f, 0.11f}, {4.f, 0.19f}, {4.31f, 0.13f}, {4.7f, 0.18f}};
static const int BEATS = sizeof BEAT / sizeof BEAT[0];
/** Tiles from the middle to the front of a blow after s seconds. */
static float frontOf(float s) { return 2.f + 13.f * (1 - expf(-2.6f * s)); }

int main(int argc, char **argv) {
  std::string out = argv[1];
  for (int i = 3; i < argc; i++) { std::string s = argv[i]; size_t e = s.find('='); if (e == std::string::npos || !P.count(s.substr(0, e))) { fprintf(stderr, "unknown value %s\n", argv[i]); return 1; } P[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  mkdir(out.c_str(), 0755);
  const float cell = p("cell"), R = p("R"), CUT = p("cut");
  auto cells = [&](float s) { int n = (int)lroundf(s / cell); return (n + 15) / 16 * 16; };
  Gas g(cells(34), cells(p("tall")), cells(32), cell, -17, -18);
  const Dim &d = g.d; const float top = d.ny * cell;
  Field T(d.n), S(d.n), D(d.n), ext(d.n), hot(d.n), pale(d.n);
  Field *all[] = {&T, &S, &D};
  Pillar base(argv[2], g, p("mapX"), p("mapZ"), 40);
  base.solidify(g);
  const int seed = (int)p("seed") * 977;
  std::vector<float> at; { float s = 0.03f, step = 0.035f; while (s < p("end")) { at.push_back(s); s += step; step = s < CUT - 0.1f ? std::min(0.115f, step * 1.12f) : s < CUT + 0.6f ? 0.06f : std::min(0.2f, step * 1.12f); } }
  if (p("frames") > 0) at.resize(std::min(at.size(), (size_t)p("frames")));
  fprintf(stderr, "grid %d x %d x %d, %zu pictures\n", d.nx, d.ny, d.nz, at.size());

  // the wind of the blow, worked out once on the map: when its front comes by each place and how hard
  const int mx = d.nx + 2, mz = d.nz + 2; std::vector<float> when((size_t)mx * mz, 1e9f), dirX(when.size(), 0.f), dirZ(when.size(), 0.f), power(when.size(), 0.f);
  for (int z = 0; z < mz; z++) for (int x = 0; x < mx; x++) {
    size_t c = (size_t)z * mx + x; float X = g.X(x), Z = g.Z(z), r = sqrtf(X * X + Z * Z) + 1e-3f; dirX[c] = X / r; dirZ[c] = Z / r;
    const float R0 = R * 0.6f, R1 = p("reach"), K = p("pace"); float q = r + (fbm(dirX[c] * 1.7f + 5, dirZ[c] * 1.7f, 3, seed + 5, 3) - 0.5f) * 5.f + (fbm(X * 0.6f, Z * 0.6f, 9, seed + 6, 2) - 0.5f) * 2.2f;
    float left = 1 - (q - R0) / R1; if (left < 0.02f) continue;
    when[c] = -logf(std::min(1.f, left)) / K; power[c] = std::min(1.f, R1 * K * std::min(1.f, left) / p("wind")) * smooth01((r - 2.f) / 2.f) * (0.35f + 1.0f * smooth01((fbm(X * 0.35f + 9, Z * 0.35f, 4, seed + 9, 4) - 0.3f) * 3.f));
    for (float k = 0.02f; k < 1; k += 0.02f) { int i = (int)((X * k - g.ox) / cell) + 1, j = (int)((Z * k - g.oz) / cell) + 1; if (i > 0 && j > 0 && i < mx && j < mz && base.far[(size_t)j * mx + i] < 0.05f) { power[c] = 0; break; } }
  }

  Lighter L(g);
  FILE *meta = fopen((out + "/meta.jsonl").c_str(), "w");
  float t = 0; size_t shot = 0; double t0 = omp_get_wtime(); int steps = 0;
  // where the core stands at height y: it is never quite straight and never quite still
  auto axis = [&](float y, float time, float &ax, float &az, float &rc, float &k) {
    const float hi = smooth01(y / 9.f), v = p("climb");
    ax = 0.5f * hi * (vnoise(y * 0.1f - time * 3, 3.3f, time * 1.2f, seed + 1) - 0.5f); az = 0.5f * hi * (vnoise(y * 0.1f - time * 3, 9.1f, time * 1.2f, seed + 2) - 0.5f);
    rc = p("foot") * (1 - (1 - p("neck")) * smooth01(y / 11.f)) * (0.9f + 0.2f * vnoise((y - v * time) * 0.22f, 5.5f, time, seed + 4)) * (0.55f + 0.45f * smooth01(time / 0.3f)) * (1 - 0.2f * smooth01((time - 1) / 3.8f));
    // it climbs out of the ground, and is open at the top
    k = (0.75f + 0.5f * vnoise((y - v * time) * 0.34f, 1.7f, time, seed + 3)) * (1 + 0.45f * smooth01((time - 1) / 3.8f)) * smooth01((6 + 75 * time - y) / 5.f) * (1 - smooth01((y - 7.f) / 15.f));
  };
  auto rag = [&](float X, float Y, float Z, float time) { const float low = smooth01((2.6f - Y) / 2.2f), v = p("climb"); return (fbm(X * 0.8f, (Y - v * time) * 0.22f, Z * 0.8f, seed + 51, 4) - 0.5f) * 2.0f + (fbm(X * 0.6f + 20, Y * 0.5f, Z * 0.6f + time * 1.4f, seed + 52, 3) - 0.5f) * 2.2f * low; };
  // how hard the blows press just now, 0-1
  auto press = [&](float time) { float q = 0; for (auto &e : BEAT) if (time > e[0]) q = std::max(q, e[1] * smooth01((time - e[0]) / 0.04f) * expf(-(time - e[0]) / 0.13f)); return time < CUT ? q : 0.f; };
  while (shot < at.size()) {
    const float dt = std::min(std::min(1 / 40.f, 2.6f * cell / std::max(1.f, g.maxv)), at[shot] - t + 1e-6f), mid = t + dt / 2;
    const float on = smooth01(mid / 0.03f) * (1 - smooth01((mid - CUT) / 0.08f)), after = std::max(0.f, mid - CUT), grow = smooth01((mid - 0.2f) / 1.6f), rise = std::min(1.f, mid / 4.5f), deep = smooth01((mid - 3.2f) / 1.4f), dark = 0.0f * smooth01((mid - 1.0f) / 1.6f);
    g.div.fill(0);
    // ---- the core eats what comes into it
    if (on > 0.02f) g.each([&](int x, int y, int z, size_t c) {
      float X = g.X(x), Z = g.Z(z); if (X * X + Z * Z > 30) return; float ax, az, rc, k; axis(g.Y(y), mid, ax, az, rc, k);
      float r = sqrtf((X - ax) * (X - ax) + (Z - az) * (Z - az)), in = r > rc + 3.5f ? 0.f : smooth01((rc + 0.6f * cell + 0.15f + rag(X, g.Y(y), Z, mid) - r) / 0.5f) * on; if (in <= 0) return;
      T[c] = std::max(T[c], in * p("coreT")); S[c] *= 1 - in * std::min(1.f, 12 * dt); D[c] += (0.12f - D[c]) * in * std::min(1.f, 9 * dt); const float up = p("climb") * (0.7f + 0.6f * std::min(1.f, k)); if (g.v[c] < up) g.v[c] += (up - g.v[c]) * in * std::min(1.f, 14 * dt);
    });
    // ---- the blow: air is thrown out from the foot of it, once
    if (mid < 0.16f) g.each([&](int x, int y, int z, size_t c) {
      float X = g.X(x), Y = g.Y(y), Z = g.Z(z), r = sqrtf(X * X + Z * Z + Y * Y * 1.4f) / (R * 0.55f); if (r > 1) return;
      float q = (1 - r * r) * (0.4f + 1.2f * vnoise(X * 1.1f, Y * 1.1f, Z * 1.1f, seed + 21)); g.div[c] += p("slam") * q * (1 - mid / 0.16f); T[c] = std::max(T[c], 0.95f * std::min(1.f, q)); D[c] = std::min(1.4f, D[c] + 2.5f * q * dt);
    });
    // ---- the ground boils off over the whole circle, in outbreaks that never come twice at one place
    { const float now = press(mid), feed = p("feed") * (on * (0.2f + 0.3f * grow + 0.85f * rise) * (0.7f + 0.8f * now) + (1 - on) * 1.1f * expf(-after / 1.9f)), hotter = on * (0.86f + 0.12f * deep) + (1 - on) * 0.8f * expf(-after / 2.4f);
#pragma omp parallel for schedule(static)
      for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
        float X = g.X(x), Z = g.Z(z), r = sqrtf(X * X + Z * Z); if (r > R * 1.35f) continue;
        float rim = R * (0.85f + 0.4f * fbm(X * 0.35f, Z * 0.35f, mid * 0.5f, seed + 31, 2)), in = smooth01((rim - r) / 1.2f) * smooth01(mid / 0.12f); if (in <= 0) continue;
        float burst = smooth01((fbm(X * 0.5f, Z * 0.5f, mid * 1.3f, seed + 33, 3) - 0.42f) * 5.f), ring = expf(-powf((r - 3.0f) / 0.8f, 2)) * on, heart = smooth01((R * 0.62f - r) / (R * 0.5f)), fine = 0.5f + vnoise(X * 1.9f, Z * 1.9f, mid * 5, seed + 35);
        for (int y = 1; y * cell < 0.85f || y <= 2; y++) {
          size_t c = d.id(x, y, z); if (g.solid[c]) continue; float k = in * feed * fine * (0.3f + 1.5f * burst) * (on > 0.5f ? 0.3f + 2.0f * ring : 1.f);
          D[c] = std::min(1.5f, D[c] + 7 * k * (1 - 0.65f * dark) * dt); S[c] = std::min(1.5f, S[c] + p("soot") * (1.5f + 5 * dark) * k * dt);
          float want = hotter * in * (0.3f + 0.45f * burst + 0.4f * heart) * (0.75f + 0.35f * fine); if (T[c] < want) T[c] += (want - T[c]) * std::min(1.f, 9 * dt);
          g.div[c] += p("swell") * k * (0.4f + burst); float up = p("jet") * burst * in * feed * (0.4f + 0.7f * fine); if (g.v[c + d.sy] < up) g.v[c + d.sy] += (up - g.v[c + d.sy]) * std::min(1.f, 8 * dt);
        }
      }
    }
    // ---- heat: the skin of the cloud sees the night and cools; the inside does not
    {
      const int q = 2; static Dim cd(d.nx / q, d.ny / q, d.nz / q); static Field ce(cd.n), o(cd.n), tmp(cd.n);
#pragma omp parallel for schedule(static)
      for (int y = 1; y <= cd.ny; y++) for (int z = 1; z <= cd.nz; z++) for (int x = 1; x <= cd.nx; x++) {
        float m = 0; for (int a = 0; a < q; a++) for (int b = 0; b < q; b++) for (int e = 0; e < q; e++) { size_t c = d.id(x * q - e, y * q - a, z * q - b); m += S[c] + 0.4f * D[c]; }
        ce[cd.id(x, y, z)] = expf(-p("skin") * m / (q * q * q) * g.h * q); o[cd.id(x, y, z)] = 0;
      }
      auto run = [&](size_t start, long step, int n) { float a = 1; for (int i = 0; i < n; i++) { size_t c = start + i * step; float k = ce[c]; o[c] += a * sqrtf(k); a *= k; } };
#pragma omp parallel for schedule(static)
      for (int y = 1; y <= cd.ny; y++) { for (int z = 1; z <= cd.nz; z++) { run(cd.id(1, y, z), 1, cd.nx); run(cd.id(cd.nx, y, z), -1, cd.nx); } for (int x = 1; x <= cd.nx; x++) { run(cd.id(x, y, 1), cd.sz, cd.nz); run(cd.id(x, y, cd.nz), -(long)cd.sz, cd.nz); } }
#pragma omp parallel for schedule(static)
      for (int z = 1; z <= cd.nz; z++) for (int x = 1; x <= cd.nx; x++) run(cd.id(x, cd.ny, z), -(long)cd.sy, cd.ny);
      const float cool = p("cool") * (1 + 1.6f * smooth01(after / 0.8f)), mixK = p("mix"), thin = p("thin"), lid = top - 5.f;
      g.each([&](int x, int y, int z, size_t c) {
        float see = 0.2f * o[cd.id((x + 1) / q, (y + 1) / q, (z + 1) / q)], h = T[c];
        T[c] = h / powf(1 + 3 * (cool * see) * h * h * h * dt, 1 / 3.f) * (1 - mixK * dt);
        // high up everything loses itself in haze, and so it does at the sides of the box
        float a = std::min(std::min(x, d.nx + 1 - x), std::min(z, d.nz + 1 - z)) * cell, hi = std::max(0.f, (g.Y(y) - lid) / 5.f), k = expf(-dt * (2.6f * hi * hi + 6 * powf(std::max(0.f, 1 - a / 3.f), 2)));
        float X = g.X(x), Z = g.Z(z), out = smooth01((sqrtf(X * X + Z * Z) - R * 1.25f) / (R * 0.9f)); S[c] *= k * (1 - (thin + 2.2f * out) * dt); const float far = on * smooth01((sqrtf(X * X + Z * Z) - 3.6f) / 2.4f); D[c] = std::max(0.f, D[c] * k * (1 - (2.5f * thin + 1.4f * out + 1.5f * far + 5 * on * smooth01((sqrtf(X * X + Z * Z) - 7.f) / 3.f)) * dt) - p("fray") * far * (1 + 3 * smooth01((sqrtf(X * X + Z * Z) - 7) / 3.f)) * dt); T[c] *= k;
      });
    }
    // ---- forces
    {
      const float B = p("buoy"), Wt = p("weight"), dr = expf(-p("drag") * dt), calm = p("calm"), over = p("over"), calmK = p("calmK"), br = p("breeze") * smooth01(after / 1.5f);
#pragma omp parallel for schedule(static)
      for (int y = 2; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) { size_t c = d.id(x, y, z), b = c - d.sy; float h = 0.5f * (T[c] + T[b]), m = 0.5f * (S[c] + S[b] + 1.3f * (D[c] + D[b])); g.v[c] += dt * (B * h / (0.35f + h) * 1.35f - Wt * m); }
      g.each([&](int, int y, int, size_t c) { float b = br * smooth01((g.Y(y) - 0.3f) / 3.f), k = smooth01((g.Y(y) - calm) / over); g.u[c] = b + (g.u[c] - b) * dr; g.v[c] *= dr; g.w[c] *= dr; if (k > 0 && g.v[c] > 0) g.v[c] *= expf(-calmK * k * dt); });
      if (on > 0.02f) g.each([&](int x, int y, int z, size_t c) {
        float X = g.X(x), Y = g.Y(y), Z = g.Z(z), r = sqrtf(X * X + Z * Z) + 1e-3f; if (r > 11) return; float ang = atan2f(Z, X);
        float strand = smooth01((fbm(cosf(ang) * 2.4f + 7, sinf(ang) * 2.4f + mid * 1.1f, Y * 0.34f - mid * 6.f, seed + 71, 4) - 0.36f) * 4.f);
        float a = expf(-powf((r - 2.5f) / 1.5f, 2)) * smooth01(mid / 0.35f) * smooth01((Y - 0.6f) / 1.6f) * on, want = p("draft") * strand * (1 - 0.85f * smooth01((Y - 4) / 8)); if (g.v[c] < want) g.v[c] += (want - g.v[c]) * std::min(1.f, 9 * dt) * a;
        float in = -9 * strand * smooth01((r - 1.8f) / 1.5f) * smooth01((6.5f - r) / 2) * smooth01((Y - 1.8f) / 1.5f) * smooth01((9 - Y) / 4) * on; if (in < -0.1f) { g.u[c] += (in * X / r - g.u[c]) * std::min(1.f, 2.5f * dt); g.w[c] += (in * Z / r - g.w[c]) * std::min(1.f, 2.5f * dt); }
        float lump = smooth01((0.62f * fbm(X * 0.42f, Z * 0.42f, mid * 2.6f, seed + 72, 3) + 0.38f * vnoise(X * 0.5f / (0.3f + 0.1f * r) + 3, r * 0.42f - mid * 6.5f, Z * 0.5f / (0.3f + 0.1f * r), seed + 73) - 0.36f) * 4.5f);
        float b = smooth01((r - 1.6f) / 1.5f) * smooth01((9.5f - r) / 5) * expf(-Y * 0.9f) * on, o = p("low") * (0.12f + 1.35f * lump) * (0.6f + 0.55f * rise) * (1.15f - 0.06f * r); if (b > 0.02f) { float k = b * std::min(1.f, 9 * dt); g.u[c] += (o * X / r - g.u[c]) * k; g.w[c] += (o * Z / r - g.w[c]) * k; g.v[c] += dt * 62 * lump * b * smooth01((r - 2.4f) / 2); }
      });
      // the wind of the blow, near the ground, and the dust it tears off
      if (mid < 3) {
        const float U0 = p("wind");
#pragma omp parallel for schedule(static)
        for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
          const size_t m = (size_t)z * mx + x; const float X = g.X(x), Z = g.Z(z), s = mid - when[m], k = power[m]; if (s <= 0 || s > 0.84f || k < 0.01f) continue;
          float push = 1 - expf(-14 * dt * expf(-s / 0.28f)), gust = U0 * k * (0.4f + 1.3f * fbm(X * 0.4f, Z * 0.4f, mid * 1.5f, seed + 31, 3));
          for (int y = 1; y <= d.ny; y++) { size_t c = d.id(x, y, z); float Y = g.Y(y), w = expf(-Y * 0.75f); if (w < 0.03f) break; if (g.solid[c]) continue; g.u[c] += (gust * dirX[m] * w - g.u[c]) * push * w; g.w[c] += (gust * dirZ[m] * w - g.w[c]) * push * w;
            if (s < 0.12f && Y < 1.8f) g.v[c] += dt * 13 * k * (1 - Y / 1.8f) * (0.3f + 1.9f * powf(vnoise(X * 0.7f, Z * 0.7f, mid * 4, seed + 8), 1.5f)); }
          size_t e = d.id(x, 2, z); if (g.solid[e]) continue; float q = sqrtf(g.u[e] * g.u[e] + g.w[e] * g.w[e]), rr = sqrtf(X * X + Z * Z), far = 2.5f + 17.f * fbm(dirX[m] * 1.9f, dirZ[m] * 1.9f, 33, seed + 99, 3) * (0.75f + 0.35f * dirX[m]), loose = 2.1f * (1 - smooth01((rr / far - 0.55f) / 0.55f)) * smooth01((0.5f * fbm(dirX[m] * 6, dirZ[m] * 6, rr * 0.25f, seed + 77, 4) + 0.5f * fbm(X * 0.75f, Z * 0.75f, 17, seed + 78, 4) - 0.47f) * 6.f) * expf(-s / 0.14f), a = std::max(0.f, q - 3) * 0.05f * p("pick") * dt * loose * k;
          for (int y = 1; y <= 3; y++) { size_t c = d.id(x, y, z); D[c] = std::min(1.5f, D[c] + a * (y == 3 ? 0.5f : 1.f)); }
        }
      }
      // and every blow after it: a front of air that leaves the foot, with what lies on the ground torn into streaks
      if (mid < CUT) for (int b = 1; b < BEATS; b++) {
        const float s = mid - BEAT[b][0], K = BEAT[b][1]; if (s <= 0 || s > 0.7f) continue; const float F = frontOf(s), U = p("beat") * K * expf(-s / 0.45f);
#pragma omp parallel for schedule(static)
        for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
          const float X = g.X(x), Z = g.Z(z), r = sqrtf(X * X + Z * Z) + 1e-3f, bend = (fbm(X / r * 1.6f + b, Z / r * 1.6f, 2, seed + 90 + b, 3) - 0.5f) * 3.5f, q = F + bend - r; if (q < -0.3f || q > 3.2f || r < 2.f) continue;
          const float w = smooth01((q + 0.3f) / 0.5f) * smooth01((3.2f - q) / 2.4f), side = 0.65f + 0.5f * (X * cosf(2.4f * b) + Z * sinf(2.4f * b)) / r, reach = 3.2f + 15.f * side * fbm(X / r * 1.8f, Z / r * 1.8f, 13.f * b, seed + 99, 3), spent = 1 - smooth01((r / reach - 0.5f) / 0.6f), hard = side * (0.35f + 1.2f * smooth01((fbm(X / r * 3.f, Z / r * 3.f, 7.f * b, seed + 95, 3) - 0.35f) * 3.5f)) * spent;
          for (int y = 1; y <= d.ny; y++) { const float Y = g.Y(y), low = expf(-Y * 0.55f); if (low < 0.05f) break; size_t c = d.id(x, y, z); if (g.solid[c]) continue; const float k = std::min(1.f, 16 * dt) * w * low, o = U * hard; g.u[c] += (o * X / r - g.u[c]) * k; g.w[c] += (o * Z / r - g.w[c]) * k; if (q < 0.7f) g.v[c] += dt * 34 * K * w * low * hard; }
          const float torn = spent * side * smooth01((0.6f * fbm(X / r * 8, Z / r * 8, r * 0.2f + 3.f * b, seed + 97, 4) + 0.4f * fbm(X * 0.8f, Z * 0.8f, 3.f * b, seed + 96, 3) - 0.47f) * 6.f) * (0.12f + 1.1f * smooth01((fbm(X / r * 1.5f, Z / r * 1.5f, 11.f * b, seed + 98, 2) - 0.4f) * 5.f)), a = p("beatPick") * K * torn * w * dt * expf(-s / 0.3f) * 0.6f;
          for (int y = 1; y <= 3; y++) { size_t c = d.id(x, y, z); D[c] = std::min(1.2f, D[c] + a * (y == 3 ? 0.5f : 1.f)); }
        }
      }
      const float tb = p("turb") * dt; const int fineness = cell < 0.2f ? 5 : 3;
      g.each([&](int x, int y, int z, size_t c) {
        float m = std::min(1.f, T[c] + 0.6f * S[c] + 0.8f * D[c]); if (m < 0.03f) return;
        float X = g.X(x), Y = g.Y(y), Z = g.Z(z), sp = std::min(3.f, 0.25f * (fabsf(g.u[c]) + fabsf(g.v[c]) + fabsf(g.w[c]))), k = tb * m * (0.5f + 2 * sp) * expf(-0.4f * sp * sp), q = 1.25f, tt = mid * 2.4f;
        g.u[c] += k * (fbm(X * q, Y * q - tt, Z * q, seed + 201, fineness) - 0.5f) * 4; g.w[c] += k * (fbm(X * q + 40, Y * q - tt, Z * q, seed + 202, fineness) - 0.5f) * 4; g.v[c] += k * (fbm(X * q, Y * q + 30, Z * q + tt, seed + 203, fineness) - 0.5f) * 4;
      });
      g.each([&](int, int, int, size_t c) { const float most = mid < 0.8f ? 40.f : 32.f; for (Field *f : {&g.u, &g.v, &g.w}) { float &v = (*f)[c]; if (fabsf(v) > most) v = copysignf(most + 0.2f * (fabsf(v) - most), v); } }); // nothing runs away
      const float sp = p("spin") * 6; g.confine(dt, [&](size_t c) { float m = T[c] + 0.7f * S[c] + D[c]; return sp * (m > 1 ? 1.f : m); });
    }
    g.project((int)p("cycles"));
    g.trace(dt);
    for (Field *f : all) g.advect(*f, 0);
    g.advect(g.u, 1); g.advect(g.v, 2); g.advect(g.w, 3);
    t += dt; steps++;
    if (steps % 40 == 0) fprintf(stderr, "t %.3f  dt %.4f  fastest %.1f  [%.0f s, %d steps]\n", t, dt, g.maxv, omp_get_wtime() - t0, steps);
    if (t + 1e-5f < at[shot]) continue;

    // ---- the picture
    g.walls();
    const float sg = p("sigma"), ds = p("dustSigma"), hv = p("heavy") * smooth01((t - 1.2f) / 2) + (1 - p("heavy")) * smooth01((t - CUT - 0.1f) / 1.2f), lit = smooth01(t / 0.03f) * (1 - smooth01((t - CUT) / 0.08f));
    g.each([&](int x, int y, int z, size_t c) {
      float k = base.clear(g, x, y, z, t), so = k * heavySoot(S[c], sg, hv), du = k * ds * D[c], X = g.X(x), Z = g.Z(z); pale[c] = du; ext[c] = so + du; hot[c] = p("own") * (so + 0.5f * du);
      if (lit > 0 && X * X + Z * Z < 49) { float ax, az, rc, q; axis(g.Y(y), t, ax, az, rc, q); float r = sqrtf((X - ax) * (X - ax) + (Z - az) * (Z - az)) - rag(X, g.Y(y), Z, t), up = smooth01((g.Y(y) - 5.f) / 14.f), in = smooth01((rc + 0.25f * cell - r) / ((0.45f + 0.7f * up) * rc + 0.5f * cell)), vein = 0.35f + 1.3f * smooth01((fbm(X * 1.5f, (g.Y(y) - p("climb") * t) * 0.16f, Z * 1.5f, seed + 55, 4) - 0.36f) * 3.6f); hot[c] += lit * p("coreGlow") * in * q * vein * (1.25f - 0.5f * up); }
    });
    if (lit > 0) g.each([&](int x, int y, int z, size_t c) {
      float X = g.X(x), Y = g.Y(y), Z = g.Z(z); if (fabsf(X) > 4.5f || Z < -2.5f || ext[c] < 1e-3f) return; float ax, az, rc, q; axis(Y, t, ax, az, rc, q);
      float k = 1 - lit * (0.35f + 0.55f * smooth01((fbm(X * 0.8f, (Y - p("climb") * t) * 0.2f, Z * 0.8f, seed + 61, 3) - 0.33f) * 4)) * smooth01((rc + 0.7f - fabsf(X - ax)) / 0.9f) * smooth01((1.9f - Z * SIN_T + Y * COS_T) / 1.4f); ext[c] *= k; pale[c] *= k;
    });
    L.prepare(ext, &T, &hot, p("fire"), p("albedo"));
    float x0 = 1e9f, x1 = -1e9f, v0 = 1e9f, v1 = -1e9f;
    for (int y = 1; y <= d.ny; y += 2) for (int z = 1; z <= d.nz; z += 2) for (int x = 1; x <= d.nx; x += 2) { size_t c = d.id(x, y, z); if (ext[c] > 0.05f || L.eps[c] > 0.2f) { float V = g.Z(z) * SIN_T - g.Y(y) * COS_T; x0 = std::min(x0, g.X(x)); x1 = std::max(x1, g.X(x)); v0 = std::min(v0, V); v1 = std::max(v1, V); } }
    if (x1 < x0) { x0 = v0 = -1; x1 = v1 = 1; }
    float size = std::max(std::max(x1 - x0, v1 - v0) + 0.8f, 3.f), cx = (x0 + x1) / 2, cv = (v0 + v1) / 2;
    const int N = (int)p("pic"); Shot pic(N, N);
    L.shoot(pic, cx, cv, size, size, ext, &T, &pale, p("albedo"));
    char name[64]; snprintf(name, sizeof name, "/f%03zu.raw", shot); FILE *f = fopen((out + name).c_str(), "wb"); for (auto &q : pic.c) fwrite(q.data(), 4, q.size(), f); fclose(f);
    Glow G = glowSum(L, T);
    fprintf(meta, "{\"i\":%zu,\"t\":%.4f,\"n\":%d,\"cx\":%.4f,\"cv\":%.4f,\"size\":%.4f,\"power\":[%.3f,%.3f,%.3f,%.3f,%.3f,%.3f],\"at\":[%.3f,%.3f,%.3f],\"heat\":%.4f}\n", shot, at[shot], N, cx, cv, size, G.power[0], G.power[1], G.power[2], G.power[3], G.power[4], G.power[5], G.x, G.y, G.z, G.heat); fflush(meta);
    if (shot % 8 == 0) fprintf(stderr, "picture %zu/%zu at %.3f  window %.1f  power up %.1f east %.1f  [%.0f s, %d steps]\n", shot + 1, at.size(), t, size, G.power[ABOVE], G.power[EAST], omp_get_wtime() - t0, steps);
    shot++;
  }
  fprintf(stderr, "finished  [%.0f s, %d steps]\n", omp_get_wtime() - t0, steps);
}
