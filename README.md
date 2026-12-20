# FIRELINE — scoop the lake, drown the fire: 96 fires, 18 lakes, 12 villages

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![make.fun rank](https://make.fun/badge/best-flight-game-20261220-1200/Cm11w/best-flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![make.fun reward](https://make.fun/badge/best-flight-game-20261220-1200/Cm11w/best-flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

**96 named fire sectors · 18 named scoop lakes · 12 named villages · 12 hangar upgrades**

You fly tanker 07, a twin-turboprop water-bomber over Cinder Valley. The
core verb is weight: skim a lake low and the belly tank fills with 6,000
litres — and the aircraft instantly gets heavy. Stall speed climbs from
66 to 82 knots, drag rises, the climb dies, and every turn costs speed.
Carry that weight to the fire line and drop, and she is light in the same
second. Every scoop and every drop changes the physics and the next
decision: which lake, which fire, how high, how fast, which village
first.

## The systems are real

- **96 named fire sectors** (Pine Hollow Fire, Gorse Ridge Fire, …), each
  a simulated cell with intensity and wetness. Fires grow, creep
  **downwind** into unburned sectors, and eat the villages near them.
- **18 named lakes** (Mirror Lake, Heronmere, Bluebucket, …) are the only
  way to refill: hold **F** low over the water, scoops drag you back,
  the gauge climbs, the stall speed climbs with it.
- **12 named villages** (Pine Hollow, Ashford, Millbrook, …) with hit
  points, lit windows and a danger bar. A burned village costs 1,500
  points; saving all twelve is the sortie.
- **Drop physics**: the water pattern's length and width grow with
  altitude and speed, its density (litres per square metre) falls, and
  the wind shoves the whole pattern sideways during the fall — so you
  lead the target, and a high fast drop is a wide weak one. Every drop
  is graded **SOAKED / DAMPED / MISSED** from what it actually did.
- **Wind shifts every leg** (after each drop), pushing both the
  airframe and the falling water.
- **12 hangar upgrades** (Long Tank, Wide Scoops, Foam Mix, Thermal
  Camera, Hot Turboprops, Long Wing, Heat Shielding, Ferry Tanks, Drop
  Sight, Village Radio, Feather Props, Rough Gear), bought with credits
  earned putting fires out, each wired to a real engine, HUD or render
  number: the thermal camera names fires through smoke, the drop sight
  draws the true wind-drifted pattern, the village radio quotes exact
  village health.
- Fuel burn grows with throttle and weight; flying low through the fire
  line cooks the hull; landing at Ember Field is graded from
  **GREASED IT** to **BELLY LANDING**. Score, credits, personal best
  (saved locally), pause, restart and an end-of-sortie breakdown.

## Controls

- **W / S** or **↑ / ↓** — pitch · **A / D** or **← / →** — bank and turn
- **Shift / Ctrl** — throttle · **Mouse** — steer toward pointer
- **SPACE** or **click** — DROP the tank
- **F** (hold, low over a lake) — scoop · **G** — landing gear
- **H** — hangar (title / end screens) · **P / Esc** — pause · **R** — restart · **M** — mute

## Run it

Static files, no build step, no network: `node serve.ts` then open
http://localhost:8080, or serve `game/` with any static server.
Deterministic screenshot poses: `?shot=cover|title|drop|runway&seed=7`
(same seed, same frame). Procedural WebAudio engine, splash and chimes;
canvas 2.5D, no external assets.
