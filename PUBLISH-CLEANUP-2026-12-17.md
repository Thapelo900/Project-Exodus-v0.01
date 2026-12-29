# Project Exodus v0.01 publishing cleanup | 17 December 2026

Bay's message date is unconfirmed. These notes cover the two documented cleanup passes.

| Publish list at cleanup | Files | Bytes |
| --- | ---: | ---: |
| Earlier rules | 571 | 541,494,577 |
| Overnight cleanup | 371 | 298,720,592 |
| Latest cleanup | 352 | 281,993,444 |

The two passes excluded 219 files totaling 259,501,133 bytes (47.9%). Originals remain local.

- Overnight we excluded recovery folders, design references, a redundant preview build, development files, superseded exports, older rank artwork and redundant badge images.
- The latest pass saved another 16,727,148 bytes. We excluded 12 apparently unused models, four WAV files and three UI images. Standalone Arena, Docks, OutPost, Plant and Ruins models stay local. The scene still loads ExodusWorld.glb. We kept FPS weapons because their paths are built at runtime.
- We updated .dclignore and regenerated .publish-list.json. The latest pass left gameplay code and main.crdt unchanged.
- A later audit measured 273,725,273 bytes across 352 files against 533,223,339 bytes with earlier rules. Both totals changed. The additional decrease is unexplained and excluded from the savings above.
- Both audits reported no missing required paths. Duplicate UI glows, shooting emotes and thumbnail content remain under referenced paths (709,986 extra bytes by file size).
- Sizes are sums of listed files. Creator Hub preview and live publishing remain unverified.
