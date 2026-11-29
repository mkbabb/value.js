/**
 * The mix as paint (owner, FIFTY-THIRD L: "more like paint mixing with goo,
 * more audacious, more demo and animated"). The pure model: where every blob
 * of paint is at a time `t`, how far the paints have folded and how far they
 * have mixed. No DOM, no GL: `useMixingAnimation` measures the stage and owns
 * the clock, `paintRenderer` draws what this returns.
 *
 * The narration, in four beats on one clock:
 *
 *   anticipate  0 → ANTICIPATE_MS        each chip's paint, on the chip's own
 *                                        outline, swells out of it
 *   pour        → ARRIVE_MS              a drop pulls out of each chip on a
 *                                        neck that stretches and snaps, then
 *                                        flows, stretched along its path, to
 *                                        the pool
 *   fold        → FOLD_END_MS            the drops meet in a pool larger than
 *                                        the well and fold into one another:
 *                                        a spiral that tightens while every
 *                                        paint converges on the true mix
 *   settle      → SETTLE_MS (settled)    the pool contracts into the result
 *               → LIFT_MS → END_MS       dot with a damped wobble, taking the
 *                                        dot's own outline as it lands (judge
 *                                        B3: a round pool over the blob-shaped
 *                                        dot showed two shapes); once the dot
 *                                        has inked in beneath it, the paint
 *                                        fades off it
 *
 * Each source keeps its own blob group (its anchor at the chip, its drop and
 * the drop's tail), so two chips side by side never bridge; the pool body
 * joins every group it touches. Colours travel as OKLab: the paints fold in a
 * perceptual space and land exactly on the result's own bytes.
 */

import { clamp, lerp } from "@mkbabb/value.js/math";
import { easeInOutCubic, easeOutCubic, smoothStep3 } from "@mkbabb/value.js/easing";

export const ANTICIPATE_MS = 120;
/**
 * How far a chip's paint swells past the chip in the anticipation: an eighth
 * of its radius (3 px round a 53 px chip, which then reads 60 px across),
 * enough to be seen leaving the chip's edge, short of the next chip.
 */
export const ANTICIPATE_SWELL = 0.12;
/**
 * The press answers on its own frame (judge B1; STUDY 2.11, a press answered
 * within 100 ms): the narration's first frame is drawn one 60 Hz frame in, so
 * the frame that follows the press already shows the paint beginning to swell,
 * never the rest it was pressed from.
 */
export const PRESS_FRAME_MS = 1000 / 60;

/** The narration's clock between frames: the time it owes, and the last frame's length. */
export interface NarrationClock {
    owed: number;
    last: number;
}
export const narrationClock = (): NarrationClock => ({ owed: 0, last: PRESS_FRAME_MS });

/**
 * The narration's clock, a frame at a time. A frame moves the narration on by
 * no more than the frame before it took (one 60 Hz step at the least), so a
 * frame far longer than its neighbours (the plate's mount: 60 to 100 ms at 4x
 * CPU, a second and more under a software rasteriser) never skips a beat. What
 * it held back is owed and made up over the frames after it, two of a frame's
 * lengths at most each, so the narration is back on the page's clock within a
 * frame or two and ends on it.
 * Nothing is owed while the press waits for its mix (`keep` false): that wait
 * is the swell held.
 */
export function narrationStep(clock: NarrationClock, length: number, keep: boolean): { advance: number; clock: NarrationClock } {
    const shown = Math.min(length, Math.max(PRESS_FRAME_MS, clock.last));
    const repaid = Math.min(clock.owed, 2 * length);
    return {
        advance: shown + repaid,
        clock: { owed: keep ? clock.owed - repaid + (length - shown) : 0, last: length },
    };
}
/** The drops reach the pool together (a chord, not a queue). */
export const ARRIVE_MS = 640;
/** The paints have converged on the mix. */
export const FOLD_END_MS = 1350;
/** The completion event: the result dot inks in under the contracting pool. */
export const SETTLE_MS = 1400;
/** The dot is fully inked under the pool (its plate's 200 ms ink is done); the paint lifts off it. */
export const LIFT_MS = 1600;
/** The paint is gone; the canvas is parked. */
export const END_MS = 1800;
/** The pool begins to contract onto the dot. */
export const CONTRACT_MS = FOLD_END_MS - 200;

