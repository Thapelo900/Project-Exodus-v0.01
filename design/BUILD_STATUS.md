# Alpha v0.01 validation

The SDK build and TypeScript check passed locally. Automated checks reached the mode menu and completed the cinematic. World checks covered spawn, bridge crossings and wall collisions. The HUD test checked two layout widths and the three first-person models.

Run these checks from the scene directory with dependencies installed.

```sh
npm run build
node scripts/test-launch.cjs
node scripts/test-world.cjs
node scripts/audit-publish.cjs
```

The publish audit uses the installed SDK file selector. It compares local file sizes before and after the cleanup rules, reports identical files and checks literal game asset references. Dynamic paths still need a visual check. The result depends on which local backups are present.

Before deploying, check a fresh Creator Hub launch, both modes, NPC interactions, archive pickup, rank artwork and the mobile HUD. Verify shared progression with two clients and repeat on macOS. Live multiplayer, device performance and reward persistence remain unverified.
