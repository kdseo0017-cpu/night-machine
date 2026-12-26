// The fuel mist of the thermobaric gun and its fire, computed as a real gas flow: blast.cpp of look-dev round 7
// (branch claude/lookdev-r7, lookdev-r7/tools/bake), without a base beside it and with three ways to spread the mist.
//
//   form=0   one shell bursts: the mist rolls out all round, the flame runs through it from the middle
//   form=1   the shell sheds its mist along its way (+x, `long` tiles): the flame runs along it from the near end
//   form=3   a rocket strikes at a slant, coming along +x: fire goes ahead and aside in uneven tongues, little of it back, and
//            jets of dark earth (`earth` of them) shoot out through it in the first moments
//   form=2   the shell opens over the place and drops seven cans: a wide low carpet, lit in the middle
//
// It needs fluid.h, light.h and pack.py of that branch beside it.
//   g++ -O3 -march=native -ffast-math -fopenmp bake-mist.cpp -o mist
//   the bake `dome`, a fire that turns into a heavy black mass (then pack.py <raw> dome --aux=96 --q=54):
//   mist <raw> form=0 cell=0.13 pic=512 end=8.4 front=60 burn=20 buoy=11 mix=0.05 heat=2.8 turb=12 spray=12 sprayDiv=80 slump=5
//     expand=3.4 cool=26 wide=0.42 patchy=0.95 breeze=-0.6 sprayT=0.45 jet1=0.5 jet0=1.1 thinLate=0.03 blurFrom=20 slow=0.34
//     slowHeat=1.8 coolLate=4 rich=1.6 heavyFrom=2.1 heavyOver=1.4
//   the bake `domeb`, the same with another shape:
//   mist <raw> form=0 seed=5 cell=0.16 pic=384 every=1 end=6.2 front=70 burn=20 buoy=13 mix=0.05 heat=2.8 turb=15 spray=14 sprayDiv=70
//     slump=4.5 expand=3.4 cool=26 wide=0.62 patchy=1.1 breeze=-0.4 sprayT=0.4 jet1=0.7 jet0=1.3 thinLate=0.03 blurFrom=20 slow=0.4
//     slowHeat=1.7 coolLate=4.5 rich=1.7 heavyFrom=2.0 heavyOver=1.3
//   B, what the bakes of the rockets share: form=3 earth=0 cell=0.16 pic=320 every=2 end=6 front=70 burn=20
//     buoy=13 mix=0.05 heat=2.8 turb=17 sprayDiv=60 slump=4.5 expand=3.0 cool=26 wide=0.62 patchy=1.2 sprayT=0.4 thinLate=0.05
//     blurFrom=20 slow=0.4 slowHeat=1.7 coolLate=4.5 rich=1.8 heavyFrom=1.7 heavyOver=1.3
//   the bakes `slant` and `slantb`: one rocket alone, burst and torn in the manner of `trio`, with  D = C (below) but pic=320 end=5.8 and all
//     that stands behind the blows of `trio`, kick, rough and patchy excepted:
//   mist <raw1> D blow=-,0,0,0,0,0.85 seed=57 kick=520 rough=2200 patchy=1.6 breeze=0.9
//   mist <raw2> D blow=-,0,0,0,0,0.85 seed=71 kick=600 rough=2600 patchy=1.7 breeze=0.4
//   and for each: pack.py few <name> --pic=256 --aux=64 --q=54, few = 19 of its pictures, close together at first
//   the bake `trio`: three rockets that strike 0.6 s apart in ONE gas. Nothing moves before a strike; then its fire grows inside the smoke of
//   the earlier ones and shoves it. First the first one alone up to its ignition, with  A = B but pic=64 every=1 frames=14 keep=0.89 :
//   mist p5 A seed=12 spray=16 mistR=0.95 breeze=0.6
//   then, with C = B but pic=640 every=1 end=6 seed=12 breeze=0.5 soot=1 slowSoot=1 heavy=11 thinLate=0.06 heavyFrom=1.2 heavyOver=1.4 turb=34 release=12 :
//   mist trio C blow=p5/s013.bin,-3,-5.5,0,0 blow=-,1.5,5,1.18,0 blow=-,0.5,-0.5,2.46,1,1.12 dies=0.4 lift=0.35 drag=0.35 haze=0.012 calm=2.5 calmOver=4
//     shotR=1.8 shotGrow=4.6 kick=800 kickUp=1.6 kickT=0.25 rough=2000 shotRich=1.4 shotSoot=0.9 open=14
//   and pack.py few trio --pic=320 --aux=96 --q=54, few = its pictures, close together after each strike
#include "light.h"

#include <map>
#include <array>
#include <sys/stat.h>

