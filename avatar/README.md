# Valley Forever animated avatar (local prototype)
Reference: `workspace/avatars/avatar-options-1797355406660101657-2-2.webp` (saved casual Valley), optimized 800px copy `valley-avatar.webp` (69KB, from 3.0MB).
Files: `valley-avatar.css`, `valley-avatar.js`, `demo.html`. Integrated into `../one-paste-setup/` (avatar on setup page; thinking on validate, happy on connect, idle on error; "Hear Valley" TTS button; server whitelist-serves avatar assets, CSP img-src self).
States: idle (breathing/sway + random blink eyelid overlays), listening (cyan ring), thinking (purple ring + dots), talking (pink ring, head nod, mouth ellipse), happy (bob).
Picture-in-picture style (MattyJacks/GiveGigs): bold bottom caption, word-by-word yellow highlight synced to speech; mouth/head motion per word.
API: `ValleyAvatar.mount(el,{src})` → `setState()`, `setMouth(0..1)`, `speak(text)` (speechSynthesis; boundary charIndex → word highlight, fallback word timer + fake lip-sync), `streamStart/streamWord/streamEnd` (text-token streaming), `attachAnalyser(node)` (real lip-sync from WebAudio TTS), `stop()`, `destroy()`.
Accessibility: `prefers-reduced-motion` + `.va-reduced` toggle disable animation; aria-label, AI badge always visible ("Valley · AI").
Honest limits: 2D overlay animation on still reference (not Live2D/3D); blink/mouth are positioned overlays, tune per new reference art; screenshots in `../avatar-screenshots/` are labeled state renders (no headless browser on this VM), demo.html is the live check. No commit/push/deploy, no video.
