// The dusty air of a shot, computed apart from the picture: how much light the dust scatters toward the eye along every
// ray, and how much of what lies behind comes through. Cones of searchlights are integrated only where a ray is inside
// them, with a shadow map each; so it has no grain and takes seconds, where a path tracer takes minutes.
//   g++ -O3 -march=native -ffast-math -fopenmp -shared -fPIC -o air.so air.cpp
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>
namespace {
struct V { float x, y, z; };
inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline V operator*(V a, float k) { return {a.x * k, a.y * k, a.z * k}; }
inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
constexpr int N = 128;
std::vector<float> grain;
uint32_t mix(uint32_t h) { h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; h *= 3266489917u; return h ^ (h >> 16); }
/** A block of noise that repeats, of five octaves. */
void fill() {
  if (!grain.empty()) return;
  std::vector<float> g(N * N * N, 0.f);
  float amp = 1, sum = 0;
  for (int o = 0, n = 8; o < 5; o++, n *= 2, amp *= 0.55f) {
    sum += amp;
    auto at = [&](int i, int j, int k) { return (mix((i % n) + 157u * (j % n) + 113237u * (k % n) + 7919u * o) & 0xffff) / 65535.f; };
#pragma omp parallel for
    for (int z = 0; z < N; z++) for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
      float fx = float(x) * n / N, fy = float(y) * n / N, fz = float(z) * n / N;
      int i = fx, j = fy, k = fz;
      auto s = [](float t) { return t * t * (3 - 2 * t); };
      float u = s(fx - i), v = s(fy - j), w = s(fz - k), r = 0;
      for (int c = 0; c < 8; c++) r += at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2)) * (c & 1 ? u : 1 - u) * (c >> 1 & 1 ? v : 1 - v) * (c >> 2 ? w : 1 - w);
      g[(z * N + y) * N + x] += amp * r;
    }
  }
  for (auto &v : g) v /= sum;
  grain = g;
}
inline float look(V p) {
  p = p * float(N);
  float fx = std::floor(p.x), fy = std::floor(p.y), fz = std::floor(p.z), u = p.x - fx, v = p.y - fy, w = p.z - fz;
  int i = int(fx) & (N - 1), j = int(fy) & (N - 1), k = int(fz) & (N - 1), I = (i + 1) & (N - 1), J = (j + 1) & (N - 1), K = (k + 1) & (N - 1);
  auto a = [&](int x, int y, int z) { return grain[(z * N + y) * N + x]; };
  float c0 = (a(i, j, k) * (1 - u) + a(I, j, k) * u) * (1 - v) + (a(i, J, k) * (1 - u) + a(I, J, k) * u) * v;
  float c1 = (a(i, j, K) * (1 - u) + a(I, j, K) * u) * (1 - v) + (a(i, J, K) * (1 - u) + a(I, J, K) * u) * v;
  return c0 * (1 - w) + c1 * w;
}
struct Air { float thick, low, height, rough, time, wx, wy, age, ox, oy, dx, dy, blown; };
/** Dust that a shot has torn off the ground along its line: two walls of it that roll away to both sides, thin out and hang. */
inline float torn(V p, const Air &a) {
  const float x = p.x - a.ox, y = p.y - a.oy, along = x * a.dx + y * a.dy, off = x * a.dy - y * a.dx, side = off < 0 ? -1.f : 1.f;
  if (along < -2.5f || p.z > 6) return 0;
  const float r = 0.4f + 4.4f * (1 - std::exp(-1.5f * a.age)), w = 0.6f + 1.5f * (1 - std::exp(-1.4f * a.age)), H = 0.30f + 2.1f * (1 - std::exp(-1.7f * a.age));
  const float d = (std::fabs(off) - r) / w, z = std::max(0.f, p.z) / H, f = off / (r + 0.4f);
  const float form = (std::exp(-d * d) + 0.35f * std::exp(-f * f)) * std::exp(-z * z);
  if (form < 0.004f) return 0;
  const V q{p.x - a.dy * side * r * 0.85f, p.y + a.dx * side * r * 0.85f, p.z - 0.8f * H + 0.3f * side};
  const float n = 0.55f * look(q * (1 / 5.1f)) + 0.45f * look((q + V{1.7f, 3.3f, 0.4f * a.age}) * (1 / 1.7f));
  const float s = std::clamp((along + 2.5f) / 4, 0.f, 1.f);
  return a.blown * std::min(1.f, a.age / 0.09f) * std::exp(-0.45f * a.age) * s * s * (3 - 2 * s) * form * std::clamp((n - 0.40f) * 6, 0.f, 1.7f);
}
/** How thick the dust is at a place: heavier near the ground, in drifts that the wind carries along. */
inline float dust(V p, const Air &a) {
  V q{p.x - a.wx * a.time, p.y - a.wy * a.time, p.z * 1.6f - 0.10f * a.time};
  float big = look(q * (1 / 9.f)), small = look((q + V{3.1f, 7.7f, 1.3f - 0.2f * a.time}) * (1 / 2.3f));
  float n = std::max(0.f, (0.62f * big + 0.38f * small - 0.5f) * a.rough + 0.5f) * 2;
  n = n * n * 0.6f + n * 0.4f;
  return a.thick * n * (1 + a.low * std::exp(-std::max(0.f, p.z) / a.height)) + (a.age > 0 ? torn(p, a) : 0.f);
}
inline float phase(float c, float g) { float d = 1 + g * g - 2 * g * c; return (1 - g * g) / (d * std::sqrt(d)) * 0.0796f; }
}  // namespace

