<script setup lang="ts" generic="TInstance">
// PaneSlot — collapses the triple-nested Transition + KeepAlive + component:is
// pattern repeated three times in App.vue (Ae-3). Receives the resolved
// component, key, props, and transition name from the single route table that
// usePaneRouter provides so both mobile and desktop slots use one path.
//
// ── THE ACTIVATION CONTRACT (X.W5.a · gate N1 — read this FIRST) ────────────
//
// This slot owns the application's ONE `<KeepAlive>`. A cached subtree is
// DEACTIVATED, not unmounted: `runtime-core` returns into `deactivate` before
// any unmount hook runs, so **every `onBeforeUnmount` teardown inside a pane
// that this slot caches runs NEVER**. A pane that holds an OS or engine
// resource — a MediaStream track, a Worker, a `window` listener, a timer, a
// GPU sampler — therefore owes its teardown to `onDeactivated`, and its
// re-arm, if it needs one, to `onActivated`. `onBeforeUnmount` alone is a
// teardown that never fires; the cache makes it permanent, because the bound
// is a distinct-pane count and the panes that hold resources are never the
// ones evicted.
//
// The contract, stated so a pane can be written against it:
//   · onDeactivated — release everything a parked pane must not keep holding
//     (tracks stopped, workers terminated, listeners removed, timers cancelled);
//   · onActivated   — re-arm only what the pane needs to be operable again;
//     never silently re-acquire a device the user did not re-request;
//   · onBeforeUnmount — the same release, for the eviction and teardown paths.
//
// `onMount` is REQUIRED (X.W5.a · gate A4) and reports `(instance, key)`: the
// LIVE key of the pane that reported, never a key re-derived by the caller
// from a route-synchronous config. A function ref is re-invoked on every patch
// of the slot and a function OLD-ref is never retired, so the caller's own
// derivation filed the OUTGOING instance under the INCOMING pane's name for a
// measured 1275 ms window (fold W5F-02). Reporting the key with the instance
// makes that cross-wiring unrepresentable.
//
// ── THE TEXT HANDS OVER — default mode, and why (owner orders 2026-11-05,
//    2026-11-09, 2026-11-13, the FORTIETH; demo/DESIGN.md §5.7) ──
//
// (Owner, 2026-12-31, "transitions between pages is slow and laggy": the swap
// runs on the Web Animations API with `:css="false"`. Vue's CSS clock forced a
// layout per leaving card inside the commit and read computed styles on every
// card two frames later; the classes below are now stamped once per swap, and
// a second press turns a swap round from the pose it has reached.)
//
// The <Transition> below runs the DEFAULT mode: the leaving card and the
// arriving card are co-mounted for one gesture. The leaver slides off toward
// the side the move leaves by (`data-scene-direction`, below) and is gone in
// 100 ms; the arriving card's plate is on its seat from its first
// frame and its text comes in as the leaver clears. The
// leaving card is taken OUT OF FLOW (`animations.css`: absolute in the
// wrapper, inert, under the arriving card), so the region is
// sized by the riser alone from the commit frame. That is what retired
// `out-in` (X.W5.d2 → OD19-V7, quoted in DESIGN.md §5.7): the serialised
// leave held the region EMPTY between the two panes and faded both, and the
// default mode it replaced had held TWO in-flow panes in one box (the region
// the SUM of the two, 7974 px = 7459 + 515 on `/` → `/gradient` at 1440,
// fold W5F-04). Out of flow, neither can happen: the region's block size is
// never 0 and never a sum (the U1 falsifier, per rAF).
//   · The D-1 coupled-architecture lock, rewritten to this contract: the rAF
//     mirror below and the per-pane loading/error plates still move together.
//     A plate is a leaver like any pane, so a plate → pane hop is the same
//     out-of-flow co-mount; the region is never empty while a chunk is in
//     flight, because the plate stays until the pane rises over it.
//     `PaneLoadingPlate` (after `usePaneRouter`'s load delay) and
//     `PaneErrorPlate` keep their EB-2 / W5F-53 cure-lock: the region's
//     boundary does not latch over a failed chunk's plate.
//   · The dev-root-fragment rule stands: a pane root must be ONE element with
//     no sibling comment (Vue's dev compiler keeps comments, and a fragment
//     root loses its transition hooks). Every pane in `usePaneRouter`'s table
//     is; the out-in re-probe's dev arm
//     (`docs/tranches/V/megatranche/workflows/gates/out-in-reprobe.mjs`) is
//     the stranding sentinel for both modes.
//   · Each commit runs through `flip` (`flipRegions`, App.vue): the regions
//     whose box the swap moved settle with the card.
//   · Appear hooks run only while the <Transition> is not yet mounted, so
//     `@after-appear` can never fire for an async chunk that resolves later.
//     Settlement is therefore ALSO state-checked (gate A2's b3 arm), never
//     inferred from the appear hook alone.

