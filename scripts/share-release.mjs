#!/usr/bin/env node
// Shares one GitHub release of a project on each platform in platforms/index.mjs. Run by
// .github/workflows/share-release.yml, which a project's own workflow starts once that release
// has been published successfully; see "Releases" in docs/sharing.md.
//
// The text comes from a share block at the end of the release notes, which GitHub doesn't show:
//
//   <!-- share
//   bluesky: crdesk 0.5 can stack CRs as consecutive commits on one branch.
//   x: crdesk 0.5 stacks CRs on one branch.
//   -->
//
// Each "platform:" line starts that platform's text; lines after it, up to the next "platform:"
// line, continue it. It's posted as written, with a link to the release page. No block, a draft or
// a pre-release: nothing is shared. Nothing is recorded: each run shares the release it's given.
//
// Options:
//   --repo <owner/name>    the project's repo; must be one of the site's projects
//   --tag <tag>            the release's tag
//   --platforms <a,b>      only these platforms (default: every one that's set up)
//   --dry-run              print what would be posted; post nothing
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import platforms from "./platforms/index.mjs";

const { values: opts } = parseArgs({
	options: {
		repo: { type: "string" },
		tag: { type: "string" },
		platforms: { type: "string" },
		"dry-run": { type: "boolean", default: false },
	},
});
if (!opts.repo || !opts.tag) throw new Error("--repo and --tag are required");
const dryRun = opts["dry-run"];
const site = new URL("..", import.meta.url).pathname;

// The site's projects and their GitHub repos ("LocalhostHermit/crdesk"), from the repo's files.
async function projects() {
	const config = await readFile(join(site, "hugo.toml"), "utf8");
	const list = config.match(/^\s*projects\s*=\s*\[([^\]]*)\]/m);
	if (!list) throw new Error("hugo.toml has no params.projects");
	const ids = [...list[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
	return Promise.all(ids.map(async (id) => {
		const page = await readFile(join(site, "content", "projects", `${id}.md`), "utf8");
		const field = (name) => page.match(new RegExp(`^${name}:\\s*(.+)$`, "m"))?.[1].trim();
		const repo = field("repo")?.match(/^https:\/\/github\.com\/([^/]+\/[^/]+?)\/?$/)?.[1];
		if (!repo) throw new Error(`content/projects/${id}.md has no GitHub repo: link`);
		return { id, repo, name: field("title") ?? id, description: field("description") ?? "" };
	}));
}

// The text per platform from a release's share block, or {} if it has none.
export function shareBlock(notes) {
	const block = notes?.match(/<!--\s*share\s*\n([\s\S]*?)-->/);
	if (!block) return {};
	const social = {};
	let current;
	for (const line of block[1].split(/\r?\n/)) {
		const start = line.match(/^([a-z]+):\s?(.*)$/);
		if (start) {
			current = start[1];
			social[current] = start[2];
		} else if (current) {
			social[current] += "\n" + line;
		}
	}
	for (const platform of Object.keys(social)) {
		social[platform] = social[platform].trim();
		if (!social[platform]) delete social[platform];
	}
	return social;
}

const project = (await projects()).find((p) => p.repo.toLowerCase() === opts.repo.toLowerCase());
if (!project) throw new Error(`${opts.repo} isn't one of the site's projects (hugo.toml's params.projects)`);

const headers = { accept: "application/vnd.github+json", "user-agent": "localhosthermit.dev sharing" };
if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
const res = await fetch(`https://api.github.com/repos/${project.repo}/releases/tags/${encodeURIComponent(opts.tag)}`, { headers });
if (!res.ok) throw new Error(`reading ${project.repo}'s release ${opts.tag}: ${res.status} ${res.statusText}`);
const release = await res.json();

const social = shareBlock(release.body);
if (release.draft || release.prerelease) {
	console.log(`${project.repo} ${opts.tag} is a ${release.draft ? "draft" : "pre-release"}; nothing is shared.`);
	process.exit(0);
}
if (!Object.keys(social).length) {
	console.log(`${project.repo} ${opts.tag} has no share block; nothing is shared.`);
	process.exit(0);
}
for (const id of Object.keys(social)) {
	if (!platforms.some((p) => p.id === id)) throw new Error(`the share block names an unknown platform "${id}"`);
}

const item = {
	link: release.html_url,
	title: release.name && release.name !== release.tag_name ? release.name : `${project.name} ${release.tag_name}`,
	summary: project.description,
	// GitHub's preview image for the release page.
	image: `https://opengraph.githubassets.com/1/${project.repo}/releases/tag/${encodeURIComponent(release.tag_name)}`,
};

const only = opts.platforms?.split(",").map((s) => s.trim()).filter(Boolean);
let problems = 0;
for (const platform of platforms) {
	const text = social[platform.id];
	const label = `${platform.name}: ${item.title}`;
	if (!text || (only && !only.includes(platform.id))) continue;
	if (!platform.configured(process.env) && !dryRun) {
		console.log(`${platform.name}: not set up (${platform.setup}), skipped`);
		continue;
	}
	const length = platform.length(text);
	if (length > platform.limit) {
		console.log(`${label}: the text is ${length} characters, over ${platform.name}'s ${platform.limit}; not posted`);
		problems++;
		continue;
	}
	if (dryRun) {
		console.log(`\n${label}\n  would post: ${JSON.stringify(platform.preview(item, text), null, 2).replace(/\n/g, "\n  ")}`);
		continue;
	}
	try {
		const result = await platform.post(item, text, process.env);
		console.log(`${label}: posted, ${result.url}`);
	} catch (e) {
		problems++;
		console.log(`${label}: ${e.definite ? "failed" : "no answer, so it may have been posted"} (${e.message})`);
	}
}

if (problems) {
	console.log(`\n${problems} problem(s). To retry only the platforms that failed, run Share release by hand with them in "platforms".`);
	process.exit(1);
}
