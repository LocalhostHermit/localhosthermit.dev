#!/usr/bin/env node
// Shares the posts queued in data/unshared.json (by scripts/queue-posts.mjs) on each platform in
// platforms/index.mjs. Run by .github/workflows/share.yml after every deploy; see docs/sharing.md.
//
// It posts the exact text from a post's social: front matter, plus the post's link, and nothing
// else. A post without text for a platform isn't shared there.
//
// Each queued post records the result per platform in "shared":
//   posted   the time and the post's URL. Never posted again.
//   failed   the platform answered with an error, so nothing was posted. Retried on the next run.
//   pending  a post was sent but no answer came back, so it may or may not have gone out. Not
//            retried: check the platform, then set it to posted or failed by hand.
// A post that's posted on every platform it has text for, of those that are set up, moves to
// data/shared.json. Both files are written after every change; the workflow commits them.
//
// Options:
//   --data <dir>  the folder with unshared.json and shared.json (default: data)
//   --dry-run     print what would be posted; post nothing, change nothing
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import platforms from "./platforms/index.mjs";

const { values: opts } = parseArgs({
	options: {
		data: { type: "string", default: "data" },
		"dry-run": { type: "boolean", default: false },
	},
});
const dryRun = opts["dry-run"];
const dataDir = resolve(new URL("..", import.meta.url).pathname, opts.data);

const read = (name) => JSON.parse(readFileSync(join(dataDir, name), "utf8"));
const unshared = read("unshared.json");
const shared = read("shared.json");

function save() {
	if (dryRun) return;
	const write = (name, obj) => writeFileSync(join(dataDir, name), JSON.stringify(obj, null, "\t") + "\n");
	write("unshared.json", unshared);
	write("shared.json", shared);
}

// Platforms that are set up (their secrets exist) take part; a dry run shows the others too.
const active = platforms.filter((platform) => {
	if (platform.configured(process.env) || dryRun) return true;
	console.log(`${platform.name}: not set up (${platform.setup}), skipped`);
	return false;
});

let problems = 0;
for (const [key, item] of Object.entries(unshared)) {
	item.shared ??= {};
	for (const platform of active) {
		const text = item.social[platform.id];
		const done = item.shared[platform.id];
		const label = `${platform.name}: ${item.title}`;
		if (!text || done?.status === "posted") continue;
		if (done?.status === "pending") {
			console.log(`${label}: a post was sent at ${done.at} but no answer came back. Check ${platform.name}, then set its status to "posted" or "failed" in data/unshared.json.`);
			problems++;
			continue;
		}
		const length = platform.length(text, item);
		if (length > platform.limit) {
			console.log(`${label}: the text is ${length} characters, over ${platform.name}'s ${platform.limit}; not posted`);
			item.shared[platform.id] = { status: "failed", at: new Date().toISOString(), error: "text too long" };
			save();
			problems++;
			continue;
		}
		if (dryRun) {
			console.log(`\n${label}\n  would post: ${JSON.stringify(platform.preview(item, text), null, 2).replace(/\n/g, "\n  ")}`);
			if (!platform.configured(process.env)) console.log(`  (${platform.name} isn't set up yet: ${platform.setup})`);
			continue;
		}

		item.shared[platform.id] = { status: "pending", at: new Date().toISOString() };
		save();
		try {
			const result = await platform.post(item, text, process.env);
			item.shared[platform.id] = { status: "posted", at: new Date().toISOString(), url: result.url };
			console.log(`${label}: posted, ${result.url}`);
		} catch (e) {
			problems++;
			if (e.definite) {
				const attempts = (done?.attempts ?? 0) + 1;
				item.shared[platform.id] = { status: "failed", at: new Date().toISOString(), attempts, error: String(e.message).slice(0, 300) };
				console.log(`${label}: failed (${e.message}); it will be retried on the next run`);
			} else {
				console.log(`${label}: no answer (${e.message}); it may have been posted. It stays "pending" until checked by hand.`);
			}
		}
		save();
	}
	const finished = active.length && active.every((p) => !item.social[p.id] || item.shared[p.id]?.status === "posted");
	if (finished && !dryRun) {
		shared[key] = item;
		delete unshared[key];
		save();
	}
}

if (!Object.keys(unshared).length) console.log("Nothing queued.");
if (problems) {
	console.log(`\n${problems} problem(s); see above.`);
	process.exit(1);
}
