// Burning fuel for the flame turret, computed as a real gas flow: the jet, and a small fire on the ground.
//
// The solver (fluid.h) and the picture taker (light.h) are those of look-dev round 7 (branch claude/lookdev-r7,
// lookdev-r7/tools/bake). The jet is seen straight from above, so that the page may lay it down in any direction.
//
//   jet    fuel leaves a nozzle at (0, 0.5 above the ground) toward +x, catches fire, swells, rises, rolls and turns to
//          soot. It runs from the ignition through a steady stretch, then the nozzle shuts and the rest burns out.
//   pool   fuel on the ground burns for itself, for ever.
//
// It needs fluid.h and light.h of that branch beside it; light.h takes its angle from TILT_DEG (one line to change there).
//
//   g++ -O3 -march=native -ffast-math -fopenmp -DTILT_DEG=90 bake-fire.cpp -o jet
//   ./jet jetraw cell=0.04 y=2.2 end=3.42 off=2.75 from=0.04 fps=24 ppt=56 thin=2.2 sigma=6 fire=11 speed=18 hole=0.165 pulse=0.12 burn=2.2
//         heat=3.4 expand=3.2 cool=2.6 soot=0.75 fan=0.22 sway=0.08 turb=30
//   python3 pack-fire.py jetraw jet 32 62 8 65
//
// The standing fire is seen from lower than the game looks: from straight above, flames have no tongues.
//
//   g++ -O3 -march=native -ffast-math -fopenmp -DTILT_DEG=55 bake-fire.cpp -o pool
//   ./pool poolraw pool=1 still=0 cell=0.034 x=1.92 y=1.92 z=1.92 from=1 end=3.61 fps=20 ppt=64 sigma=4.5 fire=6 poolR=0.6 feed=2.3 burn=5.5
//         cool=8 soot=0.7 turb=13 buoy=23 spin=0.07 seed=3 tufts=7 bare=0.48
//   EVEN=0.7 OVER=0.26,0.15 python3 pack-fire.py poolraw fire 12 46 8
#include "light.h"
#include <map>
#include <sys/stat.h>

static std::map<std::string, float> P = {
  {"pool", 0}, {"cell", 0.05f}, {"x", 6.4f}, {"y", 2.4f}, {"z", 3.2f}, {"back", 0.5f}, {"end", 3.6f}, {"off", 2.6f}, {"from", 0}, {"fps", 30}, {"ppt", 48}, {"seed", 1}, {"cycles", 3},
  {"speed", 17}, {"hole", 0.075f}, {"high", 0.5f}, {"down", 0.05f}, {"sway", 0.05f}, {"pulse", 0.35f}, {"fan", 0.10f},
  {"burn", 5}, {"heat", 2.2f}, {"expand", 2.2f}, {"soot", 1.3f}, {"cool", 11}, {"skin", 5}, {"mix", 0.5f}, {"thin", 0.9f},
  {"buoy", 13}, {"turb", 14}, {"spin", 0.35f}, {"drag", 0.5f}, {"sigma", 5}, {"fire", 9}, {"albedo", 0.3f}, {"rain", 1.2f},
  {"softF", 0.35f}, {"softT", 0.8f}, {"poolR", 0.38f}, {"feed", 2.4f}, {"still", 7}, {"tufts", 6}, {"bare", 0.45f},
};
static float p(const char *k) { return P.at(k); }

