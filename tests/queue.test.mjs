// Tests for scripts/queue-posts.mjs, on the sample posts in tests/sample-posts/ given with --files
// (built with hugo -e samples, so Hugo and the theme submodule are needed).
// Run: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;

function setup(shared = {}) {
	const dir = mkdtempSync(join(tmpdir(), "queue-test-"));
	writeFileSync(join(dir, "shared.json"), JSON.stringify(shared));
	return {
		run: (...args) => {
			const r = spawnSync(process.execPath, [join(root, "scripts/queue-posts.mjs"), "--environment", "samples", "--data", dir, ...args], { encoding: "utf8" });
			return { code: r.status, out: r.stdout + r.stderr };
		},
		unshared: () => JSON.parse(readFileSync(join(dir, "unshared.json"), "utf8")),
		edit: (fn) => {
			const u = existsSync(join(dir, "unshared.json")) ? JSON.parse(readFileSync(join(dir, "unshared.json"), "utf8")) : {};
			fn(u);
			writeFileSync(join(dir, "unshared.json"), JSON.stringify(u));
		},
	};
}

const samples = ["sample-crdesk-release", "sample-blog-bluesky-only", "sample-almost-arc-not-shared"].map((n) => `tests/sample-posts/${n}.md`);
const files = (...list) => list.flatMap((f) => ["--files", f]);

test("queues the given posts that have share text, with their file and text", () => {
	const t = setup();
	assert.equal(t.run(...files(...samples), "--check").code, 1); // nothing queued yet
	assert.equal(t.run(...files(...samples)).code, 0);
	const queue = t.unshared();
	assert.deepEqual(Object.keys(queue).sort(), ["/posts/sample-blog-bluesky-only/", "/posts/sample-crdesk-release/"]);
	const crdesk = queue["/posts/sample-crdesk-release/"];
	assert.equal(crdesk.file, "tests/sample-posts/sample-crdesk-release.md");
	assert.deepEqual(crdesk.categories, ["crdesk"]);
	assert.deepEqual(queue["/posts/sample-blog-bluesky-only/"].categories, ["blog", "crdesk"]);
	assert.match(crdesk.image, /^https:\/\/localhosthermit\.dev\/images\/og-post_hu_.*\.png$/);
	assert.match(crdesk.social.bluesky, /^crdesk 0\.5 can stack CRs/);
	assert.ok(crdesk.social.x);
	assert.equal(queue["/posts/sample-blog-bluesky-only/"].social.x, undefined);
	assert.equal(t.run(...files(...samples), "--check").code, 0);
});

test("reads only the posts it's given, and leaves other entries alone", () => {
	const t = setup();
	t.run(...files(samples[1]));
	assert.deepEqual(Object.keys(t.unshared()), ["/posts/sample-blog-bluesky-only/"]);
	t.run(...files(samples[0]));
	assert.deepEqual(Object.keys(t.unshared()).sort(), ["/posts/sample-blog-bluesky-only/", "/posts/sample-crdesk-release/"]);
	const r = t.run("--check", "--files", "tests/sample-posts/none.md"); // no build needed for a post that doesn't exist
	assert.equal(r.code, 0);
});

test("leaves out posts already in shared.json", () => {
	const t = setup({ "/posts/sample-crdesk-release/": { title: "shared before" } });
	t.run(...files(...samples));
	assert.deepEqual(Object.keys(t.unshared()), ["/posts/sample-blog-bluesky-only/"]);
});

test("--check fails when a queued post's text no longer matches; a run updates it", () => {
	const t = setup();
	t.run(...files(...samples));
	t.edit((u) => { u["/posts/sample-blog-bluesky-only/"].social.bluesky = "old text"; });
	assert.equal(t.run(...files(samples[0]), "--check").code, 0); // that post isn't in this push
	const check = t.run(...files(samples[1]), "--check");
	assert.equal(check.code, 1);
	assert.match(check.out, /updated: Sample: a blog post shared only on Bluesky/);
	t.run(...files(samples[1]));
	assert.notEqual(t.unshared()["/posts/sample-blog-bluesky-only/"].social.bluesky, "old text");
});

test("drops a queued post whose file is gone, unless it was posted somewhere", () => {
	const t = setup();
	t.edit((u) => {
		u["/posts/gone/"] = { title: "Gone", date: "2026-12-01T00:00:00.000Z", social: { bluesky: "x" } };
		u["/posts/half-shared/"] = { title: "Half", date: "2026-12-01T00:00:00.000Z", social: { bluesky: "x", x: "y" }, shared: { bluesky: { status: "posted" } } };
	});
	const check = t.run(...files("tests/sample-posts/gone.md", "tests/sample-posts/half-shared.md"), "--check");
	assert.equal(check.code, 1);
	assert.match(check.out, /dropped: Gone/);
	t.run(...files("tests/sample-posts/gone.md", "tests/sample-posts/half-shared.md"));
	assert.equal(t.unshared()["/posts/gone/"], undefined);
	assert.ok(t.unshared()["/posts/half-shared/"]);
});
