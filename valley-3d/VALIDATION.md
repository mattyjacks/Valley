# Valley Net validation

The [Khronos report](qc/khronos-validator.json) covers the hero GLB, unpacked hero and both LODs. The [Babylon report](qc/browser-report.json) contains measured results from Chromium WebGL2, including texture readiness, all morph deltas, corresponding skin and bone displacement, and deterministic seek. The proof screenshots show the shipped glTF assets in Babylon lighting.

| Acceptance item | Result | Evidence |
| --- | --- | --- |
| GLB loads with textures, rig, morphs and materials | Pass | [Khronos results](qc/khronos-validator.json) and [browser asset checks](qc/browser-report.json). |
| Real front, three-quarter, profiles, back and top | Pass | [Turntable](qc/turntable-sheet.png) and [wireframe](qc/wireframe.png). |
| Zero body billboards or flat scene stand-ins | Pass | [Wireframe](qc/wireframe.png) and [top](qc/top.png). Face, body, eyes, garments, hair locks and headset are spatial geometry. |
| Valley likeness, glowing red irises and zero freckles | Fail | [Face close-up](qc/face.png). The red irises and freckle-free skin match the brief. The current semi-realistic face differs from the stylized canonical portrait. |
| Blonde hair coverage and layers from all sides | Pass | [Top](qc/top.png), [back](qc/back.png) and [face](qc/face.png). The center-part scalp transition remains more abrupt than the canonical portrait. |
| Headset and microphone placement and head follow | Pass | [Face](qc/face.png), [profile](qc/profile.png) and [head range](qc/rom-head-turn.png). Both cups and the mic move with the rig. |
| White collar in both wardrobes with zero clipping | Fail | [Casual close-up](qc/torso.png), [business](qc/business.png), and [head range](qc/rom-head-tilt.png). Both have the buckled collar. Some collar-to-neck clearance is tight during turns. |
| Skin pores, color, roughness, clean chest | Pass | [Face](qc/face.png), [texture sheet](qc/texture-sheet.png) and [torso](qc/torso.png). The modeled chest and garments omit nipple detail. |
| Fishnet holes, scale, thread normals and clean alpha | Fail | [512 px](qc/fishnet-512.png), [1024 px](qc/fishnet-1024.png) and [torso](qc/torso.png). Holes, cylindrical normals and stable alpha testing are present. Diamond density changes across the UV islands and fine threads can alias. |
| Textured, thick tank, shorts waistband and business jacket | Pass | [Torso](qc/torso.png), [business](qc/business.png) and [texture sheet](qc/texture-sheet.png). Fabric relief is subtle in the studio preset. |
| Five digits, nails, knuckles and clean curl | Fail | [Palm](qc/hand.png), [nail side](qc/hand-dorsal.png), [thumbs up](qc/pose-thumbs-up.png) and [clasp](qc/pose-hands-clasped.png). Ten digits and their nail plates are modeled. Contact poses still need finger-by-finger correction. |
| Blink, wink, smile, laugh, jaw and all visemes deform cleanly | Fail | [Runtime morph probes](qc/browser-report.json), [wink](qc/face-wink.png), [smile](qc/face-smile.png) and [laugh](qc/pose-laugh.png). All targets drive the intended meshes, with rest as a zero-delta target. Some extreme expressions need eyelid and lip-contact cleanup. |
| Listed gestures play with smooth travel and convincing final contacts | Fail | [Gesture frames](qc/pose-sheet.png) and [browser deformation measurements](qc/browser-report.json). The animation groups play. Heart hands, crossed arms and clasped hands need manual contact work. |
| Elbow, shoulder, wrist, neck and jaw pass range of motion | Fail | [Arm range](qc/pose-arm-rom.png), [neck range](qc/pose-head-rom.png), and [jaw](qc/face-surprised.png). Rotation and deformation are visible, with remaining cleanup at shoulder and wrist in extremes. |
| Casual and business switch through the same rig | Pass | [Casual](qc/front.png), [business](qc/business.png) and the outfit counts in [browser report](qc/browser-report.json). |
| LOD1 and LOD2 exist and load | Pass | [LOD1](qc/lod-1.png), [LOD2](qc/lod-2.png) and [Khronos and browser results](qc/browser-report.json). |
| Counts, sizes, draw calls and measured FPS | Pass | [Manifest](manifest.json) and [browser diagnostics](qc/browser-report.json). Chromium's Windows SwiftShader renderer sampled 4.43 FPS for the hero at 1066 × 836 and 14.83 FPS for LOD2 at 448 × 448 in Low quality. Each wardrobe uses 26 character submissions per main pass. |
| Smooth playback on CPU-only Ubuntu | Not tested | The software-rendered Windows baseline provides a useful comparison. Actual Ubuntu performance remains unmeasured. |
| Manifest hashes match payload | Pass | Packaging recalculates SHA-256 from the ZIP entries and verifies the exact file sizes and ZIP CRC. |
| Local static server and run instructions | Pass | The [server report](qc/server-report.json) records the documented command and successful HTTP responses. The [browser report](qc/browser-report.json) records the same port for the final playback tests. |

The next character-art pass should focus on the eyelid and lip closure, then on hand-to-hand contact targets and corrective shapes around the wrist and shoulder. The renderer uses full-size PNGs for all material sets. Smaller GPU-ready textures and fewer material submissions would improve software-renderer performance.
