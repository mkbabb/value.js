import { expect, test } from "@playwright/test";

/**
 * Home is drawn from the document before it is alive. A press in between is
 * answered once it is (boot/earlyPress.ts); it used to be lost. The module
 * graph is held here, so the press always lands before any of it has run.
 */
test.use({ viewport: { width: 390, height: 844 } });

for (const what of ["spectrum", "space"] as const) {
    test(`a press on the drawn ${what} is answered once Home is alive`, async ({ page }) => {
        let release!: () => void;
        const held = new Promise<void>((resolve) => (release = resolve));
        await page.route(/\.js(\?|$)/, async (route) => {
            await held;
            await route.continue();
        });
        await page.goto("/", { waitUntil: "commit" });
        const field = page.locator(".spectrum-picker").first();
        const space = page.getByRole("combobox", { name: /color space/i }).first();
        await expect(field).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.dataset.firstView)).toBe("shell");
        const dot = page.locator(".spectrum-dot").first();
        const target = what === "spectrum" ? field : space;
        const box = (await target.boundingBox())!;
        const from = (await dot.boundingBox())!;
        await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * (what === "spectrum" ? 0.7 : 0.5));
        await expect(page.getByRole("option")).toHaveCount(0);
        release();
        if (what === "space") {
            await expect(page.getByRole("option").first()).toBeVisible();
            return;
        }
        await expect
            .poll(async () => {
                const now = (await dot.boundingBox())!;
                return Math.hypot(now.x + now.width / 2 - (box.x + box.width * 0.25), now.y + now.height / 2 - (box.y + box.height * 0.7));
            })
            .toBeLessThan(12);
        expect(from).not.toEqual(await dot.boundingBox());
    });
}
