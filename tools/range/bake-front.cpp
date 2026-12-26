// The two dust fronts of the ten seconds (look-dev round 7), blown against the real outline of the base. The base is a
// wall without an upper end (pillar.h): the dust runs into it, piles up and slides along it, never over it.
//   near   the blast's wind tears dust off the ground all round and drives it outward as a rolling wall that slows
//          down, reaches the west side of the base and spreads along it
//   far    the late shock front of the far flash: a wall of dust with a leading face. It arrives along a line, picks up
//          the smoke that still hangs west of the base (blast.cpp hands it over) and parts around the base
//
// usage: front <near|far> <base.txt> <out folder> [hand.bin] [name=value ...]      times in the output: seconds of the script
// Here: near.cpp's front alone, for any place of the blast and of the wind (mx, mz = the wall's own middle; bx, bz = the blast). The bake
// `front` (base.txt = nine by nine tiles, walls 1.32 high; then pack.py <raw> front --dust --q=50):
//   front near base.txt <raw> cell=0.14 pic=640 mx=4.5 mz=-10 bx=0 bz=0 r0=4.5 r1=14 slow=2.3 turb=40 big=1.5 sigma=2.6 pick=14 drag=1.2 rough=1.2 thin=0.4 end=7
//   the bake `dustfront`, the same for the rockets: thin.py <raw> few 1.4 7 0.12 0.3 and pack.py few dustfront --dust --pic=384 --q=50
#include "pillar.h"
#include <map>
#include <string>
#include <sys/stat.h>

static std::map<std::string, float> P = {
  {"cell", 0.15f}, {"pic", 640}, {"cycles", 4}, {"seed", 1}, {"from", 0}, {"end", 0}, {"gap", 0}, {"frames", 0},
  {"wind", 22}, {"hold", 0.28f}, {"rate", 14}, {"low", 0.55f}, {"pick", 5.0f}, {"least", 3.0f}, {"deck", 0.25f}, {"drag", 0.8f},
  {"turb", 14}, {"spin", 0.35f}, {"sigma", 1.6f}, {"thin", 0.35f}, {"fall", 0.5f}, {"tall", 3.0f}, {"cap", 1.5f}, {"rough", 1}, {"kick", 34}, {"fine", 1.4f}, {"ahead", 0.22f}, {"tail", 2.4f}, {"rest", 0.08f}, {"loose", 0.45f}, {"big", 0.6f}, {"lee", 0.22f},
  {"mx", 0}, {"mz", 0}, {"bx", -9.5f}, {"bz", 10.5f}, {"r0", 3}, {"r1", 12}, {"slow", 2.7f}, {"handAt", 6.35f}, {"handSpeed", 0.6f}, {"sootThin", 1.2f}, {"sootAway", 2.0f},
};
static float p(const char *k) { return P.at(k); }

