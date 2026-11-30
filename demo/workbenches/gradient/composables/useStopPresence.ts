/**
 * A stop arrives and leaves by shape (FIFTY-THIRD I; CONVERGE §1, "nothing
 * changes instantly, in or out"): a minted stop grows out of the point it was
 * pressed at, a removed one shrinks back into its place and fades.
 *
 * Only a stop that is NEW enters: a re-sort (a drag across a neighbour) moves
 * nodes, and a moved node plays nothing. A removed stop is gone from the model
 * at once, so its leaving is drawn by a copy of its button taken just before
 * the DOM drops it, laid where it stood (inert, unnamed, never a target) and
 * removed when its face has gone. Nothing here touches a live handle's own
 * inline transform, which carries its centring and its hover scale.
 *
 * The face (the button's painted child) is what moves, by the `scale`
 * property, so it composes with the face's own centring `translate`. It runs
 * on the Web Animations clock: under reduced motion it is a fade (glass's
 * guard snaps CSS motion, never this).
 */

import { nextTick, watch, type Ref } from "vue";
import { usePreferredReducedMotion } from "@vueuse/core";

export const STOP_ENTER_MS = 200;
export const STOP_LEAVE_MS = 140;

export function useStopPresence(bar: Ref<HTMLElement | null>, ids: () => string[]) {
    const reducedMotion = usePreferredReducedMotion();
    const seat = (id: string) => bar.value?.querySelector<HTMLElement>(`[data-stop-id="${CSS.escape(id)}"]`) ?? null;

    function play(el: HTMLElement, enter: boolean): Promise<void> {
        const face = el.firstElementChild as HTMLElement | null;
        if (!face || typeof face.animate !== "function") return Promise.resolve();
        const still = reducedMotion.value === "reduce";
        const shut: Keyframe = still ? { opacity: 0 } : { opacity: 0, scale: "0.6" };
        const open: Keyframe = still ? { opacity: 1 } : { opacity: 1, scale: "1" };
        const run = face.animate(enter ? [shut, open] : [open, shut], {
            duration: enter ? STOP_ENTER_MS : STOP_LEAVE_MS,
            easing: enter ? "cubic-bezier(0, 0, 0.2, 1)" : "cubic-bezier(0.4, 0, 1, 1)",
            fill: enter ? "none" : "forwards",
        });
        return run.finished.then(
            () => undefined,
            () => undefined,
        );
    }

    // Pre-flush, the DOM still holds a removed stop: copy its button where it
    // stands; once the DOM has the new one, it grows in.
    watch(
        () => ids().join("|"),
        async (now, was) => {
            const kept = new Set(now.split("|"));
            const old = new Set(was.split("|"));
            for (const id of old) {
                const live = id && !kept.has(id) ? seat(id) : null;
                if (!live || !bar.value) continue;
                const copy = live.cloneNode(true) as HTMLElement;
                copy.inert = true;
                copy.setAttribute("aria-hidden", "true");
                for (const a of ["data-stop-id", "role", "aria-label", "aria-valuetext", "tabindex"]) copy.removeAttribute(a);
                copy.style.pointerEvents = "none";
                bar.value.appendChild(copy);
                void play(copy, false).then(() => copy.remove());
            }
            const fresh = [...kept].filter((id) => id && !old.has(id));
            if (fresh.length === 0) return;
            await nextTick();
            for (const id of fresh) {
                const el = seat(id);
                if (el) void play(el, true);
            }
        },
        { flush: "pre" },
    );
}
