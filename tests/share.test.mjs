// Tests for scripts/share.mjs: what gets posted, that nothing is posted twice, and how queued posts
// move to data/shared.json. Runs the script on a small queue against the fake platforms in
// mock-fetch.mjs. Run: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { xEnv } from "./fake-x.mjs";

const root = new URL("..", import.meta.url).pathname;

function setup() {
	const dir = mkdtempSync(join(tmpdir(), "share-test-"));
	const file = (name) => join(dir, name);
	const write = (name, obj) => writeFileSync(file(name), JSON.stringify(obj));
	write("shared.json", {});
	return {
		x: false, // set to true to give the run X's secrets
		ghFails: false, // set to true to make saving X's new refresh token fail
		// Queues these posts: { slug, title?, bluesky?, x? }.
		queue(posts) {
			write("unshared.json", Object.fromEntries(posts.map((p) => [`/posts/${p.slug}/`, {
				title: p.title ?? p.slug,
				date: "2026-12-01T10:00:00.000Z",
				categories: ["blog"],
				file: `content/posts/${p.slug}.md`,
				link: `https://localhosthermit.dev/posts/${p.slug}/`,
				image: "https://localhosthermit.dev/og.png",
				summary: `Summary of ${p.slug}`,
				social: { ...(p.bluesky && { bluesky: p.bluesky }), ...(p.x && { x: p.x }) },
			}])));
		},
		run(mode = "ok", ...args) {
			const r = spawnSync(process.execPath, ["--import", join(root, "tests/mock-fetch.mjs"), join(root, "scripts/share.mjs"), "--data", dir, ...args], {
				encoding: "utf8",
				env: {
					...process.env, MOCK_MODE: mode, MOCK_LOG: file("posted.log"), BLUESKY_HANDLE: "localhosthermit.bsky.social", BLUESKY_APP_PASSWORD: "test",
					...(this.x && xEnv(dir, { ghFails: this.ghFails })),
				},
			});
			return { code: r.status, out: r.stdout + r.stderr };
		},
		signIns: () => (existsSync(file("x-signins.log")) ? readFileSync(file("x-signins.log"), "utf8").trim().split("\n").length : 0),
		refreshToken: () => readFileSync(file("x-refresh-token"), "utf8"),
		posted: () => (existsSync(file("posted.log")) ? readFileSync(file("posted.log"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []),
		unshared: () => JSON.parse(readFileSync(file("unshared.json"), "utf8")),
		shared: () => JSON.parse(readFileSync(file("shared.json"), "utf8")),
		raw: () => readFileSync(file("unshared.json"), "utf8") + readFileSync(file("shared.json"), "utf8"),
	};
}

test("a queued post is shared once, with the exact text and a card, then moves to shared.json", () => {
	const t = setup();
	t.queue([{ slug: "new", title: "New & shiny", bluesky: "Exact text & nothing else #crdesk" }]);
	assert.equal(t.run().code, 0);
	assert.equal(t.run().code, 0); // a second run, e.g. a retried workflow
	const posts = t.posted();
	assert.equal(posts.length, 1);
	const record = posts[0].body.record;
	assert.equal(record.text, "Exact text & nothing else #crdesk");
	assert.equal(record.embed.external.uri, "https://localhosthermit.dev/posts/new/");
	assert.equal(record.embed.external.title, "New & shiny");
	assert.ok(record.embed.external.thumb);
	assert.equal(record.facets[0].features[0].tag, "crdesk");
	assert.deepEqual(t.unshared(), {});
	const entry = t.shared()["/posts/new/"];
	assert.equal(entry.shared.bluesky.status, "posted");
	assert.match(entry.shared.bluesky.url, /^https:\/\/bsky\.app\/profile\//);
	assert.equal(entry.file, "content/posts/new.md");
});

test("a post the platform refuses stays queued and is retried on the next run", () => {
	const t = setup();
	t.queue([{ slug: "a", bluesky: "A" }]);
	const refused = t.run("refuse");
	assert.equal(refused.code, 1);
	assert.match(refused.out, /retried on the next run/);
	assert.equal(t.unshared()["/posts/a/"].shared.bluesky.status, "failed");
	assert.equal(t.run().code, 0);
	assert.equal(t.posted().length, 1);
	assert.ok(t.shared()["/posts/a/"]);
});

test("a post with no answer stays pending and isn't sent again", () => {
	const t = setup();
	t.queue([{ slug: "a", bluesky: "A" }]);
	assert.equal(t.run("no-answer").code, 1);
	assert.equal(t.unshared()["/posts/a/"].shared.bluesky.status, "pending");
	const again = t.run();
	assert.equal(again.code, 1);
	assert.match(again.out, /no answer came back/);
	assert.equal(t.posted().length, 0);
});

test("a text that's too long isn't posted", () => {
	const t = setup();
	t.queue([{ slug: "long", bluesky: "a".repeat(301) }]);
	assert.equal(t.run().code, 1);
	assert.equal(t.posted().length, 0);
	assert.equal(t.unshared()["/posts/long/"].shared.bluesky.error, "text too long");
});

test("a dry run posts nothing and changes nothing", () => {
	const t = setup();
	t.queue([{ slug: "a", bluesky: "A" }]);
	const before = t.raw();
	const r = t.run("ok", "--dry-run");
	assert.equal(r.code, 0);
	assert.match(r.out, /would post/);
	assert.equal(t.posted().length, 0);
	assert.equal(t.raw(), before);
});

test("X is used only once its secrets are set; until then a post moves on without it", () => {
	const t = setup();
	t.queue([{ slug: "a", bluesky: "A", x: "A on X" }]);
	assert.match(t.run().out, /X: not set up/);
	assert.deepEqual(t.posted().map((p) => p.host), ["bsky.social"]);
	assert.equal(t.shared()["/posts/a/"].shared.x, undefined); // never posted on X
	t.x = true;
	t.queue([{ slug: "b", x: "B on X" }]);
	assert.equal(t.run().code, 0);
	const onX = t.posted().filter((p) => p.host === "api.x.com");
	assert.deepEqual(onX.map((p) => p.body.text), ["B on X\n\nhttps://localhosthermit.dev/posts/b/"]);
	assert.equal(t.shared()["/posts/b/"].shared.x.status, "posted");
});

test("X signs in once per run, and saves the new refresh token for the next run", () => {
	const t = setup();
	t.x = true;
	t.queue([{ slug: "a", x: "A" }, { slug: "b", x: "B" }]);
	assert.equal(t.run().code, 0);
	assert.equal(t.signIns(), 1); // one access token for both posts
	assert.equal(t.refreshToken(), "r0+"); // X's new refresh token, saved with gh
	t.queue([{ slug: "c", x: "C" }]);
	assert.equal(t.run().code, 0); // signs in with the saved token
	assert.equal(t.refreshToken(), "r0++");
	assert.deepEqual(t.posted().map((p) => p.body.text.split("\n")[0]), ["A", "B", "C"]);
});

test("if the new refresh token can't be saved, X isn't posted to and the run says how to fix it", () => {
	const t = setup();
	t.x = true;
	t.ghFails = true;
	t.queue([{ slug: "a", bluesky: "A", x: "A on X" }]);
	const r = t.run();
	assert.equal(r.code, 1);
	assert.match(r.out, /saving the new refresh token: HTTP 403.*node scripts\/x-login\.mjs/);
	assert.deepEqual(t.posted().map((p) => p.host), ["bsky.social"]);
	assert.equal(t.unshared()["/posts/a/"].shared.x.status, "failed");
});
