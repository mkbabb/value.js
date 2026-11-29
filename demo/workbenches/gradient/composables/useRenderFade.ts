/**
 * A gradient surface never changes its paint in one frame (FIFTY-THIRD I;
 * CONVERGE §1, "nothing changes instantly"). A CSS gradient cannot be
 * transitioned, so a discrete change (the type, the space, a colour applied, a
 * stop removed, a reset, a pasted CSS) lays the OLD paint on a layer over the
 * new and fades that layer off; a continuous gesture (a stop dragged, the angle
 * slid) writes every frame and is tracked frame by frame, the hand's own
 * motion being the tween.
 *
 * The test between the two is time: a change that arrives after the surface
 * has been still for `REST_MS` is discrete and fades; a change that follows
 * another within it is part of a gesture and does not start a second fade
 * (the first one, if running, carries on). The fade rides the Web Animations
 * clock, so under reduced motion it is the same fade (glass's guard snaps CSS
 * transitions, never this).
 *
 * The layer is the host's own element (an absolutely placed span over the
 * surface, `.render-was`), painting `var(--was-render)`.
 */

import { onBeforeUnmount, watch, type Ref } from "vue";

/** A surface still for this long takes its next change as a discrete one. */
export const REST_MS = 120;
/** The cross-fade's clock: inside the 200 ms of a surface that changes. */
export const RENDER_FADE_MS = 180;

export function useRenderFade(layer: Ref<HTMLElement | null>, paint: () => string) {
    let lastChange = -Infinity;
    let running: Animation | null = null;

    const stop = watch(paint, (next, prev) => {
        const now = performance.now();
        const still = now - lastChange >= REST_MS;
        lastChange = now;
        const el = layer.value;
        if (!el || !prev || next === prev || !still || typeof el.animate !== "function") return;
        running?.cancel();
        el.style.setProperty("--was-render", prev);
        running = el.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: RENDER_FADE_MS,
            easing: "cubic-bezier(0.4, 0, 0.2, 1)",
        });
        const done = running;
        done.finished.then(
            () => {
                if (running === done) running = null;
            },
            () => {},
        );
    });

    onBeforeUnmount(() => {
        stop();
        running?.cancel();
    });
}
