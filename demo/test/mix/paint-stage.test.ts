/**
 * The mix as paint (FIFTY-THIRD L) — the pure model's shape, beat by beat.
 * Born red at 561137225, whose narration was soft discs ramped toward the
 * result in flight (no goo, no pool that held two paints, no fold).
 */
import { describe, expect, it } from "vitest";
import {
    ANTICIPATE_MS,
    ANTICIPATE_SWELL,
    ARRIVE_MS,
    END_MS,
    FOLD_END_MS,
    FOLD_TURN,
    LIFT_MS,
    OUTLINE_SAMPLES,
    POOL_SWELL,
    PRESS_FRAME_MS,
    SETTLE_MS,
    narrationClock,
    narrationStep,
    outlineAt,
    outlineRadii,
    poolCentre,
    alphaAt,
    departAt,
    fieldAt,
    frameAt,
    oklabToSrgbBytes,
    paintAt,
    poolRadiusAt,
    srgbBytesToOklab,
    type PaintStage,
    type PaintTarget,
} from "../../workbenches/mix/MixAnimationCanvas/composables/paintStage";

const BROWN = srgbBytesToOklab([165, 42, 42]);
const GOLD = srgbBytesToOklab([232, 196, 64]);
const RESULT = srgbBytesToOklab([200, 120, 52]);

// Two chips 54 px apart (glass's large icon seat plus the row gap), the well below.
const stage: PaintStage = {
    sources: [
        { x: 60, y: 80, r: 20, lab: BROWN },
        { x: 114, y: 80, r: 20, lab: GOLD },
    ],
    result: RESULT,
};
const well: PaintTarget = { x: 96, y: 420, r: 36 };

const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

describe("the paint's colours", () => {
    it("OKLab carries sRGB bytes there and back exactly", () => {
        for (const rgb of [
            [165, 42, 42],
            [232, 196, 64],
            [0, 0, 0],
            [255, 255, 255],
            [12, 140, 220],
        ] as const) {
            expect(oklabToSrgbBytes(srgbBytesToOklab(rgb))).toEqual([...rgb]);
        }
    });
});

describe("anticipation and the pour", () => {
    it("at the press each chip's own paint covers it, in its own colour", () => {
        const f = frameAt(stage, well, 0);
        for (const [i, s] of stage.sources.entries()) {
            expect(fieldAt(f, s.x, s.y)).toBeGreaterThanOrEqual(1);
            expect(dist(paintAt(f, stage, s.x, s.y), stage.sources[i]!.lab)).toBeLessThan(1e-6);
        }
    });

    it("two chips side by side never bridge, even bulging", () => {
        const f = frameAt(stage, well, ANTICIPATE_MS);
        expect(fieldAt(f, 87, 80)).toBeLessThan(1);
    });

    it("a drop leaves its chip on a neck, which then snaps", () => {
        const s = stage.sources[0]!;
        const depart = departAt(0, 2);
        const along = (t: number) => {
            const f = frameAt(stage, well, t);
            const moving = f.blobs.filter((b) => b.group === 0 && (b.x !== s.x || b.y !== s.y));
            const head = moving.reduce((a, b) => (b.r > a.r ? b : a));
            // Walk the straight line from the chip to the drop's head.
            const samples = Array.from({ length: 21 }, (_, k) => k / 20).map((k) =>
                fieldAt(f, s.x + (head.x - s.x) * k, s.y + (head.y - s.y) * k),
            );
            return { gap: Math.hypot(head.x - s.x, head.y - s.y), r: head.r, min: Math.min(...samples) };
        };
        // Some moment of the pull has the drop a body-length clear of its chip
        // and still joined to it: a stretched neck, not two discs.
        const pulls = Array.from({ length: 24 }, (_, k) => along(depart + 10 + k * 10));
        const necked = pulls.filter((p) => p.gap > 1.2 * p.r && p.min >= 1);
        expect(necked.length, JSON.stringify(pulls.map((p) => [Math.round(p.gap), Math.round(p.r), +p.min.toFixed(2)]))).toBeGreaterThan(0);
        const late = along(depart + 260);
        expect(late.min, "the neck has snapped").toBeLessThan(1);
    });

    it("in flight a drop is its own pure paint, stretched along its path", () => {
        const t = (departAt(1, 2) + ARRIVE_MS) / 2;
        const f = frameAt(stage, well, t);
        const drop = f.blobs.filter((b) => b.group === 1);
        expect(drop.length, "a head and its tail").toBeGreaterThanOrEqual(2);
        const head = drop.reduce((a, b) => (b.r > a.r ? b : a));
        expect(dist(paintAt(f, stage, head.x, head.y), GOLD)).toBeLessThan(0.02);
        expect(f.mix).toBe(0);
    });
});

