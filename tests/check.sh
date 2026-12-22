#!/usr/bin/env bash
# Checks the build's post rules and the feeds. Run from anywhere: tests/check.sh
# Each case copies the site to a temporary folder, adds one post, builds it, and checks the
# build passes or fails with the expected message. Nothing in the repo is changed.
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
failures=0

# build_with <name> <post front matter> → builds the site plus that post; prints the build's output.
build_with() {
	local dir="$work/$1"
	rsync -a --exclude .git --exclude public --exclude resources "$repo/" "$dir/"
	printf -- '---\ntitle: Test post\ndate: 2026-12-01\n%s\n---\nBody.\n' "$2" > "$dir/content/posts/test-post.md"
	(cd "$dir" && hugo --destination "$dir/out" 2>&1) || true
}

expect_error() { # <name> <expected text> <front matter>
	local out; out="$(build_with "$1" "$3")"
	if grep -qF -- "$2" <<<"$out"; then echo "ok    $1"; else echo "FAIL  $1: expected \"$2\" in:"; echo "$out" | tail -3; failures=$((failures + 1)); fi
}
expect_pass() { # <name> <front matter>
	local out; out="$(build_with "$1" "$2")"
	if grep -q ERROR <<<"$out"; then echo "FAIL  $1:"; echo "$out" | tail -3; failures=$((failures + 1)); else echo "ok    $1"; fi
}

expect_error "no categories"       "no categories"               ''
expect_error "empty categories"    "no categories"               'categories: []'
expect_error "unknown category"    'unknown category "persona"'  'categories: [blog, persona]'
expect_error "not a list"          "categories: must be a list"  'categories: crdesk'
expect_error "listed twice"        "lists a category twice"      'categories: [crdesk, crdesk]'
expect_error "old category field"  "category: is now categories:" 'category: blog'
expect_error "unknown platform"    'unknown platform "twitter"'  $'categories: [blog]\nsocial:\n  twitter: "Hi"'
expect_error "one text for all"    "must list one text per platform" $'categories: [blog]\nsocial: "Hi"'
expect_error "empty text"          "social.x is empty"           $'categories: [blog]\nsocial:\n  x: ""'
expect_error "bluesky too long"    "social.bluesky is 301 characters" "categories: [blog]
social:
  bluesky: \"$(printf 'a%.0s' $(seq 301))\""
expect_error "x too long"          "social.x is 256 characters"  "categories: [blog]
social:
  x: \"$(printf 'a%.0s' $(seq 256))\""
# 200 letters + 28 emoji: 228 code points, but X counts each emoji as 2, so 256.
expect_error "x counts emoji as 2" "social.x is 256 characters"  "categories: [blog]
social:
  x: \"$(printf 'a%.0s' $(seq 200))$(printf '👋%.0s' $(seq 28))\""
# A link counts 23 whatever its length: 232 letters + space + a 60-character link = 256.
expect_error "x counts links as 23" "social.x is 256 characters" "categories: [blog]
social:
  x: \"$(printf 'a%.0s' $(seq 232)) https://example.com/$(printf 'b%.0s' $(seq 40))\""
expect_pass  "at the limits"       "categories: [crdesk]
social:
  bluesky: \"$(printf 'a%.0s' $(seq 300))\"
  x: \"$(printf 'a%.0s' $(seq 255))\""
expect_pass  "no social text"      'categories: [almost-arc]'
expect_pass  "blog and a project"  'categories: [blog, almost-arc]'

# The sample posts: each feed lists the right ones, and the draft is left out.
samples="$work/samples"
(cd "$repo" && hugo -e samples --destination "$samples" >/dev/null 2>&1)
# Only the sample posts are counted: the samples build also has the site's real posts.
count() { grep -c "<link>[^<]*/posts/sample-" "$samples/$1" || true; }
check_count() { # <feed> <expected items>
	local n; n="$(count "$1")"
	if [ "$n" = "$2" ]; then echo "ok    $1: item count $n"; else echo "FAIL  $1: item count $n, expected $2"; failures=$((failures + 1)); fi
}
check_count rss.xml 3
check_count blog/rss.xml 1
check_count projects/crdesk/rss.xml 2 # the crdesk release, and the blog post that's also in crdesk
check_count projects/almost-arc/rss.xml 1
# A post in two categories lists both in the full feed.
if grep -A12 "/posts/sample-blog-bluesky-only/</link>" "$samples/rss.xml" | tr -d '\t\n' | grep -q "<category>blog</category><category>crdesk</category>"; then
	echo "ok    a post in two categories has both in the feed"
else echo "FAIL  a post in two categories doesn't have both in the feed"; failures=$((failures + 1)); fi
if grep -q "a draft" "$samples/rss.xml"; then echo "FAIL  the draft is in the feed"; failures=$((failures + 1)); else echo "ok    the draft is left out"; fi

# Link preview images: one og:image per page; a post gets its generated image, which the feed's
# card image matches; other pages get og.png.
og() { grep -o '<meta property="og:image" content="[^"]*"' "$samples/$1" | sed 's/.*content="//; s/"$//'; }
check_image() { # <page> <pattern the og:image must match>
	local urls; urls="$(og "$1")"
	if [ "$(printf '%s\n' "$urls" | grep -c .)" != 1 ]; then echo "FAIL  $1: $(printf '%s\n' "$urls" | grep -c .) og:image tags"; failures=$((failures + 1))
	elif ! printf '%s' "$urls" | grep -qE "$2"; then echo "FAIL  $1: og:image $urls"; failures=$((failures + 1))
	else echo "ok    $1: og:image ${urls##*/}"; fi
}
check_image index.html '/og\.png$'
check_image projects/crdesk/index.html '/og\.png$'
check_image posts/sample-crdesk-release/index.html '/images/og-post_hu_[0-9a-f]+\.png$'
post_image="$(og posts/sample-crdesk-release/index.html)"
if [ -f "$samples/images/${post_image##*/}" ] && grep -q "<lh:image>$post_image</lh:image>" "$samples/rss.xml"; then
	echo "ok    the post's image is built, and the feed's card uses it"
else echo "FAIL  the post's image is missing, or the feed's card uses another"; failures=$((failures + 1)); fi

# "Shared on" links, from the sample files in tests/sample-data/.
shared() { { grep -A2 '<div class="meta shared-on">' "$samples/posts/$1/index.html" || true; } | { grep -o 'title="On [^"]*"' || true; } | sed 's/title="On //; s/"//' | tr '\n' ' ' | sed 's/ $//'; }
check_shared() { # <post> <expected platforms, space separated>
	local got; got="$(shared "$1")"
	if [ "$got" = "$2" ]; then echo "ok    $1: shared on '${got}'"; else echo "FAIL  $1: shared on '${got}', expected '$2'"; failures=$((failures + 1)); fi
}
check_shared sample-crdesk-release "Bluesky X"
check_shared sample-blog-bluesky-only "Bluesky"
check_shared sample-almost-arc-not-shared ""

if [ "$failures" -gt 0 ]; then echo "$failures check(s) failed"; exit 1; fi
echo "all checks passed"
