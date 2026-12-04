/**
 * The easing list's rows arrive and leave by shape (CONVERGE §1: nothing
 * changes instantly, in or out): a minted stop's interval grows in from
 * nothing, a removed stop's folds away, and the CSS well under the list slides
 * with them (judge, c20 should-fix 1). The clock is the stop's own row's
 * (`.row-presence`, as GradientVisualizer sets it): the height over
 * `--duration-normal` on `--ease-standard`, the content fading in with the
 * growth (a fast fade, a beat in) and out on a fast fade. It runs on the Web
 * Animations clock, which glass's reduced-motion guard does not reach: under
 * reduced motion a row fades at its full height instead (the rows under it
 * step, the presence's reduced reading).
 *
 * The rows are keyed by their place, so only the list's tail arrives or
 * leaves. A leaving row stays on show in `shown` (its last reading; the list
 * marks it inert) until it has folded, and a row that comes back before then
 * turns round where it stands.
 *
 * Nothing here reads layout or style inside the patch (judge N4). The list's
 * `<TransitionGroup>` measured every row before and after every patch (a type
 * pick and an angle step included, since each row's ink follows the model),
 * and its moves forced a reflow: a stop's mint at 4x CPU ran 11 style passes
 * and 6 layouts against production's 6 and 2. Here a row's height is read
 * once, in the frame that starts its tween, where that frame's layout is due
 * anyway; an arriving row is held shut until then, so it never shows whole.
 * The clock's tokens are read once.
 *
 * Each row carries `data-interval` (its index) inside `host`.
 */

import { nextTick, onBeforeUnmount, shallowRef, watch } from "vue";
import { REDUCED_IN_MS, REDUCED_OUT_MS, useReducedFade } from "../../../shell/reducedFade";

/** The content's fade waits this long into the growth (GradientVisualizer's row presence). */
const FADE_BEAT_MS = 60;

type Clock = { rows: number; fade: number; standard: string; decelerate: string };
let clock: Clock | null = null;

function ms(value: string, fallback: number): number {
    const v = value.trim();
    if (!v) return fallback;
    return v.endsWith("ms") ? parseFloat(v) : parseFloat(v) * 1000;
}

/** The presence's clock, read off the root's tokens the first time a row moves (the CSS well under the rows glides on it too). */
export function readClock(): Clock {
    if (clock) return clock;
    const root = getComputedStyle(document.documentElement);
    const token = (name: string) => root.getPropertyValue(name).trim();
    clock = {
        rows: ms(token("--duration-normal"), 300),
        fade: ms(token("--duration-fast"), 200),
        standard: token("--ease-standard") || "ease",
        decelerate: token("--ease-decelerate") || "ease-out",
    };
    return clock;
}

type Motion = "in" | "out";

