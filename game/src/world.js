// The game's rules and state, with no drawing and no browser in it: the salvage ship,
// its bullets, drifting cargo pods, splitting asteroids, five kinds of hunter drone,
// the Dreadnought that owns every fifth wave, power-ups, particles, waves, the combo
// multiplier and the score. The ship can dash — a short, untouchable burst of thrust —
// and carries a limited bomb that clears everything hostile around it, earned by
// combo milestones and clean wave clears. The Dreadnought, at half hull, warns and
// then unleashes a brood of weavers and denser fire. From wave 10 the Dreadnought
// is the Prime: violet armour, a thicker hull, denser and faster bursts, and a
// brood that mixes splitters in with the weavers. Splitters and chargers sometimes
// drop a bubble — a ring that eats exactly one hit — and the combo wears letter
// ranks (C, B, A, S) as it climbs. Every kill also throws a score pop: the
// points it paid, floating up off the wreck and fading, so the score is seen
// where it was earned. Long waves are interrupted by
// meteor showers, small rocks raining from the top of the field, and the deaths that
// matter freeze the world for a breath (hit-stop). step() advances one fixed step
// and returns what happened as bit flags, so the caller can react (sound, shake,
// screens) without the world knowing about them. Nothing here allocates after
// createWorld returns.

import {
  ASTEROID, BOMB, BOSS, BUBBLE, BULLET, COMBO, DASH, DRONE, FIELD, HITSTOP, LIVES, LIVES_MAX, METEOR, POD, POOL, POP, POWERUP, RANK, SHIP, WAVE,
} from './config.js';
import { randomAngle, randomRange } from './random.js';

export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE = 8;
export const EVENT_POWERUP = 16;
export const EVENT_EXPLODE = 32;
export const EVENT_SHOOT = 64;
export const EVENT_BOSS = 128;
export const EVENT_BOSS_DOWN = 256;
export const EVENT_GRAZE = 512;
export const EVENT_LIFE = 1024;
export const EVENT_DASH = 2048;
export const EVENT_SHOWER = 4096;
export const EVENT_BOMB = 8192;
export const EVENT_BOMB_GAIN = 16384;
export const EVENT_BOSS_PHASE = 32768;
export const EVENT_BUBBLE_POP = 65536;
export const EVENT_RANK = 131072;

/** The burst colour each power-up kind leaves behind, matching render.js's palette. */
const POWERUP_COLORS = {
  shield: '#59ff8a', rapid: '#ff9f1c', magnet: '#7aa5ff', twin: '#c792ff', life: '#ff6b9d',
  bubble: '#9be8ff',
};

/** The burst colours each drone kind dies in, matching render.js's palette. */
const DRONE_COLORS = {
  hunter: ['#ff3df0', '#ffd7fb'],
  weaver: ['#2dffb2', '#d9ffee'],
  charger: ['#ffb03a', '#fff0d6'],
  splitter: ['#ff7a29', '#fff1de'],
  mini: ['#ffa25e', '#fff6ea'],
};

function circleHit(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const reach = ar + br;
  return dx * dx + dy * dy < reach * reach;
}

