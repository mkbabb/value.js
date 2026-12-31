import { test, expect, type Page } from "@playwright/test";
import { setupEnvNoise } from "../fixtures/env-noise";
import { mainPane } from "../fixtures/dock";

/**
 * The mix as paint (owner, FIFTY-THIRD L: "mixing animation should be totally
 * re-invented, more like paint mixing with goo, more audacious, more demo and
 * animated").
 *
 * Born red against 561137225, whose narration was soft radial discs on a 2D
 * canvas, each disc already ramped toward the result before it reached the
 * well, so the well never held two paints at once:
 *   · the narration draws on a WebGL2 paint canvas made for it, and leaves
 *     none behind when it ends;
 *   · in the pool the two paints are seen together, folding (each covers a
 *     real share of the pool at one moment), before the pool becomes the mix;
 *   · under reduced motion nothing pours: the result plate fades in on its
 *     own clock (a fade, not a cut).
 *
 * Born red against 372c5492f (the re-judge, B1): the plate's seat held shut
 * through the press's frame and two more, so the first change the eye saw came
 * three or more frames after the press. The press now answers on its own frame
 * (each chip's paint swells out of it), and the plate opens on the next.
 *
 * Born red against 0fdc4bac1 (the judge's verdict, c60g repair):
 *   · B1: the paint's WebGL2 context and program were built at the press (a
 *     40 to 60 ms task at 4x CPU, its frame over the 100 ms answer band), and
 *     the result plate opened 48 px in the press's first frame (its padding
 *     under border-box and the column's gap), then jumped again;
 *   · B3: the pool landed as a disc on the blob-shaped dot (two shapes, one
 *     over the other), with the well's dashed rim beside it.
 *
 * Born red against dd7b4b045 (the c20 judge, N2): a second mix cut the shown
 * result out in one frame (the plate stood empty, then the well faded in), and
 * under reduced motion the plate blinked (blank for a frame, then whole).
 *
 * Born red against 402f5d330 (the c20 judge, round 2):
 *   · N3: the plate's second frame moved the controls under it 58 to 75 px of
 *     a 146 px travel (its clock counted the long frame that mounted it);
 *   · N2b: at 844x390 with the result in view a second mix, which pours
 *     nothing there, dropped the seat to the well's height for a frame (the
 *     port's scroll clamped and its content jumped 65 px), and the shown and
 *     the new result were drawn together for about 85 ms.
 */

const BROWN = [165, 42, 42];
// oklch(85% 0.16 95), clipped to sRGB bytes.
const GOLD_CSS = "oklch(85% 0.16 95)";
/** The narration's time, as a share of the wall clock (`slowNarration`). */
const SLOW = 0.2;
/** The most narration one drawn frame may carry, in ms. */
const FRAME_STEP_MS = 40;
/** The slowed narration (1.8 s, 45 frames at the most) has ended by here, at 500 ms a frame. */
const SLOWED_END_MS = 30_000;

/**
 * Slow the narration, and nothing else. Its clock is the sum of its rAF
 * timestamps' deltas (glass's useRAFLoop reads `requestAnimationFrame` at each
 * frame), so slowing the timestamps a callback is handed slows its time, and
 * every frame it draws is the frame of that moment. A software renderer on a
 * busy machine draws a frame in hundreds of ms: at full speed it can step clean
 * over a beat (the fold's 400 ms, the landing's 200). At a fifth of the speed,
 * and never more than `FRAME_STEP_MS` a frame, each beat is drawn in several.
 */
async function slowNarration(page: Page) {
    await page.evaluate(
        ({ slow, most }) => {
            const native = window.requestAnimationFrame.bind(window);
            let last: number | null = null;
            let shown = 0;
            window.requestAnimationFrame = (cb) =>
                native((t) => {
                    // Every callback of one frame is handed one time.
                    if (last === null) shown = t;
                    else shown += Math.min(Math.max(0, t - last) * slow, most);
                    last = t;
                    cb(shown);
                });
        },
        { slow: SLOW, most: FRAME_STEP_MS },
    );
}

async function openMix(page: Page) {
    await page.goto(`/#/mix?mc=brown%7C${encodeURIComponent(GOLD_CSS)}`);
    const main = mainPane(page);
    await expect(main.locator("[data-mix-source]")).toHaveCount(2, { timeout: 60_000 });
    await page.waitForTimeout(800);
    return main;
}

async function bytesOf(page: Page, css: string): Promise<number[]> {
    return page.evaluate((css) => {
        const cv = document.createElement("canvas").getContext("2d")!;
        cv.fillStyle = css;
        cv.fillRect(0, 0, 1, 1);
        const d = cv.getImageData(0, 0, 1, 1).data;
        return [d[0]!, d[1]!, d[2]!];
    }, css);
}

test.describe.configure({ timeout: 90_000 });

