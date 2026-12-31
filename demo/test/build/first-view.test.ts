/**
 * The built document's first view (`scripts/build/first-view.ts`): what each
 * address asks for from the head, and the frame it draws before first paint.
 * The inline scripts run here as they ship, against a document of their shape.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Rollup } from "vite";

import { resolveHydratedBootModel } from "../../app/composables/boot/hydrate";
import { parseUrlSeed } from "../../app/composables/boot/seeded-ground";
import { SPACE_CATALOG, SPACE_CATALOG_ENTRIES } from "../../color-session/space-catalog";
import { firstViews, inlineScript, withoutNotes } from "../../../scripts/build/first-view";

const chunk = (
    fileName: string,
    moduleIds: string[],
    imports: string[] = [],
    css: string[] = [],
    isEntry = false,
) =>
    ({
        type: "chunk",
        fileName,
        moduleIds,
        imports,
        isEntry,
        viteMetadata: { importedCss: new Set(css), importedAssets: new Set() },
    }) as unknown as Rollup.OutputChunk;

const BUNDLE = Object.fromEntries(
    [
        chunk("entry.js", ["/r/main.ts", "/r/Picker.vue"], ["vue.js"], ["entry.css"], true),
        chunk("vue.js", ["/n/vue.js"]),
        chunk("About.js", ["/r/About.vue"], ["vue.js", "hl.js"], ["About.css"]),
        chunk("hl.js", ["/n/hl.js"], [], ["hl.css"]),
        chunk("Mix.js", ["/r/Mix.vue"], ["vue.js", "Card.js"], ["Mix.css"]),
        chunk("Card.js", ["/r/Card.vue"], ["entry.js"]),
        chunk("Blob.js", ["/r/Blob.vue"], [], ["Blob.css"]),
        chunk("Admin.js", ["/r/Admin.vue"]),
    ].map((c) => [c.fileName, c]),
) as Rollup.OutputBundle;

const view = (path: string, name: string, modules: string[], panes: string[]) => ({
    path,
    name,
    html: "",
    teleports: {},
    modules,
    regions: panes.map((pane) => ({ pane, html: `<div data-pane="${pane}"><i>${pane}</i></div>` })),
});
const RENDER = {
    spaceLabels: {},
    views: [
        view("/", "picker", ["Picker.vue", "About.vue"], ["color-picker", "about"]),
        view("/mix", "mix", ["Picker.vue", "Mix.vue"], ["color-picker", "mix"]),
        view("/blob", "blob", ["Picker.vue", "Blob.vue"], ["color-picker", "blob"]),
    ],
};

describe("the table", () => {
    const { table, panes } = firstViews(RENDER, BUNDLE, "/r", "./");

    it("names each view's own files, and never what the entry already holds", () => {
        expect(table["/"]!.files).toEqual(["./About.js", "./About.css", "./hl.js", "./hl.css"]);
        expect(table["/mix"]!.files).toEqual(["./Mix.js", "./Mix.css", "./Card.js"]);
        expect(table["/blob"]!.files).toEqual(["./Blob.js", "./Blob.css"]);
    });

    it("draws a frame for the linked pages, and carries each pane once", () => {
        expect(table["/mix"]!.frame).toEqual({ view: "mix", panes: ["color-picker", "mix"] });
        expect(table["/blob"]!.frame).toBeNull();
        expect([...panes.keys()]).toEqual(["mix"]);
    });
});

/** Runs one of the inline scripts as the document would. */
function run(name: string, tokens?: Record<string, unknown>): string {
    let written = "";
    const code = inlineScript(name, tokens).replace(/^<script>|<\/script>$/g, "");
    const spy = document.write.bind(document);
    document.write = (text: string) => void (written += text);
    try {
        new Function(code)();
    } finally {
        document.write = spy;
    }
    return written;
}

let reduced = false;
function visit(hash: string, stamp: "shell" | "client", stored?: string): void {
    location.hash = hash;
    const record = stored === undefined ? null : JSON.stringify({ inputColor: stored });
    vi.stubGlobal("localStorage", {
        getItem: (key: string) => (key === "color-picker" ? record : null),
    });
    document.documentElement.setAttribute("data-first-view", stamp);
    window.matchMedia = ((query: string) => ({
        matches: reduced && query.includes("reduce"),
    })) as unknown as typeof window.matchMedia;
    (window as unknown as { __vjsUrlSeed: unknown }).__vjsUrlSeed = { parseUrlSeed };
    const { table, panes } = firstViews(RENDER, BUNDLE, "/r", "./");
    const title = '<button aria-label="Select color space"><span>OKLCh</span></button>';
    document.body.innerHTML =
        `<template id="vjs-after-paint"><script type="module" src="entry.js"></script></template>` +
        `<script type="application/json" id="vjs-views">${JSON.stringify(table)}</script>` +
        `<div id="app" data-prerendered><div class="app-layout" data-view="picker"><div class="pane-container" data-stage="color-picker">` +
        `<div data-pane="color-picker">${title}</div><div data-pane="about">${title}</div></div></div></div>` +
        [...panes].map(([p, html]) => `<template data-frame-pane="${p}">${html}</template>`).join("");
}
const stamp = () => document.documentElement.getAttribute("data-first-view");
const LABELS = Object.fromEntries(SPACE_CATALOG_ENTRIES.map(({ id, label }) => [id, label]));

