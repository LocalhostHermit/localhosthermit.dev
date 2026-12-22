// Queues new posts for sharing. Run it before pushing a post that has share text:
//   node scripts/queue-posts.mjs          queues the posts you changed (against origin/main)
//   node scripts/queue-posts.mjs --check  changes nothing; fails if their entries are out of date
// The Website workflow runs --check on each push's posts, so a post can't go live unqueued.
//
// It only reads the posts that changed: the .md files under content/posts/ (and the samples'
// tests/sample-posts/) that differ from --since, including uncommitted ones, or those given with
// --files. Hugo writes each post's entry to posts/<name>/share.json (layouts/posts/single.share.json);
// the script reads it from a fresh build (drafts and future posts are left out, as on the live
// site), or from --built. Each changed post with share text gets its entry in data/unshared.json,
// keyed by its path, unless data/shared.json already has it:
//   "/posts/<name>/": { title, date, categories, file, link, image, summary, social: { <platform>: text } }
// A queued post that was edited gets its entry updated. One that was deleted, made a draft or lost
// its share text is dropped, unless it was already posted somewhere. data/shared.json is never changed.
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";

const { values: opts } = parseArgs({
	options: {
		check: { type: "boolean", default: false },
		since: { type: "string", default: "origin/main" }, // the deploy passes the commit before the push
		files: { type: "string", multiple: true }, // instead of --since: these post files
		built: { type: "string" }, // a site already built with Hugo (the deploy's public/), instead of building
		data: { type: "string", default: "data" },
		environment: { type: "string", default: "production" }, // "samples" in the tests
	},
});
const site = new URL("..", import.meta.url).pathname;
const dataDir = resolve(site, opts.data);
const postDirs = ["content/posts", "tests/sample-posts"];

// The post files to look at, relative to the site: posts/<name>.md or posts/<name>/index.md.
function changedFiles() {
	const git = (...args) => execFileSync("git", args, { cwd: site, encoding: "utf8" }).split("\n").filter(Boolean);
	const files = opts.files ?? [
		...git("diff", "--name-only", "--no-renames", opts.since, "--", ...postDirs),
		...git("ls-files", "--others", "--exclude-standard", "--", ...postDirs),
	];
	return [...new Set(files)].filter((f) => f.endsWith(".md") && postDirs.some((d) => f.startsWith(d + "/")) && basename(f) !== "_index.md");
}

// "/posts/<name>/" for a post file, as layouts/partials/check-posts.html requires.
const keyOf = (file) => `/posts/${basename(file) === "index.md" ? basename(dirname(file)) : basename(file, ".md")}/`;

const files = changedFiles();
let built = opts.built && resolve(opts.built);
let temp;
if (files.length && !built) {
	temp = built = mkdtempSync(join(tmpdir(), "queue-posts-"));
	execFileSync("hugo", ["--environment", opts.environment, "--quiet", "--destination", temp], { cwd: site, stdio: ["ignore", "ignore", "inherit"] });
}
// A post's entry as Hugo built it, or undefined if it isn't published.
function entryOf(file) {
	const path = join(built, keyOf(file), "share.json");
	if (!existsSync(path)) return undefined;
	const entry = JSON.parse(readFileSync(path, "utf8"));
	return entry.file === file ? entry : undefined;
}

// ---- The queue -----------------------------------------------------------------------------

const read = (name) => {
	try {
		return JSON.parse(readFileSync(join(dataDir, name), "utf8"));
	} catch (e) {
		if (e.code === "ENOENT") return {};
		throw e;
	}
};
const unshared = read("unshared.json");
const shared = read("shared.json");

const queued = { ...unshared };
const changes = [];
for (const file of files) {
	const key = keyOf(file);
	if (shared[key]) continue; // already shared: an edit never shares it again
	const p = entryOf(file);
	const old = unshared[key];
	if (p && Object.keys(p.social).length) {
		const entry = { title: p.title, date: p.date, categories: p.categories, file: p.file, link: p.link, image: p.image, summary: p.summary, social: p.social };
		if (old?.shared) entry.shared = old.shared; // keep what was already posted
		if (!old) changes.push(`queued: ${p.title} (${key})`);
		else if (JSON.stringify(entry) !== JSON.stringify(old)) changes.push(`updated: ${p.title} (${key})`);
		queued[key] = entry;
	} else if (old) {
		const posted = Object.values(old.shared ?? {}).some((s) => s.status === "posted");
		if (posted) continue; // it went out somewhere: keep it, so it's finished or fixed by hand
		changes.push(`dropped: ${old.title} (${key}), no longer published with share text`);
		delete queued[key];
	}
}
if (temp) rmSync(temp, { recursive: true, force: true });

if (!changes.length) {
	console.log(`data/unshared.json is up to date (${files.length} changed post file${files.length === 1 ? "" : "s"} checked).`);
} else if (opts.check) {
	console.error(`data/unshared.json is out of date. Run node scripts/queue-posts.mjs and commit it:\n  ${changes.join("\n  ")}`);
	process.exit(1);
} else {
	const sorted = Object.fromEntries(Object.entries(queued).sort(([, a], [, b]) => a.date.localeCompare(b.date)));
	writeFileSync(join(dataDir, "unshared.json"), JSON.stringify(sorted, null, "\t") + "\n");
	console.log(changes.join("\n"));
}