int main(int argc, char **argv) {
  const bool far = std::string(argv[1]) == "far"; std::string out = argv[3];
  if (far) { P["from"] = 5.75f; P["end"] = 9.9f; P["gap"] = 0.115f; P["cell"] = 0.2f; P["pic"] = 1024; }
  else { P["from"] = 1.42f; P["end"] = 5.2f; P["gap"] = 0.05f; }
  std::string hand; for (int i = 4; i < argc; i++) { std::string s = argv[i]; size_t e = s.find('='); if (i == 4 && e == std::string::npos) { hand = s; continue; } if (e == std::string::npos || !P.count(s.substr(0, e))) { fprintf(stderr, "unknown value %s\n", argv[i]); return 1; } P[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  mkdir(out.c_str(), 0755);
  // ---- the script (src/core/blast.js holds the same numbers)
  const float IGN = 1.4f, BX = p("bx"), BZ = p("bz"), AZ = -2.62f, FX = -cosf(AZ), FZ = -sinf(AZ), AT = 7.0f, SPEED = 24, CX = 0, CZ = 1;
  // ---- the box of air, in map tiles
  const float cell = p("cell"), x0 = far ? -34.f : BX - 20, x1 = far ? 58.f : BX + 20, z0 = far ? -19.f : BZ - 19.5f, z1 = far ? 36.f : BZ + 19.5f, top = far ? 16.f : 5.6f;
  auto cells = [&](float s) { int n = (int)lroundf(s / cell); return (n + 15) / 16 * 16; };
  Gas g(cells(x1 - x0), cells(top), cells(z1 - z0), cell, x0, z0);
  const Dim &d = g.d;
  Field D(d.n), S(far && !hand.empty() ? d.n : 0), ext(d.n), pale(d.n);
  // ---- the base
  Pillar base(argv[2], g, p("mx"), p("mz"), 40);
  base.solidify(g);
  const int seed = (int)p("seed") * 991;
  const float asp = far ? 9.f / 16.f : 1.f; const int PW = (int)p("pic"), PH = (int)lroundf(PW * asp);
  const float sw = far ? 91.f : 39.f, sh = sw * asp, cx = far ? 12.f : BX, cv = (far ? 8.5f : BZ) * SIN_T - 1.0f * COS_T;
  std::vector<float> at;
  // closest together while the front crosses the picture
  if (far) for (float t = p("from"); t < p("end"); t += p("gap") * (t < 6.1f ? 1.f : t < 8.6f ? 0.7f : 1.3f)) at.push_back(t);
  else { float step = p("gap"); for (float t = p("from"); t < p("end"); t += step, step = std::min(0.3f, step * 1.1f)) at.push_back(t); }
  if (p("frames") > 0) at.resize(std::min(at.size(), (size_t)p("frames")));
  fprintf(stderr, "grid %d x %d x %d, %zu pictures of %d x %d\n", d.nx, d.ny, d.nz, at.size(), PW, PH);
  const float p_fine = p("fine");
  const float p_rough = p("rough");
  // ---- the wind, worked out once on the map: when the front comes by each place, which way it blows there, how hard
  const int mx = d.nx + 2, mz = d.nz + 2; std::vector<float> when((size_t)mx * mz, 1e9f), dirX(when.size(), 0.f), dirZ(when.size(), 0.f), power(when.size(), 0.f);
  {
    std::vector<uint8_t> in(when.size()); for (int z = 0; z < mz; z++) for (int x = 0; x < mx; x++) in[(size_t)z * mx + x] = base.far[(size_t)z * mx + x] < 0.05f;
    if (far) {
      // the front itself: a line that bends round the corners of the base (shortest way round, by sweeping)
      auto line = [&](int x, int z) { return AT + ((g.X(x) - CX) * FX + (g.Z(z) - CZ) * FZ) / SPEED; };
      for (int z = 0; z < mz; z++) when[(size_t)z * mx] = line(0, z);
      for (int x = 0; x < mx; x++) when[x] = line(x, 0);
      const float step = cell / SPEED;
      for (int it = 0; it < 12; it++) {
        const bool rx = it & 1, rz = it & 2;
        for (int j = 1; j < mz; j++) for (int i = 1; i < mx; i++) {
          int x = rx ? mx - i : i, z = rz ? mz - j : j; size_t c = (size_t)z * mx + x; if (in[c]) continue;
          float a = std::min(when[c - 1], x + 1 < mx ? when[c + 1] : 1e9f), b = std::min(when[c - mx], z + 1 < mz ? when[c + mx] : 1e9f);
          float v = fabsf(a - b) >= step ? std::min(a, b) + step : 0.5f * (a + b + sqrtf(2 * step * step - (a - b) * (a - b)));
          when[c] = std::min(when[c], v);
        }
      }
      // the way it blows: the air that streams past a solid base (a potential flow)
      std::vector<double> f(when.size()); for (int z = 0; z < mz; z++) for (int x = 0; x < mx; x++) f[(size_t)z * mx + x] = x * FX + z * FZ;
      for (int it = 0; it < 3000; it++) for (int odd = 0; odd < 2; odd++)
#pragma omp parallel for schedule(static)
        for (int z = 1; z < mz - 1; z++) for (int x = 1 + ((z + odd) & 1); x < mx - 1; x += 2) {
          size_t c = (size_t)z * mx + x; if (in[c]) continue;
          double q = 0; int n = 0; for (long o : {1L, -1L, (long)mx, -(long)mx}) if (!in[c + o]) { q += f[c + o]; n++; }
          if (n) f[c] += 1.9 * (q / n - f[c]);
        }
      for (int z = 1; z < mz - 1; z++) for (int x = 1; x < mx - 1; x++) {
        size_t c = (size_t)z * mx + x; if (in[c]) continue;
        auto slope = [&](long o) { return in[c + o] ? (in[c - o] ? 0.f : 0.5f * (float)(f[c] - f[c - o])) : in[c - o] ? 0.5f * (float)(f[c + o] - f[c]) : 0.5f * (float)(f[c + o] - f[c - o]); };
        float u = slope(1), w = slope(mx), q = sqrtf(u * u + w * w), late = when[c] - line(x, z); // behind the base it arrives late and weak
        float cut = q > 1.5f ? 1.5f / q : 1.f; dirX[c] = u * cut; dirZ[c] = w * cut; power[c] = expf(-std::max(0.f, late) / p("lee"));
        float X = g.X(x), Z = g.Z(z);
        when[c] += p_rough * ((fbm(X * 0.13f, Z * 0.13f, 7, seed + 5, 2) - 0.5f) * 9 + (fbm(X * 0.4f, Z * 0.4f, 9, seed + 6, 3) - 0.5f) * 4.5f) / SPEED;
      }
    } else for (int z = 0; z < mz; z++) for (int x = 0; x < mx; x++) {
      // the dust ring falls behind the pressure wave: it starts at the rim of the fireball and slows down
      size_t c = (size_t)z * mx + x; float X = g.X(x), Z = g.Z(z), a = X - BX, b = Z - BZ, r = sqrtf(a * a + b * b) + 1e-3f; dirX[c] = a / r; dirZ[c] = b / r;
      const float R0 = p("r0"), R1 = p("r1"), K = p("slow"); float R = r + p_rough * ((fbm(dirX[c] * 1.7f + 5, dirZ[c] * 1.7f, 3, seed + 5, 3) - 0.5f) * 5.f + (fbm(X * 0.6f, Z * 0.6f, 9, seed + 6, 2) - 0.5f) * 2.2f);
      float left = 1 - (R - R0) / R1; if (left < 0.02f) continue;
      when[c] = IGN - logf(std::min(1.f, left)) / K; power[c] = std::min(1.f, R1 * K * std::min(1.f, left) / p("wind")) * smooth01((r - 2.f) / 2.f) * (0.45f + 1.1f * smooth01((fbm(dirX[c] * 1.3f + 9, dirZ[c] * 1.3f, r * 0.05f, seed + 9, 2) - 0.25f) * 2.f));
      for (float q = 0.02f; q < 1; q += 0.02f) { int i = (int)((BX + a * q - x0) / cell) + 1, j = (int)((BZ + b * q - z0) / cell) + 1; if (i > 0 && j > 0 && i < mx && j < mz && in[(size_t)j * mx + i]) { power[c] = 0; break; } }
    }
  }
  Lighter L(g);
  FILE *meta = fopen((out + "/meta.jsonl").c_str(), "w");
  float t = far ? 5.2f : IGN;
  bool handed = hand.empty();
  // the smoke that still hangs there: read from the blast's own grid, set down on this one
  auto takeOver = [&]() {
    FILE *f = fopen(hand.c_str(), "rb"); int n[3]; float o[4]; if (!f || fread(n, 4, 3, f) != 3 || fread(o, 4, 4, f) != 4) { fprintf(stderr, "cannot read %s\n", hand.c_str()); exit(1); }
    Dim e(n[0], n[1], n[2]); Field q[5]; for (auto &v : q) { v.alloc(e.n); if (fread(v.d, 4, e.n, f) != e.n) exit(1); } fclose(f);
    const int ss = std::max(1, (int)lroundf(cell / o[0]));
    g.each([&](int x, int y, int z, size_t c) {
      float v[5] = {0};
      for (int a = 0; a < ss; a++) for (int b = 0; b < ss; b++) for (int k = 0; k < ss; k++) {
        float X = (g.X(x) + ((a + 0.5f) / ss - 0.5f) * cell - BX - o[1]) / o[0] + 0.5f, Y = (g.Y(y) + ((b + 0.5f) / ss - 0.5f) * cell) / o[0] + 0.5f, Z = (g.Z(z) + ((k + 0.5f) / ss - 0.5f) * cell - BZ - o[2]) / o[0] + 0.5f;
        if (X < 1 || Y < 1 || Z < 1 || X > e.nx || Y > e.ny || Z > e.nz) continue;
        for (int i = 0; i < 5; i++) v[i] += Gas::tri(q[i].d, e, X, Y, Z);
      }
      const float m = 1.f / (ss * ss * ss), mv = m * p("handSpeed"); if (g.solid[c]) return;
      S[c] = m * (v[0] + 0.1f * v[1]); // its own dust has gone dark with it
      g.u[c] += v[2] * mv; g.v[c] += v[3] * mv; g.w[c] += v[4] * mv;
    });
    handed = true; fprintf(stderr, "took over the smoke at %.3f\n", t);
  };
  size_t shot = 0; double t0 = omp_get_wtime(); int steps = 0;
  while (shot < at.size()) {
    const float dt = std::min(std::min(1 / 50.f, 2.8f * cell / std::max(1.f, g.maxv)), at[shot] - t + 1e-6f);
    // the unevenness of a front travels with it: billows, not streaks drawn along the wind
    const float rideX = far ? 21 * FX * t : 0, rideZ = far ? 21 * FZ * t : 0;
    // ---- the wind behind the front: strong near the ground first, then the air coasts on and slows down
    const float U0 = p("wind"), hold = p("hold"), rate = p("rate"), tall = p("tall"), low = p("low");
#pragma omp parallel for schedule(static)
    for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
      const size_t m = (size_t)z * mx + x; const float X = g.X(x), Z = g.Z(z), s = t - when[m], k = power[m], dx = dirX[m], dz = dirZ[m]; if (s <= 0 || s > hold * 3 || k < 0.01f) continue;
      float push = 1 - expf(-rate * dt * expf(-s / hold)), gust = U0 * k * (0.85f + 0.3f * fbm((X - rideX) * 0.4f, (Z - rideZ) * 0.4f, t * 1.5f, seed + 31, 3));
      for (int y = 1; y <= d.ny; y++) {
        size_t c = d.id(x, y, z); if (g.solid[c]) continue; float Y = g.Y(y), w = far ? low + (1 - low) * smooth01(Y / tall) : expf(-Y / tall * 1.2f);
        g.u[c] += (gust * dx * w - g.u[c]) * push * w; g.w[c] += (gust * dz * w - g.w[c]) * push * w;
        if (s < 0.12f && Y < 1.8f) g.v[c] += dt * p("kick") * k * (1 - Y / 1.8f) * (0.3f + 1.9f * powf(vnoise((X - rideX) * 0.7f, (Z - rideZ) * 0.7f, t * 4, seed + 8), 1.5f)); // the front kicks the ground up
      }
      // dust leaves the ground at the foot of the front, a little more here than there; behind it the ground is swept bare
      size_t e = d.id(x, 2, z); if (g.solid[e]) continue; float q = sqrtf(g.u[e] * g.u[e] + g.w[e] * g.w[e]), ln = p("loose");
      float loose = (1 - ln + 2 * ln * smooth01((fbm((X - rideX) * 0.45f, (Z - rideZ) * 0.45f, 3 + t, seed + 77, 3) - 0.3f) * 2.5f)) * expf(-s / p("ahead")) + 0.04f * expf(-s / 0.8f);
      float a = std::max(0.f, q - p("least")) * 0.05f * p("pick") * dt * loose * k;
      for (int y = 1; y <= 3; y++) { size_t c = d.id(x, y, z); D[c] = std::min(p("cap"), D[c] + a * (y == 3 ? 0.5f : 1.f)); }
    }
    {
      const float dr = expf(-p("drag") * dt), th = expf(-p("thin") * dt), soThin = p("sootThin") * smooth01((t - 6.9f) / 0.8f), soAway = p("sootAway"), fl = p("fall"), tb = p("turb") * dt, rest = p("rest");
      g.each([&](int x, int y, int z, size_t c) {
        // still air above and around the box: without it the open edges feed on their own inflow
        const float top3 = std::max(0.f, 1 - (d.ny - y + 0.5f) * cell / (far ? 3.f : 1.2f)), rim = std::max(0.f, 1 - std::min(std::min(x, d.nx + 1 - x), std::min(z, d.nz + 1 - z)) * cell / 3.f), hush = dr * expf(-dt * (14 * top3 * top3 + 2 * rim * rim));
        g.u[c] *= hush; g.v[c] *= hush; g.w[c] *= hush; D[c] *= th; g.v[c] -= dt * fl * D[c];
        if (far && D[c] > rest) { float q = t - when[(size_t)z * mx + x] - 0.12f; if (q > 0) D[c] = rest + (D[c] - rest) * expf(-p("tail") * dt * smooth01(q / 0.3f)); } // what the front lets go of falls out behind it
        const float soot = S.n ? S[c] : 0.f;
        if (soot > 0) { const float rx = g.X(x) - BX, rz = g.Z(z) - BZ; S[c] *= expf(-dt * (soThin + soAway * smooth01((sqrtf(rx * rx + rz * rz) - 9.f) / 4.f))); } // it goes to pieces when the wind has it, faster the farther it is blown from where the blast was
        float m = std::min(1.f, D[c] * 2 + soot * 1.5f); if (m < 0.03f) return;
        float X = g.X(x) - rideX, Y = g.Y(y), Z = g.Z(z) - rideZ, sp2 = std::min(3.f, 0.22f * (fabsf(g.u[c]) + fabsf(g.v[c]) + fabsf(g.w[c])));
        float k = tb * m * (0.4f + 2 * sp2) * expf(-0.3f * sp2 * sp2), q = p_fine, tt = t * 1.4f, b2 = p("big"), Q = 0.45f;
        g.u[c] += k * (fbm(X * q, Y * q + tt, Z * q, seed + 201, 3) - 0.5f) * 4; g.w[c] += k * (fbm(X * q + 40, Y * q - tt, Z * q, seed + 202, 3) - 0.5f) * 4; g.v[c] += k * (fbm(X * q, Y * q + 30, Z * q + tt, seed + 203, 3) - 0.47f) * 4;
        k *= b2; g.u[c] += k * (fbm(X * Q, Y * Q + tt, Z * Q, seed + 211, 2) - 0.5f) * 4; g.w[c] += k * (fbm(X * Q + 40, Y * Q - tt, Z * Q, seed + 212, 2) - 0.5f) * 4; g.v[c] += k * (fbm(X * Q, Y * Q + 30, Z * Q + tt, seed + 213, 2) - 0.45f) * 5;
      });
      const float sp = p("spin") * 6; g.confine(dt, [&](size_t c) { float m = 2 * D[c] + (S.n ? S[c] : 0.f); return sp * (m > 1 ? 1.f : m); });
    }
    if (far) // the wind brings dust along from beyond the rim of the box
      for (int y = 1; y <= 10 && y <= d.ny; y++) { for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= 4; x++) { float s = t - when[(size_t)z * mx + x]; if (s > 0) D[d.id(x, y, z)] = 0.5f * expf(-s / 0.35f) * fbm(g.X(x) - t * 9, g.Z(z) * 0.6f, y * 0.4f, seed + 40, 3) * (1 - y / 11.f); }
        for (int z = 1; z <= 4; z++) for (int x = 1; x <= d.nx; x++) { float s = t - when[(size_t)z * mx + x]; if (s > 0) D[d.id(x, y, z)] = 0.5f * expf(-s / 0.35f) * fbm(g.X(x) * 0.6f, t * 9, y * 0.4f, seed + 41, 3) * (1 - y / 11.f); } }
    g.div.fill(0);
    const float left = g.project((int)p("cycles"));
    g.trace(dt);
    g.advect(D, 0); if (S.n) g.advect(S, 0); g.advect(g.u, 1); g.advect(g.v, 2); g.advect(g.w, 3);
    t += dt; steps++;
    if (steps % 20 == 0) fprintf(stderr, "t %.3f  dt %.4f  fastest %.1f  left %.1f  [%.0f s, %d steps]\n", t, dt, g.maxv, left, omp_get_wtime() - t0, steps);
    if (!handed && t >= p("handAt") - 0.01f) takeOver();
    if (t + 1e-5f < at[shot]) continue;
    g.walls();
    const float sg = p("sigma");
    g.each([&](int x, int y, int z, size_t c) { // the picture's rim fades to nothing, and nothing hangs over the base
      if (g.solid[c]) { ext[c] = pale[c] = 0; return; }
      float a = std::min(std::min(g.X(x) - x0, x1 - g.X(x)), std::min(g.Z(z) - z0, z1 - g.Z(z))), k = smooth01((a - 0.5f) / 2.f) * base.clear(g, x, y, z, t);
      pale[c] = k * sg * D[c]; ext[c] = pale[c] + (S.n ? k * heavySoot(S[c], 0, 1) : 0.f); });
    L.prepare(ext, nullptr, nullptr, 0, 0.3f);
    Shot pic(PW, PH);
    L.shoot(pic, cx, cv, sw, sh, ext, nullptr, &pale, 0.3f);
    // close behind the far front what moves on the picture is the front itself, faster than the dust in it
    if (far)
#pragma omp parallel for schedule(static)
      for (int y = 0; y < PH; y++) for (int x = 0; x < PW; x++) { size_t c = (size_t)y * PW + x; float X = cx + ((x + 0.5f) / PW - 0.5f) * sw, V = cv + ((y + 0.5f) / PH - 0.5f) * sh, s, w; int i = (int)((X - x0) / cell) + 1, j = (int)((V / SIN_T - z0) / cell) + 1; if (i < 1 || j < 1 || i >= mx - 1 || j >= mz - 1) continue; size_t m = (size_t)j * mx + i; s = t - when[m]; w = (s > 0 ? expf(-s / 0.16f) : smooth01(1 + s / 0.1f)) * power[m]; pic.c[10][c] += (SPEED * FX - pic.c[10][c]) * w; pic.c[11][c] += (SPEED * FZ * SIN_T - pic.c[11][c]) * w; }
    char name[64]; snprintf(name, sizeof name, "/f%03zu.raw", shot); FILE *f = fopen((out + name).c_str(), "wb");
    for (auto &q : pic.c) fwrite(q.data(), 4, q.size(), f);
    fclose(f);
    fprintf(meta, "{\"i\":%zu,\"t\":%.4f,\"n\":%d,\"m\":%d,\"cx\":%.4f,\"cv\":%.4f,\"size\":%.4f}\n", shot, at[shot], PW, PH, cx, cv, sw); fflush(meta);
    shot++;
  }
  fprintf(stderr, "finished  [%.0f s, %d steps]\n", omp_get_wtime() - t0, steps);
  fclose(meta);
}
