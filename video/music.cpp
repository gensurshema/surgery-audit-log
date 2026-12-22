// Original, minimal soundtrack for the how-to-use video, synthesised from scratch (no samples).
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
// felt-piano-like note: a few partials, the higher ones dying away faster
static void pluck(double t, double midi, double vel, double pan, double decay = 1.3) {
  double f = hz(midi); size_t s = size_t(t * SR), n = size_t(decay * 4 * SR);
  for (size_t k = 0; k < n; k++) {
    double x = double(k) / SR, att = std::min(1.0, x / 0.006), v = 0;
    const double amp[4] = {1, .32, .11, .04};
    for (int h = 1; h <= 4; h++) v += amp[h - 1] * std::sin(2 * PI * f * h * (1 + .0002 * h * h) * x) * std::exp(-x * (1 + .8 * (h - 1)) / decay);
    double end = std::min(1.0, double(n - k) / (0.05 * SR));
    put(s + k, v * att * end * vel, pan, .45);
  }
}
static void pad(double t, double len, double midi, double vel, double pan) {
  double f = hz(midi), rel = 1.2; size_t s = size_t(t * SR), n = size_t((len + rel) * SR);
  for (size_t k = 0; k < n; k++) {
    double x = double(k) / SR;
    double e = std::min(1.0, x / 0.9); e = e * e * (3 - 2 * e);
    if (x > len) { double q = 1 - (x - len) / rel; e *= q * q * (3 - 2 * q); }
    double v = 0;
    for (double d : {-.0018, .0018}) v += std::sin(2 * PI * f * (1 + d) * x) + .22 * std::sin(4 * PI * f * (1 + d) * x);
    put(s + k, v * .5 * e * vel, pan, .5);
  }
}
static void kick(double t, double vel) {
  size_t s = size_t(t * SR); double ph = 0;
  for (size_t k = 0; k < SR * .3; k++) { double x = double(k) / SR; ph += 2 * PI * (48 + 50 * std::exp(-x * 35)) / SR;
    put(s + k, std::sin(ph) * std::exp(-x * 14) * std::min(1.0, x / .003) * vel, 0, .05); }
}
static void shaker(double t, double vel, double pan, std::mt19937& g) {
  std::uniform_real_distribution<double> u(-1, 1); size_t s = size_t(t * SR); double p1 = 0, p2 = 0;
  for (size_t k = 0; k < SR * .09; k++) { double x = double(k) / SR, w = u(g), hp = w - p1; p1 = w; double y = .5 * (hp + p2); p2 = hp;
    put(s + k, y * std::min(1.0, x / .012) * std::exp(-x * 45) * vel, pan, .2); }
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
  // D major; bass note, then four chord tones. Two chords per step, eight in the cycle.
  const int ch[8][5] = {{38, 62, 66, 69, 76}, {35, 62, 66, 69, 74}, {31, 59, 62, 69, 74}, {33, 61, 64, 69, 76},
                        {35, 62, 66, 69, 73}, {31, 59, 66, 69, 74}, {40, 59, 62, 67, 74}, {33, 62, 64, 69, 73}};
  const int fig[8] = {1, 3, 2, 4, 3, 2, 4, 3};
  // title: three rising notes over a quiet pad
  for (int n : {50, 57, 62}) pad(0, INTRO - .3, n, .05, 0);
  pluck(.5, 69, .13, -.2, 1.8); pluck(1.5, 74, .13, .2, 1.8); pluck(2.5, 78, .12, 0, 1.8);
  double t0 = INTRO; int c = 0, last = int(sc.size()) - 1;
  for (int i = 0; i <= last; i++) {
    double half = sc[i].secs / 2, lift = std::min(1.0, .55 + i * .07);
    for (int p = 0; p < 2; p++, c++) {
      const int* q = ch[c % 8]; double t = t0 + p * half;
      for (int k = 1; k <= 3; k++) pad(t, half - .2, q[k] - 12, .034, (k - 2) * .5);
      pad(t, half - .2, q[0] + 12, i >= 1 ? .06 : .035, 0);
      double step = i < 2 ? BEAT : BEAT / 2;                     // sparser at first
      int cnt = int(std::round(half / step));
      for (int k = 0; k < cnt; k++) {
        if (step < BEAT && (k % 8 == 3 || k % 8 == 6)) continue;  // leave some air
        double v = (k == 0 ? .15 : .095) * lift * (1 + .1 * hum(rng));
        pluck(t + k * step + .004 * (hum(rng) + 1), q[fig[k % 8]], v, .35 * std::sin(k * 1.7), 1.0);
      }
    }
    if (i >= 3 && i < last) {                                     // light pulse in the middle
      int beats = int(std::round(sc[i].secs / BEAT));
      for (int k = 0; k < beats; k++) { if (k % 2 == 0) kick(t0 + k * BEAT, .13); if (i >= 5) shaker(t0 + (k + .5) * BEAT, .035, .25, rng); }
    }
    if (sc[i].tap) pluck(t0 + sc[i].secs - 1.0, 86, .07, .1, .5);  // the tap on screen
    t0 += sc[i].secs;
  }
  // end card: come home to D and let it ring
  for (int n : {38, 50, 57, 62, 66}) pad(outro, 2.6, n, .045, 0);
  const int endn[5] = {62, 69, 74, 78, 81}; for (int k = 0; k < 5; k++) pluck(outro + k * .25, endn[k], .13, (k - 2) * .15, 2.0);
  reverb(SL, L, 0); reverb(SR_, R, 23);
  double pk = 0;
  for (size_t i = 0; i < N; i++) { double x = double(i) / SR, g = std::min(1.0, x / .3) * std::min(1.0, (total - x) / 1.8); L[i] *= g; R[i] *= g; pk = std::max({pk, std::fabs(double(L[i])), std::fabs(double(R[i]))}); }
  std::vector<int16_t> o(N * 2); for (size_t i = 0; i < N; i++) { o[2 * i] = int16_t(L[i] / pk * .7 * 32767); o[2 * i + 1] = int16_t(R[i] / pk * .7 * 32767); }
  FILE* f = fopen(argv[2], "wb"); if (!f) return 1; uint32_t b = uint32_t(N * 4), v; uint16_t h;
  auto w4 = [&](uint32_t a) { v = a; fwrite(&v, 4, 1, f); }; auto w2 = [&](uint16_t a) { h = a; fwrite(&h, 2, 1, f); };
  fwrite("RIFF", 1, 4, f); w4(36 + b); fwrite("WAVEfmt ", 1, 8, f); w4(16); w2(1); w2(2); w4(SR); w4(SR * 4); w2(4); w2(16); fwrite("data", 1, 4, f); w4(b);
  fwrite(o.data(), 2, o.size(), f); fclose(f); printf("%.1f s\n", total);
}
