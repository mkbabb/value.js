/**
 * Draws the linked view's frame before the first paint, inlined at the end of
 * the built body (`../first-view.ts`). The prerendered `/` gives the shell and
 * the picker; the other panes stand in `<template data-frame-pane>`. The sheet
 * (boot/overture.css) shows the plates and their titles (the plates alone, under
 * a colour of the visitor's) and hides the rest, so
 * the scene stands at its own size with nothing to press that cannot answer.
 * The app mounts over it (demo/app/main.ts).
 */
(function () {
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

    // The words' inks are certified for the opening colour in the stylesheet
    // (foundation.css). Under a linked or a stored colour only the app knows
    // them, so the plates stand alone and the words arrive in their own ink.
    var stored = null;
    try {
        stored = JSON.parse(localStorage.getItem("color-picker")).inputColor;
    } catch (e) { /* none, or unreadable */ }
    if (stored || __vjsUrlSeed.parseUrlSeed(location.hash))
        document.documentElement.setAttribute("data-frame-words", "held");

    layout.inert = true;
    app.removeAttribute("data-prerendered");
    app.setAttribute("data-frame", "");
})();
