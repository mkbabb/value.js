/**
 * The drawn view's own sheets, inlined after the entry's so the cascade keeps
 * the order the chunks would give it. A view with nothing drawn waits for none.
 */
(function () {
    if (document.documentElement.getAttribute("data-first-view") === "client") return;
    var files = window.__vjsFirstView.files;
    for (var i = 0; i < files.length; i++)
        if (/\.css$/.test(files[i]))
            document.write('<link rel="stylesheet" crossorigin href="' + files[i] + '">');
})();
