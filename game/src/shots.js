// The screenshot scenes behind ?shot=start|play|action|end|boss2|shower|bomb|late|prime.
// Each one plays the real rules forward from a fresh world for a fixed number of
// steps, steered by a simple autopilot (chase the nearest cargo pod, keep clear of
// asteroids, shoot at the nearest hazard), so the frame is what a short game really
// looks like and the same seed always gives the same frame. The action scene jumps
// straight to a Dreadnought wave, so the capital ship and its health bar are in the
// shot. The end scene's pilot is careless, so it is caught out once the field fills
// up, as a hurried player is. The v4 scenes stage the new drama: boss2 wears the
// Dreadnought down to its unleashing and catches the brood mid-burst, shower dashes
// through a meteor stream, bomb catches the detonation's flash and rings a breath
// after they fire, and late opens a dense ninth wave with splitters on the field.
// The v5 cover is prime: the wave-10 rematch, the violet Dreadnought Prime worn
// down to its own unleashing — splitters riding out with the weavers — caught
// mid-burst; and late's pilot flies the dense ninth wave with a bubble up.
// Staged pilots are topped back up to a full set of ships when hit — a screenshot
// of a game-over panel over the moment it was staged for would be a poor trade.
import { BOMB, FIELD, LIVES, SHIP, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
/** The play scene is staged for this long: long enough for a combo, a power-up
 *  and a busy field, short enough that the pilot has not thinned the wave out. */
const PLAY_SECONDS = 14;
/** The boss fight is staged for this long: long enough for the Dreadnought to be
 *  parked, firing and visibly hurt, short enough that the pilot is still flying. */
const ACTION_SECONDS = 14;
/** The end scene's pilot plays properly for this long first, banking a real score,
 *  and only then turns careless and is caught out. */
const END_PROPER_SECONDS = 25;
const END_LIMIT_SECONDS = 600;

/** How far ahead, in seconds, the autopilot looks for an incoming asteroid. */
const HORIZON_PLAY = 0.9;
const HORIZON_ACTION = 0.7;
const SAMPLE = 1 / 30;
/** Extra room, each side, it keeps between the ship and an asteroid. */
const MARGIN = 26;

/** The nearest active hazard (asteroid, drone or the Dreadnought), or null. */
function nearestHazard(state) {
  let found = null;
  let foundDist = Infinity;
  for (const rock of state.asteroids) {
    if (!rock.active) continue;
    const dist = Math.hypot(rock.x - state.ship.x, rock.y - state.ship.y);
    if (dist < foundDist) { foundDist = dist; found = { x: rock.x, y: rock.y, dist }; }
  }
  for (const drone of state.drones) {
    if (!drone.active) continue;
    const dist = Math.hypot(drone.x - state.ship.x, drone.y - state.ship.y);
    if (dist < foundDist) { foundDist = dist; found = { x: drone.x, y: drone.y, dist }; }
  }
  if (state.boss.active) {
    const dist = Math.hypot(state.boss.x - state.ship.x, state.boss.y - state.ship.y);
    if (dist < foundDist) { found = { x: state.boss.x, y: state.boss.y, dist }; }
  }
  return found;
}

/** The nearest active cargo pod, or null. */
function nearestPod(state) {
  let found = null;
  let foundDist = Infinity;
  for (const pod of state.pods) {
    if (!pod.active) continue;
    const dist = Math.hypot(pod.x - state.ship.x, pod.y - state.ship.y);
    if (dist < foundDist) { foundDist = dist; found = pod; }
  }
  return found;
}

/**
 * Seconds until the ship, moving in direction (dx, dy), runs into an asteroid;
 * Infinity when it never does within the horizon.
 */
function timeToHit(state, dx, dy, horizon) {
  const ship = state.ship;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - SHIP.radius, Math.max(SHIP.radius, ship.x + dx * SHIP.maxSpeed * t));
    const y = Math.min(FIELD.height - SHIP.radius, Math.max(SHIP.radius, ship.y + dy * SHIP.maxSpeed * t));
    for (const rock of state.asteroids) {
      if (!rock.active) continue;
      const rx = rock.x + rock.vx * t;
      const ry = rock.y + rock.vy * t;
      const ddx = rx - x;
      const ddy = ry - y;
      const reach = rock.radius + SHIP.radius + MARGIN;
      if (ddx * ddx + ddy * ddy < reach * reach) return t;
    }
  }
  return Infinity;
}

/** Steer toward the nearest pod, or the centre; dodge any asteroid in the way.
 *  `bold` pilots dash across open space toward distant pods; the boss-fight
 *  pilot does not — in the Dreadnought's bullet patterns that dash is a coffin. */
