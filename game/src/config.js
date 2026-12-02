// Starlight Salvage — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 16,
  accel: 2600,
  maxSpeed: 430,
  drag: 2.6,
  fireInterval: 0.17,
  rapidInterval: 0.07,
  bulletSpeed: 760,
  bulletRadius: 5,
  invulnerable: 2.0,
  /** Seconds a shield power-up lasts. */
  shieldTime: 8,
  /** Seconds rapid fire lasts. */
  rapidTime: 8,
  /** Seconds the magnet lasts. */
  magnetTime: 10,
  magnetRadius: 260,
  /** Seconds the twin cannon lasts: two parallel shots instead of one. */
  twinTime: 9,
  /** How far apart the twin cannon's two barrels sit, in pixels. */
  twinSpread: 10,
};

/** The dash: a violent burst of thrust on Shift. For its fraction of a second the
 *  ship outruns everything on the field and cannot be hurt; a breath of grace
 *  follows, then the drive needs time to recharge. It is the escape button — and,
 *  aimed well, a way to smash straight through a small rock that was in the way. */
export const DASH = {
  /** Burst speed, in pixels a second: nearly four times the ship's top speed. */
  speed: 1560,
  /** How long the burst lasts, in seconds (about 250 pixels of travel). */
  seconds: 0.16,
  /** Seconds from one dash to the next. */
  cooldown: 1.6,
  /** Seconds after the burst ends during which the ship still cannot be hurt. */
  grace: 0.12,
};

export const LIVES = 3;
/** An extra-life power-up can never take the ship count past this. */
export const LIVES_MAX = 5;

/** Cargo pods: the points, the combo they feed, and how they drift. */
export const POD = {
  radius: 15,
  points: 50,
  spawnInterval: 1.1,
  maxOnField: 6,
  drift: 34,
  /** Seconds between chained pickups before the combo resets. */
  comboWindow: 3.0,
  /** The combo multiplier caps here (x8). */
  comboMax: 8,
};

/** The combo is fed by fighting, not only by pickups: every kill rewinds its timer
 *  part-way, so a pilot who keeps blasting keeps the multiplier alive — and has to
 *  stay in the thick of it, where the rocks are, to do so. */
export const COMBO = {
  /** Fraction of the combo window a kill hands back. */
  killRefresh: 0.55,
  /** Points for a near miss: a rock or a shot that passes within grazeRange of the
   *  hull without touching it. Paid once per hazard, and it feeds the combo timer. */
  grazePoints: 25,
  /** How close, beyond touching distance, still counts as a graze. */
  grazeRange: 30,
};

/** Asteroids come in three sizes; a big one splits into two medium, a medium into two small. */
export const ASTEROID = {
  big: { radius: 46, hp: 3, points: 40, speed: 55 },
  medium: { radius: 28, hp: 2, points: 70, speed: 95 },
  small: { radius: 16, hp: 1, points: 120, speed: 150 },
  /** Extra speed added per wave, capped by maxSpeedBonus. */
  speedPerWave: 9,
  maxSpeedBonus: 90,
  spin: 1.6,
};

/** Enemy drones, five kinds with five tempers.
 *  Hunters (from wave 2) close to stand-off range, strafe and fire aimed shots.
 *  Weavers (from wave 3) are fast and fragile, sliding side to side as they come.
 *  Chargers (from wave 4) stalk slowly, flash a warning, then dash straight at the ship.
 *  Splitters (from wave 6) are fat, slow brood pods that never shoot — killing one
 *  is not the end of it: the pod bursts into two minis, fast little darts that run
 *  the ship down. The Dreadnought also sheds weavers when it unleashes (see BOSS). */
export const DRONE = {
  hunter: {
    radius: 18, hp: 2, points: 150, speed: 130, speedPerWave: 8,
    fireInterval: 2.4, fireIntervalMin: 1.3, standOff: 260,
  },
  weaver: {
    radius: 15, hp: 1, points: 200, speed: 185, speedPerWave: 6,
    fireInterval: 3.1, fireIntervalMin: 1.9, standOff: 205,
    /** How wide and how fast the sideways slide is, in pixels and radians a second. */
    weaveWidth: 120, weaveRate: 2.6,
  },
  charger: {
    radius: 21, hp: 3, points: 250, speed: 105, speedPerWave: 5,
    /** The dash: a telegraphed half-second of flashing, then this speed, locked on. */
    dashSpeed: 470, windupSeconds: 0.5, dashSeconds: 0.45, dashCooldown: 2.3,
    dashRange: 430,
  },
  splitter: {
    radius: 24, hp: 3, points: 300, speed: 92, speedPerWave: 4, standOff: 250,
    /** How many minis the burst pod sheds when it dies. */
    minis: 2,
  },
  mini: {
    radius: 11, hp: 1, points: 100, speed: 238, speedPerWave: 4,
    /** The shove a newborn mini gets, away from its dead parent's heart. */
    bornSpeed: 190,
  },
  bulletSpeed: 300,
  bulletRadius: 6,
};