static std::map<std::string, float> P = {
  {"form", 0}, {"sx", 44.8f}, {"sz", 38.4f}, {"midX", 0}, {"shotR", 1.3f}, {"shotHigh", 0.6f}, {"shotGrow", 4.0f}, {"shotHeat", 1.25f}, {"shotRich", 1.0f}, {"shotSoot", 0.35f}, {"leap", 4}, {"kick", 260}, {"kickT", 0.22f}, {"kickUp", 0.8f}, {"rough", 0}, {"open", 9}, {"stir", 22}, {"squeeze", 1.2f}, {"roll", 0}, {"haze", 0.03f}, {"heavy", 13}, {"dies", 0.5f}, {"earth", 11}, {"falls", 0}, {"tear", 0}, {"earthV", 42}, {"ahead", 1.25f}, {"back", 0.3f}, {"long", 9}, {"cans", 3.6f}, {"rim", 4}, {"cell", 0.08f}, {"nx", 0}, {"end", 8.2f}, {"pic", 512}, {"seed", 1}, {"cycles", 5},
  {"spray", 17}, {"sprayT", 0.24f}, {"sprayDiv", 9}, {"mistR", 0.8f}, {"jet0", 1.0f}, {"jet1", 1.0f},
  {"ignite", 0.9f}, {"front", 42}, {"fast", 0.62f}, {"burn", 16}, {"expand", 3.1f}, {"heat", 2.0f}, {"slow", 1.05f}, {"slowHeat", 1.9f}, {"slowExpand", 0.55f},
  {"rich", 1.0f}, {"soot", 1.5f}, {"slowSoot", 1.6f},
  {"buoy", 10}, {"weight", 0.35f}, {"cool", 2.6f}, {"mix", 0.10f}, {"skin", 7.0f}, {"spin", 0.32f}, {"push", 1.0f},
  {"sigma", 5.0f}, {"mistSigma", 0.75f}, {"dustSigma", 2.2f}, {"thin", 0.12f}, {"thinLate", 0.0f}, {"drag", 0.35f},
  {"lift", 0.9f}, {"release", 9}, {"coolLate", 5}, {"hold", 0.3f}, {"coolT", 0.45f}, {"leak", 0.75f}, {"cap", 1.35f}, {"slump", 6.0f}, {"fire", 9.0f}, {"albedo", 0.32f}, {"frames", 0}, {"every", 1}, {"skip", 0}, {"turb", 6.0f}, {"patchy", 0.55f}, {"wide", 0.8f}, {"offX", 0}, {"offZ", 0}, {"sigmaLate", 2.6f}, {"heavyFrom", 3.62f}, {"heavyOver", 0.4f}, {"middle", 0.09f}, {"blurFrom", 4.35f}, {"blurOver", 0.7f}, {"soft", 0.35f}, {"hand", 0}, {"keep", 0}, {"again", 0}, {"breeze", -1.0f}, {"calm", 5.5f}, {"calmOver", 8.0f}, {"calmK", 2.0f},
};
static float p(const char *k) { return P.at(k); }

/** The last of the fire leaves its middle nearly empty of soot; with the heavy smoke round it the lit ground would show there like through a hole. A little smoke fills it. */
static float middle(const Gas &g, int x, int y, int z) {
  const float X = (g.X(x)) / 1.2f, Z = g.Z(z), Y = g.Y(y) / 1.6f, r = sqrtf(X * X + Y * Y + Z * Z); return r > 5 ? 0 : p("middle") * smooth01((5 - r) / 2.5f);
}
static float HEAVY = 13.f; // extinction per tile and unit of soot, once it is heavy and black
static float heavySoot(float soot, float thinSigma, float w) { return soot * (thinSigma + (HEAVY * smooth01((soot - 0.01f) / 0.07f) - thinSigma) * w); }
/** 1 inside, 0 near the sides of the box, along a round and lumpy edge. */
static float rim(const Gas &g, int x, int y, int z, int seed) {
  const float X = g.X(x), Z = g.Z(z) - g.Y(y) * COS_T / SIN_T, w = 0.5f * g.d.nx * g.h, l = 0.5f * g.d.nz * g.h, u = (g.X(x) - g.ox - w) / w, v = (g.Z(z) - g.oz - l) / l, a = (1 - sqrtf(u * u + v * v)) * w; if (a > 4.f) return 1;
  const float n = clampf((0.6f * fbm(X * 0.34f, 0.3f, Z * 0.34f, seed + 81, 2) + 0.4f * fbm(X * 0.95f, 0.6f, Z * 0.95f, seed + 82, 2) - 0.28f) * 2.4f, 0, 1);
  return smooth01((a + 0.5f - 2.4f * n) / 1.6f);
}

/** Several rockets that strike one after the other in ONE gas: each comes in as the moment of its ignition, computed alone (`form=3 keep=`). */
struct Blow { std::string from; float x, z, t, power; bool flip, in; };

