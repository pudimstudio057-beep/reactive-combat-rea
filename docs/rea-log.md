# REA log (observation → hypothesis → implementation)

## 1. Local artifact (metadata only, no extraction)
- Path inspected: `C:\Users\pudim\Downloads\Clair.Obscur.Expedition.33.Deluxe.Edition-InsaneRamZes`
- Top-level: `Expedition33_Steam.exe` (~0.66 MB stub), `Expedition33_Steam.rne`, `Sandfall/` (Binaries/Content/Plugins), `Engine/`, manifest files (`Manifest_UFSFiles_Win64.txt` ~31 MB) — confirms Unreal Engine 5 packaging (pak/manifest layout). 
- Evidence type: file layout only. No binaries/assets copied or disassembled here.

## 2. Mechanic model (from public gameplay behavior)
- Hybrid: turn selection (JRPG) + real-time defense (action) — "reactive turn-based".
- Defensive verbs: **Parry** (high risk/reward, tight timing, negates + counters + resource gain) and **Dodge** (safer, wider timing, negates).
- Offensive QTE: timed confirm during attack animation increases output.
- Resource: AP fuels skills; gained by basic/parry.

## 3. Prototype decisions
- Single hero vs single enemy to isolate the reactive loop.
- Explicit state machine: `PLAYER_TURN -> PLAYER_QTE -> ENEMY_WINDUP (reaction window) -> RESOLVE -> ...`
- Windows: dodge 420ms, parry 180ms (tunable). Communicated via shrinking bar + impact marker.
- Damage formula (simple): `base * qteMult * (parry?0:1) - (dodge?0.5:1)`; parry grants +1 AP and counter hit.
- No external assets; canvas + CSS only.

## 4. What to validate next
- Multi-hit enemy strings (sequential parry windows).
- Party members & turn order.
- Gradient/aimed free-aim attacks.
- Status effects and break/stagger tuning.
