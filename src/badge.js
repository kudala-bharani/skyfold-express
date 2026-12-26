import * as T from 'three';
import { Kit } from './craft.js';
import { clamp, damp, ELEVATION, ease, distance, markPositions } from './geometry.js';

// The star on the cab is also a perspective puzzle. Its left and right
// wings are fixed to two different depths. Uniform scale about the sight
// line, as for the bridges, makes the gold inlays line up when it is solved.
function wing() {
  const k = new Kit();
  function feather(shape, z, depth, finish, color, bevel) {
    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      curveSegments: 9,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: bevel,
      bevelThickness: bevel,
    });
    k.shape(geo, color, 0, 0, z, 1, 1, 1, null, finish);
    geo.dispose();
  }
  for (let i = 2; i >= 0; i--) {
    const y = 0.155 - 0.194 * i,
      len = 1.57 - i * 0.253;
    function shape(pad = 0) {
      const path = new T.Shape(),
        base = 0.343 + pad;
      path.moveTo(base, y - pad);
      path.quadraticCurveTo(0.68, y - 0.037 - pad, len - pad, y + 0.269 - pad);
      path.bezierCurveTo(
        len - 0.087 - pad,
        y - 0.06 + pad,
        len - 0.323 - pad,
        y - 0.104 + pad,
        base,
        y - 0.144 + pad
      );
      path.closePath();
      return path;
    }
    const z = 0.024 * (2 - i);
    feather(shape(), z, 0.027, 'glow', '#173649', 0.035);
    feather(shape(0.009), z + 0.047, 0.028, 'glow', '#ffc14f', 0.004);
    const gleam = new T.Shape()
      .moveTo(0.416, y - 0.035)
      .quadraticCurveTo(0.676, y - 0.055, len - 0.052, y + 0.211)
      .quadraticCurveTo(0.711, y - 0.13, 0.416, y - 0.093);
    gleam.closePath();
    feather(gleam, z + 0.083, 0.012, 'glow', '#fff5b3', 0.004);
  }
  const crescent = new T.Shape();
  crescent.moveTo(0.115, 0.353);
  crescent.bezierCurveTo(0.578, 0.264, 0.58, -0.232, 0.145, -0.351);
  crescent.bezierCurveTo(0.39, -0.124, 0.39, 0.116, 0.115, 0.353);
  crescent.closePath();
  feather(crescent, 0.064, 0.067, 'glow', '#173649', 0.031);
  feather(crescent, 0.147, 0.013, 'glow', '#ffd368', 0.007);
  k.ball('#fff3ad', 0.382, 0, 0.188, 0.047, 0.047, 0.038, 7, 'glow');
  return k.group(false);
}
export function crestPose(mark, side, detail, oscillation) {
  const scale = mark[3] * detail;
  return { x: mark[0], y: mark[1], z: mark[2], size: scale, rot: side * oscillation };
}
export function starWings(parent) {
  const root = new T.Group();
  root.name = 'Northlight post • winged star';
  const forms = [wing(), wing()];
  const holders = forms.map((form, i) => {
    const pivot = new T.Group();
    root.add(pivot);
    pivot.rotation.x = -ELEVATION;
    pivot.add(form);
    form.scale.x = i === 0 ? -1 : 1;
    return pivot;
  });
  parent.add(root);
  root.visible = false;
  let leg = null,
    amount = 0,
    captured = null;
  function update(game, width, height, dt, replay = false, star = null) {
    root.visible = false;
    if (game.leg !== leg || game.phase !== 'align' || !game.bonusKnown || replay) {
      leg = game.leg;
      captured = null;
      amount = 0;
      if (!game.bonusKnown || game.phase !== 'align' || replay) return;
    }
    const b = leg.bonus;
    const closeness = game.sideways ? Math.abs(b.x - game.view.x) : distance(b, game.view);
    const ready = game.isStar;
    const reveal =
      game.look || game.inspect > 0.02 || game.wonStar || b.open === 0
        ? 0
        : game.hunt || ready
          ? 1
          : ease((0.35 - closeness) / 0.19);
    // First move with the released star, then fold the two wings back
    // together. Base the gesture on time since the catch, so a missed frame
    // can't collapse the entire crest at once.
    const release = game.wonStar && game.motion && !game.look && game.inspect < 0.02;
    const age = release ? Math.max(0, game.clock - game.starAt) : Infinity;
    if (release) {
      captured ??= amount;
      amount = captured * (1 - ease((age - 0.017) / 0.253));
    } else {
      captured = null;
      amount = game.motion ? damp(amount, reveal, reveal ? 16 : 23, dt) : reveal;
    }
    if (amount < 0.015) return;
    root.visible = true;
    const activity = game.motion ? Math.sin(game.clock * 5.1) * 0.07 : 0;
    const span = clamp(Math.max(1, 605 / width, 380 / height), 1, 1.65);
    const points = markPositions(leg);
    const power = (0.99 + 0.01 * Number(ready)) * span;
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const p = crestPose(points[i], side, power, activity + (0.76 - amount * 0.76));
      const o = holders[i];
      o.position.set(p.x, p.y, p.z);
      if (release && star) {
        const factor = points[i][3] / points[0][3];
        o.position.x += (star.x - points[0][0]) * factor;
        o.position.y += (star.y - points[0][1]) * factor;
        o.position.z += (star.z - points[0][2]) * factor;
      }
      const flap = release ? Math.sin(Math.PI * clamp(age / 0.258)) : 0;
      o.scale.setScalar(p.size * amount * (1 + 0.071 * flap));
      forms[i].rotation.z = p.rot + side * 0.21 * flap;
      forms[i].rotation.y = side * ((1 - amount) * 0.07 + 0.22 * flap);
    }
  }
  return { root, update };
}