/** Every context a paint canvas is given, from the page's start. */
function trackPaintContexts() {
    const w = window as unknown as { __earlyKinds: string[] };
    w.__earlyKinds = [];
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        if (this.classList.contains("mix-paint-canvas")) w.__earlyKinds.push(kind);
        return (orig as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof orig;
}

test("the mix pours as paint: two paints fold in the pool, then the canvas is gone", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(trackPaintContexts);
    const consoleErrors = setupEnvNoise(page);
    const main = await openMix(page);
    const gold = await bytesOf(page, GOLD_CSS);

    // Record the paint canvas's context type from the page itself, from the
    // page's start (the program is built while the pane is idle, before the
    // press: an instrument installed later would miss it).
    await page.evaluate(() => {
        const w = window as unknown as { __kinds: string[] };
        w.__kinds = (window as unknown as { __earlyKinds?: string[] }).__earlyKinds ?? [];
    });
    // Record the paint canvas's life from the page itself,
    // and read its own pixels as each frame is drawn (right after the draw
    // call, while the frame is still in its buffer): around the well, how much
    // of the paint is brown and how much gold. The screenshot clock of a
    // software renderer is far slower than the narration; the canvas's own
    // frames are not.
    await page.evaluate(
        ({ brown, gold }) => {
            type Paint = { seen: number; kinds: string[]; best: { brown: number; gold: number }; frames: number };
            const w = window as unknown as { __paint: Paint };
            w.__paint = { seen: 0, kinds: [], best: { brown: 0, gold: 0 }, frames: 0 };
            w.__paint.kinds = (window as unknown as { __kinds: string[] }).__kinds;
            const near = (d: Uint8ClampedArray, i: number, c: number[]) =>
                Math.abs(d[i]! - c[0]!) <= 28 && Math.abs(d[i + 1]! - c[1]!) <= 28 && Math.abs(d[i + 2]! - c[2]!) <= 28;
            const read = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
            const sample = (cv: HTMLCanvasElement) => {
                const well = document.querySelector("[data-mix-target]");
                if (well && cv.width > 0) {
                    w.__paint.seen++;
                    const cb = cv.getBoundingClientRect();
                    const wb = well.getBoundingClientRect();
                    const k = cv.width / cb.width;
                    const pad = wb.width * 0.8;
                    const x = Math.max(0, Math.round((wb.left - pad - cb.left) * k));
                    const y = Math.max(0, Math.round((wb.top - pad - cb.top) * k));
                    const sw = Math.min(cv.width - x, Math.round((wb.width + 2 * pad) * k));
                    const sh = Math.min(cv.height - y, Math.round((wb.height + 2 * pad) * k));
                    if (sw > 0 && sh > 0) {
                        read.canvas.width = sw;
                        read.canvas.height = sh;
                        read.clearRect(0, 0, sw, sh);
                        read.drawImage(cv, x, y, sw, sh, 0, 0, sw, sh);
                        const d = read.getImageData(0, 0, sw, sh).data;
                        let b = 0;
                        let g = 0;
                        for (let i = 0; i < d.length; i += 4) {
                            if (d[i + 3]! < 230) continue;
                            if (near(d, i, brown)) b++;
                            else if (near(d, i, gold)) g++;
                        }
                        const n = sw * sh;
                        const share = { brown: b / n, gold: g / n };
                        w.__paint.frames++;
                        if (Math.min(share.brown, share.gold) > Math.min(w.__paint.best.brown, w.__paint.best.gold))
                            w.__paint.best = share;
                    }
                }
            };
            const draw = WebGL2RenderingContext.prototype.drawArrays;
            WebGL2RenderingContext.prototype.drawArrays = function (this: WebGL2RenderingContext, ...args) {
                draw.apply(this, args);
                const cv = this.canvas;
                if (cv instanceof HTMLCanvasElement && cv.classList.contains("mix-paint-canvas")) sample(cv);
            };
        },
        { brown: BROWN, gold },
    );

    await slowNarration(page);

    await main.getByRole("button", { name: "Mix", exact: true }).click();
    await expect(main.locator("[data-mix-target]")).toBeVisible({ timeout: 2000 });
    await expect(page.locator(".mix-paint-canvas")).toHaveCount(0, { timeout: SLOWED_END_MS });

    const paint = await page.evaluate(
        () =>
            (window as unknown as { __paint: { seen: number; kinds: string[]; best: { brown: number; gold: number }; frames: number } })
                .__paint,
    );
    expect(paint.seen, "a paint canvas is made for the narration").toBeGreaterThan(0);
    expect(paint.kinds, "the paint is drawn with WebGL2").toContain("webgl2");
    // Both paints, each over a real share of the box around the pool, in one frame.
    expect(Math.min(paint.best.brown, paint.best.gold), JSON.stringify(paint)).toBeGreaterThan(0.02);

    // The plate inks in on the clock's settle; the paint's canvas is gone after.
    await expect(main.getByText(/^oklab\(/).first()).toBeVisible({ timeout: 3000 });
    await expect(page.locator(".mix-paint-canvas")).toHaveCount(0, { timeout: SLOWED_END_MS });
    expect(consoleErrors).toEqual([]);
});

// The pool folds past the place the pane ended at the press (the plate has since
// opened under it). Born red against b447e4304: the canvas kept the pane's
// height at the press, and the swollen pool was cut straight across its foot.
for (const [width, height] of [
    [1440, 900],
    [390, 844],
] as const) {
    test(`the pool is drawn whole: no paint meets the canvas's own edge (${width})`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        const consoleErrors = setupEnvNoise(page);
        const main = await openMix(page);
        await page.evaluate(() => {
            const w = window as unknown as { __edge: { past: number; cut: number[] } };
            // `past`: frames with paint below the canvas's height at the press.
            w.__edge = { past: 0, cut: [] };
            let first = 0;
            const read = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
            const painted = (cv: HTMLCanvasElement, y: number) => {
                read.canvas.width = cv.width;
                read.canvas.height = 1;
                read.drawImage(cv, 0, y, cv.width, 1, 0, 0, cv.width, 1);
                const d = read.getImageData(0, 0, cv.width, 1).data;
                let n = 0;
                for (let i = 3; i < d.length; i += 4) if (d[i]! > 128) n++;
                return n;
            };
            const draw = WebGL2RenderingContext.prototype.drawArrays;
            WebGL2RenderingContext.prototype.drawArrays = function (this: WebGL2RenderingContext, ...args) {
                draw.apply(this, args);
                const cv = this.canvas;
                if (!(cv instanceof HTMLCanvasElement) || !cv.isConnected || !cv.classList.contains("mix-paint-canvas")) return;
                first ||= cv.height;
                if (cv.height > first && painted(cv, first) > 0) w.__edge.past++;
                w.__edge.cut.push(painted(cv, cv.height - 1));
            };
        });
        await slowNarration(page);
        await main.getByRole("button", { name: "Mix", exact: true }).click();
        await expect(main.getByText(/^oklab\(/).first()).toBeVisible({ timeout: SLOWED_END_MS });
        await expect(page.locator(".mix-paint-canvas")).toHaveCount(0, { timeout: SLOWED_END_MS });
        const edge = await page.evaluate(() => (window as unknown as { __edge: { past: number; cut: number[] } }).__edge);
        expect(edge.cut.length, "the paint was drawn").toBeGreaterThan(3);
        expect(Math.max(...edge.cut), `painted px on the canvas's last row, by frame: ${JSON.stringify(edge.cut)}`).toBe(0);
        expect(edge.past, "the pool folds past the pane's end at the press").toBeGreaterThan(0);
        expect(consoleErrors).toEqual([]);
    });
}

test("reduced motion: nothing pours, the result fades in", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const consoleErrors = setupEnvNoise(page);
    const main = await openMix(page);

    await page.evaluate(() => {
        const w = window as unknown as { __fade: { from: string; to: string; ms: number } | null; __canvas: number };
        w.__fade = null;
        w.__canvas = 0;
        new MutationObserver((records) => {
            if (document.querySelector(".mix-paint-canvas")) w.__canvas++;
            for (const r of records)
                for (const node of r.addedNodes) {
                    if (!(node instanceof HTMLElement) || !node.matches(".mix-plate-seat, .mix-plate")) continue;
                    const a = node.getAnimations().find((x) => !(x as CSSTransition).transitionProperty);
                    const kf = (a?.effect as KeyframeEffect | null)?.getKeyframes() ?? [];
                    if (a && kf.length === 2)
                        w.__fade = {
                            from: String(kf[0]!.opacity),
                            to: String(kf[1]!.opacity),
                            ms: Number(a.effect!.getTiming().duration),
                        };
                }
        }).observe(document.body, { childList: true, subtree: true });
    });

    const mix = main.getByRole("button", { name: "Mix", exact: true });
    await mix.scrollIntoViewIfNeeded();
    await mix.click();
    await expect(main.getByText(/^oklab\(/).first()).toBeVisible({ timeout: 2000 });
    const seen = await page.evaluate(() => {
        const w = window as unknown as { __fade: unknown; __canvas: number };
        return { fade: w.__fade, canvas: w.__canvas };
    });
    expect(seen.canvas, "no paint under reduced motion").toBe(0);
    expect(seen.fade, "the result plate fades in").toMatchObject({ from: "0", to: "1" });
    expect((seen.fade as { ms: number }).ms, "a fade, not a cut").toBeGreaterThanOrEqual(120);
    expect(consoleErrors).toEqual([]);
});

test("B1: the paint's program is built while the pane is idle, never at the press", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript(() => {
        const w = window as unknown as { __gl: { contexts: number[]; links: number[]; draws: number } };
        w.__gl = { contexts: [], links: [], draws: 0 };
        const paint = (cv: unknown) => cv instanceof HTMLCanvasElement && cv.classList.contains("mix-paint-canvas");
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
            if (paint(this)) w.__gl.contexts.push(performance.now());
            return (getContext as (...a: unknown[]) => unknown).call(this, kind, ...rest);
        } as typeof getContext;
        const link = WebGL2RenderingContext.prototype.linkProgram;
        WebGL2RenderingContext.prototype.linkProgram = function (this: WebGL2RenderingContext, program) {
            if (paint(this.canvas)) w.__gl.links.push(performance.now());
            return link.call(this, program);
        };
        const draw = WebGL2RenderingContext.prototype.drawArrays;
        WebGL2RenderingContext.prototype.drawArrays = function (this: WebGL2RenderingContext, ...a) {
            if (paint(this.canvas)) w.__gl.draws++;
            return draw.apply(this, a);
        };
    });
    const consoleErrors = setupEnvNoise(page);
    const main = await openMix(page);
    type GL = { contexts: number[]; links: number[]; draws: number };
    const gl = () => page.evaluate(() => (window as unknown as { __gl: GL }).__gl);
    // The pane has had its idle moment: the program is built, nothing drawn.
    await expect.poll(async () => (await gl()).links.length, { timeout: 10_000 }).toBe(1);
    expect((await gl()).draws).toBe(0);

    const mix = main.getByRole("button", { name: "Mix", exact: true });
    await mix.scrollIntoViewIfNeeded();
    for (let n = 0; n < 2; n++) {
        const pressAt = await page.evaluate(() => performance.now());
        await mix.click();
        await expect.poll(async () => (await gl()).draws, { message: "the narration draws" }).toBeGreaterThan(0);
        const after = await gl();
        expect(after.contexts.filter((t) => t >= pressAt), "no context is made at the press").toEqual([]);
        expect(after.links.filter((t) => t >= pressAt), "no program is linked at the press").toEqual([]);
        await expect(main.getByText(/^oklab\(/).first()).toBeVisible({ timeout: 5000 });
        await expect(page.locator(".mix-paint-canvas"), "parked after the narration").toHaveCount(0, { timeout: 5000 });
        await page.evaluate(() => ((window as unknown as { __gl: GL }).__gl.draws = 0));
    }
    expect((await gl()).links, "one build serves every mix").toHaveLength(1);
    expect(consoleErrors).toEqual([]);
});

