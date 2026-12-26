// The air and the dust of a railgun's shot, computed once and lit in the page (src/ui/look/gl/wake.ts).
//
//   furrow   a piece of the ground under the line: the air is thrown apart above it, the pressure runs out over the
//            ground and tears the dust up, then the hot channel draws it back in and up
//   torn     the channel itself, fine and close: hot air that is flung apart, wrinkles, and drifts to pieces
//   muzzle   metal vapour that leaves the mouth, runs into the still air and rolls up
//   earth    the ground where the slug goes in far behind the target: thrown forward and up in tongues
//
// All are seen straight from above, x = the way the slug flies. The light that comes from the line itself is a map of its
// own (channel 5, where other bakes keep the light from below): it is what the dust shines with for the first half second.
//
//   g++ -O3 -march=native -ffast-math -fopenmp tools/range/bake/rail.cpp -o rail && ./rail furrow out/furrow
//   python3 tools/range/bake/pack.py out/furrow furrow --pic=480 --aux=120 --q=62 --cols=4 --out=...
#include "light.h"
#include <string>
#include <sys/stat.h>

struct Scene { const char *name; int nx, ny, nz; float cell, x0, last, warp; int shots, px; int seed; };
// cells, tiles a cell, where the domain begins, last second, how much denser the first moments lie, pictures, points a tile
static const Scene SCENES[] = {
    {"furrow", 256, 64, 144, 1 / 24.f, -5.333f, 2.6f, 2.2f, 40, 44, 11},
    {"torn", 384, 96, 96, 1 / 56.f, -3.43f, 0.85f, 1.8f, 32, 80, 23},
    {"muzzle", 192, 80, 128, 1 / 28.f, -0.6f, 1.9f, 2.2f, 36, 56, 37},
    {"earth", 224, 80, 144, 1 / 24.f, -1.4f, 2.4f, 2.0f, 40, 44, 53},
};

