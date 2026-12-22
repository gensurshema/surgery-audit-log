// Soundtracks for the task Shorts, synthesised from scratch (no samples). Build: g++ -O2 -std=c++17 music_shorts.cpp -o music_shorts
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
static const double PI = 3.14159265358979, INTRO = 2.0, OUTRO = 3.0, BEAT = 0.5;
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
// The eight Shorts share one theme (the clock, string pattern, organ, low brass and drums of music.cpp);
// each gets its own key, starting point in the chord cycle, string figure and mix.
struct Var { int key, rot, fig[8]; double str, brass, drum, high, org, clk, bow; int oct; bool major; };
static const Var VARS[8] = {
  // key rot  figure                     str  brass drum high org  clk  bow oct major
  {  0, 0, {1, 3, 2, 3, 1, 3, 2, 3}, 1.0, 0.9, 0.9, 0.8, 1.0, 1.0, .55, 0, false},   // 1 the theme itself
  { -2, 0, {1, 1, 2, 1, 3, 1, 2, 1}, 1.1, 1.0, 1.1, 0.6, 0.8, 1.4, .45, 0, false},   // 2 OT: tense, the clock up front
  {  3, 4, {1, 2, 3, 2, 1, 2, 3, 2}, 0.9, 0.7, 0.7, 1.1, 1.2, 1.7, .70, 0, true },   // 3 discharge: warmer, ends hopeful
  {  5, 5, {1, 2, 3, 1, 2, 3, 1, 2}, 1.2, 0.5, 0.7, 0.7, 0.8, 0.8, .30, 1, true },   // 4 OPD: light and quick, short bows
  { -1, 2, {3, 1, 3, 2, 3, 1, 3, 2}, 1.1, 0.8, 0.9, 0.8, 0.9, 1.2, .50, 0, false},   // 5 missing details: searching
  {  2, 6, {1, 3, 2, 3, 1, 3, 2, 3}, 0.9, 1.3, 1.1, 0.9, 1.1, 0.9, .55, 0, true },   // 6 month end: brass-led
  { -4, 4, {1, 2, 1, 3, 1, 2, 1, 3}, 0.8, 0.7, 0.7, 1.4, 1.5, 0.7, .80, 0, true },   // 7 team: organ and long strings
  {  0, 0, {1, 3, 2, 3, 1, 3, 2, 3}, 1.1, 1.3, 1.3, 1.2, 1.1, 1.0, .55, 0, false}};  // 8 presenter: everything
