// The thermobaric blast, from the canister bursting to the last smoke (look-dev round 7).
//
//   0 .. IGNITE   the canister sprays fuel mist: it rolls out low over the ground, in uneven lobes
//   IGNITE        a flame front runs through the mist from the middle. Most of the fuel burns at once and expands
//                 (about sevenfold): that is the explosion. The rest burns slowly where it is hot.
//   after         the skin of the fireball loses its heat to the night and turns to soot, the inside stays hot;
//                 it rises, rolls over and tears open, and the cracks show the fire inside
//
// The base is a wall without an upper end (director, 2026-12-22): see pillar.h. Whatever hangs in the air at the moment
// `hand` is written to <out folder>/hand.bin, for the late shock front to blow away (front.cpp far).
//
// usage: blast <out folder> <base.txt> [cell=0.08] [name=value ...]
//   keep=<seconds>  from then on the state of the air is written beside every picture (large)
//   again=1         only take the pictures again from the kept states, for trying other light values without computing the air anew
#include "pillar.h"
#include <map>
#include <sys/stat.h>

static std::map<std::string, float> P = {
  {"cell", 0.08f}, {"nx", 0}, {"end", 8.2f}, {"pic", 512}, {"seed", 1}, {"cycles", 5},
  {"spray", 17}, {"sprayT", 0.24f}, {"sprayDiv", 9}, {"mistR", 0.8f}, {"jet0", 1.0f}, {"jet1", 1.0f},
  {"ignite", 0.9f}, {"front", 42}, {"fast", 0.62f}, {"burn", 16}, {"expand", 3.1f}, {"heat", 2.0f}, {"slow", 1.05f}, {"slowHeat", 1.9f}, {"slowExpand", 0.55f},
  {"rich", 1.0f}, {"soot", 1.5f}, {"slowSoot", 1.6f},
  {"buoy", 10}, {"weight", 0.35f}, {"cool", 2.6f}, {"mix", 0.10f}, {"skin", 7.0f}, {"spin", 0.32f}, {"push", 1.0f},
  {"sigma", 5.0f}, {"mistSigma", 0.75f}, {"dustSigma", 2.2f}, {"thin", 0.12f}, {"thinLate", 0.0f}, {"drag", 0.35f},
  {"lift", 0.9f}, {"release", 9}, {"coolLate", 5}, {"hold", 0.3f}, {"coolT", 0.45f}, {"leak", 0.75f}, {"cap", 1.35f}, {"slump", 6.0f}, {"fire", 9.0f}, {"albedo", 0.32f}, {"frames", 0}, {"every", 1}, {"skip", 0}, {"turb", 6.0f}, {"patchy", 0.55f}, {"wide", 0.8f}, {"offX", 0}, {"offZ", 0}, {"sigmaLate", 2.6f}, {"heavyFrom", 3.62f}, {"heavyOver", 0.4f}, {"middle", 0.09f}, {"blurFrom", 4.35f}, {"blurOver", 0.7f}, {"soft", 0.35f}, {"hand", 0}, {"keep", 0}, {"again", 0}, {"breeze", -1.0f}, {"calm", 5.5f}, {"calmOver", 8.0f}, {"calmK", 2.0f},
};
static float p(const char *k) { return P.at(k); }

/** Everything that still hangs in the air, for front.cpp: size of the grid, cell, origin, then soot, dust and the flow, cell by cell. */
/** The last of the fire leaves its middle nearly empty of soot; with the heavy smoke round it the lit ground would show there like through a hole. A little smoke fills it. */
static float middle(const Gas &g, int x, int y, int z) {
  const float X = (g.X(x) + 2.4f) / 1.2f, Z = g.Z(z) + 0.4f, Y = g.Y(y) / 1.6f, r = sqrtf(X * X + Y * Y + Z * Z); return r > 5 ? 0 : p("middle") * smooth01((5 - r) / 2.5f);
}
static void handOver(const Gas &g, const Field &soot, const Field &D, const Pillar &base, float t, const char *file) {
  Field S(g.d.n); const_cast<Gas &>(g).each([&](int x, int y, int z, size_t c) { S[c] = (soot[c] + middle(g, x, y, z)) * base.rim(g, x, y, z); }); // the same uneven end as in the pictures
  FILE *f = fopen(file, "wb"); const Dim &d = g.d; int n[3] = {d.nx, d.ny, d.nz}; float o[4] = {g.h, g.ox, g.oz, t}; fwrite(n, 4, 3, f); fwrite(o, 4, 4, f);
  for (const Field *q : {(const Field *)&S, &D, &g.u, &g.v, &g.w}) fwrite(q->d, 4, d.n, f);
  fclose(f); fprintf(stderr, "handed over at %.3f\n", t);
}