/** The drops a narration pours; further sources still mix, unpoured. */
export const MAX_SOURCES = 8;
/** Blobs per source (anchor, drop, tail) plus the pool body. */
export const MAX_BALLS = MAX_SOURCES * 3 + 1;

/** The pool swells to this multiple of the result dot's radius while it folds. */
export const POOL_SWELL = 1.55;
/** The fold's total turn at the pool's centre, in radians. */
export const FOLD_TURN = Math.PI * 3;
/** How fast the turn falls off from the pool's centre (in squared pool radii). */
export const FOLD_FALLOFF = 1.1;
/** The dot's outline is carried as this many radii, one per equal step of angle. */
export const OUTLINE_SAMPLES = 48;
/** The landed pool reaches this far past the dot's outline (css px), so the
 *  dot's wet edge (a 1.3 px displacement) inks in under paint, never beside it. */
export const LANDING_COVER = 0.75;

export type Lab = readonly [number, number, number];

export interface PaintSource {
    /** The chip's centre and radius, in stage px. */
    x: number;
    y: number;
    r: number;
    lab: Lab;
    /**
     * The chip's own outline (`outlineRadii`, over `r`): its paint sits on it at
     * the press and swells out of it, so the chip itself is seen to fill and
     * bulge. Absent (a palette's pigments), the paint is round.
     */
    outline?: readonly number[];
}

export interface PaintTarget {
    x: number;
    y: number;
    r: number;
}

export interface PaintStage {
    sources: PaintSource[];
    result: Lab;
    /**
     * The result dot's own outline (`outlineRadii`): its radius at each of
     * `OUTLINE_SAMPLES` equal steps of angle from -π (screen axes, y down),
     * over the round radius. The pool lands on it; absent, it lands round.
     */
    outline?: readonly number[];
}

/**
 * One blob of paint. `group` keeps a source's blobs together (-1 is the pool
 * body, which joins every group); `paint` is the index of the source colour it
 * carries (-1 carries none: the body gives the pool its outline, the drops
 * inside it give it its colours). An `anchor` (the paint on its chip) takes
 * its source's outline.
 */
export interface Blob {
    x: number;
    y: number;
    r: number;
    group: number;
    paint: number;
    anchor?: boolean;
}

/** The box the swollen pool must stay inside across (the result plate), stage px. */
export interface PaintRoom {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}

export interface PaintFrame {
    blobs: Blob[];
    /** The fold's turn at the pool centre (radians). */
    swirl: number;
    /** 0 = the paints as they are; 1 = all of them the mix. */
    mix: number;
    /** The whole stage's opacity (the epilogue fade). */
    alpha: number;
    /** The pool: its centre and the radius the fold falls off over. */
    pool: PaintTarget;
    /** How far the pool body has taken the dot's outline (0 round, 1 the dot's). */
    shape: number;
    /** The dot's outline (the stage's), when it has one. */
    outline?: readonly number[];
    /** Each source's chip outline, by source index, where it has one. */
    chips?: readonly (readonly number[] | undefined)[];
}

// ── sRGB bytes ↔ OKLab (Björn Ottosson's matrices) ──────────────────────────