test("B1: the press answers on its own frame (the chips' paint), then the plate opens from nothing and the controls under it slide", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const consoleErrors = setupEnvNoise(page);
    const main = await openMix(page);
    const mix = main.getByRole("button", { name: "Mix", exact: true });
    await page.waitForTimeout(300);
    type Row = { y: number; plate: boolean; draws: number };
    type Tween = { frame: number; from: Keyframe; to: Keyframe; ms: number };
    await page.evaluate(() => {
        const w = window as unknown as { __rows: Row[]; __tween: Tween[]; __draws: number; __pressed: number };
        w.__rows = [];
        w.__tween = [];
        w.__draws = 0;
        w.__pressed = -1;
        const main = [...document.querySelectorAll("main")].pop()!;
        const btn = main.querySelector<HTMLElement>("[data-testid=mix-verb]")!;
        // The press's own frame is the next one after its click.
        btn.addEventListener("click", () => (w.__pressed = w.__rows.length), { capture: true });
        // One row per frame, read in the frame's first callback: what the
        // frame shows of everything the tasks before it did.
        const tick = () => {
            w.__rows.push({ y: btn.getBoundingClientRect().top, plate: main.querySelector(".mix-plate") !== null, draws: w.__draws });
            if (w.__rows.length < 2000) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        const draw = WebGL2RenderingContext.prototype.drawArrays;
        WebGL2RenderingContext.prototype.drawArrays = function (this: WebGL2RenderingContext, ...a) {
            if ((this.canvas as HTMLCanvasElement).classList?.contains("mix-paint-canvas")) w.__draws++;
            return draw.apply(this, a);
        };
        // The plate's height tweens (on the plate or on a box around it), and the frame they are made before.
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (this: Element, frames, options) {
            const kf = Array.isArray(frames) ? frames : [];
            const k0 = kf[0] as Record<string, unknown> | undefined;
            if ((this.matches(".mix-plate") || this.querySelector(":scope > .mix-plate")) && k0 && ("height" in k0 || "blockSize" in k0))
                w.__tween.push({ frame: w.__rows.length, from: kf[0]!, to: kf[kf.length - 1]!, ms: Number((options as KeyframeAnimationOptions).duration) });
            return animate.call(this, frames, options);
        };
    });
    await mix.click();
    await expect(main.locator(".mix-plate")).toBeVisible();
    await expect
        .poll(() => page.evaluate(() => (window as unknown as { __tween: Tween[] }).__tween.length), {
            message: "the plate opens on a tween",
            timeout: 10_000,
        })
        .toBeGreaterThan(0);
    await page.waitForFunction(
        () => {
            const plate = [...document.querySelectorAll("main")].pop()!.querySelector(".mix-plate");
            return !!plate && [plate, plate.parentElement!].every((el) => el.getAnimations().length === 0);
        },
        null,
        { timeout: 10_000 },
    );
    await page.waitForTimeout(100);
    const { rows, tweens, pressed } = await page.evaluate(() => {
        const w = window as unknown as { __rows: Row[]; __tween: Tween[]; __pressed: number };
        return { rows: w.__rows, tweens: w.__tween, pressed: w.__pressed };
    });
    expect(pressed, "the press was seen").toBeGreaterThan(0);
    // The press's own frame draws the paint (each chip's paint begins to swell;
    // read at the next frame's start, after the press's frame drew).
    expect(rows[pressed + 1]!.draws, "the narration draws on the press's own frame").toBeGreaterThan(0);
    // The plate follows on the next frame: the first that shows it mounted.
    const i = rows.findIndex((r) => r.plate);
    expect(i, "the plate appears after the press").toBeGreaterThanOrEqual(pressed);
    expect(i, "on the frame after the press's own").toBeLessThanOrEqual(pressed + 2);
    const rest = rows[i - 1]!.y;
    const travel = rows[rows.length - 1]!.y - rest;
    const trace = JSON.stringify(rows.slice(i - 1, i + 8).map((r) => Math.round((r.y - rest) * 10) / 10));
    expect(travel, "the plate did open").toBeGreaterThan(60);
    // The tween is made as the plate mounts, so the plate's first frame draws it.
    const open = tweens[0];
    expect(open, "the plate opens on a tween").toBeTruthy();
    expect(parseFloat(String(open!.from.blockSize ?? open!.from.height))).toBe(0);
    expect(parseFloat(String(open!.to.blockSize ?? open!.to.height))).toBeGreaterThan(60);
    expect(open!.ms).toBeGreaterThanOrEqual(200);
    expect(open!.frame, "made before the plate's first frame").toBe(i);
    // That frame already shows the controls under the plate moving, by a first
    // step, never a jump (a fifth of the travel at most; the step is one 60 Hz
    // frame of the tween, 9 to 10 px of 146).
    expect(rows[i]!.y - rest, `the plate's first frame moves them: ${trace}`).toBeGreaterThan(2);
    expect(rows[i]!.y - rest, `a first step, not a jump: ${trace}`).toBeLessThanOrEqual(0.2 * travel);
    // And they travel the rest over frames of their own, not in one more.
    const between = rows.slice(i, i + 30).filter((r) => r.y - rest > 2 && r.y - rest < travel - 2);
    expect(between.length, `frames on the way: ${trace}`).toBeGreaterThanOrEqual(3);
    // No frame moves them more than a fifth of the travel: the first step, and
    // every step after it, the landing's growth included.
    const steps = rows.slice(i - 1).map((r, k, all) => (k === 0 ? 0 : Math.round((r.y - all[k - 1]!.y) * 10) / 10));
    const moving = JSON.stringify(steps.filter((d) => d !== 0));
    for (const d of steps) expect(Math.abs(d), `every step a step, never a jump: ${moving} of ${Math.round(travel)}`).toBeLessThanOrEqual(0.2 * travel);
    expect(consoleErrors).toEqual([]);
});