int main(int argc, char **argv) {
  std::string out = argv[1];
  for (int i = 3; i < argc; i++) { std::string s = argv[i]; size_t e = s.find('='); if (e == std::string::npos || !P.count(s.substr(0, e))) { fprintf(stderr, "unknown value %s\n", argv[i]); return 1; } P[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  mkdir(out.c_str(), 0755);
  // the round lands at (0, 0) of this box, at (-9.5, 10.5) on the map
  const float cell = p("cell"), SX = 25.6f, SY = 15.8f, SZ = 25.6f;
  auto cells = [&](float s) { int n = (int)lroundf(s / cell); return (n + 15) / 16 * 16; };
  Gas g(cells(SX), cells(SY), cells(SZ), cell, -15.f, -SZ / 2 - 0.4f);
  const Dim &d = g.d;
  Field T(d.n), S(d.n), F(d.n), G(d.n), D(d.n), E(d.n), ext(d.n), hot(d.n), pale(d.n), open(d.n);
  Field *all[] = {&T, &S, &F, &G, &D, &E};
  Pillar base(argv[2], g, -9.5f, 10.5f, (int)p("seed") * 977 + 500);
  base.solidify(g);
  const int seed = (int)p("seed") * 977;
  const float IGN = p("ignite");

  // ---- when pictures are taken: dense while things are fast, thinner later
  std::vector<float> at;
  for (int i = 1; i <= 14; i++) at.push_back(IGN * powf(i / 14.f, 1.25f));
  { float s = 1 / 60.f, step = 1 / 60.f; while (IGN + s < p("end")) { at.push_back(IGN + s); step = s < 0.13f ? 1 / 60.f : std::min(0.2f, step * 1.085f); s += step; } }
  { std::vector<float> k; for (size_t i = at.size() % (size_t)p("every"); i < at.size(); i += (size_t)p("every")) k.push_back(at[i]); at = k; }
  while (p("skip") > 0 && at.size() > 1 && at[0] < p("skip")) at.erase(at.begin());
  if (p("frames") > 0) at.resize(std::min(at.size(), (size_t)p("frames")));
  fprintf(stderr, "grid %d x %d x %d, %zu pictures\n", d.nx, d.ny, d.nz, at.size());

  Lighter L(g);
  FILE *meta = fopen((out + "/meta.jsonl").c_str(), "w");
  bool handed = false;
  float t = 0; size_t shot = 0; double t0 = omp_get_wtime(); int steps = 0;
  const bool again = p("again") > 0; Field *whole[] = {&S, &D, &T, &G, &F, &g.u, &g.v, &g.w};
  auto state = [&](const char *mode) {
    char n[64]; snprintf(n, sizeof n, "/s%03zu.bin", shot); FILE *f = fopen((out + n).c_str(), mode); if (!f) return false;
    for (Field *q : whole) if ((*mode == 'r' ? fread(q->d, 4, d.n, f) : fwrite(q->d, 4, d.n, f)) != d.n) { fprintf(stderr, "state %zu is broken\n", shot); exit(1); }
    fclose(f); return true;
  };
  while (shot < at.size()) {
    if (again) { if (!state("rb")) { shot++; continue; } t = at[shot]; } else {
    const float dt = std::min(std::min(1 / 40.f, 2.6f * cell / std::max(1.f, g.maxv)), at[shot] - t + 1e-6f), s = t - IGN;
    // ---- sources and chemistry
    const float R0 = p("mistR"), V0 = p("spray");
    g.div.fill(0);
    if (t < p("sprayT")) {
      const float k = 1 - 0.5f * t / p("sprayT");
      g.each([&](int x, int y, int z, size_t c) {
        float X = g.X(x), Y = g.Y(y), Z = g.Z(z), r = sqrtf(X * X + Y * Y * 1.6f + Z * Z); if (r > R0) return;
        // the canister tears open unevenly: many small jets of different strength, slow in the middle, fast outside
        float a = atan2f(Z, X), e = p("jet1"), q = t * 2.f;
        float j = p("jet0") * (1 + e * (0.30f * sinf(5 * a + 1.1f + q) + 0.26f * sinf(8 * a + 4.0f - q) + 0.24f * sinf(13 * a + 2.2f) + 0.3f * sinf(3 * a + 0.4f) + 0.5f * (vnoise(X * 6, Y * 6, Z * 6 + t * 20, seed + 3) - 0.5f)));
        j *= 0.35f + 0.95f * r / R0;
        float rr = std::max(0.15f, sqrtf(X * X + Z * Z));
        g.u[c] = X / rr * V0 * j * k; g.w[c] = Z / rr * V0 * j * k; g.v[c] = std::max(g.v[c], 1.6f * k * j);
        F[c] = std::max(F[c], 1.0f); g.div[c] = p("sprayDiv");
      });
    }
    // ... and goes on leaking for a while, so the middle of the mist does not run empty
    else if (t < p("leak")) g.each([&](int x, int y, int z, size_t c) { float X = g.X(x), Y = g.Y(y), Z = g.Z(z); if (X * X + Y * Y + Z * Z > 0.8f) return; F[c] = std::max(F[c], 0.8f); g.div[c] = 14 * (1 - t / p("leak")); });
    const float front = s * p("front"), kb = p("burn"), smallS = p("slow");
    if (s > 0) {
      double burnt = 0;
#pragma omp parallel for schedule(static) reduction(+ : burnt)
      for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
        size_t c = d.id(x, y, z);
        float f = F[c], gs = G[c]; if (f < 1e-4f && gs < 1e-4f) continue;
        float X = g.X(x), Z = g.Z(z), rr = sqrtf((X - p("offX")) * (X - p("offX")) + (Z - p("offZ")) * (Z - p("offZ")));
        bool lit = rr < front * (0.55f + 0.9f * fbm(X * 0.8f, Z * 0.8f, 3, seed + 9, 3)) || T[c] > 0.3f;
        if (lit && f > 1e-4f) {
          // most of the mist goes at once; the rich part turns into slow-burning gas
          float b = std::min(f, (0.25f + f) * kb * dt), q = p("fast") * (1 + p("patchy") * 2 * (fbm(X * p("wide"), g.Y(y) * p("wide"), Z * p("wide"), seed + 55, 3) - 0.5f));
          F[c] = f - b; T[c] = std::min(p("cap"), T[c] + b * q * p("heat")); S[c] += b * p("soot") * 0.5f;
          G[c] += b * (1 - q) * p("rich") * 2; E[c] += p("expand") * b; burnt += b;
        }
        gs = G[c];
        if (gs > 1e-4f && T[c] > 0.22f) {
          float b = std::min(gs, gs * smallS * dt * (0.4f + T[c]));
          G[c] = gs - b; T[c] = std::min(1.05f, T[c] + b * p("slowHeat")); S[c] += b * p("slowSoot"); g.div[c] += p("slowExpand") * b / dt;
        }
      }
    }
    // the hot gas pushes outward for a moment longer than it burns: fast at first, then slower and slower
    if (s > 0) { const float rl = p("release"), out = 1 - expf(-rl * dt); g.each([&](int, int, int, size_t c) { float e = E[c]; if (e < 1e-5f) return; g.div[c] += e * out / dt; E[c] = e * (1 - out); }); }
    // ---- heat: the skin of the ball sees the night and cools; the inside does not
    {
      const int q = 2; static Dim cd(d.nx / q, d.ny / q, d.nz / q); static Field ce(cd.n), o(cd.n);
#pragma omp parallel for schedule(static)
      for (int y = 1; y <= cd.ny; y++) for (int z = 1; z <= cd.nz; z++) for (int x = 1; x <= cd.nx; x++) {
        float m = 0; for (int a = 0; a < q; a++) for (int b = 0; b < q; b++) for (int e = 0; e < q; e++) m += S[d.id(x * q - e, y * q - a, z * q - b)];
        ce[cd.id(x, y, z)] = expf(-p("skin") * m / (q * q * q) * g.h * q); o[cd.id(x, y, z)] = 0;
      }
      // how much of the sky each place sees, along five directions
#pragma omp parallel for schedule(static)
      for (int y = 1; y <= cd.ny; y++) for (int z = 1; z <= cd.nz; z++) { float a = 1; for (int x = 1; x <= cd.nx; x++) { size_t c = cd.id(x, y, z); float k = ce[c]; o[c] += a * sqrtf(k); a *= k; } a = 1; for (int x = cd.nx; x >= 1; x--) { size_t c = cd.id(x, y, z); float k = ce[c]; o[c] += a * sqrtf(k); a *= k; } }
#pragma omp parallel for schedule(static)
      for (int y = 1; y <= cd.ny; y++) { std::vector<float> a(cd.nx + 2, 1.f); for (int z = 1; z <= cd.nz; z++) for (int x = 1; x <= cd.nx; x++) { size_t c = cd.id(x, y, z); float k = ce[c]; o[c] += a[x] * sqrtf(k); a[x] *= k; } std::fill(a.begin(), a.end(), 1.f); for (int z = cd.nz; z >= 1; z--) for (int x = 1; x <= cd.nx; x++) { size_t c = cd.id(x, y, z); float k = ce[c]; o[c] += a[x] * sqrtf(k); a[x] *= k; } }
#pragma omp parallel for schedule(static)
      for (int z = 1; z <= cd.nz; z++) { std::vector<float> a(cd.nx + 2, 1.f); for (int y = cd.ny; y >= 1; y--) for (int x = 1; x <= cd.nx; x++) { size_t c = cd.id(x, y, z); float k = ce[c]; o[c] += a[x] * sqrtf(k); a[x] *= k; } }
      { static Field tmp(cd.n); for (int it = 0; it < 2; it++) {
#pragma omp parallel for schedule(static)
          for (int y = 1; y <= cd.ny; y++) for (int z = 1; z <= cd.nz; z++) for (int x = 1; x <= cd.nx; x++) { size_t c = cd.id(x, y, z); auto P = [&](int a, int b, int e) { return o[cd.id(std::min(std::max(x + a, 1), cd.nx), std::min(std::max(y + b, 1), cd.ny), std::min(std::max(z + e, 1), cd.nz))]; }; tmp[c] = 0.25f * o[c] + 0.125f * (P(1, 0, 0) + P(-1, 0, 0) + P(0, 1, 0) + P(0, -1, 0) + P(0, 0, 1) + P(0, 0, -1)); }
          o.swap(tmp); } }
      const float cs = std::max(0.f, s) / p("coolT"), cool = (p("coolLate") + (p("cool") - p("coolLate")) * expf(-cs * cs)) * (0.25f + 0.75f * smooth01((s - 0.08f) / p("hold"))), mix = p("mix"), thin = p("thin") + p("thinLate") * std::max(0.f, s - 2);
      g.each([&](int x, int y, int z, size_t c) {
        float see = 0.2f * o[cd.id((x + 1) / q, (y + 1) / q, (z + 1) / q)], h = T[c];
        T[c] = h / powf(1 + 3 * (cool * see) * h * h * h * dt, 1 / 3.f) * (1 - mix * dt);
        S[c] *= 1 - thin * dt; D[c] *= 1 - 1.4f * thin * dt; if (s > 0.3f) F[c] *= 1 - 3 * dt;
      });
    }
    // ---- forces: hot gas rises, soot weighs a little, the air drags; the ground sheds dust where the wind is strong
    {
      const float B = p("buoy"), Wt = p("weight"), dr = expf(-p("drag") * dt), lift = p("lift"), calm = p("calm"), over = p("calmOver"), calmK = p("calmK");
#pragma omp parallel for schedule(static)
      for (int y = 2; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
        size_t c = d.id(x, y, z), b = c - d.sy; float h = 0.5f * (T[c] + T[b]), m = 0.5f * (S[c] + S[b]);
        g.v[c] += dt * (B * (1 - 0.85f * smooth01((g.Y(y) - calm) / over)) * h / (0.35f + h) * 1.35f - Wt * m - p("slump") * 0.5f * (F[c] + F[b]) * (s < 0 ? 1.f : 0.f));
      }
      // the night air drifts slowly from the base toward the west, more of it higher up: the cloud leans away from the wall
      // and only its outer billows come to rest against it
      const float br = p("breeze") * smooth01((s - 0.6f) / 1.4f);
      if (dr < 1) g.each([&](int, int y, int, size_t c) { float b = br * smooth01((g.Y(y) - 0.5f) / 4.f); g.u[c] = b + (g.u[c] - b) * dr; g.v[c] *= dr; g.w[c] *= dr; });
      // the night air lies in layers: from `calm` up it holds the smoke back more and more, so the cloud comes to rest
      // and rolls over by itself, well below the lid of the box (against the lid it would go flat like a board)
      g.each([&](int, int y, int, size_t c) { float k = smooth01((g.Y(y) - calm) / over); if (k > 0 && g.v[c] > 0) g.v[c] *= expf(-calmK * k * dt); });
#pragma omp parallel for schedule(static)
      for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
        size_t c = d.id(x, 1, z); if (g.solid[c]) continue;
        size_t e = d.id(x, 3, z); float U = g.u[e], W = g.w[e], q = sqrtf(U * U + W * W);
        float k = std::max(0.f, q - 2.5f) * lift * dt * 0.35f * (1 - smooth01((s - 1.f) / 0.8f)) * (1 - smooth01((sqrtf(g.X(x) * g.X(x) + g.Z(z) * g.Z(z)) - 5.f) / 3.5f)) * (0.4f + 1.2f * vnoise(g.X(x) * 1.4f, g.Z(z) * 1.4f, 0.5f, seed + 77));
        D[c] = std::min(1.6f, D[c] + k); D[c + d.sy] = std::min(1.6f, D[c + d.sy] + k * 0.6f);
      }
      // stirring: a noise force where there is gas; the pressure solve keeps only its rolling part
      const float tb = p("turb") * dt;
      if (tb > 0) g.each([&](int x, int y, int z, size_t c) {
        float m = std::min(1.f, F[c] * 1.5f + T[c]); if (m < 0.02f) return;
        float X = g.X(x), Y = g.Y(y), Z = g.Z(z), sp2 = std::min(3.f, 0.25f * (fabsf(g.u[c]) + fabsf(g.v[c]) + fabsf(g.w[c])));
        float k = tb * m * (1 + 2 * sp2) * expf(-0.5f * sp2 * sp2), q = 1.15f, tt = t * 1.7f;
        g.u[c] += k * (fbm(X * q, Y * q + tt, Z * q, seed + 201, 4) - 0.5f) * 4; g.w[c] += k * (fbm(X * q + 40, Y * q - tt, Z * q, seed + 202, 4) - 0.5f) * 4; g.v[c] += k * (fbm(X * q, Y * q + 30, Z * q + tt, seed + 203, 4) - 0.5f) * 4;
      });
      // the sides of the box: smoke that gets there thins out softly instead of being cut off along a straight line
      g.each([&](int x, int, int z, size_t c) {
        float a = std::min(std::min(x, d.nx + 1 - x), std::min(z, d.nz + 1 - z)) * cell; if (a > 3.2f) return;
        float k = expf(-6 * (1 - a / 3.2f) * (1 - a / 3.2f) * dt); S[c] *= k; D[c] *= k; T[c] *= k; G[c] *= k; F[c] *= k;
      });
      const float sp = p("spin") * 6;
      g.confine(dt, [&](size_t c) { float m = T[c] + 0.6f * S[c] + F[c] + D[c]; return sp * (m > 1 ? 1.f : m); });
    }
    g.project((int)p("cycles"));
    g.trace(dt);
    { // the longer the smoke hangs the more it bleeds into the air: the sharpening of the transport step fades out
      const float corr = 1 - (1 - p("soft")) * smooth01((s - 0.9f) / 1.6f);
      for (Field *f : all) g.advect(*f, 0, f == &T || f == &G ? 1.f : corr);
    }
    // the three velocity parts move together: keep the old ones until all are done (advect swaps in place, the path is fixed)
    g.advect(g.u, 1); g.advect(g.v, 2); g.advect(g.w, 3);
    t += dt; steps++;
    if (steps % 20 == 0) fprintf(stderr, "t %.3f  dt %.4f  fastest %.1f  [%.0f s, %d steps]\n", t, dt, g.maxv, omp_get_wtime() - t0, steps);
    if (p("hand") > 0 && t >= p("hand") && !handed) { handed = true; handOver(g, S, D, base, t, (out + "/hand.bin").c_str()); }
    if (t + 1e-5f < at[shot]) continue;
    if (p("keep") > 0 && at[shot] >= p("keep")) state("wb");
    }

    // ---- the picture
    const float s = at[shot] - IGN;
    g.walls();
    // while the fire burns inside, stirred smoke covers less and lets its light out; when the fire is gone it hangs there heavy and black
    const float sg = p("sigma") + (p("sigmaLate") - p("sigma")) * smooth01((s - 1.f) / 2.2f), hv = smooth01((s - p("heavyFrom")) / p("heavyOver")), ms = p("mistSigma"), ds = p("dustSigma");
    // at the end the smoke blurs, as much as it will be blurred on the coarser grid of the late front that takes it over: seen at once, it would jump
    const float blur = smooth01((s - p("blurFrom")) / p("blurOver")); Field soft;
    if (blur > 0) {
      soft.alloc(d.n); Field next(d.n); memcpy(soft.d, S.d, 4 * d.n);
      for (int i = 0; i < 6; i++) for (int o : {1, d.sz, d.sy}) { g.each([&](int, int, int, size_t c) { next[c] = soft[c] + 0.25f * blur * (soft[c - o] - 2 * soft[c] + soft[c + o]); }); soft.swap(next); }
    }
    const Field &so_ = blur > 0 ? soft : S;
    g.each([&](int x, int y, int z, size_t c) { float k = base.clear(g, x, y, z, t) * base.rim(g, x, y, z), so = k * heavySoot(so_[c] + hv * middle(g, x, y, z), sg, hv), a = k * ms * F[c], b = k * ds * D[c]; hot[c] = so + k * 0.6f * G[c] * T[c]; pale[c] = a + b; ext[c] = so + a + b + k * 0.2f * G[c]; });
    const bool fire = s > 0;
    L.prepare(ext, fire ? &T : nullptr, &hot, p("fire"), p("albedo"));
    // the window: just big enough for what there is, so small moments get all the pixels
    float x0 = 1e9f, x1 = -1e9f, v0 = 1e9f, v1 = -1e9f;
    for (int y = 1; y <= d.ny; y += 2) for (int z = 1; z <= d.nz; z += 2) for (int x = 1; x <= d.nx; x += 2) if (ext[d.id(x, y, z)] > 0.06f) { float V = g.Z(z) * SIN_T - g.Y(y) * COS_T; x0 = std::min(x0, g.X(x)); x1 = std::max(x1, g.X(x)); v0 = std::min(v0, V); v1 = std::max(v1, V); }
    if (x1 < x0) { x0 = v0 = -1; x1 = v1 = 1; }
    float size = std::max(std::max(x1 - x0, v1 - v0) + 0.8f, 3.f), cx = (x0 + x1) / 2, cv = (v0 + v1) / 2;
    const int N = (int)p("pic"); Shot pic(N, N);
    L.shoot(pic, cx, cv, size, size, ext, fire ? &T : nullptr, &pale, p("albedo"));
    char name[64]; snprintf(name, sizeof name, "/f%03zu.raw", shot); FILE *f = fopen((out + name).c_str(), "wb");
    for (auto &q : pic.c) fwrite(q.data(), 4, q.size(), f);
    fclose(f);
    Glow G1 = fire ? glowSum(L, T) : Glow{};
    auto B = balls(g, ext, 10);
    fprintf(meta, "{\"i\":%zu,\"t\":%.4f,\"n\":%d,\"cx\":%.4f,\"cv\":%.4f,\"size\":%.4f,\"power\":[%.3f,%.3f,%.3f,%.3f,%.3f,%.3f],\"at\":[%.3f,%.3f,%.3f],\"heat\":%.4f,\"balls\":[", shot, at[shot], N, cx, cv, size, G1.power[0], G1.power[1], G1.power[2], G1.power[3], G1.power[4], G1.power[5], G1.x, G1.y, G1.z, G1.heat);
    for (size_t i = 0; i < B.size(); i++) fprintf(meta, "%s[%.2f,%.2f,%.2f,%.3f,%.4f]", i ? "," : "", B[i].x, B[i].y, B[i].z, B[i].r, B[i].k);
    fprintf(meta, "]}\n"); fflush(meta);
    fprintf(stderr, "picture %zu/%zu at %.3f  window %.1f  power up %.1f side %.1f  [%.0f s, %d steps]\n", shot + 1, at.size(), t, size, G1.power[ABOVE], G1.power[EAST], omp_get_wtime() - t0, steps);
    shot++;
  }
  fclose(meta);
}
