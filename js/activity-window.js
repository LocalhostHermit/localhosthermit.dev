// /activity/ (layouts/_default/activity.html): opens the newest month with any items, the months
// that reach into the last 15 days (today and the 14 before it, by the visitor's date) and the
// years holding them, and closes the rest. The build made the same choice with its own date; this
// redoes it for builds a day or more old. Runs once on load, so it never undoes a visitor's clicks.
(function () {
    var since = new Date();
    since.setDate(since.getDate() - 14);
    var pad = function (n) { return String(n).padStart(2, "0"); };
    var sinceText = since.getFullYear() + "-" + pad(since.getMonth() + 1) + "-" + pad(since.getDate());
    document.querySelectorAll("details.activity-year").forEach(function (year) {
        var anyOpen = false;
        year.querySelectorAll("details.activity-month").forEach(function (month) {
            month.open = "newest" in month.dataset || month.dataset.end >= sinceText;
            if (month.open) anyOpen = true;
        });
        year.open = anyOpen;
    });
})();
