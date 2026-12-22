# Writing a project update for localhosthermit.dev

This guide is for a coding agent working on one of LocalhostHermit's projects (crdesk, Almost Arc,
…) that has been asked to draft an update about that project. The draft goes up for review in
crdesk; the owner decides whether and when it's published.

A release doesn't get a post here. It's announced on Bluesky and X from the share block in its
release notes (Releases in `docs/sharing.md`), and only there. Write a post only when the owner
asks for one.

## Rules

- Only write updates about the project you're working on. Its category must be in the post's
  `categories`; add another project's only when the update is about that project too. Never add
  `blog`: blog posts are written by the owner.
- Never push, never open a GitHub pull request, and never edit `main`. Your post goes up as a CR in
  crdesk, and the owner publishes it.
- Change only your post's file and its image, if it has one.

## Where the post goes

One Markdown file per post: `content/posts/<project>-<short-slug>.md`, for example
`content/posts/crdesk-0-5.md`. The file name becomes the URL (`/posts/crdesk-0-5/`). Don't rename
it after it's published: the sharing record knows posts by their URL.

Start from the template: `hugo new content posts/crdesk-0-5.md`.

## Front matter

The block between the `---` lines at the top of the file:

```yaml
---
title: "crdesk 0.5: stacked CRs on one branch"
date: 2026-12-21T10:00:00Z
draft: true
categories: [crdesk]
description: "crdesk 0.5 reviews stacked CRs as consecutive commits on one branch."
social:
  bluesky: "crdesk 0.5 can stack CRs as consecutive commits on one branch. When an earlier CR changes, the later ones restack and keep their approvals."
  x: "crdesk 0.5 stacks CRs as consecutive commits on one branch."
---
```

- `title`: what changed, with the version if there is one.
- `date`: now, in UTC. When the owner asks you to publish a draft, set it to the time of that
  change too: a post that first goes live more than 7 days after its date isn't shared.
- `draft: true`: always, when you first submit. A draft shows in the local preview but not on the
  live site, in the feeds, or on social media. Remove it only when the owner asks.
- `categories`: a list with your project's id, as listed in `hugo.toml` under `params.projects`
  (`crdesk`, `almost-arc`). The post shows on each listed project's Updates and in its feed. Ids
  must match exactly, or the build stops.
- `description`: one sentence. It's shown in search results and as the text of the Bluesky link card.
- `social`: the text posted on each platform, exactly as written. The post's link is added to it,
  so don't include the link. Leave a platform out to not share the post there.
  - `bluesky`: at most 300 characters. The link goes in a card below the text.
  - `x`: at most 255 characters (X's 280, minus 25 for the link). X counts emoji and CJK
    characters as 2.
  The build stops if a text is too long, empty, or for a platform that isn't supported.
- `images`: optional, a list with one image for the link card, e.g. `images: [/images/crdesk-0-5.png]`,
  with the file in `static/images/`. Without it, the site makes one at build time with the post's
  categories and title.

## Writing the post

Write for someone who uses the project and wants to know what changed. Every sentence should be
something they can check.

- Say what changed, then how to get it: the version, the install or upgrade command, a link to the
  release notes or the commit.
- Name things: commands, flags, file names, error messages, numbers. "Review pages load in 0.3 s
  instead of 2 s on a 5,000-line diff" beats "much faster".
- Plain words, short sentences, no hype: no "exciting", "game-changing", "powerful", "seamless",
  "we're thrilled". No emoji unless the project already uses them. No hashtags unless the owner
  asks for them.
- Third person or plain statements ("crdesk 0.5 adds…"), not "I" or "we".
- Mention limits and breaking changes plainly, with what to do about them.
- Keep it short: a few paragraphs, a list of changes if there are several, and links.

The social texts follow the same rules and must make sense on their own: someone reading only the
post on Bluesky or X should know what changed. They don't need to repeat the title.

## Check it

From the repo:

```bash
hugo server -D --bind 127.0.0.1   # preview with drafts, at the address it prints
tests/check.sh                    # the build's rules for categories and lengths
```

The preview shows the post on `/posts/`, on the project's page under Updates, and in
`/projects/<project>/rss.xml`.

## Submit it

The site's repo is `~/localhosthermit.dev` (or clone `github.com/LocalhostHermit/localhosthermit.dev`).
Work in your own worktree, so the owner's checkout isn't touched:

```bash
cd ~/localhosthermit.dev
git fetch origin
git worktree add ../localhosthermit.dev-crdesk-0-5 -b post/crdesk-0-5 origin/main
cd ../localhosthermit.dev-crdesk-0-5
# write content/posts/crdesk-0-5.md (and the image, if any), then:
git add content/posts/crdesk-0-5.md
git commit -m "Add a draft post: crdesk 0.5"
```

Then put it up for review with crdesk (run `crdesk guide` for the full guide):

1. From `~/localhosthermit.dev`, run `crdesk up`.
2. Create a CR with base `origin/main` and head your commit. Its description says what the post
   announces, its categories, the exact social texts, and that it's a draft.
3. Run `crdesk wait --cr <id>` and wait for the owner. Answer comments, and send changes as new
   revisions.

Never push. When the owner approves and says it's ready, they publish it, and the site shares it
after the next deploy.
