import type { Plugin, ResolvedConfig, Rollup } from "vite";
import { build } from "vite";
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { FirstViews } from "./entry-server";
import { firstViews, inlineScript, withoutNotes } from "./first-view";

/**
 * Vite plugin: prerender the static first-view shell (X.W11.p3 · COHESION
 * §0ge.1(iii), OD-W11-1(a) LCP-STRUCTURAL).
 *
 * WHY — the LCP element of `/` is the picker plate, and it was a JS-mounted
 * node: it could not paint until the entry chunk, the render-blocking sheet and
 * the boot task had all landed (CI lhr phases: load delay 3,984 ms, render
 * delay 1,945 ms). The plate's HTML is now in the document, so it paints with
 * the stylesheet alone; the client then HYDRATES that markup in place
 * (`createSSRApp`, demo/app/main.ts) — the same tree, adopted, not replaced.
 *
 * HOW — after the gh-pages client build closes, this plugin runs a second,
 * SSR build of the same config over `entry-server.ts`, renders every public
 * address at the default seed in a child process (`render-shell.mjs`, which
 * owns the DOM globals the browser-only modules read at import), and writes the
 * markup of `/` into `#app` of the emitted `index.html`, marked
 * `data-prerendered`. The other renders give the document its first-view table
 * and frames (`first-view.ts`): which files each address needs, asked for from
 * the head, and the drawn plates a link or a return visit paints first. The SSR
 * bundle is scratch and is deleted. Teleports into `body` (the closed popovers'
 * anchors) are written at the end of the body, where hydration finds them; a
 * teleport to any other target is refused, since the shell cannot place it.
 */

const ROOT = path.resolve(import.meta.dirname, "../..");
const ENTRY = path.resolve(import.meta.dirname, "entry-server.ts");
const RENDERER = path.resolve(import.meta.dirname, "render-shell.mjs");
const WORK_DIR = path.resolve(ROOT, "node_modules/.vjs-prerender");
const MOUNT = '<div id="app"></div>';
const BODY_END = "</body>";
const HEAD_START = "<head>";

/**
 * Vite's emitted entry and modulepreload tags (the client module graph), and
 * every tag a plugin marks `data-after-paint` (the glass font corpus, L2).
 */
const GRAPH_TAG =
    /[ \t]*(?:<script type="module" crossorigin src="[^"]+"><\/script>|<link rel="modulepreload" crossorigin href="[^"]+">|<link [^>]*\bdata-after-paint\b[^>]*>)\n?/g;

/**
 * X.W11.p4d L1 (COHESION §0gs.4): the module graph leaves the first paint's
 * fetch set. Vite's tags move, byte-unchanged, into one inert template ahead of
 * the entry's stylesheet. The first-view script beside it writes them back at
 * once on every view but the shell; there the body's first script
 * (demo/app/index.html) does, after first paint. The template used to end the
 * head and the body's script served both, so a client view's scripts waited for
 * the stylesheet: an inline script after a sheet does.
 */
function afterPaintGraph(index: string, table: unknown): string {
    const tags = index.match(GRAPH_TAG) ?? [];
    if (tags.filter((tag) => tag.includes("<script")).length !== 1) {
        throw new Error(
            "[prerender-shell] index.html must carry exactly one entry module script",
        );
    }
    const bare = index.replace(GRAPH_TAG, "");
    const sheets = bare.match(ENTRY_SHEET) ?? [];
    if (sheets.length !== 1) {
        throw new Error("[prerender-shell] index.html must link exactly one entry stylesheet");
    }
    const head =
        `<template id="vjs-after-paint">\n${tags.join("")}</template>\n` +
        `<script type="application/json" id="vjs-views">${JSON.stringify(table)}</script>\n` +
        `${inlineScript("head.js")}\n${sheets[0]}\n${inlineScript("sheets.js")}\n`;
    return bare.replace(ENTRY_SHEET, () => head);
}

/** The SSR bundle renders markup only: every stylesheet is the client build's. */
function stylelessSsr(): Plugin {
    return {
        name: "vjs:prerender-styleless",
        enforce: "pre",
        load(id) {
            if (/\.css(\?|$)/.test(id) || /[?&]type=style(&|$)/.test(id)) return "";
        },
    };
}

/** Vite's emitted stylesheet tags in the client index (the entry's sheets). */
const ENTRY_SHEET = /<link rel="stylesheet" crossorigin href="[^"]+">/g;

