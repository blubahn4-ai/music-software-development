#!/usr/bin/env bash
# Muxes a recording made by record.cjs into midi-player-demo.mp4 and writes midi-player-demo.en.srt.
# Usage: bash build-video.sh <recording-dir>   (needs ffmpeg and node)
set -euo pipefail
IN="$1"; HERE="$(cd "$(dirname "$0")" && pwd)"
VIDEO="$(ls "$IN"/page@*.webm | head -1)"
read -r AUDIO_START SAVED END < <(node -e "const t=require('$IN/timing.json').marks; console.log(t.audioStart, t.saved, t.end)")
# Page audio (what the player played, at the speed, key and mix shown) starts when the AudioContext was created.
# Under the closing captions: the WAV the video saves (original speed and key, drums muted), quieter, fading out.
ffmpeg -y -v error -i "$VIDEO" -i "$IN/page-audio.webm" -i "$IN/export.wav" -filter_complex "\
[1:a]aresample=48000,adelay=$(node -e "console.log(Math.round($AUDIO_START*1000))"):all=1[page];\
[2:a]aresample=48000,volume=0.35,afade=t=out:st=$(node -e "console.log(Math.max(0,$END-$SAVED-3).toFixed(2))"):d=3,adelay=$(node -e "console.log(Math.round($SAVED*1000))"):all=1[bed];\
[page][bed]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo[a]" \
  -map 0:v -map "[a]" -t "$END" -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart \
  "$HERE/midi-player-demo.mp4"
# Captions file from the recorded caption times (each cue ends 50 ms before the next).
node -e "
const { captions, marks } = require('$IN/timing.json');
const ts = (s) => { const ms = Math.round(s * 1000); const p = (n, w = 2) => String(n).padStart(w, '0'); return p(Math.floor(ms / 3600000)) + ':' + p(Math.floor(ms / 60000) % 60) + ':' + p(Math.floor(ms / 1000) % 60) + ',' + p(ms % 1000, 3); };
const out = captions.map(([t, text], i) => (i + 1) + '\n' + ts(t) + ' --> ' + ts(i + 1 < captions.length ? captions[i + 1][0] - 0.05 : marks.end) + '\n' + text + '\n');
require('fs').writeFileSync('$HERE/midi-player-demo.en.srt', out.join('\n'));
"
cp "$IN/timing.json" "$HERE/timing.json"
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,sample_rate,channels -of compact "$HERE/midi-player-demo.mp4"
