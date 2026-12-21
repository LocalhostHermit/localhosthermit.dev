// Replaces fetch() for tests/share.test.mjs, so the sharing scripts run against fake platform APIs.
// Loaded with node --import. Nothing leaves the machine.
//   MOCK_MODE  "ok" (default) | "refuse" (the platform answers 400) | "no-answer" (the connection drops)
//              The mode only affects the request that creates a post.
//   MOCK_LOG   a file; each created post is appended to it as one JSON line
//   MOCK_RELEASES  a JSON file: { "<owner>/<repo>": [GitHub release objects] }, for GitHub's releases API
//   MOCK_X_REFRESH  a file holding X's one valid refresh token (see fake-x.mjs)
//   MOCK_X_SIGNINS  a file; each X sign-in is appended to it as one line
import { appendFileSync } from "node:fs";
import { readFileSync, existsSync } from "node:fs";

let xAccessToken = 0; // the last access token the fake X gave out

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

globalThis.fetch = async (input, init = {}) => {
	const url = new URL(input);
	const mode = process.env.MOCK_MODE || "ok";
	const create = (body) => {
		if (mode === "no-answer") throw new TypeError("fetch failed");
		if (mode === "refuse") return json({ error: "InvalidRequest", message: "refused by the mock" }, 400);
		appendFileSync(process.env.MOCK_LOG, JSON.stringify({ host: url.host, body }) + "\n");
		return null;
	};
	switch (`${url.host}${url.pathname}`) {
		case "localhosthermit.dev/og.png":
			return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png" } });
		case "bsky.social/xrpc/com.atproto.server.createSession":
			return json({ accessJwt: "jwt", did: "did:plc:test", handle: "localhosthermit.bsky.social" });
		case "bsky.social/xrpc/com.atproto.repo.uploadBlob":
			return json({ blob: { $type: "blob", ref: { $link: "bafy" }, mimeType: "image/png", size: 4 } });
		case "bsky.social/xrpc/com.atproto.repo.createRecord":
			return create(JSON.parse(init.body)) ?? json({ uri: `at://did:plc:test/app.bsky.feed.post/${Date.now()}`, cid: "c" });
		case "api.x.com/2/oauth2/token": {
			const form = new URLSearchParams(init.body);
			const valid = readFileSync(process.env.MOCK_X_REFRESH, "utf8");
			if (init.headers?.authorization !== `Basic ${Buffer.from("cid:csecret").toString("base64")}`) return json({ error: "unauthorized_client" }, 401);
			if (form.get("grant_type") !== "refresh_token" || form.get("refresh_token") !== valid) return json({ error: "invalid_request" }, 400);
			appendFileSync(process.env.MOCK_X_SIGNINS, "sign-in\n");
			xAccessToken++;
			return json({ token_type: "bearer", expires_in: 7200, access_token: `at-${xAccessToken}`, refresh_token: `${valid}+`, scope: "tweet.write" });
		}
		case "api.x.com/2/tweets":
			if (!xAccessToken || init.headers?.authorization !== `Bearer at-${xAccessToken}`) return json({ title: "Unauthorized" }, 401);
			return create(JSON.parse(init.body)) ?? json({ data: { id: String(Date.now()), text: "" } }, 201);
		case `api.github.com${url.pathname.match(/^\/repos\/[^/]+\/[^/]+\/releases\/tags\/[^/]+$/)?.[0]}`: {
			const file = process.env.MOCK_RELEASES;
			const all = file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
			const [, , owner, repo, , , tag] = url.pathname.split("/");
			const release = (all[`${owner}/${repo}`] ?? []).find((r) => r.tag_name === decodeURIComponent(tag));
			return release ? json(release) : json({ message: "Not Found" }, 404);
		}
		default:
			throw new Error(`the mock has no answer for ${url}`);
	}
};
