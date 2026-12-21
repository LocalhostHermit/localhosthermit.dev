// The platforms posts are shared to. Each one is a module exporting an object with:
//   id          the key used in a post's social: front matter and in the record ("bluesky")
//   name        shown in the log
//   setup       what to set up, shown when it isn't
//   configured  (env) → true when its secrets are set
//   limit       the most characters a text may have, the way the platform counts them
//   length      (text) → that count, for the text as written in the front matter
//   preview     (item, text) → what would be posted, for --dry-run
//   post        (item, text, env) → { url } of the new post. Throws an Error with definite: true when
//               the platform answered that nothing was posted (it's retried on the next run), and
//               without it when it's unknown whether the post went out.
// To add a platform, write its module, add it here, and add its limit to
// layouts/partials/check-posts.html so the build checks the text's length too.
import bluesky from "./bluesky.mjs";
import x from "./x.mjs";

export default [
	bluesky,
	x,
];
