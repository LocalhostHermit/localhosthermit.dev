// Tests for scripts/queue-posts.mjs, on the sample posts in tests/sample-posts/ (built with
// hugo -e samples, so Hugo and the theme submodule are needed). Run: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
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
			const u = JSON.parse(readFileSync(join(dir, "unshared.json"), "utf8"));
			fn(u);
			writeFileSync(join(dir, "unshared.json"), JSON.stringify(u));
		},
	};
}

test("queues the published posts with share text, with their file and text", () => {
	const t = setup();
	assert.equal(t.run("--check").code, 1); // nothing queued yet
	assert.equal(t.run().code, 0);
	const queue = t.unshared();
	assert.deepEqual(Object.keys(queue).sort(), ["/posts/sample-blog-bluesky-only/", "/posts/sample-crdesk-release/"]);
	const crdesk = queue["/posts/sample-crdesk-release/"];
	assert.equal(crdesk.file, "tests/sample-posts/sample-crdesk-release.md");
	assert.equal(crdesk.category, "crdesk");
	assert.match(crdesk.social.bluesky, /^crdesk 0\.5 can stack CRs/);
	assert.ok(crdesk.social.x);
	assert.equal(queue["/posts/sample-blog-bluesky-only/"].social.x, undefined);
	assert.equal(t.run("--check").code, 0);
});

test("leaves out posts already in shared.json", () => {
	const t = setup({ "/posts/sample-crdesk-release/": { title: "shared before" } });
	t.run();
	assert.deepEqual(Object.keys(t.unshared()), ["/posts/sample-blog-bluesky-only/"]);
});

test("--check fails when a queued post's text no longer matches; a run updates it", () => {
	const t = setup();
	t.run();
	t.edit((u) => { u["/posts/sample-blog-bluesky-only/"].social.bluesky = "old text"; });
	const check = t.run("--check");
	assert.equal(check.code, 1);
	assert.match(check.out, /updated: Sample: a blog post shared only on Bluesky/);
	t.run();
	assert.notEqual(t.unshared()["/posts/sample-blog-bluesky-only/"].social.bluesky, "old text");
});

test("drops a queued post that's no longer published, unless it was posted somewhere", () => {
	const t = setup();
	t.run();
	t.edit((u) => {
		u["/posts/gone/"] = { title: "Gone", date: "2026-12-01T00:00:00.000Z", social: { bluesky: "x" } };
		u["/posts/half-shared/"] = { title: "Half", date: "2026-12-01T00:00:00.000Z", social: { bluesky: "x", x: "y" }, shared: { bluesky: { status: "posted" } } };
	});
	t.run();
	assert.equal(t.unshared()["/posts/gone/"], undefined);
	assert.ok(t.unshared()["/posts/half-shared/"]);
});
