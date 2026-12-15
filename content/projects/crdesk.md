---
title: crdesk
site: https://crdesk.dev
repo: https://github.com/LocalhostHermit/crdesk
description: Local code review for coding agents' commits, in the browser. No GitHub pull requests.
weight: 1
---
crdesk turns a coding agent's commits into change requests (CRs) that you review in your browser, on your own machine. It works with any agent that can read a file and run a command, and it's open source under the MIT license.

![A CR in crdesk: the agent's walkthrough with the code inline, a comment thread on lines 2 to 4 that the agent answered, and Approve at the top right](/images/crdesk-review.jpg)

## How a review goes
1. The agent commits its work and puts it up as a CR, with a description and a walkthrough.
2. You read the walkthrough, comment on lines, and press **Request changes**.
3. The agent answers in your threads and sends revision 2.
4. You compare revision 2 with the one you last saw, and press **Approve**.
5. When you say so, the agent pushes the approved commits. GitHub only ever sees finished work.

## What's in it
- **The walkthrough:** the agent explains the change step by step, with the code inline. A check makes sure no changed line is left out.
- **Threads and revisions:** comment on a line or a range, and compare each round of fixes with the last one you reviewed.
- **One hub for every repo**, on one port, with a diff view, light and dark themes, and a phone layout. `crdesk up --tailnet` shares it on your Tailscale network only.
- **Local:** the hub listens on `127.0.0.1`, and each repo's reviews stay in a git-ignored `.crdesk/` folder inside it.
- **Agents:** one command sets up Claude Code, Codex, Cursor, GitHub Copilot, OpenCode, Gemini CLI, Windsurf, Cline or Aider.

## Install
macOS or Linux:

```bash
curl -fsSL https://crdesk.dev/install.sh | sh
```

Windows, in PowerShell:

```powershell
irm https://crdesk.dev/install.ps1 | iex
```

Homebrew:

```bash
brew install localhosthermit/tap/crdesk
```

Each installs a single executable with Node built in. You only need git. Then, in the repo you want reviewed, run `crdesk up` and `crdesk install claude-code` (or your agent's name). The [README](https://github.com/LocalhostHermit/crdesk#readme) has every command and option.