int main(int argc, char **argv) {
  std::string out = argv[1]; std::vector<Blow> blows;
  // blow=<state file, or - = it bursts from one point>,x,z,seconds after the first,1 = mirrored,how strong
  for (int i = 2; i < argc; i++) if (!strncmp(argv[i], "blow=", 5)) {
    std::string s = argv[i] + 5; const size_t e = s.find(','); Blow b; b.from = s.substr(0, e); int f = 0; b.power = 1; sscanf(s.c_str() + e, ",%f,%f,%f,%d,%f", &b.x, &b.z, &b.t, &f, &b.power); b.flip = f; b.in = false; blows.push_back(b); argv[i] = nullptr;
  }
  for (int i = 2; i < argc; i++) { if (!argv[i]) continue; std::string s = argv[i]; size_t e = s.find('='); if (e == std::string::npos || !P.count(s.substr(0, e))) { fprintf(stderr, "unknown value %s\n", argv[i]); return 1; } P[s.substr(0, e)] = atof(s.c_str() + e + 1); }
  mkdir(out.c_str(), 0755); HEAVY = p("heavy");
  const bool group = !blows.empty();
  const float cell = p("cell"), SX = group ? p("sx") : 25.6f, SY = 15.8f, SZ = group ? p("sz") : 25.6f;
  auto cells = [&](float s) { int n = (int)lroundf(s / cell); return (n + 15) / 16 * 16; };
  Gas g(cells(SX), cells(SY), cells(SZ), cell, -SX / 2 + p("midX"), -SZ / 2);
  const Dim &d = g.d;
  g.solid.assign(d.n, 0); g.mg.setMask(g.solid);
  Field T(d.n), S(d.n), F(d.n), G(d.n), D(d.n), E(d.n), ext(d.n), hot(d.n), pale(d.n), open(d.n);
  Field *all[] = {&T, &S, &F, &G, &D, &E};
  const int seed = (int)p("seed") * 977;
  const float IGN = p("ignite");

  // ---- when pictures are taken: dense while things are fast, thinner later; in a group one just before each strike, so that nothing seems to move ahead of it
  std::vector<float> at;
  for (int i = 1; i <= 14; i++) at.push_back(IGN * powf(i / 14.f, 1.25f));
  if (group) { at.clear(); at.push_back(IGN); }
  { float s = 1 / 60.f, step = 1 / 60.f; while (IGN + s < p("end")) { at.push_back(IGN + s); if (group) { float since = 9; for (const Blow &b : blows) if (s >= b.t - 0.02f) since = std::min(since, std::max(0.f, s - b.t)); step = since < 0.13f ? 1 / 45.f : std::min(0.2f, 0.022f + 0.11f * since); for (const Blow &b : blows) { if (s < b.t - 0.003f && s + step > b.t - 0.002f) step = b.t - 0.002f - s; else if (fabsf(s - b.t + 0.002f) < 1e-3f) step = 0.014f; } } else step = s < 0.13f ? 1 / 60.f : std::min(0.2f, step * 1.085f); s += step; } }
  { std::vector<float> k; for (size_t i = at.size() % (size_t)p("every"); i < at.size(); i += (size_t)p("every")) k.push_back(at[i]); at = k; }
  while (p("skip") > 0 && at.size() > 1 && at[0] < p("skip")) at.erase(at.begin());
  if (p("frames") > 0) at.resize(std::min(at.size(), (size_t)p("frames")));
  fprintf(stderr, "grid %d x %d x %d, %zu pictures\n", d.nx, d.ny, d.nz, at.size());

  Lighter L(g);
  FILE *meta = fopen((out + "/meta.jsonl").c_str(), "w");
  // when the gas at each place was born, carried along with it: young fire and old smoke hang side by side
  Field born(group ? d.n : 0);
  auto own = [&](float s, size_t c) { return group ? std::max(0.f, s - born[c]) : s; };
  auto beside = [&](int x, int z) { if (!group) return sqrtf(g.X(x) * g.X(x) + g.Z(z) * g.Z(z)); float q = 1e9f; for (const Blow &b : blows) if (b.in) q = std::min(q, hypotf(g.X(x) - b.x, g.Z(z) - b.z)); return q; };
  // five or six tongues, most of them ahead and aside, as the rocket flew
  auto tongues = [&](const Blow &b, float A, float up) {
    const int seed1 = seed + 131 + (int)(b.t * 100); float k3 = 0.45f + 0.2f * cosf(A) + 0.25f * up;
    for (int i = 0; i < 6; i++) { const float to = (i - 2.5f) * 1.05f + 0.7f * (hash3(i, 7, 2, seed1) - 0.5f), w = 0.2f + 0.2f * hash3(i, 8, 2, seed1), q3 = (A - to) / w; k3 += (0.2f + 0.9f * hash3(i, 9, 2, seed1)) * (0.8f + 0.3f * cosf(to)) * (1 - 0.6f * up) * expf(-q3 * q3); }
    return k3;
  };
  auto enter = [&](Blow &b) {
    if (b.from == "-") {
      // It bursts from one point into the smoke that hangs there: a small ball of hot gas that grows by itself, here more and there less, and so shoves the smoke. Nothing has moved before.
      const float R1 = p("shotR"), sd = b.flip ? -1.f : 1.f; const int seed1 = seed + 131 + (int)(b.t * 100);
      g.each([&](int x, int y, int z, size_t c) {
        const float X = g.X(x) - b.x, Y = g.Y(y) - p("shotHigh") * (b.power > 1.05f ? 3.5f : 1.f), Z = (g.Z(z) - b.z) * sd; if (fabsf(X) > 2 * R1 || fabsf(Z) > 2 * R1) return;
        const float r = sqrtf(X * X + Y * Y + Z * Z) / R1 / (0.75f + 0.5f * vnoise(X * 1.7f, Y * 1.7f, Z * 1.7f, seed1)); if (r > 1) return;
        const float k3 = tongues(b, atan2f(Z, X), std::max(0.f, Y) / (R1 + 0.01f));
        const float n1 = 0.6f + 0.8f * fbm(X * 2.2f + 9, Y * 2.2f, Z * 2.2f, seed1 + 1, 3);
        E[c] = p("shotGrow") * b.power * k3 * n1; const float cold = fbm(X * 4.5f + 3, Y * 4.5f, Z * 4.5f, seed1 + 3, 2); T[c] = p("shotHeat") * (0.35f + 1.3f * cold); G[c] = p("shotRich") * (0.5f + fbm(X * 2.6f, Y * 2.6f, Z * 2.6f, seed1 + 2, 3)); S[c] = p("shotSoot") * (2.f - 2.f * cold); D[c] = F[c] = 0; born[c] = b.t; g.v[c] += p("leap") + p("stir") * (fbm(X * 2, Y * 2 + 30, Z * 2, seed1 + 5, 2) - 0.5f) * 2; g.u[c] += p("stir") * (fbm(X * 2, Y * 2, Z * 2, seed1 + 6, 2) - 0.5f) * 2; g.w[c] += p("stir") * (fbm(X * 2, Y * 2, Z * 2 + 30, seed1 + 7, 2) - 0.5f) * 2;
      });
      b.in = true; return;
    }
    const int n1 = cells(25.6f), n2 = cells(15.8f); const Dim q(n1, n2, n1); std::vector<std::vector<float>> in(8, std::vector<float>(q.n)); // S D T G F u v w
    FILE *f = fopen(b.from.c_str(), "rb"); if (!f) { fprintf(stderr, "no %s\n", b.from.c_str()); exit(1); }
    for (auto &v : in) if (fread(v.data(), 4, q.n, f) != q.n) { fprintf(stderr, "%s has another size\n", b.from.c_str()); exit(1); } fclose(f);
    const int ox = (int)lroundf((b.x - 12.8f - g.ox) / cell), oz = (int)lroundf((b.z - 12.8f - g.oz) / cell);
#pragma omp parallel for schedule(static)
    for (int y = 1; y <= std::min(d.ny, n2); y++) for (int z = 1; z <= n1; z++) for (int x = 1; x <= n1; x++) {
      const int X = x + ox, Z = (b.flip ? n1 + 1 - z : z) + oz; if (X < 1 || Z < 1 || X > d.nx || Z > d.nz) continue;
      const size_t a = q.id(x, y, z), c = d.id(X, y, Z); const float F1 = in[4][a], w = std::min(1.f, F1 * 1.6f), side = b.flip ? -1.f : 1.f;
      // its gas takes the place of what hangs there, most of which it carries along
      const float hung = std::min(1.f, 8 * (S[c] + T[c] + D[c])); born[c] += std::max(std::min(1.f, F1 * 12), (1 - hung) * smooth01((10 - hypotf(g.X(X) - b.x, g.Z(Z) - b.z)) / 3)) * (b.t - born[c]);
      const float keep = 1 - w; for (Field *h : {&S, &D, &G, &T}) (*h)[c] *= keep;
      F[c] = std::max(F[c], F1); g.u[c] += w * in[5][a]; g.v[c] += w * in[6][a]; g.w[c] += w * side * in[7][a];
    }
    b.in = true;
  };
  float t = group ? IGN : 0; size_t shot = 0; double t0 = omp_get_wtime(); int steps = 0;
  const bool again = p("again") > 0; Field *whole[] = {&S, &D, &T, &G, &F, &g.u, &g.v, &g.w};
  auto state = [&](const char *mode) {
    char n[64]; snprintf(n, sizeof n, "/s%03zu.bin", shot); FILE *f = fopen((out + n).c_str(), mode); if (!f) return false;
    for (Field *q : whole) if ((*mode == 'r' ? fread(q->d, 4, d.n, f) : fwrite(q->d, 4, d.n, f)) != d.n) { fprintf(stderr, "state %zu is broken\n", shot); exit(1); }
    fclose(f); return true;
  };
  while (shot < at.size()) {
    if (again) { if (!state("rb")) { shot++; continue; } t = at[shot]; } else {
    for (Blow &b : blows) if (!b.in && t - IGN + 1e-4f >= b.t) enter(b);
    const float dt = std::min(std::min(1 / 40.f, 2.6f * cell / std::max(1.f, g.maxv)), at[shot] - t + 1e-6f), s = t - IGN;
    // ---- sources and chemistry
    const float R0 = p("mistR"), V0 = p("spray");
    g.div.fill(0);
    const int form = (int)p("form");
    // where cans burst: place, seconds, size
    static std::vector<std::array<float, 4>> cans;
    if (cans.empty() && !group) {
      if (form == 0) cans.push_back({0, 0, 0, 1});
      if (form == 3) cans.push_back({-1.2f, 0, 0, 1});
      if (form == 1) for (int i = 0; i < 9; i++) cans.push_back({(i / 8.f - 0.5f) * p("long"), 0.5f * (hash3(i, 3, 1, seed) - 0.5f), 0.028f * i, 0.62f + 0.24f * hash3(i, 5, 1, seed) + 0.2f * (i > 3)});
      if (form == 2) { cans.push_back({0, 0, 0, 0.8f}); for (int i = 0; i < 6; i++) { float a = (i + 0.35f * (hash3(i, 1, 1, seed) - 0.5f)) * 1.0472f + 0.3f, r = p("cans") * (0.86f + 0.3f * hash3(i, 2, 1, seed)); cans.push_back({cosf(a) * r, sinf(a) * r, 0.05f + 0.13f * hash3(i, 4, 1, seed), 0.62f + 0.16f * hash3(i, 6, 1, seed)}); } }
    }
    for (size_t n = 0; n < cans.size(); n++) {
      const auto &q0 = cans[n]; const float ct = t - q0[2], z1 = q0[3]; if (ct < 0) continue;
      const float T1 = p("sprayT") * z1;
      if (ct < T1) {
        const float k = 1 - 0.5f * ct / T1, R1 = R0 * z1;
        g.each([&](int x, int y, int z, size_t c) {
          float X = g.X(x) - q0[0], Y = g.Y(y), Z = g.Z(z) - q0[1]; if (fabsf(X) > R1 || fabsf(Z) > R1) return; float r = sqrtf(X * X + Y * Y * 1.6f + Z * Z); if (r > R1) return;
          // the canister tears open unevenly: many small jets of different strength, slow in the middle, fast outside
          float a = atan2f(Z, X) + n * 1.7f, e = p("jet1"), q = t * 2.f;
          if (form == 0) a += 0.5f * sinf(2 * a + 0.7f) + 6.f * (vnoise(X * 1.3f + 9, 1, Z * 1.3f, seed + 5) - 0.5f); // no two jets alike: even ones would give the dome corners
          float j = p("jet0") * (1 + e * (0.30f * sinf(5 * a + 1.1f + q) + 0.26f * sinf(8 * a + 4.0f - q) + 0.24f * sinf(13 * a + 2.2f) + 0.3f * sinf(3 * a + 0.4f) + 0.5f * (vnoise(X * 6, Y * 6, Z * 6 + t * 20, seed + 3) - 0.5f)));
          j *= 0.35f + 0.95f * r / R1;
          if (form == 3) {
            // four or five tongues, ahead and aside, none like the other
            const float A = atan2f(Z, X); float k3 = p("back") + 0.35f * powf(0.5f + 0.5f * cosf(A), 1.5f);
            for (int i = 0; i < 5; i++) { const float to = (i - 2) * 0.62f + 0.5f * (hash3(i, 7, 2, seed) - 0.5f), w = 0.2f + 0.2f * hash3(i, 8, 2, seed), q3 = (A - to) / w; k3 += (0.35f + 0.9f * hash3(i, 9, 2, seed)) * (i == 0 || i == 4 ? 0.75f : 1.f) * expf(-q3 * q3); }
            j = (0.35f + 0.95f * r / R1) * p("ahead") * k3 * (0.8f + 0.4f * vnoise(X * 6, Y * 6, Z * 6 + t * 20, seed + 3));
          }
          float rr = std::max(0.15f, sqrtf(X * X + Z * Z)), V = V0 * (0.4f + 0.6f * z1);
          g.u[c] = X / rr * V * j * k + (form == 1 ? 7.f * k : 0.f); g.w[c] = Z / rr * V * j * k * (form == 1 ? 1.15f : 1.f); g.v[c] = std::max(g.v[c], 1.6f * k * j);
          F[c] = std::max(F[c], 1.0f); g.div[c] = p("sprayDiv") * (0.4f + 0.6f * z1);
        });
      }
      // ... and goes on leaking for a while, so the middle of the mist does not run empty
      else if (ct < p("leak")) g.each([&](int x, int y, int z, size_t c) { float X = g.X(x) - q0[0], Y = g.Y(y), Z = g.Z(z) - q0[1]; if (X * X + Y * Y + Z * Z > 0.8f * z1 * z1) return; F[c] = std::max(F[c], 0.8f); g.div[c] = 14 * (1 - ct / p("leak")); });
    }
    // the tongues of a young fire shoot out for a moment, each by its own strength
    for (const Blow &b : blows) if (b.from == "-" && b.in && s - b.t < p("kickT")) {
      const float sd = b.flip ? -1.f : 1.f, a = p("kick") * b.power * dt * (1 - (s - b.t) / p("kickT"));
      g.each([&](int x, int y, int z, size_t c) {
        if (T[c] < 0.3f || own(s, c) > s - b.t + 0.03f) return; const float X = g.X(x) - b.x, Y = g.Y(y), Z = (g.Z(z) - b.z) * sd, r = sqrtf(X * X + Y * Y + Z * Z) + 0.2f; if (r > 11) return;
        const float k3 = tongues(b, atan2f(Z, X), Y / r) - 0.35f, n1 = 0.3f + 1.4f * vnoise(X * 0.9f, Y * 0.9f, Z * 0.9f, seed + 71); g.u[c] += a * k3 * n1 * X / r; g.v[c] += a * n1 * p("kickUp") * Y / r; g.w[c] += a * k3 * n1 * sd * Z / r;
        // and its skin is rough from the first moment on, in lumps of three sizes
        const float b1 = p("rough") * dt * (1 - (s - b.t) / p("kickT")); float amp = 1, fr = 0.8f;
        for (int o = 0; o < 3; o++, amp *= 0.8f, fr *= 2.1f) { const float qx = X * fr, qy = Y * fr, qz = Z * fr, qt = s * 9 + o * 7; g.u[c] += b1 * amp * (vnoise(qx, qy + qt, qz, seed + 81) - 0.5f); g.v[c] += b1 * amp * (vnoise(qx, qy, qz + qt, seed + 82) - 0.5f); g.w[c] += b1 * amp * (vnoise(qx + qt, qy, qz, seed + 83) - 0.5f); }
      });
    }
    // the earth it tears out: narrow jets, dark and cold, faster than the fire
    if (form == 3 && !group && s > -0.02f && s < 0.16f) {
      const int n = (int)p("earth"); const float fall = 1 - 0.55f * std::max(0.f, s) / 0.16f;
      for (int i = 0; i < n; i++) {
        const float a = (i + 0.7f * (hash3(i, 21, 3, seed) - 0.5f)) * 6.2832f / n, fw = 0.5f + 0.5f * cosf(a), up = 0.3f + 0.5f * hash3(i, 22, 3, seed), V = p("earthV") * (0.45f + 0.55f * fw) * (0.6f + 0.6f * hash3(i, 23, 3, seed)) * fall, rad = (0.2f + 0.16f * hash3(i, 24, 3, seed)) * (0.7f + 0.6f * vnoise(t * 40, i * 3.1f, 0.5f, seed + 31)), ch = cosf(up), sh = sinf(up);
        g.each([&](int x, int y, int z, size_t c) {
          const float X = g.X(x) + 0.8f, Y = g.Y(y) - 0.2f, Z = g.Z(z); if (fabsf(X) > 2.6f || fabsf(Z) > 2.6f || Y > 2.6f) return;
          const float l = X * cosf(a) * ch + Y * sh + Z * sinf(a) * ch; if (l < 0.3f || l > 2.3f) return;
          const float ox = X - l * cosf(a) * ch, oy = Y - l * sh, oz = Z - l * sinf(a) * ch, rr = sqrtf(ox * ox + oy * oy + oz * oz) / rad; if (rr > 1.2f) return;
          const float k = smooth01((1.2f - rr) / 0.5f);
          g.u[c] += k * (V * cosf(a) * ch - g.u[c]); g.v[c] += k * (V * sh - g.v[c]); g.w[c] += k * (V * sinf(a) * ch - g.w[c]);
          D[c] = std::max(D[c], 2.6f * k * (0.35f + 1.1f * vnoise(X * 4, Y * 4 + t * 60, Z * 4, seed + 32))); F[c] *= 1 - k; G[c] *= 1 - k; T[c] *= 1 - 0.9f * k;
        });
      }
    }
    const float front = s * p("front"), kb = p("burn"), smallS = p("slow");
    if (s > 0) {
      double burnt = 0;
#pragma omp parallel for schedule(static) reduction(+ : burnt)
      for (int y = 1; y <= d.ny; y++) for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
        size_t c = d.id(x, y, z);
        float f = F[c], gs = G[c]; if (f < 1e-4f && gs < 1e-4f) continue;
        float X = g.X(x), Z = g.Z(z), rr = sqrtf((X - p("offX")) * (X - p("offX")) + (Z - p("offZ")) * (Z - p("offZ")));
        if (group) { rr = 1e9f; for (const Blow &b : blows) if (b.in) rr = std::min(rr, std::max(0.f, hypotf(X - b.x, Z - b.z) - (s - b.t) * p("front")) + front); }
        bool lit = rr < front * (0.55f + 0.9f * fbm(X * 0.8f, Z * 0.8f, 3, seed + 9, 3)) || T[c] > 0.3f;
        if (group) lit = rr < front + 0.5f + 1.5f * vnoise(X * 0.8f, Z * 0.8f, 3, seed + 9) || T[c] > 0.3f;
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
      const float mix = p("mix"), thin = p("thin") + p("thinLate") * std::max(0.f, s - 2);
      g.each([&](int x, int y, int z, size_t c) {
        const float so = own(s, c), cs = std::max(0.f, so) / p("coolT"), cool = (p("coolLate") + (p("cool") - p("coolLate")) * expf(-cs * cs)) * (0.25f + 0.75f * smooth01((so - 0.08f) / p("hold")));
        float see = 0.2f * o[cd.id((x + 1) / q, (y + 1) / q, (z + 1) / q)], h = T[c];
        T[c] = h / powf(1 + 3 * (cool * see) * h * h * h * dt, 1 / 3.f) * (1 - mix * dt);
        if (group && so > 0.4f && S[c] > 0.004f) {
          // what is shoved aside piles up; what is lifted off the top of a young fire is torn into rags and goes to the sides with the rest
          const float V = g.v[c], H = sqrtf(g.u[c] * g.u[c] + g.w[c] * g.w[c]), on = smooth01((V - 1.5f) / 5) * smooth01((V - 0.6f * H) / 3 + 0.5f);
          if (on > 0) S[c] *= expf(-p("open") * dt * on * 2 * smooth01((fbm(g.X(x) * 0.7f, g.Y(y) * 0.4f, g.Z(z) * 0.7f, seed + 401, 3) - 0.3f) / 0.35f));
          if (S[c] < 1.4f) S[c] *= 1 + p("squeeze") * dt * 6 * smooth01((H - 3) / 9) * (1 - on);
        }
        S[c] *= 1 - thin * dt; D[c] *= 1 - (1.4f * thin + (p("falls") > 0 ? 0.9f : 0.f)) * dt; if (so > 0.3f) F[c] *= 1 - 3 * dt;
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
      if (p("falls") > 0) g.each([&](int, int y, int, size_t c) { if (y > 1) g.v[c] -= dt * p("falls") * std::min(1.f, D[c]) * (1 - std::min(1.f, 2 * T[c])); });
      if (dr < 1) g.each([&](int, int y, int, size_t c) { float b = br * smooth01((g.Y(y) - 0.5f) / 4.f); g.u[c] = b + (g.u[c] - b) * dr; g.v[c] *= dr; g.w[c] *= dr; });
      // the night air lies in layers: from `calm` up it holds the smoke back more and more, so the cloud comes to rest
      // and rolls over by itself, well below the lid of the box (against the lid it would go flat like a board)
      g.each([&](int, int y, int, size_t c) { float k = smooth01((g.Y(y) - calm) / over); if (k > 0 && g.v[c] > 0) g.v[c] *= expf(-calmK * k * dt); });
#pragma omp parallel for schedule(static)
      for (int z = 1; z <= d.nz; z++) for (int x = 1; x <= d.nx; x++) {
        size_t c = d.id(x, 1, z); if (g.solid[c]) continue;
        size_t e = d.id(x, 3, z); float U = g.u[e], W = g.w[e], q = sqrtf(U * U + W * W);
        float k = std::max(0.f, q - 2.5f) * lift * dt * 0.35f * (1 - smooth01((own(s, c) - 1.f) / 0.8f)) * (1 - smooth01((beside(x, z) - 5.f) / 3.5f)) * (0.4f + 1.2f * vnoise(g.X(x) * 1.4f, g.Z(z) * 1.4f, 0.5f, seed + 77));
        D[c] = std::min(1.6f, D[c] + k); D[c + d.sy] = std::min(1.6f, D[c + d.sy] + k * 0.6f);
      }
      // stirring: a noise force where there is gas; the pressure solve keeps only its rolling part
      const float tb = p("turb") * dt;
      if (tb > 0) g.each([&](int x, int y, int z, size_t c) {
        float m = std::min(1.f, F[c] * 1.5f + T[c] + p("tear") * D[c] + p("roll") * S[c]); if (m < 0.02f) return;
        float X = g.X(x), Y = g.Y(y), Z = g.Z(z), sp2 = std::min(3.f, 0.25f * (fabsf(g.u[c]) + fabsf(g.v[c]) + fabsf(g.w[c])));
        float k = tb * m * (1 + 2 * sp2) * expf(-0.5f * sp2 * sp2), q = 1.15f, tt = t * 1.7f;
        g.u[c] += k * (fbm(X * q, Y * q + tt, Z * q, seed + 201, 4) - 0.5f) * 4; g.w[c] += k * (fbm(X * q + 40, Y * q - tt, Z * q, seed + 202, 4) - 0.5f) * 4; g.v[c] += k * (fbm(X * q, Y * q + 30, Z * q + tt, seed + 203, 4) - 0.5f) * 4;
      });
      // the sides of the box: smoke that gets there thins out softly instead of being cut off along a straight line
      g.each([&](int x, int, int z, size_t c) {
        float a = std::min(std::min(x, d.nx + 1 - x), std::min(z, d.nz + 1 - z)) * cell; if (a > 2.4f) return;
        float k = expf(-6 * (1 - a / 2.4f) * (1 - a / 2.4f) * dt); S[c] *= k; D[c] *= k; T[c] *= k; G[c] *= k; F[c] *= k;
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
    if (group) g.advect(born, 0, 0.f);
    // the three velocity parts move together: keep the old ones until all are done (advect swaps in place, the path is fixed)
    g.advect(g.u, 1); g.advect(g.v, 2); g.advect(g.w, 3);
    t += dt; steps++;
    if (steps % 20 == 0) fprintf(stderr, "t %.3f  dt %.4f  fastest %.1f  [%.0f s, %d steps]\n", t, dt, g.maxv, omp_get_wtime() - t0, steps);
    if (t + 1e-5f < at[shot]) continue;
    if (p("keep") > 0 && at[shot] >= p("keep")) state("wb");
    }

    // ---- the picture
    const float s = at[shot] - IGN;
    g.walls();
    // while the fire burns inside, stirred smoke covers less and lets its light out; when the fire is gone it hangs there heavy and black
    const float ms = p("mistSigma"), ds = p("dustSigma");
    // at the end the smoke blurs, as much as it will be blurred on the coarser grid of the late front that takes it over: seen at once, it would jump
    const float blur = smooth01((s - p("blurFrom")) / p("blurOver")); Field soft;
    if (blur > 0) {
      soft.alloc(d.n); Field next(d.n); memcpy(soft.d, S.d, 4 * d.n);
      for (int i = 0; i < 6; i++) for (int o : {1, d.sz, d.sy}) { g.each([&](int, int, int, size_t c) { next[c] = soft[c] + 0.25f * blur * (soft[c - o] - 2 * soft[c] + soft[c + o]); }); soft.swap(next); }
    }
    const Field &so_ = blur > 0 ? soft : S;
    g.each([&](int x, int y, int z, size_t c) { const float s1 = own(s, c), hv = smooth01((s1 - p("heavyFrom")) / p("heavyOver")), sg = p("sigma") + (p("sigmaLate") - p("sigma")) * smooth01((s1 - 1.f) / 2.2f);
      const float clear = group ? smooth01((so_[c] - p("haze") * 0.4f) / p("haze")) : 1.f;
      float k = rim(g, x, y, z, seed) * clear, so = k * heavySoot(so_[c] + (group ? 0.f : hv * middle(g, x, y, z)), sg, hv), a = k * ms * F[c], b = (group ? rim(g, x, y, z, seed) : k) * ds * D[c]; hot[c] = so + k * 0.6f * G[c] * T[c]; pale[c] = a + b; ext[c] = so + a + b + k * 0.2f * G[c]; });
    const bool fire = s > 0;
    Field shine(group ? d.n : 0); if (group) g.each([&](int, int, int, size_t c) { shine[c] = T[c] * (1 - p("dies") * smooth01((own(s, c) - 0.9f) / 1.7f)); });
    const Field &heat = group ? shine : T;
    L.prepare(ext, fire ? &heat : nullptr, &hot, p("fire"), p("albedo"));
    // the window: just big enough for what there is, so small moments get all the pixels
    float x0 = 1e9f, x1 = -1e9f, v0 = 1e9f, v1 = -1e9f;
    for (int y = 1; y <= d.ny; y += 2) for (int z = 1; z <= d.nz; z += 2) for (int x = 1; x <= d.nx; x += 2) if (ext[d.id(x, y, z)] > 0.06f) { float V = g.Z(z) * SIN_T - g.Y(y) * COS_T; x0 = std::min(x0, g.X(x)); x1 = std::max(x1, g.X(x)); v0 = std::min(v0, V); v1 = std::max(v1, V); }
    if (x1 < x0) { x0 = v0 = -1; x1 = v1 = 1; }
    float size = std::max(std::max(x1 - x0, v1 - v0) + 0.8f, 3.f), cx = (x0 + x1) / 2, cv = (v0 + v1) / 2;
    const int N = (int)p("pic"); Shot pic(N, N);
    L.shoot(pic, cx, cv, size, size, ext, fire ? &heat : nullptr, &pale, p("albedo"));
    char name[64]; snprintf(name, sizeof name, "/f%03zu.raw", shot); FILE *f = fopen((out + name).c_str(), "wb");
    for (auto &q : pic.c) fwrite(q.data(), 4, q.size(), f);
    fclose(f);
    Glow G1 = fire ? glowSum(L, heat) : Glow{};
    auto B = balls(g, ext, 10);
    fprintf(meta, "{\"i\":%zu,\"t\":%.4f,\"n\":%d,\"cx\":%.4f,\"cv\":%.4f,\"size\":%.4f,\"power\":[%.3f,%.3f,%.3f,%.3f,%.3f,%.3f],\"at\":[%.3f,%.3f,%.3f],\"heat\":%.4f,\"balls\":[", shot, at[shot], N, cx, cv, size, G1.power[0], G1.power[1], G1.power[2], G1.power[3], G1.power[4], G1.power[5], G1.x, G1.y, G1.z, G1.heat);
    for (size_t i = 0; i < B.size(); i++) fprintf(meta, "%s[%.2f,%.2f,%.2f,%.3f,%.4f]", i ? "," : "", B[i].x, B[i].y, B[i].z, B[i].r, B[i].k);
    fprintf(meta, "]}\n"); fflush(meta);
    fprintf(stderr, "picture %zu/%zu at %.3f  window %.1f  power up %.1f side %.1f  [%.0f s, %d steps]\n", shot + 1, at.size(), t, size, G1.power[ABOVE], G1.power[EAST], omp_get_wtime() - t0, steps);
    shot++;
  }
  fclose(meta);
}
