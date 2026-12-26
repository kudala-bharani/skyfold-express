'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const album = import('../src/album.js');
const rig = async () => {
  const { Album } = await album;
  const shelf = new Album(),
    game = { index: 1, stamps: [true, true, false], stars: [false, true, false], variant: 1 };
  const thumb = { id: 'small' };
  let callback;
  const save = () =>
    shelf.file(
      game,
      {
        toBlob(cb, type) {
          assert.equal(type, 'image/jpeg');
          callback = cb;
        },
      },
      thumb
    );
  save();
  return { shelf, thumb, save, game, encode: (name) => callback({ name, size: 120 }) };
};
const yes = () => true,
  frame = (x) => x;
test('album freezes the route, stars and edition at the exact exposure', async () => {
  const { shelf, thumb, game } = await rig();
  game.stamps[2] = true;
  game.stars[0] = true;
  game.index = 2;
  game.variant++;
  assert.equal(shelf.has(1), true);
  assert.equal(shelf.has(2), false);
  assert.equal(await shelf.print(2, frame, yes), undefined);
  assert.deepEqual(await shelf.print(1, frame, yes), {
    index: 1,
    stamps: [true, true, false],
    stars: [false, true, false],
    variant: 1,
    scene: thumb,
  });
});
test('a missing encoder, empty blob or failed decode still prints a small souvenir', async () => {
  const { shelf, thumb, game, encode } = await rig();
  encode('torn');
  const failure = () => {
    throw Error('low memory');
  };
  assert.equal((await shelf.print(1, frame, yes, failure)).scene, thumb);
  for (const scene of [
    { toBlob: failure },
    {},
    { toBlob: (cb) => cb(null) },
    { toBlob: (cb) => cb({ size: 0 }) },
  ]) {
    shelf.file(game, scene, thumb);
    assert.equal((await shelf.print(1, frame, yes, () => assert.fail('no file'))).scene, thumb);
  }
});
test('leaving the album or reframing mid-decode skips the outdated print and closes the bitmap', async () => {
  for (const leave of [false, true]) {
    const { shelf, encode, save } = await rig();
    let mounted = true,
      closed = 0;
    encode('wide');
    const result = await shelf.print(
      1,
      () => assert.fail('stale print'),
      () => mounted,
      async () => {
        if (leave) mounted = false;
        else save();
        return {
          close() {
            closed++;
          },
        };
      }
    );
    assert.equal(result, undefined);
    assert.equal(closed, 1);
  }
});
test('old encodes never overwrite a new photo and even a failed print releases its surface', async () => {
  const { shelf, encode } = await rig();
  let cb,
    closed = 0;
  const g = { index: 1, stamps: [], stars: [], variant: 1 };
  shelf.file(g, { toBlob: (cb1) => (cb = cb1) }, {});
  cb({ name: 'newest', size: 989 });
  encode('old');
  const decode = (data) => ({
    name: data.name,
    close() {
      closed++;
    },
  });
  assert.equal(await shelf.print(1, ({ scene }) => scene.name, yes, decode), 'newest');
  await assert.rejects(
    shelf.print(
      1,
      () => {
        throw Error('no paper');
      },
      yes,
      decode
    ),
    /no paper/
  );
  assert.equal(closed, 2);
});