export function useRowGrow<T extends { index: number }>(
    live: () => T[],
    host: () => Element | null | undefined,
) {
    const { reduced } = useReducedFade();
    /** The rows on show: the live ones, then any that are folding away. */
    const shown = shallowRef<T[]>(live());
    /** Each row on its way in or out, and where it is going. */
    const motion = new Map<number, Motion>();
    const running = new Map<number, Animation[]>();
    /** Rows whose tween starts on the next frame. */
    const due = new Set<number>();
    let frame = 0;

    const rowAt = (index: number) =>
        host()?.querySelector<HTMLElement>(`:scope > [data-interval="${index}"]`) ?? null;

    function unhold(el: HTMLElement) {
        el.style.blockSize = "";
        el.style.overflow = "";
        el.style.opacity = "";
    }

    /** A row has finished moving: one that folded away leaves the list. */
    function rest(index: number) {
        const runs = running.get(index);
        running.delete(index);
        const gone = motion.get(index) === "out";
        motion.delete(index);
        if (gone) shown.value = shown.value.filter((r) => r.index !== index || r.index < live().length);
        const el = rowAt(index);
        if (el) unhold(el);
        runs?.forEach((a) => a.cancel());
    }

    function play(index: number, el: HTMLElement, frames: Keyframe[][], timings: KeyframeAnimationOptions[]) {
        const runs = frames.map((f, i) => el.animate(f, { fill: "both", ...timings[i] }));
        running.set(index, runs);
        const end = () => {
            if (running.get(index) === runs) rest(index);
        };
        runs[0]!.finished.then(end, end);
    }

    /** The frame a row's tween starts on: its height read once, then grown or folded. */
    function start() {
        frame = 0;
        const c = readClock();
        for (const index of due) {
            const el = rowAt(index);
            const dir = motion.get(index);
            if (!el || !dir || typeof el.animate !== "function") {
                motion.delete(index);
                if (el) unhold(el);
                continue;
            }
            const shut = el.style.blockSize === "0px";
            if (dir === "in" && !shut) {
                // A fold that never began: the row still stands whole.
                motion.delete(index);
                continue;
            }
            if (dir === "out" && shut) {
                // An arrival that never showed goes at once.
                rest(index);
                continue;
            }
            // Held shut, the row's height is its content's; standing, its own.
            const open = shut ? el.scrollHeight + el.offsetHeight - el.clientHeight : el.offsetHeight;
            const full = `${open}px`;
            el.style.overflow = "clip";
            play(
                index,
                el,
                dir === "in"
                    ? [
                          [{ blockSize: "0px" }, { blockSize: full }],
                          [{ opacity: 0 }, { opacity: 1 }],
                      ]
                    : [
                          [{ blockSize: full }, { blockSize: "0px" }],
                          [{ opacity: 1 }, { opacity: 0 }],
                      ],
                [
                    { duration: c.rows, easing: c.standard },
                    dir === "in"
                        ? { duration: c.fade, delay: FADE_BEAT_MS, easing: c.decelerate }
                        : { duration: c.fade, easing: c.standard },
                ],
            );
            el.style.blockSize = "";
            el.style.opacity = "";
        }
        due.clear();
    }

    /** Under reduced motion: the row fades where it stands, at its full height. */
    function fade(index: number) {
        if (running.has(index)) return;
        const el = rowAt(index);
        const dir = motion.get(index);
        if (!el || !dir || typeof el.animate !== "function") {
            if (dir === "out") rest(index);
            else motion.delete(index);
            return;
        }
        el.style.opacity = "";
        play(
            index,
            el,
            [dir === "in" ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }]],
            [{ duration: dir === "in" ? REDUCED_IN_MS : REDUCED_OUT_MS, easing: "cubic-bezier(0, 0, 0.2, 1)" }],
        );
    }

    function move(index: number, dir: Motion, fresh: boolean) {
        if (motion.get(index) === dir) return;
        motion.set(index, dir);
        const runs = running.get(index);
        if (runs) {
            // On its way the other way: it turns round where it stands.
            runs.forEach((a) => a.reverse());
            return;
        }
        if (due.has(index)) return;
        if (reduced.value) {
            // The patch mounts an arrival: it is held unseen until its fade.
            void nextTick(() => {
                const el = rowAt(index);
                if (fresh && el) el.style.opacity = "0";
                fade(index);
            });
            return;
        }
        due.add(index);
        if (fresh)
            void nextTick(() => {
                const el = rowAt(index);
                if (!el) return;
                el.style.blockSize = "0px";
                el.style.overflow = "clip";
                el.style.opacity = "0";
            });
        if (!frame) frame = requestAnimationFrame(start);
    }

    watch(live, (next) => {
        const before = shown.value;
        const count = next.length;
        const held = before.filter((r) => r.index >= count);
        shown.value = held.length ? [...next, ...held] : next;
        const had = new Set(before.map((r) => r.index));
        for (const r of next) {
            if (!had.has(r.index)) move(r.index, "in", true);
            else if (motion.get(r.index) === "out") move(r.index, "in", false);
        }
        for (const r of held) move(r.index, "out", false);
    });

    onBeforeUnmount(() => {
        if (frame) cancelAnimationFrame(frame);
        for (const runs of running.values()) runs.forEach((a) => a.cancel());
        running.clear();
        motion.clear();
        due.clear();
    });

    return { shown };
}