import {
    computed,
    nextTick,
    onBeforeUnmount,
    ref,
    shallowRef,
    watch,
    type Component,
} from "vue";
import { usePreferredReducedMotion } from "@vueuse/core";
import { useRoute } from "vue-router";
import {
    PANE_LOAD_DELAY_MS,
    PANE_PLATE_PHASE,
    preloadPane,
    resolvedPane,
    type PaneRenderProps,
} from "./usePaneRouter";
import { VIEW_MAP } from "./viewSchema";
import { afterPaint } from "./afterPaint";

const {
    component,
    componentKey,
    componentProps,
    transitionName,
    max,
    onMount,
    appear = false,
    onAppeared,
    flip = (apply: () => void) => apply(),
} = defineProps<{
    /** The resolved async component for this slot. */
    component: Component | null;
    /** Stable key passed to <component> for keep-alive identity. */
    componentKey: string;
    /** v-bind spread onto the resolved component — one typed bag per pane. */
    componentProps?: PaneRenderProps;
    /** Transition name (empty string suppresses animation). */
    transitionName: string;
    /** KeepAlive cache size — DERIVED from the route table (`PANE_CACHE_MAX`). */
    max: number;
    /**
     * Mount report: the instance (or `null` on unmount) AND the live key of the
     * pane it belongs to. Required — the gate that proves the typed
     * registration bites deletes one argument of a `bindPane` call.
     */
    onMount: (instance: TInstance | null, key: string) => void;
    /**
     * W2-3 (T.W2) — the pane-slot APPEAR grammar (LS-4): the slot's FIRST
     * mount lands through the shell's plate-land family via the dedicated
     * `.overture-appear-*` classes (App.vue owns them; transform-only — the
     * LCP reveal-only law). A late async chunk's arrival does NOT: appear
     * hooks run only before the <Transition> mounts (see the header). View swaps keep the
     * vj-enter family untouched; the two grammars never share classes.
     */
    appear?: boolean;
    /** The plate-land completion report. `null` when the settled pane's root is
     *  not a single element (a fragment root reports settlement without one). */
    onAppeared?: (el: Element | null) => void;
    /** Runs a commit so the scene's regions can settle with it (`flipRegions`). */
    flip?: (apply: () => void) => unknown;
}>();

// X.W11.p4c (COHESION §0go.2(a), ESC-W11p4b-1) — THE FIRST DOCUMENT LOAD PAINTS
// FROM THE SHELL. Vue's SSR compiler wraps the children of any <Transition>
// that carries an `appear` attribute — static or bound, even bound to false —
// in `<template>` (compiler-ssr `ssrProcessTransition`), so that hydration can
// run the appear hooks on them. A `<template>`'s content is inert: the
// prerendered panes painted nothing until the app had loaded and hydrated, and
// the LCP was the whole boot graph (measured, `.p4b` act 8). The appear
// grammar is therefore bound only on the client. The SSR markup is the pane
// itself, hydrated in place with no appear hooks; its first-load arrival is the
// transform-only settle the overture sheet runs from the first frame
// (`overture-shell-settle`, boot/overture.css). A client-rendered first view
// still mounts through the full appear grammar below, and route changes keep
// the vj-enter family, both unchanged.
const appearGrammar = import.meta.env.SSR
    ? {}
    : {
          appear,
          appearFromClass: "overture-appear-from",
          appearActiveClass: "overture-appear-active",
          appearToClass: "overture-appear-to",
      };

