# Benchmark: Valley Forever for Kevin / Valley Net
## vs Hermes Agent, Muse (Meta), Character.AI, Replika, Pi, Kindroid
**Date:** 17 Dec 2026 · **Scope:** public info only · **Constraint for backlog:** single-file HTML/PWA, no external APIs/keys, creative/gaming/productivity companion, clear AI disclosure, no romantic-girlfriend framing

> **How to read this:** Vendor/third-party claims are labelled as such and dated. Several Dec-2026 roundups contradict each other on voice/video/pricing (noted where it matters) — do not copy pricing or feature claims into product copy without re-checking the provider's own store/help pages. The local prototype was inspected directly: `index.html` ~24 KB, `sw.js` cache-first app shell, `manifest.webmanifest` with **no icons**, `localStorage` persistence, `aria-live` + `prefers-reduced-motion` present, **no `speechSynthesis`/`SpeechRecognition` code** (voice is currently a style picker, not speech), and a `features.json` registry (220 Valley features; live-demo vs planned vs API-manifest honestly separated).

---

## 1. Executive takeaway

There are two different leagues here, and conflating them is the main honesty risk:

1. **Agents (Hermes, Muse)** — a model + tools + a persistent computer/gateway + memory files + scheduled/background work. They *do things in the world*: run code, browse, send messages, book, build artifacts.
2. **Companion apps (Character.AI, Replika, Pi, Kindroid)** — a hosted model + persona/memory UX + voice/avatar. They mostly *talk*, with light tools (reminders, search, image/selfie generation).

A static PWA prototype is in neither league yet: it is a **customization studio + scripted/local chat shell**. Its winnable advantages are real but narrow: instant load, truly offline, private-by-default (nothing leaves the device), free, inspectable/editable local memory, and Kevin-specific creative/gaming workflows. The backlog below optimizes exactly those, and explicitly refuses claims the prototype cannot support.

**Positioning that is both honest and differentiated:** *"Design your creative/gaming/productivity companion, teach it your projects and preferences locally, talk to it by voice on-device, and export its persona/memory to use anywhere. It's an AI tool that runs on your device — not a person, not a partner."*

---

## 2. Comparison across the 10 dimensions

Legend: ● strong / ◐ partial / ○ weak-or-absent / ? conflicting public reports. "Prototype" = current local build as inspected.

