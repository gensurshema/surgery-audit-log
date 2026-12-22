// How-to-use video renderer for the Surgery audit log app.
// Reads app screenshots and captions (scenes.txt), draws every frame in software
// (phone frame, captions, tap ripples, cross-fades, title and end cards) and
// streams raw RGB frames to ffmpeg, which encodes the MP4.
//
// Build: g++ -O2 -std=c++17 render.cpp -o render
// Run:   ./render shots/scenes.txt out.mp4
#define STB_IMAGE_IMPLEMENTATION
#include "third_party/stb_image.h"
#define STB_TRUETYPE_IMPLEMENTATION
#include "third_party/stb_truetype.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <fstream>
#include <map>
#include <memory>
#include <sstream>
#include <string>
#include <vector>

static const int W = 1080, H = 1920, FPS = 30;

struct RGB { float r, g, b; };
static RGB hex(uint32_t c) { return {float((c >> 16) & 255), float((c >> 8) & 255), float(c & 255)}; }
static float clamp01(float x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
static float ease(float t) { t = clamp01(t); return t * t * (3 - 2 * t); }
static float easeOut(float t) { t = clamp01(t); return 1 - (1 - t) * (1 - t) * (1 - t); }

// ---------- canvas ----------
struct Canvas {
  std::vector<float> px = std::vector<float>(W * H * 3);
  void blend(int x, int y, RGB c, float a) {
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    float* p = &px[(y * W + x) * 3];
    a = std::min(a, 1.f);
    p[0] += (c.r - p[0]) * a; p[1] += (c.g - p[1]) * a; p[2] += (c.b - p[2]) * a;
  }
  void gradient(RGB top, RGB bot) {
    for (int y = 0; y < H; y++) {
      float t = float(y) / (H - 1);
      RGB c{top.r + (bot.r - top.r) * t, top.g + (bot.g - top.g) * t, top.b + (bot.b - top.b) * t};
      for (int x = 0; x < W; x++) { float* p = &px[(y * W + x) * 3]; p[0] = c.r; p[1] = c.g; p[2] = c.b; }
    }
  }
  // coverage of a rounded rectangle at a pixel (soft edge of 1px, plus optional blur for shadows)
  static float rrCover(float x, float y, float x0, float y0, float x1, float y1, float r, float soft) {
    float cx = std::clamp(x, x0 + r, x1 - r), cy = std::clamp(y, y0 + r, y1 - r);
    float dx = x - cx, dy = y - cy, d = std::sqrt(dx * dx + dy * dy) - r;
    return clamp01(0.5f - d / soft);
  }
  void roundRect(float x0, float y0, float x1, float y1, float r, RGB c, float a, float soft = 1.f) {
    int ix0 = std::max(0, int(x0 - soft)), iy0 = std::max(0, int(y0 - soft));
    int ix1 = std::min(W - 1, int(x1 + soft)), iy1 = std::min(H - 1, int(y1 + soft));
    for (int y = iy0; y <= iy1; y++)
      for (int x = ix0; x <= ix1; x++) {
        float cov = rrCover(x + .5f, y + .5f, x0, y0, x1, y1, r, soft);
        if (cov > 0) blend(x, y, c, cov * a);
      }
  }
  void circle(float cx, float cy, float r, RGB c, float a, float ring = 0) {
    for (int y = int(cy - r - 2); y <= int(cy + r + 2); y++)
      for (int x = int(cx - r - 2); x <= int(cx + r + 2); x++) {
        float d = std::sqrt((x + .5f - cx) * (x + .5f - cx) + (y + .5f - cy) * (y + .5f - cy));
        float cov = clamp01(r - d + .5f);
        if (ring > 0) cov *= clamp01(d - (r - ring) + .5f);
        if (cov > 0) blend(x, y, c, cov * a);
      }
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
// draw image scaled into a rounded rectangle (bilinear sampling)
static void drawImage(Canvas& cv, const Image& im, float x0, float y0, float w, float h, float r, float alpha) {
  float sx = im.w / w, sy = im.h / h;
  for (int y = std::max(0, int(y0)); y < std::min(H, int(y0 + h + 1)); y++)
    for (int x = std::max(0, int(x0)); x < std::min(W, int(x0 + w + 1)); x++) {
      float cov = Canvas::rrCover(x + .5f, y + .5f, x0, y0, x0 + w, y0 + h, r, 1.f);
      if (cov <= 0) continue;
      float u = (x + .5f - x0) * sx - .5f, v = (y + .5f - y0) * sy - .5f;
      int iu = std::clamp(int(std::floor(u)), 0, im.w - 2), iv = std::clamp(int(std::floor(v)), 0, im.h - 2);
      float fu = clamp01(u - iu), fv = clamp01(v - iv);
      auto at = [&](int a, int b, int k) { return float(im.d[(b * im.w + a) * 4 + k]); };
      RGB c;
      float* out[3] = {&c.r, &c.g, &c.b};
      for (int k = 0; k < 3; k++)
        *out[k] = (at(iu, iv, k) * (1 - fu) + at(iu + 1, iv, k) * fu) * (1 - fv) + (at(iu, iv + 1, k) * (1 - fu) + at(iu + 1, iv + 1, k) * fu) * fv;
      cv.blend(x, y, c, cov * alpha);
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
// word-wrap into lines no wider than maxW
static std::vector<std::vector<int>> wrap(Font& f, const std::string& s, int px, float maxW) {
  std::vector<std::vector<int>> lines;
  std::istringstream in(s); std::string word, cur;
  while (in >> word) {
    std::string tryLine = cur.empty() ? word : cur + " " + word;
    if (!cur.empty() && textWidth(f, utf8(tryLine), px) > maxW) { lines.push_back(utf8(cur)); cur = word; }
    else cur = tryLine;
  }
  if (!cur.empty()) lines.push_back(utf8(cur));
  return lines;
}
static void drawCentered(Canvas& cv, Font& f, const std::string& s, float cy, int px, RGB c, float a) {
  auto t = utf8(s); drawText(cv, f, t, (W - textWidth(f, t, px)) / 2, cy, px, c, a);
}

// ---------- scenes ----------
struct Scene { std::string img, title, text; float secs = 5, tx = -1, ty = -1; Image im; };

int main(int argc, char** argv) {
  if (argc < 3) { fprintf(stderr, "usage: render scenes.txt out.mp4\n"); return 1; }
  std::string list = argv[1], dir = list.substr(0, list.find_last_of('/') + 1);
  std::vector<Scene> sc;
  {
    std::ifstream in(list); std::string line;
    while (std::getline(in, line)) {
      if (line.empty()) continue;
      std::vector<std::string> f; std::stringstream ss(line); std::string part;
      while (std::getline(ss, part, '\t')) f.push_back(part);
      if (f.size() < 6) continue;
      Scene s; s.img = f[0]; s.secs = std::stof(f[1]); s.tx = std::stof(f[2]); s.ty = std::stof(f[3]); s.title = f[4]; s.text = f[5];
      s.im = loadImage(dir + s.img); sc.push_back(std::move(s));
    }
  }
  if (sc.empty()) { fprintf(stderr, "no scenes\n"); return 1; }
  Font reg("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf");
  Font bold("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf");
  Image icon = loadImage(dir + "icon.png");

  const RGB ink = hex(0x101418), mut = hex(0x5a6470), acc = hex(0xffd84d), white = hex(0xffffff), bezel = hex(0x1c1c1e);
  const float INTRO = 3.5f, OUTRO = 5.0f, XF = 0.45f;  // seconds; XF = cross-fade
  // phone placement
  const float ph = 1340, pw = ph * sc[0].im.w / sc[0].im.h, px0 = (W - pw) / 2, rad = 46, bz = 14;
  const float PY = 500; float py0 = PY;

  std::vector<float> start; float total = INTRO;
  for (auto& s : sc) { start.push_back(total); total += s.secs; }
  float outroAt = total; total += OUTRO;
  int frames = int(total * FPS);

  std::string cmd = "ffmpeg -loglevel error -y -f rawvideo -pix_fmt rgb24 -s " + std::to_string(W) + "x" + std::to_string(H) +
                    " -r " + std::to_string(FPS) + " -i - -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -movflags +faststart \"" + argv[2] + "\"";
  FILE* ff = popen(cmd.c_str(), "w");
  if (!ff) { fprintf(stderr, "cannot start ffmpeg\n"); return 1; }
  std::vector<uint8_t> out(W * H * 3);
  Canvas cv;

  auto drawPhone = [&](float a) {
    if (a <= 0) return;
    for (int k = 6; k >= 1; k--) cv.roundRect(px0 - bz, py0 - bz + 18, px0 + pw + bz, py0 + ph + bz + 18, rad + bz, hex(0x000000), 0.035f * a, 10.f * k);
    cv.roundRect(px0 - bz, py0 - bz, px0 + pw + bz, py0 + ph + bz, rad + bz, bezel, a);
  };
  auto caption = [&](const Scene& s, int idx, float a, float dy) {
    if (a <= 0) return;
    std::string step = "STEP " + std::to_string(idx + 1) + " OF " + std::to_string(sc.size());
    auto st = utf8(step);
    float y = 120 + dy;
    float sw = textWidth(bold, st, 30, 3) + 40;
    cv.roundRect(70, y - 40, 70 + sw, y + 14, 27, acc, a);
    drawText(cv, bold, st, 90, y, 30, ink, a, 3);
    drawText(cv, bold, utf8(s.title), 70, y + 100, 66, ink, a);
    auto lines = wrap(reg, s.text, 40, W - 140);
    for (size_t i = 0; i < lines.size() && i < 4; i++) drawText(cv, reg, lines[i], 70, y + 170 + i * 52, 40, mut, a);
  };

  for (int fi = 0; fi < frames; fi++) {
    float t = float(fi) / FPS;
    cv.gradient(hex(0xfff4cc), hex(0xf2f2f7));

    if (t < INTRO + XF) {  // ---- title card
      float a = t < INTRO ? ease(t / 0.6f) : 1 - ease((t - INTRO) / XF);
      float lift = (1 - easeOut(t / 0.9f)) * 40;
      float is = 300;
      // icon with rounded corners
      drawImage(cv, icon, (W - is) / 2, 520 + lift, is, is, 68, a);
      drawCentered(cv, bold, "Surgery audit log", 1010 + lift, 86, ink, a);
      drawCentered(cv, reg, "How to use the app", 1100 + lift, 50, mut, a);
      drawCentered(cv, reg, "For PGs and interns of General Surgery", 1180 + lift, 36, mut, a * 0.9f);
    }
    if (t >= INTRO && t < outroAt + XF) {  // ---- app scenes
      int i = 0; while (i + 1 < (int)sc.size() && t >= start[i + 1]) i++;
      float lt = t - start[i];
      float phoneIn = ease((t - INTRO) / 0.6f), phoneOut = t > outroAt ? 1 - ease((t - outroAt) / XF) : 1;
      float pa = std::min(phoneIn, phoneOut);
      float rise = (1 - easeOut((t - INTRO) / 0.8f)) * 120;
      float oy = rise;
      // phone frame and current screen
      py0 = PY + oy; drawPhone(pa);
      drawImage(cv, sc[i].im, px0, py0, pw, ph, rad, pa);
      // cross-fade from the previous screen
      if (i > 0 && lt < XF) drawImage(cv, sc[i - 1].im, px0, py0, pw, ph, rad, pa * (1 - ease(lt / XF)));
      // tap ripple near the end of the scene
      if (sc[i].tx >= 0) {
        float tapAt = sc[i].secs - 1.3f, k = (lt - tapAt) / 0.9f;
        if (k > 0 && k < 1) {
          float x = px0 + sc[i].tx * pw / sc[i].im.w, y = py0 + sc[i].ty * ph / sc[i].im.h;
          float press = k < 0.35f ? ease(k / 0.35f) : 1 - ease((k - 0.35f) / 0.65f);
          cv.circle(x, y, 34, hex(0x2b2b2b), 0.35f * press * pa);
          cv.circle(x, y, 20 + 70 * easeOut(k), white, 0.9f * (1 - k) * pa, 6);
          cv.circle(x, y, 20 + 70 * easeOut(k), hex(0x2b2b2b), 0.35f * (1 - k) * pa, 3);
        }
      }
      // captions: fade/slide between scenes
      float ca = lt < XF ? ease(lt / XF) : 1;
      if (t > outroAt) ca = 1 - ease((t - outroAt) / XF);
      if (i > 0 && lt < XF) caption(sc[i - 1], i - 1, (1 - ease(lt / XF)) * ca, -20 * ease(lt / XF));
      caption(sc[i], i, ca * (t - INTRO < XF ? ease((t - INTRO) / XF) : 1), 20 * (1 - ca));
      // progress bar
      float prog = clamp01((t - INTRO) / (outroAt - INTRO));
      cv.roundRect(70, 1880, W - 70, 1888, 4, hex(0x000000), 0.08f * pa);
      cv.roundRect(70, 1880, 70 + (W - 140) * prog, 1888, 4, hex(0xe0b400), pa);
    }
    if (t >= outroAt) {  // ---- end card
      float a = ease((t - outroAt - 0.2f) / 0.6f);
      drawImage(cv, icon, (W - 200) / 2, 470, 200, 200, 46, a);
      drawCentered(cv, bold, "That's it!", 820, 80, ink, a);
      drawCentered(cv, reg, "Open the app at", 940, 42, mut, a);
      drawCentered(cv, bold, "gensurshema.github.io/surgery-audit-log", 1010, 42, ink, a);
      cv.roundRect(140, 1080, W - 140, 1084, 2, hex(0x000000), 0.08f * a);
      drawCentered(cv, reg, "iPhone: Safari > Share > Add to Home Screen", 1170, 36, mut, a);
      drawCentered(cv, reg, "Android: Chrome > menu > Install app", 1230, 36, mut, a);
      drawCentered(cv, reg, "Walkthrough any time: Backup tab > Show the walkthrough", 1330, 32, mut, a);
    }

    for (int k = 0; k < W * H * 3; k++) out[k] = uint8_t(std::clamp(cv.px[k], 0.f, 255.f) + 0.5f);
    fwrite(out.data(), 1, out.size(), ff);
    if (fi % (FPS * 10) == 0) fprintf(stderr, "%.0f s of %.0f s\n", t, total);
  }
  pclose(ff);
  fprintf(stderr, "done: %d frames, %.1f s\n", frames, total);
  return 0;
}
