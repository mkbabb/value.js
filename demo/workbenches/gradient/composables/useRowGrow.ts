/**
 * A list row that arrives or leaves grows or folds its height (CONVERGE §1:
 * nothing changes instantly, in or out), on the clock of the stop's own row
 * (`.row-presence`, utils.css, as GradientVisualizer sets it): the height over
 * `--duration-normal` on `--ease-standard`, the content fading in with the
 * growth (a fast fade, a beat in) and out on a fast fade. A minted stop adds
 * an easing interval, and the rows under it (the CSS well) slide down to make
 * its room rather than jump (judge, c20 should-fix 1).
 *
 * `<TransitionGroup name="vj-morph" :css="false" v-bind="rowGrowHooks">`. It
 * runs on the Web Animations clock, which glass's reduced-motion guard does not
 * reach: under reduced motion the row fades at its full height instead (the
 * rows under it step, the presence's reduced reading).
 */

import { computed } from "vue";
import { useReducedFade } from "../../../shell/reducedFade";

/** The content's fade waits this long into the growth (GradientVisualizer's row presence). */
const FADE_BEAT_MS = 60;

function token(el: Element, name: string, fallback: string): string {
    return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

function ms(value: string): number {
    return value.endsWith("ms") ? parseFloat(value) : parseFloat(value) * 1000;
}

function grow(el: Element, enter: boolean, done: () => void) {
    const row = el as HTMLElement;
    if (typeof row.animate !== "function") {
        done();
        return;
    }
    const open = `${row.offsetHeight}px`;
    const rows = ms(token(row, "--duration-normal", "0.3s"));
    const fade = ms(token(row, "--duration-fast", "0.2s"));
    const size = row.animate(
        enter ? [{ blockSize: "0px" }, { blockSize: open }] : [{ blockSize: open }, { blockSize: "0px" }],
        { duration: rows, easing: token(row, "--ease-standard", "ease"), fill: "both" },
    );
    const ink = row.animate(enter ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], {
        duration: fade,
        delay: enter ? FADE_BEAT_MS : 0,
        easing: token(row, enter ? "--ease-decelerate" : "--ease-standard", "ease"),
        fill: "both",
    });
    row.style.overflow = "clip";
    const end = () => {
        done();
        row.style.overflow = "";
        size.cancel();
        ink.cancel();
    };
    size.finished.then(end, end);
}

export function useRowGrow() {
    const { reduced, fadeHooks } = useReducedFade();
    const rowGrowHooks = computed(() =>
        reduced.value
            ? fadeHooks.value
            : {
                  onEnter: (el: Element, done: () => void) => grow(el, true, done),
                  onLeave: (el: Element, done: () => void) => grow(el, false, done),
              },
    );
    return { rowGrowHooks };
}
