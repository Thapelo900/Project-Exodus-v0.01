# Project Exodus | Onyx FPS collection

Each file contains a complete camera-relative character fragment with an integrated sci-fi prop. The three files use the same material atlas, hand proportions and animation names. No environment, full body, crosshair, HUD, light or camera is embedded.

| Asset | Triangles | Joints | Materials |
| --- | ---: | ---: | ---: |
| FPS_Rifle.glb | 28,724 | 14 | 1 |
| FPS_Pistol.glb | 19,356 | 14 | 1 |
| FPS_Shotgun.glb | 26,276 | 13 | 1 |

Each mesh uses embedded 512 x 512 base colour, metallic/roughness and emissive maps. The surfaces are procedurally baked. The finger groups are posed for the camera and have one joint per articulated digit chain. The thumb is part of the palm. These rigs are intended for the supplied clips.

## Viewing

Import one GLB at a time in Blender. Use Material Preview or Rendered mode. Select the armature and choose a clip in the Action Editor. The supplied PNGs are transparent renders with studio lighting. The scene's lighting and camera field of view will affect the result.

In the SDK7 scene, enter first person outside the Outpost. Selecting the current item again while idle or moving plays Inspection. The existing scope overlay follows the Aiming transition for items that support it. The controller only instantiates the selected model. The first switch may take longer while the client loads the file.

## Animation timing

Idle (3.6 s), Walking (0.76 s) and Sprinting (0.52 s) loop. Firing (0.075 s) leads into Recoil (0.18 s). Reloading (1.10 s), Inspection (2.30 s), Equip (0.32 s), Unequip (0.21 s), Aiming (0.22 s) and Empty (0.36 s) are single plays. The clips are stylized first-person gestures.

## Rebuilding

From the scene root, run `python scripts/build-fps.py` with NumPy and Pillow installed. Run `python scripts/test-fps.py` and `node scripts/test-fps-controller.cjs` for the asset and simulated controller tests. The controller test uses the project's TypeScript installation. Run Blender in background mode with `-P scripts/preview-fps.py` to refresh the three PNG previews. The SDK7 controller is already integrated in this scene. The included TypeScript is a reference copy and depends on the project's existing setup and UI event hooks.
