// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Neon vector shapes with glow, a parallax starfield that answers the ship's
// movement under drifting nebulae and a rim-lit planet, thruster flames and dash streaks
// on the ship, shockwave rings from the big deaths, score pops that float a kill's
// points up off its wreck, a bomb flash that whites the field
// out for a breath, a HUD with score, wave, lives, combo pips and its letter rank, the
// dash drive, the bomb rack and the bubble indicator, the Dreadnought's health bar
// while it is on the field — violet, and named PRIME, on the rematch — and panels for
// title, pause and game over. Text that holds a number is rebuilt only when the number
// changes, so a frame allocates nothing.

import { BOMB, BOSS, BUTTONS, DASH, FIELD, FONT, LIVES_MAX, PALETTE, POD, SHIP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 800, line: 32 };
const LIFE_SIZE = 22;
const LIFE_GAP = 10;

/** The combo rank letters' colours: cool for C, storm-red for S. */
const RANK_COLORS = { C: '#7aa5ff', B: '#59ff8a', A: '#ff9f1c', S: '#ff4d5e' };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const bestLabel = cachedLabel('BEST ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const comboLabel = cachedLabel('COMBO x');

  // The starfield: three parallax layers, placed once, drifting slowly downward.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [70, 46, 26][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: ((i * 197.3 + layer * 911.7) % FIELD.width),
        y: ((i * 311.9 + layer * 577.3) % FIELD.height),
        layer,
        size: [1, 1.6, 2.4][layer],
        twinkle: (i * 0.37 + layer) % 1,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function glow(color, blur) {
    context.shadowColor = color;
    context.shadowBlur = blur;
  }

  function drawBackground(state) {
    const elapsed = state.elapsed;
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.space);
    gradient.addColorStop(1, PALETTE.backdrop);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Three soft nebulae, drifting across the sky so slowly the field feels alive
    // even when nothing is shooting: each wanders on its own long, slow circuit.
    const nebula = (x, y, radius, color) => {
      const glowGradient = context.createRadialGradient(x, y, 0, x, y, radius);
      glowGradient.addColorStop(0, color);
      glowGradient.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = glowGradient;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    };
    nebula(240 + Math.sin(elapsed * 0.021) * 46, 150 + Math.cos(elapsed * 0.017) * 30, 320, 'rgba(14,42,74,0.55)');
    nebula(1060 + Math.cos(elapsed * 0.013) * 52, 560 + Math.sin(elapsed * 0.019) * 34, 360, 'rgba(58,15,61,0.5)');
    nebula(700 + Math.sin(elapsed * 0.011 + 2.1) * 60, 640 + Math.cos(elapsed * 0.015 + 1.2) * 22, 300, 'rgba(16,58,64,0.42)');
    drawPlanet(elapsed);
    // Stars drift down slowly, each layer at its own speed, twinkling — and each
    // layer also answers the ship: the nearer the layer, the more the field
    // slides against the ship's position, so flying feels like moving through
    // depth rather than across a backdrop.
    const parallax = [0.015, 0.04, 0.09];
    for (const star of stars) {
      const speed = [6, 12, 22][star.layer];
      const shift = parallax[star.layer];
      const x = (((star.x - state.ship.x * shift) % FIELD.width) + FIELD.width) % FIELD.width;
      const y = (((star.y + elapsed * speed - state.ship.y * shift * 0.6) % FIELD.height) + FIELD.height) % FIELD.height;
      const alpha = 0.45 + 0.4 * Math.sin(elapsed * 1.5 + star.twinkle * 6.28);
      context.globalAlpha = alpha;
      context.fillStyle = star.layer === 2 ? '#cfe9ff' : '#8fa8cc';
      context.fillRect(x, y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  /** A banded gas giant hanging in the top-right sky: a dark disc, darker bands,
   *  and a cyan rim where the light catches it. It barely moves — a slow sway —
   *  so it reads as something far away behind the fight. */
  function drawPlanet(elapsed) {
    const x = 1104 + Math.sin(elapsed * 0.01) * 8;
    const y = 192 + Math.cos(elapsed * 0.008) * 6;
    const radius = 84;
    context.save();
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = PALETTE.planet;
    context.fill();
    context.clip();
    context.fillStyle = PALETTE.planetBand;
    context.fillRect(x - radius, y - 34, radius * 2, 15);
    context.fillRect(x - radius, y + 8, radius * 2, 11);
    context.fillRect(x - radius, y + 42, radius * 2, 17);
    context.restore();
    context.save();
    context.strokeStyle = PALETTE.planetRim;
    context.globalAlpha = 0.75;
    context.lineWidth = 3;
    glow(PALETTE.planetRim, 10);
    context.beginPath();
    context.arc(x, y, radius - 1, Math.PI * 0.95, Math.PI * 1.62);
    context.stroke();
    context.restore();
  }

  function drawShip(state) {
    const ship = state.ship;
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0) return;
    // The thruster flame: a flickering tongue behind the hull, opposite the way
    // the ship is actually moving, longer the faster it goes.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 90) {
      const back = Math.atan2(ship.vy, ship.vx) + Math.PI;
      const flame = 13 + speed * 0.028 + Math.sin(state.elapsed * 42) * 3.5;
      const baseX = ship.x + Math.cos(back) * 10;
      const baseY = ship.y + Math.sin(back) * 10;
      const sideX = Math.cos(back + Math.PI / 2) * 6;
      const sideY = Math.sin(back + Math.PI / 2) * 6;
      context.save();
      glow(PALETTE.ship, 12);
      context.fillStyle = PALETTE.ship;
      context.globalAlpha = 0.8;
      context.beginPath();
      context.moveTo(baseX + sideX, baseY + sideY);
      context.lineTo(baseX + Math.cos(back) * flame, baseY + Math.sin(back) * flame);
      context.lineTo(baseX - sideX, baseY - sideY);
      context.closePath();
      context.fill();
      context.restore();
    }
    // Mid-dash, the ship drags three bright streaks behind it, the way a
    // charger's dash does: the speed is the picture.
    if (ship.dashTime > 0) {
      context.save();
      context.globalAlpha = 0.55;
      context.strokeStyle = PALETTE.dash;
      context.lineWidth = 3;
      glow(PALETTE.dash, 10);
      for (const side of [-11, 0, 11]) {
        const px = -ship.dashDirY * side;
        const py = ship.dashDirX * side;
        context.beginPath();
        context.moveTo(ship.x + px - ship.dashDirX * 18, ship.y + py - ship.dashDirY * 18);
        context.lineTo(ship.x + px - ship.dashDirX * 78, ship.y + py - ship.dashDirY * 78);
        context.stroke();
      }
      context.restore();
    }
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    glow(PALETTE.ship, 18);
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(22, 0);
    context.lineTo(-14, -13);
    context.lineTo(-8, 0);
    context.lineTo(-14, 13);
    context.closePath();
    context.fill();
    glow(PALETTE.ship, 0);
    context.fillStyle = PALETTE.shipCore;
    context.beginPath();
    context.moveTo(12, 0);
    context.lineTo(-6, -6);
    context.lineTo(-3, 0);
    context.lineTo(-6, 6);
    context.closePath();
    context.fill();
    // Twin cannon barrels glow violet at the wingtips while the power-up lasts.
    if (ship.twin > 0) {
      context.fillStyle = PALETTE.twin;
      context.beginPath();
      context.arc(16, -SHIP.twinSpread, 3.5, 0, Math.PI * 2);
      context.arc(16, SHIP.twinSpread, 3.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    // Shield ring while the shield power-up lasts.
    if (ship.shield > 0) {
      context.save();
      context.globalAlpha = 0.45 + 0.25 * Math.sin(state.elapsed * 6);
      context.strokeStyle = PALETTE.shield;
      context.lineWidth = 3;
      glow(PALETTE.shield, 14);
      context.beginPath();
      context.arc(ship.x, ship.y, SHIP.radius + 10, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
    // The bubble, outside everything: a clear ice-blue ring with a bright
    // highlight arc riding its top, so it reads as a soap bubble with a ship
    // inside — one hit is all it will ever take, and it looks the part.
    if (ship.bubble) {
      context.save();
      context.globalAlpha = 0.85;
      context.strokeStyle = PALETTE.bubble;
      context.lineWidth = 2.5;
      glow(PALETTE.bubble, 12);
      context.beginPath();
      context.arc(ship.x, ship.y, SHIP.radius + 17, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 0.95;
      context.strokeStyle = '#ffffff';
      context.lineWidth = 3;
      context.beginPath();
      const sweep = state.elapsed * 0.9;
      context.arc(ship.x, ship.y, SHIP.radius + 17, sweep - 2.2, sweep - 1.15);
      context.stroke();
      context.restore();
    }
  }

  function drawPod(pod) {
    context.save();
    context.translate(pod.x, pod.y);
    context.rotate(pod.angle);
    glow(PALETTE.pod, 16);
    context.fillStyle = PALETTE.pod;
    context.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      const px = Math.cos(angle) * POD.radius;
      const py = Math.sin(angle) * POD.radius;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
    glow(PALETTE.pod, 0);
    context.fillStyle = PALETTE.podCore;
    context.fillRect(-5, -5, 10, 10);
    context.restore();
  }

  function rockPath(rock) {
    context.beginPath();
    const points = 9;
    for (let i = 0; i < points; i += 1) {
      const angle = (i / points) * Math.PI * 2;
      const wobble = 0.82 + 0.18 * Math.sin(i * 2.7 + rock.radius);
      const px = Math.cos(angle) * rock.radius * wobble;
      const py = Math.sin(angle) * rock.radius * wobble;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
  }

  function drawAsteroid(rock) {
    context.save();
    context.translate(rock.x, rock.y);
    context.rotate(rock.angle);
    context.strokeStyle = PALETTE.asteroidEdge;
    context.fillStyle = '#241a33';
    context.lineWidth = 2;
    glow(PALETTE.asteroid, 8);
    rockPath(rock);
    context.fill();
    context.stroke();
    glow(PALETTE.asteroid, 0);
    // A white flash on the frame a shot lands, so hits read at a glance.
    if (rock.flash > 0) {
      context.globalAlpha = Math.min(1, rock.flash / 0.09) * 0.65;
      context.fillStyle = '#ffffff';
      rockPath(rock);
      context.fill();
      context.globalAlpha = 1;
    }
    context.fillStyle = PALETTE.asteroid;
    context.beginPath();
    context.arc(-rock.radius * 0.25, -rock.radius * 0.2, rock.radius * 0.16, 0, Math.PI * 2);
    context.arc(rock.radius * 0.3, rock.radius * 0.28, rock.radius * 0.12, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  /** The splitter, drawn on its own: a fat brood pod, its hull a ring of bumps
   *  that breathes, and inside it the two minis it will shed — pale darts that
   *  brighten and dim as if straining to get out. What it will become is written
   *  on it before it dies; nothing about the burst is a surprise. */
  function drawSplitter(drone, elapsed) {
    context.save();
    context.translate(drone.x, drone.y);
    const pulse = 1 + 0.05 * Math.sin(elapsed * 4 + drone.phase);
    context.scale(pulse, pulse);
    glow(PALETTE.splitter, 16);
    context.fillStyle = '#331a08';
    context.strokeStyle = PALETTE.splitter;
    context.lineWidth = 3;
    context.beginPath();
    const bumps = 9;
    for (let i = 0; i < bumps; i += 1) {
      const angle = (i / bumps) * Math.PI * 2 + drone.phase;
      const wobble = i % 2 === 0 ? 1 : 0.86;
      const px = Math.cos(angle) * drone.radius * wobble;
      const py = Math.sin(angle) * drone.radius * wobble;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
    context.stroke();
    glow(PALETTE.splitter, 0);
    if (drone.flash > 0) {
      context.globalAlpha = Math.min(1, drone.flash / 0.09) * 0.65;
      context.fillStyle = '#ffffff';
      context.fill();
      context.globalAlpha = 1;
    }
    // The unborn minis: two pale darts facing the way the pod faces, straining.
    const strain = 0.55 + 0.45 * Math.sin(elapsed * 6 + drone.phase);
    context.rotate(drone.angle);
    for (const side of [-8, 8]) {
      context.save();
      context.translate(2, side);
      context.globalAlpha = strain;
      context.fillStyle = PALETTE.mini;
      context.beginPath();
      context.moveTo(10, 0);
      context.lineTo(-7, -5.5);
      context.lineTo(-4, 0);
      context.lineTo(-7, 5.5);
      context.closePath();
      context.fill();
      context.restore();
    }
    context.fillStyle = PALETTE.splitterCore;
    context.beginPath();
    context.arc(0, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  /** Each drone kind has its own silhouette and colour, readable at a glance:
   *  the magenta hunter dart, the green weaver crescent, the amber charger wedge,
   *  the orange brood pod of the splitter — fat and round, with the two minis it
   *  will shed showing through its hull — and the mini itself, a small pale dart. */
  function drawDrone(drone, elapsed) {
    if (drone.kind === 'splitter') {
      drawSplitter(drone, elapsed);
      return;
    }
    context.save();
    context.translate(drone.x, drone.y);
    context.rotate(drone.angle);
    let body = PALETTE.hunter;
    let core = PALETTE.hunterCore;
    if (drone.kind === 'weaver') { body = PALETTE.weaver; core = PALETTE.weaverCore; }
    if (drone.kind === 'charger') { body = PALETTE.charger; core = PALETTE.chargerCore; }
    if (drone.kind === 'mini') { body = PALETTE.mini; core = PALETTE.miniCore; }
    // A charger about to dash flashes fast: the warning is the drawing, not a caption.
    if (drone.kind === 'charger' && drone.mode === 'windup' && Math.floor(elapsed * 14) % 2 === 0) {
      body = '#ffffff';
    }
    glow(body, 16);
    context.fillStyle = body;
    context.beginPath();
    if (drone.kind === 'mini') {
      context.moveTo(13, 0);
      context.lineTo(-9, -7);
      context.lineTo(-5, 0);
      context.lineTo(-9, 7);
    } else if (drone.kind === 'weaver') {
      context.moveTo(18, 0);
      context.quadraticCurveTo(2, -6, -14, -16);
      context.quadraticCurveTo(-6, 0, -14, 16);
      context.quadraticCurveTo(2, 6, 18, 0);
    } else if (drone.kind === 'charger') {
      context.moveTo(24, 0);
      context.lineTo(4, -17);
      context.lineTo(-18, -11);
      context.lineTo(-12, 0);
      context.lineTo(-18, 11);
      context.lineTo(4, 17);
    } else {
      context.moveTo(20, 0);
      context.lineTo(-12, -14);
      context.lineTo(-18, 0);
      context.lineTo(-12, 14);
    }
    context.closePath();
    context.fill();
    glow(body, 0);
    if (drone.flash > 0) {
      context.globalAlpha = Math.min(1, drone.flash / 0.09) * 0.7;
      context.fillStyle = '#ffffff';
      context.fill();
      context.globalAlpha = 1;
    }
    context.fillStyle = core;
    context.beginPath();
    context.arc(2, 0, 6, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // A dashing charger leaves speed streaks behind it.
    if (drone.kind === 'charger' && drone.mode === 'dash') {
      context.save();
      context.globalAlpha = 0.5;
      context.strokeStyle = PALETTE.charger;
      context.lineWidth = 3;
      const backX = Math.cos(drone.angle) * -1;
      const backY = Math.sin(drone.angle) * -1;
      for (const side of [-10, 0, 10]) {
        const px = -Math.sin(drone.angle) * side;
        const py = Math.cos(drone.angle) * side;
        context.beginPath();
        context.moveTo(drone.x + px + backX * 20, drone.y + py + backY * 20);
        context.lineTo(drone.x + px + backX * 52, drone.y + py + backY * 52);
        context.stroke();
      }
      context.restore();
    }
  }

  /** The Dreadnought: a wide armoured hull, a rotating segment ring, and an eye
   *  that watches the ship. Its health bar is drawn with the HUD. The Prime —
   *  the wave-10 rematch — wears the same hull in violet, carries its second
   *  counter-rotating ring from the moment it arrives, and watches with a
   *  wider eye: the rematch is recognisable before it fires a shot. */
  function drawBoss(state) {
    const boss = state.boss;
    const hull = boss.prime ? PALETTE.bossPrime : PALETTE.boss;
    const core = boss.prime ? PALETTE.bossPrimeCore : PALETTE.bossCore;
    context.save();
    context.translate(boss.x, boss.y);
    glow(hull, 22);
    // Rotating armour segments around the hull — spinning far faster once the
    // Dreadnought has unleashed, and joined by a second, counter-rotating ring.
    // The Prime wears that second ring from the start: it is its silhouette.
    context.strokeStyle = hull;
    context.lineWidth = 7;
    const ringSpin = state.elapsed * (boss.phase2 ? 0.95 : 0.35);
    for (let i = 0; i < 6; i += 1) {
      const from = ringSpin + (i / 6) * Math.PI * 2;
      context.beginPath();
      context.arc(0, 0, BOSS.radius + 12, from, from + 0.62);
      context.stroke();
    }
    if (boss.phase2 || boss.prime) {
      context.lineWidth = 4;
      for (let i = 0; i < 8; i += 1) {
        const from = -ringSpin * 0.7 + (i / 8) * Math.PI * 2;
        context.beginPath();
        context.arc(0, 0, BOSS.radius + 24, from, from + 0.4);
        context.stroke();
      }
    }
    // The hull: a broad hexagon, dark inside, edged in the boss's own colour.
    context.fillStyle = boss.prime ? '#1d0a2e' : '#2a0a16';
    context.lineWidth = 3;
    context.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = Math.cos(angle) * BOSS.radius;
      const py = Math.sin(angle) * BOSS.radius * 0.78;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
    context.stroke();
    glow(hull, 0);
    if (boss.flash > 0) {
      context.globalAlpha = Math.min(1, boss.flash / 0.06) * 0.55;
      context.fillStyle = '#ffffff';
      context.fill();
      context.globalAlpha = 1;
    }
    // The phase-two telegraph: while the warning runs, the whole hull strobes
    // white — a full second of it, impossible to miss, before the brood sheds.
    if (boss.phase2Warn > 0 && Math.floor(state.elapsed * 12) % 2 === 0) {
      context.globalAlpha = 0.5;
      context.fillStyle = '#ffffff';
      context.fill();
      context.globalAlpha = 1;
    }
    // Wing guns.
    context.fillStyle = hull;
    context.fillRect(-BOSS.radius - 6, 8, 16, 10);
    context.fillRect(BOSS.radius - 10, 8, 16, 10);
    // The eye, tracking the ship — wider and angrier once it has unleashed,
    // and wider again on the Prime, which has seen the ship before.
    const look = Math.atan2(state.ship.y - boss.y, state.ship.x - boss.x);
    const eyeSize = (boss.phase2 ? 16 : 13) + (boss.prime ? 3 : 0);
    context.fillStyle = core;
    context.beginPath();
    context.arc(Math.cos(look) * 9, Math.sin(look) * 7, eyeSize, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = hull;
    context.beginPath();
    context.arc(Math.cos(look) * 13, Math.sin(look) * 10, eyeSize - 7, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawPowerup(powerup, elapsed) {
    const colors = {
      shield: PALETTE.shield, rapid: PALETTE.rapid, magnet: PALETTE.magnet,
      twin: PALETTE.twin, life: PALETTE.life, bubble: PALETTE.bubble,
    };
    const letters = { shield: 'S', rapid: 'R', magnet: 'M', twin: 'T', life: '+', bubble: 'O' };
    const color = colors[powerup.type];
    const alpha = powerup.life < 3 ? (Math.floor(elapsed * 6) % 2 === 0 ? 1 : 0.25) : 1;
    context.save();
    context.globalAlpha = alpha;
    context.translate(powerup.x, powerup.y);
    glow(color, 14);
    context.fillStyle = '#0b1024';
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 0, 14, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    glow(color, 0);
    text(letters[powerup.type], 0, 6, 18, color, 'center');
    context.restore();
  }

  /** Shots are drawn as streaks, not dots: a short bright line trailing behind
   *  each round, so a busy frame reads as motion. Enemy rounds keep a fat head —
   *  they are the ones to dodge, and they must never blur into the scenery. */
  function drawBullets(state) {
    context.lineCap = 'round';
    glow(PALETTE.bullet, 10);
    context.strokeStyle = PALETTE.bullet;
    context.lineWidth = 5;
    for (const bullet of state.bullets) {
      if (!bullet.active) continue;
      context.beginPath();
      context.moveTo(bullet.x - bullet.vx * 0.024, bullet.y - bullet.vy * 0.024);
      context.lineTo(bullet.x, bullet.y);
      context.stroke();
    }
    glow(PALETTE.enemyBullet, 10);
    context.strokeStyle = PALETTE.enemyBullet;
    context.fillStyle = PALETTE.enemyBullet;
    context.lineWidth = 3;
    for (const shot of state.enemyBullets) {
      if (!shot.active) continue;
      context.beginPath();
      context.moveTo(shot.x - shot.vx * 0.02, shot.y - shot.vy * 0.02);
      context.lineTo(shot.x, shot.y);
      context.stroke();
      context.beginPath();
      context.arc(shot.x, shot.y, 5, 0, Math.PI * 2);
      context.fill();
    }
    glow(PALETTE.bullet, 0);
  }

  /** Shockwave rings: a bright circle swelling and thinning as it fades. */
  function drawRings(state) {
    for (const ring of state.rings) {
      if (!ring.active) continue;
      const fraction = Math.max(0, ring.life / ring.maxLife);
      context.save();
      context.globalAlpha = fraction * 0.75;
      context.strokeStyle = ring.color;
      context.lineWidth = 0.5 + ring.width * fraction;
      glow(ring.color, 10);
      context.beginPath();
      context.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      if (!particle.active) continue;
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      context.fillStyle = particle.color;
      context.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    context.globalAlpha = 1;
  }

  /** Score pops: a kill's points, climbing off the wreck and fading as they
   *  go — written in the colour of what died, sized by what it paid. They sit
   *  above the field's clutter so the number is the last thing the eye leaves. */
  function drawPops(state) {
    context.textBaseline = 'top';
    for (const pop of state.pops) {
      if (!pop.active) continue;
      const fraction = Math.max(0, pop.life / pop.maxLife);
      context.save();
      context.globalAlpha = Math.min(1, fraction * 1.8);
      glow(pop.color, 10);
      text(pop.text, pop.x, pop.y - pop.size / 2, pop.size, pop.color, 'center');
      context.restore();
    }
  }

  /** A red edge-glow that fades after the ship takes a hit: the cause of the pain
   *  is on screen the frame it happens. */
  function drawDamageVignette(state) {
    if (state.flashRed <= 0) return;
    const gradient = context.createRadialGradient(
      FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.36,
      FIELD.width / 2, FIELD.height / 2, FIELD.height * 0.78,
    );
    gradient.addColorStop(0, 'rgba(255,40,60,0)');
    gradient.addColorStop(1, `rgba(255,40,60,${(state.flashRed / 0.3) * 0.42})`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  /** The bomb's flash: the whole field whites out for a breath, then lets go.
   *  It is the detonation's first frame — the rings and the cleared field are
   *  what it reveals as it fades. */
  function drawBombFlash(state) {
    if (state.flashWhite <= 0) return;
    context.globalAlpha = Math.min(1, state.flashWhite / 0.35) * 0.85;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.globalAlpha = 1;
  }

  function drawField(state) {
    drawBackground(state);
    for (const pod of state.pods) if (pod.active) drawPod(pod);
    for (const rock of state.asteroids) if (rock.active) drawAsteroid(rock);
    for (const drone of state.drones) if (drone.active) drawDrone(drone, state.elapsed);
    if (state.boss.active) drawBoss(state);
    for (const powerup of state.powerups) if (powerup.active) drawPowerup(powerup, state.elapsed);
    drawBullets(state);
    drawShip(state);
    drawParticles(state);
    drawPops(state);
    drawRings(state);
    drawDamageVignette(state);
    drawBombFlash(state);
  }

  function drawShipIcon(x, y, size, color) {
    context.save();
    context.translate(x, y);
    context.rotate(-Math.PI / 2);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(size, 0);
    context.lineTo(-size * 0.6, -size * 0.6);
    context.lineTo(-size * 0.35, 0);
    context.lineTo(-size * 0.6, size * 0.6);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawHud(state, best) {
    context.textBaseline = 'top';
    // Score at the top, centred.
    text(scoreLabel(state.score), FIELD.width / 2, 14, 30, PALETTE.text, 'center');
    // Wave at the top left.
    text(waveLabel(state.wave), 24, 18, 24, PALETTE.text, 'left');
    // Lives in the top-right corner, as little ships, with the best score under them.
    // The row is sized for the most lives the ship can hold, so icons never jump.
    const firstLife = FIELD.width - 24 - LIVES_MAX * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    for (let life = 0; life < LIVES_MAX; life += 1) {
      drawShipIcon(
        firstLife + life * (LIFE_SIZE + LIFE_GAP) + LIFE_SIZE / 2, 30,
        LIFE_SIZE / 2, life < state.lives ? PALETTE.ship : '#2a3040',
      );
    }
    text(bestLabel(best), FIELD.width - 24, 48, 18, PALETTE.muted, 'right');
    // Combo under the score: a draining timer bar, a pip for each multiplier
    // step, and the letter rank the combo has earned, in the rank's own colour.
    if (state.combo > 1) {
      const ranked = state.rank !== '' ? ` · RANK ${state.rank}` : '';
      const label = comboLabel(state.combo) + (state.combo >= POD.comboMax ? ' MAX' : '') + ranked;
      const color = state.rank !== ''
        ? RANK_COLORS[state.rank]
        : state.combo >= POD.comboMax ? PALETTE.danger : PALETTE.pod;
      if (state.rank === 'S') glow(RANK_COLORS.S, 14);
      text(label, FIELD.width / 2, 50, 22, color, 'center');
      if (state.rank === 'S') glow(RANK_COLORS.S, 0);
      const barWidth = 120;
      const fraction = Math.max(0, state.comboTimer / POD.comboWindow);
      context.fillStyle = '#2a3040';
      context.fillRect(FIELD.width / 2 - barWidth / 2, 78, barWidth, 5);
      context.fillStyle = PALETTE.pod;
      context.fillRect(FIELD.width / 2 - barWidth / 2, 78, barWidth * fraction, 5);
      const pip = 9;
      const pipsWidth = POD.comboMax * pip + (POD.comboMax - 1) * 4;
      for (let index = 0; index < POD.comboMax; index += 1) {
        context.fillStyle = index < state.combo ? PALETTE.pod : '#2a3040';
        context.fillRect(FIELD.width / 2 - pipsWidth / 2 + index * (pip + 4), 88, pip, 5);
      }
    }
    // The Dreadnought's health, along the bottom centre, while it is on the
    // field — named and coloured for the Prime on the rematch.
    if (state.boss.active) {
      const barWidth = 460;
      const fraction = Math.max(0, state.boss.hp / state.boss.maxHp);
      const barColor = state.boss.prime ? PALETTE.bossPrime : PALETTE.boss;
      text(state.boss.prime ? 'DREADNOUGHT PRIME' : 'DREADNOUGHT', FIELD.width / 2, FIELD.height - 52, 15, barColor, 'center');
      context.fillStyle = state.boss.prime ? '#1d0a2e' : '#2a0a16';
      context.fillRect(FIELD.width / 2 - barWidth / 2, FIELD.height - 32, barWidth, 11);
      context.fillStyle = barColor;
      context.fillRect(FIELD.width / 2 - barWidth / 2, FIELD.height - 32, barWidth * fraction, 11);
      context.strokeStyle = barColor;
      context.lineWidth = 1;
      context.strokeRect(FIELD.width / 2 - barWidth / 2, FIELD.height - 32, barWidth, 11);
    }
    // Active power-ups, bottom left, with their remaining seconds.
    let slot = 0;
    const timers = [
      state.ship.shield > 0 ? ['SHIELD', state.ship.shield, PALETTE.shield] : null,
      state.ship.rapid > 0 ? ['RAPID', state.ship.rapid, PALETTE.rapid] : null,
      state.ship.magnet > 0 ? ['MAGNET', state.ship.magnet, PALETTE.magnet] : null,
      state.ship.twin > 0 ? ['TWIN', state.ship.twin, PALETTE.twin] : null,
    ];
    for (const timer of timers) {
      if (timer === null) continue;
      const y = FIELD.height - 30 - slot * 28;
      text(`${timer[0]} ${Math.ceil(timer[1])}s`, 24, y, 18, timer[2], 'left');
      slot += 1;
    }
    // The bubble indicator, under the power-up timers: the word and a ring
    // glyph while a bubble is carried — one free hit, and the player should
    // never have to guess whether it is still there.
    if (state.ship.bubble) {
      const y = FIELD.height - 30 - slot * 28;
      text('BUBBLE', 24, y, 18, PALETTE.bubble, 'left');
      context.save();
      context.strokeStyle = PALETTE.bubble;
      context.lineWidth = 2;
      glow(PALETTE.bubble, 8);
      context.beginPath();
      context.arc(112, y + 9, 7, 0, Math.PI * 2);
      context.stroke();
      context.restore();
      slot += 1;
    }
    // The dash drive, under the power-up timers: a short bar that refills, and
    // a bright DASH when it is ready — the key is only useful if its state shows.
    {
      const y = FIELD.height - 24 - slot * 28;
      const ready = state.ship.dashCooldown <= 0;
      const fraction = ready ? 1 : 1 - state.ship.dashCooldown / DASH.cooldown;
      text('DASH', 24, y - 6, 18, ready ? PALETTE.dash : PALETTE.muted, 'left');
      context.fillStyle = '#2a3040';
      context.fillRect(86, y, 64, 7);
      context.fillStyle = ready ? PALETTE.dash : PALETTE.muted;
      context.fillRect(86, y, 64 * fraction, 7);
      slot += 1;
    }
    // The bomb rack, under the dash drive: one filled charge for each bomb
    // carried, an empty ring for each slot still to earn, and the key named —
    // a screen-clear the player forgets they hold might as well not exist.
    {
      const y = FIELD.height - 24 - slot * 28;
      const armed = state.bombs > 0;
      text('BOMB [B]', 24, y - 6, 18, armed ? PALETTE.bomb : PALETTE.muted, 'left');
      for (let index = 0; index < BOMB.maxStock; index += 1) {
        const cx = 128 + index * 26;
        const cy = y + 3;
        context.beginPath();
        context.arc(cx, cy, 8, 0, Math.PI * 2);
        if (index < state.bombs) {
          glow(PALETTE.bomb, 10);
          context.fillStyle = PALETTE.bomb;
          context.fill();
          glow(PALETTE.bomb, 0);
        } else {
          context.strokeStyle = '#2a3040';
          context.lineWidth = 2;
          context.stroke();
        }
      }
    }
    // A centre banner for the moments that change the fight — the Dreadnought
    // unleashing above all: big, brief, and gone before it can hide anything.
    // The Prime's banner runs violet, the rank-S banner storm-red.
    if (state.bannerTimer > 0 && state.banner !== '') {
      const alpha = Math.min(1, state.bannerTimer / 0.5);
      const color = state.banner.includes('PRIME') ? PALETTE.bossPrime : PALETTE.danger;
      context.save();
      context.globalAlpha = alpha;
      glow(color, 16);
      text(state.banner, FIELD.width / 2, 168, 34, color, 'center');
      context.restore();
    }
    // A meteor shower on its way gets its own warning under the score, distinct
    // from the wave banners: the rocks fall from the top, so look up.
    if (state.showerWarn > 0 || state.showerSpawn > 0) {
      const blink = Math.floor(state.elapsed * 4) % 2 === 0;
      text(
        state.showerWarn > 0 ? '— METEOR SHOWER INCOMING —' : '— METEOR SHOWER —',
        FIELD.width / 2, 118, 26, blink ? PALETTE.danger : PALETTE.charger, 'center',
      );
    }
    // Wave banners.
    if (state.wavePhase === 'intro') {
      if (state.wave % BOSS.every === 0) {
        const blink = Math.floor(state.elapsed * 3) % 2 === 0;
        const prime = state.boss.prime;
        text('WARNING', FIELD.width / 2, 236, 58, blink ? (prime ? PALETTE.bossPrime : PALETTE.danger) : PALETTE.text, 'center');
        text(
          prime
            ? `Wave ${state.wave}: the Dreadnought Prime has come for its revenge.`
            : `Wave ${state.wave}: the Dreadnought has come for the salvage.`,
          FIELD.width / 2, 308, 23, PALETTE.muted, 'center',
        );
      } else {
        text(`WAVE ${state.wave}`, FIELD.width / 2, 250, 54, PALETTE.text, 'center');
        text(state.wave === 1 ? 'Salvage the pods. Dodge the rocks.' : 'It gets faster from here.', FIELD.width / 2, 316, 22, PALETTE.muted, 'center');
      }
    } else if (state.wavePhase === 'clear') {
      text('WAVE CLEAR', FIELD.width / 2, 250, 54, PALETTE.shield, 'center');
      text(`Bonus +${100 * state.wave}`, FIELD.width / 2, 316, 24, PALETTE.pod, 'center');
    }
  }

  function drawButton(button) {
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.ship;
    context.lineWidth = 2;
    context.beginPath();
    context.rect(button.x, button.y, button.width, button.height);
    context.fill();
    context.stroke();
    context.textBaseline = 'middle';
    text(button.label, button.x + button.width / 2, button.y + button.height / 2 + 1, 26, PALETTE.ship, 'center');
    context.textBaseline = 'top';
  }

  /** The button's rect for a panel with this many lines, so clicks land where it is drawn. */
  function buttonRect(lineCount) {
    const height = 150 + lineCount * 34 + 100;
    const y = (FIELD.height - height) / 2;
    return {
      x: FIELD.width / 2 - BUTTONS.start.width / 2,
      y: y + 150 + lineCount * 34 + 18,
      width: BUTTONS.start.width,
      height: BUTTONS.start.height,
    };
  }

  function drawPanel(title, lines, prompt, button) {
    const height = 150 + lines.length * 34 + (button ? 100 : 110);
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(4, 5, 13, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.rect(x, y, PANEL.width, height);
    context.fill();
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 48, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 128 + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    if (button) drawButton(button);
    else if (prompt) text(prompt, FIELD.width / 2, y + height - 44, 23, PALETTE.pod, 'center');
  }

  const TITLE_LINES = [
    'Pilot a salvage ship through the debris field.',
    'Chain cargo pods into a combo up to x8 and climb the ranks: C · B · A · S.',
    'Combo milestones arm a bomb: B clears everything hostile around you.',
    'Hunters, weavers, chargers — and splitters that burst into twin minis.',
    'Every 5th wave a Dreadnought; wave 10 brings the violet Prime rematch.',
    'Power-ups: S shield · O bubble (one free hit) · R rapid · M magnet · T twin · + ship.',
    'Move: WASD · Aim: mouse · Fire: click/Space · Dash: Shift · Bomb: B · P pause',
    '',
  ];
  const PAUSED_LINES = ['The debris will wait for you.'];
  const OVER_LINES = ['', '', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[TITLE_LINES.length - 1] = bestLabel(best);
      drawPanel('STARLIGHT SALVAGE', TITLE_LINES, null, { ...buttonRect(TITLE_LINES.length), label: BUTTONS.start.label });
      context.textBaseline = 'alphabetic';
      text('or press Space to launch', FIELD.width / 2, 656, 20, PALETTE.muted, 'center');
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = `Waves cleared: ${state.wave - 1} · Hazards destroyed: ${state.kills}`;
      OVER_LINES[3] = `Near misses: ${state.grazes} · Combo fed by pods and kills alike`;
      drawPanel('GAME OVER', OVER_LINES, null, { ...buttonRect(OVER_LINES.length), label: BUTTONS.restart.label });
      context.textBaseline = 'alphabetic';
      text('or press Space to fly again', FIELD.width / 2, 656, 20, PALETTE.muted, 'center');
    }
  }

  /** The clickable button's rect for a screen, in field coordinates, or null. */
  function panelButton(screen) {
    if (screen === SCREEN_TITLE) return { ...buttonRect(TITLE_LINES.length), label: BUTTONS.start.label };
    if (screen === SCREEN_OVER) return { ...buttonRect(OVER_LINES.length), label: BUTTONS.restart.label };
    return null;
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view, panelButton };
}
