/**
 * A second press in the middle of a page change turns it round (owner,
 * 2026-12-31, "transitions between pages is slow and laggy"; DESIGN.md §5.7
 * G7). Before, the card called back was put on its seat at full strength in
 * one frame. Read as state: the leaver's runs are held half way, then the
 * route goes back, and the card must return on those same runs from that pose.
 */
import { test, expect } from "@playwright/test";

for (const [width, height] of [
    [1440, 900],
    [390, 844],
] as const) {
    test(`page change · ${width}: back in the middle returns the leaving card from where it is`, async ({ page }) => {
        test.setTimeout(120_000);
        await page.setViewportSize({ width, height });
        await page.goto("/#/", { waitUntil: "load", timeout: 60_000 });
        const about = page.locator(".pane-wrapper--inspector .about-card");
        await expect(about).toBeVisible({ timeout: 60_000 });
        // the destination's chunk is in, so the change is the change
        await page.evaluate(() => (location.hash = "#/palettes"));
        await expect(page.locator('.pane-wrapper--inspector[data-shown="palettes"]')).toHaveCount(1, { timeout: 30_000 });
        await page.evaluate(() => (location.hash = "#/"));
        await expect(page.locator('.pane-wrapper--inspector[data-shown="about"]')).toHaveCount(1, { timeout: 30_000 });
        await expect(page.locator(".vj-enter-enter-active, .vj-enter-leave-active")).toHaveCount(0);

        const seen = await page.evaluate(async () => {
            const frame = () => new Promise((r) => requestAnimationFrame(r));
            const region = document.querySelector(".pane-wrapper--inspector")!;
            const card = region.firstElementChild as HTMLElement;
            const until = async (is: () => boolean) => {
                for (let i = 0; i < 600 && !is(); i++) await frame();
                return is();
            };
            location.hash = "#/palettes";
            const left = await until(() => card.classList.contains("vj-enter-leave-active"));
            const runs = card.getAnimations();
            for (const a of runs) {
                a.pause();
                a.currentTime = Number(a.effect!.getTiming().duration) / 2;
            }
            const half = Number(getComputedStyle(card).opacity);
            // run on from there, too slowly to move, until the card is called back
            for (const a of runs) {
                a.playbackRate = 0.0001;
                a.play();
            }
            location.hash = "#/";
            const back = await until(() => card.isConnected && !card.classList.contains("vj-enter-leave-active"));
            const same = card.getAnimations().filter((a) => runs.includes(a)).length;
            const first = Number(getComputedStyle(card).opacity);
            for (const a of runs) a.finish();
            await until(() => document.querySelector(".vj-enter-enter-active, .vj-enter-leave-active") === null);
            const rest = getComputedStyle(card);
            return {
                left,
                back,
                runs: runs.length,
                same,
                half,
                first,
                rest: [rest.opacity, rest.transform, rest.position],
                alone: region.children.length === 1 && region.firstElementChild === card,
            };
        });
        expect(seen.left, "Home's card leaves").toBe(true);
        expect(seen.back, "and is called back").toBe(true);
        expect(seen.runs, "a slide and a fade").toBe(2);
        expect(seen.same, "it returns on the runs it was leaving on").toBe(2);
        expect(seen.half, "half way out").toBeLessThan(0.9);
        expect(Math.abs(seen.first - seen.half), "from the strength it had reached").toBeLessThan(0.05);
        expect(seen.rest, "and rests whole on its seat").toEqual(["1", "none", "relative"]);
        expect(seen.alone, "one card in the region").toBe(true);
    });
}
