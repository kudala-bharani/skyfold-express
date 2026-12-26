'use strict';
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const dist = path.join(root, 'dist');
const imageTypes = {
  webp: 'image/webp',
  woff2: 'font/woff2',
  mp3: 'audio/mpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
};

function build() {
  const result = esbuild.buildSync({
    absWorkingDir: root,
    entryPoints: ['src/main.js'],
    platform: 'browser',
    write: false,
    bundle: true,
    minify: true,
    target: ['es2021'],
    format: 'iife',
    legalComments: 'inline',
    loader: { '.webp': 'dataurl', '.mp3': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' },
  });
  const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const css = [
    'src/style.css',
    'src/workshop.css',
    'src/framer.css',
    'src/finish.css',
    'src/screening.css',
    'src/itinerary.css',
    'src/headlesson.css',
    'src/boarding.css',
  ]
    .map((name) => read(name))
    .join('\n')
    .replace(/url\(["']?(\.\.\/assets\/[\w\-./]+)["']?\)/g, (_, name) => {
      const bytes = fs.readFileSync(path.join(root, 'src', name));
      const type = imageTypes[name.split('.').pop()];
      if (!type) throw Error('Unknown asset type ' + name);
      return 'url("data:' + type + ';base64,' + bytes.toString('base64') + '")';
    });
  const legal = fs
    .readdirSync(path.join(root, 'docs'))
    .filter((x) => x.endsWith('.txt'))
    .sort()
    .map((f) => read('docs/' + f))
    .join('\n\n');
  const html = read('src/index.html')
    .replace('/* CSS */', () => css)
    .replace('/* GAME */', () => js)
    .replace(
      '</body>',
      () => '\n<!-- Third-party notices\n' + legal.replaceAll('--', '- -') + '\n-->\n</body>'
    );
  if (!html.includes(js) || !html.includes(css)) throw Error('Incomplete HTML');
  fs.mkdirSync(dist, { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html.part'), html);
  fs.renameSync(path.join(dist, 'index.html.part'), path.join(dist, 'index.html'));
  console.log(
    'Skyfold Express • ' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB • dist/index.html'
  );
}
build();
if (process.argv.includes('--watch')) {
  let timer;
  for (const name of ['src', 'assets'])
    fs.watch(path.join(root, name), { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          build();
        } catch (e) {
          console.log(e.message);
        }
      }, 150);
    });
}
