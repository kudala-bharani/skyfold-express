'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const atlas = import('../src/itinerary.js');
const geometry = import('../src/geometry.js');
const journey = import('../src/journey.js');

function controls(html) {
  return [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, tag, content]) => ({
    number: Number(tag.match(/data-stop="(\d+)"/)[1]),
    name: tag.match(/aria-label="([^"]+)"/)[1],
    disabled: /\bdisabled\b/.test(tag),
    current: tag.includes('aria-current="step"'),
    status: tag.match(/data-status="(\w+)"/)[1],
    hasStar: content.includes('class="it-star"'),
    hasTrain: content.includes('class="it-engine"'),
    content,
    tag,
  }));
}

test('both folds share one keyboard sequence, one train and the six real landmarks', async () => {
  const { Journey } = await journey;
  const { itineraryHTML } = await atlas;
  const { stations } = await geometry;
  const html = itineraryHTML(new Journey());
  const buttons = controls(html);
  assert.equal(buttons.length, stations.length);
  assert.equal(buttons.filter((b) => b.hasTrain).length, 1);
  assert.ok(buttons[0].hasTrain && buttons[0].current);
  for (const [i, button] of buttons.entries()) {
    assert.equal(button.number, i);
    assert.ok(button.name.includes(stations[i].name));
    assert.ok(button.content.includes('>' + stations[i].name + '<'));
    assert.ok(button.content.includes('data-landmark="' + stations[i].landmark + '"'));
    assert.match(button.tag, /type="button"/);
    assert.doesNotMatch(button.tag, /tabindex=/);
    assert.equal(button.disabled, i !== 0);
    assert.equal(button.disabled, button.name.includes('Locked'));
    assert.doesNotMatch(button.name, /Current stop.*Next stop/);
  }
});

test('only stamped stations and the first outstanding stop are selectable', async () => {
  const { itineraryHTML } = await atlas;
  const { stations } = await geometry;
  // Include out-of-order stamps to catch assumptions about the total count.
  for (let mask = 0; mask < 2 ** stations.length; mask++) {
    const stamps = stations.map((_, i) => Boolean(mask & (1 << i)));
    const next = stamps.indexOf(false);
    const index = next < 0 ? 5 : next;
    const list = controls(itineraryHTML({ index, stamps, stars: stations.map(() => false) }));
    assert.deepEqual(
      list.map((b) => b.disabled),
      stamps.map((done, i) => !done && i !== next)
    );
    assert.deepEqual(
      list.map((b) => b.status),
      stamps.map((done, i) => (done ? 'visited' : i === next ? 'next' : 'locked'))
    );
    assert.deepEqual(
      list.filter((b) => b.current).map((b) => b.number),
      [index]
    );
    assert.deepEqual(
      list.filter((b) => b.hasTrain).map((b) => b.number),
      [index]
    );
  }
});

test('an earned star, the next stop and the train remain independent on replay', async () => {
  const { Journey } = await journey;
  const { itineraryHTML } = await atlas;
  const game = new Journey();
  game.stamps.fill(true, 0, 4);
  game.open(4);
  game.stars[4] = true; // Stars are awarded before the train arrives.
  let buttons = controls(itineraryHTML(game));
  assert.ok(buttons[4].current && buttons[4].hasTrain && buttons[4].hasStar);
  assert.match(buttons[4].name, /Star collected/);
  assert.doesNotMatch(buttons[4].name, /Delivered/);
  assert.ok(buttons[5].disabled);

  game.open(1);
  buttons = controls(itineraryHTML(game));
  assert.ok(buttons[1].current && buttons[1].hasTrain);
  assert.match(buttons[1].name, /Delivered.*Play again/);
  assert.equal(buttons[1].hasStar, false);
  assert.ok(!buttons[4].current && !buttons[4].disabled && buttons[4].hasStar);
  assert.match(buttons[4].name, /Next stop/);
  assert.equal(buttons.filter((b) => b.hasStar).length, game.collected);
});

test('the last stamp lights the beacon and Night Mail follows the selected engine', async () => {
  const { Journey } = await journey;
  const { itineraryHTML } = await atlas;
  const game = new Journey();
  game.open(5);
  game.stamps.fill(true, 0, 5);
  game.stars.fill(true);
  const before = itineraryHTML(game);
  assert.doesNotMatch(before, /fill="url\(#atlas-beam\)"/);
  game.stamps[5] = true;
  const arrived = itineraryHTML(game);
  assert.match(arrived, /fill="url\(#atlas-beam\)"/);
  assert.ok(controls(arrived).every((b) => !b.disabled && b.hasStar));
  game.gala = true;
  const night = controls(itineraryHTML(game));
  const regular = controls(arrived);
  assert.notEqual(night[5].content, regular[5].content);
  assert.deepEqual(night.slice(0, 5), regular.slice(0, 5));
  game.gala = false;
  assert.equal(itineraryHTML(game), arrived);
});

test('the two scenic routes have no dangling local paint or symbol references', async () => {
  const { itineraryHTML } = await atlas;
  const stamps = Object.freeze(Array(6).fill(true));
  const snapshot = Object.freeze({
    stamps,
    stars: stamps,
    index: 3,
    options: Object.freeze({ reduced: true }),
  });
  const html = itineraryHTML(snapshot);
  assert.equal(itineraryHTML(snapshot), html);
  assert.match(html, /class="itinerary it-still"/);
  assert.doesNotMatch(html, /undefined|NaN|Infinity|<script|https?:|<animate/);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  const unique = new Set(ids);
  assert.equal(unique.size, ids.length);
  for (const [, target] of html.matchAll(/(?:href="|url\()#([\w-]+)/g))
    assert.ok(unique.has(target), 'missing #' + target);
});

test('each bridge meets its two station centres on both drawings', async () => {
  const { Journey } = await journey;
  const { itineraryHTML } = await atlas;
  const html = itineraryHTML(new Journey());
  const buttons = controls(html);
  const folds = [
    ...html.matchAll(/<svg class="it-(across|down)"[^>]+viewBox="0 0 (\d+) (\d+)">([\s\S]*?)<\/svg>/g),
  ];
  assert.equal(folds.length, 2);
  for (const [, fold, width, height, drawing] of folds) {
    const coord = (button, axis, size) => {
      const key = '--it-' + (fold === 'down' ? 'n' : '') + axis + ':';
      return Math.round((parseFloat(button.tag.split(key)[1]) * size) / 100);
    };
    const centres = buttons.map((b) => [coord(b, 'x', width), coord(b, 'y', height)]);
    const bridges = [
      ...drawing.matchAll(/<path d="M(\d+) (\d+) H\d+ C[^"]+ (\d+) H(\d+)"[^>]+stroke-dasharray="4 6"/g),
    ];
    assert.equal(bridges.length, buttons.length - 1);
    for (const [i, [, x, y, y2, x2]] of bridges.entries()) {
      assert.deepEqual([Number(x), Number(y)], centres[i]);
      assert.deepEqual([Number(x2), Number(y2)], centres[i + 1]);
    }
    for (const [x, y] of centres) {
      assert.ok(x >= 104 && x <= width - 104);
      assert.ok(y >= 132 && y <= height - 66);
    }
  }
});
