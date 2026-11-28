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
 */

const BROWN = [165, 42, 42];
// oklch(85% 0.16 95), clipped to sRGB bytes.
const GOLD_CSS = "oklch(85% 0.16 95)";
/** The narration's time, as a share of the wall clock (see the first test). */
const SLOW = 0.2;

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

test("the mix pours as paint: two paints fold in the pool, then the canvas is gone", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const consoleErrors = setupEnvNoise(page);
    const main = await openMix(page);
    const gold = await bytesOf(page, GOLD_CSS);

    // Record the paint canvas's life and context type from the page itself,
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
            const orig = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
                if (this.classList.contains("mix-paint-canvas")) w.__paint.kinds.push(kind);
                return (orig as (...a: unknown[]) => unknown).call(this, kind, ...rest);
            } as typeof orig;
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

    // The narration's clock is the sum of its rAF timestamps' deltas (glass's
    // useRAFLoop reads `requestAnimationFrame` at each frame), so slowing the
    // timestamps a callback is handed slows the narration's time, and nothing
    // else about it: every frame it draws is the frame of that moment. A
    // software renderer on a busy runner draws a frame in hundreds of ms, which
    // at full speed can step clean over the fold's ~400 ms window; at a fifth
    // of the speed the fold is drawn in several frames.
    await page.evaluate((slow) => {
        const native = window.requestAnimationFrame.bind(window);
        let base: number | null = null;
        window.requestAnimationFrame = (cb) =>
            native((t) => {
                base ??= t;
                cb(base + (t - base) * slow);
            });
    }, SLOW);

    await main.getByRole("button", { name: "Mix", exact: true }).click();
    await expect(main.locator("[data-mix-target]")).toBeVisible({ timeout: 2000 });
    await page.waitForTimeout(1900 / SLOW);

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
    await expect(page.locator(".mix-paint-canvas")).toHaveCount(0, { timeout: 3000 / SLOW });
    expect(consoleErrors).toEqual([]);
});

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
                    if (!(node instanceof HTMLElement) || !node.matches(".mix-plate")) continue;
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
