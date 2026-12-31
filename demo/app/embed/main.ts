/**
 * The embed entry's composition root: one slice of the app (`#/picker`,
 * `#/gradient`) on a transparent ground, for an allow-listed host
 * (`./bridge.ts`). No shell, dock, atmosphere or analytics. The stylesheet
 * cascade is the app's own, in the app's order (`../main.ts`).
 *
 * Each slice is its own chunk, and the document loads the one its address
 * names (its head preloads it: `plugins/vite-embed-slices.ts`). The app mounts
 * with the slice in hand, so the slice's first frame is whole.
 */
import { createApp } from "vue";
import EmbedApp from "./EmbedApp.vue";
import { parseSliceRoute, type SliceName } from "./params";
import { installControlTouchIntent } from "../../shared/touch-intent/controls";

import "../../styles/utils.css";
import "../../styles/foundation.css";
import "../../styles/focus-ring.css";
import "./embed.css";

const SLICES = {
    picker: () => import("./EmbedPicker.vue"),
    gradient: () => import("./EmbedGradient.vue"),
} satisfies Record<SliceName, () => Promise<unknown>>;

void (async () => {
    const route = parseSliceRoute(window.location.hash);
    const slice = route.slice === null ? null : (await SLICES[route.slice]()).default;
    const app = createApp(EmbedApp, { route, slice });
    app.config.errorHandler = (thrown, _instance, info) => {
        console.error(`[value.js embed] unhandled failure (vue · ${info})`, thrown);
    };
    installControlTouchIntent(document);
    app.mount("#app");
})();