// W3-4 (S.W3 · pane-swap payload): the rendered triplet TRAILS the incoming
// props on a KEY change (a real pane swap), so the click frame paints nothing
// but the input's own feedback, and rapid A→B→C swaps COALESCE into one leave
// and one mount (only the latest pane is committed), instead of queueing a
// leave per intermediate key.
// The FORTIETH order, B-2 ("the press is answered before the work"): the
// commit waits until that frame has PAINTED (its animation frame, then a task
// posted from it). Committed inside the animation frame, as it was, the mount
// ran before the frame's paint, so the first frame after a press or a route
// change carried the whole commit (a 4x phone painted nothing for 290 to
// 1,623 ms).
// Same-key prop updates flow through LIVE (the active pane never lags its
// colour). The initial render and any swap with no enter animation commit
// immediately (no blank frame).
const liveComponent = shallowRef(component);
const liveKey = ref(componentKey);
const liveProps = shallowRef(componentProps);

// X.W5.d4 (COHESION §0az · ESC-W5d3-1, ruled (a)) — the Transition child is
// keyed on `(pane, resolved)`. A lazy pane renders as its PLATE PHASE (key
// `<pane>:plate`, never cached — `PANE_PLATE_PHASE` is the KeepAlive
// `exclude`) until `usePaneRouter`'s loader publishes the resolved pane, then
// as the pane itself (key `<pane>`, cached as before). The key change is a real
// swap: the plate leaves out of flow while the pane rises over it. The one
// thing that could never be allowed again is the old shape — the plate and the
// pane as two roots of ONE child under ONE key — because Vue's enter guard
// (`leavingVNodesCache[key] === vnode`) drops the pane's enter there. Only the
// resolved pane carries the mount report and the pane props: a plate is
// neither a registration target nor a settled plate (gate A2).
const livePane = computed(() =>
    liveComponent.value === null ? null : resolvedPane(liveComponent.value),
);

let hold = 0;
// the commit a later swap supersedes (coalescing) or an unmount retires
let pending = 0;
/** A swap has been committed: from here Vue's CSS clock (the first arrival's) is off. */
const swapped = ref(false);

function commit(key: string) {
    if (key !== liveKey.value && transitionName) swapped.value = true;
    liveComponent.value = component;
    liveKey.value = key;
    liveProps.value = componentProps;
}

/** The pane on screen: its root, and the box it was drawn at just before a commit. */
let root: HTMLElement | null = null;
let drawn: { el: HTMLElement; box: readonly [number, number, number] } | null = null;
const boxOf = (el: HTMLElement) => [el.offsetWidth, el.offsetHeight, el.offsetLeft] as const;

function schedule(key: string) {
    if (!transitionName || component === null || liveComponent.value === null) {
        // No enter animation to cover a deferred mount: swap now. So does a
        // seat that empties or is taken again (`useRegionSeats`): the row's own
        // commit has already waited for the paint, and the two land together.
        commit(key);
        return;
    }
    const mine = ++pending;
    afterPaint(() => {
        if (mine !== pending) return;
        // Read here, where the page is still laid out: inside the commit the
        // other region's card may already have been inserted, and a read there
        // lays the half-made page out.
        drawn = root?.isConnected ? { el: root, box: boxOf(root) } : null;
        if (root?.isConnected) clocks ??= readClocks(root);
        void flip(() => {
            if (mine === pending) commit(key);
        });
    });
}

// X.W12.b (OA-25 — one enter per region): a swap to a lazy pane whose chunk
// is not yet resolved HOLDS for at most the plate's own `delay` while the
// chunk loads (`preloadPane`). Inside that window the swap commits straight
// to the resolved pane — one leave, one enter, the region travels once.
// Only a chunk slower than the window commits the plate phase, which then
// shows its plate exactly as X.W5.d4 keyed it (`(pane, resolved)`: the plate
// leaves as the pane rises), so the cold-navigation cure stands whole.
watch(
    () => componentKey,
    (key) => {
        pending++;
        window.clearTimeout(hold);
        const loading =
            component === null || liveComponent.value === null ? null : preloadPane(component);
        if (loading === null) {
            schedule(key);
            return;
        }
        let settled = false;
        const go = () => {
            if (settled || componentKey !== key) return;
            settled = true;
            window.clearTimeout(hold);
            schedule(key);
        };
        hold = window.setTimeout(go, PANE_LOAD_DELAY_MS);
        loading.then(go, go);
    },
);