int main(int argc, char **argv) {
  const Scene *S0 = nullptr; for (auto &s : SCENES) if (argc > 2 && std::string(argv[1]) == s.name) S0 = &s;
  if (!S0) { fprintf(stderr, "usage: rail furrow|torn|muzzle|earth <folder>\n"); return 1; }
  const Scene &S = *S0; const std::string kind = S.name, out = argv[2]; mkdir(out.c_str(), 0755);
  const bool furrow = kind == "furrow", torn = kind == "torn", muzzle = kind == "muzzle", earth = kind == "earth";
  const float h = S.cell, wide = S.nz * h, tall = S.ny * h; const int seed = S.seed;
  Gas g(S.nx, S.ny, S.nz, h, S.x0, -wide / 2); const Dim &d = g.d;
  Field T(d.n), D(d.n), A(d.n), ext(d.n), pale(d.n), tmp(d.n); // heat, dust, vapour or torn air
  Lighter L(g); std::vector<Field *> all{&T, &D, &A};
  // Both ends are smooth walls: the page lays the piece end to end, every second one mirrored, and no seam is seen.
  if (furrow || torn) for (Level &l : g.mg.L) for (int y = 0; y < l.d.ny + 2; y++) for (int z = 0; z < l.d.nz + 2; z++) l.m[l.d.id(0, y, z)] = l.m[l.d.id(l.d.nx + 1, y, z)] = 0;
  const float axisY = furrow ? 0.85f : torn ? tall / 2 : muzzle ? 1.25f : 0.0f;
  // Loose dust lies in patches; where there is none, bare ground shows.
  auto loose = [&](float X, float Z) { return smooth01((0.55f * fbm(X * 0.9f, Z * 0.9f, 3, seed + 1, 4) + 0.45f * fbm(X * 3.1f, Z * 3.1f, 7, seed + 2, 4) - 0.36f) * 4.2f); };
  // The line is no even source: the slug tears more air here and less there.
  auto bite = [&](float X) { return 0.55f + 0.95f * smooth01((fbm(X * 1.7f, 2, 5, seed + 5, 3) - 0.3f) * 2.6f); };
  if (torn) g.each([&](int x, int y, int z, size_t c) {
    const float X = g.X(x), wy = 0.05f * (fbm(X * 2.2f, 1, 1, seed + 3, 3) - 0.5f), wz = 0.05f * (fbm(X * 2.2f, 9, 1, seed + 4, 3) - 0.5f), Y = g.Y(y) - axisY - wy, Z = g.Z(z) - wz, r = sqrtf(Y * Y + Z * Z), R = 0.055f * (0.7f + 0.6f * bite(X)), k = 1 - smooth01((r - R) / 0.03f);
    T[c] = k; A[c] = k * (0.75f + 0.5f * vnoise(X * 9, Y * 9, Z * 9, seed + 6));
  });
  std::vector<float> at(S.shots); for (int i = 0; i < S.shots; i++) at[i] = std::max(0.004f, S.last * powf((float)i / (S.shots - 1), S.warp));
  FILE *meta = fopen((out + "/meta.jsonl").c_str(), "w"); const double t0 = omp_get_wtime(); float t = 0; int steps = 0; size_t shot = 0;
  while (shot < at.size()) {
    const float most = torn ? 0.012f : 0.025f; float dt = std::min(most, 3.6f * h / std::max(g.maxv, 1.f)); if (t < 0.03f) dt = std::min(dt, 0.0025f); dt = std::min(dt, std::max(0.0008f, at[shot] - t)); const float mid = t + dt / 2;
    g.div.fill(0);
    if (furrow) {
      const float push = 150 * expf(-mid / 0.012f), throwing = mid < 0.09f ? expf(-mid / 0.05f) : 0.f;
      g.each([&](int x, int y, int z, size_t c) {
        const float X = g.X(x), Y = g.Y(y), Z = g.Z(z), r = sqrtf((Y - axisY) * (Y - axisY) + Z * Z), in = 1 - smooth01((r - 0.12f) / 0.1f), a = fabsf(Z);
        if (in > 0) { const float b = bite(X); g.div[c] = push * in * b; T[c] = std::max(T[c], in * b * expf(-mid / 0.05f)); }
        g.v[c] += dt * (4.5f * T[c] - 2.6f * D[c]); // what is hot rises, and the ground's air follows it
        T[c] *= expf(-dt / 0.35f); D[c] *= expf(-dt * 0.55f);
        // The ground under it bursts: tongues of dust, each with its own strength, out to both sides and up, leaning after the slug.
        if (throwing > 0 && Y < 0.34f && a < 0.55f) {
          const float s = X - 0.7f * a, n = 0.6f * fbm(s * 2.9f, Z > 0 ? 3 : 17, 5, seed + 21, 4) + 0.4f * fbm(s * 9.f, Z * 3, 9, seed + 22, 3), k = smooth01((n - 0.4f) * 5.5f) * (1 - smooth01((a - 0.3f) / 0.25f)) * throwing * (0.5f + 0.6f * bite(X));
          if (k > 0.01f) { const float q = std::min(1.f, dt * 130) * std::min(1.f, k * 1.4f), out = Z > 0 ? 1.f : -1.f; g.w[c] += (out * 25 * k * smooth01(a / 0.12f) - g.w[c]) * q; g.v[c] += (13 * k - g.v[c]) * q; g.u[c] += (15 * k - g.u[c]) * q; D[c] = std::min(1.8f, D[c] + 60 * dt * k * loose(X + 40, Z * 0.4f)); }
        }
      });
#pragma omp parallel for schedule(static)
      for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
        size_t e = d.id(x, 2, z); const float X = g.X(x), Z = g.Z(z), q = sqrtf(g.u[e] * g.u[e] + g.w[e] * g.w[e]), a = std::min(1.f, std::max(0.f, q - 2.2f) * 0.14f) * loose(X + 40, Z) * 13 * dt * expf(-mid / 0.35f);
        for (int y = 1; y <= 2; y++) { size_t c = d.id(x, y, z); D[c] = std::min(1.8f, D[c] + a); }
      }
    } else if (torn) {
      g.each([&](int x, int y, int z, size_t c) {
        const float X = g.X(x), Y = g.Y(y) - axisY, Z = g.Z(z);
        g.div[c] = 34 * T[c] * expf(-mid / 0.02f) - 1.2f * T[c] * smooth01((mid - 0.05f) / 0.1f);
        g.v[c] += dt * 1.6f * T[c]; T[c] *= expf(-dt / 0.5f); A[c] *= expf(-dt / 1.2f);
        const float m = std::min(1.f, 2 * A[c] + T[c]); if (m < 0.02f) return;
        const float k = dt * m * (9 + 30 * expf(-mid / 0.06f)), f = 3.4f, tt = mid * 1.6f;
        g.u[c] += k * (fbm(X * f, Y * f - tt, Z * f, seed + 201, 4) - 0.5f) * 3; g.w[c] += k * (fbm(X * f + 40, Y * f, Z * f - tt, seed + 202, 4) - 0.5f) * 4; g.v[c] += k * (fbm(X * f, Y * f + 30, Z * f + tt, seed + 203, 4) - 0.5f) * 4;
      });
    } else if (muzzle) {
      const float blow = mid < 0.05f ? 1.f : expf(-(mid - 0.05f) / 0.045f);
      g.each([&](int x, int y, int z, size_t c) {
        const float X = g.X(x), Y = g.Y(y) - axisY, Z = g.Z(z), slot = std::max(fabsf(Y) - 0.16f, fabsf(Z) - 0.09f);
        if (X > -0.35f && X < 0.1f) {
          const float in = 1 - smooth01((slot + 0.02f) / 0.05f);
          if (in > 0 && blow > 0.02f) { const float flick = 0.6f + 0.8f * vnoise(Y * 13, Z * 13, mid * 90, seed + 7), k = std::min(1.f, dt * 160) * in; g.u[c] += (46 * blow * flick - g.u[c]) * k; T[c] += (blow - T[c]) * k; A[c] += (1.35f * blow * flick - A[c]) * k; g.div[c] = 42 * blow * in; }
        }
        // The jaws hold it above and below, and it bursts out to both sides just past them.
        if (X > 0.02f && X < 0.3f && blow > 0.02f && fabsf(Y) < 0.3f && fabsf(Z) < 0.35f) g.w[c] += dt * 520 * blow * (Z > 0 ? 1 : -1) * smooth01(fabsf(Z) / 0.1f) * vnoise(X * 7, Y * 7, mid * 40, seed + 9);
        g.v[c] += dt * (3.4f * T[c] - 0.5f * A[c]); T[c] *= expf(-dt * (A[c] > 0.02f ? 1.6f : 5.f));
        const float drag = expf(-dt * 1.1f); g.u[c] *= drag;
      });
    } else {
      // A slug that comes in flat ploughs before it stops: the ground is thrown forward in tongues, higher the later.
      const float go = expf(-mid / 0.05f);
      g.each([&](int x, int y, int z, size_t c) {
        const float X = g.X(x), Y = g.Y(y), Z = g.Z(z), dig = 0.1f + 0.16f * smooth01(X / 1.4f), run = 2.0f * (1 - expf(-mid / 0.02f));
        if (Y < 0.4f && X > -0.2f && X < run && fabsf(Z) < 3 * dig && go > 0.02f) {
          const float in = 1 - smooth01((fabsf(Z) - dig) / dig), n = fbm(X * 3.4f, Z * 5.2f, mid * 14, seed + 31, 3), k = in * smooth01((n - 0.3f) * 3.2f) * go;
          if (k > 0) { const float s = std::min(1.f, dt * 120) * k; g.v[c] += (30 * (0.45f + 1.2f * n) - g.v[c]) * s; g.u[c] += (24 * (0.4f + 1.2f * n) - g.u[c]) * s; g.w[c] += (30 * Z / (dig + 0.1f) * n - g.w[c]) * s; D[c] = std::min(2.6f, D[c] + 95 * dt * k); T[c] = std::max(T[c], k * 0.5f); }
        }
        g.v[c] += dt * (2.2f * T[c] - 5.2f * D[c]); T[c] *= expf(-dt / 0.35f);
      });
#pragma omp parallel for schedule(static)
      for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
        size_t e = d.id(x, 2, z); const float q = sqrtf(g.u[e] * g.u[e] + g.w[e] * g.w[e]), a = std::min(1.f, std::max(0.f, q - 2.f) * 0.16f) * loose(g.X(x), g.Z(z)) * 20 * dt * expf(-mid / 0.3f);
        for (int y = 1; y <= 2; y++) { size_t c = d.id(x, y, z); D[c] = std::min(2.6f, D[c] + a); }
      }
    }
    if (!torn) {
      const float fine = furrow ? 2.1f : 1.7f;
      g.each([&](int x, int y, int z, size_t c) {
        const float m = std::min(1.f, D[c] + T[c] + 0.8f * A[c]); if (m < 0.02f) return;
        const float X = g.X(x), Y = g.Y(y), Z = g.Z(z), sp = std::min(3.f, 0.25f * (fabsf(g.u[c]) + fabsf(g.v[c]) + fabsf(g.w[c]))), k = dt * m * (furrow ? 7 * expf(-mid / 0.8f) : 7.f) * (0.3f + 1.6f * sp) * expf(-0.3f * sp * sp), tt = mid * 1.9f;
        g.u[c] += k * (fbm(X * fine, Y * fine - tt, Z * fine, seed + 201, 4) - 0.5f) * 4; g.w[c] += k * (fbm(X * fine + 40, Y * fine - tt, Z * fine, seed + 202, 4) - 0.5f) * 4; g.v[c] += k * (fbm(X * fine, Y * fine + 30, Z * fine + tt, seed + 203, 4) - 0.5f) * 3;
      });
    }
    // Nothing runs away at the open edges.
    const float cap = (muzzle ? 9.f : earth ? 11.f : 5.f) + (torn ? 14.f : 38.f) * expf(-mid / (furrow ? 0.1f : 0.16f));
    g.each([&](int, int, int, size_t c) { for (Field *f : {&g.u, &g.v, &g.w}) { float &v = (*f)[c]; v = clampf(v, -cap, cap); } });
    g.confine(dt, [&](size_t c) { return (torn ? 5.f : 4.5f) * std::min(1.f, D[c] + T[c] + A[c]); });
    g.project(4); g.trace(dt);
    for (Field *f : all) g.advect(*f, 0);
    g.advect(g.u, 1); g.advect(g.v, 2); g.advect(g.w, 3);
    t += dt; steps++;
    if (t + 1e-5f < at[shot]) continue;

    // ---- the picture, straight from above
    const float sd = furrow ? 4.6f : 7.5f, sa = 6.f;
    g.each([&](int, int, int, size_t c) { pale[c] = sd * D[c]; ext[c] = torn ? 0.f : sd * D[c] + (muzzle ? sa * A[c] : 0.f); });
    if (!torn) {
      L.prepare(ext, nullptr, nullptr, 0, 0);
      // The light of the line (or of the mouth, or of the glowing ground): away from it, through what lies between.
      g.each([&](int x, int y, int z, size_t c) {
        if (ext[c] < 1e-3f) { tmp[c] = 0; return; }
        float ax = 0, ay = (axisY / h + 0.5f) - y, az = (wide / 2 / h + 0.5f) - z; if (!furrow) ax = ((muzzle ? 0.3f : 0.9f) - g.ox) / h + 0.5f - x; if (earth) ay = 14 - y;
        const float far = sqrtf(ax * ax + ay * ay + az * az), inv = 1 / std::max(far, 1e-3f); float tau = 0; const float st = 1.6f;
        for (float s = 1; s < far; s += st) { tau += Gas::tri(ext.d, d, x + ax * inv * s, y + ay * inv * s, z + az * inv * s); if (tau * st * h > 5) break; }
        const float o = tau * st * h; tmp[c] = 0.62f * expf(-o) + 0.38f * expf(-0.28f * o);
      });
    }
    const int W = (int)lrintf(S.nx * h * S.px) / 8 * 8, H = (int)lrintf(wide * S.px) / 8 * 8; Shot pic(W, H);
