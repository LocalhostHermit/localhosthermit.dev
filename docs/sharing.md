# Sharing posts on Bluesky and X

A post with share text in its `social:` front matter is shared on each platform it has text for:
the text as written, plus the post's link, and nothing else. Reddit and Hacker News are never
posted to automatically.

The code is in `scripts/`: `queue-posts.mjs` (run locally), `share.mjs` (run by the workflow), and
one module per platform in `scripts/platforms/`. It uses Node's built-ins, with no dependencies.

## Publishing a post that's shared

1. Write the post with its share text, and remove `draft: true` when it's ready.
2. Run `node scripts/queue-posts.mjs`. It reads only the post files you changed since
   `origin/main` (committed or not) and adds those with share text to `data/unshared.json`.
3. Commit the post and `data/unshared.json` together, and push.

After the deploy, the **Share posts** workflow (`.github/workflows/share.yml`) posts it, moves it
to `data/shared.json` and commits both files on top of `main` as github-actions[bot]. Pull before
your next push.

If you forget step 2, the deploy fails at "Check the sharing queue" and names the post; nothing
goes live. The same happens if you edit a queued post's text without running it again. The check
reads only the posts changed in that push, from the deploy's own build.

A post dated in the future isn't published yet, so it isn't queued. Once it's live, queue it by
name: `node scripts/queue-posts.mjs --files content/posts/<name>.md`, then commit and push.

## The two files

`data/unshared.json` is the queue; `data/shared.json` holds what's done. Both are keyed by the
post's path, with the same entry:

```json
"/posts/crdesk-0-5/": {
	"title": "crdesk 0.5: stacked CRs on one branch",
	"date": "2026-12-21T10:00:00.000Z",
	"categories": ["crdesk"],
	"file": "content/posts/crdesk-0-5.md",
	"link": "https://localhosthermit.dev/posts/crdesk-0-5/",
	"image": "https://localhosthermit.dev/images/og-post_hu_….png",
	"summary": "…",
	"social": { "bluesky": "…", "x": "…" },
	"shared": {
		"bluesky": { "status": "posted", "at": "…", "url": "https://bsky.app/profile/…" },
		"x": { "status": "failed", "at": "…", "attempts": 1, "error": "…" }
	}
}
```

- **Only what's queued is shared.** A run reads `data/unshared.json` and nothing else. A post
  leaves the queue once it's posted on every platform it has text for, of those that are set up.
- **Never twice.** A platform marked `posted` is never posted to again, and a post in
  `data/shared.json` is never queued again, even if you edit it. Posts are known by their path,
  so don't rename a shared post's file: under its new path it would be queued again.
- **Failures are retried.** If a platform refuses a post (a bad password, no X credits, a rate
  limit), it's marked `failed` and retried after the next deploy: the next push to `main` or
  project release, or run Share posts by hand. One platform failing doesn't stop the others; the
  run shows as failed so you notice.
- **"pending" needs you.** If a post was sent but no answer came back, it may or may not have gone
  out, so it isn't retried. Every run fails and names it until you fix it by hand (below).
- **A platform that isn't set up is skipped,** and the post moves on without it. Setting it up
  later doesn't post older posts there.
- **Post pages link to their shares.** Under a post's date, "Shared on" shows an icon for each
  platform it was posted on, linking to it there, read from the two files. The workflow's commit
  is followed by a deploy, so the icons appear a few minutes after the post goes out.

## Releases

The projects' GitHub releases are shared too, straight from the release notes. Nothing goes through
crdesk, and nothing is queued: publishing the release is the approval.

A release is shared only if its notes end with a share block. GitHub doesn't show it on the
release page:

```markdown
<!-- share
bluesky: crdesk 0.5 can stack CRs as consecutive commits on one branch. When an earlier CR changes, the later ones restack and keep their approvals.
x: crdesk 0.5 stacks CRs as consecutive commits on one branch.
-->
```

- Each `platform:` line starts that platform's text; following lines continue it. Leave a platform
  out to not share there.
- The text is posted as written and nothing is added: no link to the release and no link card.
  Put a link in the text if you want one; X then shows its own card for it.
- A shared release is only on the platforms, not a post on this site: it isn't on `/posts/`, in the
  feeds, in a project's Updates, or in `data/`. The home page's Recent activity lists releases,
  shared or not.
- The limits are Bluesky 300 and X 280 (a post gets 255 on X, since its link is added). Nothing
  checks them before the release is published: a text that's too long fails the run, and nothing
  is posted on that platform.
- Pre-releases and drafts are never shared.
- Every Share release run also rebuilds the site, so the release shows in Recent activity. Nothing
  else rebuilds it for a release: an edited or deleted release shows as before until the next push
  or release.
- Only the site's projects can be shared: `hugo.toml` (`params.projects`) and each project page's
  `repo:` link.

**When:** each project repo has `.github/workflows/share-release.yml`. When a full release is
published (or a pre-release is promoted), it waits for that release's own workflows (building and
attaching files, the Homebrew formula) to finish. If they all succeeded, it starts **Share release**
here (`.github/workflows/share-release.yml`) with that release's tag. If any failed, nothing is
shared: fix the release, then re-run the failed jobs and then the project's Share release job.

**Nothing is recorded,** so running Share release twice for one release posts it twice. If one
platform failed, run **Actions → Share release → Run workflow** here with the repo, the tag, only
that platform in **platforms**, and dry run off.

**Setup:** one fine-grained GitHub token, shared by the project repos:

1. As LocalhostHermit, open https://github.com/settings/personal-access-tokens/new.
2. Name `start localhosthermit.dev sharing`; pick an expiration (a year at most), and set a
   reminder to renew it.
