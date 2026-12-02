// Synthesised sound: every effect and the music loop are built from oscillators and
// filtered noise in the Web Audio API — no audio files, nothing fetched. The context
// is created on the first user gesture, so browsers never block it.

const MUSIC_BPM = 116;
/** A driving minor-key bass line, one note per eighth note, looping. */
const BASS_LINE = [55, 0, 55, 65.41, 55, 0, 49, 58.27, 55, 0, 55, 65.41, 82.41, 0, 73.42, 65.41];
/** A sparse sparkle arpeggio over the bass, one note per eighth note (0 = rest). */
const ARP_LINE = [440, 0, 523.25, 0, 659.25, 0, 523.25, 0, 440, 0, 587.33, 0, 698.46, 0, 587.33, 523.25];
/** The arpeggio's second pass, a fourth higher: the loop alternates the two so a
 *  long game does not hear the same sixteen steps forever. */
const ARP_LINE_B = [587.33, 0, 698.46, 0, 880, 0, 698.46, 0, 587.33, 0, 739.99, 0, 880, 0, 739.99, 698.46];

export function createAudio() {
  let context = null;
  let master = null;
  let musicGain = null;
  let musicTimer = null;
  let nextNoteTime = 0;
  let noteIndex = 0;
  let muted = false;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContextClass) return false;
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      musicGain = context.createGain();
      musicGain.gain.value = 0.14;
      musicGain.connect(master);
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  /** A short oscillator blip with an exponential decay. */
  function blip(type, fromHz, toHz, seconds, volume, when = 0) {
    if (!ensure()) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, fromHz), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  /** A burst of filtered noise, for explosions and hits. */
  function noise(seconds, volume, filterHz, when = 0) {
    if (!ensure()) return;
    const start = context.currentTime + when;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterHz;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  function scheduleMusic() {
    if (!context) return;
    const eighth = 60 / MUSIC_BPM / 2;
    while (nextNoteTime < context.currentTime + 0.25) {
      const step = noteIndex % BASS_LINE.length;
      const pass = Math.floor(noteIndex / BASS_LINE.length) % 2;
      const bass = BASS_LINE[step];
      const arp = (pass === 0 ? ARP_LINE : ARP_LINE_B)[step];
      if (bass > 0) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = bass;
        gain.gain.setValueAtTime(0.5, nextNoteTime);
        gain.gain.exponentialRampToValueAtTime(0.001, nextNoteTime + eighth * 0.95);
        osc.connect(gain);
        gain.connect(musicGain);
        osc.start(nextNoteTime);
        osc.stop(nextNoteTime + eighth);
      }
      if (arp > 0) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.type = 'triangle';
        osc.frequency.value = arp * 2;
        gain.gain.setValueAtTime(0.16, nextNoteTime);
        gain.gain.exponentialRampToValueAtTime(0.001, nextNoteTime + eighth * 0.9);
        osc.connect(gain);
        gain.connect(musicGain);
        osc.start(nextNoteTime);
        osc.stop(nextNoteTime + eighth);
      }
      nextNoteTime += eighth;
      noteIndex += 1;
    }
  }

  return {
    /** Call from any user gesture: unlocks audio and starts the music loop. */
    unlock() {
      resume();
      if (!context || musicTimer !== null) return;
      nextNoteTime = context.currentTime + 0.05;
      noteIndex = 0;
      musicTimer = window.setInterval(scheduleMusic, 90);
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    shoot() {
      blip('square', 880, 220, 0.09, 0.12);
    },
    pickup(combo) {
      const base = 520 * (1 + Math.min(combo, 8) * 0.09);
      blip('sine', base, base * 1.5, 0.12, 0.22);
      blip('sine', base * 1.5, base * 2, 0.14, 0.16, 0.06);
    },
    /** A near miss: a tick pitched by how close the call was. */
    graze() {
      blip('sine', 1560, 1560, 0.05, 0.1);
    },
    /** The dash: a rush of air and a rising sweep, over in a blink like the dash. */
    dash() {
      noise(0.16, 0.22, 2600);
      blip('sine', 280, 940, 0.15, 0.16);
    },
    /** A meteor shower announced: two falling tones, rocks on the way down. */
    shower() {
      blip('square', 740, 587, 0.14, 0.12);
      blip('square', 587, 440, 0.18, 0.12, 0.13);
    },
    explode(big) {
      noise(big ? 0.5 : 0.28, big ? 0.5 : 0.32, big ? 900 : 1400);
      blip('sawtooth', big ? 160 : 220, 40, big ? 0.45 : 0.25, 0.3);
    },
    /** The bomb: a deep sub thump under a long wash of noise — the field clearing. */
    bomb() {
      noise(0.7, 0.55, 500);
      blip('sine', 120, 28, 0.65, 0.55);
      blip('sawtooth', 90, 30, 0.5, 0.3, 0.02);
    },
    /** A bomb armed: a short rising two-note, distinct from the power-up jingle. */
    bombGain() {
      blip('triangle', 392, 392, 0.09, 0.2);
      blip('triangle', 587, 784, 0.16, 0.2, 0.08);
    },
    hit() {
      noise(0.3, 0.45, 700);
      blip('sawtooth', 200, 50, 0.3, 0.35);
    },
    /** The bubble popping: a bright glassy pop, unmistakably not a hull hit —
     *  the sound itself says the ship is fine and the ring is gone. */
    bubblePop() {
      blip('sine', 1180, 340, 0.14, 0.26);
      noise(0.08, 0.14, 3200);
      blip('sine', 1760, 1760, 0.06, 0.1, 0.02);
    },
    /** A rank earned: a rising figure pitched by the letter — S gets the full
     *  climb, C just the first step. */
    rankUp(rank) {
      const steps = { C: 1, B: 2, A: 3, S: 4 }[rank] ?? 1;
      const notes = [523, 659, 784, 1046];
      for (let i = 0; i < steps; i += 1) {
        blip('triangle', notes[i], notes[i], 0.11, 0.2, i * 0.07);
      }
    },
    powerup() {
      blip('sine', 440, 440, 0.1, 0.2);
      blip('sine', 554, 554, 0.1, 0.2, 0.08);
      blip('sine', 659, 880, 0.16, 0.2, 0.16);
    },
    /** The extra life gets its own, brighter jingle. */
    lifeUp() {
      blip('triangle', 523, 523, 0.11, 0.22);
      blip('triangle', 659, 659, 0.11, 0.22, 0.09);
      blip('triangle', 784, 784, 0.11, 0.22, 0.18);
      blip('triangle', 1046, 1318, 0.22, 0.24, 0.27);
    },
    waveClear() {
      blip('triangle', 523, 523, 0.12, 0.22);
      blip('triangle', 659, 659, 0.12, 0.22, 0.1);
      blip('triangle', 784, 784, 0.2, 0.24, 0.2);
    },
    /** The Dreadnought's arrival: a two-tone alarm, three times. */
    bossAlarm() {
      for (let i = 0; i < 3; i += 1) {
        blip('square', 392, 392, 0.16, 0.16, i * 0.36);
        blip('square', 311, 311, 0.16, 0.16, i * 0.36 + 0.18);
      }
    },
    /** The Dreadnought going down: the biggest noise the game makes. */
    bossDown() {
      noise(0.9, 0.55, 800);
      blip('sawtooth', 130, 30, 0.8, 0.36);
      blip('triangle', 523, 523, 0.14, 0.2, 0.55);
      blip('triangle', 784, 784, 0.14, 0.2, 0.68);
      blip('triangle', 1046, 1046, 0.26, 0.22, 0.81);
    },
    gameOver() {
      blip('sawtooth', 330, 330, 0.22, 0.22);
      blip('sawtooth', 262, 262, 0.22, 0.22, 0.2);
      blip('sawtooth', 196, 110, 0.5, 0.24, 0.4);
    },
  };
}
