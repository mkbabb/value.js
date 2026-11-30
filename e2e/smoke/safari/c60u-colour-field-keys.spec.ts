import { test, expect, type Page } from "@playwright/test";
import { dockSettled } from "../fixtures/dock";

/**
 * O60 E, in WebKit on a desk (1440, mouse): a key on the colour field is the
 * person editing, even straight after a drag. The same witness as
 * `../c60u-colour-field-keys.spec.ts` (Chromium), in Safari's engine.
 *
 * The first press on the open field takes the whole value, and when the
 * engine collapses that selection to a caret just after the press, the field
 * takes the whole value back. A drag that chose part of "brown" kept the press
 * armed, so an ArrowLeft 60 ms after the release had its collapse taken back
 * too: the whole value was selected, where production places the caret.
 */

test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
test.beforeEach(({}, testInfo) => {
    testInfo.setTimeout(120_000);
});

async function openColourField(page: Page) {
    await page.goto("/#/?color=brown", { waitUntil: "load" });
    await expect(page.locator(".glass-dock").first()).toBeVisible({ timeout: 60_000 });
    await dockSettled(page);
    // At 1440 the idle dock folds into its seal; a press opens it.
    const seal = page.locator(".glass-dock.collapsed");
    if (await seal.count()) {
        await seal.first().click();
        await dockSettled(page);
    }
    const open = page.getByRole("button", { name: "Open color input" }).first();
    if (!(await open.isVisible())) {
        await page.getByRole("button", { name: "Toggle action bar" }).first().click();
        await dockSettled(page);
    }
    await open.click();
    const field = page.getByRole("textbox", { name: "Enter a CSS color" });
    await expect(field).toBeFocused({ timeout: 10_000 });
    await expect(field).toHaveValue("brown");
    await page.waitForTimeout(300);
    return field;
}

const selection = (page: Page) =>
    page.evaluate(() => {
        const el = document.querySelector<HTMLInputElement>('[aria-label="Enter a CSS color"]')!;
        return { start: el.selectionStart, end: el.selectionEnd };
    });

test("WebKit: a drag that chooses part of the value, then ArrowLeft straight after: the caret stands", async ({ page }) => {
    const field = await openColourField(page);
    const box = (await field.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.42, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5, y, { steps: 4 });
    await page.mouse.move(box.x + box.width * 0.58, y, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(60);
    const drag = await selection(page);
    expect(drag.end! - drag.start!, `the drag chose part of the value (${drag.start} to ${drag.end})`).toBeGreaterThan(0);
    expect(drag.end! - drag.start!).toBeLessThan(5);

    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(250);
    expect(await selection(page), "ArrowLeft collapses the drag's choice to its start").toEqual({
        start: drag.start,
        end: drag.start,
    });
});
