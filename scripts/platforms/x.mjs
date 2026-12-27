// X: posts the text, then a blank line and the item's link if it has one. X makes the link card
// itself from the page's twitter: tags. X charges per post: a post with a link costs $0.20 (docs.x.com pricing,
// December 2026), so it's only used once its secrets are set. See docs/sharing.md.
// API: https://docs.x.com/x-api/posts/create-post
//
// It signs in with OAuth 2.0 as @LocalhostHermit (apps created since December 2026 can't use
// OAuth 1.0a). An access token lasts about 2 hours, so each run trades the refresh token
// (secret X_REFRESH_TOKEN) for a new access token. X then replaces the refresh token, so the new
// one is saved to the secret straight away, with the gh CLI and the token in X_SECRETS_TOKEN.
// scripts/x-login.mjs gets the first refresh token.
import { execFileSync } from "node:child_process";
import { request, ShareError } from "./http.mjs";

const ENDPOINT = "https://api.x.com/2/tweets";
const TOKEN_ENDPOINT = "https://api.x.com/2/oauth2/token";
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

const fullText = (item, text) => (item.link ? `${text}\n\n${item.link}` : text);

// The refresh token saved for the next run: in the X_REFRESH_TOKEN secret of the repo running
// the workflow. gh reads the value from stdin, so it never appears in a command line or the log.
function saveRefreshToken(token, env) {
	try {
		execFileSync("gh", ["secret", "set", "X_REFRESH_TOKEN", "--repo", env.GITHUB_REPOSITORY], {
			input: token,
			env: { ...process.env, GH_TOKEN: env.X_SECRETS_TOKEN },
			stdio: ["pipe", "ignore", "pipe"],
		});
	} catch (e) {
		throw new ShareError(`saving the new refresh token: ${String(e.stderr || e.message).trim().slice(0, 200)}. `
			+ "X_REFRESH_TOKEN no longer works; get a new one with node scripts/x-login.mjs", true);
	}
}

// One access token per run, shared by every post in it.
let accessToken;
async function signIn(env) {
	if (accessToken) return accessToken;
	const answer = await request(TOKEN_ENDPOINT, {
		method: "POST",
		headers: {
			authorization: `Basic ${Buffer.from(`${env.X_CLIENT_ID}:${env.X_CLIENT_SECRET}`).toString("base64")}`,
			"content-type": "application/x-www-form-urlencoded",
		},
		body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: env.X_REFRESH_TOKEN, client_id: env.X_CLIENT_ID }),
	}, { what: "signing in" });
	if (!answer.access_token || !answer.refresh_token) throw new ShareError("signing in: the answer has no tokens", true);
	saveRefreshToken(answer.refresh_token, env); // before posting: the old one has stopped working
	accessToken = answer.access_token;
	return accessToken;
}

export default {
	id: "x",
	name: "X",
	setup: "add the secrets X_CLIENT_ID, X_CLIENT_SECRET, X_REFRESH_TOKEN and X_SECRETS_TOKEN",
	configured: (env) => Boolean(env.X_CLIENT_ID && env.X_CLIENT_SECRET && env.X_REFRESH_TOKEN && env.X_SECRETS_TOKEN),
	limit: 280,
	// The count includes the blank line and link that are added, so the limit is X's own 280.
	length: (text, item) => weightedLength(item.link ? `${text}\n\nhttps://x` : text),

	preview: (item, text) => ({ text: fullText(item, text) }),

	async post(item, text, env) {
		const token = await signIn(env);
		const created = await request(ENDPOINT, {
			method: "POST",
			headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
			body: JSON.stringify({ text: fullText(item, text) }),
		}, { final: true, what: "posting" });
		const id = created.data?.id;
		if (!id) throw new ShareError("posting: the answer has no post id", false);
		return { url: `https://x.com/LocalhostHermit/status/${id}` };
	},

	weightedLength, // exported for tests
};
