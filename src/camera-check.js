import { checkCamera } from './live.js';

const help = {
  'missing-mac': 'No camera found. For iPhone, connect by USB, tap Trust if asked, then lock it and place it sideways facing you. Check Terminal under Mac Settings → Privacy & Security → Camera.',
  missing: 'No camera found. Connect your webcam and check camera access for the app running the game server.',
  unplugged: 'The camera chosen in Terminal is missing. Reconnect it or relaunch to choose a different camera.',
  iphone: 'iPhone camera detected. Capture is off.',
  detected: 'Camera detected. Capture is off.',
  'multiple-iphone': 'iPhone detected among several cameras. To pick it explicitly, launch with --choose-camera in Terminal.',
  multiple: 'Several cameras detected. To choose one, launch with --choose-camera in Terminal.',
  unknown: 'Could not check devices. Check that the latest game launcher is running.',
  busy: 'A camera session is already open. Stop it before checking again.',
};

export function mountCameraCheck(button, label, check = checkCamera) {
  let controller, retry;
  const cancel = () => {
    clearTimeout(retry);
    controller?.abort();
    controller = null;
  };
  const scan = async (remaining) => {
    cancel();
    if (document.hidden) return;
    const owner = (controller = new AbortController());
    button.disabled = true;
    if (remaining === 15) label.textContent = 'Looking for a camera…';
    const status = await check(owner.signal);
    if (owner.signal.aborted || document.hidden) return;
    button.disabled = false;
    button.textContent = 'Check again';
    const missing = ['missing-mac', 'missing', 'unplugged'].includes(status);
    const watching = missing && remaining > 0;
    label.dataset.state = missing ? 'missing' : 'checked';
    const text = help[status] + (watching ? ' Checking again for up to a minute.' : '');
    if (label.textContent !== text) label.textContent = text;
    if (watching) retry = setTimeout(() => scan(remaining - 1), 4000);
  };
  const hide = () => {
    if (!document.hidden) return;
    cancel();
    button.disabled = false;
    label.textContent = 'Check for a camera without starting video or using credits.';
    label.removeAttribute('data-state');
  };
  button.onclick = () => scan(15);
  document.addEventListener('visibilitychange', hide);
  return () => {
    cancel();
    button.onclick = null;
    document.removeEventListener('visibilitychange', hide);
  };
}