// X.W12.b — the FIRST arrival of a lazy region lands through the overture's
// appear grammar, never through a plate. `<Transition appear>` voices only a
// child present when the Transition mounts, so the Transition mounts with the
// first RESOLVED pane; until then the plate phase renders bare beside it (its
// plate still shows after `delay` on a slow chunk) and leaves with no travel.
// Before (w12-motion census, W12-evidence/b/before): the boot's inspector
// region mounted as a plate phase, then its pane arrived on the pane-SWAP
// family (the off-canvas slide) — never landing beside the stage plate.
const arrived = ref(livePane.value !== null);
watch(livePane, (pane) => {
    if (pane !== null) arrived.value = true;
});

// Same-key prop updates stay live: while the rendered key matches the incoming
// key (i.e. NOT mid-swap), forward fresh props to the active pane every tick.
watch(
    () => componentProps,
    (p) => {
        if (componentKey === liveKey.value) liveProps.value = p;
    },
);

// ── Plate settlement: the event arm AND the state arm (gate A2) ─────────────
//
// `@after-appear` covers the pane that is already resolved when the slot first
// renders — today exactly one of the eleven, the statically imported picker.
// For the other ten the chunk resolves AFTER mount, the appear hooks are long
// gone, and the settlement report never fires: a deep link to any of those
// routes terminated the overture at b2 FOR THE SESSION (measured at this
// wave's open: marks [b0,b1,b2], terminal). So settlement is also read as a
// STATE — the slot's content is in the DOM and no finite, time-driven
// animation is still running on it — which is true whenever the plate has
// landed, however it got there. Reported ONCE per slot; the beat's own
// `noteLeftPlateSettled` is idempotent besides.
let settlementReported = false;

function settleAppear(el: Element | null) {
    if (settlementReported) return;
    settlementReported = true;
    const running = (el?.getAnimations?.({ subtree: true }) ?? []).filter((a) => {
        // TIME-DRIVEN FINITE animations only: an infinite or scroll-driven
        // ambient loop must never wedge the beat (the useDockArrival lesson).
        if (!(a.timeline instanceof DocumentTimeline)) return false;
        const timing = a.effect?.getTiming();
        return timing ? timing.iterations !== Infinity : true;
    });
    if (!running.length) {
        onAppeared?.(el);
        return;
    }
    void Promise.allSettled(running.map((a) => a.finished)).then(() =>
        onAppeared?.(el),
    );
}

/** The mount report, plus the state-checked settlement arm. */
function reportMount(instance: TInstance | null) {
    onMount(instance, liveKey.value);
    if (instance === null) return;
    const $el = (instance as { $el?: unknown }).$el;
    const el = $el instanceof Element ? $el : null;
    if (el instanceof HTMLElement) root = el;
    if (!appear || settlementReported) return;
    // One frame past the mount flush, so the appear transition the shell just
    // started is observable through `getAnimations`.
    void nextTick(() => requestAnimationFrame(() => settleAppear(el)));
}

// ── The atomic-commit contract (gate N6) ───────────────────────────────────
//
// For the leave's whole duration the outgoing pane is still in the DOM, so
// without this sequential focus can land inside a pane the user has already
// left. `inert` + `aria-hidden` on the leaving element keeps the swap
// single-voiced: an observer or a microtask never sees the departing subtree
// as ACTIVE. The stamps are cleared on enter because a cancelled leave
// re-enters the same element (and a KeepAlive-cached pane re-enters later).
//
// The leaver also keeps the block size it was DRAWN at: an inline
// `block-size`, read here while it is still in flow, so no row rule outranks
// it. Out of flow it is no longer sized by the row, and a companion that
// follows the row (About beside the picker, a port over 21 sections) would
// otherwise unroll to its whole content for the length of its discard. The
// stamp is cleared on enter with the others. The size is read before the
// commit (`schedule`), while the page's layout is still clean (the FORTIETH B:
// one read, one write).
//
// The FORTIETH order, A: the leaver keeps its drawn INLINE size too. A stage
// whose split changes at the commit (the shared picker leaving for a
// workbench) would otherwise be re-laid at the next pane's width for the
// length of its exit, its spectrum reflowing as it slides off.
// And its drawn PLACE in the region: a pane that centres itself in its region
// (Atmosphere's capped card) would be re-centred in the region's new width at
// the commit, a jump of half the change (346 px out of Atmosphere at 1440), and
// a full-width leaver into Atmosphere would be centred 267 px off its seat.
function hideLeaving(el: Element) {
    // An emptied seat is out of the row: its leaver is not drawn, so it has no size to keep.
    const box =
        !(el instanceof HTMLElement) || liveComponent.value === null
            ? null
            : drawn?.el === el
              ? drawn.box
              : boxOf(el);
    el.classList.remove(...ENTERING);
    el.classList.add(LEAVING);
    el.toggleAttribute("inert", true);
    el.setAttribute("aria-hidden", "true");
    el.setAttribute("data-scene-direction", sceneDirection);
    if (box !== null) {
        const style = (el as HTMLElement).style;
        style.inlineSize = `${box[0]}px`;
        style.blockSize = `${box[1]}px`;
        style.left = `${box[2]}px`;
        style.right = "auto";
        style.marginLeft = "0px";
        style.marginRight = "0px";
    }
}