int main(int argc, char **argv) {
  std::string out = argv[1];
  for (int i = 2; i < argc; i++) { std::string s = argv[i]; size_t e = s.find('='); if (e == std::string::npos || !P.count(s.substr(0, e))) { fprintf(stderr, "unknown value %s\n", argv[i]); return 1; } P[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  mkdir(out.c_str(), 0755);
  const bool pool = p("pool") > 0;
  const float cell = p("cell"), SX = p("x"), SY = p("y"), SZ = p("z");
  auto cells = [&](float s) { int n = (int)lroundf(s / cell); return (n + 7) / 8 * 8; };
  Gas g(cells(SX), cells(SY), cells(SZ), cell, pool ? -SX / 2 : -p("back"), -SZ / 2);
  const Dim &d = g.d;
  Field T(d.n), S(d.n), F(d.n), ext(d.n), hot(d.n), see(d.n);
  const int seed = (int)p("seed") * 977;
  const float R = p("hole"), H = p("high"), V0 = p("speed");
  const int W = (int)lroundf(d.nx * cell * p("ppt")), HH = (int)lroundf(d.nz * cell * p("ppt"));
  fprintf(stderr, "grid %d x %d x %d, pictures %d x %d\n", d.nx, d.ny, d.nz, W, HH);
  Lighter L(g);
  FILE *meta = fopen((out + "/meta.jsonl").c_str(), "w");
  float t = 0; int shot = 0, steps = 0; double t0 = omp_get_wtime();
  while (true) {
    const float next = p("from") + shot / p("fps"); if (next > p("end")) break;
    const float dt = std::min(std::min(1 / 60.f, 2.2f * cell / std::max(1.f, g.maxv)), next - t + 1e-6f);
    g.div.fill(0);
    if (!pool && t < p("off")) {
      // the pump: it builds up in a moment, and the pressure at the nozzle is never quite even
      const float up = smooth01(t / 0.12f) * (1 - 0.6f * smooth01((t - p("off") + 0.1f) / 0.1f));
      const float pul = 1 + p("pulse") * (vnoise(t * 9, 0.5f, 0.5f, seed + 1) + vnoise(t * 23, 3.5f, 0.5f, seed + 2) - 1);
      const float ay = p("sway") * 2 * (vnoise(t * 6, 9.5f, 0.5f, seed + 3) + vnoise(t * 17, 2.5f, 0.5f, seed + 4) - 1), av = p("sway") * (vnoise(t * 7, 4.5f, 0.5f, seed + 5) * 2 - 1) - p("down");
      g.each([&](int x, int y, int z, size_t c) {
        float X = g.X(x), Y = g.Y(y) - H, Z = g.Z(z); if (X < -3 * cell || X > 0.05f) return;
        float r = sqrtf(Y * Y + Z * Z); if (r > R + cell) return;
        float k = smooth01((R + cell - r) / cell), V = V0 * up * pul * (0.75f + 0.5f * vnoise(Y * 14, Z * 14, t * 30, seed + 6));
        g.u[c] += k * (V - g.u[c]); g.v[c] += k * (V * (av + p("fan") * Y / R) - g.v[c]); g.w[c] += k * (V * (ay + p("fan") * Z / R) - g.w[c]);
        F[c] = std::max(F[c], k * up); T[c] = std::max(T[c], 0.5f * k);
      });
    }
    if (pool) g.each([&](int x, int y, int z, size_t c) {
      if (y > 2) return; float X = g.X(x), Z = g.Z(z), a = atan2f(Z, X), r = sqrtf(X * X + Z * Z);
      float e = p("poolR") * (1 + 0.3f * sinf(3 * a + 1) + 0.2f * sinf(5 * a + 2.6f)); if (r > e) return;
      float k = smooth01((e - r) / (0.4f * e)) * smooth01((vnoise(X * p("tufts"), Z * p("tufts"), t * 1.6f, seed + 7) - p("bare")) / 0.22f);
      F[c] = std::min(1.f, F[c] + p("feed") * 6 * k * dt); T[c] = std::max(T[c], 0.45f * k);
    });
    // ---- burning: the fuel goes as air gets to it, faster at the ragged edge than in the middle of the jet
    const float kb = p("burn");
    g.each([&](int, int, int, size_t c) {
      float f = F[c]; if (f < 1e-4f) return;
      if (T[c] < 0.12f) return;
      float b = f * std::min(0.5f, kb * dt * (1.25f - 0.9f * std::min(1.f, f)) * (0.35f + T[c]));
      F[c] = f - b; T[c] = std::min(1.12f, T[c] + b * p("heat")); S[c] += b * p("soot"); g.div[c] += p("expand") * b / dt;
    });
    // ---- heat goes out through whatever soot lies above and around: the skin turns dark first
    {
      const float sk = p("skin") * g.h;
#pragma omp parallel for schedule(static)
      for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) { float a = 1; for (int y = d.ny; y >= 1; y--) { size_t c = d.id(x, y, z); see[c] = a; a *= expf(-sk * S[c]); } }
#pragma omp parallel for schedule(static)
      for (int y = 1; y <= d.ny; y++) for (int x = 1; x <= d.nx; x++) { float a = 1; for (int z = 1; z <= d.nz; z++) { size_t c = d.id(x, y, z); see[c] += a; a *= expf(-sk * S[c]); } a = 1; for (int z = d.nz; z >= 1; z--) { size_t c = d.id(x, y, z); see[c] += a; a *= expf(-sk * S[c]); } }
      const float cool = p("cool"), mix = p("mix"), thin = p("thin");
      g.each([&](int, int, int, size_t c) {
        float h = T[c]; if (h > 1e-5f) T[c] = h / powf(1 + 3 * cool * see[c] * 0.333f * h * h * h * dt, 1 / 3.f) * (1 - mix * dt);
        S[c] *= 1 - thin * dt;
      });
    }
    // ---- forces
    {
      const float B = p("buoy"), dr = expf(-p("drag") * dt), rain = p("rain");
#pragma omp parallel for schedule(static)
      for (int y = 2; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
        size_t c = d.id(x, y, z), b = c - d.sy; float h = 0.5f * (T[c] + T[b]);
        g.v[c] += dt * (B * h / (0.35f + h) * 1.35f - rain * 0.5f * (F[c] + F[b]) * 6);
      }
      // The box is small and shut: without a brake the air in it would turn round and blow the jet back.
      const float still = p("still");
      g.each([&](int, int, int, size_t c) { const float m = std::min(1.f, 5 * (F[c] + T[c] + 0.3f * S[c])), k = dr * expf(-still * (1 - m) * dt); g.u[c] *= k; g.v[c] *= k; g.w[c] *= k; });
      const float tb = p("turb") * dt;
      g.each([&](int x, int y, int z, size_t c) {
        float m = std::min(1.f, F[c] + T[c]); if (m < 0.03f) return;
        float X = g.X(x), Y = g.Y(y), Z = g.Z(z), q = 2.6f, tt = t * 3.f, k = tb * m;
        g.u[c] += k * (fbm(X * q - t * 9, Y * q + tt, Z * q, seed + 201, 3) - 0.5f) * 4; g.w[c] += k * (fbm(X * q + 40 - t * 9, Y * q - tt, Z * q, seed + 202, 3) - 0.5f) * 4; g.v[c] += k * (fbm(X * q - t * 9, Y * q + 30, Z * q + tt, seed + 203, 3) - 0.5f) * 4;
      });
      // the borders of the box: it thins out softly there
      const float rim = 0.5f;
      g.each([&](int x, int y, int z, size_t c) {
        float a = std::min(std::min(pool ? x : 1 << 20, d.nx + 1 - x), std::min(z, d.nz + 1 - z)) * cell; a = std::min(a, (d.ny + 1 - y) * cell); if (a > rim) return;
        float k = expf(-14 * (1 - a / rim) * dt); S[c] *= k; T[c] *= k; F[c] *= k;
      });
      g.confine(dt, [&](size_t c) { float m = T[c] + 0.5f * S[c] + F[c]; return p("spin") * 6 * (m > 1 ? 1.f : m); });
    }
    g.project((int)p("cycles"));
    // Where the solver cannot keep up with the burning, a lone cell may run away: nothing here is faster than the pump by much.
    {
      const float top = pool ? 9.f : 1.35f * V0;
      g.each([&](int, int, int, size_t c) { for (Field *f : {&g.u, &g.v, &g.w}) (*f)[c] = std::max(-top, std::min(top, (*f)[c])); });
    }
    g.trace(dt);
    for (Field *f : {&T, &S, &F}) g.advect(*f, 0, f == &F ? p("softF") : p("softT"));
    g.advect(g.u, 1); g.advect(g.v, 2); g.advect(g.w, 3);
    t += dt; steps++;
    if (t + 1e-5f < next) continue;
    // ---- the picture
    g.walls();
    const float sg = p("sigma");
    g.each([&](int, int, int, size_t c) { float so = sg * S[c]; hot[c] = so + 0.9f * F[c]; ext[c] = so + 0.25f * F[c]; });
    L.prepare(ext, &T, &hot, p("fire"), p("albedo"));
    Shot pic(W, HH);
    const float cx = g.ox + d.nx * cell / 2;
    L.shoot(pic, cx, 0, d.nx * cell, d.nz * cell, ext, &T, nullptr, p("albedo"));
    char name[64]; snprintf(name, sizeof name, "/f%03d.raw", shot); FILE *f = fopen((out + name).c_str(), "wb");
    for (int q : {6, 7, 4, 8, 10, 11, 9}) fwrite(pic.c[q].data(), 4, pic.c[q].size(), f); // cover, fire, light from above, heat, motion x, motion down, height
    fclose(f);
    Glow G = glowSum(L, T);
    fprintf(meta, "{\"i\":%d,\"t\":%.4f,\"w\":%d,\"h\":%d,\"x0\":%.4f,\"sx\":%.4f,\"sz\":%.4f,\"power\":%.4f,\"at\":[%.3f,%.3f,%.3f],\"heat\":%.4f}\n", shot, t, W, HH, g.ox, d.nx * cell, d.nz * cell, G.power[ABOVE], G.x, G.y, G.z, G.heat); fflush(meta);
    if (shot % 10 == 0) fprintf(stderr, "picture %d at %.3f  fastest %.1f  power %.2f at %.2f  [%.0f s, %d steps]\n", shot, t, g.maxv, G.power[ABOVE], G.x, omp_get_wtime() - t0, steps);
    shot++;
  }
  fclose(meta);
}
