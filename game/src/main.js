// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the random pattern. ?shot=start|play|action|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_BOMB, EVENT_BOMB_GAIN, EVENT_BOSS, EVENT_BOSS_DOWN, EVENT_BOSS_PHASE,
  EVENT_BUBBLE_POP, EVENT_DASH, EVENT_EXPLODE, EVENT_GRAZE, EVENT_HIT, EVENT_LIFE, EVENT_OVER,
  EVENT_PICKUP, EVENT_POWERUP, EVENT_RANK, EVENT_SHOOT, EVENT_SHOWER, EVENT_WAVE,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. Wave 1. Collect the pods, dodge the rocks.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_PICKUP) audio.pickup(world.state.combo);
    if (events & EVENT_SHOOT) audio.shoot();
    if (events & EVENT_EXPLODE) audio.explode(false);
    if (events & EVENT_POWERUP) audio.powerup();
    if (events & EVENT_LIFE) {
      audio.lifeUp();
      announce(`Extra ship. ${world.state.lives} ships left.`);
    }
    if (events & EVENT_WAVE) audio.waveClear();
    if (events & EVENT_BOSS) {
      audio.bossAlarm();
      announce(world.state.boss.prime
        ? 'Warning. The Dreadnought Prime has arrived.'
        : 'Warning. The Dreadnought has arrived.');
    }
    if (events & EVENT_BOSS_DOWN) {
      audio.bossDown();
      announce('Dreadnought down.');
    }
    if (events & EVENT_BOSS_PHASE) {
      audio.bossAlarm();
      announce('The Dreadnought unleashes its brood.');
    }
    if (events & EVENT_BOMB) audio.bomb();
    if (events & EVENT_BOMB_GAIN) {
      audio.bombGain();
      announce(`Bomb armed. ${world.state.bombs} in the rack.`);
    }
    if (events & EVENT_GRAZE) audio.graze();
    if (events & EVENT_BUBBLE_POP) {
      audio.bubblePop();
      announce('Bubble popped. The ship is unharmed.');
    }
    if (events & EVENT_RANK) {
      audio.rankUp(world.state.rank);
      announce(`Rank ${world.state.rank}.`);
    }
    if (events & EVENT_DASH) audio.dash();
    if (events & EVENT_SHOWER) {
      audio.shower();
      announce('Meteor shower incoming.');
    }
    if ((events & EVENT_HIT) && !(events & EVENT_BUBBLE_POP)) {
      audio.hit();
      announce(world.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.state.lives} lives left.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function controlFromInput() {
    const move = input.move();
    const mouse = input.mouse();
    const aim = renderer.view.scale === 0
      ? { x: FIELD.width / 2, y: 0 }
      : {
        x: (mouse.x * (window.devicePixelRatio || 1) - renderer.view.x) / renderer.view.scale,
        y: (mouse.y * (window.devicePixelRatio || 1) - renderer.view.y) / renderer.view.scale,
      };
    return {
      mx: move.x, my: move.y,
      fire: input.firing(),
      dash: input.dash(),
      bomb: input.bomb(),
      ax: aim.x, ay: aim.y,
    };
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (click !== null) {
      const button = renderer.panelButton(screen);
      if (button !== null) {
        const fx = (click.x * (window.devicePixelRatio || 1) - renderer.view.x) / renderer.view.scale;
        const fy = (click.y * (window.devicePixelRatio || 1) - renderer.view.y) / renderer.view.scale;
        if (fx >= button.x && fx <= button.x + button.width && fy >= button.y && fy <= button.y + button.height) {
          if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
        }
      }
      // Any click also unlocks audio, so the first shot is heard.
      audio.unlock();
    }
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0, fire: false, dash: false, bomb: false, ax: 640, ay: 200 }, true);
      return;
    }
    const events = world.step(STEP, controlFromInput(), false);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting rocks fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A hook for automated play-testing: the live screen and world, read-only.
  window.__game = { world, get screen() { return screen; }, get best() { return best; } };

  announce('Starlight Salvage. Press Space or click Start to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
