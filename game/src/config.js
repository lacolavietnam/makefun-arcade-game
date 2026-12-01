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
};

export const LIVES = 3;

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

/** Enemy drones: they chase the ship and fire aimed shots. */
export const DRONE = {
  radius: 18,
  hp: 2,
  points: 150,
  speed: 130,
  speedPerWave: 8,
  fireInterval: 2.4,
  fireIntervalMin: 1.3,
  bulletSpeed: 300,
  bulletRadius: 6,
  /** They hold this distance from the ship instead of ramming it. */
  standOff: 260,
};

/** Power-ups dropped by destroyed asteroids and drones. */
export const POWERUP = {
  radius: 14,
  drift: 26,
  life: 12,
  dropChance: 0.16,
  types: ['shield', 'rapid', 'magnet'],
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

/** How many particles the pools hold; allocated once, at boot. */
export const POOL = { bullets: 96, enemyBullets: 64, pods: 10, asteroids: 40, drones: 8, powerups: 8, particles: 320 };

export const PALETTE = {
  backdrop: '#04050d',
  space: '#070a1c',
  nebulaCyan: '#0e2a4a',
  nebulaMagenta: '#3a0f3d',
  ship: '#35f0ff',
  shipCore: '#e8feff',
  bullet: '#8ff7ff',
  enemyBullet: '#ff5d7a',
  pod: '#ffd23d',
  podCore: '#fff3b0',
  asteroid: '#b8a6c9',
  asteroidEdge: '#8a6fa8',
  drone: '#ff3df0',
  droneCore: '#ffd7fb',
  shield: '#59ff8a',
  rapid: '#ff9f1c',
  magnet: '#7aa5ff',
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
