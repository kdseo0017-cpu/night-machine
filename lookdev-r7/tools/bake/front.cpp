// The two dust fronts of the ten seconds (look-dev round 7), blown over the real outline of the base:
//   near   the pressure wave of the blast tears dust off the ground all round and drives it outward as a rolling
//          wall; it runs into the west side of the base, climbs it and spills over
//   far    the late shock front of the far flash: a wind that arrives along a line, lifts the ground as it goes and
//          crosses the base from the upper left to the lower right
//
// usage: front <near|far> <base.txt> <out folder> [name=value ...]      times in the output: seconds of the script
#include "light.h"
#include <map>
#include <string>
#include <sys/stat.h>

static std::map<std::string, float> P = {
  {"cell", 0.15f}, {"pic", 640}, {"cycles", 4}, {"seed", 1}, {"from", 0}, {"end", 0}, {"gap", 0}, {"frames", 0},
  {"wind", 24}, {"hold", 0.28f}, {"rate", 14}, {"low", 0.55f}, {"pick", 5.0f}, {"least", 3.0f}, {"deck", 0.25f}, {"drag", 0.8f},
  {"turb", 14}, {"spin", 0.35f}, {"sigma", 1.6f}, {"thin", 0.35f}, {"fall", 0.5f}, {"tall", 3.0f}, {"cap", 1.5f}, {"rough", 1}, {"kick", 34}, {"fine", 1.4f}, {"ahead", 0.22f},
};
static float p(const char *k) { return P.at(k); }

