// fetch() helpers shared by the platform modules.

// An error that says whether the platform definitely posted nothing (definite: true).
export class ShareError extends Error {
	constructor(message, definite) {
		super(message);
		this.definite = definite;
	}
}

// Sends a request and returns the JSON answer.
// Errors before the final request are always definite: nothing was posted yet. For the request
// that creates the post (final: true), only an answer that says the request was refused (4xx) is
// definite; no answer at all, or a server error (5xx), may still have posted.
export async function request(url, init, { final = false, what = url } = {}) {
	let res;
	try {
		res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
	} catch (e) {
		throw new ShareError(`${what}: ${e.message}`, !final);
	}
	const body = await res.text();
	if (!res.ok) {
		const definite = !final || (res.status >= 400 && res.status < 500);
		throw new ShareError(`${what}: ${res.status} ${body.slice(0, 200)}`, definite);
	}
	try {
		return body ? JSON.parse(body) : {};
	} catch {
		throw new ShareError(`${what}: the answer isn't JSON`, !final);
	}
}
