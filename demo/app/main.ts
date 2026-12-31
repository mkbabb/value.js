/**
 * main — THE COMPOSITION ROOT (X.W5.a · gate A1; App C-1 · L-1 · MT-APP-1).
 *
 * What a composition root owns, and what App.vue owned until this unit: the
 * module entry, the app instance, the router install, the app-level provides,
 * the stylesheet cascade, the error net, and the ONE decision about WHEN to
 * mount. `c4af0ef9` created this file and moved the production entry; it did
 * not land any of the six below, so App carried five undeclared boot contracts
 * inside a component's setup — where "before the Dock mounts" was the only
 * ordering anyone could state, and the cascade order was an accident of import
 * position in a template file.
 *
 * THE CSS CASCADE ORDER IS LOAD-BEARING and travels here intact:
 *   utils → foundation → focus-ring → overture.
 * `focus-ring.css` defines the `--focus-ring-inner/-outer` recipe every
 * keyboard-operable control composes, and is imported AFTER foundation so a
 * later owner override there wins. `overture.css` is the boot chain's own
 * one-clock grammar sheet; App L-9's "move it out of boot/" is STRUCK — the
 * colocation is a documented, rationale-bearing choice, and only the IMPORT
 * rides here, preserving the order the former in-SFC blocks had (T.W2-3).
 */
import { createApp, createSSRApp, type App as VueApp } from "vue";
import App from "./App.vue";
import { router } from "./router/index";
import { isViewId } from "../shell/viewSchema";
import { viewLoaded } from "../shell/usePaneRouter";
import { useGlobalDark } from "@mkbabb/glass-ui/dark";
import { API_CLIENT_KEY, createApiClient } from "../platform/transport/useApiClient";
import { initApiEnvironment } from "../platform/transport/availability";
import { BASE_URL } from "../platform/transport/client";
import { FAILURE_REPORTER_KEY } from "./ErrorBoundary.vue";
import { loadDock, prefersInstantDock } from "./composables/boot/useDockArrival";
import { installControlTouchIntent } from "../shared/touch-intent/controls";

import "../styles/utils.css";
import "../styles/foundation.css";
import "../styles/focus-ring.css";
import "./composables/boot/overture.css";

// --- THE ERROR NET (X.W5.a · gates N4/N5, fold W5F-54 / ⟨ErrorBoundary EB-3⟩) ---
// The pane boundaries OWN their failures and stop propagation, which is the
// correct call for an owning boundary — but until this unit nothing above them
// existed at all: no `errorHandler`, no `unhandledrejection`, no `window.error`.
// A throw outside a boundary's subtree (the dock band, the atmosphere canvas,
// a portalled dialog) and every rejected promise in the app went to the same
// place: nowhere. These three are the app's reporting floor. They report; they
// do not recover — recovery belongs to the boundary that owns the subtree.
function reportFailure(channel: string, thrown: unknown, info?: string): void {
    console.error(
        `[value.js] unhandled failure (${channel}${info ? ` · ${info}` : ""})`,
        thrown,
    );
}

/**
 * X.W11.p3 (COHESION §0ge.1(iii)) — the app is BUILT here, once, for both of its
 * renderers: the browser (`createApp`, or `createSSRApp` when it hydrates the
 * prerendered first-view shell in place) and the build-time prerender
 * (`scripts/build/entry-server.ts`, `createSSRApp` rendered to a string). One
 * factory is what makes the shell's markup the SAME tree the client hydrates:
 * the same router, the same provides, the same dark store.
 */
export function createVjsApp(hydrate: boolean): VueApp {
    const app = hydrate ? createSSRApp(App) : createApp(App);
    app.use(router);

    // --- Dark mode: the global store is constructed BEFORE the first render, so
    //     the user's saved preference is in force by the time any surface paints
    //     (it was previously constructed inside App's setup for the same reason —
    //     the reason is real, the seat was not). `useGlobalDark` is a
    //     `createGlobalState` singleton: it owns its own effect scope and needs no
    //     component instance. ---
    useGlobalDark();

    // --- API transport (S.W2 W2-4): ONE client for {request, adminRequest,
    //     sessionToken, availability}, provided at APP level rather than from a
    //     component's setup — every consumer, including App itself, now injects
    //     the same instance under the same key. `initApiEnvironment` resolves the
    //     dev-config truth here (X.W3.7 · AP-24: it must run once, explicitly,
    //     strictly before any surface can issue a request) and carries its own
    //     idempotence guard. ---
    initApiEnvironment(BASE_URL);
    app.provide(API_CLIENT_KEY, createApiClient());

    app.config.errorHandler = (thrown, _instance, info) =>
        reportFailure("vue", thrown, info);

    // X.W5.d2 · EB-2 (fold W5F-53) — the SAME floor, handed to the boundaries. An
    // owning `<ErrorBoundary>` must stop propagation (containment), which is
    // exactly what kept its failures from ever reaching `errorHandler` above: a
    // caught pane throw or a failed pane chunk was contained and never reported.
    // Every boundary now reports through this one function before it stops the
    // throw — containment in the seat, reporting at the root.
    app.provide(FAILURE_REPORTER_KEY, reportFailure);

    return app;
}