/** A dealt card: the first arrival's grammar is the overture's, so only a swap wears the classes. */
function dealIn(el: Element) {
    showEntering(el);
    el.classList.remove(LEAVING);
    el.classList.add(...ENTERING);
}

function showEntering(el: Element) {
    el.toggleAttribute("inert", false);
    el.removeAttribute("aria-hidden");
    el.setAttribute("data-scene-direction", sceneDirection);
    if (el instanceof HTMLElement) {
        for (const prop of ["inline-size", "block-size", "left", "right", "margin-left", "margin-right"])
            el.style.removeProperty(prop);
    }
}

// ── The scene-direction token (X.W5.d · gate D3's direction arm) ───────────
//
// The `vj-enter` pane family is keyed on the region ROLE (`animations.css`),
// and a role alone cannot say which way the user moved: before this token the
// 390 column gave every swap the same travel, so forward and back were
// motion-identical (fold W5F-19 / NEW-DU-5). The direction is read from the
// route's position in the scene table's OWN order — `VIEW_MAP`'s key order, the
// order the dock lists the scenes in — never from a copy of it: a hop to a
// later scene is `forward`, to an earlier one `back`. It is taken on the route
// change itself (`flush: "sync"`), which precedes the key change this slot
// swaps on, and the hooks above stamp it on BOTH the entering and the leaving
// pane so the two travel as one gesture. A hop that does not move in the order
// keeps the last direction rather than inventing one.
const SCENE_ORDER: readonly string[] = Object.keys(VIEW_MAP);
const route = useRoute();
let sceneDirection: "forward" | "back" = "forward";

watch(
    () => route.name,
    (to, from) => {
        const delta =
            SCENE_ORDER.indexOf(String(to)) - SCENE_ORDER.indexOf(String(from));
        if (delta !== 0) sceneDirection = delta > 0 ? "forward" : "back";
    },
    { flush: "sync" },
);

// ── The swap's motion ───────────────────────────────────────────────────────
//
// THE CLASSES ARE STATE, NOT A CLOCK. `vj-enter-leave-active` takes the leaver
// out of flow (animations.css); `vj-enter-enter-active` marks the card being
// dealt (flipRegions reads it). Each is written once, inside
// the commit, and lifted once. Everything that moves runs on the Web
// Animations API: transform and opacity, on the compositor.
//
//   leave — the card slides `--deal-travel` toward the side the move leaves
//           by, with a slight turn, and fades, over `--deal-out`.
//   enter — the plate is on its seat from the first frame; its text (the
//           plate's own children) is held at 0 and fades in over `--deal-in`
//           after `--deal-text-delay`, played two frames after the commit so
//           a heavy commit never eats the fade.
//   turn  — a card that is called back while it leaves, or dropped while it
//           arrives, runs its own animation backwards from where it is.
//
// Under reduced motion both cards fade whole and nothing travels, and they run
// in turn: the dealt card waits at 0 while a leaver in its region fades out,
// so the two cards' text is never legible in one place.
const LEAVING = "vj-enter-leave-active";
const ENTERING = ["vj-enter-enter-active", "vj-enter-enter-to"] as const;
const motion = usePreferredReducedMotion();

interface Clocks {
    out: number;
    in: number;
    delay: number;
    leave: string;
    fade: string;
    travel: string;
    turn: string;
    /** the reduced fades' own */
    fadeOut: number;
    fadeIn: number;
}
let clocks: Clocks | null = null;

