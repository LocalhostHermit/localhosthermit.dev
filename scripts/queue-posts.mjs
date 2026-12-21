// Queues new posts for sharing. Run it before pushing a post that has share text:
//   node scripts/queue-posts.mjs          adds new posts to data/unshared.json
//   node scripts/queue-posts.mjs --check  changes nothing; fails if data/unshared.json is out of date
// The Website workflow runs --check before deploying, so a post can't go live unqueued.
//
// It builds the site with Hugo (drafts are left out, as on the live site), reads the full feed
// (layouts/partials/feed.html) and Hugo's list of published files, and gives each post with
// share text an entry in data/unshared.json, unless data/shared.json already has it:
//   "/posts/<slug>/": { title, date, category, file, link, image, summary, social: { <platform>: text } }
// A queued post that was edited gets its entry updated. One that was deleted or made a draft again is
// dropped, unless it was already posted somewhere. data/shared.json is never changed here.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";

const { values: opts } = parseArgs({
	options: {
		check: { type: "boolean", default: false },
		data: { type: "string", default: "data" },
		environment: { type: "string", default: "production" }, // "samples" in the tests
	},
});
const site = new URL("..", import.meta.url).pathname;
const dataDir = resolve(site, opts.data);

// ---- What Hugo built -----------------------------------------------------------------------

function decodeXml(s) {
	return s
		.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
		.replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
		.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
		.replace(/&amp;/g, "&");
}

// The site's own feed. Its format is fixed by layouts/partials/feed.html, so a small parser is
// enough; it doesn't try to read RSS in general.
function parseFeed(xml) {
	const items = [];
	for (const [, body] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
		const tag = (name) => {
			const m = body.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
			return m ? decodeXml(m[1]) : "";
		};
		const social = {};
		for (const [, platform, text] of body.matchAll(/<lh:social platform="([^"]+)">([\s\S]*?)<\/lh:social>/g)) {
			social[platform] = decodeXml(text);
		}
		items.push({ link: tag("link"), title: tag("title"), date: new Date(tag("pubDate")), category: tag("category"), image: tag("lh:image"), summary: tag("lh:summary"), social });
	}
	return items;
}

// `hugo list published` prints CSV: path,slug,title,date,…,permalink,… with quotes where needed.
function parseCsv(text) {
	const rows = [];
	let row = [], field = "", quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
			else if (c === '"') quoted = false;
			else field += c;
		} else if (c === '"') quoted = true;
		else if (c === ",") { row.push(field); field = ""; }
		else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
		else if (c !== "\r") field += c;
	}
	if (field || row.length) { row.push(field); rows.push(row); }
	const [head, ...body] = rows;
	return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

function posts() {
	const out = mkdtempSync(join(tmpdir(), "queue-posts-"));
	try {
		const hugo = (...args) => execFileSync("hugo", ["--environment", opts.environment, ...args], { cwd: site, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
		hugo("--quiet", "--destination", out);
		const files = new Map(parseCsv(hugo("list", "published")).map((r) => [r.permalink, r.path]));
		return parseFeed(readFileSync(join(out, "rss.xml"), "utf8"))
			.filter((p) => Object.keys(p.social).length)
			.map((p) => ({ key: new URL(p.link).pathname, file: files.get(p.link), ...p }));
	} finally {
		rmSync(out, { recursive: true, force: true });
	}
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

const queued = {};
const changes = [];
for (const p of posts()) {
	if (shared[p.key]) continue;
	const entry = { title: p.title, date: p.date.toISOString(), category: p.category, file: p.file, link: p.link, image: p.image, summary: p.summary, social: p.social };
	const old = unshared[p.key];
	if (old?.shared) entry.shared = old.shared; // keep what was already posted
	if (!old) changes.push(`queued: ${p.title} (${p.key})`);
	else if (JSON.stringify(entry) !== JSON.stringify(old)) changes.push(`updated: ${p.title} (${p.key})`);
	queued[p.key] = entry;
}
for (const [key, old] of Object.entries(unshared)) {
	if (queued[key]) continue;
	const posted = Object.values(old.shared ?? {}).some((s) => s.status === "posted");
	if (posted) queued[key] = old; // it went out somewhere: keep it, so it's finished or fixed by hand
	else changes.push(`dropped: ${old.title} (${key}), no longer published with share text`);
}

if (!changes.length) {
	console.log("data/unshared.json is up to date.");
} else if (opts.check) {
	console.error(`data/unshared.json is out of date. Run node scripts/queue-posts.mjs and commit it:\n  ${changes.join("\n  ")}`);
	process.exit(1);
} else {
	const sorted = Object.fromEntries(Object.entries(queued).sort(([, a], [, b]) => a.date.localeCompare(b.date)));
	writeFileSync(join(dataDir, "unshared.json"), JSON.stringify(sorted, null, "\t") + "\n");
	console.log(changes.join("\n"));
}
