/**
 * useDevicePixelSnap — integer-snap the pane centering (S.W5-10, the
 * 2026-07-05 card-lighting-forensics rider, artifact 4).
 *
 * The `.app-layout` flex centering + per-wrapper `justify-center` leave the
 * pane cards on FRACTIONAL device pixels (picker card measured live at
 * y = 230.4453125; the About card at y = 115.5 — layout centering
 * remainders). Every rounded edge then rasterizes off the pixel grid,
 * splitting the AA ramp asymmetrically — under Chromium's coarser
 * backdrop-filter rounded-clip AA the 4 nearly-coincident corner arcs read
 * stepped/crunchy.
 *
 * The cure: measure each `.pane-wrapper`'s first element child (the pane
 * card root) and nudge the WRAPPER by the sub-pixel remainder via
 * `position: relative; top` — a paint-only offset that
 *   (a) does NOT affect layout (no feedback loop with the flex centering),
 *   (b) does NOT promote a compositing layer (a `transform` would — the
 *       exact trap this same wave item audits against).
 *
 * Re-syncs on: element/container resizes, window resize (dpr change rides
 * it), pane swaps (childList at or above a card), and transition/animation
 * settle at or above a card (the pane spring translates mid-flight; rects are
 * only trusted at rest). A sync that finds the wrapper or its card root still
 * animating waits for those animations to finish rather than reading a moving
 * rect, and every correction is a whole number of layout units, so the offset
 * asked for is the offset the layout applies.
 *
 * The snap runs once, when the panes have held still for two frames: a card
 * whose height travels resizes its wrapper on every frame, and a sync on each
 * read the page's layout in the middle of that frame's work (55 of the 77
 * forced reads of one Save on a phone). It reads every wrapper before it
 * writes any, so one sync lays the page out once.
 */

import { onBeforeUnmount, onMounted } from "vue";
import type { Ref } from "vue";

const EPSILON = 0.01; // px — below this the correction is churn, not cure

/**
 * Chromium's layout unit (1/64 px). A `top` that is not a whole number of them
 * is honoured truncated: asked for 0.499756px, the card moved 0.484375px. The
 * next sync then subtracted the offset it asked for, not the one it got, read
 * the tie a hair under the half pixel, and rounded the other way: on a card
 * ending on a half pixel (the Extract card at 390, 513.5px) the card below
 * jumped a pixel on every re-sync, and never landed on the grid at all.
 * A correction in whole layout units is honoured exactly, so the next sync
 * reads the card's true raw top and the tie resolves the same way every time.
 */
const LAYOUT_UNIT = 1 / 64;

/** Frames without a resize, a swap or a settle before the tops are read. */
const REST_FRAMES = 2;

/** Properties whose animation moves a box's painted top. */
const MOVING_PROPERTY = /^(transform|translate|scale|rotate|top|bottom|inset|margin)/i;

/**
 * An animation still in play that can move the box. A finished animation
 * holding its last frame (`fill: forwards`/`both`) is the box at rest, and a
 * colour or opacity transition never moves it; waiting on either would turn
 * each one's settle into a forced layout read, the per-frame cost H-1 removed.
 */
function movesTheBox(animation: Animation): boolean {
    if (animation.playState !== "running" && animation.playState !== "paused") return false;
    if (animation instanceof CSSTransition) return MOVING_PROPERTY.test(animation.transitionProperty);
    const effect = animation.effect;
    if (!(effect instanceof KeyframeEffect)) return false;
    return effect.getKeyframes().some((frame) => Object.keys(frame).some((key) => MOVING_PROPERTY.test(key)));
}

export function useDevicePixelSnap(container: Ref<HTMLElement | null>) {
    const applied = new WeakMap<HTMLElement, number>();
    let rafId: number | null = null;
    let quiet = 0;
    let ro: ResizeObserver | null = null;
    let mo: MutationObserver | null = null;

    function sync() {
        rafId = null;
        const host = container.value;
        if (!host) return;
        const dpr = window.devicePixelRatio || 1;
        const corrections: { wrapper: HTMLElement; corr: number }[] = [];

        for (const wrapper of host.querySelectorAll<HTMLElement>(".pane-wrapper")) {
            const child = wrapper.firstElementChild;
            if (!child) continue;

            // A card mid-motion is not at rest: the first arrival's overture
            // (`overture-appear-*`) translates the card root, and a rect read
            // then snapped the settled card 31/64 px off the grid for good,
            // since nothing at or above the card resizes or mutates when the
            // beat ends. Wait for its own animations and transitions to finish.
            const moving = [wrapper, ...wrapper.children].flatMap((el) =>
                el.getAnimations().filter(movesTheBox),
            );
            if (moving.length > 0) {
                void Promise.allSettled(moving.map((a) => a.finished)).then(schedule);
                continue;
            }

            const prev = applied.get(wrapper) ?? 0;
            const rawTop = child.getBoundingClientRect().top - prev;
            const corr =
                Math.round((Math.round(rawTop * dpr) / dpr - rawTop) / LAYOUT_UNIT) * LAYOUT_UNIT;

            if (Math.abs(corr - prev) >= EPSILON) corrections.push({ wrapper, corr });
        }
        for (const { wrapper, corr } of corrections) {
            if (wrapper.style.position !== "relative") {
                wrapper.style.position = "relative";
            }
            wrapper.style.top = Math.abs(corr) < EPSILON ? "" : `${corr}px`;
            applied.set(wrapper, corr);
        }
    }

    function rest() {
        quiet += 1;
        if (quiet < REST_FRAMES) rafId = requestAnimationFrame(rest);
        else sync();
    }

    function schedule() {
        quiet = 0;
        rafId ??= requestAnimationFrame(rest);
    }

    /**
     * X-W12 Repair 1 (H-1): only an element AT or ABOVE a pane card can move
     * the card's top — the wrapper, the card root, or an ancestor of a
     * wrapper. Churn INSIDE a card (the readout's digit text nodes and their
     * per-change animations, the dock-colour caption) cannot, and re-syncing
     * on it forced a `getBoundingClientRect` layout on every frame of a
     * colour drag. Card-internal size changes still arrive through the
     * ResizeObserver on the wrappers.
     */
    function movesACard(node: Node): boolean {
        const host = container.value;
        if (!host || !(node instanceof Element) || !host.contains(node)) return false;
        return (
            node === host ||
            node.matches(".pane-wrapper, .pane-wrapper > *") ||
            node.querySelector(".pane-wrapper") !== null
        );
    }

    function onSettle(event: Event) {
        if (event.target instanceof Node && movesACard(event.target)) schedule();
    }

    function onMutations(records: MutationRecord[]) {
        if (records.some((r) => movesACard(r.target))) schedule();
    }

    onMounted(() => {
        const host = container.value;
        if (!host) return;

        ro = new ResizeObserver(schedule);
        ro.observe(host);
        for (const wrapper of host.querySelectorAll<HTMLElement>(".pane-wrapper")) {
            ro.observe(wrapper);
        }

        mo = new MutationObserver(onMutations);
        mo.observe(host, { childList: true, subtree: true });

        window.addEventListener("resize", schedule, { passive: true });
        document.addEventListener("transitionend", onSettle, true);
        document.addEventListener("animationend", onSettle, true);

        schedule();
    });

    onBeforeUnmount(() => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        ro?.disconnect();
        mo?.disconnect();
        window.removeEventListener("resize", schedule);
        document.removeEventListener("transitionend", onSettle, true);
        document.removeEventListener("animationend", onSettle, true);
    });
}