// --- THE ROUTE-TRUE MOUNT (gate A1) ---
// The app mounted BEFORE the router had resolved its initial navigation, so
// the first render answered a question the address bar had not yet asked:
// `useViewManager` seeded the wrong pane, PaneSlot's one-rAF commit swapped the
// child out from under the `appear` transition, and the plate-settlement report
// that gates the overture's B3 beat never fired — terminal for the session on
// ten of the fourteen routes. Awaiting `isReady()` makes the first render the
// TRUE route's render. It is wrapped in an async IIFE rather than written as a
// top-level await so the entry needs no build-target concession.
//
// X.W11.p2 (COHESION §0ge.1(ii)) — under reduced motion the dock has no veil and
// is first-paint state, so its chunk (which left the first-paint graph) is
// resolved here beside the router, before the mount (useDockArrival).
//
// X.W11.p3 (COHESION §0ge.1(iii)) — THE PRERENDERED FIRST VIEW. The gh-pages
// build renders `/` at its default seed into `#app` (scripts/build/
// prerender-shell.ts) and marks it `data-prerendered`, so the picker plate
// paints from the HTML before any script runs. The fouc-guard script in
// index.html — the one pre-paint decision site — reads whether THIS visit's
// first view is that default (`/`, no URL or stored seed, motion allowed) and
// stamps `<html data-first-view="shell">`; only then does the client hydrate
// the shell in place. Any other first view hides the shell before paint and is
// client-rendered from an emptied root, exactly as before. The dev server
// serves no shell, so dev always client-renders.
//
// THE LINKED SCENE, WHOLE (owner 2026-11-16, the motion law). A client first
// view also waits for the lazy panes its route seats (`viewLoaded`, whose
// chunks `router/index.ts` started at module evaluation), so the first frame
// holds every region of the linked scene and each lands through the overture's
// appear grammar together. Mounting on the router alone painted the eager
// picker first and let the routed pane arrive a frame later above it, pushing
// it down the column: CLS 0.59 on `/#/mix` at 390. The shell needs no hold:
// its first paint is the prerendered `/`, and its regions hydrate as before.
if (!import.meta.env.SSR) {
    window.addEventListener("error", (event) =>
        reportFailure("window.error", event.error ?? event.message),
    );
    window.addEventListener("unhandledrejection", (event) =>
        reportFailure("unhandledrejection", event.reason),
    );
    installControlTouchIntent(document);

    const root = document.getElementById("app")!;
    const prerendered = root.hasAttribute("data-prerendered");
    const hydrate =
        prerendered && document.documentElement.dataset.firstView === "shell";
    if (prerendered && !hydrate) {
        root.removeAttribute("data-prerendered");
        root.replaceChildren();
    }
    /** How far the frame's plates have settled; past their rest once it is over. */
    const settled = () =>
        root
            .querySelector(".pane-wrapper > *")
            ?.getAnimations()
            .find((a) => a instanceof CSSAnimation && a.animationName === "overture-shell-settle")
            ?.currentTime ?? 1000;
    const app = createVjsApp(hydrate);

    void (async () => {
        const linkedScene = router.isReady().then(async () => {
            const view = router.currentRoute.value.name;
            if (!hydrate && isViewId(view)) await viewLoaded(view);
        });
        await Promise.all([linkedScene, prefersInstantDock() && loadDock()]);
        if (root.hasAttribute("data-frame")) {
            document.documentElement.style.setProperty(
                "--overture-frame-elapsed",
                `${String(settled())}ms`,
            );
            root.removeAttribute("data-frame");
        }
        app.mount(root);
    })();
}
