# Reactive Combat REA — Clair Obscur: Expedition 33 (combat study)

This repository is a **RE (reverse-engineering-inspired) analysis + original prototype** focused on recreating the *feel* of Clair Obscur: Expedition 33's combat: **turn-based commands with real-time defensive/reactive inputs**.

> Scope note: this repo contains **original code and notes only**. No game assets, binaries, or copyrighted content are included. The analysis is based on publicly observable gameplay descriptions and local file-layout inspection of a copy the author owns.

## Target (local reference)
- Reference title: *Clair Obscur: Expedition 33* (Unreal Engine 5, Windows build)
- Observed layout (metadata only): `Expedition33_Steam.exe`, `Sandfall/Content/Paks` (UE5 pak structure), `Engine/` — consistent with a UE5 shipping build.

## Combat mechanics to reproduce (design extraction)

| Mechanic | Observed/known behavior | Prototype mapping |
|---|---|---|
| Turn-based core | Party/enemies take turns choosing actions (Attack, Skill, Item, Flee). | `BattleState` with `PLAYER_TURN` / `ENEMY_TURN` phases. |
| Real-time defense | On enemy attack, player can **Dodge** or **Parry** with timing. | Timed input window; Dodge = wider window, no counter; Parry = tight window, negates damage + grants AP/counter. |
| QTE attack boosts | Attack/skill inputs have timed prompts to increase damage. | "Aim/strike" timing bar on player attack; multiplier on hit. |
| Action Points (AP) | Skills cost AP; basic actions/parries build resource. | `ap` pool, costs per skill, +AP on parry/basic. |
| Telegraphs | Enemy attacks are signaled so reactions are readable. | Wind-up animation + on-screen cue before impact frame. |
| Stagger/break (light) | Sustained pressure rewards openings. | "Break" meter fills on parry/counter; stunned enemy skips/weakens turn. |

## Prototype
A small web prototype lives in [`/game`](./game/index.html). Open `game/index.html` in a browser.

Controls:
- **1 / 2 / 3**: Basic Attack / Skill (costs AP) / Heal
- **SPACE** (during enemy wind-up): **Parry** (tight window)
- **SHIFT** (during enemy wind-up): **Dodge** (wider window)
- **SPACE** (during your attack cue): **QTE boost**

## REA-style evidence log
See [`docs/rea-log.md`](./docs/rea-log.md) for the observation → hypothesis → implementation mapping.

## Legal
This is an original, clean-room-inspired mechanics study for educational purposes. It is not affiliated with Sandfall Interactive or Kepler Interactive. Do not add game assets or binaries to this repository.