extern "C" {
/** Along the ray of every pixel. cam: eye 3, right 3, up 3, forward 3, tan of half the view across and up.
 *  spots: 13 each: at 3, direction 3, cos outer, cos inner, colour 3, tan of the shadow map, bias. maps: S x S depths along each axis.
 *  glows: 9 each: at 3, colour 3, softness, how much the dust shows in it, how far it reaches. air: thick, low, height, rough, time, wind 2, far, then the dust of a shot:
 *  seconds since (below 0: none), where its line begins 2, its direction 2, how thick. sky: 3. */
void march(int w, int h, const float *depth, const float *cam, int ns, const float *spots, int S, const float *maps, int ng, const float *glows, const float *par, const float *sky, int steps, float *light, float *through) {
  fill();
  const Air air{par[0], par[1], par[2], par[3], par[4], par[5], par[6], par[8], par[9], par[10], par[11], par[12], par[13]};
  const float far = par[7];
  auto vec = [](const float *p) { return V{p[0], p[1], p[2]}; };
  const V eye = vec(cam), right = vec(cam + 3), up = vec(cam + 6), fwd = vec(cam + 9);
#pragma omp parallel for schedule(dynamic, 8)
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
    V d = fwd + right * ((2 * (x + 0.5f) / w - 1) * cam[12]) + up * ((1 - 2 * (y + 0.5f) / h) * cam[13]);
    const float len = std::sqrt(dot(d, d)), end = std::min(far, depth[y * w + x] * len);
    d = d * (1 / len);
    const float jit = (mix(x * 1973u + y * 9277u + uint32_t(par[4] * 24 + 0.5f) * 26699u) & 0xffff) / 65535.f;
    // What the dust takes away on the way to the eye, at a few places along the ray.
    constexpr int K = 24;
    float tau[K + 1] = {0};
    for (int i = 0; i < K; i++) { float a = end * i * i / (K * K), b = end * (i + 1) * (i + 1) / (K * K); tau[i + 1] = tau[i] + (b - a) * dust(eye + d * ((a + b) / 2), air); }
    auto seen = [&](float t) { float u = std::sqrt(std::clamp(t / end, 0.f, 1.f)) * K; int i = std::min(K - 1, int(u)); return std::exp(-(tau[i] + (tau[i + 1] - tau[i]) * (u - i))); };
    const float T = std::exp(-tau[K]);
    V sum = vec(sky) * (1 - T);
    for (int s = 0; s < ns; s++) {
      const float *L = spots + 13 * s;
      const V at = vec(L), axis = vec(L + 3), col = vec(L + 8), o = eye - at;
      const float co = L[6], ci = L[7], c2 = co * co, dv = dot(d, axis), ov = dot(o, axis);
      const float A = dv * dv - c2, B = dv * ov - c2 * dot(o, d), C = ov * ov - c2 * dot(o, o), D = B * B - A * C;
      float cuts[4] = {0, 0, 0, end};
      int nc = 1;
      if (D > 0 && std::fabs(A) > 1e-7f) { float q = std::sqrt(D), r0 = (-B - q) / A, r1 = (-B + q) / A; if (r0 > r1) std::swap(r0, r1); if (r0 > 0 && r0 < end) cuts[nc++] = r0; if (r1 > 0 && r1 < end) cuts[nc++] = r1; }
      cuts[nc] = end;
      V u = std::fabs(axis.z) < 0.99f ? V{axis.y, -axis.x, 0} : V{0, axis.z, -axis.y};
      u = u * (1 / std::sqrt(dot(u, u)));
      const V v{u.y * axis.z - u.z * axis.y, u.z * axis.x - u.x * axis.z, u.x * axis.y - u.y * axis.x};
      for (int c = 0; c < nc; c++) {
        const float a = cuts[c], b = cuts[c + 1];
        const V m = o + d * ((a + b) / 2);
        const float ma = dot(m, axis);
        if (b - a < 1e-4f || ma <= 0 || ma * ma < c2 * dot(m, m)) continue;
        // Steps are even in angle as seen from the lamp: close together where the light is strong.
        const float near = -dot(o, d), D0 = std::sqrt(std::max(1e-4f, dot(o, o) - near * near)), ta = std::atan((a - near) / D0), tb = std::atan((b - near) / D0);
        float acc = 0;
        for (int i = 0; i < steps; i++) {
          const float th = ta + (tb - ta) * (i + jit) / steps, t = near + D0 * std::tan(th), dt = D0 * (1 + (t - near) * (t - near) / (D0 * D0)) * (tb - ta) / steps;
          const V p = eye + d * t, q = p - at;
          const float r2 = dot(q, q), r = std::sqrt(r2), z = dot(q, axis), cs = z / r;
          if (z < 0.02f) continue;
          const float px = (dot(q, u) / z / L[11] * 0.5f + 0.5f) * S, py = (dot(q, v) / z / L[11] * 0.5f + 0.5f) * S;
          float lit = 0;
          for (int k = 0; k < 4; k++) { const int ix = std::clamp(int(px - 0.75f + 0.5f * k), 0, S - 1), iy = std::clamp(int(py - 0.75f + (k * 7 % 4) * 0.5f), 0, S - 1); lit += z < maps[(s * S + iy) * S + ix] + L[12] ? 0.25f : 0; }
          if (lit <= 0) continue;
          float e = std::clamp((cs - co) / (ci - co), 0.f, 1.f);
          e = e * e * (3 - 2 * e);
          const float cosine = -dot(q, d) / r;  // light goes along q, and toward the eye along -d
          acc += lit * e / (r2 + 0.02f) * dust(p, air) * seen(t) * std::exp(-0.7f * air.thick * r) * (0.75f * phase(cosine, 0.62f) + 0.25f * phase(cosine, -0.1f)) * dt;
        }
        sum = sum + col * acc;
      }
    }
    for (int s = 0; s < ng; s++) {
      const float *G = glows + 9 * s;
      const V o = vec(G) - eye;
      const float tc = dot(o, d), dist = std::sqrt(std::max(0.f, dot(o, o) - tc * tc)), D0 = std::sqrt(dist * dist + G[6] * G[6]);
      if (dist > 5 * G[8]) continue;
      const float ta = std::atan(-tc / D0), tb = std::atan((end - tc) / D0);
      float acc = 0;
      constexpr int M = 8;
      for (int i = 0; i < M; i++) {
        const float t = tc + D0 * std::tan(ta + (tb - ta) * (i + jit) / M);
        acc += (air.thick * (1 - G[7]) + G[7] * dust(eye + d * t, air)) * seen(t) * std::exp(-std::sqrt(D0 * D0 + (t - tc) * (t - tc)) / G[8]);
      }
      sum = sum + vec(G + 3) * (acc * (tb - ta) / M / D0 * 0.0796f);
    }
    light[3 * (y * w + x)] = sum.x; light[3 * (y * w + x) + 1] = sum.y; light[3 * (y * w + x) + 2] = sum.z;
    through[y * w + x] = T;
  }
}
}
