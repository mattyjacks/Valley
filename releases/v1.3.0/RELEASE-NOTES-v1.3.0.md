# Valley Forever v1.3.0

Valley Forever desktop companion by MattyJacks. One setup step:
connect your GiveGigs account.

## Downloads

- Windows installer: `ValleyForever-Setup-1.3.0.exe` (per-user, no admin)
- Windows portable: `ValleyForever-Portable-1.3.0.exe` (run from anywhere)
- Ubuntu / Debian: `ValleyForever-1.3.0-amd64.deb`
  (`sudo apt install ./ValleyForever-1.3.0-amd64.deb`)
- Ubuntu portable: `ValleyForever-1.3.0-x86_64.AppImage`
  (`chmod +x ValleyForever-1.3.0-x86_64.AppImage && ./ValleyForever-1.3.0-x86_64.AppImage`)
- Verify downloads against `SHA256SUMS.txt`.

Ubuntu requires `python3` for the bundled local backend and CLI. The .deb
installs `valley` on PATH and a Valley Forever launcher. Simple Ubuntu
install for Dad: download the `.deb`, open a terminal in Downloads, run
`sudo apt install ./ValleyForever-1.3.0-amd64.deb`, then launch Valley
Forever or type `valley`.

## New: interactive Valley CLI

Run `valley` for the original Valley Forever TUI on Windows or Ubuntu:
streaming transcript, slash commands, `@file` mentions, activity and tool
cards, diff approval prompts, resumable sessions, provider/model/agent/
theme pickers, LSP diagnostics, local redacted share exports, keyboard
shortcuts, and a live status line.

Providers: Valley Forever backend, local Ollama, OpenAI-compatible APIs
through environment keys, and GiveGigs cloud through Valley. Agents:
Valley, Forge, Giggles, Scout, Reviewer, Closer, Keeper, and Reel.
Themes include Valley Violet and Synthwave Grid.

Useful commands: `valley resume`, `valley sessions`,
`valley share --format html`, `valley providers`, `valley models`,
`valley agents`, `valley themes`, `valley doctor`.

## First run: connect GiveGigs

On first launch Valley Forever asks you to connect GiveGigs:

1. **Log in on GiveGigs.com** - opens the dashboard API key section.
   Log in, generate an API key, paste it into Valley Forever.
2. **Or paste an existing GiveGigs API key** (`givegigs-...`).

The key is validated before saving and stored encrypted in the operating
system keychain. It is never bundled or logged. Skip is available for
local-only use.

## Honest limits

- Binaries are unsigned. Windows SmartScreen will warn on first run.
  Verify the SHA-256 checksums.
- Full local AI stack is the matt-pc setup. A fresh PC gets the shell,
  bundled backend, CLI, and GiveGigs connection. Light mode can offload.
- Share exports are local redacted files. Nothing is uploaded by `/share`.
- LSP diagnostics use language servers already installed on the machine.

Free relationships. Paid computation. DIE TRYING!!!
