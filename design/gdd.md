# Project Exodus — Game Design Document

**Studio** · NoNameStudios

**Version** · v1 — Enter Exodus

**World** · projectexodus.dcl.eth · Decentraland SDK 7 · Desktop and mobile

**Baseline** · [Creator Hub game revision 73905ff](https://github.com/Thapelo900/Project-Exodus-v0.01/commit/73905ff52ade528697fa3b7989b499c9954b9f23)

This document describes the v1 build in source control. Publication and live device sign-off remain separate release steps.

## 1. Vision and player promise

Project Exodus is a survival shooter set in a ruined island city. Players leave a protected Outpost with limited ammunition, recover records of the Blackout and bring supplies back to build a foothold. A trip across a bridge creates a choice. Go straight for the mission, search furnished buildings for a better weapon, or spend fuel to reach another district before the next fight.

The core loop is **prepare → deploy → scavenge → fight → recover → regroup**. Solo players can start without waiting. Squads can divide the search, share a route and regroup at a landmark. PvP adds the risk of meeting another armed player outside the safe zone.

## 2. World and narrative

The 30 × 30 parcel world spans 480 × 480 metres. Night lighting, damaged structures, fires, smoke and abandoned equipment connect the districts visually. The existing cinematic and archive pages carry the story. Memory Packs tell survivors’ stories. Data RAMs preserve the system records needed to understand what happened.

| District | Landmarks and purpose |
| --- | --- |
| Outpost | Protected arrival pad, Soldier Guide, computer workstations and mission planning. The player wears the Patrol uniform with their head visible. |
| Exodus City | Urban combat around the hospital, shops, offices and multi-storey interiors. Traffic and parked cars offer faster routes. |
| Arena | Enclosed combat space with multiple approaches, entrances and inward-facing spectator seating. |
| The Docks | Waterfront, warehouses and cargo cover. Check sightlines along the quays. |
| The Plant | Industrial structures and exposed approaches between bridge landings. |
| The Ruins | Broken structures and short sightlines that favour close encounters. |
| Scavenger Camp | Shelters, supplies and watch positions. Search interiors as well as the street. |
| The Beach | Coastal roads, palms and beach buildings. Use the shoreline to orient the squad. |

**Traversal.** Eight bridge crossings join the island road networks. Streets use continuous pavement, white lines, pedestrian crossings and signs. The Outpost fork feeds both streets into the bridge. Constrained ends use turning courts. Keep bridge mouths, stairs and entrances clear of obstacles. The minimap and full map should agree with the player's position, facing and destination.

**Base Island** names the construction area in build mode. The mission list uses the eight district names above. Keep construction instructions distinct from mission destinations.

## 3. First session and mission loop

1. Select Co-op Survival or PvP Combat. The chosen card stays highlighted until the player presses **Enter Exodus**. The intro can be skipped with F.
2. Arrive at the Outpost teleport pad. Speak to the Soldier Guide or select a workstation. The avatar approaches the chair and sits for terminal use.
3. Accept **001 — First Outpost Discovery**. Search east of the building for Memory Pack 01 and Data RAM 01. Walk into eligible pickups to collect them. Archive pickups show their loading HUD and story pages. Continue advances the story.
4. Follow the mission HUD, map and remaining enemy counters. The collection tracks ten Memory Packs and fourteen Data RAMs. Recover missed archives on later runs. Check the next assignment after completion.

The [mission generator](../src/shared/generatedMissions.ts) supplies 100 briefs across eight districts, using defend, eliminate, recover, recon, escort, sabotage, extract and hold themes. The active mission state determines completion. The standalone destination checks for City, Arena and Docks are separate from the generated campaign. A brief's title alone does not establish a unique scripted encounter.

### Elimination and recovery

The 3.5-second death camera identifies the attacker, gives a cause-specific survival tip and offers **Skip Death Cam**. Skipping opens the decision screen without choosing a restart.

| Decision | Expected result |
| --- | --- |
| Continue Mission | Respawn at the Outpost and preserve the current mission’s remaining enemies and recovered progress. |
| Start Mission Afresh | Restart the current assignment with a fresh enemy population and reset encounter state. |
| Return to Outpost | Leave the active fight and return to safety for mission selection. |
| Stay and Spectate | Keep watching without immediately respawning. |
| Complete a mission | Credit completion once, advance the assignment and replace the previous enemy population. |

The restart must release the death camera, restore mouse look when menus close and display the carried gun if the slot is occupied. A restart must not award a second starter kit.

## 4. Modes and cameras

| Play context | Rules |
| --- | --- |
| Solo | Start alone. Local fallback supports play during connection problems. It cannot certify online rankings. |
| Co-op Survival | Join a shared fight against mutants and drones. Coordinate routes and support other survivors. |
| PvP Combat | Other players become opponents outside the protected Outpost. Mission build-kit collection is disabled. |

All three use the same camera transitions.

| Player state | View |
| --- | --- |
| On foot at the Outpost, including after respawn | Third person. Show the avatar and equipped weapon angled downward. |
| On foot outside the Outpost | First person for walking, sprinting, aiming and firing. Show the weapon and gloved hands once the camera reaches the player. |
| Approaching and boarding a vehicle | Third person so the player can see the door and boarding sequence. |
| Driving or colliding while seated | Third-person chase camera with mouse orbit. The driver remains seated. |
| Successful vehicle exit | Use the exit location. Outpost returns to third person. Combat areas return to FPS. A blocked exit keeps the driving camera. |

The cinematic and death camera temporarily own the view. Their cleanup must release control before normal play resumes.

## 5. Combat and controls

**Desktop controls** · 1–3 select weapon slots, left click fires, E reloads or interacts, Shift sprints and F places a selected build piece. Keys 4–8 activate the bomb, medkit, water, shield cell and life credit respectively. Mobile players use touch controls.

### Eight weapons, three slots

A new inventory gets the Pulse Rifle, Rail Pistol and Scattergun with one loaded magazine each and no spare ammunition. Reconnecting does not refill them. Values below are base tuning from [weapon configuration](../src/shared/config.ts) and [arsenal rules](../src/shared/arsenal.ts), before hit location or other modifiers.

| Weapon | Acquisition | Magazine | Damage | Range (m) | Shot interval (ms) |
| --- | --- | ---: | ---: | ---: | ---: |
| Pulse Rifle | Starter 1 or pickup | 30 | 22 | 70 | 190 |
| Rail Pistol | Starter 2 or pickup | 12 | 34 | 50 | 430 |
| Scattergun | Starter 3 or pickup | 8 | 48 | 18 | 850 |
| Viper SMG | Pickup | 36 | 14 | 45 | 100 |
| Spectre | Pickup | 5 | 96 | 155 | 1,150 |
| Nova Auto | Pickup | 10 | 37 | 24 | 330 |
| Talon | Pickup | 9 | 58 | 65 | 530 |
| Arc Rifle | Pickup | 24 | 32 | 88 | 220 |

Walk over a gun to fill an empty slot or replace a weapon with **zero loaded and zero reserve rounds**. The selected eligible slot takes priority. A duplicate cannot replace a loaded copy. Three deliberate dry-fire attempts discard an exhausted gun. If reserve ammo remains, reload instead. Pickup labels identify the matching weapon.

### Feedback and enemies

In Co-op, each accepted shot broadcasts the weapon identity and firing position. Other players in the same match hear that weapon’s shot, louder nearby and quieter across the islands. The shooter hears immediate local feedback once. Offline solo does not play network shots.

The world model follows the right hand. The FPS view uses separate animated hands, recoil, muzzle flash, ejected cases, weapon audio and projectile effects. Quickbar and ammo panels use corresponding gun artwork. Impacts show where the shot landed. Enemy health bars follow damage and clear on death.

- **Mutants** pursue, climb low obstacles and attack at close range. Use cover and sidestep the wind-up.
- **Drones** attack from above. Damage produces smoke and electrical sparks. Destroyed drones fall and explode on impact.
- **King Mutants** telegraph jump landings on the ground. Leave the marked area before impact, dodge charges sideways and use recovery windows to fire.

## 6. Survival and inventory

Health, shield, stamina, hunger and thirst are separate resources. Sprint costs stamina. Rest and water support recovery. The inventory design allows stacked supplies and scrolling. Weapon capacity remains three slots. Eligible items collect automatically by proximity, with a tighter vertical check indoors to prevent collecting through floors.

### Scavenging and transport

The [supply layout](../src/shared/roomLoot.ts) combines indoor caches, outdoor drops, 33 additional roadside gun-and-ammo pairs and 14 petrol caches. Gun models are enlarged for readability. Names appear within 32 metres at a similar elevation. Some tall buildings reward searching upper floors.

Select a parked or traffic vehicle. The avatar walks to the driver’s door. During an NPC takeover the door opens before the driver steps out. The player boards and the door closes. Taxi, Rover and Courier traffic use the same controls.

- **Four seats per vehicle.** The first player to claim the car drives. Once the driver is seated, up to three more players can click the vehicle to ride. Passengers can orbit the camera and exit independently. Only the driver controls movement and spends petrol. A full car rejects further boarding. If the driver leaves or disconnects, the server releases the passengers.
- W/S drive and reverse, A/D steer, E exits. Mobile has steering, reverse, gas and exit controls.
- Petrol is measured in metres of travel. A can adds 200 m up to 600 m. At zero, exit and collect petrol. Jetpack gas is a separate resource.
- Driving over a ground enemy outside the safe zone is lethal, including to a King Mutant. Elevated enemies outside the vehicle’s hit volume are excluded. Faster collisions can damage eligible structures.
- The driving HUD shows speed, fuel range, low-fuel warning and the exit action. Crashing stops the vehicle without automatically ejecting the player.

### Building and Research I

Collect up to **six distinct build kits per active non-PvP mission**. Claimed kit IDs prevent duplicate grants. Banked materials are part of progression. Walls, ramps and floor platforms support multi-level construction, with future, standard and damaged design options.

Place a ground-level platform on Base Island to unlock **Research I**. This permits furniture and a workshop desk in the construction area. Stand within four metres of the desk with an equipped gun and ten materials to forge the weapon upgrade. Stored materials and research are separate from the lifetime of placed structures.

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

The in-game version label reads **v1**. The vehicle panel and death camera share the red-lit steel frame. Speed and petrol use separate gauges. The death panel pairs a skull and attacker name with a readable hint, remaining-time bar and framed skip action. Keep touch targets separate from the minimap and chat.

Use illustrated panels with clear spaces for live data in Badge, Mission, Gear/Storage, Trader, Daily/Weekly Operations, Soldier Ranks, Soldier Loadout and Squad Operations. No overlapping labels, duplicate selected tabs or opaque rectangles behind dynamic data. Show clear weapon/ammo, health, shield, stamina, objectives, minimap and interaction prompts. Support mobile landscape and keyboard/controller-safe focus as available.

## 10. Technical architecture
Client modules in `src/client`, authoritative multiplayer in `src/server`, shared rules/messages/schemas in `src/shared`. Scene metadata `scene.json`, editable composition under `assets/scene`, images under `Images`, models/audio under `assets`. Use `npm ci` with `package-lock.json` and build the `bin/exodus.js` entry specified by `scene.json`. Keep image path capitalization consistent on case-sensitive file systems.

## 11. Performance and Mac compatibility
Budget draw calls, triangle counts, texture sizes and simultaneously active AI. Prefer pooled effects, capped enemies, spatial culling and controlled update frequencies. Audit filename casing, path separators, filesystem assumptions, keyboard modifiers and high-DPI rendering on macOS. Validate WebGL/browser and Decentraland client behavior separately; actual Mac runtime verification remains required.

### Publishing and asset checks

The scene uses a combined world model. The publish rules exclude older standalone exports, retired HUD variants, recovery folders and the alternate preview bundle. Run `node scripts/audit-publish.cjs` after building to check the current package size, badge states, map arrows, rank icons and terminal models. The [earlier build report](BUILD_STATUS.md) is historical. Use the v1 checks below for this revision.

## 12. V1 acceptance criteria
1. Project compiles and validates with installed SDK dependencies.
2. Spawn and onboarding work without stuck initialization.
3. FPS aiming, third-person carry, reload and movement remain visually consistent.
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


### V1 verification matrix

| Check | Evidence or next action |
| --- | --- |
| Local build | SDK bundle and TypeScript check passed for the v1 baseline. |
| Camera and vehicles | Simulations cover Solo, Co-op and PvP, boarding, delayed camera feedback, crashes and exits. Verify actual mouse orbit and FPS restoration in Explorer. |
| Equipment | Automated checks cover eight hand attachments and recoil. Inspect palm alignment, muzzle direction, sprint and reload in motion. |
| Roads and pickups | World and traffic tests cover island networks, bridge landings and loot placement. Drive both directions across each bridge and inspect the Outpost fork for seams. |
| HUD and recovery | Replay tests exercise desktop and mobile panels, skip, respawn and reconnect. Test every elimination choice on a real client. |
| Persistence | Use a verified wallet on two devices. Confirm saved inventory, materials, research, archive progress and rankings after reconnect. Check the offline path separately. |

For repeatable checks, run `npm run build`, then run `node scripts/test-world.cjs`, `node scripts/test-traffic.cjs`, `node scripts/test-taxi-drive.cjs`, `node scripts/test-hand-grip.cjs` and `node scripts/test-replay.cjs`. Record Explorer version, device, mode, location and observed result for live checks.
