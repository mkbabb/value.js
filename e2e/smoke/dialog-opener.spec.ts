import { test, expect, type Locator, type Page } from "@playwright/test";
import { routeBrowsePalettes } from "./fixtures/browse-palettes";
import { mainPane } from "./fixtures/dock";
import { loadExtractImage } from "./fixtures/extract-image";

/**
 * A dialog grows from the control that was pressed and gives focus back to it.
 * Glass writes the plate's frame as a transform over its resting box: at the
 * first painted frame the plate's box is the opener's. The report is opened by a
 * menu row, which leaves with its menu, so its opener is the menu's button.
 */
test.use({ viewport: { width: 1440, height: 900 } });
test.beforeEach(({}, testInfo) => {
    testInfo.setTimeout(120_000);
});

type Box = { x: number; y: number; width: number; height: number };

/** Records the first box the next dialog is drawn at, before the spring moves it. */
const watchFirstBox = (page: Page) =>
    page.evaluate(() => {
        const w = window as unknown as { firstBox: Promise<Box | null> };
        type Box = { x: number; y: number; width: number; height: number };
        w.firstBox = new Promise((resolve) => {
            const seen = new MutationObserver(() => {
                const plate = document.querySelector<HTMLElement>('[data-slot="dialog-content"]');
                if (!plate) return;
                if (plate.dataset["origin"] === undefined) {
                    seen.disconnect();
                    resolve(null);
                    return;
                }
                if (!plate.style.transform.startsWith("translate")) return;
                seen.disconnect();
                const { x, y, width, height } = plate.getBoundingClientRect();
                resolve({ x, y, width, height });
            });
            seen.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["style"] });
        });
    });
const firstBox = (page: Page) =>
    page.evaluate(() => (window as unknown as { firstBox: Promise<Box | null> }).firstBox);

async function grewFrom(page: Page, opener: Locator): Promise<void> {
    const plate = await firstBox(page);
    const from = (await opener.boundingBox())!;
    expect(plate, "the dialog was given its opener").not.toBeNull();
    const off = Math.hypot(
        plate!.x + plate!.width / 2 - from.x - from.width / 2,
        plate!.y + plate!.height / 2 - from.y - from.height / 2,
    );
    expect(off, "px between the plate's first centre and the opener's").toBeLessThanOrEqual(40);
}

async function openBrowse(page: Page): Promise<Locator> {
    await routeBrowsePalettes(page);
    await page.goto("/#/browse");
    const menu = mainPane(page).getByRole("button", { name: "Palette menu for Wall Palette 2", exact: true });
    await expect(menu).toBeVisible({ timeout: 60_000 });
    return menu;
}

for (const by of ["mouse", "keyboard"] as const) {
    test(`Report, by ${by}: grows from the card's menu button; focus returns to it`, async ({ page }) => {
        const menu = await openBrowse(page);
        const report = page.getByRole("menuitem", { name: "Report" });
        if (by === "mouse") {
            await menu.click();
            await expect(report).toBeVisible();
            await watchFirstBox(page);
            await report.click();
        } else {
            await menu.focus();
            await page.keyboard.press("Enter");
            await expect(report).toBeVisible();
            await page.keyboard.press("End");
            await expect(report).toBeFocused();
            await watchFirstBox(page);
            await page.keyboard.press("Enter");
        }
        const dialog = page.getByRole("dialog", { name: "Report palette" });
        await expect(dialog).toBeVisible();
        await grewFrom(page, menu);
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(menu).toBeFocused();
    });
}

test("the photo's sampler grows from the photo; focus returns to it", async ({ page }) => {
    await loadExtractImage(page);
    const photo = page.getByRole("button", { name: "Sample colors from the image" });
    await photo.focus();
    await watchFirstBox(page);
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Eyedropper" });
    await expect(dialog).toBeVisible({ timeout: 20_000 });
    await grewFrom(page, photo);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(photo).toBeFocused();
});

test("an opener scrolled out of its pane gives no origin; focus still returns", async ({ page }) => {
    await loadExtractImage(page);
    const photo = page.getByRole("button", { name: "Sample colors from the image" });
    await photo.focus();
    await photo.evaluate((el) => {
        // Out of the window, as a scroll leaves it, whatever the pane's length.
        el.style.translate = "0 -200vh";
    });
    await watchFirstBox(page);
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Eyedropper" });
    await expect(dialog).toBeVisible({ timeout: 20_000 });
    expect(await firstBox(page)).toBeNull();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(photo).toBeFocused();
});