function autopilot(state, horizon, bold = true) {
  const ship = state.ship;
  const pod = nearestPod(state);
  const targetX = pod === null ? FIELD.width / 2 : pod.x;
  const targetY = pod === null ? FIELD.height / 2 : pod.y;
  let dx = targetX - ship.x;
  let dy = targetY - ship.y;
  const dist = Math.hypot(dx, dy) || 1;
  dx /= dist;
  dy /= dist;
  // If this course hits an asteroid soon, try steering around it instead.
  if (timeToHit(state, dx, dy, horizon) !== Infinity) {
    const options = [
      { x: -dy, y: dx }, { x: dy, y: -dx }, { x: -dx, y: -dy }, { x: 0, y: -1 }, { x: 0, y: 1 },
    ];
    let best = { x: dx, y: dy };
    let bestTime = 0;
    for (const option of options) {
      const time = timeToHit(state, option.x, option.y, horizon);
      if (time > bestTime) { bestTime = time; best = option; }
    }
    dx = best.x;
    dy = best.y;
  }
  const hazard = nearestHazard(state);
  const aim = hazard === null ? { x: ship.x, y: ship.y - 100 } : { x: hazard.x, y: hazard.y };
  // The pilot dashes the way a player does: out of trouble when its course is
  // about to meet a hazard up close, or across open space toward a distant pod.
  let dash = false;
  if (state.ship.dashCooldown <= 0 && hazard !== null && hazard.dist < 170
    && timeToHit(state, dx, dy, horizon) !== Infinity) {
    const awayX = ship.x - hazard.x;
    const awayY = ship.y - hazard.y;
    const awayLength = Math.hypot(awayX, awayY) || 1;
    dx = awayX / awayLength;
    dy = awayY / awayLength;
    dash = true;
  } else if (bold && state.ship.dashCooldown <= 0 && pod !== null && dist > 520
    && (hazard === null || hazard.dist > 320)) {
    dash = true;
  }
  return {
    mx: dx, my: dy,
    fire: hazard !== null && hazard.dist < 560,
    dash,
    ax: aim.x, ay: aim.y,
  };
}

/** A careless pilot: it wanders in a slow circle, never fires, and is soon caught
 *  out. (A straight-line drift parks it in a corner, where a thinned-out field may
 *  never reach it; the circle takes it through the traffic instead.) */
function carelessPilot(state) {
  return {
    mx: Math.cos(state.elapsed * 0.35), my: Math.sin(state.elapsed * 0.35),
    fire: false,
    dash: false,
    ax: state.ship.x, ay: state.ship.y - 100,
  };
}

/** Open `wave` over a cleared field, the staging licence every scene takes. */
function openWave(world, wave) {
  for (const rock of world.state.asteroids) rock.active = false;
  for (const drone of world.state.drones) drone.active = false;
  world.startWave(wave);
}

/** The Dreadnought, unleashed: the pilot fights wave 5 honestly for a stretch;
 *  if the boss is still above half hull after that, staging wears it to the line
 *  so the telegraph and the brood are what the frame catches, mid-burst. */
function stageBoss2(world) {
  openWave(world, 5);
  const state = world.state;
  let unleashedAt = -1;
  for (let index = 0; index < 150 / STEP; index += 1) {
    const t = index * STEP;
    if (state.boss.active && !state.boss.phase2 && state.boss.phase2Warn <= 0
      && t > 8 && state.boss.hp > state.boss.maxHp * 0.5) {
      state.boss.hp = Math.ceil(state.boss.maxHp * 0.5);
    }
    world.step(STEP, autopilot(state, HORIZON_ACTION, false), false);
    if (state.lives < LIVES) state.lives = LIVES;
    if (state.boss.phase2 && unleashedAt < 0) unleashedAt = t;
    if (unleashedAt >= 0 && t - unleashedAt > 1.15) break;
    if (!state.boss.active && unleashedAt < 0) break;
  }
  return { screen: SCREEN_PLAY, best: state.score };
}

/** The rematch, and the cover: wave 10, the Dreadnought Prime. The pilot
 *  fights honestly for a stretch; if the Prime is still above half hull after
 *  that, staging wears it to the line so the frame catches the violet hull
 *  mid-unleash — its mixed brood of weavers and splitters just shed, the
 *  denser radial pattern on the field, and the PRIME health bar below. */
function stagePrime(world) {
  openWave(world, 10);
  const state = world.state;
  let unleashedAt = -1;
  for (let index = 0; index < 150 / STEP; index += 1) {
    const t = index * STEP;
    if (state.boss.active && !state.boss.phase2 && state.boss.phase2Warn <= 0
      && t > 8 && state.boss.hp > state.boss.maxHp * 0.5) {
      state.boss.hp = Math.ceil(state.boss.maxHp * 0.5);
    }
    world.step(STEP, autopilot(state, HORIZON_ACTION, false), false);
    if (state.lives < LIVES) state.lives = LIVES;
    if (state.boss.phase2 && unleashedAt < 0) unleashedAt = t;
    if (unleashedAt >= 0 && t - unleashedAt > 1.15) break;
    if (!state.boss.active && unleashedAt < 0) break;
  }
  return { screen: SCREEN_PLAY, best: state.score };
}

/** A dash through the rain: wave 3 with the shower called in early; once the
 *  rocks are falling thick, the pilot dashes across the stream and the frame
 *  catches the streaks crossing it. */