/** The swap's tokens, read once, while the page is laid out (never inside a commit). */
function readClocks(el: Element): Clocks {
    const style = getComputedStyle(el);
    const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    const ms = (name: string, fallback: number) => {
        const raw = read(name, `${fallback}ms`);
        const n = parseFloat(raw);
        return !Number.isFinite(n) ? fallback : raw.endsWith("ms") ? n : n * 1000;
    };
    return {
        out: ms("--deal-out", 100),
        in: ms("--deal-in", 150),
        delay: ms("--deal-text-delay", 40),
        leave: read("--ease-in", "cubic-bezier(0.4, 0, 1, 1)"),
        fade: read("--ease-decelerate", "cubic-bezier(0, 0, 0.2, 1)"),
        travel: read("--deal-travel", "min(16%, 5rem)"),
        turn: read("--deal-turn", "1deg"),
        fadeOut: ms("--duration-control", 120),
        fadeIn: ms("--duration-fast", 200),
    };
}

/** Everything in flight on one card. */
interface Card {
    /** The card's own runs: its leave, or the reduced fade in. */
    runs: Animation[];
    /** Its text's runs, while it is being dealt. */
    text: Animation[];
    /** Holds a child the plate renders late (below). */
    watch: MutationObserver | null;
    /** Which way it last went: a run that ends on an earlier way is not this one's end. */
    turn: number;
}
const cards = new WeakMap<Element, Card>();

function cardOf(el: Element): Card {
    let card = cards.get(el);
    if (card === undefined) {
        card = { runs: [], text: [], watch: null, turn: 0 };
        cards.set(el, card);
    }
    return card;
}

/** Start one run; an easing the engine does not take falls back to its default curve. */
function run(el: Element, frames: Keyframe[], timing: KeyframeAnimationOptions): Animation | null {
    if (typeof (el as HTMLElement).animate !== "function") return null;
    try {
        return (el as HTMLElement).animate(frames, timing);
    } catch {
        return (el as HTMLElement).animate(frames, { ...timing, easing: "ease-out" });
    }
}

/** Send the card back the way it came, if it is in flight. */
function turnRound(runs: readonly Animation[]): boolean {
    const live = runs.filter((a) => a.playState === "running");
    for (const a of live) a.reverse();
    return live.length > 0;
}

/** The same for its text, ended runs included; text still held has no way to turn. */
function turnText(card: Card) {
    for (const a of card.text) if (a.playState === "running" || a.playState === "finished") a.reverse();
}

/** Play the text that is still held at 0. */
function playText(card: Card, t: Clocks) {
    for (const text of card.text) {
        if (text.playState === "running" || text.playState === "finished") continue;
        const timing = { duration: t.in, delay: t.delay };
        try {
            text.effect?.updateTiming({ ...timing, easing: t.fade });
        } catch {
            // an easing the engine does not take: the clock still holds
            text.effect?.updateTiming(timing);
        }
        text.play();
    }
}

/** Drop every hold on the card, so a KeepAlive-cached pane comes back whole. */
function clear(card: Card) {
    card.watch?.disconnect();
    card.watch = null;
    for (const a of [...card.runs, ...card.text]) a.cancel();
    card.runs = [];
    card.text = [];
}

/** Report the end of the card's current way, once, unless it has turned since. */
function whenDone(card: Card, runs: readonly Animation[], done: () => void) {
    const mine = card.turn;
    void Promise.allSettled(runs.map((a) => a.finished)).then(() => {
        if (card.turn !== mine) return;
        done();
        clear(card);
    });
}

function leave(el: Element, done: () => void) {
    const card = cardOf(el);
    card.turn++;
    // Its text goes back out from the strength it had reached; text still held
    // at 0 stays there.
    card.watch?.disconnect();
    card.watch = null;
    turnText(card);
    if (!turnRound(card.runs)) {
        const t = (clocks ??= readClocks(el));
        const side = el.getAttribute("data-scene-direction") === "back" ? 1 : -1;
        const made =
            motion.value === "reduce"
                ? [run(el, [{ opacity: 1 }, { opacity: 0 }], { duration: t.fadeOut, easing: t.fade, fill: "both" })]
                : [
                      run(
                          el,
                          [
                              { transform: "none" },
                              {
                                  transform: `translateX(calc(${side} * ${t.travel})) rotate(calc(${side} * ${t.turn}))`,
                              },
                          ],
                          { duration: t.out, easing: t.leave, fill: "both" },
                      ),
                      run(el, [{ opacity: 1 }, { opacity: 0 }], { duration: t.out, easing: t.fade, fill: "both" }),
                  ];
        card.runs = made.filter((a) => a !== null);
    }
    if (card.runs.length === 0) {
        done();
        clear(card);
        return;
    }
    whenDone(card, card.runs, done);
}

