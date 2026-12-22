// Original cinematic soundtrack for the how-to-use video, synthesised from scratch (no samples):
// ticking clock, string ostinato, organ, low brass and drums in one long build to the last steps.
// Follows scenes.txt: chords change with the steps, and each on-screen tap gets a soft note.
// 120 BPM, so every step boundary (3.5 s intro, 5 or 6 s steps) falls on a beat.
// Build: g++ -O2 -std=c++17 music.cpp -o music      Run: ./music shots/scenes.txt music.wav
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <fstream>
#include <random>
#include <sstream>
#include <string>
#include <vector>
static const int SR = 48000;
static const double PI = 3.14159265358979, INTRO = 3.5, OUTRO = 5.0, BEAT = 0.5;
static std::vector<float> L, R, SL, SR_;  // dry left/right, reverb send left/right
static double hz(double m) { return 440 * std::pow(2, (m - 69) / 12); }
static void put(size_t i, double v, double pan, double send) {
  if (i >= L.size()) return;
  double l = std::cos((pan + 1) * PI / 4), r = std::sin((pan + 1) * PI / 4);
  L[i] += v * l; R[i] += v * r; SL[i] += v * l * send; SR_[i] += v * r * send;
}

static double blep(double p, double d) { if (p < d) { p /= d; return p + p - p * p - 1; } if (p > 1 - d) { p = (p - 1) / d; return p * p + p + p + 1; } return 0; }
// bowed or blown section: detuned saws through a resonant-free low-pass whose cutoff follows the envelope
static void section(double t, double len, double midi, double vel, double pan, double att, double rel, double cutLo, double cutHi, int voices, double send, double vib = 0) {
  size_t s = size_t(t * SR), n = size_t((len + rel) * SR); double ph[5], lo[2] = {0, 0}, f0 = hz(midi);
  for (int v = 0; v < voices; v++) ph[v] = std::fmod(.37 * v + midi * .113, 1.0);
  for (size_t k = 0; k < n; k++) {
    double x = double(k) / SR, e = std::min(1.0, x / att); e = e * e * (3 - 2 * e);
    if (x > len) { double q = std::max(0.0, 1 - (x - len) / rel); e *= q * q; }
    double y = 0, vb = 1 + vib * std::min(1.0, x / .8) * std::sin(2 * PI * 5.3 * x);
    for (int v = 0; v < voices; v++) { double d = f0 * vb * (1 + (v - (voices - 1) / 2.0) * .0032) / SR; ph[v] += d; if (ph[v] >= 1) ph[v] -= 1; y += 2 * ph[v] - 1 - blep(ph[v], d); }
    double a = 1 - std::exp(-2 * PI * (cutLo + (cutHi - cutLo) * e) / SR);
    lo[0] += a * (y / voices - lo[0]); lo[1] += a * (lo[0] - lo[1]);
    put(s + k, lo[1] * e * vel, pan, send);
  }
}
static void organ(double t, double len, double midi, double vel, double pan) {
  const double h[6] = {.5, 1, 2, 3, 4, 6}, a[6] = {.5, 1, .55, .22, .2, .08}; double f = hz(midi), rel = .7; size_t s = size_t(t * SR), n = size_t((len + rel) * SR);
  for (size_t k = 0; k < n; k++) { double x = double(k) / SR, e = std::min(1.0, x / .25), v = 0; if (x > len) e *= std::max(0.0, 1 - (x - len) / rel);
    for (int i = 0; i < 6; i++) v += a[i] * std::sin(2 * PI * f * h[i] * x + i);
    put(s + k, v * .45 * e * vel, pan, .6); }
}
static void drum(double t, double vel, double base, double decay, std::mt19937& g) {
  std::uniform_real_distribution<double> u(-1, 1); size_t s = size_t(t * SR); double ph = 0, lp = 0;
  for (size_t k = 0; k < SR * decay * 5; k++) { double x = double(k) / SR; ph += 2 * PI * base * (1 + 1.3 * std::exp(-x * 28)) / SR; lp += .09 * (u(g) - lp);
    put(s + k, (std::sin(ph) * std::exp(-x / decay) + 1.6 * lp * std::exp(-x * 30)) * std::min(1.0, x / .002) * vel, 0, .35); }
}
static void tick(double t, double vel, double f, double pan) {
  size_t s = size_t(t * SR); for (size_t k = 0; k < SR * .05; k++) { double x = double(k) / SR;
    put(s + k, (std::sin(2 * PI * f * x) + .5 * std::sin(2 * PI * f * 1.51 * x)) * std::exp(-x * 170) * std::min(1.0, x / .0006) * vel, pan, .3); }
}
static void reverb(std::vector<float>& in, std::vector<float>& out, int off) {
  const int cb[6] = {1687, 1801, 1949, 2083, 2203, 2357}; std::vector<float> wet(in.size());
  for (int d : cb) { std::vector<float> b(d + off); size_t p = 0; float lp = 0;
    for (size_t i = 0; i < in.size(); i++) { float y = b[p]; lp += .35f * (y - lp); b[p] = in[i] + lp * .84f; p = (p + 1) % b.size(); wet[i] += y / 6; } }
  for (int d : {556, 225}) { std::vector<float> b(d + off); size_t p = 0;
    for (auto& w : wet) { float y = b[p]; float x = w + y * .5f; b[p] = x; w = y - x * .5f; p = (p + 1) % b.size(); } }
  for (size_t i = 0; i < in.size(); i++) out[i] += wet[i] * .9f;
}
int main(int argc, char** argv) {
  if (argc < 3) return 1;
  struct S { double secs; bool tap; }; std::vector<S> sc; double total = INTRO;
  { std::ifstream in(argv[1]); std::string ln, f; while (std::getline(in, ln)) { std::stringstream ss(ln); S s; std::getline(ss, f, '\t'); std::getline(ss, f, '\t');
      s.secs = std::stod(f); std::getline(ss, f, '\t'); s.tap = std::stod(f) >= 0; sc.push_back(s); total += s.secs; } }
  if (sc.empty()) return 1;
  double outro = total; total += OUTRO; size_t N = size_t(total * SR);
  for (auto* v : {&L, &R, &SL, &SR_}) v->assign(N, 0);
  std::mt19937 rng(7); std::uniform_real_distribution<double> hum(-1, 1);
  // D minor; root, then three chord tones for the ostinato, then the slow high line. Two chords per step.
  const int ch[8][5] = {{38, 62, 65, 69, 74}, {34, 62, 65, 70, 74}, {31, 62, 67, 70, 77}, {33, 61, 64, 69, 76},
                        {38, 62, 65, 69, 77}, {41, 60, 65, 69, 79}, {34, 62, 65, 70, 81}, {36, 60, 64, 67, 79}};
  const int fig[8] = {1, 3, 2, 3, 1, 3, 2, 3};
  // the clock runs through the whole piece and stops at the final chord
  for (int k = 1; k * BEAT < outro - .01; k++) tick(k * BEAT, k % 2 ? .07 : .10, k % 2 ? 620 : 820, k % 2 ? .3 : -.3);
  organ(0, INTRO - .2, 38, .07, 0); section(.3, INTRO - .5, 50, .10, 0, 2.2, .6, 150, 700, 3, .5);
  double t0 = INTRO; int c = 0, last = int(sc.size()) - 1;
  for (int i = 0; i <= last; i++) {
    double half = sc[i].secs / 2, g = double(i) / last;                      // g: the long build, 0 to 1
    for (int p = 0; p < 2; p++, c++) {
      const int* q = ch[c % 8]; double t = t0 + p * half;
      organ(t, half - .15, q[0] + 12, .05 + .05 * g, 0);
      if (i >= 2) for (int k = 1; k <= 3; k++) organ(t, half - .15, q[k], .012 + .028 * g, (k - 2) * .5);
      section(t, half - .1, q[0], .10 + .12 * g, 0, .25, .5, 120, 420 + 500 * g, 3, .3);                 // basses
      double step = i < 4 ? BEAT / 2 : BEAT / 4; int cnt = int(std::round(half / step));                  // ostinato
      for (int k = 0; k < cnt; k++) { int m = q[fig[k % 8]]; double ac = k % 4 == 0 ? 1 : .68, v = (.10 + .10 * g) * ac * (1 + .07 * hum(rng));
        section(t + k * step, step * .55, m, v, -.4, .014, .09, 350, 1000 + 1000 * g, 3, .35);
        if (i >= 7) section(t + k * step, step * .55, m + 12, v * .30, .4, .014, .09, 450, 1900, 3, .4); }
      if (i >= 5) for (int n : {q[0] + 12, q[0] + 19}) section(t, half - .35, n, .07 + .13 * g, n % 2 ? .3 : -.3, .5, .5, 160, 700 + 1100 * g, 4, .5);  // low brass swell
      if (i >= 6) section(t, half - .05, q[4], .035 + .065 * g, .25, .6, .6, 500, 1900, 4, .65, .004);                                                  // slow high strings
    }
    int beats = int(std::round(sc[i].secs / BEAT));
    if (i >= 1) drum(t0, .22 + .30 * g, 44, .45, rng);                                                    // a boom as each step arrives
    if (i >= 4) for (int k = 1; k < beats; k++) { if (k % 2 == 0) drum(t0 + k * BEAT, .10 + .22 * g, 62, .2, rng);
      if (i >= 8) { drum(t0 + (k + .5) * BEAT, .05 + .09 * g, 88, .12, rng); if (k % 4 == 3) drum(t0 + (k + .75) * BEAT, .05 + .09 * g, 88, .12, rng); } }
    if (i == last) for (int k = 0; k < 8; k++) drum(outro - 1 + k * .125, .06 + .035 * k, 75, .14, rng);   // roll into the final chord
    if (sc[i].tap) drum(t0 + sc[i].secs - 1.0, .12 + .08 * g, 110, .07, rng);  // the tap on screen: a soft low thud
    t0 += sc[i].secs;
  }
  // end card: one great open D chord, then quiet
  drum(outro, .75, 40, .7, rng);
  for (int n : {26, 38, 45, 50}) section(outro, 2.4, n, .24, n % 2 ? .3 : -.3, .04, 3.2, 160, 1500, 4, .6);
  for (int n : {62, 69, 74, 81}) section(outro, 2.4, n, .10, n % 2 ? .4 : -.4, .06, 3.2, 400, 1900, 4, .7, .003);
  organ(outro, 4, 38, .12, 0); organ(outro, 4, 50, .07, 0);
  reverb(SL, L, 0); reverb(SR_, R, 23);
  double pk = 0;
  for (size_t i = 0; i < N; i++) { double x = double(i) / SR, g = std::min(1.0, x / .3) * std::min(1.0, (total - x) / 1.8); L[i] *= g; R[i] *= g; pk = std::max({pk, std::fabs(double(L[i])), std::fabs(double(R[i]))}); }
  std::vector<int16_t> o(N * 2); for (size_t i = 0; i < N; i++) { o[2 * i] = int16_t(L[i] / pk * .7 * 32767); o[2 * i + 1] = int16_t(R[i] / pk * .7 * 32767); }
  FILE* f = fopen(argv[2], "wb"); if (!f) return 1; uint32_t b = uint32_t(N * 4), v; uint16_t h;
  auto w4 = [&](uint32_t a) { v = a; fwrite(&v, 4, 1, f); }; auto w2 = [&](uint16_t a) { h = a; fwrite(&h, 2, 1, f); };
  fwrite("RIFF", 1, 4, f); w4(36 + b); fwrite("WAVEfmt ", 1, 8, f); w4(16); w2(1); w2(2); w4(SR); w4(SR * 4); w2(4); w2(16); fwrite("data", 1, 4, f); w4(b);
  fwrite(o.data(), 2, o.size(), f); fclose(f); printf("%.1f s\n", total);
}
