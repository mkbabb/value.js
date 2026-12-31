import type { Plugin } from "vite";
import path from "node:path";

import { chunkOf, documentEntry, lazyFiles, preloadTag } from "../scripts/build/chunk-graph";

/**
 * Vite plugin: the embed document asks for its slice's chunk from its address.
 *
 * Each slice is a dynamic import (`demo/app/embed/main.ts`), so on its own it
 * would be requested only once the entry had arrived and run. The head reads
 * the slice's name off the hash and writes that chunk's preloads, so the slice
 * travels beside the entry and the other slice does not travel at all.
 */
const SLICES = {
    picker: "demo/app/embed/EmbedPicker.vue",
    gradient: "demo/app/embed/EmbedGradient.vue",
} as const;

export function embedSlices(): Plugin {
    let base = "/";
    return {
        name: "value-js:embed-slices",
        apply: "build",
        configResolved(config) {
            base = config.base;
        },
        transformIndexHtml: {
            order: "post",
            handler(html, { bundle }) {
                if (!bundle) return;
                const entry = documentEntry(bundle);
                const tags = Object.fromEntries(
                    Object.entries(SLICES).map(([slice, module]) => {
                        const chunk = chunkOf(
                            bundle,
                            path.resolve(import.meta.dirname, "..", module),
                        );
                        if (chunk === undefined || chunk === entry)
                            throw new Error(`[embed-slices] ${module} has no chunk of its own`);
                        return [
                            slice,
                            lazyFiles(bundle, [chunk], entry)
                                .map((file) => preloadTag(file, base))
                                .join(""),
                        ];
                    }),
                );
                // Ahead of the head's first script, so ahead of the stylesheet: a
                // script after a sheet that is still on its way waits for it.
                const script = `document.write(${JSON.stringify(tags)}[(/^#\\/*(\\w+)/.exec(location.hash)||[])[1]]||"");`;
                return html.replace("<script", () => `<script>${script}</script>\n        <script`);
            },
        },
    };
}
