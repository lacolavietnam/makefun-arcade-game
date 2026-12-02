# makefun-arcade-game

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/lacolavietnam/makefun-arcade-game/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/lacolavietnam/makefun-arcade-game/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

**Starlight Salvage** — a neon space arcade game. Pilot a salvage ship through a debris field: collect glowing cargo pods and chain them into a combo multiplier up to x8 that your kills keep alive, thread the rocks for near-miss graze bonuses, and blast splitting asteroids plus three kinds of hunter drone — strafing hunters, sliding weavers, and chargers that flash before they dash. When the pack closes in, dash: a Shift-key burst of thrust that blasts you untouchable straight through the danger, sparks pouring off the hull, on a short recharge. Long waves bring meteor showers, small rocks raining from the top of the field under a flashing warning. Every fifth wave the Dreadnought arrives, a capital ship with radial shell bursts that pays a fortune and drops two power-ups. Grab shield, rapid-fire, magnet and twin-cannon power-ups, and hunt the rare extra ship. Big kills throw shockwave rings across a sky of drifting nebulae and a banded gas giant. Each wave gets faster and denser; three ships to start, one best score to beat. Pure Canvas 2D with synthesised WebAudio sound effects and a music loop — no libraries, no network requests, everything plays offline.

**Version four** deepens the fight. A fifth drone kind joins at wave 6: the splitter, a fat orange brood pod that never shoots — because killing it bursts out two minis, fast little darts that run you down. The Dreadnought gains a second phase: at half hull it stops firing, strobes a full second's warning, then unleashes — shedding a flight of weavers and switching to denser, faster radial bursts behind a faster counter-rotating armour ring. And the ship now carries a bomb rack: combo milestones (x4, x8) and wave clears with the combo still high arm a bomb, and B detonates it — a white flash and twin shockwave rings that destroy everything hostile within reach, wipe every enemy shot on the field, and bite a chunk out of the Dreadnought, while whatever the dying things split or shed survives the blast. Kills land harder too: hit-stop freezes the world for a breath on the deaths that matter, explosions throw white sparks, and the starfield is true parallax now, sliding against the ship layer by layer as you fly.

**Version five** gives the run a climax and the combo a face. At wave 10 the Dreadnought comes back as the **Dreadnought Prime**: violet armour over a thicker hull, a second counter-rotating ring worn from the moment it arrives, radial bursts that are denser and faster in both phases, and an unleashing whose brood mixes splitters in with the weavers — every one of them two minis waiting to happen. It pays a rematch price for the kill. Splitters and chargers now sometimes drop a **bubble**: a clear ice-blue ring that wraps the ship and eats exactly one hit, announced in the HUD until the moment it pops. And the combo wears **letter ranks** as it climbs — C at x2, B at x4, A at x6, and S at the x8 cap, heralded by a centre banner — so aggressive play has a visible ladder to chase, not just a number.

**Version six** makes the score impossible to miss. Every kill now throws a **score pop**: the points it paid float up off the wreck in the colour of what died — gold for rock, magenta for a hunter, and one great gold number for the Dreadnought itself — so a busy frame reads as profit being made, not just explosions happening. It is a polish pass with no new rules to learn: the same five drone kinds, the same Dreadnought and Prime, the same dash, bomb and bubble — presented so the fight, and what the fight is worth, can be read at a glance.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — move with WASD or arrow keys, aim with the mouse, fire with click or Space, dash with Shift, bomb with B, pause with P, mute with M.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
