import { readFileSync } from "node:fs";
import path from "node:path";
import { minifySync, type Rollup } from "vite";

import { chunkOf, documentEntry, lazyFiles } from "./chunk-graph";
import type { FirstViews } from "./entry-server";

/**
 * What the built document knows about each public address before any module
 * runs: the files the view needs beyond the entry's graph, and, for the views
 * with a drawn frame, the panes that stand in it.
 *
 * The frames are cut from the same server render `/` hydrates from, so a frame
 * is the scene at its own size. `/` itself is in the list for the visits its
 * prerendered markup cannot serve (a stored colour, or one in the address).
 */

/** The views that paint a frame. The workbench and scene views (Generate,
 *  Gradient, Atmosphere, Blob) wait for the whole scene, as they always have. */
const FRAMED: readonly string[] = ["/", "/palettes", "/browse", "/extract", "/mix"];

export interface FirstView {
    /** Root-relative to the document, scripts and sheets, in the order needed. */
    files: string[];
    /** The sheets of the drawn panes' own chunks: all the shell waits for. The
     *  rest follow with the app's chunks, after the paint. */
    sheets: string[];
    frame: { view: string; panes: string[] } | null;
}

/** The table the head reads, and the pane markup the frames need besides `/`'s. */
export function firstViews(
    { views }: FirstViews,
    bundle: Rollup.OutputBundle,
    root: string,
    base: string,
): { table: Record<string, FirstView>; panes: Map<string, string> } {
    const entry = documentEntry(bundle);
    const home = views.find((view) => view.path === "/");
    if (home === undefined) throw new Error("[first-view] `/` was not rendered");
    const drawnAtHome = new Set(home.regions.map(({ pane }) => pane));

    const panes = new Map<string, string>();
    const table: Record<string, FirstView> = {};
    for (const view of views) {
        const chunks = view.modules.flatMap(
            (module) => chunkOf(bundle, path.resolve(root, module)) ?? [],
        );
        let frame: FirstView["frame"] = null;
        if (FRAMED.includes(view.path)) {
            frame = { view: view.name, panes: view.regions.map(({ pane }) => pane) };
            for (const { pane, html } of view.regions)
                if (!drawnAtHome.has(pane)) panes.set(pane, html);
        }
        const files = lazyFiles(bundle, [...new Set(chunks)], entry).map((file) => base + file);
        const own = new Set(
            chunks.flatMap((chunk) =>
                [...(chunk.viteMetadata?.importedCss ?? [])].map((file) => base + file),
            ),
        );
        table[view.path] = {
            files,
            sheets: files.filter((file) => own.has(file)),
            frame,
        };
    }
    return { table, panes };
}

const source = (name: string) =>
    readFileSync(path.resolve(import.meta.dirname, "first-view", name), "utf8");

/** One of the first view's inline scripts, minified. */
export function inlineScript(name: string): string {
    return `<script>${minifyInline(source(name))}</script>`;
}

function minifyInline(code: string): string {
    const { code: small, errors } = minifySync("inline.js", code, {
        compress: { target: "es2020" },
        mangle: { toplevel: false },
    });
    if (errors.length > 0)
        throw new Error(`[first-view] an inline script does not parse: ${errors[0]!.message}`);
    return small.trim().replaceAll("</script", "<\\/script");
}

/**
 * The document without its authors' notes. Every address waits on these bytes,
 * and the HTML comments and the inline scripts' and sheets' own were a third of
 * them. Run before any rendered markup goes in: Vue's hydration anchors are
 * comments too.
 */
export function withoutNotes(html: string): string {
    return html
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/<script>([\s\S]*?)<\/script>/g, (_, code: string) => `<script>${minifyInline(code)}</script>`)
        .replace(/<style>([\s\S]*?)<\/style>/g, (_, css: string) => `<style>${css.replace(/\/\*[\s\S]*?\*\//g, "")}</style>`)
        .replace(/^\s+/gm, "");
}
