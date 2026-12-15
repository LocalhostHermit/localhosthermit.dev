// Theme toggle with three modes, cycling System -> Light -> Dark.
// The icons are in the button already (layouts/partials/head.html); this shows the current mode's.
// System follows the device's light/dark setting and updates live when it changes.
(function () {
    var KEY = "theme-storage";
    var ORDER = ["system", "light", "dark"];
    var LABEL = { system: "System", light: "Light", dark: "Dark" };

    function current() {
        var saved = localStorage.getItem(KEY);
        return ORDER.indexOf(saved) >= 0 ? saved : "system";
    }

    function apply(mode) {
        // Lets site.css match Archie's dark colours on elements its dark.css doesn't cover.
        document.documentElement.setAttribute("data-theme", mode);
        var dark = document.getElementById("darkModeStyle");
        if (dark) {
            // "system" lets the browser switch the dark stylesheet on and off with the device setting.
            dark.media = mode === "system" ? "(prefers-color-scheme: dark)" : "all";
            dark.disabled = mode === "light";
        }
        var btn = document.getElementById("dark-mode-toggle");
        if (btn) {
            var next = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length];
            var icons = btn.querySelectorAll("[data-mode]");
            for (var i = 0; i < icons.length; i++) icons[i].hidden = icons[i].getAttribute("data-mode") !== mode;
            btn.setAttribute("data-theme", mode);
            btn.setAttribute("aria-label", "Theme: " + LABEL[mode] + ". Switch to " + LABEL[next] + ".");
            btn.title = "Theme: " + LABEL[mode];
        }
    }

    window.setTheme = function (mode) {
        localStorage.setItem(KEY, mode);
        apply(mode);
    };

    window.toggleTheme = function () {
        window.setTheme(ORDER[(ORDER.indexOf(current()) + 1) % ORDER.length]);
    };

    apply(current());
})();