/** The Dreadnought: a capital ship that owns every fifth wave. It parks at the top
 *  of the field, strafes slowly, and alternates radial shell bursts with aimed
 *  three-shot fans. Bringing it down pays a fortune and drops two power-ups. */
export const BOSS = {
  radius: 56,
  hp: 42,
  /** Hull strength grows a little each time it comes back. */
  hpPerReturn: 10,
  points: 1500,
  /** Where it parks, and how fast it slides along there. */
  parkY: 128,
  strafeSpeed: 55,
  enterSpeed: 90,
  fireInterval: 1.45,
  /** Below this share of its hull the Dreadnought is enraged and fires faster:
   *  the end of the fight is the dangerous part. */
  enrageBelow: 0.3,
  enrageFireInterval: 0.95,
  burstCount: 12,
  bulletSpeed: 305,
  /** Every fifth wave is a Dreadnought wave. */
  every: 5,
  /** Phase two: at half hull the Dreadnought stops, flashes a warning for this
   *  long (it does not fire while it gathers itself — the telegraph is the
   *  fairness), then unleashes: it sheds a flight of weavers and its radial
   *  bursts grow denser and come faster for the rest of the fight. */
  phase2Below: 0.5,
  phase2WarnSeconds: 1.0,
  phase2Weavers: 3,
  phase2FireInterval: 1.02,
  phase2BurstCount: 16,
  /** The rematch: from this wave on, the Dreadnought that comes is the Prime —
   *  violet armour over a thicker hull, radial bursts that are denser and come
   *  faster in both phases, and a brood that mixes splitters in with the
   *  weavers when it unleashes. It is the game's climax, and it pays like one. */
  primeFromWave: 10,
  /** Extra hull the Prime carries, on top of the usual return growth. */
  primeHp: 26,
  primePoints: 2500,
  primeBurstCount: 15,
  primePhase2BurstCount: 20,
  primeFireInterval: 1.18,
  primePhase2FireInterval: 0.85,
  primeEnrageFireInterval: 0.78,
  /** Splitters shed alongside the weavers when the Prime unleashes. */
  primePhase2Splitters: 2,
};

/** The bomb: a limited screen-clear carried on the ship, fired with B. It
 *  destroys everything hostile within its radius of the ship — rocks and drones
 *  that were there when it went off (what they split or shed in dying survives),
 *  every enemy shot on the field, and a solid bite out of the Dreadnought.
 *  Bombs are earned by playing well, never bought: the combo reaching a
 *  milestone arms one, and so does clearing a wave with the combo still high. */
export const BOMB = {
  /** Blast radius around the ship, in pixels. */
  radius: 340,
  /** Bombs the ship launches with, and the most it can ever hold. */
  startStock: 1,
  maxStock: 3,
  /** Hull points the blast takes off the Dreadnought when it is in reach. */
  bossDamage: 10,
  /** Combo multipliers that arm a bomb the moment the combo climbs to them. */
  earnAtCombo: [4, 8],
  /** Clearing a wave with at least this combo arms a bomb too. */
  waveClearCombo: 4,
};

/** The bubble: a one-hit shield carried on the hull, quite separate from the
 *  timed shield power-up. Splitters and chargers drop it now and then when
 *  they die; flying through it wraps the ship in a clear ring that eats the
 *  next hit that lands — exactly one — and pops. Carrying one already when
 *  another is collected pays points instead: a spare bubble is salvage too. */
export const BUBBLE = {
  /** Chance a dying splitter or charger drops one. */
  dropChance: 0.22,
  /** Points paid when a bubble is collected while one is already carried. */
  heldPoints: 250,
};

/** Combo ranks: letters for how hot the combo is running, announced as they
 *  are earned. The combo multiplier is the score engine; the rank is its
 *  public face — C for warming up, S for a pilot flying at the x8 cap. */
export const RANK = {
  /** [letter, combo multiplier at which it is earned], lowest first. */
  steps: [['C', 2], ['B', 4], ['A', 6], ['S', 8]],
};

/** Hit-stop: the whole world freezes for this long on the deaths that matter.
 *  A few hundredths of a second is all it takes for a kill to land in the hands. */
