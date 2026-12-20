# Valley Forever CLI

Original Valley Forever branding with a modern coding-agent terminal feel.
Windows and Ubuntu, Python standard library only.

## Start

```text
valley
valley chat
valley resume
valley chat --plain
valley --provider ollama --model qwen3:8b
```

Running `valley` with no command opens the interactive TUI in a real
terminal. Non-terminal use still prints help and supports every scripted
command.

## TUI

- Streaming transcript with user, Valley, activity, tool, and error cards.
- Slash commands with completion: `/help`, `/model`, `/provider`, `/agent`,
  `/theme`, `/mode`, `/permissions`, `/sessions`, `/resume`, `/share`,
  `/compact`, `/status`, `/doctor`, `/tools`, `/lsp`, `/files`, `/read`,
  `/search`, `/diff`, `/run`, `/edit`, `/voice`, `/quicktalk`, `/auth`.
- `@path` file mentions with fuzzy completion. Text files attach with a
  size cap. Secret-looking files such as `.env`, keys, credentials, and
  tokens are refused.
- Tool cards for read, list, search, git status/diff, write, run, and LSP
  diagnostics.
- Diff approval prompts before file writes. Command approval before
  non-read-only shell commands. Permission modes: `plan`, `ask`, `auto`.
- Sessions autosave locally and resume with `valley resume` or `/sessions`.
- Share exports are redacted local HTML, Markdown, or JSON files. Nothing
  is uploaded by `/share`.
- Status line shows provider/model, agent, resource mode, permissions,
  backend state, project, git branch, session, and approximate context.

Keyboard:

- Enter sends. Alt+Enter or Ctrl+J inserts a newline.
- Tab completes slash commands and `@files`.
- Ctrl+P command palette. Ctrl+O model picker. Ctrl+A agent picker.
- Ctrl+T theme picker. Ctrl+R sessions. Shift+Tab cycles permissions.
- PgUp/PgDn scroll. Esc cancels or clears. Ctrl+C interrupts.
- Ctrl+D exits and saves the session.

## Providers and models

- `valley`: Valley Forever backend brain picker (`gemma`, `qwen`, `hermes`),
  resource modes, local app, and light/cloud route.
- `ollama`: direct local Ollama streaming with tool calls. Models are read
  from `/api/tags`.
- `openai-compatible`: streaming chat completions and tool calls. Set
  `VALLEY_OPENAI_BASE_URL` plus `VALLEY_OPENAI_API_KEY` or
  `OPENAI_API_KEY` in the environment. Valley CLI never saves API keys in
  `cli.json`.
- `givegigs`: GiveGigs cloud through the Valley backend route. The GiveGigs
  key remains in Windows DPAPI or Ubuntu libsecret through
  `valley auth login`.

Switch in the TUI with `/provider` and `/model`, or inspect from scripts:

```text
valley providers
valley models --provider ollama
valley agents
valley themes
```

Agents: Valley coordinator, Forge coder, Giggles GiveGigs operations,
Scout researcher, Reviewer, Closer sales drafter, Keeper memory/calendar,
and Reel music/video.

Themes: Valley Violet, Synthwave Grid, Midnight Blue, Ember Forge, Mono
Terminal, and Paper Light.

## LSP and tools

`/tools` lists local tools and detected language servers. `/lsp file.py`
runs diagnostics through an installed server when available, including
Pyright/pylsp, TypeScript language server, rust-analyzer, gopls, clangd,
csharp-ls, and ruby-lsp. Missing servers are reported honestly with install
candidates; Valley does not silently install them.

## Sessions and share

```text
valley sessions
valley resume
valley resume <session-id>
valley share --format html
valley share <session-id> --format md
```

Sessions live in the per-user Valley Forever data directory. Share exports
redact common API keys, tokens, passwords, and authorization values before
writing the file.

## Install

Windows:

```powershell
.\install.ps1
valley
```

Ubuntu:

```sh
./install.sh
valley
```

The Ubuntu `.deb` installs `/usr/bin/valley`. AppImage users can run the
bundled `cli/install.sh`. First run still prompts for GiveGigs web login or
an API key in the desktop app, and `valley auth login` opens the dashboard
API key section.

Free relationships. Paid computation. DIE TRYING!!!