describe("the press answers on its own frame (judge B1)", () => {
    // Glass's large chips as color.babb.dev lays them out at 390 (28 Nov): 53 px
    // dots, 65 px apart, wearing the seeded silhouettes of brown and of
    // oklch(85% 0.16 95) (their computed corner radii).
    const D = 53;
    const pct = (v: string) => (parseFloat(v) / 100) * D;
    const cornersOf = (radii: string[]) => radii.map((v) => v.split(" ").map(pct) as [number, number]);
    const brownChip = outlineRadii(D, D, cornersOf(["49.4872% 35.7302%", "50.5128% 68.4317%", "45.2098% 31.5683%", "54.7902% 64.2698%"]));
    const goldChip = outlineRadii(D, D, cornersOf(["45.5059% 25.4385%", "54.4941% 44.8601%", "23.5472% 55.1399%", "76.4528% 74.5615%"]));
    const R = D / 2 + 0.75;
    const chips: PaintStage = {
        sources: [
            { x: 56.5, y: 274.9, r: R, lab: BROWN, outline: brownChip },
            { x: 121.5, y: 274.9, r: R, lab: GOLD, outline: goldChip },
        ],
        result: RESULT,
    };
    const below: PaintTarget = { x: 70, y: 560, r: 36 };
    /** The paint's edge from chip `i`'s centre along angle `a`, found by walking out. */
    const edgeOf = (t: number, i: number, a: number) => {
        const f = frameAt(chips, below, t);
        const s = chips.sources[i]!;
        let r = 0;
        while (r < 3 * s.r && fieldAt(f, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r) >= 1) r += 0.05;
        return r;
    };
    const angles = Array.from({ length: 36 }, (_, k) => -Math.PI + (2 * Math.PI * k) / 36);

    it("at rest each chip's paint lies on the chip's own outline, a hair past it", () => {
        for (const [i, s] of chips.sources.entries()) {
            for (const a of angles) {
                const chip = (D / 2) * outlineAt(s.outline!, Math.cos(a), Math.sin(a));
                const e = edgeOf(0, i, a);
                expect(e, `chip ${i} at ${a.toFixed(2)} rad`).toBeGreaterThanOrEqual(chip);
                expect(e - chip, `chip ${i} at ${a.toFixed(2)} rad: never a second shape beside it`).toBeLessThan(1.5);
            }
        }
    });

    it("the press's own frame already shows each chip's paint swelling out of it, all the way round", () => {
        for (const i of [0, 1]) {
            for (const a of angles) {
                const rest = edgeOf(0, i, a);
                expect(edgeOf(PRESS_FRAME_MS, i, a) - rest, `chip ${i} at ${a.toFixed(2)} rad`).toBeGreaterThan(0.5);
            }
        }
    });

    it("by the anticipation's end the swell reads: an eighth of the chip's radius, round its own shape", () => {
        expect(ANTICIPATE_SWELL).toBeGreaterThanOrEqual(0.1);
        for (const a of angles) {
            const rest = edgeOf(0, 0, a);
            const swollen = edgeOf(ANTICIPATE_MS, 0, a);
            expect(swollen / rest, `at ${a.toFixed(2)} rad`).toBeCloseTo(1 + ANTICIPATE_SWELL, 1);
            expect(swollen - rest, `at ${a.toFixed(2)} rad`).toBeGreaterThan(2.5);
        }
    });

    it("swollen, two neighbouring chips' paints never touch", () => {
        const f = frameAt(chips, below, ANTICIPATE_MS);
        const [a, b] = chips.sources;
        // Every point between them is outside one of the two (each chip's paint
        // stays inside its own box grown by the swell).
        for (let x = a!.x; x <= b!.x; x += 0.5) {
            for (let y = a!.y - 40; y <= a!.y + 40; y += 0.5) {
                const inA = Math.hypot(x - a!.x, y - a!.y) <= a!.r * (1 + ANTICIPATE_SWELL) * outlineAt(a!.outline!, x - a!.x, y - a!.y);
                const inB = Math.hypot(x - b!.x, y - b!.y) <= b!.r * (1 + ANTICIPATE_SWELL) * outlineAt(b!.outline!, x - b!.x, y - b!.y);
                expect(inA && inB, `${x}, ${y}`).toBe(false);
            }
        }
        expect(fieldAt(f, (a!.x + b!.x) / 2, a!.y)).toBeLessThan(1);
    });
});

