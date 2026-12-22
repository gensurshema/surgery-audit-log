# How-to-use video

The video is made in two steps:

1. `capture.js` drives the real app on a simulated iPhone (with sample patients) and saves one screenshot per step, with the tap point and caption, to `shots/`.
2. `render.cpp` (C++) draws every frame itself (phone frame, captions, tap ripples, cross-fades, title and end cards) and streams the frames to ffmpeg, which writes the MP4.

To make it again after the app changes:

```
mkdir -p third_party shots
curl -sLo third_party/stb_image.h https://raw.githubusercontent.com/nothings/stb/master/stb_image.h
curl -sLo third_party/stb_truetype.h https://raw.githubusercontent.com/nothings/stb/master/stb_truetype.h
npx http-server .. -p 8790 &          # serve the app
node capture.js                        # needs Playwright
cp ../icon-512.png shots/icon.png
python3 -c "import json;d=json.load(open('shots/scenes.json'));open('shots/scenes.txt','w').write(''.join('\t'.join([s['img'],str(s['secs']),str((s['tap'] or {'x':-1})['x']),str((s['tap'] or {'y':-1})['y']),s['title'],s['text']])+'\n' for s in d['scenes']))"
g++ -O2 -std=c++17 render.cpp -o render
./render shots/scenes.txt how-to-use.mp4
```

Needs g++, ffmpeg and the Liberation Sans font.

## Music

`music.cpp` composes the soundtrack from scratch (no samples, so nothing to license). It reads the same `scenes.txt`, so chords change with the steps and each tap gets a soft low thud. The style is cinematic: a muted clock, string ostinato, organ, low brass and drums in one long build. (The earlier, quieter piano version is in the git history.) Keep step lengths to whole or half seconds so they stay on the beat.

```
g++ -O2 -std=c++17 music.cpp -o music
./music shots/scenes.txt music.wav
ffmpeg -i how-to-use.mp4 -i music.wav -map 0:v -map 1:a -c:v copy -af "volume=6.7dB,alimiter=limit=0.8:level=false" -c:a aac -b:a 192k -ar 48000 -movflags +faststart how-to-use-music.mp4
```
