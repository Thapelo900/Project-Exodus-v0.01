# Project Exodus — Game Design Document

**Studio:** NoNameStudios  
**Release target:** Alpha v0.01 — gameplay overhaul  
**Platform:** Decentraland SDK 7, desktop and mobile (Mac compatibility target)  
**Status:** Alpha v0.01. The SDK build and type check pass. Live multiplayer, mobile and macOS validation remain open.

## 1. Vision and player promise
A persistent, post-apocalyptic survival experience in Decentraland. Players deploy from a protected Outpost, explore a connected island, battle mutants and drones, collect supplies and memory/data fragments, earn badges, advance through military ranks, and cooperate or compete with other survivors. Preserve the existing narrative and environmental storytelling rather than replacing them.

## 2. World and narrative
A 30×30-parcel island world with Outpost (west), Plant (south), Docks (east), Arena (north), Exodus City, Ruins, Scavenger Camp and Beach. The Outpost is a noncombat hub and the point of entry to mission, badge, gear/storage, trader and squad systems. Story text and cinematic already in the project remain canonical pending a narrative content audit.

## 3. First session and mission loop

After the welcome screen, choose Co-op Survival or PvP Combat and select Enter Exodus. Press F to skip the intro cinematic. At the protected Outpost, speak with the Exodus Soldier Guide and open the mission terminal.

**Mission 001 — First Outpost Discovery.** Track the first Memory Pack and Data RAM, follow the bridge sign to the right and leave the Outpost. Check the map against nearby landmarks, gather supplies and recover both archives. Use the mission panel to check progress and choose the next assignment. The safe hub gives returning players a place to regroup, manage gear and invite others.

The terminal presents 100 mission briefs. The server currently uses three destination objectives (`reach-city`, `reach-arena` and `reach-docks`). The briefs reuse these routes. Story collection spans ten Memory Packs and fourteen Data RAMs. After the first Memory Pack, five mission completions mark each new unlock opportunity. Players can revisit missed archives on later runs.

## 4. Modes and cameras

**Co-op Survival** lets one player start immediately. Others can join to share objectives and fight mutants and drones. A squad can split supply collection and regroup at the next landmark. If the server is unavailable, local solo play cannot verify shared progress.

**PvP Combat** adds other players as opponents outside the Outpost. Safe-zone protection gives both modes a common starting point. Check camera transitions in both first and third person on desktop and mobile.

## 5. Combat and controls
Three primary weapons: Rifle (1), Pistol (2), Shotgun (3). Desktop: left click fire; E interact/reload; F build. Differentiate damage, fire rate, spread, magazine size and range using the existing config. Prevent shooting during reload and when ammunition is empty; ensure hit confirmation and network authority. Co-op should not inflict friendly fire. Maintain PvP separation and Outpost safe-zone rules. Enemy families: Drones, Mutants, King Mutant; include patrol, detect, pursue, attack, disengage and return states. Balance by player count, equipment and difficulty.

### First-person presentation

The rifle, pistol and shotgun use separate animated models with matching black gloves, gunmetal forearms and red lighting. Each model has eleven clips covering movement, firing, recoil, reload, inspection, equip, unequip, aiming and an empty magazine. The sleeves stay anchored at the bottom of the view while the weapon moves. The inventory and selected weapon panels use matching weapon artwork.

## 6. Survival and inventory
Health, shield, stamina, hunger and thirst are distinct systems. Approved direction: **unlimited inventory capacity** (not infinite ammunition or free supplies), balanced difficulty, moderate energy/stamina adjustments. Inventory should stack and scroll without truncation, preserve item quantities and validate transactions. Stamina drains during sprint and recovers while resting; water can restore stamina. Avoid survival drain that interrupts social or onboarding time in the Outpost.

## 7. Progression and reasons to return

Operations give a player a short goal, a squad a weekly target and both a longer rank progression. Players can also pursue 30 badges and fill gaps in their archive collection.

