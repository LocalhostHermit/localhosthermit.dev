#!/usr/bin/env node
// Signs in to X as @LocalhostHermit once, and saves the refresh token that sharing uses to the
// repo's X_REFRESH_TOKEN secret. Run it in a terminal, when setting X up or after
// X_REFRESH_TOKEN stopped working:
//   node scripts/x-login.mjs
// It asks for the app's Client ID and Client Secret (OAuth 2.0 keys in the X console; the secret
// isn't shown as you type), prints a link to open in a browser signed in as @LocalhostHermit,
// then asks for the address the browser ends up on after "Authorize app". That address is
// http://127.0.0.1:8721/callback?…, which nothing serves, so the browser shows an error page:
// copy it from the address bar. It works from any device for that reason.
// The app's callback URL must include http://127.0.0.1:8721/callback. Saving the secret uses the
// gh CLI, signed in as LocalhostHermit. The tokens are never printed.
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline/promises";

const REPO = "LocalhostHermit/localhosthermit.dev";
const ACCOUNT = "LocalhostHermit";
const REDIRECT = "http://127.0.0.1:8721/callback";
const SCOPES = "tweet.read tweet.write users.read offline.access"; // offline.access: a refresh token

// Reads a line; with hidden set, what's typed isn't shown.
async function ask(question, hidden = false) {
	const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
	if (hidden) rl._writeToOutput = (s) => { if (s.startsWith(question)) process.stdout.write(question); };
	const answer = await rl.question(question);
	rl.close();
	if (hidden) process.stdout.write("\n");
	return answer.trim();
}

const clientId = await ask("Client ID: ");
const clientSecret = await ask("Client Secret (hidden): ", true);
if (!clientId || !clientSecret) throw new Error("both are needed");

const verifier = randomBytes(32).toString("base64url");
const state = randomBytes(16).toString("hex");
const authorize = new URL("https://x.com/i/oauth2/authorize");
authorize.search = new URLSearchParams({
	response_type: "code",
	client_id: clientId,
	redirect_uri: REDIRECT,
	scope: SCOPES,
	state,
	code_challenge: createHash("sha256").update(verifier).digest("base64url"),
	code_challenge_method: "S256",
});
console.log(`\nOpen this link, signed in to X as @${ACCOUNT}, and click "Authorize app":\n\n${authorize}\n`);

const back = new URL(await ask("Paste the address the browser ended up on: "));
if (back.searchParams.get("state") !== state) throw new Error("that address is from another sign-in; run this again");
const code = back.searchParams.get("code");
if (!code) throw new Error(`X didn't authorize: ${back.searchParams.get("error") ?? "no code in the address"}`);

const basic = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
const res = await fetch("https://api.x.com/2/oauth2/token", {
	method: "POST",
	headers: { authorization: basic, "content-type": "application/x-www-form-urlencoded" },
	body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, code_verifier: verifier, client_id: clientId }),
});
const tokens = await res.json().catch(() => ({}));
if (!res.ok || !tokens.refresh_token) {
	throw new Error(`X refused the sign-in: ${res.status} ${tokens.error_description ?? tokens.error ?? ""}`);
}

const me = await (await fetch("https://api.x.com/2/users/me", { headers: { authorization: `Bearer ${tokens.access_token}` } })).json();
if (me.data?.username?.toLowerCase() !== ACCOUNT.toLowerCase()) {
	throw new Error(`signed in as @${me.data?.username ?? "?"}, not @${ACCOUNT}; nothing was saved`);
}

execFileSync("gh", ["secret", "set", "X_REFRESH_TOKEN", "--repo", REPO], { input: tokens.refresh_token, stdio: ["pipe", "inherit", "inherit"] });
console.log(`Signed in as @${me.data.username}; saved X_REFRESH_TOKEN in ${REPO}.`);
