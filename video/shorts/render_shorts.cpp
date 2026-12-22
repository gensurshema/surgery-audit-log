// Renderer for the task Shorts: 1440x2560, 30 fps, everything drawn in software and streamed to ffmpeg.
// Build: g++ -O3 -std=c++17 render_shorts.cpp -o render_shorts     Run: ./render_shorts shots/<id>/scenes.txt out.mp4
#define STB_IMAGE_IMPLEMENTATION
#include "third_party/stb_image.h"
#define STB_TRUETYPE_IMPLEMENTATION
#include "third_party/stb_truetype.h"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <map>
#include <sstream>
#include <string>
#include <vector>
static const int W = 1440, H = 2560, FPS = 30;
static const float U = W / 1080.f;                       // the layout below is in 1080x1920 units
static const float HOOK = 2, OUTRO = 3;                  // seconds
struct RGB { float r, g, b; };
static RGB hex(uint32_t c) { return {float((c >> 16) & 255), float((c >> 8) & 255), float(c & 255)}; }
static float clamp01(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static float ease(float t) { t = clamp01(t); return t * t * (3 - 2 * t); }
static float easeOut(float t) { t = clamp01(t); return 1 - (1 - t) * (1 - t) * (1 - t); }
struct Canvas {
  std::vector<float> px = std::vector<float>(size_t(W) * H * 3);
  void blend(int x, int y, RGB c, float a) {
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    float* p = &px[(size_t(y) * W + x) * 3]; a = std::min(a, 1.f);
    p[0] += (c.r - p[0]) * a; p[1] += (c.g - p[1]) * a; p[2] += (c.b - p[2]) * a;
  }
  static float cover(float x, float y, float x0, float y0, float x1, float y1, float r, float soft) {
    float dx = x - std::clamp(x, x0 + r, x1 - r), dy = y - std::clamp(y, y0 + r, y1 - r);
    return clamp01(.5f - (std::sqrt(dx * dx + dy * dy) - r) / soft);
  }
  void rect(float x0, float y0, float x1, float y1, float r, RGB c, float a, float soft = 1.f) {
    if (x1 - x0 < 1 || a <= 0) return; r = std::min(r, std::min(x1 - x0, y1 - y0) / 2);
    for (int y = std::max(0, int(y0 - soft)); y <= std::min(H - 1, int(y1 + soft)); y++)
      for (int x = std::max(0, int(x0 - soft)); x <= std::min(W - 1, int(x1 + soft)); x++) blend(x, y, c, a * cover(x + .5f, y + .5f, x0, y0, x1, y1, r, soft));
  }
  void ring(float cx, float cy, float r, RGB c, float a, float w = 0) {
    for (int y = int(cy - r - 2); y <= int(cy + r + 2); y++) for (int x = int(cx - r - 2); x <= int(cx + r + 2); x++) {
      float d = std::hypot(x + .5f - cx, y + .5f - cy), v = clamp01(r - d + .5f); if (w > 0) v *= clamp01(d - (r - w) + .5f); blend(x, y, c, v * a); }
  }
};
// ---------- images ----------
struct Image { int w = 0, h = 0; std::vector<uint8_t> d; };
static Image loadImage(const std::string& path) {
  Image im; int n;
  uint8_t* p = stbi_load(path.c_str(), &im.w, &im.h, &n, 4);
  if (!p) { fprintf(stderr, "cannot read %s\n", path.c_str()); exit(1); }
  im.d.assign(p, p + im.w * im.h * 4); stbi_image_free(p);
  return im;
}

// draw a crop of the image (centre fx,fy; zoom z, where 1 = full width) into a rounded window, averaging 2x2 samples so small text stays clean
static void drawCrop(Canvas& cv, const Image& im, float x0, float y0, float w, float h, float r, float fx, float fy, float z) {
  float cw = im.w / z, ch = cw * h / w, sx = std::clamp(fx - cw / 2, 0.f, im.w - cw), sy = std::clamp(fy - ch / 2, 0.f, im.h - ch), kx = cw / w, ky = ch / h;
  for (int y = std::max(0, int(y0)); y < std::min(H, int(y0 + h + 1)); y++) for (int x = std::max(0, int(x0)); x < std::min(W, int(x0 + w + 1)); x++) {
    float a = Canvas::cover(x + .5f, y + .5f, x0, y0, x0 + w, y0 + h, r, 1.f); if (a <= 0) continue;
    float s[3] = {0, 0, 0};
    for (int q = 0; q < 4; q++) {
      float u = sx + (x + (q & 1 ? .75f : .25f) - x0) * kx - .5f, v = sy + (y + (q & 2 ? .75f : .25f) - y0) * ky - .5f;
      int iu = std::clamp(int(u), 0, im.w - 2), iv = std::clamp(int(v), 0, im.h - 2); float fu = clamp01(u - iu), fv = clamp01(v - iv);
      const uint8_t *p = &im.d[(size_t(iv) * im.w + iu) * 4], *n = p + im.w * 4;
      for (int k = 0; k < 3; k++) s[k] += (p[k] * (1 - fu) + p[k + 4] * fu) * (1 - fv) + (n[k] * (1 - fu) + n[k + 4] * fu) * fv;
    }
    cv.blend(x, y, {s[0] / 4, s[1] / 4, s[2] / 4}, a);
  }
}
// ---------- text ----------
struct Font {
  std::vector<uint8_t> data; stbtt_fontinfo info;
  struct Glyph { int w, h, xo, yo; std::vector<uint8_t> bmp; };
  std::map<std::pair<int, int>, Glyph> cache;
  explicit Font(const char* path) {
    std::ifstream f(path, std::ios::binary);
    data.assign(std::istreambuf_iterator<char>(f), {});
    if (data.empty() || !stbtt_InitFont(&info, data.data(), 0)) { fprintf(stderr, "font %s\n", path); exit(1); }
  }
  float scale(int px) { return stbtt_ScaleForPixelHeight(&info, float(px)); }
  const Glyph& glyph(int cp, int px) {
    auto key = std::make_pair(cp, px);
    auto it = cache.find(key);
    if (it != cache.end()) return it->second;
    Glyph g; float s = scale(px);
    uint8_t* b = stbtt_GetCodepointBitmap(&info, s, s, cp, &g.w, &g.h, &g.xo, &g.yo);
    if (b) { g.bmp.assign(b, b + g.w * g.h); stbtt_FreeBitmap(b, nullptr); }
    return cache[key] = g;
  }
  float advance(int cp, int next, int px) {
    int adv, lsb; stbtt_GetCodepointHMetrics(&info, cp, &adv, &lsb);
    float a = adv * scale(px);
    if (next) a += stbtt_GetCodepointKernAdvance(&info, cp, next) * scale(px);
    return a;
  }
};
static std::vector<int> utf8(const std::string& s) {
  std::vector<int> out;
  for (size_t i = 0; i < s.size();) {
    unsigned char c = s[i];
    int cp, n;
    if (c < 0x80) { cp = c; n = 1; } else if ((c >> 5) == 6) { cp = c & 31; n = 2; } else if ((c >> 4) == 14) { cp = c & 15; n = 3; } else { cp = c & 7; n = 4; }
    for (int k = 1; k < n && i + k < s.size(); k++) cp = (cp << 6) | (s[i + k] & 63);
    out.push_back(cp); i += n;
  }
  return out;
}
static float textWidth(Font& f, const std::vector<int>& t, int px, float track = 0) {
  float w = 0;
  for (size_t i = 0; i < t.size(); i++) w += f.advance(t[i], i + 1 < t.size() ? t[i + 1] : 0, px) + track;
  return w;
}
static void drawText(Canvas& cv, Font& f, const std::vector<int>& t, float x, float baseline, int px, RGB c, float a, float track = 0) {
  for (size_t i = 0; i < t.size(); i++) {
    const auto& g = f.glyph(t[i], px);
    int gx = int(std::round(x)) + g.xo, gy = int(std::round(baseline)) + g.yo;
    for (int yy = 0; yy < g.h; yy++)
      for (int xx = 0; xx < g.w; xx++) {
        uint8_t v = g.bmp[yy * g.w + xx];
        if (v) cv.blend(gx + xx, gy + yy, c, a * v / 255.f);
      }
    x += f.advance(t[i], i + 1 < t.size() ? t[i + 1] : 0, px) + track;
  }
}

// ---------- big text: words pop in one after another; *starred* words sit on a yellow block ----------
struct Word { std::vector<int> t; bool hl; float w; };
static std::vector<std::vector<Word>> layout(Font& f, const std::string& s, int px, float maxW) {
  std::vector<std::vector<Word>> L(1); std::istringstream in(s); std::string w; bool on = false; float x = 0, sp = f.advance(' ', 0, px) * 1.35f;
  while (in >> w) {
    bool hl = on, any = false; std::string t; for (char c : w) { if (c == '*') { on = !on; if (on) hl = true; } else { t += c; any = true; } }
    if (!any) continue; Word q{utf8(t), hl, 0}; q.w = textWidth(f, q.t, px);
    if (x > 0 && x + q.w > maxW) { L.push_back({}); x = 0; } L.back().push_back(q); x += q.w + sp;
  }
  return L;
}
static float drawBig(Canvas& cv, Font& f, const std::string& s, float top, int px, RGB ink, RGB onHl, RGB hl, float t, bool centre) {
  auto L = layout(f, s, px, W - 150 * U); float sp = f.advance(' ', 0, px) * 1.35f, lh = px * 1.02f; int n = 0; float y = top;
  for (auto& l : L) {
    float tw = -sp; for (auto& w : l) tw += w.w + sp; float x = centre ? (W - tw) / 2 : 75 * U, base = y + px * .76f;
    for (size_t i = 0; i < l.size();) {                    // yellow blocks first, one per run of starred words
      if (!l[i].hl) { x += l[i].w + sp; i++; continue; }
      size_t j = i; float w = -sp; while (j < l.size() && l[j].hl) w += l[j++].w + sp;
      float a = easeOut((t - .05f * (n + i)) / .28f); cv.rect(x - px * .11f, y + px * .02f, x - px * .11f + (w + px * .22f) * a, y + px * .98f, px * .2f, hl, a > 0 ? 1 : 0);
      x += w + sp; i = j;
    }
    x = centre ? (W - tw) / 2 : 75 * U;
    for (auto& w : l) { float a = easeOut((t - .05f * n) / .26f); if (a > 0) drawText(cv, f, w.t, x, base + (1 - a) * px * .35f, px, w.hl ? onHl : ink, a); x += w.w + sp; n++; }
    y += lh;
  }
  return y;
}
struct Scene { std::vector<Image> im; float secs, tx, ty, fx, fy, z; bool hold; std::string big, small; };
int main(int argc, char** argv) {
  if (argc < 3) return 1; std::string list = argv[1], dir = list.substr(0, list.find_last_of('/') + 1);
  std::ifstream in(list); std::string line, p; std::vector<Scene> sc; std::vector<std::string> head;
  std::getline(in, line); { std::stringstream s(line); while (std::getline(s, p, '\t')) head.push_back(p); }
  while (std::getline(in, line)) { std::vector<std::string> f; std::stringstream s(line); while (std::getline(s, p, '\t')) f.push_back(p); if (f.size() < 10) continue;
    Scene q; std::stringstream g(f[0]); while (std::getline(g, p, ',')) q.im.push_back(loadImage(dir + p));
    q.secs = std::stof(f[1]); q.tx = std::stof(f[2]); q.ty = std::stof(f[3]); q.fx = std::stof(f[4]); q.fy = std::stof(f[5]); q.z = std::stof(f[6]); q.hold = f[7] == "1"; q.big = f[8]; q.small = f[9]; sc.push_back(std::move(q)); }
  if (sc.empty() || head.size() < 4) { fprintf(stderr, "bad scenes file\n"); return 1; }
  Font reg("fonts/m500.ttf"), bold("fonts/m800.ttf"); Image icon = loadImage("icon.png");
  const RGB ink = hex(0x101418), mut = hex(0x4a545f), acc = hex(0xffd84d), white = hex(0xffffff);
  // screen window: always the full width of the app, panning up and down; kept above the title and beside the buttons that YouTube draws over a Short
  const float ph = 1090 * U, pw = 880 * U, px0 = (W - pw) / 2, py0 = 475 * U, rad = 42 * U, bz = 13 * U;
  std::vector<float> start; float total = HOOK; for (auto& s : sc) { start.push_back(total); total += s.secs; } float outAt = total; total += OUTRO;
  Canvas base, cv;                                        // base: gradient, shadow and phone body, drawn once
  { RGB a = hex(0xffefb0), b = hex(0xf2f2f7); for (int y = 0; y < H; y++) { float t = float(y) / H; for (int x = 0; x < W; x++) { float* q = &base.px[(size_t(y) * W + x) * 3]; q[0] = a.r + (b.r - a.r) * t; q[1] = a.g + (b.g - a.g) * t; q[2] = a.b + (b.b - a.b) * t; } }
    for (int k = 6; k; k--) base.rect(px0 - bz, py0 - bz + 18 * U, px0 + pw + bz, py0 + ph + bz + 18 * U, rad + bz, hex(0), .035f, 12.f * k * U);
    base.rect(px0 - bz, py0 - bz, px0 + pw + bz, py0 + ph + bz, rad + bz, hex(0x1c1c1e), 1); }
  std::string cmd = "ffmpeg -loglevel error -y -f rawvideo -pix_fmt rgb24 -s " + std::to_string(W) + "x" + std::to_string(H) + " -r 30 -i - -vf scale=out_color_matrix=bt709:out_range=tv -c:v libx264 -threads 1 -preset fast -crf 14 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart \"" + std::string(argv[2]) + "\"";
  FILE* ff = popen(cmd.c_str(), "w"); if (!ff) return 1; std::vector<uint8_t> out(size_t(W) * H * 3);
  auto card = [&](float cut) { for (int y = 0; y < std::min(H, int(cut)); y++) for (int x = 0; x < W; x++) { float* q = &cv.px[(size_t(y) * W + x) * 3]; q[0] = ink.r; q[1] = ink.g; q[2] = ink.b; } };
  auto centre = [&](Font& f, const std::string& s, float y, int px, RGB c, float a) { auto t = utf8(s); if (a > 0) drawText(cv, f, t, (W - textWidth(f, t, px)) / 2, y, px, c, a); };
  int frames = int(total * FPS + .5f);
  int every = getenv("EVERY") ? atoi(getenv("EVERY")) : 1;   // EVERY=30 renders one frame a second, for a quick look
  for (int fi = every > 1 ? every * 4 / 5 : 0; fi < frames; fi += every) {
    float t = float(fi) / FPS; cv.px = base.px;
    if (t >= HOOK - .3f && t < outAt) {
      int i = 0; while (i + 1 < (int)sc.size() && t >= start[i + 1]) i++; Scene& s = sc[i]; float lt = std::max(0.f, t - start[i]);
      int n = int(s.im.size()), k = n < 2 ? 0 : std::clamp(int((lt - .45f) / (s.secs * .62f - .45f) * (n - 1) + 1), 0, n - 1);  // typing
      float m = easeOut((lt - .05f) / .7f), z = 1 + std::min(.04f, (s.z - 1) * .08f) * m, fx = s.im[0].w / 2.f, fy = s.im[0].h / 2.f + (s.fy - s.im[0].h / 2.f) * m;
      drawCrop(cv, s.im[k], px0, py0, pw, ph, rad, fx, fy, z);
      if (s.tx >= 0) {                                    // finger press half a second before the cut
        float cw = s.im[0].w / z, ch = cw * ph / pw, ox = std::clamp(fx - cw / 2, 0.f, s.im[0].w - cw), oy = std::clamp(fy - ch / 2, 0.f, s.im[0].h - ch);
        float x = px0 + (s.tx - ox) * pw / cw, y = py0 + (s.ty - oy) * ph / ch, in = lt - (s.secs - (s.hold ? 1.5f : .8f)), q = lt - (s.secs - .5f);
        float pr = ease(in / .25f); cv.ring(x, y, (44 - 10 * ease(q / .12f)) * U, ink, .42f * pr);
        if (s.hold && in > .1f) cv.ring(x, y, (46 + 26 * clamp01((in - .1f) / 1.3f)) * U, ink, .5f, 5 * U);
        if (q > 0) { float e = easeOut(q / .45f); cv.ring(x, y, (36 + 80 * e) * U, white, .9f * (1 - e), 7 * U); cv.ring(x, y, (36 + 80 * e) * U, ink, .4f * (1 - e), 3 * U); }
      }
      float y = drawBig(cv, bold, s.big, 150 * U, int(100 * U), ink, ink, acc, lt, false);
      if (s.small.size() > 1) drawText(cv, reg, utf8(s.small), 75 * U, y + 52 * U + (1 - easeOut((lt - .25f) / .3f)) * 14 * U, int(47 * U), mut, easeOut((lt - .25f) / .3f));
    }
    if (t < HOOK + .3f) {                                 // hook card, wiped upwards on the first step
      float up = ease((t - (HOOK - .25f)) / .4f), o = -up * H; card(H * (1 - up));
      if (up < 1) { float a = std::max(t, 0.f) + .12f, y = drawBig(cv, bold, head[1], 700 * U + o, int(132 * U), white, ink, acc, a, true); centre(reg, head[2], y + 80 * U, int(54 * U), acc, easeOut((t - .45f) / .35f)); }
    }
    if (t >= outAt) {
      float lt = t - outAt; card(H); float y = drawBig(cv, bold, head[3], 640 * U, int(122 * U), white, ink, acc, lt + .1f, true), a = easeOut((lt - .4f) / .4f), is = 150 * U;
      if (a > 0) { cv.rect((W - is) / 2 - 4 * U, y + 86 * U, (W + is) / 2 + 4 * U, y + 94 * U + is, 38 * U, hex(0x39424c), a); drawCrop(cv, icon, (W - is) / 2, y + 90 * U, is, is, 34 * U, icon.w / 2.f, icon.h / 2.f, 1); }
      centre(bold, "Surgery Audit Log", y + 320 * U, int(50 * U), white, a); centre(reg, "gensurshema.github.io/surgery-audit-log", y + 390 * U, int(41 * U), acc, a);
      centre(reg, "Sample patients shown, not real ones", y + 470 * U, int(32 * U), hex(0x9aa4ae), a);
    }
    for (size_t k = 0; k < out.size(); k++) out[k] = uint8_t(std::clamp(cv.px[k], 0.f, 255.f) + .5f);
    fwrite(out.data(), 1, out.size(), ff);
  }
  int rc = pclose(ff); printf("%s %.0f s rc=%d\n", argv[2], total, rc); return rc != 0;
}
