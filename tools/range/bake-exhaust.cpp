// What a rocket launcher throws out behind it, and what a great gun throws out at its mouth, computed as a real gas flow.
// Solver and picture taker are those of look-dev round 7 (branch claude/lookdev-r7, lookdev-r7/tools/bake: fluid.h, light.h,
// pack.py beside it). Everything runs toward +x; the page turns it (src/ui/look/fx/plumes.ts).
//
//   form=0   a tilted box of tubes: twelve jets strike the deck behind it, one after the other, and splash out along it
//   form=1   a rack of rails: twelve flat jets side by side, from one side to the other: a curtain
//   form=2   a silo: what the pit turns round comes out through a low wide mouth, and a little out of the wells
//   form=5   twelve open tubes on the wall: a slanting shield behind them throws the fire to both sides, along the top of the wall
//            and out over it, and what the rockets leave at the mouths rolls down in front; y = 0 is the ground outside
//   form=6   the same twelve, but a steep steel plate right behind them throws the fire back and almost straight up; y = 0 is the
//            top of the mount. 7 = what one shot pushes out of its tube. Both are seen from straight above (`-DFLAT`), so that
//            their height does not lean aside when the page turns them.
//   form=3   a short fat mortar: one ball of burning gas straight up, that rolls over
//   form=4   a long gun: one ball ahead of the mouth
//
//   g++ -O3 -march=native -ffast-math -fopenmp bake-exhaust.cpp -o exhaust
//   ./exhaust back form=0 cool=8 mix=0.9 sigma=1.5 dust=0.14 thin=1.6 fire=9 soot=0.02 expand=0.9
//   ./exhaust curtain form=1 cool=8 mix=1 sigma=1.6 dust=0.14 thin=1.5 fire=11 speed=33 soot=0.02 expand=0.9
//   ./exhaust pit form=2 cool=9 mix=1 sigma=1.5 dust=0.14 thin=1.6 fire=9 burn=12 soot=0.02
//   ./exhaust up form=3 cool=9 mix=0.8 sigma=2.2 thin=0.9 fire=6 swell=5 fuel=0.8 burn=9 soot=0.12 expand=0.6 speed=30 turb=34
//   ./exhaust ahead form=4 cool=9 mix=0.8 sigma=2.2 thin=0.9 fire=6 swell=5 fuel=0.9 burn=9 soot=0.12 expand=0.6 turb=34
//   ./exhaust shield form=5 cell=0.13 pic=300 mix=1 fire=12 soot=0.03 expand=0.9 end=5 speed=25 mouth=0 at=0.4 side=0.32 cool=8 burn=7 heat=3.5 sigma=2.5 thin=1.0 dust=0.2
//   sed 's/TILT = 80.f/TILT = 89.9f/' light.h > flat/light.h   (fluid.h beside it), g++ -Iflat ... -DFLAT -o exhaust-flat
//   ./exhaust-flat plate form=6 cell=0.07 pic=288 apart=0.15 at=-0.66 steep=82 far=1.7 high=4.2 fire=12 end=2.6 thin=1.6 dust=0 expand=0.5 burn=5 sigma=2.6 smoke=0.5 buoy=3 spin=0.6 mix=0.4 speed=22 cool=3 heat=4 soot=0.05 turb=24 steady=1 fuel=1.3 drag=1.6
//   ./exhaust-flat mouth form=7 cell=0.06 pic=256 fire=10 dust=0 end=1.3 buoy=2 swell=0 fuel=0.6 mix=0.9 cool=7 burn=9 heat=2.5 expand=0.05 sigma=2.8 wide=0.15 thin=0.6 soot=0.05 speed=46 side=0.3 turb=60 smoke=1.4 drag=2.4 spin=0.7
//   ... mouthb: the same with seed=5 speed=52 side=0.5 turb=70 drag=2.8
//   python3 thin.py shield few 0 5 0.03 0.25 && python3 pack.py few shield --pic=256 --aux=64 --q=58 --out=tools/range/baked/fire
//   python3 pack.py back back --pic=256 --aux=64 --q=54 --out=tools/range/baked/fire      (the same for the others)
//   python3 thin.py plate few 0 2.45 0.04 0.09 && python3 pack.py few plate --pic=256 --aux=64 --q=58    (mouth, mouthb: 0 1.3 0.03 0.12, --pic=192 --aux=48)
// The baked files are kept on the branch claude/weapons-fire-files, folder baked/.
#ifdef FLAT
#include "flat/light.h"
#else
#include "light.h"
#endif
#include <map>
#include <sys/stat.h>
static std::map<std::string, float> P = {
  {"mouth", 0.5f}, {"at", -0.5f}, {"side", 0.62f}, {"form", 0}, {"cell", 0.09f}, {"pic", 384}, {"seed", 1}, {"end", 5}, {"speed", 27}, {"turb", 16}, {"buoy", 5}, {"cool", 30}, {"mix", 0.55f}, {"thin", 0.55f},
  {"sigma", 2.6f}, {"fire", 7}, {"spin", 0.4f}, {"drag", 0.9f}, {"dust", 0.5f}, {"albedo", 0.6f}, {"swell", 5}, {"soot", 0.12f}, {"burn", 9}, {"heat", 3}, {"expand", 1.2f}, {"fuel", 1}, {"every", 1}, {"apart", 0.2f}, {"steep", 75}, {"smoke", 0.85f}, {"steady", 0.55f}, {"wide", 0.2f}, {"high", 4.5f}, {"far", 2.3f},
};
static float p(const char *k) { return P.at(k); }
int main(int argc, char **argv) {
  std::string out = argv[1];
  for (int i = 2; i < argc; i++) { std::string s = argv[i]; size_t e = s.find('='); if (e == std::string::npos || !P.count(s.substr(0, e))) { fprintf(stderr, "unknown value %s\n", argv[i]); return 1; } P[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  mkdir(out.c_str(), 0755);
  const int form = (int)p("form"); const bool shot1 = form == 3 || form == 4 || form == 7, plate = form == 6, mouth1 = form == 7;
  const float cell = p("cell"), SX = mouth1 ? 9.f : plate ? 8.f : shot1 ? 11.f : 13.6f, SY = mouth1 ? 4.5f : plate ? 7.f : shot1 ? 6.f : form == 5 ? 5.6f : 5.f, SZ = mouth1 ? 6.5f : plate ? 8.f : shot1 ? 9.f : form == 5 ? 19.f : 11.f;
  auto cells = [&](float s) { int n = (int)lroundf(s / cell); return (n + 7) / 8 * 8; };
  Gas g(cells(SX), cells(SY), cells(SZ), cell, form == 3 ? -SX / 2 : plate ? -5.4f : mouth1 ? -1.8f : -2.6f, -SZ / 2); const Dim &d = g.d;
  Field T(d.n), S(d.n), D(d.n), F(d.n), ext(d.n), hot(d.n), pale(d.n); const int seed = (int)p("seed") * 977;
  std::vector<float> at;
  if (shot1) { float s = 0.02f, k = 1 / 40.f; while (s < p("end")) { at.push_back(s); k = std::min(0.2f, k * 1.07f); s += k; } }
  else { float s = 0.03f; while (s < 2.5f) { at.push_back(s); s += s < 0.4f ? 1 / 24.f : 1 / 15.f; } float k = 1 / 14.f; while (s < p("end")) { at.push_back(s); k = std::min(0.22f, k * 1.14f); s += k; } }
  fprintf(stderr, "grid %d x %d x %d, %zu pictures\n", d.nx, d.ny, d.nz, at.size());
  Lighter L(g); FILE *meta = fopen((out + "/meta.jsonl").c_str(), "w"); float t = 0; size_t shot = 0; int steps = 0; double t0 = omp_get_wtime();
  while (shot < at.size()) {
    const float dt = std::min(std::min(1 / 50.f, 2.4f * cell / std::max(1.f, g.maxv)), at[shot] - t + 1e-6f), V0 = p("speed"); g.div.fill(0);
    // ---- the jets: each rocket pushes hard as it leaves and less as it is gone; together they never stop
    const float apart = p("apart"), over = 11.8f * apart; // when the last jet dies
    if (!shot1 && t < over + 0.26f) {
      const float n = std::min(11.f, floorf(t / apart)), ph = t - n * apart, up = smooth01(t / 0.05f) * (1 - smooth01((t - over) / 0.26f)), pul = up * (1.12f - 0.3f * smooth01(ph / apart)) * (0.9f + 0.2f * vnoise(t * 17, 0.5f, 0.5f, seed + 2));
      struct J { float x, y, z, r, rz, dx, dy, dz, k; }; J j[14]; int nj = 0;
      if (form == 0) { const float c = (int)n % 4, r = (int)n / 4; j[nj++] = {0, 1.75f + 0.12f * r, (c - 1.5f) * 0.3f, 0.3f, 0.3f, 0.72f, -0.69f, 0.06f * (c - 1.5f), 1}; j[nj++] = {0, 1.8f, 0, 0.34f, 0.6f, 0.72f, -0.69f, 0, 0.55f}; }
      if (form == 1) { const float a = (n + ph / apart - 5.5f) / 6; j[nj++] = {0, 1.55f, a * 0.92f, 0.24f, 0.32f, 0.97f, -0.24f, a * 0.16f, 1.1f}; j[nj++] = {0, 1.5f, a * 0.92f, 0.16f, 0.55f, 0.97f, -0.24f, a * 0.16f, 0.6f}; }
      if (form == 2) { j[nj++] = {0, 0.42f, 0, 0.26f, 0.95f, 0.985f, 0.1f, 0, 0.95f}; const float a = n * 0.5236f; j[nj++] = {-1.35f + 0.66f * cosf(a), 1.3f, 0.66f * sinf(a), 0.17f, 0.17f, 0, 1, 0, 0.32f}; }
      if (form == 5) {
        static const float COL[12] = {-1.5f, 1.5f, -0.5f, 0.5f, 1.5f, -1.5f, 0.5f, -0.5f, 1.5f, -1.5f, 0.5f, -0.5f};
        const float z = COL[(int)n] * 0.3f, side = p("side");
        for (int s = -1; s <= 1; s += 2) { const float own = 1 + 0.3f * s * COL[(int)n] / 1.5f; j[nj++] = {p("at"), 1.72f, s * 0.8f, 0.27f, 0.3f, side, 0.02f, s * sqrtf(1 - side * side), own}; j[nj++] = {p("at") + 0.2f, 1.66f, s * 1.0f, 0.22f, 0.3f, 0.3f, 0.0f, s * 0.95f, 0.55f * own}; }
        if (p("mouth") > 0) j[nj++] = {1.15f, 2.3f, z, 0.34f, 0.4f, 0.8f, -0.55f, z * 0.6f, p("mouth")};
      }
      if (plate) {
        // Each strikes the plate behind its own tube; from there it spreads along the steel and shoots up.
        static const float COL[12] = {-1.5f, 1.5f, -0.5f, 0.5f, 1.5f, -1.5f, 0.5f, -0.5f, 1.5f, -1.5f, 0.5f, -0.5f};
        const float z = COL[(int)n] * 0.3f, e = p("steep") * 0.0174533f, c = cosf(e), h = sinf(e);
        j[nj++] = {p("at"), 0.7f, z, 0.2f, 0.26f, -c, h, 0.12f * COL[(int)n], 1.1f};
        j[nj++] = {p("at") - 0.04f, 0.75f, 0, 0.16f, 0.58f, -c, h, 0, p("steady")};
      }
      g.each([&](int x, int y, int z, size_t c) {
        const float X = g.X(x), Y = g.Y(y), Z = g.Z(z);
        for (int i = 0; i < nj; i++) {
          const J &q = j[i]; const float a = X - q.x, b = Y - q.y, e = Z - q.z, l = a * q.dx + b * q.dy + e * q.dz; if (l < -0.32f || l > 0.12f) continue;
          const float ox = a - l * q.dx, oy = b - l * q.dy, oz = e - l * q.dz, rr = sqrtf((ox * ox + oy * oy) / (q.r * q.r) + oz * oz / (q.rz * q.rz)); if (rr > 1.25f) continue;
          const float k = smooth01((1.25f - rr) / 0.5f), v = V0 * pul * q.k * (0.7f + 0.6f * vnoise(Y * 9, Z * 9, t * 26, seed + 6 + i)); if (v < 0.5f) continue;
          g.u[c] += k * (v * q.dx - g.u[c]); g.v[c] += k * (v * q.dy - g.v[c]); g.w[c] += k * (v * (q.dz + 0.25f * oz) - g.w[c]);
          T[c] = std::max(T[c], k * (0.72f + 0.36f * q.k) * std::min(1.f, pul * 1.1f)); D[c] = std::max(D[c], p("smoke") * k * std::min(1.f, pul)); F[c] = std::max(F[c], p("fuel") * k * std::min(1.f, pul));
        }
      });
    }
    if (mouth1 && t < 0.2f) {
      // First the hard jet out of the tube, then what the rocket drags behind it; it opens like a bell as it leaves.
      const float k0 = t < 0.08f ? 1.f : 0.45f * (1 - smooth01((t - 0.08f) / 0.12f)), dx = 0.88f, dy = 0.475f;
      g.each([&](int x, int y, int z, size_t c) {
        const float X = g.X(x), Y = g.Y(y) - 1.5f, Z = g.Z(z), l = X * dx + Y * dy, oy = Y - l * dy, ox = X - l * dx, rr = sqrtf(ox * ox + oy * oy + Z * Z), R = p("wide"); if (l < -0.3f || l > 0.15f || rr > R * 1.25f) return;
        const float k = smooth01((1.25f - rr / R) / 0.5f) * smooth01(k0 * 3), v = p("speed") * k0 * (0.6f + 0.8f * vnoise(Y * 8, Z * 8, t * 40, seed + 5)), ou = p("side") * v / R; // aside
        g.u[c] += k * (v * dx + ou * ox - g.u[c]); g.v[c] += k * (v * dy + ou * oy - g.v[c]); g.w[c] += k * (ou * Z - g.w[c]);
        T[c] = std::max(T[c], 1.1f * k * std::min(1.f, 1.3f * k0)); D[c] = std::max(D[c], p("smoke") * k); F[c] = std::max(F[c], p("fuel") * k * k0); g.div[c] += p("swell") * 6 * k * k0;
      });
    }
    if (shot1 && !mouth1 && t < 0.1f) {
      const float k0 = 1 - 0.6f * t / 0.1f;
      g.each([&](int x, int y, int z, size_t c) {
        const float X = g.X(x), Y = g.Y(y) - (form == 3 ? 0.5f : 1.1f), Z = g.Z(z), l = form == 3 ? Y : X, r = form == 3 ? sqrtf(X * X + Z * Z) : sqrtf(Y * Y + Z * Z), R = form == 3 ? 0.62f : 0.3f; if (l < -0.4f || l > 0.25f || r > R * 1.2f) return;
        const float k = smooth01((1.2f - r / R) / 0.45f), v = (form == 3 ? 20.f : 38.f) * k0 * (0.5f + 1.0f * vnoise(X * 5, Y * 5 + Z * 6, t * 30, seed + 5)), ou = (form == 3 ? 0.5f : 0.32f) * v / R;
        if (form == 3) { g.v[c] += k * (v - g.v[c]); g.u[c] += k * (ou * X - g.u[c]); g.w[c] += k * (ou * Z - g.w[c]); } else { g.u[c] += k * (v - g.u[c]); g.v[c] += k * (ou * Y - g.v[c]); g.w[c] += k * (ou * Z - g.w[c]); }
        T[c] = std::max(T[c], 1.1f * k); D[c] = std::max(D[c], 0.9f * k); S[c] = std::max(S[c], 0.25f * k); F[c] = std::max(F[c], p("fuel") * k); g.div[c] += p("swell") * 6 * k;
      });
    }
    // the sides of the box: smoke that gets there thins out along a ragged line, or it would end as if it were cut off
    if (form == 5) g.each([&](int x, int, int z, size_t c) {
      const float X = g.X(x), Z = g.Z(z), a = SZ / 2 - fabsf(Z) - 2.4f * vnoise(X * 0.7f, Z * 0.7f, 0.5f, seed + 61); if (a > 2.2f) return;
      const float q = 1 - std::max(0.f, a) / 2.2f, k = expf(-7 * q * q * dt); S[c] *= k; D[c] *= k; T[c] *= k; F[c] *= k;
    });
    // Over the plate: the higher and the further back, the sooner it tears, along a ragged line.
    if (plate) g.each([&](int x, int y, int z, size_t c) {
      const float X = g.X(x), Y = g.Y(y), Z = g.Z(z), n = 1.1f * (vnoise(X * 1.3f, Z * 1.3f, Y * 0.8f - t * 2, seed + 61) - 0.5f);
      const float a = std::max(std::max((Y - p("high")) / 1.6f + n, (-X - p("far")) / 0.7f + n), (fabsf(Z) - 1.2f) / 0.8f + n); if (a <= 0) return;
      const float k = expf(-14 * std::min(1.f, a * a) * dt); S[c] *= k; D[c] *= k; T[c] *= k; F[c] *= k;
    });
    // what is left of the fuel burns on the way, faster where air has got to it
    { const float kb = p("burn"); g.each([&](int, int, int, size_t c) { const float f = F[c]; if (f < 1e-4f) return; const float b = f * std::min(0.5f, kb * dt * (1.3f - 0.9f * std::min(1.f, f)) * (0.3f + T[c])); F[c] = f - b; T[c] = std::min(1.1f, T[c] + b * p("heat")); S[c] += b * p("soot"); g.div[c] += p("expand") * b / dt; }); }
    { // ---- the hot gas swells for a moment, cools at its skin, thins out
      const float cool = p("cool"), mix = p("mix"), thin = p("thin") * (0.35f + 0.65f * smooth01((t - (shot1 ? 0.6f : 12 * apart)) / 1.2f));
      g.each([&](int, int, int, size_t c) { const float h = T[c]; if (h > 1e-5f) { const float n = h / powf(1 + 3 * cool * h * h * h * dt, 1 / 3.f) * (1 - mix * dt); g.div[c] += (h - n) / dt * (shot1 ? 1.6f : 0.5f); T[c] = n; S[c] += p("soot") * (h - n); } S[c] *= 1 - thin * dt; D[c] *= 1 - thin * dt; });
      const float B = p("buoy"), dr = expf(-p("drag") * dt);
#pragma omp parallel for schedule(static)
      for (int y = 2; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) { size_t c = d.id(x, y, z), b = c - d.sy; float h = 0.5f * (T[c] + T[b]); g.v[c] += dt * B * h / (0.35f + h) * 1.35f; }
      g.each([&](int, int, int, size_t c) { g.u[c] *= dr; g.v[c] *= dr; g.w[c] *= dr; });
      // where it sweeps over the deck and the ground it takes dust along
#pragma omp parallel for schedule(static)
      for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) { size_t c = d.id(x, 1, z), e = d.id(x, 3, z); float q = sqrtf(g.u[e] * g.u[e] + g.w[e] * g.w[e]), k = std::max(0.f, q - 3.f) * p("dust") * dt * (0.4f + 1.2f * vnoise(g.X(x) * 1.4f, g.Z(z) * 1.4f, 0.5f, seed + 77)); D[c] = std::min(1.3f, D[c] + k); D[c + d.sy] = std::min(1.3f, D[c + d.sy] + 0.6f * k); }
      const float tb = p("turb") * dt;
      g.each([&](int x, int y, int z, size_t c) {
        const float m = std::min(1.f, D[c] + T[c]); if (m < 0.03f) return; const float X = g.X(x), Y = g.Y(y), Z = g.Z(z), sp = std::min(3.f, 0.2f * (fabsf(g.u[c]) + fabsf(g.v[c]) + fabsf(g.w[c]))), k = tb * m * (0.3f + sp), q = 1.6f, tt = t * 2.2f;
        g.u[c] += k * (fbm(X * q, Y * q + tt, Z * q, seed + 201, 4) - 0.5f) * 4; g.w[c] += k * (fbm(X * q + 40, Y * q - tt, Z * q, seed + 202, 4) - 0.5f) * 4; g.v[c] += k * (fbm(X * q, Y * q + 30, Z * q + tt, seed + 203, 4) - 0.5f) * 4;
      });
      g.each([&](int x, int y, int z, size_t c) { float a = std::min(std::min(x, d.nx + 1 - x), std::min(z, d.nz + 1 - z)) * cell; a = std::min(a, (d.ny + 1 - y) * cell); if (a > 1.6f) return; float k = expf(-7 * (1 - a / 1.6f) * (1 - a / 1.6f) * dt); S[c] *= k; D[c] *= k; T[c] *= k; F[c] *= k; });
      const float sp = p("spin") * 6; g.confine(dt, [&](size_t c) { float m = T[c] + S[c] + D[c]; return sp * (m > 1 ? 1.f : m); });
    }
    g.project(3);
    { const float top = 1.6f * V0; g.each([&](int, int, int, size_t c) { for (Field *f : {&g.u, &g.v, &g.w}) (*f)[c] = std::max(-top, std::min(top, (*f)[c])); }); }
    g.trace(dt); for (Field *f : {&T, &S, &D, &F}) g.advect(*f, 0, 0.9f); g.advect(g.u, 1); g.advect(g.v, 2); g.advect(g.w, 3); t += dt; steps++;
    if (t + 1e-5f < at[shot]) continue;
    g.walls();
    // smoke that thinned out ends as a haze: only what is thick enough covers
    const float sg = p("sigma"); g.each([&](int, int, int, size_t c) { const float D1 = D[c] * smooth01((D[c] - 0.015f) / 0.12f), a = sg * D1, b = 5 * S[c]; ext[c] = a + b; pale[c] = a; hot[c] = a + b + 0.8f * F[c]; });
    L.prepare(ext, &T, &hot, p("fire"), p("albedo"));
    float x0 = 1e9f, x1 = -1e9f, v0 = 1e9f, v1 = -1e9f;
    for (int y = 1; y <= d.ny; y += 2) for (int z = 1; z <= d.nz; z += 2) for (int x = 1; x <= d.nx; x += 2) if (ext[d.id(x, y, z)] > 0.05f) { float V = g.Z(z) * SIN_T - g.Y(y) * COS_T; x0 = std::min(x0, g.X(x)); x1 = std::max(x1, g.X(x)); v0 = std::min(v0, V); v1 = std::max(v1, V); }
    if (x1 < x0) { x0 = v0 = -1; x1 = v1 = 1; }
    const float size = std::max(std::max(x1 - x0, v1 - v0) + 0.8f, 2.5f), cx = (x0 + x1) / 2, cv = (v0 + v1) / 2; const int N = (int)p("pic"); Shot pic(N, N);
    L.shoot(pic, cx, cv, size, size, ext, &T, &pale, p("albedo"));
    char name[64]; snprintf(name, sizeof name, "/f%03zu.raw", shot); FILE *f = fopen((out + name).c_str(), "wb"); for (auto &q : pic.c) fwrite(q.data(), 4, q.size(), f); fclose(f);
    Glow G1 = glowSum(L, T);
    fprintf(meta, "{\"i\":%zu,\"t\":%.4f,\"n\":%d,\"cx\":%.4f,\"cv\":%.4f,\"size\":%.4f,\"power\":[%.3f,%.3f,%.3f,%.3f,%.3f,%.3f],\"at\":[%.3f,%.3f,%.3f],\"heat\":%.4f}\n", shot, at[shot], N, cx, cv, size, G1.power[0], G1.power[1], G1.power[2], G1.power[3], G1.power[4], G1.power[5], G1.x, G1.y, G1.z, G1.heat); fflush(meta);
    if (shot % 10 == 0) fprintf(stderr, "picture %zu/%zu at %.3f  window %.1f  power %.1f  fastest %.1f [%.0f s, %d steps]\n", shot + 1, at.size(), t, size, G1.power[ABOVE], g.maxv, omp_get_wtime() - t0, steps);
    shot++;
  }
  fclose(meta);
}