describe("the head's fetch set", () => {
    beforeEach(() => (reduced = false));

    it("the shell asks for its sheets, and leaves every script to follow the paint", () => {
        visit("", "shell");
        const tags = run("head.js");
        expect(stamp()).toBe("shell");
        expect(tags).toContain('as="style" crossorigin href="./About.css"');
        expect(tags).not.toMatch(/modulepreload|<script/);
        expect(run("sheets.js")).toMatch(/rel="stylesheet"[^>]+About\.css.*hl\.css/);
    });

    it("a link asks for the graph and its own chunks, and for no other page's", () => {
        visit("#/mix?space=lab&color=red", "client");
        const tags = run("head.js");
        expect(stamp()).toBe("frame");
        expect(tags).toContain('rel="modulepreload" crossorigin href="./Mix.js"');
        expect(tags).toContain('<script type="module" src="entry.js">');
        expect(tags).not.toMatch(/About|Blob|Admin/);
        expect(run("sheets.js")).toBe('<link rel="stylesheet" crossorigin href="./Mix.css">');
    });

    it("a view with no frame waits for no sheet but the entry's", () => {
        visit("#/blob", "client");
        expect(run("head.js")).toContain("./Blob.js");
        expect(stamp()).toBe("client");
        expect(run("sheets.js")).toBe("");
    });

    it("under reduced motion nothing is drawn ahead of the app", () => {
        reduced = true;
        visit("#/mix", "client");
        run("head.js");
        expect(stamp()).toBe("client");
    });

    it("an address the site does not know still gets the app", () => {
        visit("#/constructor", "client");
        expect(run("head.js")).toBe('<script type="module" src="entry.js"></script>');
        expect(stamp()).toBe("client");
    });
});

describe("the frame", () => {
    beforeEach(() => (reduced = false));
    const draw = () => {
        run("head.js");
        run("frame.js", { __SPACE_LABELS__: LABELS });
    };

    it("stands the linked scene's panes, in order, and lets nothing be pressed", () => {
        visit("#/mix", "client");
        draw();
        const app = document.getElementById("app")!;
        expect(
            [...app.querySelectorAll("[data-pane]")].map((el) => el.getAttribute("data-pane")),
        ).toEqual(["color-picker", "mix"]);
        expect(app.hasAttribute("data-frame")).toBe(true);
        expect(app.hasAttribute("data-prerendered")).toBe(false);
        const layout = app.querySelector<HTMLElement>(".app-layout")!;
        expect(layout.dataset.view).toBe("mix");
        expect(layout.inert).toBe(true);
    });

    it("leaves the hydrated shell alone", () => {
        visit("", "shell");
        const before = document.getElementById("app")!.outerHTML;
        draw();
        expect(document.getElementById("app")!.outerHTML).toBe(before);
    });

    it.each([
        ["#/?space=lab&color=red", undefined],
        ["#/?color=red", undefined],
        ["#/?color=red", "hsl(200 50% 50%)"],
        ["", "oklch(55% 0.16 250deg)"],
        ["", "#336699"],
        ["", "rgba(10, 20, 30, 0.5)"],
        ["", "color(display-p3 0.2 0.4 0.6)"],
        ["", "lab(50% 20 30)"],
    ])("names the space the app will open in (%s, stored %s)", (hash, stored) => {
        visit(hash, "client", stored);
        draw();
        const { selectedColorSpace } = resolveHydratedBootModel().model;
        const titles = [...document.querySelectorAll("#app button > span")].map(
            (el) => el.textContent,
        );
        expect(titles).toEqual([
            SPACE_CATALOG[selectedColorSpace].label,
            SPACE_CATALOG[selectedColorSpace].label,
        ]);
    });

    it("says no name it is not sure of", () => {
        visit("", "client", "rebeccapurple");
        draw();
        expect(document.querySelector("#app button > span")!.textContent!.trim()).toBe("");
    });
});

describe("withoutNotes", () => {
    it("drops the comments and keeps what runs", () => {
        const out = withoutNotes(
            "<head><!-- a\n note --><style>/* why */ a { color: red; }</style>\n" +
                "<script>\n// why\nvar kept = 1;\n</script></head>",
        );
        expect(out).not.toMatch(/note|why/);
        expect(out).toContain("color: red");
        expect(out).toMatch(/var kept\s*=\s*1/);
    });
});