describe("the narration's clock: a long frame never skips a beat, and the narration still ends on time", () => {
    // Frame lengths as measured: the press's swell, the plate's mount (a long
    // frame), then a software rasteriser's slow frames.
    const run = (lengths: number[], landsAt: number) => {
        let clock = narrationClock();
        let t = 0;
        const steps: number[] = [];
        lengths.forEach((length, i) => {
            const s = narrationStep(clock, length, i >= landsAt);
            clock = s.clock;
            t += s.advance;
            steps.push(s.advance);
        });
        return { t, owed: clock.owed, steps };
    };

    it("the long frame shows one step, and what it held back is made up after it", () => {
        const lengths = [PRESS_FRAME_MS, PRESS_FRAME_MS, 1400, ...Array(30).fill(133)];
        const { t, steps } = run(lengths, 2);
        expect(steps[2], "the long frame shows one 60 Hz step").toBeCloseTo(PRESS_FRAME_MS, 5);
        // No frame moves it on by more than three of its own lengths (the catching up).
        lengths.forEach((length, i) => expect(steps[i]!).toBeLessThanOrEqual(3 * length + 1e-9));
        // Back on the page's clock within a few frames, and it ends on it.
        const passedBy = (n: number) => lengths.slice(0, n).reduce((a, b) => a + b, 0);
        const tBy = (n: number) => steps.slice(0, n).reduce((a, b) => a + b, 0);
        expect(passedBy(9) - tBy(9), "caught up six frames after the long one").toBeLessThan(1e-6);
        expect(passedBy(lengths.length) - t).toBeLessThan(1e-6);
    });

    it("at 60 Hz it is the page's clock", () => {
        const { t } = run(Array(60).fill(PRESS_FRAME_MS), 0);
        expect(t).toBeCloseTo(60 * PRESS_FRAME_MS, 5);
    });

    it("frames that are all slow (a software rasteriser) keep the page's clock, none held back", () => {
        const { t, owed } = run([PRESS_FRAME_MS, ...Array(20).fill(133)], 0);
        expect(owed).toBeLessThan(133);
        expect(PRESS_FRAME_MS + 20 * 133 - t).toBeLessThan(133);
    });

    it("nothing is owed while the press waits for its mix (that wait is the swell held)", () => {
        const { owed } = run([PRESS_FRAME_MS, 300, 300], 3);
        expect(owed).toBe(0);
    });
});

