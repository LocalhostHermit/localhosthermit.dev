// Bluesky: posts the text, with a link card (title, summary and image) when the item has a link.
// Needs the GitHub Actions secret BLUESKY_APP_PASSWORD and the variable BLUESKY_HANDLE
// (localhosthermit.dev). See docs/sharing.md.
// API: https://docs.bsky.app/docs/advanced-guides/posts
import { request, ShareError } from "./http.mjs";

const SERVICE = "https://bsky.social";
const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
const MAX_IMAGE_BYTES = 1_000_000; // Bluesky's limit for a card image

// Makes links and #tags already in the text clickable. Bluesky needs their positions as UTF-8
// byte offsets. Nothing is added to the text.
function facets(text) {
	const bytes = (s) => new TextEncoder().encode(s).length;
	const found = [];
	for (const m of text.matchAll(/https?:\/\/[^\s]+/g)) {
		const uri = m[0].replace(/[.,;:!?)\]]+$/, "");
		found.push({ start: m.index, end: m.index + uri.length, feature: { $type: "app.bsky.richtext.facet#link", uri } });
	}
	for (const m of text.matchAll(/(^|\s)#([^\s#.,;:!?()[\]]+)/g)) {
		const tag = m[2];
		if (/^\d+$/.test(tag)) continue; // "#1" isn't a tag
		const start = m.index + m[1].length;
		found.push({ start, end: start + 1 + tag.length, feature: { $type: "app.bsky.richtext.facet#tag", tag } });
	}
	return found.map(({ start, end, feature }) => ({
		index: { byteStart: bytes(text.slice(0, start)), byteEnd: bytes(text.slice(0, end)) },
		features: [feature],
	}));
}

function card(item) {
	return {
		$type: "app.bsky.embed.external",
		external: { uri: item.link, title: item.title, description: item.summary.slice(0, 300) },
	};
}

export default {
	id: "bluesky",
	name: "Bluesky",
	setup: "add the secret BLUESKY_APP_PASSWORD and the variable BLUESKY_HANDLE",
	configured: (env) => Boolean(env.BLUESKY_HANDLE && env.BLUESKY_APP_PASSWORD),
	limit: 300,
	length: (text) => [...graphemes.segment(text)].length,

	preview: (item, text) => (item.link ? { text, card: { ...card(item).external, image: item.image } } : { text }),

	async post(item, text, env) {
		const session = await request(`${SERVICE}/xrpc/com.atproto.server.createSession`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ identifier: env.BLUESKY_HANDLE, password: env.BLUESKY_APP_PASSWORD }),
		}, { what: "signing in" });
		const auth = { authorization: `Bearer ${session.accessJwt}` };

		// The card image. If it can't be fetched or is too big, the card goes out without one.
		const embed = item.link ? card(item) : undefined;
		if (embed) {
			try {
				const res = await fetch(item.image, { signal: AbortSignal.timeout(30_000) });
				const image = Buffer.from(await res.arrayBuffer());
				if (!res.ok) throw new Error(`${res.status}`);
				if (image.length > MAX_IMAGE_BYTES) throw new Error(`${image.length} bytes, over ${MAX_IMAGE_BYTES}`);
				const upload = await request(`${SERVICE}/xrpc/com.atproto.repo.uploadBlob`, {
					method: "POST",
					headers: { ...auth, "content-type": res.headers.get("content-type") || "image/png" },
					body: image,
				}, { what: "uploading the card image" });
				embed.external.thumb = upload.blob;
			} catch (e) {
				console.log(`  Bluesky: no card image (${item.image}: ${e.message})`);
			}
		}

		const created = await request(`${SERVICE}/xrpc/com.atproto.repo.createRecord`, {
			method: "POST",
			headers: { ...auth, "content-type": "application/json" },
			body: JSON.stringify({
				repo: session.did,
				collection: "app.bsky.feed.post",
				record: {
					$type: "app.bsky.feed.post",
					text,
					facets: facets(text),
					embed,
					langs: ["en"],
					createdAt: new Date().toISOString(),
				},
			}),
		}, { final: true, what: "posting" });
		const rkey = created.uri?.split("/").pop();
		if (!rkey) throw new ShareError("posting: the answer has no post URI", false);
		return { url: `https://bsky.app/profile/${session.handle ?? env.BLUESKY_HANDLE}/post/${rkey}` };
	},

	facets, // exported for tests
};
