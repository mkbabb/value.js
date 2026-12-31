/**
 * The first view's fetch set, inlined in the built head ahead of the
 * stylesheet (`../first-view.ts`). A script after a stylesheet that is still on
 * its way waits for it, so everything the visit needs is asked for here.
 *
 * - `shell` (`/` hydrates its prerendered markup): only its panes' own
 *   sheets. The module graph follows the first paint (the body's first script).
 * - Any other view: the module graph and the linked view's own chunks, now.
 *   Where the view has a drawn frame, the stamp turns from `client` to `frame`.
 *   Under reduced motion the dock is first-paint state and a frame holds none,
 *   so that visit keeps the plain client render.
 */
(function () {
    var root = document.documentElement;
    var path = location.hash.slice(1).split("?")[0].replace(/\/+$/, "") || "/";
    var views = JSON.parse(document.getElementById("vjs-views").textContent);
    var view = (window.__vjsFirstView = views[path] || { files: [], frame: null });
    var shell = root.getAttribute("data-first-view") === "shell";
    if (shell) view.files = view.sheets;
    if (
        !shell &&
        view.frame &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
        root.setAttribute("data-first-view", "frame");
    var tags = "";
    for (var i = 0; i < view.files.length; i++) {
        var file = view.files[i];
        if (/\.css$/.test(file))
            tags += '<link rel="preload" as="style" crossorigin href="' + file + '">';
        else
            tags += '<link rel="modulepreload" crossorigin href="' + file + '">';
    }
    if (!shell) tags += document.getElementById("vjs-after-paint").innerHTML;
    document.write(tags);
})();
