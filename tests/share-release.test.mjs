// Tests for scripts/share-release.mjs: one release is shared with the exact text from its share
// block, or not at all. Runs against the fake GitHub and platforms in mock-fetch.mjs.
// Run: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;
const share = (lines) => `## New\n- things\n\n<!-- share\n${lines}\n-->\n`;

function setup(releases) {
	const dir = mkdtempSync(join(tmpdir(), "share-release-test-"));
	writeFileSync(join(dir, "releases.json"), JSON.stringify({ "LocalhostHermit/crdesk": releases.map((r) => ({
		name: r.tag, tag_name: r.tag, body: r.notes ?? "", draft: false, prerelease: r.prerelease ?? false,
		html_url: `https://github.com/LocalhostHermit/crdesk/releases/tag/${r.tag}`,
	})) }));
	const log = join(dir, "posted.log");
	return {
		run(args, { mode = "ok", x = false } = {}) {
			const r = spawnSync(process.execPath, ["--import", join(root, "tests/mock-fetch.mjs"), join(root, "scripts/share-release.mjs"), ...args], {
				encoding: "utf8",
				env: {
					...process.env, MOCK_MODE: mode, MOCK_LOG: log, MOCK_RELEASES: join(dir, "releases.json"),
					BLUESKY_HANDLE: "localhosthermit.bsky.social", BLUESKY_APP_PASSWORD: "test",
					...(x && { X_API_KEY: "k", X_API_SECRET: "s", X_ACCESS_TOKEN: "t", X_ACCESS_TOKEN_SECRET: "ts" }),
				},
			});
			return { code: r.status, out: r.stdout + r.stderr };
		},
		posted: () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []),
	};
}

test("shares the release with the exact multi-line text and a card for the release page", () => {
	const t = setup([{ tag: "v0.5.0", notes: share("bluesky: crdesk 0.5 stacks CRs.\nSecond line.\nx: On X.") }]);
	const r = t.run(["--repo", "LocalhostHermit/crdesk", "--tag", "v0.5.0"], { x: true });
	assert.equal(r.code, 0, r.out);
	const [bsky, onX] = t.posted();
	assert.equal(bsky.body.record.text, "crdesk 0.5 stacks CRs.\nSecond line.");
	assert.equal(bsky.body.record.embed.external.uri, "https://github.com/LocalhostHermit/crdesk/releases/tag/v0.5.0");
	assert.equal(bsky.body.record.embed.external.title, "crdesk v0.5.0");
	assert.equal(onX.body.text, "On X.\n\nhttps://github.com/LocalhostHermit/crdesk/releases/tag/v0.5.0");
});

test("no share block, a pre-release or a draft: nothing is shared", () => {
	const t = setup([{ tag: "v1", notes: "## Changes" }, { tag: "v2-rc", prerelease: true, notes: share("bluesky: B") }]);
	for (const tag of ["v1", "v2-rc"]) {
		const r = t.run(["--repo", "LocalhostHermit/crdesk", "--tag", tag]);
		assert.equal(r.code, 0);
		assert.match(r.out, /nothing is shared/);
	}
	assert.equal(t.posted().length, 0);
});

test("only the site's projects can be shared", () => {
	const t = setup([]);
	const r = t.run(["--repo", "someone/else", "--tag", "v1"]);
	assert.notEqual(r.code, 0);
	assert.match(r.out, /isn't one of the site's projects/);
});

test("--platforms limits a retry to the platforms named", () => {
	const t = setup([{ tag: "v1", notes: share("bluesky: B\nx: X") }]);
	assert.equal(t.run(["--repo", "LocalhostHermit/crdesk", "--tag", "v1", "--platforms", "x"], { x: true }).code, 0);
	assert.deepEqual(t.posted().map((p) => p.host), ["api.x.com"]);
});

test("a refused post fails the run and says how to retry", () => {
	const t = setup([{ tag: "v1", notes: share("bluesky: B") }]);
	const r = t.run(["--repo", "LocalhostHermit/crdesk", "--tag", "v1"], { mode: "refuse" });
	assert.equal(r.code, 1);
	assert.match(r.out, /retry only the platforms that failed/);
});

test("a dry run posts nothing", () => {
	const t = setup([{ tag: "v1", notes: share("bluesky: B") }]);
	const r = t.run(["--repo", "LocalhostHermit/crdesk", "--tag", "v1", "--dry-run"]);
	assert.equal(r.code, 0);
	assert.match(r.out, /would post/);
	assert.equal(t.posted().length, 0);
});