export function prerenderShell(): Plugin {
    let config: ResolvedConfig;
    let bundle: Rollup.OutputBundle;
    return {
        name: "vjs:prerender-shell",
        apply: (userConfig, env) => env.command === "build" && !userConfig.build?.ssr,
        configResolved(resolved) {
            config = resolved;
        },
        writeBundle(_options, written) {
            bundle = written;
        },
        async closeBundle(error) {
            // A failed client build has no index.html to write into; rendering
            // anyway replaced the build's own error with this plugin's ENOENT.
            if (error) return;
            await build({
                configFile: path.resolve(ROOT, "vite.config.ts"),
                mode: config.mode,
                logLevel: "warn",
                build: {
                    ssr: ENTRY,
                    outDir: WORK_DIR,
                    emptyOutDir: true,
                    copyPublicDir: false,
                    minify: false,
                },
                // glass-ui 11: each component chunk imports its own sheet,
                // which plain Node cannot load in render-shell.mjs. Bundling
                // glass into the SSR build routes those imports through
                // stylelessSsr, as every first-party sheet already is.
                ssr: { noExternal: [/^@mkbabb\/glass-ui(\/|$)/] },
                plugins: [stylelessSsr()],
            });
            try {
                const server = path.join(WORK_DIR, "entry-server.js");
                const rendered = JSON.parse(
                    execFileSync(process.execPath, [RENDERER, server], {
                        encoding: "utf8",
                        maxBuffer: 64 * 1024 * 1024,
                    }),
                ) as FirstViews;
                const home = rendered.views.find((view) => view.path === "/");
                if (!home?.html.trim()) {
                    throw new Error("[prerender-shell] the first view rendered empty");
                }

                const targets = Object.keys(home.teleports);
                const foreign = targets.filter((target) => target !== "body");
                if (foreign.length > 0) {
                    throw new Error(
                        `[prerender-shell] the first view teleports into ${foreign.join(", ")}; only body is carried`,
                    );
                }

                const indexPath = path.resolve(config.build.outDir, "index.html");
                const index = withoutNotes(readFileSync(indexPath, "utf8"));
                if (index.split(MOUNT).length !== 2) {
                    throw new Error(
                        `[prerender-shell] index.html must carry exactly one ${MOUNT}`,
                    );
                }
                // A body teleport hydrates from the anchors it rendered, scanning
                // the body's children in order; they sit last, after the scripts.
                const body = home.teleports.body ?? "";
                if (index.split(BODY_END).length !== 2) {
                    throw new Error(
                        `[prerender-shell] index.html must carry exactly one ${BODY_END}`,
                    );
                }
                // The shell and every frame carry the sheets of the lazy
                // chunks they show (owner 2026-11-16, the motion law): About's
                // came with its chunk, after first paint, and the card re-laid
                // in one frame (CLS 0.11 to 0.14 at 1440).
                const { table, panes } = firstViews(
                    rendered,
                    bundle,
                    config.root,
                    config.base,
                );
                const templates = [...panes]
                    .map(
                        ([pane, html]) =>
                            `<template data-frame-pane="${pane}">${html}</template>`,
                    )
                    .join("\n");
                const frame = inlineScript("frame.js", {
                    __SPACE_LABELS__: rendered.spaceLabels,
                });
                const shell = afterPaintGraph(index, table)
                    .replace(MOUNT, () => `<div id="app" data-prerendered>${home.html}</div>`)
                    .replace(BODY_END, () => `${templates}\n${frame}\n${body}${BODY_END}`);
                writeFileSync(indexPath, shell);
                // With a 404.html, Pages answers a path the build does not hold
                // with 404 and no long cache, not with the shell as 200: a missing
                // `/assets/*` file is never cached as HTML. The routes are hash
                // routes, so an unknown page still gets the shell and lands home.
                // Its asset URLs are relative (`base: "./"`), so at a nested path
                // (`/no/such/page`) they would miss: the 404 copy resolves them
                // from the site root, where the build is served.
                if (shell.split(HEAD_START).length !== 2) {
                    throw new Error(
                        `[prerender-shell] index.html must carry exactly one ${HEAD_START}`,
                    );
                }
                writeFileSync(
                    path.resolve(config.build.outDir, "404.html"),
                    shell.replace(HEAD_START, `${HEAD_START}<base href="/" />`),
                );
            } finally {
                rmSync(WORK_DIR, { recursive: true, force: true });
            }
        },
    };
}
