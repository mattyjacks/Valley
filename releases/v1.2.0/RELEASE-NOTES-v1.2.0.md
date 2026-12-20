# Valley Forever v1.2.0

Valley Forever desktop companion by MattyJacks. One setup step:
connect your GiveGigs account.

## Downloads

- Windows installer: `ValleyForever-Setup-1.2.0.exe` (per-user, no admin)
- Windows portable: `ValleyForever-Portable-1.2.0.exe` (run from anywhere)
- Ubuntu / Debian: `ValleyForever-1.2.0-amd64.deb`
  (`sudo apt install ./ValleyForever-1.2.0-amd64.deb`)
- Ubuntu portable: `ValleyForever-1.2.0-x86_64.AppImage`
  (`chmod +x ValleyForever-1.2.0-x86_64.AppImage && ./ValleyForever-1.2.0-x86_64.AppImage`)
- Verify downloads against `SHA256SUMS.txt`.

Ubuntu requires `python3` for the bundled local backend (the .deb
declares it; AppImage users install python3 if missing).

## Ubuntu simple install (for Dad)

1. Download the file below whose name ends in `.deb`.
2. Open your Downloads folder and double-click that file.
3. Click **Install** and type your Ubuntu password when asked.
4. Click **Activities** (top-left), type `Valley Forever`, and click
   the app to open it.

That is it. The .deb also installs the `valley` command, so in a
Terminal you can run `valley status`, `valley start`, `valley stop`,
and `valley doctor`. Prefer the Terminal? `sudo apt install
~/Downloads/*Valley*.deb` then `valley-forever` does the same.
AppImage needs no install: right-click it, **Properties >
Permissions**, tick **Allow executing file as program**, then
double-click. To turn everything off, use the visible **Shut off**
option in the app or run `valley stop`. Nothing keeps running.

## First run: connect GiveGigs

On first launch Valley Forever asks you to connect GiveGigs:

1. **Log in on GiveGigs.com** - opens GiveGigs in your browser. Log in,
   generate an API key in your dashboard, paste it into Valley Forever.
   (GiveGigs has no desktop OAuth endpoint yet; browser login plus key
   paste is the current flow.)
2. **Or paste an existing GiveGigs API key** (`givegigs-...`).

The key is validated with `GET https://givegigs.com/api/ai/me` before
anything is saved, then stored encrypted in your operating system
keychain (Windows DPAPI / Ubuntu libsecret via Electron safeStorage).
It is never bundled, never logged, and only sent to GiveGigs itself.
Skip is available for local-only use; reconnect anytime from the
Valley Forever menu, "GiveGigs account (login / API key)...".

## What is new in 1.2.0

- First-run GiveGigs login / API key prompt with validation and
  OS-keychain secure storage.
- Ubuntu builds: .deb and AppImage, alongside Windows installer and
  portable.
- Always visible: taskbar window plus tray icon with the Valley
  Forever logo and an obvious "Shut off Valley Forever". Never runs
  purely in the background.
- DaVinci Resolve style main window: Valley Net center stage,
  synthwave plus glass multi-agent theme, fullscreen (F11).
- Five talking Valley poses, personalized talking email videos
  (mouth-only animation, max 1 MB), Settings Advanced, cleanup,
  self-improvement with approval gates, resource modes
  (heavyweight / middleweight / light cloud).
- Admin permissions off by default, least privilege. UAC only after
  reading benefits and risks and explicitly enabling.
- No Edge, no Microsoft or Google sign-in, no sync prompts.

## Honest limits

- Binaries are unsigned. Windows SmartScreen will warn on first run
  ("More info", then "Run anyway"). Verify the SHA-256 checksums.
- Full local AI stack (wake word, Kokoro voice, local models) is the
  matt-pc setup; a fresh PC gets the shell, bundled backend, and
  GiveGigs connection. Light mode can offload to a cloud backend.
- No credentials are included in this release. Secret scan of the
  release source found no keys, tokens, or personal data.

Free relationships. Paid computation. DIE TRYING!!!

## Valley CLI (new)

Full command line on Windows and Ubuntu: `valley help`, `version`,
`status`, `start`, `stop`, `restart`, `open`, `chat`, `voice`,
`quicktalk` (square video, end card ai@givegigs.com + GiveGigs.com +
logo), `settings`, `auth login|key|status|logout` (GiveGigs web login
to dashboard API keys, or paste key; validated, stored in Windows
DPAPI / Ubuntu libsecret, never printed), `mode heavy|middle|light`,
`doctor`, `update`, `release`. Windows: run `cli\install.ps1` once to
put `valley` on PATH. Ubuntu deb installs `/usr/bin/valley`;
AppImage users run `cli/install.sh`. Future releases build and
publish automatically via GitHub Actions on version push or v* tag.