| Reset (UTC) | Objectives and rank points | Completion bonus |
| --- | --- | --- |
| Daily at midnight | 10 mutants (20), 5 drones (15), 3 pickups (25) | 50 RP |
| Monday at midnight | 3 kings (100), 100 kills (80), 5 squad completions (60), 15 supplies (75), 10 missions (50) | 200 RP |

| Rank | RP | Rank | RP |
| --- | ---: | --- | ---: |
| Recruit | 0 | Captain | 36,000 |
| Private | 2,700 | Major | 55,000 |
| Corporal | 6,000 | Colonel | 80,000 |
| Sergeant | 12,000 | General | 110,000 |
| Lieutenant | 22,000 | Commander | 150,000 |

## 8. Social play and persistence

Use native Decentraland chat to agree on a route. The squad leader invites players into a group of two to four. Members can leave and leadership can change. A returning group can work toward five weekly squad completions while individual players advance daily goals. Players can review badges, listings and requests at the trader.

Verified online wallets restore a combined campaign, inventory, equipment and operations record through the room server. On first use the server imports existing loadout and operations records from Decentraland storage. The dedicated Project Exodus Worker stores the active record in SQLite. Offline solo and guests do not submit ranked progress. Health and active encounters reset with the round.

Open Operations and choose Global Leaderboard to see the top ten and your own statistics. Rank points determine placement, with lifetime kills and mission completions as tie breakers. Live multi-device verification remains pending scene publication.

## 9. HUD, UX and accessibility
Approved image-front HUDs with transparent runtime-data windows, including Badge, Mission, Gear/Storage, Trader, Daily/Weekly Operations, Soldier Ranks, Soldier Loadout and Squad Operations. No overlapping labels, duplicate selected tabs or opaque rectangles behind dynamic data. Show clear weapon/ammo, health, shield, stamina, objectives, minimap and interaction prompts. Support mobile landscape and keyboard/controller-safe focus as available.

## 10. Technical architecture
Client modules in `src/client`, authoritative multiplayer in `src/server`, shared rules/messages/schemas in `src/shared`. Scene metadata `scene.json`, editable composition under `assets/scene`, images under `Images`, models/audio under `assets`. Use `npm ci` with `package-lock.json` and build the `bin/exodus.js` entry specified by `scene.json`. Keep image path capitalization consistent on case-sensitive file systems.

## 11. Performance and Mac compatibility
Budget draw calls, triangle counts, texture sizes and simultaneously active AI. Prefer pooled effects, capped enemies, spatial culling and controlled update frequencies. Audit filename casing, path separators, filesystem assumptions, keyboard modifiers and high-DPI rendering on macOS. Validate WebGL/browser and Decentraland client behavior separately; actual Mac runtime verification remains required.

### Publishing and asset checks

The scene uses a combined world model. The publish rules exclude older standalone exports, retired HUD variants, recovery folders and the alternate preview bundle. Run `node scripts/audit-publish.cjs` after building to check the current package size, badge states, map arrows, rank icons and terminal models. See [build status](BUILD_STATUS.md) for test coverage.

## 12. Alpha acceptance criteria
1. Project compiles and validates with installed SDK dependencies.
2. Spawn and onboarding work without stuck initialization.
3. FFP/TTP aiming, weapons, reload and movement are visually consistent.
4. No combat, building or enemy damage inside the protected Outpost.
5. Enemy AI recovers from unreachable targets and respects navigation/collisions.
6. Pickups cannot duplicate or lose inventory quantities.
7. Stamina drains and restores consistently, without negative values.
8. Inventory supports unlimited item stacks without UI clipping.
9. All five trader tabs select independently and badge images stay centered.
10. Multiplayer, solo fallback, desktop, Mac and mobile have documented manual test results.
11. No missing assets, especially on case-sensitive Mac filesystems.
12. Check the publish list against runtime references and exclude backups and obsolete exports.

## 13. Release verification

Run the SDK build, TypeScript check and launch, HUD and world regression tests after changes. On a fresh client, check the welcome screen, both mode cards, cinematic skip, full-height spawn, guide interaction and the first two archives. Repeat with a second client joining mid-mission. Check leadership transfer, simultaneous pickups, reconnects and the weekly reset. Record device, build, frame rate and any failures before release.
