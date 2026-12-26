'use strict';

// Usage: node tools/read-ticket.cjs /local/path/to/live.mp4 > replay/dots.json
// This tool only accepts a local copy of the published 1280 x 720 game video.
// Its output is integer screen coordinates from the rendered controller dot.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
if (process.argv.length !== 3 || !fs.statSync(process.argv[2]).isFile()) {
  throw Error('Supply the local 1280 × 720 game clip as the only argument.');
}
const width = 68,
  height = 76,
  stride = width * height * 3;
const result = spawnSync(
  process.env.FFMPEG || 'ffmpeg',
  [
    '-nostdin',
    '-hide_banner',
    '-nostats',
    '-protocol_whitelist',
    'file',
    '-i',
    path.resolve(process.argv[2]),
    '-an',
    '-map',
    '0:v:0',
    '-vf',
    'crop=68:76:360:628,showinfo',
    '-vsync',
    '0',
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    '-',
  ],
  { maxBuffer: 32 * 1024 * 1024 }
);
if (result.error) throw result.error;
if (result.status) throw Error('The video could not be decoded.');
const log = result.stderr.toString();
const times = Array.from(log.matchAll(/pts_time:\s*([\d.]+)/g), (match) => Number(match[1]));
if (!/Video:.*1280x720/.test(log) || times.length * stride !== result.stdout.length || times.at(-1) < 44.5)
  throw Error('Expected the complete published Skyfold Express demo.');
const rows = [];
for (let tick = 290; tick <= 445; ++tick) {
  const t = tick / 10;
  const index = times.reduce((i, v, j) => (Math.abs(v - t) < Math.abs(times[i] - t) ? j : i), 0);
  if (Math.abs(times[index] - t) > 0.09) throw Error('No video frame near ' + t);
  let count = 0,
    sx = 0,
    sy = 0;
  for (let pixel = 0; pixel < width * height; ++pixel) {
    const offset = index * stride + pixel * 3;
    const r = result.stdout[offset],
      g = result.stdout[offset + 1],
      b = result.stdout[offset + 2];
    if (r > g + 58 && g < 158 && r > b + 65) {
      ++count;
      sx += (pixel % width) + 0.5;
      sy += Math.floor(pixel / width) + 0.5;
    }
  }
  if (count < 60 || count > 125) throw Error('Uncertain controller dot near ' + t);
  // The recorder puts neutral at (394,666), with +y pointing up.
  rows.push([Math.round(sx / count - 34), Math.round(38 - sy / count)]);
}
process.stdout.write('[\n' + rows.map((row) => '  ' + JSON.stringify(row)).join(',\n') + '\n]\n');
