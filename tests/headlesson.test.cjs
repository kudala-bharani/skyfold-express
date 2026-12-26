'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const css = fs.readFileSync(require.resolve('../src/headlesson.css'), 'utf8').replace(/\s+/g, '');
const art = import('../src/headlesson.js');

function frames(name) {
  const raw = css.split('@keyframeshl-' + name + '{')[1]?.split('}}')[0];
  assert.ok(raw, 'missing keyframes for ' + name);
  return Array.from((raw + '}').matchAll(/([^{}]+)\{([^{}]*)\}/g), ([, times, props]) => ({
    at: times.split(',').map(parseFloat),
    props,
  }));
}

test('the setup illustration is inert, self-contained and has no floating references', async () => {
  const { headLessonHTML: html } = await art;
  assert.match(html, /<div class="head-lesson" aria-hidden="true">/);
  assert.equal(html.match(/<svg\b/g).length, 1);
  assert.doesNotMatch(
    html,
    /<(?:script|animate|video|audio|foreignObject|canvas|image|button|input|text)\b|\son\w+=|href="(?!#)|url\((?!#)|tabindex=|undefined|NaN/
  );
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, name] of html.matchAll(/(?:href="|url\()#([\w-]+)/g)) assert.ok(ids.includes(name), name);
  for (const [, name] of css.matchAll(/animation-name:hl-([\w-]+)/g)) assert.ok(frames(name).length);
});

test('the illustrated hold lasts as long as the real one and both actions precede the crossing', async () => {
  const { DWELL } = await import('../src/journey.js');
  const cycle = Number(css.match(/animation-duration:([\d.]+)s/)[1]);
  const [empty, full] = frames('fill');
  assert.ok(Math.abs(((full.at[0] - empty.at.at(-1)) * cycle) / 100 - DWELL) < 1e-9);
  const [, meet] = frames('west');
  const [, shut] = frames('blink');
  const [wait, arrive] = frames('run');
  assert.ok(meet.at[0] <= empty.at.at(-1));
  assert.ok(meet.at[0] < shut.at[0]);
  assert.ok(Math.max(shut.at.at(-1), full.at[0]) < wait.at[1]);
  assert.ok(arrive.at[0] < meet.at.at(-1));
  assert.equal(frames('face')[1].at[0], meet.at[0]);
});

test('the two miniature rails meet under the check, then the engine rolls without sliding', async () => {
  const { headLessonHTML: html } = await art;
  const left = Number(html.match(/href="#hl-bank" transform="translate\((\d+) /)[1]);
  const right = Number(html.match(/class="hl-east">\s*<g transform="translate\((\d+) /)[1]);
  const x = Number(html.match(/<g transform="translate\((\d+) \d+\)">\s*<g class="hl-dashes"/)[1]);
  const offset = (part) => Number(frames(part)[1].props.match(/translateX\(([-\d.]+)px\)/)[1]);
  assert.equal(left + offset('west'), x);
  assert.equal(right + offset('east'), x);
  const radius = Number(html.match(/id="hl-tire">\s*<circle r="(\d+)"/)[1]);
  const degrees = (part) => Number(frames(part)[1].props.match(/rotate\(([-\d.]+)deg\)/)[1]);
  assert.ok(Math.abs(offset('run') - (radius * Math.PI * degrees('roll')) / 180) < 0.001);
  assert.equal(degrees('roll'), -degrees('link'));
  for (const part of ['roll', 'link'])
    assert.deepEqual(
      frames(part).map((p) => p.at),
      frames('run').map((p) => p.at)
    );
});