function enter(el: Element, done: () => void) {
    const card = cardOf(el);
    card.turn++;
    // Called back while it was leaving: it returns from where it is.
    const t = (clocks ??= readClocks(el));
    if (turnRound(card.runs)) {
        turnText(card);
        playText(card, t);
        whenDone(card, [...card.runs, ...card.text], done);
        return;
    }
    clear(card);
    if (motion.value === "reduce") {
        const fade = run(el, [{ opacity: 0 }, { opacity: 1 }], {
            duration: t.fadeIn,
            delay: el.parentElement?.querySelector(`:scope > .${LEAVING}`) ? t.fadeOut : 0,
            easing: t.fade,
            fill: "both",
        });
        if (fade === null) return done();
        card.runs = [fade];
        whenDone(card, card.runs, done);
        return;
    }
    dealText(el, card, t, done);
}

// A child the plate renders after the enter hook is held too, up to the play
// frame: the loading plate's Skeleton bars are an async component, so its Card
// has no element children when the hook runs and the bars render a moment
// later, before the first paint. The plate is watched for children until the
// play frame; the observer's callback runs before the next paint, so no late
// child is ever drawn whole.
function holdText(card: Card, child: Element) {
    const held = run(child, [{ opacity: 0 }, { opacity: 1 }], { duration: 1, fill: "backwards" });
    if (held === null) return;
    held.pause();
    card.text.push(held);
}

function dealText(el: Element, card: Card, t: Clocks, done: () => void) {
    const plate = el.classList.contains("glass-resting") ? el : el.querySelector(":scope > .glass-resting");
    if (plate === null) return done();
    const mine = card.turn;
    for (const child of plate.children) holdText(card, child);
    const adopt = (records: MutationRecord[]) => {
        for (const record of records)
            for (const node of record.addedNodes)
                if (node instanceof Element && node.parentElement === plate) holdText(card, node);
    };
    const watcher = new MutationObserver(adopt);
    watcher.observe(plate, { childList: true });
    card.watch = watcher;
    requestAnimationFrame(() =>
        requestAnimationFrame(() => {
            if (card.turn !== mine) return;
            adopt(watcher.takeRecords());
            watcher.disconnect();
            card.watch = null;
            playText(card, t);
            whenDone(card, card.text, done);
        }),
    );
}

function dealt(el: Element) {
    el.classList.remove(...ENTERING);
}

const swapHooks = computed(() => ({
    // the first arrival runs on the overture's CSS classes.
    css: !swapped.value,
    onEnter: enter,
    onLeave: leave,
    onAppear: keepAppear,
}));

// The first mount's appear (the overture, `.overture-appear-*`) is a
// transform-only reveal: its text is never held. Vue's `<Transition>` runs
// `onEnter` for an appear that names no hook of its own, so the appear names
// this one, which takes the element only and leaves Vue on the CSS clock.
function keepAppear(_el: Element) {}

onBeforeUnmount(() => {
    pending++;
    window.clearTimeout(hold);
});
</script>

<template>
    <Transition
        v-if="arrived"
        :name="transitionName"
        v-bind="{ ...appearGrammar, ...swapHooks }"
        @before-appear="showEntering"
        @before-enter="dealIn"
        @after-enter="dealt"
        @enter-cancelled="dealt"
        @before-leave="hideLeaving"
        @after-leave="(el: Element) => el.classList.remove(LEAVING)"
        @after-appear="settleAppear"
    >
        <KeepAlive :max="max" :exclude="PANE_PLATE_PHASE">
            <component
                :is="livePane"
                v-if="livePane"
                :key="liveKey"
                :ref="(el: unknown) => reportMount(el as TInstance | null)"
                v-bind="liveProps"
            />
            <component :is="liveComponent" v-else-if="liveComponent" :key="`${liveKey}:plate`" />
        </KeepAlive>
    </Transition>
    <component :is="liveComponent" v-else-if="liveComponent" :key="`${liveKey}:plate`" />
</template>