/** Distance between two points; graze checks need the number itself, not just a hit. */
function distance(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function makePool(size, factory) {
  const pool = [];
  for (let index = 0; index < size; index += 1) pool.push(factory());
  return pool;
}

export function createWorld(random) {
  const ship = {
    x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, angle: -Math.PI / 2,
    invulnerable: 0, shield: 0, rapid: 0, magnet: 0, twin: 0, fireTimer: 0,
    // The bubble: true while a one-hit ring is carried. Not a timer — it lasts
    // until something lands on it, and then it is gone.
    bubble: false,
    // The dash: time left in the burst, time until the next one, the locked-in
    // burst direction, and the untouchable breath that follows the burst.
    dashTime: 0, dashCooldown: 0, dashDirX: 0, dashDirY: -1, grace: 0,
  };
  /** Whether the dash trigger was held last step: the dash fires on the press edge. */
  let dashHeld = false;
  /** The same edge-watch for the bomb key: one press, one bomb, however long it is held. */
  let bombHeld = false;
  const bullets = makePool(POOL.bullets, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 }));
  const enemyBullets = makePool(POOL.enemyBullets, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, grazed: false,
  }));
  const pods = makePool(POOL.pods, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0 }));
  const asteroids = makePool(POOL.asteroids, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: 0, radius: 0, hp: 0, size: 'big',
    flash: 0, grazed: false, marked: false,
  }));
  const drones = makePool(POOL.drones, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, hp: 0, fireTimer: 0, angle: 0,
    kind: 'hunter', radius: 18, phase: 0, flash: 0, marked: false,
    mode: 'stalk', modeTimer: 0, cooldown: 0, dashX: 0, dashY: 0,
  }));
  const powerups = makePool(POOL.powerups, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, type: 'shield', life: 0 }));
  const particles = makePool(POOL.particles, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#ffffff',
  }));
  /** Shockwave rings: an expanding circle that lives for a fraction of a second,
   *  thrown out by the deaths that matter — big rocks, drones, the Dreadnought,
   *  and the ship itself when it is hurt. Pure theatre; nothing collides with them. */
  const rings = makePool(POOL.rings, () => ({
    active: false, x: 0, y: 0, radius: 0, speed: 0, life: 0, maxLife: 1, width: 3, color: '#ffffff',
  }));
  /** Score pops: a kill's points as floating text, climbing off the wreck and
   *  fading. `size` is the font size the renderer uses — a capital ship's pop
   *  is written larger than a rock's. Pure theatre; nothing collides with them. */
  const pops = makePool(POOL.pops, () => ({
    active: false, x: 0, y: 0, life: 0, maxLife: 1, text: '', color: '#ffffff', size: 20,
  }));
  /** The Dreadnought: one capital ship, not a pool — there is never more than one.
   *  `phase2` is its unleashed state; `phase2Warn` is the telegraphed pause before
   *  it begins, while the hull flashes and it holds its fire. */
  const boss = {
    active: false, x: 0, y: 0, vx: 0, hp: 0, maxHp: 1, phase: 'enter',
    fireTimer: 0, attackFlip: false, spin: 0, flash: 0, announced: false,
    phase2: false, phase2Warn: 0,
    // The Prime rematch: from wave 10 the Dreadnought wears violet armour.
    prime: false,
  };

  const state = {
    ship, bullets, enemyBullets, pods, asteroids, drones, powerups, particles, rings, pops, boss,
    score: 0, combo: 1, comboTimer: 0, lives: LIVES, wave: 1,
    // The combo's letter rank ('' below C): RANK.steps against the multiplier.
    rank: '',
    wavePhase: 'intro', waveTimer: WAVE.introSeconds, elapsed: 0,
    podTimer: POD.spawnInterval, shake: 0, kills: 0, grazes: 0, flashRed: 0,
    // The bomb stock, the hit-stop freeze still to run, the white flash a bomb
    // leaves on the screen, and a centre banner (the Dreadnought's unleashing).
    bombs: BOMB.startStock, hitStop: 0, flashWhite: 0, banner: '', bannerTimer: 0,
    // Meteor showers: time until the next one can arrive, the warning still to
    // run, the stream still to fall, and the drop timer inside the stream.
    showerTimer: METEOR.firstAt, showerWarn: 0, showerSpawn: 0, showerDrop: 0,
  };

  function reset() {
    ship.x = FIELD.width / 2;
    ship.y = FIELD.height / 2;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.invulnerable = 0;
    ship.shield = 0;
    ship.rapid = 0;
    ship.magnet = 0;
    ship.twin = 0;
    ship.bubble = false;
    ship.fireTimer = 0;
    ship.dashTime = 0;
    ship.dashCooldown = 0;
    ship.dashDirX = 0;
    ship.dashDirY = -1;
    ship.grace = 0;
    dashHeld = false;
    bombHeld = false;
    for (const list of [bullets, enemyBullets, pods, asteroids, drones, powerups, particles, rings, pops]) {
      for (const item of list) item.active = false;
    }
    boss.active = false;
    state.score = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.rank = '';
    state.lives = LIVES;
    state.wave = 1;
    state.wavePhase = 'intro';
    state.waveTimer = WAVE.introSeconds;
    state.elapsed = 0;
    state.podTimer = POD.spawnInterval;
    state.shake = 0;
    state.kills = 0;
    state.grazes = 0;
    state.flashRed = 0;
    state.bombs = BOMB.startStock;
    state.hitStop = 0;
    state.flashWhite = 0;
    state.banner = '';
    state.bannerTimer = 0;
    state.showerTimer = METEOR.firstAt;
    state.showerWarn = 0;
    state.showerSpawn = 0;
    state.showerDrop = 0;
    startWave(1);
  }

  function free(list) {
    for (let index = 0; index < list.length; index += 1) {
      if (!list[index].active) return list[index];
    }
    return null;
  }

  function burst(x, y, color, count, speed, size) {
    let made = 0;
    for (let index = 0; index < particles.length && made < count; index += 1) {
      const particle = particles[index];
      if (particle.active) continue;
      const angle = randomAngle(random);
      const power = speed * (0.3 + random() * 0.7);
      particle.active = true;
      particle.x = x;
      particle.y = y;
      particle.vx = Math.cos(angle) * power;
      particle.vy = Math.sin(angle) * power;
      particle.maxLife = 0.4 + random() * 0.5;
      particle.life = particle.maxLife;
      particle.size = size * (0.6 + random() * 0.8);
      particle.color = color;
      made += 1;
    }
  }

  /** Throw a shockwave ring: it starts small and grows to `reach` as it fades. */
  function spawnRing(x, y, color, reach, width, seconds) {
    const ring = free(rings);
    if (ring === null) return;
    ring.active = true;
    ring.x = x;
    ring.y = y;
    ring.radius = 6;
    ring.speed = reach / seconds;
    ring.maxLife = seconds;
    ring.life = seconds;
    ring.width = width;
    ring.color = color;
  }

  /** Float a kill's points up off its wreck: the score, seen where it was earned. */
  function spawnPop(x, y, points, color, size) {
    const pop = free(pops);
    if (pop === null) return;
    pop.active = true;
    pop.x = x;
    pop.y = y;
    pop.maxLife = POP.life;
    pop.life = POP.life;
    pop.text = `+${points}`;
    pop.color = color;
    pop.size = size;
  }

  /** A point on a random field edge, at least 220 away from the ship. */
  function edgePoint() {
    for (let tries = 0; tries < 12; tries += 1) {
      const side = Math.floor(random() * 4);
      let x = 0;
      let y = 0;
      if (side === 0) { x = random() * FIELD.width; y = -30; }
      else if (side === 1) { x = FIELD.width + 30; y = random() * FIELD.height; }
      else if (side === 2) { x = random() * FIELD.width; y = FIELD.height + 30; }
      else { x = -30; y = random() * FIELD.height; }
      const dx = x - ship.x;
      const dy = y - ship.y;
      if (dx * dx + dy * dy > 220 * 220) return { x, y };
    }
    return { x: 40, y: 40 };
  }

  function spawnAsteroid(size, x, y) {
    const rock = free(asteroids);
    if (rock === null) return;
    const spec = ASTEROID[size];
    const speed = spec.speed + Math.min(ASTEROID.maxSpeedBonus, ASTEROID.speedPerWave * (state.wave - 1));
    const angle = randomAngle(random);
    rock.active = true;
    rock.size = size;
    rock.radius = spec.radius;
    rock.hp = spec.hp;
    rock.x = x;
    rock.y = y;
    rock.vx = Math.cos(angle) * speed * randomRange(random, 0.6, 1.3);
    rock.vy = Math.sin(angle) * speed * randomRange(random, 0.6, 1.3);
    rock.angle = randomAngle(random);
    rock.spin = randomRange(random, -ASTEROID.spin, ASTEROID.spin);
    rock.flash = 0;
    rock.grazed = false;
    rock.marked = false;
  }

  /** One shower rock: a small asteroid dropped over the top edge, falling fast
   *  with a sideways drift. It is an ordinary small rock in every other way. */
  function spawnMeteor() {
    const rock = free(asteroids);
    if (rock === null) return;
    const spec = ASTEROID.small;
    rock.active = true;
    rock.size = 'small';
    rock.radius = spec.radius;
    rock.hp = spec.hp;
    rock.x = random() * FIELD.width;
    rock.y = -30;
    rock.vx = randomRange(random, -METEOR.fallSpread, METEOR.fallSpread);
    rock.vy = METEOR.fallSpeed * randomRange(random, 0.8, 1.25);
    rock.angle = randomAngle(random);
    rock.spin = randomRange(random, -ASTEROID.spin, ASTEROID.spin);
    rock.flash = 0;
    rock.grazed = false;
    rock.marked = false;
  }

  function spawnDrone(kind) {
    const drone = free(drones);
    if (drone === null) return;
    const spec = DRONE[kind];
    const point = edgePoint();
    drone.active = true;
    drone.kind = kind;
    drone.radius = spec.radius;
    drone.x = point.x;
    drone.y = point.y;
    drone.vx = 0;
    drone.vy = 0;
    drone.hp = spec.hp;
    drone.fireTimer = randomRange(random, 1.2, spec.fireInterval ?? 3);
    drone.angle = 0;
    drone.phase = randomAngle(random);
    drone.flash = 0;
    drone.mode = 'stalk';
    drone.modeTimer = 0;
    drone.cooldown = randomRange(random, 0.5, 1.5);
    drone.dashX = 0;
    drone.dashY = 0;
    drone.marked = false;
  }

  /** A mini, born where a splitter died: shoved outward from the pod's heart, then
   *  it turns and runs the ship down. No pool slot free, no mini — the burst just
   *  burns a little brighter in the parent's death burst. */
  function spawnMini(x, y, angle) {
    const mini = free(drones);
    if (mini === null) return;
    const spec = DRONE.mini;
    mini.active = true;
    mini.kind = 'mini';
    mini.radius = spec.radius;
    mini.x = x;
    mini.y = y;
    mini.vx = Math.cos(angle) * spec.bornSpeed;
    mini.vy = Math.sin(angle) * spec.bornSpeed;
    mini.hp = spec.hp;
    mini.fireTimer = 0;
    mini.angle = angle;
    mini.phase = randomAngle(random);
    mini.flash = 0;
    mini.mode = 'stalk';
    mini.modeTimer = 0;
    mini.cooldown = 0;
    mini.dashX = 0;
    mini.dashY = 0;
    mini.marked = false;
  }

  /** The letter rank a combo multiplier has earned, '' below the first step. */
  function rankFor(combo) {
    let rank = '';
    for (const [letter, at] of RANK.steps) {
      if (combo >= at) rank = letter;
    }
    return rank;
  }

  /** How high a letter sits on the ladder, for telling a climb from a fall. */
  function rankHeight(letter) {
    if (letter === '') return 0;
    for (let index = 0; index < RANK.steps.length; index += 1) {
      if (RANK.steps[index][0] === letter) return index + 1;
    }
    return 0;
  }

  function spawnBoss(wave) {
    boss.active = true;
    boss.x = FIELD.width / 2;
    boss.y = -BOSS.radius - 12;
    boss.vx = 0;
    // From the second encounter on, the Dreadnought that comes is the Prime:
    // the usual return growth, plus its own extra armour on top.
    boss.prime = wave >= BOSS.primeFromWave;
    boss.maxHp = BOSS.hp + BOSS.hpPerReturn * (wave / BOSS.every - 1) + (boss.prime ? BOSS.primeHp : 0);
    boss.hp = boss.maxHp;
    boss.phase = 'enter';
    boss.fireTimer = BOSS.fireInterval;
    boss.attackFlip = false;
    boss.spin = randomAngle(random);
    boss.flash = 0;
    boss.announced = false;
    boss.phase2 = false;
    boss.phase2Warn = 0;
  }

  function startWave(number) {
    state.wave = number;
    state.wavePhase = 'intro';
    state.waveTimer = WAVE.introSeconds;
    const bossWave = number % BOSS.every === 0;
    const rockCount = Math.min(WAVE.asteroidsMax, WAVE.asteroidsBase + WAVE.asteroidsPerWave * number);
    const rocks = bossWave ? Math.ceil(rockCount / 2) : rockCount;
    for (let index = 0; index < rocks; index += 1) {
      const point = edgePoint();
      spawnAsteroid('big', point.x, point.y);
    }
    let droneCount = number < 2 ? 0 : Math.min(WAVE.dronesMax, WAVE.dronesBase + WAVE.dronesPerWave * (number - 1));
    if (bossWave) droneCount = Math.floor(droneCount / 2);
    // The mix hardens as the waves climb: weavers join at wave 3, chargers at
    // wave 4, and splitters — the brood pods — at wave 6.
    const splitters = number >= 6 ? Math.min(2, Math.max(1, Math.floor(droneCount / 3))) : 0;
    const chargers = number >= 4 ? Math.min(2, Math.floor((droneCount - splitters) / 2)) : 0;
    const weavers = number >= 3 ? Math.floor((droneCount - splitters - chargers) / 2) : 0;
    const hunters = droneCount - splitters - chargers - weavers;
    for (let index = 0; index < hunters; index += 1) spawnDrone('hunter');
    for (let index = 0; index < weavers; index += 1) spawnDrone('weaver');
    for (let index = 0; index < chargers; index += 1) spawnDrone('charger');
    for (let index = 0; index < splitters; index += 1) spawnDrone('splitter');
    if (bossWave) spawnBoss(number);
  }

  function spawnPod() {
    const pod = free(pods);
    if (pod === null) return;
    const point = edgePoint();
    const angle = Math.atan2(FIELD.height / 2 - point.y, FIELD.width / 2 - point.x) + randomRange(random, -0.5, 0.5);
    pod.active = true;
    pod.x = point.x;
    pod.y = point.y;
    pod.vx = Math.cos(angle) * POD.drift;
    pod.vy = Math.sin(angle) * POD.drift;
    pod.angle = randomAngle(random);
    pod.spin = randomRange(random, -0.8, 0.8);
  }

  /** A power-up at (x, y): its kind rolled on the drop table, unless `forced`
   *  names one — the bubble is never on the table; only splitter and charger
   *  deaths drop it, and they drop it by name. */
  function spawnPowerup(x, y, forced = null) {
    const powerup = free(powerups);
    if (powerup === null) return;
    powerup.active = true;
    powerup.x = x;
    powerup.y = y;
    const angle = randomAngle(random);
    powerup.vx = Math.cos(angle) * POWERUP.drift;
    powerup.vy = Math.sin(angle) * POWERUP.drift;
    if (forced !== null) {
      powerup.type = forced;
    } else {
      let total = 0;
      for (const entry of POWERUP.table) total += entry[1];
      let roll = random() * total;
      powerup.type = POWERUP.table[0][0];
      for (const entry of POWERUP.table) {
        roll -= entry[1];
        if (roll <= 0) { powerup.type = entry[0]; break; }
      }
    }
    powerup.life = POWERUP.life;
  }

  function maybeDrop(x, y) {
    if (random() < POWERUP.dropChance) spawnPowerup(x, y);
  }

  /** A kill keeps a running combo alive a while longer: fighting feeds the multiplier. */
  function feedCombo() {
    if (state.combo > 1) {
      state.comboTimer = Math.max(state.comboTimer, POD.comboWindow * COMBO.killRefresh);
    }
  }

  /** Arm a bomb, if the rack has room: the reward for combo milestones and for
   *  clearing a wave with the combo still high. Returns the events, with the
   *  gain flagged so the caller can sing about it. */
  function grantBomb(events) {
    if (state.bombs >= BOMB.maxStock) return events;
    state.bombs += 1;
    return events | EVENT_BOMB_GAIN;
  }

  /** A near miss: paid once per hazard, and it hands back half the combo window. */
  function graze(events) {
    state.grazes += 1;
    state.score += COMBO.grazePoints;
    if (state.combo > 1) {
      state.comboTimer = Math.max(state.comboTimer, POD.comboWindow * 0.5);
    }
    return events | EVENT_GRAZE;
  }

  function destroyAsteroid(rock, events) {
    rock.active = false;
    state.kills += 1;
    const earned = ASTEROID[rock.size].points * state.combo;
    state.score += earned;
    spawnPop(rock.x, rock.y, earned, '#ffd23d', 19);
    feedCombo();
    burst(rock.x, rock.y, '#b8a6c9', rock.size === 'big' ? 22 : 12, 240, 3);
    burst(rock.x, rock.y, '#ff9f1c', 8, 160, 2);
    burst(rock.x, rock.y, '#ffffff', rock.size === 'big' ? 6 : 3, 430, 2);
    if (rock.size === 'big') {
      spawnRing(rock.x, rock.y, '#b8a6c9', 95, 3, 0.45);
      state.hitStop = Math.max(state.hitStop, HITSTOP.bigRock);
    }
    if (rock.size === 'big') {
      spawnAsteroid('medium', rock.x, rock.y);
      spawnAsteroid('medium', rock.x, rock.y);
    } else if (rock.size === 'medium') {
      spawnAsteroid('small', rock.x, rock.y);
      spawnAsteroid('small', rock.x, rock.y);
    }
    maybeDrop(rock.x, rock.y);
    return events | EVENT_EXPLODE;
  }

  function destroyDrone(drone, events) {
    drone.active = false;
    state.kills += 1;
    const earned = DRONE[drone.kind].points * state.combo;
    state.score += earned;
    const colors = DRONE_COLORS[drone.kind];
    spawnPop(drone.x, drone.y, earned, colors[0], 21);
    feedCombo();
    burst(drone.x, drone.y, colors[0], 24, 280, 3);
    burst(drone.x, drone.y, colors[1], 10, 180, 2);
    burst(drone.x, drone.y, '#ffffff', 6, 430, 2);
    spawnRing(drone.x, drone.y, colors[0], 72, 3, 0.4);
    state.hitStop = Math.max(
      state.hitStop,
      drone.kind === 'splitter' ? HITSTOP.splitter : HITSTOP.drone,
    );
    // The brood pod's death is a beginning, not an end: two minis burst out of
    // the wreck, shoved apart, and turn straight for the ship.
    if (drone.kind === 'splitter') {
      const base = randomAngle(random);
      for (let index = 0; index < DRONE.splitter.minis; index += 1) {
        spawnMini(drone.x, drone.y, base + (index / DRONE.splitter.minis) * Math.PI * 2);
      }
    }
    // Splitters and chargers — the two kinds that get in the ship's face —
    // sometimes leave a bubble behind: one free hit, dropped where they died.
    // A bubble drop takes the place of the usual table roll, never both.
    if ((drone.kind === 'splitter' || drone.kind === 'charger') && random() < BUBBLE.dropChance) {
      spawnPowerup(drone.x, drone.y, 'bubble');
    } else {
      maybeDrop(drone.x, drone.y);
    }
    return events | EVENT_EXPLODE;
  }

  function destroyBoss(events) {
    boss.active = false;
    state.kills += 1;
    // The Prime pays the rematch price; a plain Dreadnought pays the usual one.
    const earned = (boss.prime ? BOSS.primePoints : BOSS.points) * state.combo;
    state.score += earned;
    spawnPop(boss.x, boss.y, earned, '#ffe95e', 34);
    feedCombo();
    state.shake = 16;
    state.hitStop = Math.max(state.hitStop, HITSTOP.bossDown);
    const hull = boss.prime ? '#b45cff' : '#ff3860';
    const core = boss.prime ? '#f0e2ff' : '#ffe3ea';
    burst(boss.x, boss.y, hull, 42, 340, 4);
    burst(boss.x, boss.y, core, 22, 240, 3);
    burst(boss.x, boss.y, '#ff9f1c', 18, 200, 3);
    spawnRing(boss.x, boss.y, hull, 185, 5, 0.7);
    spawnRing(boss.x, boss.y, core, 120, 3, 0.55);
    // A capital ship always leaves something worth salvaging: two power-ups.
    spawnPowerup(boss.x - 30, boss.y);
    spawnPowerup(boss.x + 30, boss.y);
    return events | EVENT_EXPLODE | EVENT_BOSS_DOWN;
  }

  /** The bomb goes off. Everything hostile within reach of the ship that was
   *  there at the flash is marked first, then destroyed — marking first is what
   *  lets what the dying things split or shed (medium rocks, a splitter's minis)
   *  survive their parent's blast: they were not there when it went off. Every
   *  enemy shot on the field is wiped, wherever it is, and the Dreadnought, if
   *  it is in reach, takes a solid bite of damage. */
  function detonateBomb(events) {
    state.bombs -= 1;
    const cx = ship.x;
    const cy = ship.y;
    for (const rock of asteroids) {
      if (rock.active && distance(rock.x, rock.y, cx, cy) <= BOMB.radius + rock.radius) rock.marked = true;
    }
    for (const drone of drones) {
      if (drone.active && distance(drone.x, drone.y, cx, cy) <= BOMB.radius + drone.radius) drone.marked = true;
    }
    for (const rock of asteroids) {
      if (!rock.marked) continue;
      rock.marked = false;
      if (rock.active) events = destroyAsteroid(rock, events);
    }
    for (const drone of drones) {
      if (!drone.marked) continue;
      drone.marked = false;
      if (drone.active) events = destroyDrone(drone, events);
    }
    for (const shot of enemyBullets) shot.active = false;
    if (boss.active && distance(boss.x, boss.y, cx, cy) <= BOMB.radius + BOSS.radius) {
      boss.hp -= BOMB.bossDamage;
      boss.flash = 0.09;
      burst(boss.x, boss.y, '#ffe95e', 16, 260, 3);
      if (boss.hp <= 0) events = destroyBoss(events);
    }
    spawnRing(cx, cy, '#ffffff', BOMB.radius, 6, 0.6);
    spawnRing(cx, cy, '#ffe95e', BOMB.radius * 0.68, 4, 0.48);
    burst(cx, cy, '#ffffff', 38, 430, 3);
    burst(cx, cy, '#ffe95e', 26, 320, 3);
    burst(cx, cy, '#8ff7ff', 18, 240, 2);
    state.shake = 18;
    state.flashWhite = 0.35;
    state.hitStop = Math.max(state.hitStop, HITSTOP.bomb);
    return events | EVENT_BOMB;
  }

  /** The ship takes a hit: the bubble eats the first one that lands, the timed
   *  shield eats any while it lasts, otherwise a life is lost. Returns new events.
   *  Mid-dash — and in the breath of grace after one — nothing can touch the ship. */
  function damageShip(events) {
    if (ship.invulnerable > 0 || ship.dashTime > 0 || ship.grace > 0) return events;
    if (ship.bubble) {
      // The bubble pops: exactly one hit, spent. A breath of invulnerability
      // follows so the same crowd cannot land a second hit on the same frame.
      ship.bubble = false;
      ship.invulnerable = 1.0;
      burst(ship.x, ship.y, '#9be8ff', 20, 280, 3);
      spawnRing(ship.x, ship.y, '#9be8ff', 64, 3, 0.35);
      return events | EVENT_HIT | EVENT_BUBBLE_POP;
    }
    if (ship.shield > 0) {
      ship.invulnerable = 1.0;
      burst(ship.x, ship.y, '#59ff8a', 18, 260, 3);
      return events | EVENT_HIT;
    }
    state.lives -= 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.rank = '';
    ship.invulnerable = SHIP.invulnerable;
    state.shake = 14;
    state.flashRed = 0.3;
    burst(ship.x, ship.y, '#35f0ff', 30, 320, 3);
    burst(ship.x, ship.y, '#ff4d5e', 16, 220, 3);
    spawnRing(ship.x, ship.y, '#ff4d5e', 85, 4, 0.5);
    events |= EVENT_HIT;
    if (state.lives <= 0) events |= EVENT_OVER;
    return events;
  }

  function fireBullet(sideways) {
    const bullet = free(bullets);
    if (bullet === null) return;
    const nose = SHIP.radius + 6;
    const sideX = Math.cos(ship.angle + Math.PI / 2) * sideways;
    const sideY = Math.sin(ship.angle + Math.PI / 2) * sideways;
    bullet.active = true;
    bullet.x = ship.x + Math.cos(ship.angle) * nose + sideX;
    bullet.y = ship.y + Math.sin(ship.angle) * nose + sideY;
    bullet.vx = Math.cos(ship.angle) * SHIP.bulletSpeed + ship.vx * 0.4;
    bullet.vy = Math.sin(ship.angle) * SHIP.bulletSpeed + ship.vy * 0.4;
    bullet.life = BULLET.life;
  }

  function fireEnemyShot(x, y, angle, speed) {
    const shot = free(enemyBullets);
    if (shot === null) return;
    shot.active = true;
    shot.x = x + Math.cos(angle) * 10;
    shot.y = y + Math.sin(angle) * 10;
    shot.vx = Math.cos(angle) * speed;
    shot.vy = Math.sin(angle) * speed;
    shot.life = 4;
    shot.grazed = false;
  }

  function wrap(position, max) {
    if (position < -60) return max + 60;
    if (position > max + 60) return -60;
    return position;
  }

  /**
   * One fixed step. `control` is { mx, my, fire, dash, bomb, ax, ay }: the
   * steering vector, whether the trigger is held, whether the dash and bomb
   * keys are held, and the aim point in field coordinates. With `harmless` set
   * (the title screen's backdrop) things drift but nothing touches the ship
   * and nothing scores. While hit-stop runs, the world stands still: the step
   * is spent, nothing moves, and the freeze itself is what is felt.
   */
  function step(dt, control, harmless) {
    let events = 0;
    if (state.hitStop > 0) {
      state.hitStop = Math.max(0, state.hitStop - dt);
      return 0;
    }
    state.elapsed += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    if (state.flashRed > 0) state.flashRed = Math.max(0, state.flashRed - dt);
    if (state.flashWhite > 0) state.flashWhite = Math.max(0, state.flashWhite - dt * 1.6);
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 1;
        state.rank = '';
      }
    }
    if (boss.active && !boss.announced) {
      boss.announced = true;
      events |= EVENT_BOSS;
    }

    // Cargo pods drift in on their own, in every phase.
    state.podTimer -= dt;
    if (state.podTimer <= 0) {
      let activePods = 0;
      for (const pod of pods) if (pod.active) activePods += 1;
      if (activePods < POD.maxOnField) spawnPod();
      state.podTimer = POD.spawnInterval;
    }

    if (!harmless) {
      // The dash: timers first, then a fresh press starts the burst. The burst
      // runs along the steering direction, or toward the aim when standing still.
      if (ship.dashCooldown > 0) ship.dashCooldown = Math.max(0, ship.dashCooldown - dt);
      if (ship.grace > 0) ship.grace = Math.max(0, ship.grace - dt);
      const dashPressed = control.dash === true;
      if (dashPressed && !dashHeld && ship.dashCooldown <= 0 && ship.dashTime <= 0) {
        let dirX = control.mx;
        let dirY = control.my;
        if (dirX === 0 && dirY === 0) {
          dirX = control.ax - ship.x;
          dirY = control.ay - ship.y;
        }
        const dirLength = Math.hypot(dirX, dirY);
        if (dirLength > 0.001) {
          ship.dashDirX = dirX / dirLength;
          ship.dashDirY = dirY / dirLength;
          ship.dashTime = DASH.seconds;
          ship.dashCooldown = DASH.cooldown;
          events |= EVENT_DASH;
        }
      }
      dashHeld = dashPressed;

      // The bomb: one press edge, one detonation, and only with a bomb racked.
      const bombPressed = control.bomb === true;
      if (bombPressed && !bombHeld && state.bombs > 0) {
        events = detonateBomb(events);
      }
      bombHeld = bombPressed;

      if (ship.dashTime > 0) {
        // Mid-burst: the dash is the velocity, nothing steers, and sparks pour
        // off the hull. When the burst burns out it leaves a breath of grace.
        ship.dashTime -= dt;
        ship.vx = ship.dashDirX * DASH.speed;
        ship.vy = ship.dashDirY * DASH.speed;
        burst(ship.x, ship.y, '#aef4ff', 2, 40, 3);
        if (ship.dashTime <= 0) {
          ship.dashTime = 0;
          ship.grace = DASH.grace;
        }
      } else {
        // Steering: accelerate toward the input, drag when idle, clamp to top speed.
        const length = Math.hypot(control.mx, control.my) || 1;
        ship.vx += (control.mx / length) * SHIP.accel * dt * (control.mx !== 0 || control.my !== 0 ? 1 : 0);
        ship.vy += (control.my / length) * SHIP.accel * dt * (control.mx !== 0 || control.my !== 0 ? 1 : 0);
        const damp = Math.exp(-SHIP.drag * dt);
        if (control.mx === 0) ship.vx *= damp;
        if (control.my === 0) ship.vy *= damp;
        const speed = Math.hypot(ship.vx, ship.vy);
        if (speed > SHIP.maxSpeed) {
          ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
          ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
        }
      }
      ship.x = Math.min(FIELD.width - SHIP.radius, Math.max(SHIP.radius, ship.x + ship.vx * dt));
      ship.y = Math.min(FIELD.height - SHIP.radius, Math.max(SHIP.radius, ship.y + ship.vy * dt));
      if (ship.x === SHIP.radius || ship.x === FIELD.width - SHIP.radius) ship.vx = 0;
      if (ship.y === SHIP.radius || ship.y === FIELD.height - SHIP.radius) ship.vy = 0;
      ship.angle = Math.atan2(control.ay - ship.y, control.ax - ship.x);

      if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
      if (ship.shield > 0) ship.shield = Math.max(0, ship.shield - dt);
      if (ship.rapid > 0) ship.rapid = Math.max(0, ship.rapid - dt);
      if (ship.magnet > 0) ship.magnet = Math.max(0, ship.magnet - dt);
      if (ship.twin > 0) ship.twin = Math.max(0, ship.twin - dt);

      // Thruster sparkle while moving.
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 60 && random() < 0.5) {
        const back = ship.angle + Math.PI;
        burst(
          ship.x + Math.cos(back) * SHIP.radius, ship.y + Math.sin(back) * SHIP.radius,
          '#35f0ff', 1, 60, 2,
        );
      }

      // Firing: one barrel, or two side by side while the twin cannon lasts.
      ship.fireTimer -= dt;
      if (control.fire && ship.fireTimer <= 0) {
        if (ship.twin > 0) {
          fireBullet(-SHIP.twinSpread);
          fireBullet(SHIP.twinSpread);
        } else {
          fireBullet(0);
        }
        ship.fireTimer = ship.rapid > 0 ? SHIP.rapidInterval : SHIP.fireInterval;
        events |= EVENT_SHOOT;
      }

      // Wave flow: intro banner, then active, then clear bonus and the next wave.
      if (state.wavePhase === 'intro') {
        state.waveTimer -= dt;
        if (state.waveTimer <= 0) state.wavePhase = 'active';
      } else if (state.wavePhase === 'active') {
        let hazards = 0;
        for (const rock of asteroids) if (rock.active) hazards += 1;
        for (const drone of drones) if (drone.active) hazards += 1;
        if (boss.active) hazards += 1;
        if (hazards === 0) {
          state.score += WAVE.clearBonus * state.wave;
          state.wavePhase = 'clear';
          state.waveTimer = WAVE.clearSeconds;
          events |= EVENT_WAVE;
          // A wave cleared with the combo still burning arms a bomb.
          if (state.combo >= BOMB.waveClearCombo) events = grantBomb(events);
        }
      } else if (state.wavePhase === 'clear') {
        state.waveTimer -= dt;
        if (state.waveTimer <= 0) startWave(state.wave + 1);
      }

      // Meteor showers: while a wave runs, a countdown ticks down; the warning
      // sounds, then small rocks rain from the top of the field for a while.
      if (state.wavePhase === 'active') {
        if (state.showerSpawn > 0) {
          state.showerSpawn -= dt;
          state.showerDrop -= dt;
          if (state.showerDrop <= 0) {
            spawnMeteor();
            state.showerDrop = METEOR.spawnInterval;
          }
        } else if (state.showerWarn > 0) {
          state.showerWarn -= dt;
          if (state.showerWarn <= 0) {
            state.showerSpawn = METEOR.spawnSeconds;
            state.showerDrop = 0;
          }
        } else {
          state.showerTimer -= dt;
          if (state.showerTimer <= 0) {
            state.showerWarn = METEOR.warnSeconds;
            state.showerTimer = randomRange(random, METEOR.gapMin, METEOR.gapMax);
            events |= EVENT_SHOWER;
          }
        }
      }
    } else {
      // Title backdrop: the ship hovers in the middle, gently bobbing.
      ship.x = FIELD.width / 2;
      ship.y = FIELD.height / 2 + Math.sin(state.elapsed * 1.2) * 12;
      ship.angle = -Math.PI / 2 + Math.sin(state.elapsed * 0.6) * 0.2;
    }

    // Cargo pods: drift, spin, and get pulled in by the magnet.
    for (const pod of pods) {
      if (!pod.active) continue;
      if (!harmless && ship.magnet > 0) {
        const dx = ship.x - pod.x;
        const dy = ship.y - pod.y;
        const dist = Math.hypot(dx, dy);
        if (dist < SHIP.magnetRadius && dist > 1) {
          pod.vx += (dx / dist) * 900 * dt;
          pod.vy += (dy / dist) * 900 * dt;
        }
      }
      pod.x += pod.vx * dt;
      pod.y += pod.vy * dt;
      pod.angle += pod.spin * dt;
      if (pod.x < -40 || pod.x > FIELD.width + 40 || pod.y < -40 || pod.y > FIELD.height + 40) {
        pod.active = false;
        continue;
      }
      if (!harmless && circleHit(pod.x, pod.y, POD.radius, ship.x, ship.y, SHIP.radius)) {
        pod.active = false;
        state.score += POD.points * state.combo;
        state.combo = Math.min(POD.comboMax, state.combo + 1);
        state.comboTimer = POD.comboWindow;
        burst(pod.x, pod.y, '#ffd23d', 14, 200, 2);
        events |= EVENT_PICKUP;
        // Climbing onto a combo milestone arms a bomb.
        if (BOMB.earnAtCombo.includes(state.combo)) events = grantBomb(events);
        // And climbing onto a new letter rank is announced; reaching S — the
        // combo at its cap — gets the centre banner as well.
        const climbed = rankFor(state.combo);
        if (rankHeight(climbed) > rankHeight(state.rank)) {
          state.rank = climbed;
          events |= EVENT_RANK;
          if (climbed === 'S') {
            state.banner = 'RANK S — SALVAGE STORM';
            state.bannerTimer = 2.4;
          }
        }
      }
    }

    // Asteroids: drift, spin, wrap around the edges — and pay a graze bonus to a
    // pilot who threads past one without touching it.
    for (const rock of asteroids) {
      if (!rock.active) continue;
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.flash > 0) rock.flash = Math.max(0, rock.flash - dt);
      rock.x = wrap(rock.x, FIELD.width);
      rock.y = wrap(rock.y, FIELD.height);
      if (!harmless && circleHit(rock.x, rock.y, rock.radius, ship.x, ship.y, SHIP.radius)) {
        events = destroyAsteroid(rock, events);
        events = damageShip(events);
        if (events & EVENT_OVER) return events;
      } else if (!harmless && !rock.grazed && ship.invulnerable <= 0 && ship.dashTime <= 0 && ship.grace <= 0
        && distance(rock.x, rock.y, ship.x, ship.y) < rock.radius + SHIP.radius + COMBO.grazeRange) {
        rock.grazed = true;
        events = graze(events);
      }
    }

    // Drones: each kind flies its own pattern (see config.js).
    for (const drone of drones) {
      if (!drone.active) continue;
      const spec = DRONE[drone.kind];
      const dx = ship.x - drone.x;
      const dy = ship.y - drone.y;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = spec.speed + (spec.speedPerWave ?? 0) * (state.wave - 1);
      drone.phase += dt * (spec.weaveRate ?? 0);
      if (drone.flash > 0) drone.flash = Math.max(0, drone.flash - dt);
      let wantX = 0;
      let wantY = 0;
      let topSpeed = speed;
      if (drone.kind === 'mini') {
        // Minis do one thing: run the ship down, full speed, no standoff, no shots.
        wantX = dx / dist;
        wantY = dy / dist;
        drone.vx += wantX * speed * 3.2 * dt;
        drone.vy += wantY * speed * 3.2 * dt;
      } else if (drone.kind === 'charger') {
        // Stalk, flash a warning, then dash in a straight line at the ship.
        if (drone.cooldown > 0) drone.cooldown -= dt;
        if (drone.mode === 'stalk') {
          if (dist > 300) { wantX = dx / dist; wantY = dy / dist; }
          else if (dist < 220) { wantX = -dx / dist; wantY = -dy / dist; }
          else { wantX = -dy / dist; wantY = dx / dist; }
          if (!harmless && dist < spec.dashRange && drone.cooldown <= 0) {
            drone.mode = 'windup';
            drone.modeTimer = spec.windupSeconds;
          }
        } else if (drone.mode === 'windup') {
          drone.vx *= Math.exp(-8 * dt);
          drone.vy *= Math.exp(-8 * dt);
          drone.modeTimer -= dt;
          if (drone.modeTimer <= 0) {
            drone.mode = 'dash';
            drone.modeTimer = spec.dashSeconds;
            drone.dashX = dx / dist;
            drone.dashY = dy / dist;
          }
        } else {
          wantX = drone.dashX;
          wantY = drone.dashY;
          topSpeed = spec.dashSpeed;
          drone.modeTimer -= dt;
          if (drone.modeTimer <= 0) {
            drone.mode = 'stalk';
            drone.cooldown = spec.dashCooldown;
          }
        }
        drone.vx += wantX * topSpeed * 3 * dt;
        drone.vy += wantY * topSpeed * 3 * dt;
      } else {
        // Hunters hold their ring; weavers slide across it as they hold theirs.
        if (dist > spec.standOff + 40) { wantX = dx / dist; wantY = dy / dist; }
        else if (dist < spec.standOff - 40) { wantX = -dx / dist; wantY = -dy / dist; }
        else { wantX = -dy / dist; wantY = dx / dist; }
        drone.vx += wantX * speed * 2 * dt;
        drone.vy += wantY * speed * 2 * dt;
        if (drone.kind === 'weaver') {
          const slide = Math.sin(drone.phase) * spec.weaveWidth;
          drone.vx += (-dy / dist) * slide * 2 * dt;
          drone.vy += (dx / dist) * slide * 2 * dt;
          topSpeed = speed * 1.3;
        }
      }
      const droneSpeed = Math.hypot(drone.vx, drone.vy);
      if (droneSpeed > topSpeed) {
        drone.vx = (drone.vx / droneSpeed) * topSpeed;
        drone.vy = (drone.vy / droneSpeed) * topSpeed;
      }
      drone.x = Math.min(FIELD.width - 20, Math.max(20, drone.x + drone.vx * dt));
      drone.y = Math.min(FIELD.height - 20, Math.max(20, drone.y + drone.vy * dt));
      drone.angle = Math.atan2(dy, dx);
      if (!harmless) {
        if (drone.kind === 'hunter' || drone.kind === 'weaver') {
          drone.fireTimer -= dt;
          if (drone.fireTimer <= 0 && dist < 620) {
            fireEnemyShot(
              drone.x + Math.cos(drone.angle) * (drone.radius + 4),
              drone.y + Math.sin(drone.angle) * (drone.radius + 4),
              drone.angle, DRONE.bulletSpeed,
            );
            drone.fireTimer = Math.max(spec.fireIntervalMin, spec.fireInterval - 0.12 * (state.wave - 1));
          }
        }
        if (circleHit(drone.x, drone.y, drone.radius, ship.x, ship.y, SHIP.radius)) {
          events = destroyDrone(drone, events);
          events = damageShip(events);
          if (events & EVENT_OVER) return events;
        }
      }
    }

    // The Dreadnought: slides down to its park line, strafes along it, and fires
    // alternating radial bursts and aimed three-shot fans.
    if (boss.active) {
      if (boss.flash > 0) boss.flash = Math.max(0, boss.flash - dt);
      if (boss.phase === 'enter') {
        boss.y += BOSS.enterSpeed * dt;
        if (boss.y >= BOSS.parkY) {
          boss.y = BOSS.parkY;
          boss.phase = 'fight';
        }
      } else {
        boss.vx = Math.sin(state.elapsed * 0.45) * BOSS.strafeSpeed;
        boss.x = Math.min(FIELD.width - 150, Math.max(150, boss.x + boss.vx * dt));
        if (!harmless) {
          // Phase two begins with a telegraph: at half hull the Dreadnought
          // holds its fire for a full second while the hull flashes (render.js
          // draws the warning), then unleashes — a flight of weavers sheds from
          // the hull and the radial bursts grow denser and faster.
          if (!boss.phase2 && boss.phase2Warn <= 0 && boss.hp <= boss.maxHp * BOSS.phase2Below) {
            boss.phase2Warn = BOSS.phase2WarnSeconds;
          }
          if (boss.phase2Warn > 0) {
            boss.phase2Warn -= dt;
            if (boss.phase2Warn <= 0) {
              boss.phase2 = true;
              for (let index = 0; index < BOSS.phase2Weavers; index += 1) spawnDrone('weaver');
              // The Prime's brood is mixed: splitters ride out with the weavers,
              // and every splitter is two minis waiting to happen.
              if (boss.prime) {
                for (let index = 0; index < BOSS.primePhase2Splitters; index += 1) spawnDrone('splitter');
              }
              const hull = boss.prime ? '#b45cff' : '#ff3860';
              spawnRing(boss.x, boss.y, hull, 170, 5, 0.6);
              burst(boss.x, boss.y, hull, 30, 300, 3);
              state.banner = boss.prime
                ? 'THE DREADNOUGHT PRIME UNLEASHES ITS BROOD'
                : 'THE DREADNOUGHT UNLEASHES ITS BROOD';
              state.bannerTimer = 2.4;
              state.shake = Math.max(state.shake, 8);
              events |= EVENT_BOSS_PHASE;
            }
          } else {
            boss.fireTimer -= dt;
            if (boss.fireTimer <= 0) {
              boss.attackFlip = !boss.attackFlip;
              if (boss.attackFlip) {
                // The Prime's radials are denser in both phases — more shells,
                // on a tighter spin, is what makes the rematch feel like one.
                const count = boss.prime
                  ? (boss.phase2 ? BOSS.primePhase2BurstCount : BOSS.primeBurstCount)
                  : (boss.phase2 ? BOSS.phase2BurstCount : BOSS.burstCount);
                for (let index = 0; index < count; index += 1) {
                  const angle = boss.spin + (index / count) * Math.PI * 2;
                  fireEnemyShot(boss.x, boss.y + 20, angle, BOSS.bulletSpeed);
                }
                boss.spin += boss.prime ? 0.26 : boss.phase2 ? 0.3 : 0.42;
              } else {
                const aim = Math.atan2(ship.y - boss.y, ship.x - boss.x);
                for (const offset of [-0.22, 0, 0.22]) {
                  fireEnemyShot(boss.x, boss.y + 30, aim + offset, BOSS.bulletSpeed * 1.15);
                }
              }
              boss.fireTimer = boss.hp <= boss.maxHp * BOSS.enrageBelow
                ? (boss.prime ? BOSS.primeEnrageFireInterval : BOSS.enrageFireInterval)
                : boss.phase2
                  ? (boss.prime ? BOSS.primePhase2FireInterval : BOSS.phase2FireInterval)
                  : (boss.prime ? BOSS.primeFireInterval : BOSS.fireInterval);
            }
          }
          if (circleHit(boss.x, boss.y, BOSS.radius * 0.9, ship.x, ship.y, SHIP.radius)) {
            events = damageShip(events);
            if (events & EVENT_OVER) return events;
          }
        }
      }
    }

    // Power-ups: drift, expire, and apply on touch.
    for (const powerup of powerups) {
      if (!powerup.active) continue;
      powerup.x += powerup.vx * dt;
      powerup.y += powerup.vy * dt;
      powerup.life -= dt;
      if (powerup.life <= 0) { powerup.active = false; continue; }
      if (!harmless && circleHit(powerup.x, powerup.y, POWERUP.radius, ship.x, ship.y, SHIP.radius)) {
        powerup.active = false;
        if (powerup.type === 'bubble') {
          // One ring, carried until it pops. A second one, collected while the
          // first is still up, is broken down for salvage instead.
          if (ship.bubble) state.score += BUBBLE.heldPoints;
          else ship.bubble = true;
        } else if (powerup.type === 'shield') ship.shield = SHIP.shieldTime;
        else if (powerup.type === 'rapid') ship.rapid = SHIP.rapidTime;
        else if (powerup.type === 'magnet') ship.magnet = SHIP.magnetTime;
        else if (powerup.type === 'twin') ship.twin = SHIP.twinTime;
        else if (powerup.type === 'life') {
          if (state.lives < LIVES_MAX) {
            state.lives += 1;
            events |= EVENT_LIFE;
          } else {
            state.score += 300;
          }
        }
        burst(powerup.x, powerup.y, POWERUP_COLORS[powerup.type], 16, 200, 2);
        events |= EVENT_POWERUP;
      }
    }

    // Player bullets: fly, expire, and break what they hit.
    for (const bullet of bullets) {
      if (!bullet.active) continue;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      bullet.life -= dt;
      if (bullet.life <= 0 || bullet.x < -20 || bullet.x > FIELD.width + 20 || bullet.y < -20 || bullet.y > FIELD.height + 20) {
        bullet.active = false;
        continue;
      }
      let spent = false;
      for (const rock of asteroids) {
        if (!rock.active) continue;
        if (!circleHit(bullet.x, bullet.y, SHIP.bulletRadius, rock.x, rock.y, rock.radius)) continue;
        bullet.active = false;
        spent = true;
        rock.hp -= 1;
        rock.flash = 0.09;
        burst(bullet.x, bullet.y, '#8ff7ff', 5, 140, 2);
        if (rock.hp <= 0) {
          events = destroyAsteroid(rock, events);
          state.shake = Math.max(state.shake, rock.size === 'big' ? 5 : 3);
        }
        break;
      }
      if (spent) continue;
      for (const drone of drones) {
        if (!drone.active) continue;
        if (!circleHit(bullet.x, bullet.y, SHIP.bulletRadius, drone.x, drone.y, drone.radius)) continue;
        bullet.active = false;
        spent = true;
        drone.hp -= 1;
        drone.flash = 0.09;
        burst(bullet.x, bullet.y, '#ff3df0', 6, 160, 2);
        if (drone.hp <= 0) {
          events = destroyDrone(drone, events);
          state.shake = Math.max(state.shake, 5);
        }
        break;
      }
      if (spent) continue;
      if (boss.active && circleHit(bullet.x, bullet.y, SHIP.bulletRadius, boss.x, boss.y, BOSS.radius)) {
        bullet.active = false;
        boss.hp -= 1;
        boss.flash = 0.06;
        burst(bullet.x, bullet.y, '#ff3860', 6, 170, 2);
        if (boss.hp <= 0) {
          events = destroyBoss(events);
          state.shake = Math.max(state.shake, 10);
        }
      }
    }

    // Enemy bullets: fly, expire, hurt the ship — or pay a graze for passing close.
    for (const shot of enemyBullets) {
      if (!shot.active) continue;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      if (shot.life <= 0 || shot.x < -20 || shot.x > FIELD.width + 20 || shot.y < -20 || shot.y > FIELD.height + 20) {
        shot.active = false;
        continue;
      }
      if (!harmless && circleHit(shot.x, shot.y, DRONE.bulletRadius, ship.x, ship.y, SHIP.radius)) {
        shot.active = false;
        events = damageShip(events);
        if (events & EVENT_OVER) return events;
      } else if (!harmless && !shot.grazed && ship.invulnerable <= 0 && ship.dashTime <= 0 && ship.grace <= 0
        && distance(shot.x, shot.y, ship.x, ship.y) < DRONE.bulletRadius + SHIP.radius + COMBO.grazeRange) {
        shot.grazed = true;
        events = graze(events);
      }
    }

    // Particles: fly, fade, die.
    for (const particle of particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) { particle.active = false; continue; }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= Math.exp(-2.2 * dt);
      particle.vy *= Math.exp(-2.2 * dt);
    }

    // Rings: grow at a steady pace, fade, die.
    for (const ring of rings) {
      if (!ring.active) continue;
      ring.life -= dt;
      if (ring.life <= 0) { ring.active = false; continue; }
      ring.radius += ring.speed * dt;
    }

    // Score pops: climb at a steady pace, fade, die.
    for (const pop of pops) {
      if (!pop.active) continue;
      pop.life -= dt;
      if (pop.life <= 0) { pop.active = false; continue; }
      pop.y -= POP.rise * dt;
    }

    return events;
  }

  reset();
  return { state, reset, step, startWave };
}