test("B3: the pool lands on the dot's own outline, and the well's rim goes under the paint", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const consoleErrors = setupEnvNoise(page);
    const main = await openMix(page);
    await page.evaluate(() => {
        type Land = { frames: number; misses: number; worst: string; rimShown: number; pooledFrames: number; coveredAt: number };
        const w = window as unknown as { __land: Land };
        w.__land = { frames: 0, misses: 0, worst: "", rimShown: 0, pooledFrames: 0, coveredAt: 0 };
        const read = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        // The dot's outline: its box rounded by its four elliptical corners.
        const outline = (el: HTMLElement) => {
            const b = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            const len = (v: string, side: number) => (v.endsWith("%") ? (parseFloat(v) / 100) * side : parseFloat(v) || 0);
            const c = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(
                (v) => {
                    const [x = "0", y = x] = v.trim().split(/\s+/);
                    return [len(x, b.width), len(y, b.height)] as const;
                },
            );
            const [w0, h0] = [b.width, b.height];
            const corner = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
                rx <= 0 || ry <= 0 || ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
            const inside = (x: number, y: number) => {
                if (x < 0 || y < 0 || x > w0 || y > h0) return false;
                const [a, bb, d, e] = c as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
                if (x < a[0] && y < a[1]) return corner(x, y, a[0], a[1], a[0], a[1]);
                if (x > w0 - bb[0] && y < bb[1]) return corner(x, y, w0 - bb[0], bb[1], bb[0], bb[1]);
                if (x > w0 - d[0] && y > h0 - d[1]) return corner(x, y, w0 - d[0], h0 - d[1], d[0], d[1]);
                if (x < e[0] && y > h0 - e[1]) return corner(x, y, e[0], h0 - e[1], e[0], e[1]);
                return true;
            };
            return (a: number) => {
                let [lo, hi] = [0, Math.hypot(w0, h0)];
                for (let k = 0; k < 24; k++) {
                    const m = (lo + hi) / 2;
                    if (inside(w0 / 2 + Math.cos(a) * m, h0 / 2 + Math.sin(a) * m)) lo = m;
                    else hi = m;
                }
                return { r: lo, cx: b.left + w0 / 2, cy: b.top + h0 / 2, size: Math.max(w0, h0) };
            };
        };
        const draw = WebGL2RenderingContext.prototype.drawArrays;
        WebGL2RenderingContext.prototype.drawArrays = function (this: WebGL2RenderingContext, ...args) {
            draw.apply(this, args);
            const cv = this.canvas;
            if (!(cv instanceof HTMLCanvasElement) || !cv.classList.contains("mix-paint-canvas") || cv.width === 0) return;
            const ghost = document.querySelector<HTMLElement>("[data-mix-target] > [data-variant='ghost']");
            const cb = cv.getBoundingClientRect();
            const k = cv.width / cb.width;
            const grab = (x0: number, y0: number, size: number) => {
                const [x, y, s] = [Math.round((x0 - cb.left) * k), Math.round((y0 - cb.top) * k), Math.round(size * k)];
                read.canvas.width = s;
                read.canvas.height = s;
                read.clearRect(0, 0, s, s);
                read.drawImage(cv, x, y, s, s, 0, 0, s, s);
                const d = read.getImageData(0, 0, s, s).data;
                return (px: number, py: number) => d[(Math.round((py - y0) * k) * s + Math.round((px - x0) * k)) * 4 + 3] ?? 0;
            };
            if (ghost) {
                // Once the paint has covered the whole well, its rim is not shown
                // again, wherever the pool then moves (after the rim's own short fade).
                const b = ghost.getBoundingClientRect();
                const alpha = grab(b.left - 4, b.top - 4, b.width + 8);
                const rim = outline(ghost);
                const covered = Array.from({ length: 16 }, (_, n) => (2 * Math.PI * n) / 16).every((a) => {
                    const { r, cx, cy } = rim(a);
                    return alpha(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95) > 250;
                });
                const now = performance.now();
                if (covered && !w.__land.coveredAt) w.__land.coveredAt = now;
                if (w.__land.coveredAt && now > w.__land.coveredAt + 150) {
                    w.__land.pooledFrames++;
                    if (Number(getComputedStyle(ghost).opacity) > 0.05) w.__land.rimShown++;
                }
                return;
            }
            const dot = document.querySelector<HTMLElement>(".mix-plate__inked [data-testid='watercolor-swatch']");
            if (!dot) return;
            const shape = outline(dot);
            const { cx, cy, size } = shape(0);
            const x0 = cx - size;
            const y0 = cy - size;
            const alpha = grab(x0, y0, size * 2);
            if (alpha(cx, cy) < 250) return; // the paint is lifting: the landing is judged while it is whole
            w.__land.frames++;
            for (let n = 0; n < 32; n++) {
                const a = -Math.PI + (2 * Math.PI * n) / 32;
                const { r } = shape(a);
                const inner = alpha(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
                const outer = alpha(cx + Math.cos(a) * (r * 1.08 + 1.5), cy + Math.sin(a) * (r * 1.08 + 1.5));
                if (inner < 200 || outer > 40) {
                    w.__land.misses++;
                    w.__land.worst ||= `angle ${a.toFixed(2)}: r ${r.toFixed(1)}, inside ${inner}, beside ${outer}`;
                }
            }
        };
    });
    await slowNarration(page);
    await main.getByRole("button", { name: "Mix", exact: true }).click();
    await expect(main.getByText(/^oklab\(/).first()).toBeVisible({ timeout: SLOWED_END_MS });
    await expect(page.locator(".mix-paint-canvas")).toHaveCount(0, { timeout: SLOWED_END_MS });
    const land = await page.evaluate(() => (window as unknown as { __land: Record<string, unknown> }).__land);
    expect(land.frames, JSON.stringify(land)).toBeGreaterThan(0);
    expect(land.misses, "the paint's edge is the dot's edge: " + JSON.stringify(land)).toBe(0);
    expect(land.pooledFrames, JSON.stringify(land)).toBeGreaterThan(0);
    expect(land.rimShown, "the well's rim is gone under the paint: " + JSON.stringify(land)).toBe(0);
    expect(consoleErrors).toEqual([]);
});

type FaceFrame = { t: number; pooled: boolean; faces: { kind: "inked" | "well"; shown: number }[] };
type Leave = { display: string; ms: number };

for (const motion of ["no-preference", "reduce"] as const) {
    test(`N2: a second mix hands the shown result over, one face at a time, never cut out or blinked (${motion})`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.emulateMedia({ reducedMotion: motion });
        const consoleErrors = setupEnvNoise(page);
        const main = await openMix(page);
        const mix = main.getByRole("button", { name: "Mix", exact: true });
        await mix.click();
        await expect(main.getByText(/^oklab\(/).first()).toBeVisible({ timeout: 10_000 });
        await expect(page.locator(".mix-paint-canvas")).toHaveCount(0, { timeout: 10_000 });
        await page.waitForTimeout(800);

        // Every frame from the second press: each face of the plate (the inked
        // result, the awaiting well) at the strength it is drawn with. And the
        // moment the shown result is sent away: whether it is still drawn, and
        // the clock it leaves on.
        await page.evaluate(() => {
            const w = window as unknown as { __faces: FaceFrame[]; __pressAt: number; __facesOn: boolean; __leaves: Leave[] };
            w.__faces = [];
            w.__leaves = [];
            w.__pressAt = -1;
            w.__facesOn = true;
            const main = [...document.querySelectorAll("main")].pop()!;
            const btn = main.querySelector<HTMLElement>("[data-testid=mix-verb]")!;
            btn.addEventListener("click", () => (w.__pressAt = performance.now()), { capture: true });
            const strength = (el: Element) => {
                let k = 1;
                for (let n: Element | null = el; n && n !== main; n = n.parentElement) {
                    const style = getComputedStyle(n);
                    if (style.display === "none") return 0;
                    k *= Number(style.opacity);
                }
                return k;
            };
            const tick = () => {
                if (!w.__facesOn) return;
                w.__faces.push({
                    t: performance.now(),
                    pooled: main.querySelector("[data-pooled]") !== null,
                    faces: [...main.querySelectorAll(".mix-plate__inked, .mix-plate__well")].map((el) => ({
                        kind: el.matches(".mix-plate__well") ? ("well" as const) : ("inked" as const),
                        shown: strength(el),
                    })),
                });
                requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
            const sent = new WeakSet<Element>();
            new MutationObserver((records) => {
                for (const r of records) {
                    const el = r.target as HTMLElement;
                    if (sent.has(el) || !el.matches(".mix-plate__inked.vj-morph-leave-active")) continue;
                    sent.add(el);
                    w.__leaves.push({
                        display: getComputedStyle(el).display,
                        ms: Math.max(0, ...el.getAnimations().map((a) => Number(a.effect?.getTiming().duration) || 0)),
                    });
                }
            }).observe(main, { attributes: true, attributeFilter: ["class"], subtree: true });
        });
        // The pour is slowed, so the hand-over (a CSS clock) is over well before
        // the paint reaches the well, however few frames are drawn.
        await slowNarration(page);
        await mix.click();
        await expect(main.getByText(/^oklab\(/).first()).toBeVisible({ timeout: SLOWED_END_MS });
        await expect(page.locator(".mix-paint-canvas")).toHaveCount(0, { timeout: SLOWED_END_MS });
        await page.waitForTimeout(400);
        const { frames, pressAt, leaves } = await page.evaluate(() => {
            const w = window as unknown as { __faces: FaceFrame[]; __pressAt: number; __facesOn: boolean; __leaves: Leave[] };
            w.__facesOn = false;
            return { frames: w.__faces, pressAt: w.__pressAt, leaves: w.__leaves };
        });
        expect(pressAt, "the press was seen").toBeGreaterThan(0);
        const shown = (f: FaceFrame) => f.faces.filter((x) => x.shown > 0.05);
        const strongest = (f: FaceFrame) => Math.max(0, ...f.faces.map((x) => x.shown));
        const trace = (fs: FaceFrame[]) =>
            JSON.stringify(fs.map((f) => [Math.round(f.t - pressAt), f.faces.map((x) => `${x.kind[0]}${x.shown.toFixed(2)}`).join(" ")]));

        // The shown result is sent away by a hand-over: still drawn as it
        // goes, on a clock of its own (`--duration-instant`), never hidden in
        // the frame it is sent.
        expect(leaves.length, "the shown result is sent away once").toBe(1);
        expect(leaves[0]!.display, "it is still drawn as it leaves").not.toBe("none");
        expect(leaves[0]!.ms, "it leaves on the hand-over's clock").toBeGreaterThanOrEqual(80);

        if (motion === "reduce") {
            // Nothing pours and no well is awaited: the result hands over to
            // the next in place. On every frame one face shows, at half
            // strength at least: never a blank plate, never two.
            const after = frames.filter((f) => f.t >= pressAt);
            expect(after.length).toBeGreaterThan(0);
            for (const f of after) {
                expect(shown(f).length, `one face at a time: ${trace(after)}`).toBe(1);
                expect(shown(f)[0]!.kind, `no well under reduced motion: ${trace(after)}`).toBe("inked");
                expect(strongest(f), `never a blank plate: ${trace(after)}`).toBeGreaterThanOrEqual(0.5);
            }
        } else {
            // Until the paint covers the well (its arrival, past a second of
            // narration), the plate always shows one face: the result hands
            // over to the well where it stood, never cut out, never two over
            // each other.
            const after = frames.filter((f) => f.t >= pressAt);
            const arrival = after.findIndex((f) => f.pooled);
            const early = arrival < 0 ? after : after.slice(0, arrival);
            expect(early.length).toBeGreaterThan(1);
            for (const f of early) {
                expect(shown(f).length, `one face at a time: ${trace(early)}`).toBeLessThanOrEqual(1);
                expect(strongest(f), `never an empty plate: ${trace(early)}`).toBeGreaterThanOrEqual(0.25);
            }
            expect(
                early.some((f) => f.faces.some((x) => x.kind === "well" && x.shown > 0.05)),
                `the well takes its place: ${trace(early)}`,
            ).toBe(true);
        }
        expect(consoleErrors).toEqual([]);
    });
}

// N2b: at 844x390 the port between the heading and the controls is short, so
// the result is seen only scrolled into view, and the chips are then out of
// it: a second mix pours nothing and settles in its press's own task. Two
// rests: the plate in the port's middle, and the port at its end (the plate's
// foot in view), where any layout in that task that finds the seat shorter
// clamps the port's scroll (born red against b12c70756: the seat was held
// after the patch that swapped the faces, and the port's scroll dropped 16 px).
test.describe("844x390, touch", () => {
    test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

    for (const rest of ["centre", "end"] as const) {
        test(`N2b: a second mix with the result in view and nothing to pour holds the plate where it stands and hands the result over, one face at a time (${rest === "centre" ? "the plate centred in the port" : "the port at its end"})`, async ({ page }) => {
            const consoleErrors = setupEnvNoise(page);
            const main = await openMix(page);
            const mix = main.getByRole("button", { name: "Mix", exact: true });
            await mix.tap();
            await expect(main.getByText(/^oklab\(/).first()).toBeAttached({ timeout: 10_000 });
            await expect(page.locator(".mix-paint-canvas")).toHaveCount(0, { timeout: 10_000 });
            // The plate whole, then scrolled into the middle of the port (the
            // port is shorter than the plate; the port stands at its end).
            const plateRests = () =>
                page.waitForFunction(() => {
                    const plate = [...document.querySelectorAll("main")].pop()!.querySelector(".mix-plate");
                    return !!plate && [plate, plate.parentElement!].every((el) => el.getAnimations().length === 0);
                });
            await plateRests();
            await page.waitForTimeout(300);
            await main.locator(".mix-plate").evaluate((el, at) => {
                if (at === "centre") {
                    el.scrollIntoView({ block: "center", behavior: "instant" });
                    return;
                }
                let port: HTMLElement | null = el.parentElement;
                while (port && !/(auto|scroll)/.test(getComputedStyle(port).overflowY)) port = port.parentElement;
                port!.scrollTop = port!.scrollHeight;
            }, rest);
            await plateRests();
            await page.waitForTimeout(400);
            type Frame = { top: number; st: number; dot: [number, number]; plate: [number, number]; band: [number, number]; pooled: boolean; faces: { kind: string; shown: number }[] };
            await page.evaluate(() => {
                const w = window as unknown as { __f: Frame[]; __on: boolean; __pressed: number };
                w.__f = [];
                w.__on = true;
                w.__pressed = -1;
                const main = [...document.querySelectorAll("main")].pop()!;
                const plate = main.querySelector<HTMLElement>(".mix-plate")!;
                let port: HTMLElement | null = plate.parentElement;
                while (port && !/(auto|scroll)/.test(getComputedStyle(port).overflowY)) port = port.parentElement;
                const btn = main.querySelector<HTMLElement>("[data-testid=mix-verb]")!;
                btn.addEventListener("click", () => (w.__pressed = w.__f.length), { capture: true });
                const strength = (el: Element) => {
                    let k = 1;
                    for (let n: Element | null = el; n && n !== main; n = n.parentElement) {
                        const style = getComputedStyle(n);
                        if (style.display === "none") return 0;
                        k *= Number(style.opacity);
                    }
                    return k;
                };
                const tick = () => {
                    if (!w.__on) return;
                    const p = main.querySelector(".mix-plate");
                    const dot = main.querySelector(".mix-plate__inked [data-mix-target]");
                    const band = port!.getBoundingClientRect();
                    w.__f.push({
                        top: p ? p.getBoundingClientRect().top : NaN,
                        st: port!.scrollTop,
                        dot: dot ? [dot.getBoundingClientRect().top, dot.getBoundingClientRect().bottom] : [NaN, NaN],
                        plate: p ? [p.getBoundingClientRect().top, p.getBoundingClientRect().bottom] : [NaN, NaN],
                        band: [band.top, band.bottom],
                        pooled: main.querySelector("[data-pooled]") !== null,
                        faces: [...main.querySelectorAll(".mix-plate__inked, .mix-plate__well")].map((el) => ({
                            kind: el.matches(".mix-plate__well") ? "well" : "inked",
                            shown: strength(el),
                        })),
                    });
                    requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            });
            // The faces' clocks are made five times as long, so two faces drawn
            // together (85 ms on master) are read however few frames are drawn.
            // By their tokens: Vue takes a face away on the length it reads in
            // its style. Off the 60 Hz lattice, since for the last thousandth of
            // the old face's clock neither shows.
            await page.evaluate(() => {
                const root = document.documentElement.style;
                root.setProperty("--duration-instant", "0.508s");
                root.setProperty("--duration-fast", "1.008s");
            });
            await mix.tap();
            await page.waitForTimeout(300);
            await page.waitForFunction(
                () => {
                    const plate = [...document.querySelectorAll("main")].pop()!.querySelector(".mix-plate");
                    return (
                        !!plate &&
                        plate.querySelectorAll(".mix-plate__inked, .mix-plate__well").length === 1 &&
                        [plate, plate.parentElement!, ...plate.querySelectorAll(".mix-plate__inked")].every((el) => el.getAnimations().length === 0)
                    );
                },
                undefined,
                { timeout: SLOWED_END_MS },
            );
            await page.waitForTimeout(200);
            const { frames, pressed } = await page.evaluate(() => {
                const w = window as unknown as { __f: Frame[]; __on: boolean; __pressed: number };
                w.__on = false;
                return { frames: w.__f, pressed: w.__pressed };
            });
            expect(pressed, "the press was seen").toBeGreaterThan(0);
            const before = frames[pressed - 1]!;
            const after = frames.slice(pressed);
            const trace = JSON.stringify(
                after.slice(0, 30).map((f) => [Math.round(f.top - before.top), Math.round(f.st - before.st), f.faces.map((x) => `${x.kind[0]}${x.shown.toFixed(2)}`).join(" ")]),
            );
            expect(after.length).toBeGreaterThan(5);
            // The case: the result in view (the dot's middle inside the port's
            // band with the plate centred; the plate's foot with the port at its
            // end), and nothing poured.
            const middle = (f: Frame) => (f.dot[0] + f.dot[1]) / 2;
            const inView = (f: Frame) => (rest === "centre" ? middle(f) : f.plate[1] - 1);
            expect(inView(before), `the result is in view before the press: ${JSON.stringify(before)}`).toBeGreaterThanOrEqual(before.band[0]);
            expect(inView(before), `the result is in view before the press: ${JSON.stringify(before)}`).toBeLessThan(before.band[1]);
            expect(after.some((f) => f.pooled), "nothing pours here").toBe(false);
            for (const f of after) {
                // The plate stands where it stood (the seat holds; the port never clamps).
                expect(Math.abs(f.top - before.top), `the plate holds its place: ${trace}`).toBeLessThanOrEqual(2);
                expect(Math.abs(f.st - before.st), `the port's scroll holds: ${trace}`).toBeLessThanOrEqual(1);
                // One face at every moment, at half strength at least: never two
                // results over each other, never a blank plate.
                const shown = f.faces.filter((x) => x.shown > 0.05);
                expect(shown.length, `one face at a time: ${trace}`).toBe(1);
                expect(shown[0]!.kind, `no well where nothing pours: ${trace}`).toBe("inked");
                expect(shown[0]!.shown, `never a blank plate: ${trace}`).toBeGreaterThanOrEqual(0.5);
            }
            // The new result inks in where the old one stood, in view.
            const last = after[after.length - 1]!;
            expect(inView(last), `the result stays in view: ${JSON.stringify(last)}`).toBeGreaterThanOrEqual(last.band[0]);
            expect(inView(last), `the result stays in view: ${JSON.stringify(last)}`).toBeLessThan(last.band[1]);
            expect(consoleErrors).toEqual([]);
        });
    }
});