describe("the fold", () => {
    it("the pool swells past the well and holds both paints at once, turning", () => {
        const t = ARRIVE_MS + 220;
        const f = frameAt(stage, well, t);
        expect(poolRadiusAt(t, well.r)).toBeGreaterThan(well.r * 1.3);
        expect(f.swirl).toBeGreaterThan(0);
        expect(f.swirl).toBeLessThan(FOLD_TURN);
        // Read a ring inside the pool: some of it is brown, some gold.
        const ring = Array.from({ length: 48 }, (_, k) => (2 * Math.PI * k) / 48).map((a) =>
            paintAt(f, stage, well.x + Math.cos(a) * well.r * 0.7, well.y + Math.sin(a) * well.r * 0.7),
        );
        const nearBrown = ring.filter((c) => dist(c, BROWN) < dist(c, GOLD) * 0.5).length;
        const nearGold = ring.filter((c) => dist(c, GOLD) < dist(c, BROWN) * 0.5).length;
        expect(nearBrown, "brown is seen in the pool").toBeGreaterThan(4);
        expect(nearGold, "gold is seen in the pool").toBeGreaterThan(4);
    });

    it("the pool is one body: no hole between the paints", () => {
        const f = frameAt(stage, well, ARRIVE_MS + 300);
        for (let k = 0; k < 24; k++) {
            const a = (2 * Math.PI * k) / 24;
            expect(fieldAt(f, well.x + Math.cos(a) * well.r, well.y + Math.sin(a) * well.r)).toBeGreaterThanOrEqual(1);
        }
    });

    it("by the fold's end every point of the pool is the mix, to the byte", () => {
        for (const t of [FOLD_END_MS, SETTLE_MS]) {
            const f = frameAt(stage, well, t);
            for (let k = 0; k < 12; k++) {
                const a = (2 * Math.PI * k) / 12;
                const c = paintAt(f, stage, well.x + Math.cos(a) * well.r * 0.5, well.y + Math.sin(a) * well.r * 0.5);
                expect(oklabToSrgbBytes(c)).toEqual([200, 120, 52]);
            }
        }
    });
});

describe("the pool's room", () => {
    it("swollen, the pool stays on the plate across; settled, it is back on the well", () => {
        // The well sits at the plate's left edge (the result dot leads its row).
        const plate = { x0: 40, y0: 380, x1: 600, y1: 520 };
        const edge: PaintTarget = { x: 40 + 16 + 36, y: 470, r: 36 };
        const swell = edge.r * POOL_SWELL;
        for (const t of [ARRIVE_MS, ARRIVE_MS + 300, FOLD_END_MS - 250]) {
            const c = poolCentre(edge, swell, t, plate);
            expect(c.x - swell * 1.18, `left at ${t}`).toBeGreaterThanOrEqual(plate.x0 + 8 - 1e-9);
        }
        const home = poolCentre(edge, swell, SETTLE_MS, plate);
        expect([home.x, home.y]).toEqual([edge.x, edge.y]);
        // The drops pour into the pool where it is.
        const f = frameAt(stage, edge, ARRIVE_MS + 200, plate);
        expect(f.pool.x).toBeGreaterThan(edge.x);
    });
});

describe("the settle", () => {
    it("the pool contracts into the dot with a damped wobble, then fades", () => {
        expect(poolRadiusAt(FOLD_END_MS - 210, well.r)).toBeGreaterThan(well.r * (POOL_SWELL - 0.1));
        const at = (t: number) => poolRadiusAt(t, well.r) / well.r;
        expect(Math.abs(at(SETTLE_MS) - 1)).toBeLessThan(0.1);
        expect(Math.abs(at(END_MS) - 1)).toBeLessThan(0.03);
        // It passes under the dot's radius once on the way (the goo's give).
        const path = Array.from({ length: 40 }, (_, k) => at(FOLD_END_MS - 200 + k * 15));
        expect(Math.min(...path)).toBeLessThan(1);
        // The paint holds whole until the dot has inked in beneath it, then lifts.
        expect(alphaAt(SETTLE_MS)).toBe(1);
        expect(alphaAt(LIFT_MS)).toBe(1);
        expect(alphaAt(END_MS)).toBe(0);
    });

    it("at the end only the pool's own outline is left: the dot's circle", () => {
        const f = frameAt(stage, well, END_MS);
        expect(f.blobs.filter((b) => b.group >= 0)).toEqual([]);
        expect(fieldAt(f, well.x + well.r * 0.97, well.y)).toBeGreaterThanOrEqual(1);
        expect(fieldAt(f, well.x + well.r * 1.05, well.y)).toBeLessThan(1);
    });
});

