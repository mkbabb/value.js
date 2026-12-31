/**
 * The build-time renderer of the first view (X.W11.p3 · COHESION
 * §0ge.1(iii)). It renders the SAME app the browser builds (`createVjsApp`,
 * demo/app/main.ts) at each public address with the default seed: `/` is the
 * tree the client hydrates in place, and the others are what their drawn
 * frames are cut from (`first-view.ts`). Bundled by `prerender-shell.ts` as an
 * SSR build of the gh-pages config; never shipped.
 */
import { renderToString } from "vue/server-renderer";

import { createVjsApp } from "../../demo/app/main";
import { router } from "../../demo/app/router/index";
import { SPACE_CATALOG_ENTRIES } from "../../demo/color-session/space-catalog";

export interface ViewRender {
    /** The address, as the hash spells it. */
    path: string;
    /** The view the address resolves to. */
    name: string;
    html: string;
    /** The scene's regions, in order: the pane each shows, and its markup. */
    regions: { pane: string; html: string }[];
    teleports: Record<string, string>;
    /** The module id of every component the render ran (plugin-vue's SSR
     *  report), so the build can name the chunks and sheets the view needs. */
    modules: string[];
}

export interface FirstViews {
    views: ViewRender[];
    /** Each colour space's title, by the name an address or a colour gives it. */
    spaceLabels: Record<string, string>;
}

/**
 * Read off the markup itself, so a frame is cut from what was rendered. A frame
 * shows plates and titles; what it hides only holds its place, so the drawing
 * inside an icon and the words for a reader stay behind.
 */
function regionsOf(html: string): ViewRender["regions"] {
    const holder = document.createElement("div");
    holder.innerHTML = html.replace(/<!--[\s\S]*?-->/g, "");
    for (const icon of holder.querySelectorAll("svg")) icon.replaceChildren();
    for (const el of holder.querySelectorAll("*"))
        for (const { name } of [...el.attributes])
            if (/^(aria-(?!label$)|tabindex$)/.test(name)) el.removeAttribute(name);
    return [...holder.querySelectorAll(".pane-container > [data-pane]")].map((region) => ({
        pane: region.getAttribute("data-pane")!,
        html: region.outerHTML,
    }));
}

export async function renderViews(): Promise<FirstViews> {
    const paths = router
        .getRoutes()
        .filter((route) => !route.meta.admin && !route.path.includes(":"))
        .map((route) => ({ path: route.path, name: String(route.name) }));
    const views: ViewRender[] = [];
    for (const { path, name } of paths) {
        const app = createVjsApp(true);
        await router.push(path);
        await router.isReady();
        const context: { teleports?: Record<string, string>; modules?: Set<string> } = {};
        const html = await renderToString(app, context);
        views.push({
            path,
            name,
            html,
            regions: regionsOf(html),
            teleports: context.teleports ?? {},
            modules: [...(context.modules ?? [])],
        });
    }
    return {
        views,
        spaceLabels: Object.fromEntries(
            SPACE_CATALOG_ENTRIES.map(({ id, label }) => [id, label]),
        ),
    };
}
