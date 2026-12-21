// X's secrets for a test run, and a fake gh CLI. The fake gh saves what X_REFRESH_TOKEN is set to
// in a file, which the fake X token endpoint (mock-fetch.mjs) takes as the one valid refresh
// token, so a run that doesn't save the new one fails on the next run, as on X.
import { mkdirSync, writeFileSync, chmodSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function xEnv(dir, { ghFails = false } = {}) {
	const bin = join(dir, "bin");
	mkdirSync(bin, { recursive: true });
	writeFileSync(join(bin, "gh"), ghFails
		? "#!/bin/sh\necho 'HTTP 403: Resource not accessible' >&2\nexit 1\n"
		: '#!/bin/sh\n[ "$1 $2 $3" = "secret set X_REFRESH_TOKEN" ] || exit 2\ncat > "$MOCK_X_REFRESH"\n');
	chmodSync(join(bin, "gh"), 0o755);
	const refresh = join(dir, "x-refresh-token");
	return {
		PATH: `${bin}:${process.env.PATH}`,
		MOCK_X_REFRESH: refresh,
		MOCK_X_SIGNINS: join(dir, "x-signins.log"),
		X_CLIENT_ID: "cid", X_CLIENT_SECRET: "csecret", X_SECRETS_TOKEN: "github-token", GITHUB_REPOSITORY: "LocalhostHermit/localhosthermit.dev",
		get X_REFRESH_TOKEN() { return readCurrent(refresh); },
	};
}

// Starts each test directory with refresh token "r0".
function readCurrent(file) {
	try {
		return readFileSync(file, "utf8");
	} catch {
		writeFileSync(file, "r0");
		return "r0";
	}
}
