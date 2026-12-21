// X: posts the text, a blank line, then the post's link. X makes the link card itself from the
// page's twitter: tags. X charges per post: a post with a link costs $0.20 (docs.x.com pricing,
// December 2026), so it's only used once its four secrets are set. See docs/sharing.md.
// API: https://docs.x.com/x-api/posts/create-post
import { createHmac, randomBytes } from "node:crypto";
import { request, ShareError } from "./http.mjs";

const ENDPOINT = "https://api.x.com/2/tweets";
const LINK_LENGTH = 23; // X counts every link as 23 characters, however long it is

// X's character count: 1 for most characters, 2 for anything outside these ranges (emoji, CJK…),
// and 23 for each link. https://docs.x.com/fundamentals/counting-characters
function weightedLength(text) {
	let length = 0;
	for (const part of text.split(/(https?:\/\/\S+)/)) {
		if (/^https?:\/\//.test(part)) {
			length += LINK_LENGTH;
			continue;
		}
		for (const ch of part.normalize("NFC")) {
			const c = ch.codePointAt(0);
			const light = c <= 0x10ff || (c >= 0x2000 && c <= 0x200d) || (c >= 0x2010 && c <= 0x201f) || (c >= 0x2032 && c <= 0x2037);
			length += light ? 1 : 2;
		}
	}
	return length;
}

const fullText = (item, text) => `${text}\n\n${item.link}`;

// OAuth 1.0a request signing (HMAC-SHA1), as X requires for posting as a user.
// A JSON body isn't part of the signature, so only the oauth_ fields are signed.
function oauthHeader(method, url, env) {
	const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
	const params = {
		oauth_consumer_key: env.X_API_KEY,
		oauth_nonce: randomBytes(16).toString("hex"),
		oauth_signature_method: "HMAC-SHA1",
		oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
		oauth_token: env.X_ACCESS_TOKEN,
		oauth_version: "1.0",
	};
	const paramString = Object.keys(params).sort().map((k) => `${enc(k)}=${enc(params[k])}`).join("&");
	const base = [method, enc(url), enc(paramString)].join("&");
	const key = `${enc(env.X_API_SECRET)}&${enc(env.X_ACCESS_TOKEN_SECRET)}`;
	params.oauth_signature = createHmac("sha1", key).update(base).digest("base64");
	return "OAuth " + Object.keys(params).sort().map((k) => `${enc(k)}="${enc(params[k])}"`).join(", ");
}

export default {
	id: "x",
	name: "X",
	setup: "add the secrets X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN and X_ACCESS_TOKEN_SECRET",
	configured: (env) => Boolean(env.X_API_KEY && env.X_API_SECRET && env.X_ACCESS_TOKEN && env.X_ACCESS_TOKEN_SECRET),
	limit: 280,
	// The count includes the blank line and link that are added, so the limit is X's own 280.
	length: (text) => weightedLength(`${text}\n\nhttps://x`),

	preview: (item, text) => ({ text: fullText(item, text) }),

	async post(item, text, env) {
		const created = await request(ENDPOINT, {
			method: "POST",
			headers: { authorization: oauthHeader("POST", ENDPOINT, env), "content-type": "application/json" },
			body: JSON.stringify({ text: fullText(item, text) }),
		}, { final: true, what: "posting" });
		const id = created.data?.id;
		if (!id) throw new ShareError("posting: the answer has no post id", false);
		return { url: `https://x.com/LocalhostHermit/status/${id}` };
	},

	weightedLength, oauthHeader, // exported for tests
};
