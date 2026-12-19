# STORMPOST

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/hlm428/flight-game-20261219/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/hlm428/flight-game-20261219/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

Submitted to the [make.fun Best Flight Game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).


**6 crates · 9 islands · 1 tank** — ride 3 altitude wind layers, thread sky rings for fuel, and touch down softly on island runways before the advancing storm wall swallows the route.

Built for the [make.fun Best Flight Game Bounty](https://make.fun/bounties/best-flight-game-20261219-1200).

## How to Play

- **Deliver 6 crates across 9 named islands** to win (`DELIVERED 6/6`). You can skip up to 3 islands to manage fuel and stay ahead of the storm.
- **Ride 3 Altitude Wind Layers**:
  - **LOW CALM** (`0–1000 ft`): Calm air for lining up clean landings on island runways.
  - **MID TAILWIND +40** (`1000–2000 ft`): `+40 kt` tailwind push with fuel-efficient cruise burn.
  - **HIGH SHEAR** (`2000–3000 ft`): Blistering speed boost, heavier fuel burn, and violent turbulence that shakes the plane.
- **Manage 1 Fuel Tank**: Watch the fuel vessel in the HUD drain as you fly. Thread glowing sky rings to refill `+12` fuel and score points. If fuel hits `0`, your engine cuts out into glide mode — you can still land safely, but touching down too fast or ditching in the sea crashes the plane.
- **Land Gently to Deliver**: Slow down (`SPD` under `126 kt`) with a gentle descent rate over an island's runway/crate pad. Your landing gear deploys automatically on approach. After delivering a crate, pitch up with throttle to take off for the next island.
- **Outrun the Storm Wall**: A massive storm front accelerates from the left. If it catches your plane (`THE WALL GOT YOU`), the run ends.

## Controls

| Action | Input |
| --- | --- |
| Pitch Up / Climb | `W`, `ArrowUp`, `Space`, or **Hold Mouse Button** |
| Pitch Down / Dive | `S` or `ArrowDown` |
| Increase Throttle | `D` or `ArrowRight` |
| Decrease Throttle | `A` or `ArrowLeft` |
| Start / Play Again | `Enter` or click **PLAY** / **FLY AGAIN** |
| Pause / Resume | `P` |
| Restart Run | `R` |

## Run Locally & Test

No build step, no external assets, and no network requests:

```bash
# Run automated physics & game-logic tests
node tests.mjs

# Serve the static game locally
python3 -m http.server 8080 --directory game
# Open http://localhost:8080/
```

Deterministic screenshot scenes are available via URL parameters:
- `/?shot=cover&seed=20261219`
- `/?shot=title&seed=20261219`
- `/?shot=landing&seed=20261219`
- `/?shot=winloss&seed=20261219`