#pragma omp parallel for schedule(dynamic, 4)
    for (int py = 0; py < H; py++) for (int px = 0; px < W; px++) {
      const float fx = (px + 0.5f) / W * d.nx + 0.5f, fz = (py + 0.5f) / H * d.nz + 0.5f; float tr = 1, w = 0, a[14] = {0};
      for (int y = d.ny; y >= 1; y--) {
        auto R = [&](const Field &f) { return Gas::tri(f.d, d, fx, (float)y, fz); };
        if (torn) { const float e = R(A) * h * 16; a[7] += e; w += e; a[9] += e * g.Y(y); a[10] += e * R(g.u); a[11] += e * R(g.w); a[12] += e * R(T); continue; }
        const float e = R(ext), hot = muzzle ? R(A) * R(T) * R(T) : 0; if (e < 1e-4f && hot < 1e-4f) continue;
        const float o = e * h, k = expf(-o), ds = tr * (1 - k);
        for (int q = 0; q < 5; q++) a[q] += ds * R(L.J[q]);
        a[5] += ds * R(tmp); a[7] += tr * hot * h * 30; a[9] += ds * g.Y(y); a[10] += ds * R(g.u); a[11] += ds * R(g.w); a[12] += ds * R(pale) / std::max(e, 1e-5f); w += ds; tr *= k; if (tr < 0.002f) break;
      }
      const size_t p = (size_t)py * W + px; const float iw = w > 1e-4f ? 1 / w : 0;
      for (int q = 0; q < 8; q++) pic.c[q][p] = q == 6 ? 1 - tr : a[q];
      for (int q = 9; q < 13; q++) pic.c[q][p] = a[q] * iw;
      pic.c[9][p] *= 6; // the packer keeps heights up to 28
    }
    char name[64]; snprintf(name, sizeof name, "/f%03zu.raw", shot); FILE *f = fopen((out + name).c_str(), "wb"); for (auto &q : pic.c) fwrite(q.data(), 4, q.size(), f); fclose(f);
    fprintf(meta, "{\"i\":%zu,\"t\":%.4f,\"n\":%d,\"m\":%d,\"cx\":%.4f,\"cv\":0,\"size\":%.4f}\n", shot, at[shot], W, H, S.x0 + S.nx * h / 2, S.nx * h); fflush(meta);
    if (shot % 8 == 7) fprintf(stderr, "%s: picture %zu at %.3f, fastest %.1f  [%.0f s, %d steps]\n", kind.c_str(), shot + 1, t, g.maxv, omp_get_wtime() - t0, steps);
    shot++;
  }
  fprintf(stderr, "finished  [%.0f s, %d steps]\n", omp_get_wtime() - t0, steps);
}
