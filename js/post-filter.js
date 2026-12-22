// The category filter on /posts/ (partials/category-filter.html): shows only the posts in the chosen
// category (a post can be in several), without reloading, points the title's RSS icon at that category's feed, and keeps the
// choice in the address (?category=<id>), so a filtered list can be linked to and reloaded.
// Without this script the filter stays hidden and every post is listed.
(function () {
    var nav = document.querySelector(".category-filter");
    if (!nav) return;
    var links = nav.querySelectorAll("a[data-category]");
    var rows = document.querySelectorAll(".post-list li[data-categories]");
    var empty = document.querySelector(".category-empty");
    var rss = document.querySelector(".page-title .rss-link");
    var allFeed = rss && rss.getAttribute("href");

    function show(category, link) {
        link = link || nav.querySelector('a[data-category="' + CSS.escape(category) + '"]') || links[0];
        category = link.dataset.category;
        links.forEach(function (l) {
            if (l === link) l.setAttribute("aria-current", "true"); else l.removeAttribute("aria-current");
        });
        var shown = 0;
        rows.forEach(function (row) {
            var match = !category || row.dataset.categories.split(" ").indexOf(category) !== -1;
            row.hidden = !match;
            if (match) shown++;
        });
        if (empty) empty.hidden = shown > 0;
        if (rss) rss.setAttribute("href", link.dataset.feed || allFeed);
    }

    links.forEach(function (link) {
        link.addEventListener("click", function (event) {
            event.preventDefault();
            show(link.dataset.category, link);
            history.replaceState(null, "", link.href);
        });
    });
    nav.hidden = false;
    show(new URL(location.href).searchParams.get("category") || "");
})();
