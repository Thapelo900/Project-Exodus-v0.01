# Project Exodus cloud saves

The room for `projectexodus.dcl.eth` uses the dedicated [project-exodus-save Worker](https://project-exodus-save.hq-standings.workers.dev/health). Deployment uses Cloudflare MCP with main module `worker.mjs`, compatibility date 2025-10-01, binding SAVES and class ExodusSaves. Migration v1 created a SQLite namespace. Keep this namespace, class, object name and both secret bindings on upgrades. Never replay the initial migration or copy secrets from another project.

## Player data

The server matches the room sender to a non-guest engine identity. Only server requests carry the SAVE_KEY bearer credential. The server reads it from PROJECT_EXODUS_SAVE_KEY. ADMIN_KEY is separate and stays outside Decentraland. The Worker has no public score submission endpoint. Rankings are derived from the same row as the save. The top ten show abbreviated addresses. RP, lifetime kills and completed missions determine placement.

An authenticated first read at revision zero imports project-exodus-loadout and project-exodus-operations-v1 from Storage.player. Existing legacy keys remain intact. A reset leaves a positive revision so old data cannot be reimported automatically. A failed read blocks the online join. Guest and offline progress are temporary. For local preview, use a separate test environment. Never point local test users at the production credential.

Important events enqueue snapshots. Every ten seconds the server checks for changed state. Writes are serialized per wallet with a revision check and exact retry after lost acknowledgement. If concurrent sessions diverge, the first successful write wins and the other player must rejoin. Unsaved changes from conflicting sessions are not merged. The Decentraland key project-exodus-outbox-v1 journals the in-flight snapshot before transmission for replay at the same revision. An abrupt crash may lose changes still in memory, especially when both services are unreachable.

## Administration on the deploying Windows account

Run PowerShell from the scene folder. Replace the sample address with the intended player's wallet. Use inspection first and read the current revision, versions and history.

```powershell
$wallet = '0x0000000000000000000000000000000000000000'
$admin = '.\tools\project-exodus-save\admin.ps1'
& $admin inspect $wallet
& $admin restore $wallet -Source 12 -Reason 'Recover confirmed loss'
& $admin reset $wallet -Reason 'Player requested a fresh start'
```

Run one change at a time while the player is offline. Verify the wallet and backup revision, then type the exact confirmation shown. A change to the active revision invalidates the confirmation. Inspect again after the change. The Worker retains up to twenty recent revisions plus protected pre-admin snapshots. The audit records the action, wallet, source revision, resulting revision, reason and time. Access is by possession of the separate admin credential. The history identifies the shared administrator role, not individual operators.

Both credentials are protected by Windows DPAPI for this account under LocalAppData in project-exodus-SAVE_KEY.dpapi and project-exodus-ADMIN_KEY.dpapi. To rebind the room credential after rotation run `./tools/project-exodus-save/connect.ps1` with the authorized wallet. This sets only the server variable. Do not share the signing page or store either credential in the scene.

## Regression checks

From the scene root run `npm run build`, then `node tools/project-exodus-save/test.mjs` with Node supporting node:sqlite. The tests use an in-memory SQLite adapter, mocked SDK services and the compiled server code. Production smoke checks use health, leaderboard and admin inspection only.

After an approved scene deployment, use two devices with the same verified wallet to confirm inventory, mission, operations and rank restoration. Check a simultaneous change on both devices, reconnect the stale device and verify one claim. Test a different wallet and a guest separately. No scene deployment is part of the storage setup.