| Dimension | Hermes Agent | Muse (Meta) | Character.AI | Replika | Pi | Kindroid | Valley prototype now |
|---|---|---|---|---|---|---|---|
| **Memory** | ● Bounded `MEMORY.md` (2,200 ch) + `USER.md` (1,375 ch) injected per session, FTS5 session search, self-written skills, optional Honcho/external providers [1][2] | ● Persistent cross-conversation memory, editable memory files, standing rules; "Active Memory" claims are Meta's own, unverified [3][4] | ◐ Story Memory + Facts/pins (reported 15 free / 30 paid); widely rated weakest of the companions [5][6] | ● Memory built from chats; see/edit/delete in a Memory panel [7][8] | ◐ Cross-chat saved memories, review/delete; reports conflict on direct add/edit [9][10] | ● Authored backstory + key memories + journals + "Cascaded Memory"; recall can miss [8][11] | ◐ localStorage design + chat; no structured, editable memory store yet |
| **Voice** | ● Voice mode CLI + messaging, voice notes, Discord voice, local Whisper STT, TTS; later reports add streaming/barge-in/wake word [1][12] | ◐/● Real-time voice + animated avatar reported Nov 2026, region-limited; some trackers still list it announced/not live — treat as rolling out [3][4][13] | ◐ Voice calls with characters + transcript (newer reports) vs "no voice calls" (older) — ? [5][6] | ● Voice + video calls, selectable voices [7] | ● Live voice calls in mobile apps; web Speak Aloud, 8 voices [9] | ● Voice + live video calls w/ lip-synced avatar, custom/cloned voices [8][11] | ○ No speech in/out code yet |
| **Agent tools / actions** | ● 40–60+ tools: terminal (6 backends), files, browser automation, web, code, cron, MCP, subagents [2][14] | ● Cloud VM + browser/filesystem/terminal, connectors, bookings/purchases, artifacts/Spaces, schedules/hooks [3][13] | ○ Chat/roleplay, stories, video creation; no general tool use | ◐ Web lookup/links, image generation, proactive messages [8] | ◐ Reminders/to-dos, Daily Brief, drafting, language practice [9][10] | ◐ Selfies/video, group chats/Rooms, proactive messages/calls [8] | ○ Local UI actions only (customize, prompts, save) |
| **Customization** | ◐ Personality/skills/model choice; developer-facing, not avatar-first [14] | ◐ Name/avatar/voice, Soul/Memory files, Skills/Spaces [13] | ● Huge library of user-made characters; create your own greeting/traits [5] | ◐ Avatar look, traits, backstory; personality grows from chat [8][11] | ○ Deliberately light: name, theme, voice [9] | ● Deepest: backstory, directives, example messages, key memories, journals, avatar prompt [11] | ● (for a prototype) Name/look/outfit/backdrop/charm/personality/mission/sliders — its strongest surface |
| **UX** | ◐ Powerful TUI + 15–28 messaging gateways; setup is technical [1][14] | ● Consumer app + web + Mac + WhatsApp, side chats, artifacts [13] | ● Browse-and-chat, instant gratification | ● Guided onboarding, one companion, diary/mood extras [11] | ● Calm, minimal, "talk it through" | ◐ Power-user forms; blank-canvas burden [11] | ◐ Fast single page; onboarding/memory/voice flows missing |
| **Performance** | ◐ Depends on chosen model/host; local models possible [12] | ◐ Cloud; background work continues with app closed [3] | ◐ Hosted; free tier limits/ads reported | ◐ Hosted; voice lag improvements claimed 2026 [6] | ◐ Hosted, free, message cap undisclosed [9] | ◐ Hosted, subscription, no permanent free plan [8] | ● Instant, ~24 KB, no network round-trip — but replies are local/scripted, not model inference |
| **Offline** | ◐ Local install + local models can work offline; hosted models/tools cannot [12] | ○ Cloud computer/connectors need network | ○ Hosted | ○ Hosted | ○ Hosted | ○ Hosted | ● Cache-first SW shell; genuinely offline-capable once icons/cache fixed |
| **Safety** | ◐ Self-hosted = you own the risk; skills run code — review before install; CVEs reported 2026 [1][12] | ◐ Approval gates for sends/purchases per product design; privacy claims contested in press reports — do not over-claim [4] | ◐ Removed open-ended chat for under-18s (announced 29 Oct 2025, effective by 25 Nov 2025), age assurance, parental insights [15] | ● 18+, periodic AI reminders, crisis-resource detection, content filters (per terms summaries) [11] | ◐ 18+/KYC reported; emotion-inference opt-out reported [7][9] | ◐ 18+, published self-harm protocol; adult roleplay allowed per policy summaries — opposite direction from this product [11] | ◐ Local-only is a safety feature; needs explicit AI disclosure, crisis signposting, age-appropriate framing |
| **Accessibility** | ◐ Text-first TUI/messaging helps some users; no consumer a11y story found | ? Voice/avatar help; no detailed public a11y audit found | ? Not prominent in sources | ? Not prominent | ◐ Voice-first option, simple UI | ? Not prominent | ◐ aria-live + reduced-motion started; contrast/large-text/focus/keyboard unproven |
| **Cross-platform** | ● CLI/desktop (Win/Mac/Linux) + Telegram/Discord/Slack/WhatsApp/Signal/email etc. via one gateway [1][14] | ● iOS/Android/Mac/web/WhatsApp reported [13] | ● Web/iOS/Android | ● Web/iOS/Android (+AR/VR beta reported) [11] | ● Web/iOS/Android | ● Web/iOS/Android | ◐ Any modern browser; installability broken until manifest icons exist; no sync |

