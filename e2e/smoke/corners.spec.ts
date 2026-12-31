import { test, expect } from "@playwright/test";
import { mainPane } from "./fixtures/dock";

/**
 * The site's corners stay at least as round as they were on glass 11.1.
 *
 * glass 11.4.0 squared its corner roles (control 6 px, surface 10 px). The site
 * sets the three roles at `:root` (foundation.css), and every other corner
 * derives from them. Each role is read as a computed corner, then on the
 * controls and plates that wear it.
 */

const FLOOR_PX = {
    "--radius-control": 16,
    "--radius-button": 10,
    "--radius-tab": 16,
    "--radius-field": 16,
    "--radius-bar": 12,
    "--radius-strip": 12,
    "--radius-card": 16,
    "--radius-panel": 12,
    "--radius-dialog": 16,
    "--radius-media": 10,
};

for (const route of ["/#/", "/embed/#/picker"]) {
    test(`corner roles at ${route}`, async ({ page }) => {
        await page.goto(route);
        await page.locator(".spectrum-picker").first().waitFor({ timeout: 60_000 });
        const read = await page.evaluate((names) => {
            const probe = document.createElement("div");
            document.body.append(probe);
            const px = names.map((name) => {
                probe.style.borderRadius = "";
                probe.style.borderRadius = `var(${name})`;
                return [name, parseFloat(getComputedStyle(probe).borderTopLeftRadius)] as const;
            });
            probe.remove();
            return Object.fromEntries(px);
        }, Object.keys(FLOOR_PX));
        for (const [name, floor] of Object.entries(FLOOR_PX)) {
            expect(read[name], name).toBeGreaterThanOrEqual(floor);
        }
    });
}

test("the picker's plate and the Mix selects wear them", async ({ page }) => {
    await page.goto("/#/mix");
    await expect(mainPane(page)).toBeVisible({ timeout: 60_000 });
    const corner = (sel: string) =>
        page.locator(sel).first().evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius));
    await page.locator('[data-slot="select-trigger"]').first().waitFor();
    expect(await corner('[data-slot="select-trigger"]')).toBeGreaterThanOrEqual(16);
    expect(await corner(".picker-plate")).toBeGreaterThanOrEqual(16);
});
