import { usePreferredReducedMotion } from "@vueuse/core";
import { onScopeDispose, ref, watch, type Ref } from "vue";
import { mulberry32, hashString, randomRadii, radiiToCSS } from "./prng";
import { createWobble, WOBBLE_STRETCH_MS } from "./wobble";

export interface UseWatercolorBlobOptions {
    /** The dot's element, when it wobbles (`playWobble`); absent, it is still. */
    wobbles?: Readonly<Ref<HTMLElement | null>> | undefined;
    /** Base cycle duration in ms (default 4000). */
    cycleDuration?: number;
    /** Border-radius range [lo, hi] as percentages (default [20, 80]). */
    range?: [number, number];
    /** Extra seed string mixed into the hash for unique shapes. */
    seed?: string;
    /** True while a drag drives the colour: the silhouette holds, and takes
     *  the settled colour's shape once it turns false. */
    live?: Readonly<Ref<boolean>> | undefined;
}

/**
 * Drives a watercolor dot's organic blob shape. Deterministic given `color + seed`
 * (seeds the PRNG), so the same color reproduces the same shape across mounts. The
 * seeded `border-radius` silhouette is set ONCE (the dot's identity) and is STATIC —
 * the box never re-paints its radius per frame (the §H Safari fix: a per-frame
 * `border-radius` write under the SVG filter forces the filter graph to RE-RASTERIZE
 * every frame, which flashes Safari). A dot that wobbles does so by `transform`
 * alone, on the Web Animations API (`playWobble`).
 */
export function useWatercolorBlob(
    color: Ref<string> | (() => string),
    options: UseWatercolorBlobOptions = {},
) {
    const {
        wobbles,
        cycleDuration = 4000,
        range = [20, 80],
        seed = "",
    } = options;

    const borderRadius = ref("");
    // The second seeded outline, the shape the dot takes under the pointer (the
    // original palette dot's hover). Drawn from its own copy of the colour's PRNG
    // (the second draw, as the original drew it), so the wobble's sequence below
    // is unchanged.
    const hoverBorderRadius = ref("");
    const getColor = typeof color === "function" ? color : () => color.value;
    // The colour the silhouette was last seeded from. It holds with the shape
    // through a drag, so a wet-edge filter seeded off it holds too.
    const shapeColor = ref(getColor());

    // Deterministic initial shape from color string + optional seed.
    const rng = mulberry32(hashString(getColor() + seed));
    const initial = randomRadii(rng, range[0], range[1]);
    borderRadius.value = radiiToCSS(initial);
    hoverBorderRadius.value = hoverRadiiFor(getColor() + seed, range);

    // Re-seed when color changes (a still dot). Under a drag the shape
    // holds: re-seeded per colour frame, each frame restarted the 0.6 s radius
    // transition under the SVG filter, so the dot re-rasterised its filter on
    // every frame of the drag (o1105-r2 perf). It morphs once, on the settle.
    if (!wobbles) {
        if (typeof color !== "function") {
            const { live } = options;
            const reseed = () => {
                shapeColor.value = getColor();
                const r = mulberry32(hashString(getColor() + seed));
                borderRadius.value = radiiToCSS(randomRadii(r, range[0], range[1]));
                hoverBorderRadius.value = radiiToCSS(randomRadii(r, range[0], range[1]));
            };
            watch(color, () => {
                if (!live?.value) reseed();
            });
            if (live) watch(live, (on) => on || reseed());
        }
    } else {
        playWobble(wobbles, rng, cycleDuration);
    }

    return { borderRadius, hoverBorderRadius, shapeColor };
}

/**
 * Plays the wobble a stretch at a time and chains the next as each ends. A
 * stretch is one `transform` animation, which the compositor runs: written per
 * frame instead (a custom property under a transition on `transform`), every
 * dot restyled the page and restarted its transition on every frame for as long
 * as it was on screen, 1,801 style passes in 15 idle seconds.
 *
 * Under reduced motion the dot is still. A hidden page draws nothing, and its
 * chain takes up again when it is shown.
 */
function playWobble(target: Readonly<Ref<HTMLElement | null>>, rng: () => number, cycle: number) {
    const motion = usePreferredReducedMotion();
    const next = createWobble(rng, cycle);
    let run: Animation | null = null;
    const stop = () => {
        run?.cancel();
        run = null;
    };
    const play = (el: HTMLElement) => {
        const last = run;
        // Held on its last pose until the next stretch, which starts there.
        const mine = el.animate(next(), { duration: WOBBLE_STRETCH_MS, fill: "forwards" });
        run = mine;
        last?.cancel();
        mine.onfinish = () => {
            if (run === mine) play(el);
        };
    };
    watch(
        [target, motion],
        ([el, reduced]) => {
            stop();
            if (el && reduced !== "reduce" && typeof el.animate === "function") play(el);
        },
        { immediate: true, flush: "post" },
    );
    onScopeDispose(stop);
}

/** The second seeded outline for `key`: the PRNG's second draw. */
function hoverRadiiFor(key: string, range: [number, number]): string {
    const r = mulberry32(hashString(key));
    randomRadii(r, range[0], range[1]);
    return radiiToCSS(randomRadii(r, range[0], range[1]));
}

export type WatercolorBlob = ReturnType<typeof useWatercolorBlob>;
