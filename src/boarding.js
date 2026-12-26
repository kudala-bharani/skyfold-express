import { headLessonHTML } from './headlesson.js';
import { icon } from './ink.js';

// A local illustration, available even in the offline build. Preserve a
// legible three-step explanation if the visitor turns off animation.
export function boardingHTML() {
  return `
    <section id="boarding" aria-label="How to use head controls">
      <div class="manual-caption">
        <b>${icon('booklet')} Control guide</b>
        <button id="lesson-toggle" type="button" aria-controls="cab-illustration">${icon('pause')}Pause illustration</button>
      </div>
      <div id="cab-illustration" aria-hidden="true">${headLessonHTML}</div>
      <ol>
        <li><b>Start centered.</b> Sit alone in view, facing the screen.</li>
        <li><b>Lean gently.</b> Make one ring with the two brass halves.</li>
        <li aria-live="polite" id="join-method"></li>
      </ol>
    </section>`;
}
export function connectGuide(sheet, game) {
  const stage = sheet.querySelector('.head-lesson');
  const button = sheet.querySelector('#lesson-toggle');
  const method = sheet.querySelector('#join-method');
  const wait = sheet.querySelector('#wait-mode');
  if (!stage || !button || !method) return;
  const title = () => {
    const hold = wait ? wait.checked : game.options.dwell;
    stage.classList.toggle('is-hold', hold);
    method.innerHTML = hold
      ? '<b>Hold still on green.</b> Keep the ring steady for 1.15 seconds.'
      : '<b>Blink on green.</b> One natural blink joins the rails.';
  };
  if (wait) wait.addEventListener('change', title);
  title();
  button.hidden = game.options.reduced;
  button.onclick = () => {
    const paused = stage.classList.toggle('is-paused');
    button.innerHTML = paused ? icon('play') + 'Play illustration' : icon('pause') + 'Pause illustration';
  };
}