### Sources for the table (see §7 for full list)
Hermes memory/skills/gateway [1][2][14]; Muse memory/voice/Spaces/VM [3][4][13]; companion comparison incl. memory/calls/age [7]; Kindroid vs Replika memory/customization/calls [8][11]; Pi voice/memory/reminders [9][10]; Character.AI teen-safety change [15]; pricing/feature conflicts [5][6].

---

## 3. What each benchmark teaches (steal the pattern, not the claim)

- **Hermes — bounded, readable memory + procedural skills.** Two small markdown files always in context, everything else searchable; skills are reusable procedures saved after success [1][2]. *Local translation:* a capped, user-visible "Memory Card" (e.g. ≤2,000 chars of pinned facts) + "Playbooks" (saved prompt/workflow templates for art, game dev, job hunt) + full-text search over local chat history. All doable in localStorage/IndexedDB.
- **Muse — standing rules, side chats, artifacts, approval before consequential actions.** Persistent preferences/rules, separate topic chats, turning chat into a document/tool, background/scheduled work [3][13]. *Local translation:* standing-rules editor, named threads (Art / Kenyago / Jobs / Study), one-tap exportable artifacts (brief, checklist, portfolio blurb as .md/.txt download), and a confirmation step before any destructive local action (wipe memory, overwrite import). Background/scheduled/cloud actions are **not** translatable — see §4.
- **Replika — inspectable memory + proactive-but-respectful check-ins.** See/edit/delete what it remembers; messages first when you've gone quiet, respects sleep hours [7][8]. *Local translation:* memory panel with edit/delete (table stakes), and *in-app* check-in prompts on open (not push) with quiet-hours setting.
- **Kindroid — authored backstory/key memories/journals, Chat Break.** Deep structured persona fields; reset short-term context while keeping long-term memory [6][8][11]. *Local translation:* structured persona form (role, style, do/don't, example lines), key-memory pins, journal entries with keyword triggers, "fresh thread, keep memory" button. Skip its adult-roleplay direction entirely.
- **Pi — calm utility: reminders, Daily Brief, draft-with-controls.** Voice + memory + reminders/to-dos + Daily Brief; light customization by design [9][10]. *Local translation:* local reminders/to-dos, a "Today" brief assembled from local data (tasks, streak, project, saved prompt), draft helper with Shorter/Warmer/More-direct transforms done by local templates.
- **Character.AI — library + instant start, and a safety warning.** Many ready-made characters lower the blank-page cost [5]; its under-18 open-ended-chat removal shows where unstructured companion chat leads regulators [15]. *Local translation:* preset companion templates (Art Coach, Game-Dev Buddy, Portfolio Coach, Study Partner) + guided, purpose-bound modes instead of open-ended intimacy.

---

## 4. Honest gaps — what a local static PWA cannot claim vs Hermes/Muse

Do not put any of these in UI copy, pitch, or portfolio text for the prototype:

1. **No real intelligence.** Without a model (local or API), replies are templates/rules. Cannot claim reasoning, understanding, learning, self-improvement, or "grows with you" in the Hermes/Muse sense [1][3]. Honest label: "scripted local demo responses" until a model is wired in.
2. **No agent actions.** Cannot browse the web, run code, edit files outside its sandbox, send email/messages, book, buy, post, or use connectors/MCP. Hermes' 40–60+ tools and Muse's cloud VM/connectors are a different category [13][14].
3. **No background/proactive work.** A static PWA cannot reliably run cron, wake itself, or message first while closed (push needs a server + permission; periodic background sync is limited/unsupported on iOS). Replika/Kindroid proactive messages and Hermes/Muse schedules require hosted infrastructure [7][14].
4. **No cross-device sync or identity.** localStorage is per-browser, evictable, and lost on clear-site-data. No account, no recovery, no "same companion everywhere" like Hermes' gateway or Muse's apps [13][14]. Export/import JSON is the honest substitute.
5. **Voice is device TTS/STT, not a voice model.** Web Speech `speechSynthesis` uses OS voices (often offline-capable); `SpeechRecognition` in Chrome streams audio to a server and won't work offline, Firefox support is behind a flag, Safari is prefixed [16][17]. Cannot claim natural conversation, barge-in, emotion, voice cloning, or lip-synced video calls (Kindroid/Replika) [8].
6. **Memory is storage, not recall.** Pinning/searching local text ≠ semantic long-term memory, user modelling (Honcho), or Active Memory [1][4]. Keyword triggers will miss paraphrases; say so.
7. **No safety system.** No moderation model, age assurance, crisis detection, or human review. Character.AI needed age assurance + removing teen open-ended chat [15]; Replika pairs filters with crisis resources [11]. A static page can only do disclosure, framing, keyword signposting, and design choices — which is why purpose-bound, non-romantic framing is load-bearing, not cosmetic.
8. **No scale/social proof.** No character library, community, group chats, selfies/image generation, AR/VR. Don't imply parity on store-listing feature checklists.
9. **Installability currently incomplete.** Manifest `icons: []` blocks proper PWA install prompts on several platforms; service worker caches only `./`, `index.html`, manifest. "Works offline / installable" is not yet fully true — fix before claiming.
10. **Performance claim inversion.** Instant load is real; "fast AI" is not — there's no inference. Market the former, never the latter.

**What it *can* claim (once built/verified):** runs offline after first load; your data stays on this device; no account, no key, no cost; you can read/edit/delete/export everything it "remembers"; accessible by keyboard/screen reader (if tested); designed for art/gaming/productivity.

---

## 5. Ranked optimization backlog (impact/effort, local-only)

Scoring: Impact 1–5 (user value + honesty/differentiation), Effort S ≤½ day / M 1–2 days / L 3+ days in a single file. Rank = impact first, effort as tiebreak. All items: no external APIs/keys.

### Top 10

| # | Item | I | E | Why / benchmark pattern | Acceptance check |
|---|---|---|---|---|---|
| 1 | **Fix PWA install + offline truthfully**: add 192/512 (+maskable) icons (inline SVG→PNG or data-URI where allowed), cache versioning + update toast, offline indicator, "works offline" only after test | 5 | S | Only category where prototype beats every hosted rival; currently broken (`icons:[]`) | Lighthouse PWA/installable passes; airplane-mode reload works |
| 2 | **Editable Memory Card**: pinned facts (name, projects, preferences, goals), capped ~2,000 chars, add/edit/delete, shown verbatim, used in local replies/templates | 5 | M | Replika inspectable memory [7]; Hermes bounded MEMORY/USER [1] | User can see/edit/delete every fact; replies reference a pinned fact; cap enforced with friendly error |
| 3 | **Clear AI disclosure + purpose framing**: persistent "AI companion tool — not a person" chip, first-run card, modes = Art/Gaming/Productivity/Study, no romantic language anywhere | 5 | S | Replika AI reminders [11]; Character.AI teen lesson [15]; brief requirement | Disclosure visible without scrolling; copy audit finds zero partner/girlfriend framing |
| 4 | **Real voice out (TTS)**: `speechSynthesis` with voice picker (prefer `localService` voices), rate/pitch, speak/stop, sentence chunking, cancel on new message | 5 | S | Pi/Replika voice table stakes [7][9]; Web Speech is key-free, TTS offline-capable [16][17] | Speak/stop works Chrome+ Safari; long reply doesn't drop; no double-speak with aria-live |
| 5 | **Voice in (push-to-talk STT) with honesty label**: `SpeechRecognition`/`webkitSpeechRecognition` behind a button, interim transcript, fallback message where unsupported, "Chrome may send audio to Google for transcription" notice | 4 | S | Hermes voice notes/PTT [1]; STT offline caveat [16] | Mic only on user gesture; unsupported browser gets typed fallback, no dead button |
| 6 | **Export/import everything (JSON) + printable persona sheet**: companion design + memory + playbooks + threads; import with preview + confirm-overwrite | 4 | S | Muse/Hermes portability; Kindroid data export [11]; substitutes for sync | Round-trip on a second browser restores state; corrupt file rejected safely |
| 7 | **Preset templates + guided onboarding (60 seconds)**: Art Coach, Kenyago Game-Dev Buddy, Portfolio Coach, Study Partner; 4-question setup (goal, project, style, check-in time) | 4 | M | Character.AI library lowers blank page [5]; Pi calm utility [9] | New user reaches a useful first prompt <60s; presets differ in prompts/playbooks, not just colours |
| 8 | **Local "Today" brief + reminders/to-dos**: assembled from local tasks/streak/project/memory; in-app due list, quiet hours; Notification API only as opt-in enhancement with permission explanation | 4 | M | Pi Daily Brief/reminders [9][10]; Replika respectful check-ins [8] | Brief renders offline from local data; no fake "I'll message you" promise |
| 9 | **Threads + Chat Break + history search**: named threads per project, "new thread, keep memory", full-text search over local history with jump-to-message | 4 | M | Muse side chats [13]; Kindroid Chat Break [6]; Hermes FTS5 session search [1] | Search finds a phrase from a prior thread; break keeps Memory Card, clears context |
| 10 | **Accessibility pass**: focus-visible states, full keyboard flow, contrast ≥4.5:1, large-text toggle, reduced-motion honoured everywhere, labelled controls, skip link | 4 | S | Nobody in benchmark owns a11y — winnable; prototype already started (aria-live/reduced-motion) | Keyboard-only task completion; axe/Lighthouse a11y ≥95; 200% zoom usable |

### Next 10 (do after Top 10)

| # | Item | I | E | Notes |
|---|---|---|---|---|
| 11 | **Playbooks (procedural memory)**: save/reuse step templates (e.g. "portfolio piece: title→story→tools→link"), one-tap run fills chat/brief | 4 | M | Hermes skills pattern [1][2], local-template version |
| 12 | **Journal with keyword triggers**: dated entries; when a keyword appears in chat, surface the entry | 3 | M | Kindroid journals [8][11]; label as keyword match, not recall |
| 13 | **Draft helper transforms**: Shorter / Warmer / More direct / Bulletize via local rules + copy button | 3 | S | Pi Draft with Pi [10]; honest template label |
| 14 | **Crisis & wellbeing signposting**: keyword-triggered supportive card with localised resources + "talk to a person" prompt; never diagnose/counsel | 4 | S | Replika crisis resources [11]; static page's only safe move |
| 15 | **Data controls**: storage meter, "forget this thread", wipe-all with typed confirm, auto-expire old threads option | 3 | S | Trust feature hosted apps bury; local app can foreground |
| 16 | **Avatar expression states (CSS/SVG)**: idle/thinking/celebrating tied to actions, reduced-motion safe, no fake lip-sync | 3 | M | Presence without Kindroid-video claims [8] |
| 17 | **Streaks/quests for creative output**: daily art/game-dev quest, gentle streak, rest days allowed (no guilt mechanics) | 3 | S | Gaming framing Kevin can showcase; avoid dependency design |
| 18 | **Share card (canvas → PNG)**: companion + mission + QR-less link text, "made with an AI tool" watermark | 3 | S | Portfolio/social proof without a backend |
| 19 | **Performance budget + resilience**: keep single file <150 KB gz, defer non-critical JS, error boundary with state recovery from last-good snapshot | 3 | S | Protects the one perf claim that's true |
| 20 | **Persona prompt export**: copy-ready system-prompt text (persona + memory + rules) for use in any external AI the user chooses | 3 | S | Bridges to Hermes/Muse-class tools honestly — "take Valley with you" |

### Explicitly not in backlog (would break constraints or honesty)
Hosted model chat, image/selfie generation, video calls/avatar lip-sync, voice cloning, push-proactive messaging, accounts/sync, community character library, romantic/partner modes, age-assurance claims, "learns/self-improves" claims.

---

## 6. Implementation notes (single-file, no keys)

- **Storage:** `localStorage` for settings/memory card (small, synchronous); move threads/journal to IndexedDB if history grows; version the schema (`v:1`) and migrate; snapshot last-good state before import/wipe.
- **Voice:** feature-detect both APIs; load voices via `voiceschanged`; chunk TTS by sentence (Chrome drops long utterances); prefer `localService===true` voices for offline; never put spoken text in `aria-live` (double-speak) [16][17].
- **Offline:** versioned cache name, `skipWaiting` + update toast, cache-first shell + network-fallback; test install on Android Chrome + iOS Safari (iOS PWA limits: storage eviction, no push without install — disclose in help).
- **Safety copy:** disclosure chip + first-run card + periodic in-chat reminder (Replika pattern [11]); crisis card is signposting only; all copy audited for non-romantic, purpose-bound framing.
- **Verification before any public claim:** Lighthouse (PWA/a11y/perf), keyboard-only run, screen-reader smoke test, airplane-mode reload, export→import round-trip in a clean profile, voice test matrix (Chrome/Safari/Firefox-fallback).

---

## 7. Sources (public, accessed for this report 17 Dec 2026)

1. Hermes Agent overview — memory files, skills, gateway, voice: https://www.agent37.club/hermes-agent
2. Hermes memory/skills/session-search detail: https://kb.ekarisky.com/ai-agents/hermes-agent/
3. Muse features summary (memory, cloud computer, Spaces, voice Nov 2026): https://metaamuse.com/features/
4. Muse voice/Spaces/Active Memory report (Meta claims flagged unverified): https://dev.to/paullovelace/metas-muse-can-now-talk-remember-and-build-you-an-app-81k
5. Companion comparison (memory, calls, age rules; Replika-published, Nov 2026): https://replika.com/blog/best-ai-companion-apps
6. Companion roundup with conflicting voice/pricing detail (Dec 2026): https://www.techraisal.com/blog/best-ai-companion-apps-for-personalized-conversations/
7. Replika vs alternatives — editable memory, calls: https://replika.com/blog/character-ai-alternatives
8. Kindroid vs Replika — backstory/key memories vs learned memory, calls, proactive: https://replika.com/blog/kindroid-vs-replika
9. Pi review — voice, saved memories, Daily Brief, limits: https://dbotmaker.io/review/pi
10. Pi features — reminders, memory management, drafting: https://www.futurepedia.io/tool/pi
11. Replika vs Kindroid deep comparison — customization fields, journals, safety/disclosure, export: https://bestcompanionsai.com/comparisons/replika-vs-kindroid/
12. Hermes breakdown — local models, voice, readable memory, limits: https://www.vellum.ai/blog/official-hermes-agent-breakdown
13. Muse capability tracker — VM, memory files, channels, voice status: https://bot.ski/assistants/meta-muse
14. Hermes explainer — 60+ tools, gateway, backends, MCP: https://kaairos.com/guides/what-is-hermes-agent/
15. Character.AI under-18 open-ended chat removal (29 Oct 2025): https://blog.character.ai/u18-chat-announcement/
16. Web Speech API patterns — STT server caveat, TTS offline, a11y: https://www.w3tweaks.com/javascript/javascript-web-speech-api-voice-command-ui/
17. Read-aloud/TTS spec — local voices, chunking, no double-speak, reduced motion: https://github.com/slickg0ose/storybook/blob/HEAD/.code-captain/specs/read-aloud/spec.md

*Additional corroboration consulted: https://termdex.dev/tools/hermes-agent · https://aidedex.com/agents/hermes-agent/ · https://altaitools.com/top/best-ai-friend-apps-compared/ · https://www.aicompanionpick.com/replika-vs-kindroid-vs-character-ai-2026*