int main(int argc, char** argv) {
  if (argc < 4) { fprintf(stderr, "usage: music_shorts scenes.txt out.wav 1-8\n"); return 1; }
  const Var& V = VARS[(std::max(1, atoi(argv[3])) - 1) % 8];
  struct S { double secs; bool tap; }; std::vector<S> sc; double total = INTRO;
  { std::ifstream in(argv[1]); std::string ln, f; std::getline(in, ln);
    while (std::getline(in, ln)) { std::stringstream ss(ln); S s; std::getline(ss, f, '\t'); std::getline(ss, f, '\t');
      s.secs = std::stod(f); std::getline(ss, f, '\t'); s.tap = std::stod(f) >= 0; sc.push_back(s); total += s.secs; } }
  if (sc.empty()) return 1;
  double outro = total; total += OUTRO; size_t N = size_t(total * SR);
  for (auto* v : {&L, &R, &SL, &SR_}) v->assign(N, 0);
  std::mt19937 rng(7 + atoi(argv[3])); std::uniform_real_distribution<double> hum(-1, 1);
  const int ch[8][5] = {{38, 62, 65, 69, 74}, {34, 62, 65, 70, 74}, {31, 62, 67, 70, 77}, {33, 61, 64, 69, 76},
                        {38, 62, 65, 69, 77}, {41, 60, 65, 69, 79}, {34, 62, 65, 70, 81}, {36, 60, 64, 67, 79}};
  const int K = V.key;
  for (int k = 0; k * BEAT < outro - .01; k++) tick(k * BEAT, (k % 2 ? .07 : .10) * V.clk, k % 2 ? 620 : 820, k % 2 ? .3 : -.3);
  // hook: one boom and a rising swell into the first step
  drum(0, .45 * V.drum, 42, .5, rng); organ(0, INTRO - .1, 38 + K, .08 * V.org, 0);
  for (int n : {50, 57}) section(.1, INTRO - .2, n + K, .11 * V.brass, n == 50 ? -.2 : .2, 1.7, .25, 150, 1100, 4, .5);
  double t0 = INTRO; int c = V.rot, last = int(sc.size()) - 1;
  for (int i = 0; i <= last; i++) {
    double g = .3 + .7 * i / last; int parts = sc[i].secs >= 4 ? 2 : 1; double len = sc[i].secs / parts;   // g: the build
    for (int p = 0; p < parts; p++, c++) {
      const int* q = ch[c % 8]; double t = t0 + p * len;
      organ(t, len - .15, q[0] + 12 + K, (.05 + .05 * g) * V.org, 0);
      for (int k = 1; k <= 3; k++) organ(t, len - .15, q[k] + K, (.010 + .028 * g) * V.org, (k - 2) * .5);
      section(t, len - .1, q[0] + K, .10 + .12 * g, 0, .2, .4, 120, 420 + 500 * g, 3, .3);
      double step = i < 2 ? BEAT / 2 : BEAT / 4; int cnt = int(std::round(len / step));
      for (int k = 0; k < cnt; k++) { int m = q[V.fig[k % 8]] + K + 12 * V.oct; double v = (.10 + .10 * g) * (k % 4 == 0 ? 1 : .68) * (1 + .07 * hum(rng)) * V.str * (V.oct ? .8 : 1);
        section(t + k * step, step * V.bow, m, v, -.4, .014, .09, 350, 1000 + 1000 * g, 3, .35);
        if (i >= 3) section(t + k * step, step * V.bow, m + (V.oct ? -12 : 12), v * .3, .4, .014, .09, 450, 1900, 3, .4); }
      if (i >= 2) for (int n : {q[0] + 12, q[0] + 19}) section(t, len - .3, n + K, (.07 + .13 * g) * V.brass, n % 2 ? .3 : -.3, .45, .45, 160, 700 + 1100 * g, 4, .5);
      if (i >= 2) section(t, len - .05, q[4] + K, (.035 + .065 * g) * V.high, .25, .5, .5, 500, 1900, 4, .65, .004);
    }
    int beats = int(std::round(sc[i].secs / BEAT));
    drum(t0, (.22 + .28 * g) * V.drum, 44, .4, rng);
    if (i >= 2) for (int k = 1; k < beats; k++) { if (k % 2 == 0) drum(t0 + k * BEAT, (.10 + .22 * g) * V.drum, 62, .2, rng);
      if (i >= last - 2) drum(t0 + (k + .5) * BEAT, (.05 + .08 * g) * V.drum, 88, .12, rng); }
    if (i == last) for (int k = 0; k < 8; k++) drum(outro - 1 + k * .125, (.06 + .035 * k) * V.drum, 75, .14, rng);
    if (sc[i].tap) drum(t0 + sc[i].secs - .5, .14 + .08 * g, 110, .07, rng);   // the tap on screen
    t0 += sc[i].secs;
  }
  drum(outro, .7, 40, .6, rng);
  for (int n : {26, 38, 45, 50}) section(outro, 1.3, n + K, .24, n % 2 ? .3 : -.3, .04, 1.8, 160, 1500, 4, .6);
  for (int n : {62, V.major ? 66 : 69, 74, 81}) section(outro, 1.3, n + K, .10, n % 2 ? .4 : -.4, .06, 1.8, 400, 1900, 4, .7, .003);
  organ(outro, 2.4, 38 + K, .12, 0); organ(outro, 2.4, 50 + K, .07, 0);
  reverb(SL, L, 0); reverb(SR_, R, 23);
  double pk = 0;
  for (size_t i = 0; i < N; i++) { double x = double(i) / SR, g = std::min(1.0, x / .3) * std::min(1.0, (total - x) / 0.9); L[i] *= g; R[i] *= g; pk = std::max({pk, std::fabs(double(L[i])), std::fabs(double(R[i]))}); }
  std::vector<int16_t> o(N * 2); for (size_t i = 0; i < N; i++) { o[2 * i] = int16_t(L[i] / pk * .7 * 32767); o[2 * i + 1] = int16_t(R[i] / pk * .7 * 32767); }
  FILE* f = fopen(argv[2], "wb"); if (!f) return 1; uint32_t b = uint32_t(N * 4), v; uint16_t h;
  auto w4 = [&](uint32_t a) { v = a; fwrite(&v, 4, 1, f); }; auto w2 = [&](uint16_t a) { h = a; fwrite(&h, 2, 1, f); };
  fwrite("RIFF", 1, 4, f); w4(36 + b); fwrite("WAVEfmt ", 1, 8, f); w4(16); w2(1); w2(2); w4(SR); w4(SR * 4); w2(4); w2(16); fwrite("data", 1, 4, f); w4(b);
  fwrite(o.data(), 2, o.size(), f); fclose(f); printf("%.1f s\n", total);
}