function toLinear(v: number): number {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** Clipped sRGB bytes to OKLab. The renderer runs the exact inverse. */
export function srgbBytesToOklab([R, G, B]: readonly [number, number, number]): Lab {
    const r = toLinear(R);
    const g = toLinear(G);
    const b = toLinear(B);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
}

/** OKLab to clipped sRGB bytes: the renderer's own projection, for checks. */
export function oklabToSrgbBytes([L, a, b]: Lab): [number, number, number] {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const lin = [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    return lin.map((x) => {
        const c = clamp(x, 0, 1);
        const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
        return Math.round(v * 255);
    }) as [number, number, number];
}

// ── The timeline ────────────────────────────────────────────────────────────

/** The moment source `i` of `n` lets go of its chip. */
export function departAt(i: number, n: number): number {
    const stagger = Math.min(45, 180 / Math.max(1, n));
    return ANTICIPATE_MS + i * stagger;
}

/** The fold's turn at `t`: none before the drops meet, the full turn by the fold's end. */
export function swirlAt(t: number): number {
    const k = clamp((t - (ARRIVE_MS - 60)) / (FOLD_END_MS - (ARRIVE_MS - 60)), 0, 1);
    return FOLD_TURN * easeInOutCubic(k);
}

/** How far every paint has converged on the mix at `t`. */
export function mixAt(t: number): number {
    const k = clamp((t - (ARRIVE_MS + 140)) / (FOLD_END_MS - (ARRIVE_MS + 140)), 0, 1);
    return smoothStep3(k);
}

/** The stage's opacity: whole until the dot has inked in beneath it, then a fade. */
export function alphaAt(t: number): number {
    return 1 - smoothStep3(clamp((t - LIFT_MS) / (END_MS - LIFT_MS), 0, 1));
}

/**
 * The pool's radius at `t`: nothing until the first drop is near, a swell to
 * `POOL_SWELL` times the dot as the drops meet, then a contraction onto the
 * dot with one damped wobble (a goo morph: it gives a little under the dot and
 * comes back), landing on it exactly at the settle and holding there, a hair
 * past it (`LANDING_COVER`), while the dot inks in beneath and the paint lifts.
 */
export function poolRadiusAt(t: number, dot: number): number {
    const swell = dot * POOL_SWELL;
    if (t < ARRIVE_MS - 120) return 0;
    if (t < ARRIVE_MS + 80) {
        return swell * easeOutCubic((t - (ARRIVE_MS - 120)) / 200);
    }
    if (t < CONTRACT_MS) {
        // A breath while it folds: the pool is alive, not a disc.
        return swell * (1 + 0.025 * Math.sin(((t - ARRIVE_MS) / 260) * Math.PI));
    }
    const landed = dot + LANDING_COVER;
    const u = clamp((t - CONTRACT_MS) / (SETTLE_MS - CONTRACT_MS), 0, 1);
    // From the swell to the dot: under it once (u 0.2 to 0.6), a breath over,
    // and still at the settle (the wobble's envelope and slope both reach 0).
    return landed + (swell - landed) * (1 - u) ** 3 * Math.cos(2.5 * Math.PI * u);
}

/** How far the pool has taken the dot's outline at `t` (0 round, 1 the dot's). */
export function shapeAt(t: number): number {
    return smoothStep3(clamp((t - CONTRACT_MS) / (SETTLE_MS - CONTRACT_MS), 0, 1));
}

/**
 * The outline of a box rounded by CSS `border-radius` (the WatercolorDot's
 * seeded silhouette: four elliptical corners), as its radius from the box's
 * centre at `OUTLINE_SAMPLES` equal steps of angle from -π (screen axes, y
 * down), over `min(w, h) / 2`. `corners` are [horizontal, vertical] radii in
 * px, in CSS order: top-left, top-right, bottom-right, bottom-left. Radii
 * that overfill a side are scaled down together, as CSS does.
 */
export function outlineRadii(
    w: number,
    h: number,
    corners: readonly (readonly [number, number])[],
    samples = OUTLINE_SAMPLES,
): number[] {
    const [tl, tr, br, bl] = corners as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
    const f = Math.min(
        1,
        w / Math.max(1e-9, tl[0] + tr[0]),
        w / Math.max(1e-9, bl[0] + br[0]),
        h / Math.max(1e-9, tl[1] + bl[1]),
        h / Math.max(1e-9, tr[1] + br[1]),
    );
    const c = [tl, tr, br, bl].map(([rx, ry]) => [rx * f, ry * f] as const);
    // Inside one elliptical corner whose centre is (cx, cy): or not in its square.
    const corner = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
        rx <= 0 || ry <= 0 ? true : ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
    const inside = (x: number, y: number) => {
        if (x < 0 || y < 0 || x > w || y > h) return false;
        const [a, b, d, e] = c as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
        if (x < a[0] && y < a[1]) return corner(x, y, a[0], a[1], a[0], a[1]);
        if (x > w - b[0] && y < b[1]) return corner(x, y, w - b[0], b[1], b[0], b[1]);
        if (x > w - d[0] && y > h - d[1]) return corner(x, y, w - d[0], h - d[1], d[0], d[1]);
        if (x < e[0] && y > h - e[1]) return corner(x, y, e[0], h - e[1], e[0], e[1]);
        return true;
    };
    const round = Math.min(w, h) / 2;
    const far = Math.hypot(w, h) / 2;
    return Array.from({ length: samples }, (_, k) => {
        const a = -Math.PI + (2 * Math.PI * k) / samples;
        const [dx, dy] = [Math.cos(a), Math.sin(a)];
        // The outline is convex about the centre: one crossing, found by halving.
        let [lo, hi] = [0, far];
        for (let i = 0; i < 24; i++) {
            const mid = (lo + hi) / 2;
            if (inside(w / 2 + dx * mid, h / 2 + dy * mid)) lo = mid;
            else hi = mid;
        }
        return lo / round;
    });
}

/** The outline's radius (over the round radius) along `(dx, dy)`, between samples. */
export function outlineAt(outline: readonly number[], dx: number, dy: number): number {
    const n = outline.length;
    const u = ((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * n;
    const i = Math.floor(u);
    const k = u - i;
    return lerp(outline[((i % n) + n) % n]!, outline[(((i + 1) % n) + n) % n]!, k);
}

/**
 * Where the pool sits: inside its room across while it is swollen (the well
 * leads its row, at the plate's edge, and the fold would spill off the plate
 * and the pane), gliding back onto the well as it contracts into the dot.
 */
export function poolCentre(well: PaintTarget, swell: number, t: number, room?: PaintRoom): PaintTarget {
    if (!room) return well;
    // The swollen outline reaches a little past `swell` where the drops bulge it.
    const margin = swell * 0.18 + 8;
    const fit = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi));
    // Across only: the plate is short, and the pool may spill over its head.
    const x = fit(well.x, room.x0 + swell + margin, room.x1 - swell - margin);
    const home = smoothStep3(clamp((t - CONTRACT_MS) / (SETTLE_MS - CONTRACT_MS), 0, 1));
    return { x: lerp(x, well.x, home), y: well.y, r: well.r };
}

function quad(p0: number, p1: number, p2: number, u: number): number {
    const v = 1 - u;
    return v * v * p0 + 2 * v * u * p1 + u * u * p2;
}

/** Where drop `i` sits in the pool (its ring seat) at `t`. */
function ringSeat(i: number, n: number, pool: PaintTarget, swell: number, t: number) {
    const fold = clamp((t - ARRIVE_MS) / (FOLD_END_MS - ARRIVE_MS), 0, 1);
    const rho = swell * 0.42 * (1 - easeInOutCubic(fold));
    const phi = -Math.PI / 2 + (2 * Math.PI * i) / n + 0.5 * swirlAt(t);
    return { x: pool.x + rho * Math.cos(phi), y: pool.y + rho * Math.sin(phi) };
}

/**
 * The stage at `t`: every blob, the fold's turn, the mix and the fade. The
 * pool follows `target` (measured each frame, so a scroll or the plate's own
 * entrance moves it); the chips are where they were when the mix began.
 */
export function frameAt(stage: PaintStage, well: PaintTarget, t: number, room?: PaintRoom): PaintFrame {
    const n = Math.min(stage.sources.length, MAX_SOURCES);
    const swell = well.r * POOL_SWELL;
    const blobs: Blob[] = [];
    const target = poolCentre(well, swell, t, room);

    const body = poolRadiusAt(t, target.r);
    if (body > 0.5) blobs.push({ x: target.x, y: target.y, r: body, group: -1, paint: -1 });

    for (let i = 0; i < n; i++) {
        const s = stage.sources[i]!;
        const depart = departAt(i, n);
        const bulge = easeOutCubic(clamp(t / ANTICIPATE_MS, 0, 1));

        // The anchor: the chip's own paint, on the chip's own outline, swelling
        // out of it, then giving itself to the drop (the neck between them
        // stretches and snaps as the drop leaves).
        const leave = smoothStep3(clamp((t - depart) / 300, 0, 1));
        const anchorR = s.r * (1 + ANTICIPATE_SWELL * bulge) * (1 - leave);
        if (anchorR > 0.5) blobs.push({ x: s.x, y: s.y, r: anchorR, group: i, paint: i, ...(s.outline ? { anchor: true } : {}) });

        if (t <= depart) continue;
        const seat = ringSeat(i, n, target, swell, Math.max(t, ARRIVE_MS));
        const travel = clamp((t - depart) / (ARRIVE_MS - depart), 0, 1);
        const u = easeInOutCubic(travel);
        // A bow off the straight line, alternating sides: the drops arc in.
        const dx = seat.x - s.x;
        const dy = seat.y - s.y;
        const dist = Math.hypot(dx, dy) || 1;
        const bow = clamp(dist * 0.2, 16, 80) * (i % 2 === 0 ? 1 : -1);
        const cx = (s.x + seat.x) / 2 + (-dy / dist) * bow;
        const cy = (s.y + seat.y) / 2 + (dx / dist) * bow;
        const at = (k: number) => ({ x: quad(s.x, cx, seat.x, k), y: quad(s.y, cy, seat.y, k) });

        // In the pool the drop holds its ring seat (which turns with the fold
        // and closes on the centre); in flight it rides its arc.
        const head = travel < 1 ? at(u) : ringSeat(i, n, target, swell, t);
        // Once the paints have become the mix the drops melt into the body, so
        // the pool's last outline is the result dot's own.
        const melt = 1 - smoothStep3(clamp((t - CONTRACT_MS) / (SETTLE_MS - CONTRACT_MS), 0, 1));
        const headR = lerp(s.r * 0.8, swell * 0.62, u) * melt;
        if (headR < 0.5) continue;
        blobs.push({ x: head.x, y: head.y, r: headR, group: i, paint: i });

        // The tail: a smaller blob a little behind on the arc, so a moving drop
        // is a teardrop stretched along its path; it catches up on arrival.
        const lag = 0.12 * Math.sin(Math.PI * travel);
        if (lag > 0.005) {
            const tail = at(clamp(u - lag, 0, 1));
            blobs.push({ x: tail.x, y: tail.y, r: headR * 0.62, group: i, paint: i });
        }
    }

    return {
        blobs,
        swirl: swirlAt(t),
        mix: mixAt(t),
        alpha: alphaAt(t),
        pool: { x: target.x, y: target.y, r: Math.max(swell, 1) },
        shape: stage.outline ? shapeAt(t) : 0,
        ...(stage.outline ? { outline: stage.outline } : {}),
        ...(stage.sources.some((s) => s.outline) ? { chips: stage.sources.map((s) => s.outline) } : {}),
    };
}

// ── The renderer's field, mirrored on the CPU (for the checks and the box) ──

/** A blob's reach: past `REACH` radii it adds nothing to the outline. */
export const REACH = 1.6;
/** One blob alone is drawn out to exactly its radius. */
const ISO = (1 - 1 / (REACH * REACH)) ** 2;

/** The pool body's reach along `(dx, dy)`: round, or (by `shape`) the dot's outline. */
function bodyScale(frame: PaintFrame, dx: number, dy: number): number {
    if (!frame.outline || frame.shape <= 0) return 1;
    return lerp(1, outlineAt(frame.outline, dx, dy), frame.shape);
}

/** A blob's reach along `(dx, dy)`: the body's, an anchor's chip outline, or round. */
function blobScale(frame: PaintFrame, b: Blob, dx: number, dy: number): number {
    if (b.group < 0) return bodyScale(frame, dx, dy);
    const chip = b.anchor ? frame.chips?.[b.group] : undefined;
    return chip ? outlineAt(chip, dx, dy) : 1;
}

function kernel(frame: PaintFrame, b: Blob, x: number, y: number): number {
    const R = b.r * REACH * blobScale(frame, b, x - b.x, y - b.y);
    const q = 1 - ((x - b.x) ** 2 + (y - b.y) ** 2) / (R * R);
    return q > 0 ? (q * q) / ISO : 0;
}

/**
 * The outline's field at a point: the pool body plus the strongest source
 * group. Inside the paint where it is 1 or more. Each group stands alone, so
 * chips side by side never bridge; the body joins any group that reaches it.
 */
export function fieldAt(frame: PaintFrame, x: number, y: number): number {
    let body = 0;
    const groups = new Map<number, number>();
    for (const b of frame.blobs) {
        const k = kernel(frame, b, x, y);
        if (k === 0) continue;
        if (b.group < 0) body += k;
        else groups.set(b.group, (groups.get(b.group) ?? 0) + k);
    }
    let strongest = 0;
    for (const v of groups.values()) strongest = Math.max(strongest, v);
    return body + strongest;
}

/**
 * The paint's colour at a point (OKLab): each source's paint weighted by how
 * near its blobs are once the point is turned by the fold, then carried
 * toward the mix. The renderer computes the same thing per pixel.
 */
export function paintAt(frame: PaintFrame, stage: PaintStage, x: number, y: number): Lab {
    const { pool, swirl } = frame;
    const dx = x - pool.x;
    const dy = y - pool.y;
    const theta = swirl * Math.exp(-(dx * dx + dy * dy) / (pool.r * pool.r * FOLD_FALLOFF));
    const qx = pool.x + Math.cos(theta) * dx - Math.sin(theta) * dy;
    const qy = pool.y + Math.sin(theta) * dx + Math.cos(theta) * dy;
    let a0 = 0;
    let a1 = 0;
    let a2 = 0;
    let sum = 0;
    for (const b of frame.blobs) {
        if (b.paint < 0) continue;
        const g = (b.r * b.r) / ((qx - b.x) ** 2 + (qy - b.y) ** 2 + 1);
        const w = g * g * g;
        const lab = stage.sources[b.paint]!.lab;
        a0 += w * lab[0];
        a1 += w * lab[1];
        a2 += w * lab[2];
        sum += w;
    }
    const paint: Lab = sum > 0 ? [a0 / sum, a1 / sum, a2 / sum] : stage.result;
    return [
        lerp(paint[0], stage.result[0], frame.mix),
        lerp(paint[1], stage.result[1], frame.mix),
        lerp(paint[2], stage.result[2], frame.mix),
    ];
}

/** The box every blob's outline fits inside (stage px), for the scissor. */
export function frameBounds(frame: PaintFrame): { x0: number; y0: number; x1: number; y1: number } | null {
    if (frame.blobs.length === 0) return null;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    const widest = frame.outline && frame.shape > 0 ? lerp(1, Math.max(...frame.outline), frame.shape) : 1;
    for (const b of frame.blobs) {
        const chip = b.anchor ? frame.chips?.[b.group] : undefined;
        const R = b.r * REACH * (b.group < 0 ? widest : chip ? Math.max(...chip) : 1);
        x0 = Math.min(x0, b.x - R);
        y0 = Math.min(y0, b.y - R);
        x1 = Math.max(x1, b.x + R);
        y1 = Math.max(y1, b.y + R);
    }
    return { x0, y0, x1, y1 };
}
