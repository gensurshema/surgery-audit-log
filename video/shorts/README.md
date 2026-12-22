# Task Shorts

Eight Shorts of about 20 seconds, one task each. All patients shown are made-up samples.

1. `capture_shorts.js` films the real app (hook line, on-screen text and scenes for each video are listed at the top level of the file). It writes `shots/<id>/`.
   Environment: `UNITS_DIR` = folder with six unit month files, `TPL` = a last-month .pptx (both only for video 8), `MOCK` = a test Drive server (only for video 7). Use invented data only.
2. `render_shorts.cpp` draws the picture at 1440x2560. `EVERY=30` renders one frame a second for a quick look.
3. `music_shorts.cpp` makes the soundtrack: one shared theme, with a different key, string figure and mix per video (last argument, 1 to 8).

```
g++ -O3 -march=native -std=c++17 render_shorts.cpp -o render_shorts
g++ -O2 -std=c++17 music_shorts.cpp -o music_shorts
node capture_shorts.js http://localhost:8790/ 1-add-patient
./render_shorts shots/1-add-patient/scenes.txt v.mp4
./music_shorts shots/1-add-patient/scenes.txt m.wav 1
ffmpeg -i v.mp4 -i m.wav -map 0:v -map 1:a -c:v copy -af "volume=6dB,alimiter=limit=0.8:level=false" -c:a aac -b:a 256k -movflags +faststart 1-add-patient.mp4
```

Needs `third_party/stb_image.h`, `third_party/stb_truetype.h` (see ../README.md), `icon.png` (the app's icon-512.png) and the Manrope font at weights 500 and 800 as `fonts/m500.ttf` and `fonts/m800.ttf` (from github.com/google/fonts, with fontTools' instancer).
