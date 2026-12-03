/**
 * Reduced motion is a fade, never a cut (CONVERGE §1; motion canon P6).
 *
 * glass's guard zeroes every CSS transition under `prefers-reduced-motion:
 * reduce` (`transition-duration: 0s !important`), so a `<Transition>` or a
 * transitioned presence that moves under no preference becomes a cut under
 * reduce. PaneSlot answers that for the pane swap with Web Animations, which
 * the guard does not reach; this is the same answer for a single surface.
 *
 * `fadeHooks` are bound on a `<Transition>` only under reduce (a two-argument
 * hook tells Vue to wait for it rather than for the CSS clock, which is right
 * for that branch alone). `handoverHooks` are the same for the morph family's
 * hand-over form (`.vj-morph-handover`), whose old and new faces must never
 * show together. `fadePresence` fades an element that stays mounted and
 * toggles its presence by attribute (a `.row-presence` row).
 */

import { computed } from "vue";
import { usePreferredReducedMotion } from "@vueuse/core";

/** The reduced fade's two clocks: an exit is quicker than its entrance. */
export const REDUCED_IN_MS = 150;
export const REDUCED_OUT_MS = 100;

/** The hand-over's half (animations.css, `--duration-instant`): the old face leaves in it, the new one shows in the next. */
export const HANDOVER_HALF_MS = 100;

function fade(
    el: Element,
    from: number,
    to: number,
    ms: number,
    done?: () => void,
    hold: Keyframe = {},
) {
    play(el, [{ ...hold, opacity: from }, { ...hold, opacity: to }], ms, "cubic-bezier(0, 0, 0.2, 1)", done);
}

function play(el: Element, frames: Keyframe[], ms: number, easing: string, done?: () => void) {
    const node = el as HTMLElement;
    if (typeof node.animate !== "function") {
        done?.();
        return;
    }
    const run = node.animate(frames, {
        duration: ms,
        easing,
        fill: done ? "both" : "none",
    });
    if (!done) return;
    // The leaver holds its last frame until Vue removes it; then the hold goes,
    // so a cached node never comes back at opacity 0.
    const end = () => {
        done();
        run.cancel();
    };
    run.finished.then(end, end);
}

export function useReducedFade() {
    const motion = usePreferredReducedMotion();
    const reduced = computed(() => motion.value === "reduce");

    /** `<Transition v-bind="fadeHooks">`: a fade in and out under reduce, the CSS clock otherwise. */
    const fadeHooks = computed(() =>
        reduced.value
            ? {
                  onEnter: (el: Element, done: () => void) => fade(el, 0, 1, REDUCED_IN_MS, done),
                  onLeave: (el: Element, done: () => void) => fade(el, 1, 0, REDUCED_OUT_MS, done),
              }
            : {},
    );

    /**
     * `<Transition v-bind="handoverHooks">` on a hand-over: under reduce its
     * opacity alone, on the hand-over's own clock (animations.css): the old
     * face goes to half strength and is gone, and only then does the new one
     * show, from half strength. One face at every moment: never two over each
     * other mid-way, never a blank seat. The CSS keyframes otherwise.
     */
    const handoverHooks = computed(() =>
        reduced.value
            ? {
                  onLeave: (el: Element, done: () => void) =>
                      play(
                          el,
                          [
                              { opacity: 1, offset: 0, easing: "cubic-bezier(0.4, 0, 1, 1)" },
                              { opacity: 0.55, offset: 0.999, easing: "step-end" },
                              { opacity: 0, offset: 1 },
                          ],
                          HANDOVER_HALF_MS,
                          "linear",
                          done,
                      ),
                  onEnter: (el: Element, done: () => void) =>
                      play(
                          el,
                          [
                              { opacity: 0, offset: 0 },
                              { opacity: 0, offset: 0.499, easing: "step-end" },
                              { opacity: 0.55, offset: 0.5, easing: "cubic-bezier(0, 0, 0.2, 1)" },
                              { opacity: 1, offset: 1 },
                          ],
                          2 * HANDOVER_HALF_MS,
                          "linear",
                          done,
                      ),
              }
            : {},
    );

    /**
     * A `.row-presence` row toggled in place: under reduce it holds its open
     * height while its content fades in or out, then the row's own (cut)
     * collapse lands with nothing left to see.
     */
    function fadePresence(el: Element | null | undefined, present: boolean) {
        if (!el || !reduced.value) return;
        fade(el, present ? 0 : 1, present ? 1 : 0, present ? REDUCED_IN_MS : REDUCED_OUT_MS, undefined, {
            gridTemplateRows: "1fr",
        });
    }

    return { reduced, fadeHooks, handoverHooks, fadePresence };
}