function stageShower(world) {
  openWave(world, 3);
  const state = world.state;
  state.showerTimer = 0.05;
  let dashAt = -1;
  for (let index = 0; index < 90 / STEP; index += 1) {
    const t = index * STEP;
    let control = autopilot(state, HORIZON_PLAY, true);
    if (dashAt < 0 && state.showerSpawn > 0 && state.ship.dashTime <= 0 && state.ship.dashCooldown <= 0) {
      let falling = 0;
      for (const rock of state.asteroids) if (rock.active && rock.vy > 200) falling += 1;
      if (falling >= 4) control = { ...control, mx: 1, my: 0.25, dash: true };
    }
    world.step(STEP, control, false);
    if (state.lives < LIVES) state.lives = LIVES;
    // Only a dash inside the rain counts: the autopilot also dashes on its own
    // during the wave intro, and a frame of the banner is not the scene.
    if (dashAt < 0 && state.showerSpawn > 0 && state.ship.dashTime > 0) dashAt = t;
    if (dashAt >= 0 && t - dashAt > 0.1) break;
    if (dashAt < 0 && state.showerSpawn > 0 && t > 40) break;
  }
  return { screen: SCREEN_PLAY, best: state.score };
}

/** The detonation: a dense eighth wave, a racked bomb, and a pilot who waits
 *  until the field around the ship is worth clearing — then the frame stops a
 *  breath after the flash, with the rings still swelling. */
function stageBomb(world) {
  openWave(world, 8);
  const state = world.state;
  state.bombs = 2;
  let boomAt = -1;
  for (let index = 0; index < 60 / STEP; index += 1) {
    const t = index * STEP;
    let control = autopilot(state, HORIZON_PLAY, true);
    if (boomAt < 0 && t > 5 && state.bombs > 0) {
      let near = 0;
      for (const rock of state.asteroids) {
        if (rock.active && Math.hypot(rock.x - state.ship.x, rock.y - state.ship.y) <= BOMB.radius) near += 1;
      }
      for (const drone of state.drones) {
        if (drone.active && Math.hypot(drone.x - state.ship.x, drone.y - state.ship.y) <= BOMB.radius) near += 1;
      }
      if (near >= (t > 20 ? 3 : 5)) control = { ...control, bomb: true };
    }
    const before = state.bombs;
    world.step(STEP, control, false);
    if (state.lives < LIVES) state.lives = LIVES;
    if (boomAt < 0 && state.bombs < before) boomAt = t;
    if (boomAt >= 0 && t - boomAt > 0.22) break;
  }
  return { screen: SCREEN_PLAY, best: state.score };
}

/** The late field: wave 9 at full density — splitters, chargers, weavers and a
 *  sky of rock — played honestly for a few seconds, with a bubble on the hull:
 *  the pilot is staged as having picked one up off a splitter, and if the field
 *  pops it before the frame, staging hands it back — the ring is part of the
 *  scene. (Not longer: the autopilot aims at the nearest hazard, and given
 *  time it thins the drones out of the very frame they were staged for.) */
function stageLate(world) {
  openWave(world, 9);
  const state = world.state;
  state.ship.bubble = true;
  for (let index = 0; index < 9.5 / STEP; index += 1) {
    world.step(STEP, autopilot(state, HORIZON_PLAY, true), false);
    if (state.lives < LIVES) state.lives = LIVES;
  }
  if (!state.ship.bubble) state.ship.bubble = true;
  return { screen: SCREEN_PLAY, best: state.score };
}

/**
 * Set `world` to the named scene (start, play, action, end, boss2, shower, bomb,
 * late or prime; any other name is start) and return the screen to draw over it
 * and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'prime') return stagePrime(world);
  if (name === 'boss2') return stageBoss2(world);
  if (name === 'shower') return stageShower(world);
  if (name === 'bomb') return stageBomb(world);
  if (name === 'late') return stageLate(world);
  if (name !== 'play' && name !== 'action' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { mx: 0, my: 0, fire: false, dash: false, ax: 640, ay: 200 }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'action') {
    // Skip ahead to the Dreadnought's wave: clear the opening field, then open
    // wave 5 over it, so the staged fight is the boss fight itself.
    for (const rock of world.state.asteroids) rock.active = false;
    for (const drone of world.state.drones) drone.active = false;
    world.startWave(5);
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'action' ? ACTION_SECONDS : PLAY_SECONDS;
  const horizon = name === 'action' ? HORIZON_ACTION : HORIZON_PLAY;
  let refilled = false;
  for (let index = 0; index < limit / STEP; index += 1) {
    // The end scene: a proper pilot until END_PROPER_SECONDS, then a careless one.
    const careless = name === 'end' && index * STEP >= END_PROPER_SECONDS;
    if (careless && !refilled) {
      // The proper pilot thinned the field out; open the next wave over it so the
      // careless pilot has traffic to be caught in.
      refilled = true;
      world.startWave(world.state.wave + 1);
    }
    const control = careless
      ? carelessPilot(world.state)
      : autopilot(world.state, horizon, name !== 'action');
    if (world.step(STEP, control, false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
