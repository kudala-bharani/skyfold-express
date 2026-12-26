'use strict';

// Explicit terminal-only option for laptops with several camera inputs.
// A device can be selected before a game session. Starting capture is still
// reserved for the separate in-game consent flow. Never print a native ID.
function names(list) {
  return list
    .filter((c) => c && typeof c.id === 'string' && c.id.trim() && !c.id.includes('\0'))
    .map((c, i) => {
      const text =
        typeof c.name === 'string' && c.name !== c.id
          ? c.name
              .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 80)
          : '';
      const label = text && !text.includes(c.id) ? text : 'Camera ' + (i + 1);
      return { id: c.id, label };
    });
}
function select(list, choice) {
  if (typeof choice !== 'string' || !/^[1-9]\d*$/.test(choice.trim())) return;
  return list[Number(choice.trim()) - 1]?.id;
}

// Discovery only. Do not create a sensor, open a stream, authenticate a key,
// or expose device names (which can include personal names) to the page.
function cameraCheck(cameraId, list = () => require('@smartspectra/node-sdk').SmartSpectraSDK.availableCameras()) {
  try {
    const cameras = names(list());
    const candidates = cameraId === undefined ? cameras : cameras.filter(c => c.id === cameraId);
    if (!candidates.length) return cameraId === undefined ? 'missing' : 'unplugged';
    const iphone = candidates.some(c => /iphone|continuity camera/i.test(c.label) && !/desk view/i.test(c.label));
    if (candidates.length > 1) return iphone ? 'multiple-iphone' : 'multiple';
    return iphone ? 'iphone' : 'detected';
  } catch {
    return 'unknown';
  }
}

async function chooseCamera() {
  const { stdin: input, stdout: output } = process;
  if (!input.isTTY || !output.isTTY) throw Error('An interactive terminal is required.');
  const { SmartSpectraSDK } = require('@smartspectra/node-sdk');
  const list = names(SmartSpectraSDK.availableCameras());
  if (!list.length) throw Error('No cameras found.');
  console.log('Available cameras on this computer');
  list.forEach(({ label }, i) => console.log('  ' + (i + 1) + '  ' + label));
  const terminal = require('node:readline/promises').createInterface({ input, output });
  try {
    const id = select(list, await terminal.question('Choose a camera number or press Return to cancel. '));
    if (id === undefined) throw Error('No selection.');
    console.log('Camera selected. Capture stays off until you consent in the game.');
    return id;
  } finally {
    terminal.close();
  }
}

module.exports = { names, select, chooseCamera, cameraCheck };
