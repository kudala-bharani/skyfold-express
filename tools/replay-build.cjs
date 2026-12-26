'use strict';
// Build the optional comparison separately. The offline game never loads or
// depends on the experiment, network resources or the public film.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const bundle = (file) =>
  esbuild.buildSync({
    absWorkingDir: root,
    entryPoints: ['replay/' + file],
    bundle: true,
    minify: true,
    write: false,
    target: 'es2021',
    legalComments: 'inline',
    loader: { '.webp': 'dataurl', '.woff2': 'dataurl', '.mp3': 'dataurl' },
  }).outputFiles[0].text;
const js = bundle('view.js');
const css = bundle('style.css');
if (/data:audio|AudioContext|MediaRecorder|SmartSpectraCapi|api\/start/.test(js)) {
  throw Error('Keep camera, audio and recording logic out of the replay.');
}
const legal = ['THREE', 'fraunces', 'nunito', 'barlow-condensed']
  .map((name) => read('docs/' + name + '.txt'))
  .join('\n\n')
  .replaceAll('--', '- -');
const html = read('replay/index.html')
  .replace('/* STYLE */', () => css)
  .replace('/* SCRIPT */', () => js.replace(/<\/script/gi, '<\\/script'))
  .replace('</body>', () => '<!-- Notices\n' + legal + '\n-->\n</body>');
const where = path.join(root, '.work', 'replay');
fs.mkdirSync(where, { recursive: true });
fs.writeFileSync(path.join(where, 'index.html'), html);
console.log(
  'Interactive comparison · ' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB · .work/replay/index.html'
);