describe("the landing takes the dot's own shape (judge B3)", () => {
    // The WatercolorDot's seeded silhouette: each side's two corner radii sum
    // to the side (prng.ts), so no side keeps a straight run; a 72 px dot.
    const pct = [28, 72, 63, 37, 41, 66, 34, 59];
    const S = 72;
    const corners = [
        [(pct[0]! / 100) * S, (pct[4]! / 100) * S],
        [(pct[1]! / 100) * S, (pct[5]! / 100) * S],
        [(pct[2]! / 100) * S, (pct[6]! / 100) * S],
        [(pct[3]! / 100) * S, (pct[7]! / 100) * S],
    ] as const;
    const outline = outlineRadii(S, S, corners);
    const shaped: PaintStage = { ...stage, outline };
    // Points on the dot's own outline (screen axes, y down), from its centre.
    const edge = (a: number) => well.r * outlineAt(outline, Math.cos(a), Math.sin(a));

    it("the outline is the CSS shape: on the box's edge where a side's corners meet, inside it at the corners", () => {
        expect(outline).toHaveLength(OUTLINE_SAMPLES);
        // The top's two corners meet on the box's edge, 28% across: the outline reaches it there.
        const [mx, my] = [0.28 * S - S / 2, -S / 2];
        expect(outlineAt(outline, mx, my)).toBeCloseTo(Math.hypot(mx, my) / (S / 2), 1);
        // Straight up it is inside the box (the top-right corner's arc).
        expect(outlineAt(outline, 0, -1)).toBeLessThan(0.97);
        // Toward the top-left corner the 28%/41% corner's arc keeps it well in from the box's corner.
        const tl = outlineAt(outline, -Math.SQRT1_2, -Math.SQRT1_2);
        expect(tl).toBeGreaterThan(1);
        expect(tl).toBeLessThan(Math.SQRT2 - 0.05);
        // It is not a circle: the radii differ by more than a tenth around it.
        expect(Math.max(...outline) - Math.min(...outline)).toBeGreaterThan(0.1);
    });

    it("from the settle the pool's edge is the dot's edge, all the way round", () => {
        for (const t of [SETTLE_MS, LIFT_MS, (LIFT_MS + END_MS) / 2]) {
            const f = frameAt(shaped, well, t);
            for (let k = 0; k < 36; k++) {
                const a = -Math.PI + (2 * Math.PI * k) / 36;
                const r = edge(a);
                const at = (s: number) => fieldAt(f, well.x + Math.cos(a) * r * s, well.y + Math.sin(a) * r * s);
                expect(at(0.97), `inside at ${t} ms, ${a.toFixed(2)} rad`).toBeGreaterThanOrEqual(1);
                // A hair past the outline (the wet edge's cover), never a step beside it.
                expect(at(1) , `covers the edge at ${t} ms`).toBeGreaterThanOrEqual(1);
                expect(at(1.05), `nothing beside it at ${t} ms, ${a.toFixed(2)} rad`).toBeLessThan(1);
            }
        }
    });

    it("the pool is round while it folds and takes the shape only as it contracts", () => {
        const folding = frameAt(shaped, well, FOLD_END_MS - 250);
        expect(folding.shape).toBe(0);
        const settled = frameAt(shaped, well, SETTLE_MS);
        expect(settled.shape).toBe(1);
        expect(poolRadiusAt(SETTLE_MS, well.r)).toBeGreaterThan(well.r);
        expect(poolRadiusAt(SETTLE_MS, well.r) - well.r).toBeLessThan(1);
    });
});
