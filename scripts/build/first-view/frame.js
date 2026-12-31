/**
 * Draws the linked view's frame before the first paint, inlined at the end of
 * the built body (`../first-view.ts`). The prerendered `/` gives the shell and
 * the picker; the other panes stand in `<template data-frame-pane>`. The sheet
 * (boot/overture.css) shows the plates and their titles and hides the rest, so
 * the scene stands at its own size with nothing to press that cannot answer.
 * The app mounts over it (demo/app/main.ts).
 */
(function (labels) {
    if (document.documentElement.getAttribute("data-first-view") !== "frame") return;
    var app = document.getElementById("app");
    var layout = app.querySelector(".app-layout");
    var row = app.querySelector(".pane-container");
    var frame = window.__vjsFirstView.frame;

    var drawn = {};
    for (var i = row.children.length; i--; )
        drawn[row.children[i].getAttribute("data-pane")] = row.removeChild(row.children[i]);
    for (i = 0; i < frame.panes.length; i++) {
        var pane = frame.panes[i];
        var held = document.querySelector('template[data-frame-pane="' + pane + '"]');
        row.appendChild(held ? held.content.firstElementChild : drawn[pane]);
    }
    layout.setAttribute("data-view", frame.view);
    row.setAttribute("data-stage", frame.panes[0]);

    // The space titles name the space the colour is shown in, read as hydrate
    // reads it (boot/hydrate.ts): the link's own space, else the space the
    // stored colour is written in, else the opening colour's. A spelling this
    // does not know leaves the title to the app.
    var linked = __vjsUrlSeed.parseUrlSeed(location.hash);
    var space = linked && linked.space;
    if (!space) {
        var stored = null;
        try {
            stored = JSON.parse(localStorage.getItem("color-picker")).inputColor;
        } catch (e) { /* none, or unreadable */ }
        var named =
            typeof stored === "string" &&
            /^\s*(#|color\(\s*[\w-]+|[a-z]+(?=\())/i.exec(stored);
        space = !stored
            ? "oklch"
            : named
              ? named[1].toLowerCase().replace(/^#$/, "hex").replace(/^color\(\s*/, "").replace(/^(rgb|hsl)a$/, "$1")
              : "";
    }
    var titles = app.querySelectorAll('[aria-label="Select color space"] > span');
    for (i = 0; i < titles.length; i++) titles[i].textContent = labels[space] || "\u00a0";

    layout.inert = true;
    app.removeAttribute("data-prerendered");
    app.setAttribute("data-frame", "");
})(__SPACE_LABELS__);
