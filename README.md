# Project Exodus

Decentraland SDK 7 survival game by NoNameStudios. Choose Co-op Survival or PvP Combat, meet the guide at the Outpost and take a mission across the bridges.

- [Game design document](design/gdd.md)
- [Build and verification notes](design/BUILD_STATUS.md)
- [Cloud saves, leaderboard and admin recovery](tools/project-exodus-save/README.md)

## Local preview

Use a current Node.js 22 LTS installation and npm. From the scene root run these commands.

```sh
npm ci
npm run build
npm start
```

The scene loads `bin/exodus.js`. The SDK generates this file from `src/index.ts`. The client, server and shared gameplay rules live under `src`. Keep the casing of asset paths intact.

## Publishing

Run `node scripts/audit-publish.cjs` after building. The SDK applies `.dclignore` when preparing the scene. Recovery folders, development sources and retired exports stay outside the publish package. If you reuse an older export, remove its corresponding ignore rule and run the audit again.

