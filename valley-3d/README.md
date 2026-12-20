# Valley Net 3D

Valley is a skinned waist-up game character with separate anatomy, facial shapes, salon-length blonde hair, red irises, a headset, a white collar, and casual and business wardrobes. The ZIP includes the hero GLB, unpacked glTF, two lighter glTF exports, the packed Blender source, Babylon.js, textures, and browser QA.

## Run the proof

Extract the ZIP and open a terminal in the directory containing `index.html`. Run:

```sh
python -m http.server 8193 --bind 127.0.0.1 --directory .
```

Open [the local viewer](http://127.0.0.1:8193/index.html). The shipped Babylon.js 8.56.2 and glTF loader are local. The browser needs WebGL and no build step. The first load reads the whole hero GLB.

- Drag to orbit, scroll or pinch to zoom, and right-drag to pan. Use the Camera menu to inspect each side. The Hand preset pauses in a wave. Turntable orbits continuously when motion is enabled.
- **Motion** plays the baked gestures and range tests. The slider pauses and seeks in seconds.
- **Face** selects expressions, phonemes, and speech amplitude. Look at pointer drives the head and eyes. Expand **Morph sliders** for independent target tests.
- **Stage** changes backdrops, lighting, render resolution, and the wireframe and skeleton overlays. The page observes the browser’s reduced-motion preference at startup and pauses when hidden.
- **Diagnostics** shows the current clip, active morphs, triangles, estimated main-pass draw calls, estimated mipmapped RGBA8 texture residency, and live FPS. Texture residency includes both loaded outfits and driver overhead can differ.
- [LOD1](http://127.0.0.1:8193/index.html?lod=1) and [LOD2](http://127.0.0.1:8193/index.html?lod=2) load shared PNGs and lower polygon counts. Combine LOD2 with **Stage → Quality → Low** on software renderers. Geometry LOD is selected on load.

## Controller API

Load `vendor/babylon.js` and `vendor/babylonjs.loaders.min.js` in your HTML. Use a right-handed scene and keep the asset and its required resources on the same static server.

```js
import { ValleyPuppet } from "./valley-puppet.js";

scene.useRightHandedSystem = true;
const valley = await ValleyPuppet.create(scene, "./valley-3d.glb");
valley.setOutfit("casual");
valley.setExpression("warm-smile", 0.8);
valley.setGesture("wave", { duration: 0.32 });
valley.setTalking(0.65);
valley.setViseme("ah", 0.7);
valley.lookAt(new BABYLON.Vector3(0.2, 1.45, 2.0));
valley.setHandTarget("right", new BABYLON.Vector3(-0.25, 1.25, 0.20), {
  pole: new BABYLON.Vector3(-0.4, 1.0, 0.03),
  duration: 0.7,
});
valley.setReducedMotion(false);
// valley.seek(0.8) pauses at a precise clip time.
// valley.setHandTarget("right", null) clears the IK override.
// valley.dispose() releases the character's Babylon resources and listeners.
```

`setGesture` takes the clip names in [manifest.json](manifest.json). Its duration is the blend time from the current clip. `setMorph(name, 0..1)` applies an explicit influence and `setMorph(name, null)` clears it. `setViseme` takes one of `rest closed fv sz slight eh ah ee oh oo tongue`. `setTalking` takes an amplitude from 0 to 1. For phoneme timing, call `setViseme` from your own speech events and clear with `setViseme("rest", 0)`. `pause(false)` resumes playback. `stats()` returns the data shown in Diagnostics.

The track names are shared across Blender NLA, glTF, and Babylon. Idle and talking loop. Other clips are staged as return-to-idle takes. All clips are baked at 30 fps and use in-place root motion. Only the idle NLA track is active in the saved Blender file. Enable one named track at a time while editing, including the corresponding facial track when present.

## Geometry and material conventions

Meters throughout. Blender uses `+Z` up and `-Y` forward. The glTF orientation is `+Y` up and `+Z` forward. The root is at virtual ground and the modeled crop ends at the upper thighs. A matching set of thigh attachment bones is present at the crop. The character uses four or fewer normalized skin influences per vertex. Outfit mesh names begin with `casual__` or `business__`. A generic glTF viewer can show both wardrobes at once. Use the Babylon selector or disable one prefix in your integration.

| Set | Maps and implementation |
| --- | --- |
| Skin | 2048² custom sRGB albedo with freckles and nipple detail omitted. Linear pore normal and ORM with local skin variation. Warm studio fill approximates soft skin response. No baked blush decal. |
| Fishnet | Tileable 512² base color with masked alpha, linear cylindrical-thread normal, linear roughness, and linear contact AO. Separate alpha, roughness and AO PNGs are included. The authored repeat is 1 cm per tile axis. Mesh UVs use the source anatomy atlas scaled 66×, so the on-model repeat varies with regional UV density and pose. Cuffs and neckline use closed edge geometry. |
| Knit and suiting | 1024² sRGB albedo, normal and ORM. Smooth and ribbed looks use the same knit map with different normal strengths. Jacket, lapels, waistband and tank have modeled thickness. |
| Hair | 1024² root-to-tip sRGB, directional normal and roughness. Sculpted scalp base and closed tapered locks with bone weights. The locks use repeated strip UVs plus mesh geometry for the silhouette. |
| Collar and headset | 1024² sRGB and linear normal/ORM. Nickel hardware uses material metalness. Foam, pads, status ring and mic use distinct shading. |
| Eyes, mouth and details | Spherical sclera and a curved emissive iris insert. Upper/lower enamel and tongue sit inside a dark oral cavity. Heart tattoo is mapped as skin-weighted overlay geometry. The separate nail shells follow their distal finger bones. |

Normal maps use glTF tangent-space `+Y`. ORM stores AO in red, roughness in green, and metalness in blue. Only the metal hardware uses a metallic factor. The face, back of the head and torso use the supplied body UV0 with 18-pixel skin bake padding. Garments use repeated projected UVs and the fishnet shares anatomy UVs. Thin eye, lash and fringe surfaces show up in the wireframe and close-ups.

## Build and verify

The Blender 5.1.2 Python wheel on Python 3.13 was used for the delivered build. In a development environment with Python 3.13, Node.js and a local Chromium:

```sh
python -m pip install bpy==5.1.2 numpy==2.5.5 scipy==1.18.1 pillow==13.0.0 websocket-client==1.9.2
python source/build.py
npm install --prefix .tools @gltf-transform/core@4.2.1 @gltf-transform/functions@4.2.1 meshoptimizer@0.24.0 gltf-validator@2.0.0-dev.3.10
node source/lods.mjs .tools
node source/validate.mjs .tools
python source/browser_qc.py --chrome /absolute/path/to/chrome
python source/qc_sheets.py
python source/package.py
```

`source/build.py` also runs under standalone Blender with `blender -b -t 4 -P source/build.py --` when Pillow and SciPy are installed in its Python environment. `--reuse-textures` reuses the generated PNG maps. The Blender file itself has packed maps. Rebuilding requires the included MakeHuman asset data in `source/base`.

See [VALIDATION.md](VALIDATION.md) for checks, measured performance and visual limits. [FILE-TREE.txt](FILE-TREE.txt) lists every delivered file with its exact byte size. [SOURCE-NOTES.md](SOURCE-NOTES.md) records the identity choices and reference access.
