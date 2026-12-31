import { test, expect } from "@playwright/test";

/**
 * On a phone the page is one track. Going Home from a page whose own partner is
 * Palettes, the picker arrives before About's code does, and the row kept its
 * order by the pane still showing: the picker was drawn under the outgoing
 * Palettes card, then jumped up when About came. About's code is held back
 * here until the picker has stood for half a second, whichever asks for it first,
 * the change or the page's own warm-up.
 */

test.use({ viewport: { width: 390, height: 844 } });

for (const from of ["gradient", "generate"]) {
    test(`from ${from} to Home, the picker comes in at its own place`, async ({ page }) => {
        let release = () => {};
        const held = new Promise<void>((done) => (release = done));
        await page.route(/AboutPane[^/]*\.(?:js|vue)(?:\?|$)/, async (route) => {
            await held;
            await route.continue();
        });
        await page.goto(`/#/${from}`);
        await page.locator(`.pane-wrapper--stage[data-shown="${from}"]`).waitFor();
        await page.evaluate(() => {
            const seen = new Set<number>();
            (window as unknown as { __tops: Set<number> }).__tops = seen;
            const read = () => {
                const stage = document.querySelector<HTMLElement>('.pane-wrapper--stage[data-shown="color-picker"]');
                if (stage) seen.add(Math.round(stage.getBoundingClientRect().top + window.scrollY));
                requestAnimationFrame(read);
            };
            read();
            location.hash = "#/";
        });
        await page.locator('.pane-wrapper--stage[data-shown="color-picker"]').waitFor();
        await page.waitForTimeout(500);
        expect(await page.locator('.pane-wrapper--inspector[data-shown="about"]').count(), "About is still on its way").toBe(0);
        release();
        await page.locator('.pane-wrapper--inspector[data-shown="about"]').waitFor();
        await page.waitForTimeout(600);
        const tops = await page.evaluate(() => [...(window as unknown as { __tops: Set<number> }).__tops]);
        expect(tops.length, "the picker was on the page").toBeGreaterThan(0);
        expect(Math.max(...tops) - Math.min(...tops), `the picker's tops: ${tops.join(", ")}`).toBeLessThanOrEqual(2);
    });
}
