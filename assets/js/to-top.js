// Back-to-top button: hidden until the page is scrolled 400px down, and scrolls back
// smoothly unless the visitor prefers reduced motion. Without this script the button is always
// shown and its href="#" jumps to the top.
(function () {
    var button = document.querySelector(".to-top");
    if (!button) return;
    function update() {
        button.classList.toggle("is-hidden", window.scrollY < 400);
    }
    button.addEventListener("click", function (event) {
        event.preventDefault();
        var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        document.querySelector("header a").focus({ preventScroll: true });
    });
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
})();
