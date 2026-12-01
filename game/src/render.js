// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Neon vector shapes with glow, a parallax starfield, a HUD with score, wave,
// lives and combo, and panels for title, pause and game over. Text that holds a number
// is rebuilt only when the number changes, so a frame allocates nothing.

import { BUTTONS, FIELD, FONT, LIVES, PALETTE, POD, SHIP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 800, line: 32 };
const LIFE_SIZE = 22;
const LIFE_GAP = 10;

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

  function drawBackground(elapsed) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.space);
    gradient.addColorStop(1, PALETTE.backdrop);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Two soft nebulae, fixed in the sky.
    const nebula = (x, y, radius, color) => {
      const glowGradient = context.createRadialGradient(x, y, 0, x, y, radius);
      glowGradient.addColorStop(0, color);
      glowGradient.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = glowGradient;
      context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    };
    nebula(240, 150, 320, 'rgba(14,42,74,0.55)');
    nebula(1060, 560, 360, 'rgba(58,15,61,0.5)');
    // Stars drift down slowly, each layer at its own speed, twinkling.
    for (const star of stars) {
      const speed = [6, 12, 22][star.layer];
      const y = (star.y + elapsed * speed) % FIELD.height;
      const alpha = 0.45 + 0.4 * Math.sin(elapsed * 1.5 + star.twinkle * 6.28);
      context.globalAlpha = alpha;
      context.fillStyle = star.layer === 2 ? '#cfe9ff' : '#8fa8cc';
      context.fillRect(star.x, y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawShip(state) {
    const ship = state.ship;
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0) return;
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

  function drawAsteroid(rock) {
    context.save();
    context.translate(rock.x, rock.y);
    context.rotate(rock.angle);
    context.strokeStyle = PALETTE.asteroidEdge;
    context.fillStyle = '#241a33';
    context.lineWidth = 2;
    glow(PALETTE.asteroid, 8);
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
    context.fill();
    context.stroke();
    glow(PALETTE.asteroid, 0);
    context.fillStyle = PALETTE.asteroid;
    context.beginPath();
    context.arc(-rock.radius * 0.25, -rock.radius * 0.2, rock.radius * 0.16, 0, Math.PI * 2);
    context.arc(rock.radius * 0.3, rock.radius * 0.28, rock.radius * 0.12, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawDrone(drone) {
    context.save();
    context.translate(drone.x, drone.y);
    context.rotate(drone.angle);
    glow('#ff3df0', 16);
    context.fillStyle = '#ff3df0';
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-12, -14);
    context.lineTo(-18, 0);
    context.lineTo(-12, 14);
    context.closePath();
    context.fill();
    glow('#ff3df0', 0);
    context.fillStyle = '#ffd7fb';
    context.beginPath();
    context.arc(2, 0, 6, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawPowerup(powerup, elapsed) {
    const colors = { shield: PALETTE.shield, rapid: PALETTE.rapid, magnet: PALETTE.magnet };
    const letters = { shield: 'S', rapid: 'R', magnet: 'M' };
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

  function drawBullets(state) {
    glow(PALETTE.bullet, 10);
    context.fillStyle = PALETTE.bullet;
    for (const bullet of state.bullets) {
      if (!bullet.active) continue;
      context.beginPath();
      context.arc(bullet.x, bullet.y, SHIP.bulletRadius, 0, Math.PI * 2);
      context.fill();
    }
    glow(PALETTE.enemyBullet, 10);
    context.fillStyle = PALETTE.enemyBullet;
    for (const shot of state.enemyBullets) {
      if (!shot.active) continue;
      context.beginPath();
      context.arc(shot.x, shot.y, 6, 0, Math.PI * 2);
      context.fill();
    }
    glow(PALETTE.bullet, 0);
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

  function drawField(state) {
    drawBackground(state.elapsed);
    for (const pod of state.pods) if (pod.active) drawPod(pod);
    for (const rock of state.asteroids) if (rock.active) drawAsteroid(rock);
    for (const drone of state.drones) if (drone.active) drawDrone(drone);
    for (const powerup of state.powerups) if (powerup.active) drawPowerup(powerup, state.elapsed);
    drawBullets(state);
    drawShip(state);
    drawParticles(state);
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
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    for (let life = 0; life < LIVES; life += 1) {
      drawShipIcon(
        firstLife + life * (LIFE_SIZE + LIFE_GAP) + LIFE_SIZE / 2, 30,
        LIFE_SIZE / 2, life < state.lives ? PALETTE.ship : '#2a3040',
      );
    }
    text(bestLabel(best), FIELD.width - 24, 48, 18, PALETTE.muted, 'right');
    // Combo under the score, with a draining timer bar.
    if (state.combo > 1) {
      text(comboLabel(state.combo), FIELD.width / 2, 50, 22, PALETTE.pod, 'center');
      const barWidth = 120;
      const fraction = Math.max(0, state.comboTimer / 3.0);
      context.fillStyle = '#2a3040';
      context.fillRect(FIELD.width / 2 - barWidth / 2, 78, barWidth, 5);
      context.fillStyle = PALETTE.pod;
      context.fillRect(FIELD.width / 2 - barWidth / 2, 78, barWidth * fraction, 5);
    }
    // Active power-ups, bottom left, with their remaining seconds.
    let slot = 0;
    const timers = [
      state.ship.shield > 0 ? ['SHIELD', state.ship.shield, PALETTE.shield] : null,
      state.ship.rapid > 0 ? ['RAPID', state.ship.rapid, PALETTE.rapid] : null,
      state.ship.magnet > 0 ? ['MAGNET', state.ship.magnet, PALETTE.magnet] : null,
    ];
    for (const timer of timers) {
      if (timer === null) continue;
      const y = FIELD.height - 30 - slot * 28;
      text(`${timer[0]} ${Math.ceil(timer[1])}s`, 24, y, 18, timer[2], 'left');
      slot += 1;
    }
    // Wave banners.
    if (state.wavePhase === 'intro') {
      text(`WAVE ${state.wave}`, FIELD.width / 2, 250, 54, PALETTE.text, 'center');
      text(state.wave === 1 ? 'Salvage the pods. Dodge the rocks.' : 'It gets faster from here.', FIELD.width / 2, 316, 22, PALETTE.muted, 'center');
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
    'Collect glowing cargo pods — chain them for a combo up to x8.',
    'Blast asteroids and drones, or dodge them. Grab S / R / M power-ups.',
    'Move: WASD or arrows · Aim with the mouse.',
    'Fire: click or Space · Pause: P',
    '',
  ];
  const PAUSED_LINES = ['The debris will wait for you.'];
  const OVER_LINES = ['', '', ''];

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
      TITLE_LINES[5] = bestLabel(best);
      drawPanel('STARLIGHT SALVAGE', TITLE_LINES, null, { ...buttonRect(TITLE_LINES.length), label: BUTTONS.start.label });
      context.textBaseline = 'alphabetic';
      text('or press Space to launch', FIELD.width / 2, 640, 20, PALETTE.muted, 'center');
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = `Waves cleared: ${state.wave - 1} · Hazards destroyed: ${state.kills}`;
      drawPanel('GAME OVER', OVER_LINES, null, { ...buttonRect(OVER_LINES.length), label: BUTTONS.restart.label });
      context.textBaseline = 'alphabetic';
      text('or press Space to fly again', FIELD.width / 2, 648, 20, PALETTE.muted, 'center');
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