export const HITSTOP = {
  drone: 0.045,
  splitter: 0.055,
  bigRock: 0.03,
  bossDown: 0.09,
  bomb: 0.06,
};

/** Power-ups dropped by destroyed asteroids and drones. */
export const POWERUP = {
  radius: 14,
  drift: 26,
  life: 12,
  dropChance: 0.16,
  /** The drop table, weighted: the extra life is the rare one. */
  table: [
    ['shield', 3], ['rapid', 3], ['magnet', 2], ['twin', 2], ['life', 1],
  ],
};

/** One wave: how many of each hazard it opens with, and the clear bonus. */
export const WAVE = {
  asteroidsBase: 3,
  asteroidsPerWave: 2,
  asteroidsMax: 14,
  dronesBase: 0,
  dronesPerWave: 1,
  dronesMax: 6,
  clearBonus: 100,
  introSeconds: 2.2,
  clearSeconds: 2.4,
};

export const BULLET = { life: 1.1 };

/** Meteor showers: mid-wave weather. Once a wave has been running a while, a
 *  warning flashes and a stream of small rocks rains down from the top of the
 *  field for a few seconds. The shower's rocks are ordinary small asteroids —
 *  they split nothing, they pay the usual points, and the wave is not clear
 *  until they are gone. */
export const METEOR = {
  /** Seconds into a wave before the first shower can arrive. */
  firstAt: 26,
  /** The gap between one shower and the next, picked at random in this range. */
  gapMin: 30,
  gapMax: 48,
  /** Seconds of warning before the first rock falls. */
  warnSeconds: 1.6,
  /** Seconds the stream lasts, and how often a rock drops while it does. */
  spawnSeconds: 2.6,
  spawnInterval: 0.26,
  /** How fast the rocks rain, in pixels a second, straight down with a drift. */
  fallSpeed: 300,
  fallSpread: 90,
};

/** Score pops: when something dies, the points it paid float up off the wreck
 *  and fade — the score made visible where it was earned, so a busy frame
 *  reads as profit, not just explosions. Pure theatre; nothing collides. */
export const POP = {
  /** Seconds a pop floats before it is gone. */
  life: 0.9,
  /** Pixels a second it climbs while it lasts. */
  rise: 66,
};

/** How many particles the pools hold; allocated once, at boot. */
export const POOL = { bullets: 128, enemyBullets: 96, pods: 10, asteroids: 40, drones: 12, powerups: 8, particles: 512, rings: 24, pops: 24 };

export const PALETTE = {
  backdrop: '#04050d',
  space: '#070a1c',
  nebulaCyan: '#0e2a4a',
  nebulaMagenta: '#3a0f3d',
  ship: '#35f0ff',
  shipCore: '#e8feff',
  dash: '#aef4ff',
  planet: '#0c1730',
  planetRim: '#3d7ab8',
  planetBand: '#12264a',
  bullet: '#8ff7ff',
  enemyBullet: '#ff5d7a',
  pod: '#ffd23d',
  podCore: '#fff3b0',
  asteroid: '#b8a6c9',
  asteroidEdge: '#8a6fa8',
  hunter: '#ff3df0',
  hunterCore: '#ffd7fb',
  weaver: '#2dffb2',
  weaverCore: '#d9ffee',
  charger: '#ffb03a',
  chargerCore: '#fff0d6',
  splitter: '#ff7a29',
  splitterCore: '#fff1de',
  mini: '#ffa25e',
  miniCore: '#fff6ea',
  bomb: '#ffe95e',
  boss: '#ff3860',
  bossCore: '#ffe3ea',
  /** The Dreadnought Prime's violet armour: the rematch reads at a glance. */
  bossPrime: '#b45cff',
  bossPrimeCore: '#f0e2ff',
  /** The bubble's ice-blue ring, paler than the ship so the two never blur. */
  bubble: '#9be8ff',
  shield: '#59ff8a',
  rapid: '#ff9f1c',
  magnet: '#7aa5ff',
  twin: '#c792ff',
  life: '#ff6b9d',
  text: '#eef6ff',
  muted: '#93a7c4',
  danger: '#ff4d5e',
  panel: '#0b1024',
  panelEdge: '#2a3a66',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-salvage.best';

/** Clickable buttons on the title and game-over panels; render.js places them, main.js reads the same rects. */
export const BUTTONS = {
  start: { width: 300, height: 64, label: 'START SALVAGE' },
  restart: { width: 300, height: 64, label: 'FLY AGAIN' },
};