int main(int argc, char **argv) {
  const bool far = std::string(argv[1]) == "far"; std::string out = argv[3];
  if (far) { P["from"] = 5.75f; P["end"] = 9.9f; P["gap"] = 0.115f; P["cell"] = 0.2f; P["pic"] = 1024; }
  else { P["from"] = 1.42f; P["end"] = 5.2f; P["gap"] = 0.05f; }
  for (int i = 4; i < argc; i++) { std::string s = argv[i]; size_t e = s.find('='); if (e == std::string::npos || !P.count(s.substr(0, e))) { fprintf(stderr, "unknown value %s\n", argv[i]); return 1; } P[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  mkdir(out.c_str(), 0755);
  // ---- the script (src/core/blast.js holds the same numbers)
  const float IGN = 1.4f, BX = -9.5f, BZ = 10.5f, AZ = -2.62f, FX = -cosf(AZ), FZ = -sinf(AZ), AT = 7.0f, SPEED = 24, CX = 0, CZ = 1;
  auto ring = [&](float s) { return s <= 0 ? 0.f : 4.5f + 27 * s + 7 * (1 - expf(-s * 9)); };
  // ---- the box of air, in map tiles
  const float cell = p("cell"), x0 = far ? -34.f : BX - 20, x1 = far ? 58.f : BX + 20, z0 = far ? -19.f : BZ - 19.5f, z1 = far ? 36.f : BZ + 19.5f, top = far ? 6.4f : 5.6f;
  auto cells = [&](float s) { int n = (int)lroundf(s / cell); return (n + 15) / 16 * 16; };
  Gas g(cells(x1 - x0), cells(top), cells(z1 - z0), cell, x0, z0);
  const Dim &d = g.d;
  Field D(d.n), C(d.n), ext(d.n);
  // ---- the base
  int bw, bh; FILE *bf = fopen(argv[2], "r"); if (!bf || fscanf(bf, "%d %d", &bw, &bh) != 2) return 1;
  std::vector<float> tile(bw * bh); for (auto &v : tile) if (fscanf(bf, "%f", &v) != 1) return 1; fclose(bf);
  auto ground = [&](float X, float Z) { int i = (int)floorf(X), j = (int)floorf(Z); return i < 0 || j < 0 || i >= bw || j >= bh ? 0.f : tile[j * bw + i]; };
  g.solid.assign(d.n, 0);
  std::vector<int> foot((size_t)(d.nx + 2) * (d.nz + 2), 1); // the lowest open cell of each column
  for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) { float h = ground(g.X(x), g.Z(z)); int y = 1; while (y < d.ny && g.Y(y) < h) { g.solid[d.id(x, y, z)] = 1; y++; } foot[z * (d.nx + 2) + x] = y; }
  g.mg.setMask(g.solid);
  const int seed = (int)p("seed") * 991;
  const float asp = far ? 9.f / 16.f : 1.f; const int PW = (int)p("pic"), PH = (int)lroundf(PW * asp);
  const float sw = far ? 91.f : 39.f, sh = sw * asp, cx = far ? 12.f : BX, cv = (far ? 8.5f : BZ) * SIN_T - 1.0f * COS_T;
  std::vector<float> at;
  if (far) for (float t = p("from"); t < p("end"); t += p("gap")) at.push_back(t);
  else { float step = p("gap"); for (float t = p("from"); t < p("end"); t += step, step = std::min(0.3f, step * 1.1f)) at.push_back(t); }
  if (p("frames") > 0) at.resize(std::min(at.size(), (size_t)p("frames")));
  fprintf(stderr, "grid %d x %d x %d, %zu pictures of %d x %d\n", d.nx, d.ny, d.nz, at.size(), PW, PH);
  const float p_fine = p("fine");
  const float p_rough = p("rough");
  // seconds since the front came by, and which way it blows
  auto since = [&](float X, float Z, float t, float &dx, float &dz, float &k) {
    if (far) { dx = FX; dz = FZ; k = 1; float j = p_rough * ((fbm(X * 0.16f, Z * 0.16f, 7, seed + 5, 2) - 0.5f) * 9 + (fbm(X * 0.6f, Z * 0.6f, 9, seed + 6, 3) - 0.5f) * 3.4f); return t - AT - ((X - CX) * FX + (Z - CZ) * FZ + j) / SPEED; }
    float a = X - BX, b = Z - BZ, r = sqrtf(a * a + b * b) + 1e-3f; dx = a / r; dz = b / r;
    k = std::min(1.15f, powf(6.5f / std::max(r, 3.f), 1.15f)) * smooth01((r - 2.5f) / 2.5f) * smooth01((19.f - r) / 4.f);
    r += p_rough * ((fbm(dx * 1.7f + 5, dz * 1.7f, 3, seed + 5, 3) - 0.5f) * 5.5f + (fbm(X * 0.7f, Z * 0.7f, 9, seed + 6, 2) - 0.5f) * 2.5f); float s = t - IGN, lo = 0, hi = 2; for (int i = 0; i < 12; i++) { float m = (lo + hi) / 2; if (ring(m) < r) lo = m; else hi = m; } return s - hi;
  };
  Lighter L(g);
  FILE *meta = fopen((out + "/meta.jsonl").c_str(), "w");
  float t = far ? 5.2f : IGN; size_t shot = 0; double t0 = omp_get_wtime(); int steps = 0;
  while (shot < at.size()) {
    const float dt = std::min(std::min(1 / 50.f, 2.8f * cell / std::max(1.f, g.maxv)), at[shot] - t + 1e-6f);
    // ---- the wind behind the front: strong near the ground first, then the air coasts on and slows down
    const float U0 = p("wind"), hold = p("hold"), rate = p("rate"), tall = p("tall"), low = p("low");
#pragma omp parallel for schedule(static)
    for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
      float dx, dz, k, X = g.X(x), Z = g.Z(z), s = since(X, Z, t, dx, dz, k); if (s <= 0 || s > hold * 3 || k < 0.01f) continue;
      float push = 1 - expf(-rate * dt * expf(-s / hold)); int fy = foot[z * (d.nx + 2) + x];
      float gust = U0 * k * (0.72f + 0.56f * fbm(X * 0.55f, Z * 0.55f, t * 1.5f, seed + 31, 3));
      for (int y = fy; y <= d.ny; y++) {
        size_t c = d.id(x, y, z); float Y = g.Y(y), w = far ? low + (1 - low) * smooth01(Y / tall) : expf(-Y / tall * 1.6f);
        g.u[c] += (gust * dx * w - g.u[c]) * push * w; g.w[c] += (gust * dz * w - g.w[c]) * push * w;
        if (s < 0.12f && Y < 1.8f) g.v[c] += dt * p("kick") * k * (1 - Y / 1.8f) * (0.2f + 2.2f * powf(vnoise(X * 0.9f, Z * 0.9f, t * 4, seed + 8), 1.5f)); // the shock kicks the ground up
      }
      // dust leaves the ground where the wind tears at it, more in some places than in others
      size_t e = d.id(x, std::min(d.ny, fy + 1), z); float q = sqrtf(g.u[e] * g.u[e] + g.w[e] * g.w[e]);
      float loose = 0.12f + 5.5f * powf(fbm(X * 0.42f, Z * 0.42f, 3, seed + 77, 4), 2.6f) * expf(-s / p("ahead")) + 0.25f * expf(-s / 0.8f), on = fy > 1 ? p("deck") : 1.f;
      float a = std::max(0.f, q - p("least")) * 0.05f * p("pick") * dt * loose * on * (far ? 1.f : k * 1.2f);
      for (int y = 0; y < 3; y++) { size_t c = d.id(x, std::min(d.ny, fy + y), z); D[c] = std::min(p("cap"), D[c] + a * (y == 2 ? 0.5f : 1.f)); }
    }
    {
      const float dr = expf(-p("drag") * dt), th = expf(-p("thin") * dt), fl = p("fall"), tb = p("turb") * dt;
      g.each([&](int x, int y, int z, size_t c) {
        g.u[c] *= dr; g.v[c] *= dr; g.w[c] *= dr; D[c] *= th; g.v[c] -= dt * fl * D[c];
        float m = std::min(1.f, D[c] * 2); if (m < 0.03f) return;
        float X = g.X(x), Y = g.Y(y), Z = g.Z(z), sp2 = std::min(3.f, 0.22f * (fabsf(g.u[c]) + fabsf(g.v[c]) + fabsf(g.w[c])));
        float k = tb * m * (0.4f + 2 * sp2) * expf(-0.3f * sp2 * sp2), q = p_fine, tt = t * 1.4f;
        g.u[c] += k * (fbm(X * q, Y * q + tt, Z * q, seed + 201, 3) - 0.5f) * 4; g.w[c] += k * (fbm(X * q + 40, Y * q - tt, Z * q, seed + 202, 3) - 0.5f) * 4; g.v[c] += k * (fbm(X * q, Y * q + 30, Z * q + tt, seed + 203, 3) - 0.47f) * 4;
      });
      const float sp = p("spin") * 6; g.confine(dt, [&](size_t c) { float m = 2 * D[c]; return sp * (m > 1 ? 1.f : m); });
    }
    if (far) // the wind brings dust along from beyond the rim of the box
      for (int y = 1; y <= 10 && y <= d.ny; y++) { for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= 4; x++) { float a, b, k, s = since(g.X(x), g.Z(z), t, a, b, k); if (s > 0) D[d.id(x, y, z)] = 0.5f * expf(-s / 1.2f) * fbm(g.X(x) - t * 9, g.Z(z) * 0.6f, y * 0.4f, seed + 40, 3) * (1 - y / 11.f); }
        for (int z = 1; z <= 4; z++) for (int x = 1; x <= d.nx; x++) { float a, b, k, s = since(g.X(x), g.Z(z), t, a, b, k); if (s > 0) D[d.id(x, y, z)] = 0.5f * expf(-s / 1.2f) * fbm(g.X(x) * 0.6f, t * 9, y * 0.4f, seed + 41, 3) * (1 - y / 11.f); } }
    g.div.fill(0);
    g.project((int)p("cycles"));
    g.trace(dt);
    g.advect(D, 0); g.advect(g.u, 1); g.advect(g.v, 2); g.advect(g.w, 3);
    t += dt; steps++;
    if (steps % 20 == 0) fprintf(stderr, "t %.3f  dt %.4f  fastest %.1f  [%.0f s, %d steps]\n", t, dt, g.maxv, omp_get_wtime() - t0, steps);
    if (t + 1e-5f < at[shot]) continue;
    g.walls();
    const float sg = p("sigma");
    g.each([&](int x, int y, int z, size_t c) { float e = sg * D[c]; // the picture's rim fades to nothing
      float a = std::min(std::min(g.X(x) - x0, x1 - g.X(x)), std::min(g.Z(z) - z0, z1 - g.Z(z))); ext[c] = g.solid[c] ? 0.f : e * smooth01((a - 0.5f) / 2.f); });
    L.prepare(ext, nullptr, nullptr, 0, 0.3f);
    Shot pic(PW, PH);
    L.shoot(pic, cx, cv, sw, sh, ext, nullptr, nullptr, 0.3f);
    // close behind the far front what moves on the picture is the front itself, faster than the dust in it
    if (far)
#pragma omp parallel for schedule(static)
      for (int y = 0; y < PH; y++) for (int x = 0; x < PW; x++) { size_t c = (size_t)y * PW + x; float X = cx + ((x + 0.5f) / PW - 0.5f) * sw, V = cv + ((y + 0.5f) / PH - 0.5f) * sh, a, b, k, s = since(X, V / SIN_T, t, a, b, k), w = s > 0 ? expf(-s / 0.16f) : 1.f; pic.c[10][c] += (SPEED * FX - pic.c[10][c]) * w; pic.c[11][c] += (SPEED * FZ * SIN_T - pic.c[11][c]) * w; }
    std::fill(pic.c[12].begin(), pic.c[12].end(), 1.f);
    char name[64]; snprintf(name, sizeof name, "/f%03zu.raw", shot); FILE *f = fopen((out + name).c_str(), "wb");
    for (auto &q : pic.c) fwrite(q.data(), 4, q.size(), f);
    fclose(f);
    fprintf(meta, "{\"i\":%zu,\"t\":%.4f,\"n\":%d,\"m\":%d,\"cx\":%.4f,\"cv\":%.4f,\"size\":%.4f}\n", shot, at[shot], PW, PH, cx, cv, sw); fflush(meta);
    shot++;
  }
  fprintf(stderr, "finished  [%.0f s, %d steps]\n", omp_get_wtime() - t0, steps);
  fclose(meta);
}
