import type { AnyColor, HueInterpolationMethod } from "@mkbabb/value.js/color";
import type { DisplayColorSpace } from "../../color-session/color-model";
import { typesetKept, typesetNow } from "./katex/engine";
import { walkRoad } from "./space-road";
import { partnerFor, spaceBlocks, type Partner } from "./space-code";
import { highlight } from "./highlight";

/**
 * c19 repair (the judge on 72e75034a: the space change's longest frame was
 * three to seven times production's, and it was the blank between the out
 * and the in). The new space's slow parts, as pieces to run one a task while
 * the old body fades out, so the frames that build the new space only look
 * them up: each of its road's formulas typeset (KaTeX), and its code
 * highlighted for the colour on the page.
 */
export function piecesFor(
    space: DisplayColorSpace,
    color: AnyColor,
    label: string,
    partner: Partner["id"],
    hue: HueInterpolationMethod,
): (() => void)[] {
    const walk = walkRoad(space, color);
    const pieces: (() => void)[] = [];
    for (const stage of [...walk.road, ...walk.screen]) {
        const tex = stage.tex;
        if (tex && !typesetKept(tex, true)) pieces.push(() => void typesetNow(tex, true));
    }
    pieces.push(() => {
        for (const block of spaceBlocks(space, color, label, partnerFor(partner, color), hue)) highlight(block.code, block.lang);
    });
    return pieces;
}

/** Work done between two looks at the page, before it hands the thread back. */
const SLICE_MS = 8;

/** Back to the browser, so a frame that is due is drawn before the next slice. */
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Set the new space's slow parts ahead, a slice at a time, while `current()`
 * still holds (a space that changed again is not set). The first slice waits
 * for the change's own task to end, so it never lengthens that one.
 */
export async function prepareSpace(
    space: DisplayColorSpace,
    color: AnyColor,
    label: string,
    partner: Partner["id"],
    hue: HueInterpolationMethod,
    current: () => boolean,
): Promise<void> {
    await breathe();
    if (!current()) return;
    let slice = performance.now();
    for (const piece of piecesFor(space, color, label, partner, hue)) {
        if (performance.now() - slice >= SLICE_MS) {
            await breathe();
            if (!current()) return;
            slice = performance.now();
        }
        piece();
    }
}
