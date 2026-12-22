---
title: "Escaping sloptopia: I built a local code review tool for my agents"
date: 2026-12-22T05:31:00Z
categories: [blog, crdesk]
description: "A nicotine patch for vibe coders."
social:
  bluesky: "Escaping sloptopia: I built a local code review tool for my agents"
  x: "Escaping sloptopia: I built a local code review tool for my agents"
---
I started using coding agents heavily around summer 2025. I’d still read every line back when they were just fancy autocomplete. Then as the agents got better, I "gave in to the vibes and forgot the code even exists".

## McVibes

My review process was the xQc method of yelling at the computer, then rubber-stamping whatever came back. At this point the agents were just spewing out code and features that "work", but a little peek under the hood revealed the mess a review-less workflow created, and how the entire project was just a scrapyard with structured slop and garbage being held on by Flex Tape. This was fine while the code lived only on my machine. But once I started putting projects out in public, I wanted to make sure I wasn’t contributing to sloptopia.

## Reviewing agent code was a chore

- **`git diff` and the editor:** I read the diff, then retyped my notes into the chat ("in
  hub.js, around line 40, rename this"), then checked by hand that the agent did it.
- **GitHub pull requests:** a branch, a push and a PR for every small change, in public, before I'd even decided the change was any good. And the agent doesn't read PR comments on its own.

Neither one let me go back and forth with the agent the way I could when I was cruising on vibes. I sought out solutions, but I didn’t find anything that did exactly what I wanted, which is a hub for all the projects I am working on, with multiple digestible reviews, revisions and comment threads. So I built crdesk.

## What crdesk does

crdesk is a code review hub that runs on your machine. The agent commits its work and puts it up as a CR. You review it in the browser, and the agent reads your comments, answers them and puts out revisions. 


The two parts I use the most:

- **The walkthrough.** Every CR comes with the agent's explanation of the change, step by step,
  with the code inline, in the order that shows the change’s flow, instead of file order. A check makes sure every changed line is either in a step or listed under minor changes, so the agent can't skip the awkward bits. 
- **Threads and revisions.** I comment on a line or a range of lines and press **Request
  changes**. The agent answers in the thread, fixes things and sends a revision. I compare the revision with the one I last saw instead of rereading the whole diff, and my comments follow their lines into the new code.

When it looks good, I click **Approve**. When I say "push", the agent pushes the approved commits, so GitHub only sees finished work.

It's all local. The hub listens on `127.0.0.1`, and each repo's reviews stay in a git-ignored
`.crdesk/` folder inside it.

![A CR in crdesk: the agent's walkthrough with the code inline, a comment thread on lines 2 to 4 that the agent answered, and Approve at the top right](/images/crdesk-review.jpg)

## Built with crdesk

crdesk started as a fork of [diffx](https://github.com/wong2/diffx) by wong2, a small tool for
commenting on a local diff in the browser. Once crdesk could show its own review page, every change to it went through crdesk.

## Try it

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

Then, in the repo you want reviewed, run
`crdesk up` and `crdesk install claude-code` (or your agent's name). 

Learn more about crdesk at [crdesk.dev](https://crdesk.dev).

Star on [GitHub](https://github.com/LocalhostHermit/crdesk). 

Follow me on [Bluesky](https://bsky.app/profile/localhosthermit.dev) and [X](https://x.com/LocalhostHermit).