3. **Repository access:** Only select repositories → `LocalhostHermit/localhosthermit.dev`.
4. **Permissions → Repository permissions → Actions:** Read and write. Nothing else.
5. Generate it and copy it.
6. In each project repo (crdesk, Almost-Arc): **Settings → Secrets and variables → Actions → New
   repository secret**, name `SITE_SHARE_TOKEN`, value the token.

The token can only start, re-run and cancel workflows in this repo; it can't change code. Without
it, releases aren't shared; run Share release here by hand instead.

## Set up Bluesky

1. Sign in to Bluesky as @localhosthermit.dev and open **Settings → Privacy and security →
   App passwords** (https://bsky.app/settings/app-passwords).
2. **Add app password**, name it `localhosthermit.dev sharing`, leave "Allow access to your direct
   messages" off, and copy the password. It's shown only once.
3. In GitHub, open the repo's **Settings → Secrets and variables → Actions**.
   - **Secrets** tab → **New repository secret**: name `BLUESKY_APP_PASSWORD`, value the app password.
   - **Variables** tab → **New repository variable**: name `BLUESKY_HANDLE`, value
     `localhosthermit.dev`. (The account's handle is the domain, verified by the DNS record
     `_atproto.localhosthermit.dev`. Before that it was localhosthermit.bsky.social, which no
     longer finds the account.)

To revoke it later, delete the app password in the same Bluesky settings page.

## Set up X

X charges per post: $0.20 for a post with a link (https://docs.x.com/x-api/getting-started/pricing,
December 2026). Until its four secrets are set, X is skipped.

Sharing signs in with OAuth 2.0: apps created since December 1, 2026 can't post with OAuth 1.0a.
An access token lasts about 2 hours, so each run trades a refresh token for a new one. X then
replaces the refresh token, and the run saves the new one to the `X_REFRESH_TOKEN` secret before
posting. That's why the workflows need a GitHub token that can write the repo's secrets.

1. Sign in to https://console.x.com as LocalhostHermit and create an app.
2. In the app's **User authentication settings**: app permissions **Read and write**; type **Web
   App, Automated App or Bot** (a confidential client, with a Client Secret); callback URL
   `http://127.0.0.1:8721/callback`; website https://localhosthermit.dev/.
3. Add credit under billing, and set a spending limit.
4. Under **Keys and tokens → OAuth 2.0 keys**, copy the **Client ID** and **Client Secret**. Not
   the OAuth 1.0a keys or either access token shown there: sharing doesn't use them.
5. In a terminal, add them as repository secrets (`gh` asks for each value and hides it):
   ```bash
   gh secret set X_CLIENT_ID -R LocalhostHermit/localhosthermit.dev
   gh secret set X_CLIENT_SECRET -R LocalhostHermit/localhosthermit.dev
   ```
6. Create a fine-grained GitHub token at https://github.com/settings/personal-access-tokens/new:
   name `save X refresh token`, a year's expiry at most, repository access only
   `LocalhostHermit/localhosthermit.dev`, and under Repository permissions **Secrets: Read and
   write**, nothing else. Add it as the secret `X_SECRETS_TOKEN`.
7. Run `node scripts/x-login.mjs` in a terminal. It asks for the Client ID and Secret, gives you a
   link to authorize the app as @LocalhostHermit, then asks for the address the browser lands on
   (an error page at `http://127.0.0.1:8721/callback?…`; copy it from the address bar). It checks
   the account and saves the refresh token as `X_REFRESH_TOKEN`.

If a run reports that the new refresh token couldn't be saved, or X says the refresh token is
invalid, `X_REFRESH_TOKEN` no longer works: run step 7 again. The same goes when `X_SECRETS_TOKEN`
expires: renew it, then run step 7.

## Dry run

In GitHub, open **Actions → Share posts → Run workflow**.

- **Dry run** on (the default) prints exactly what would be posted on each platform (text, link,
  card) and changes nothing. It also works before the secrets exist.
- **Queue the sample posts** queues the sample posts in `tests/sample-posts/` instead of reading
  `data/unshared.json`. Only with a dry run.

With both off, a manual run shares what's queued, like a run after a deploy.

Locally, without posting:

```bash
mkdir -p /tmp/sample-data && echo '{}' > /tmp/sample-data/shared.json
node scripts/queue-posts.mjs --environment samples --data /tmp/sample-data \
  --files tests/sample-posts/sample-crdesk-release.md --files tests/sample-posts/sample-blog-bluesky-only.md
node scripts/share.mjs --data /tmp/sample-data --dry-run
```

Tests: `tests/check.sh` (the build's rules and the feeds) and `node --test tests/*.test.mjs` (the
queue and the sharing script, against fake platforms; the queue tests need Hugo).

## Fix a pending or failed post

Edit the post's entry in `data/unshared.json`, under `shared`:

- It went out: set `"status": "posted"` (add `"url"` if you like).
- It didn't: set `"status": "failed"`, and it's retried after the next deploy.
- Never share it there: set `"status": "posted"`.

Commit and push. Once every platform is `posted`, the next run moves it to `data/shared.json`.

## Add a platform

1. Write `scripts/platforms/<name>.mjs`, exporting the object described in
   `scripts/platforms/index.mjs` (its id, limit, length count, `configured`, `preview` and `post`).
2. Add it to the list in `scripts/platforms/index.mjs`.
3. Add its limit to `layouts/partials/check-posts.html`, so the build checks the text length.
4. Pass its secrets to the **Share** step in `.github/workflows/share.yml`.
5. Add a fake API for it in `tests/mock-fetch.mjs` and a test in `tests/share.test.mjs`.
6. Add its name and icon (a [Simple Icons](https://simpleicons.org) slug) to
   `layouts/partials/shared-on.html`, for the "Shared on" line.
