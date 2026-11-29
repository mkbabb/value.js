import { test, expect, type Page } from "@playwright/test";
import { dockSettled } from "../fixtures/dock";

/**
 * O60 E, in WebKit (the owner's iPhone's engine; smoke-safari, iPhone 14):
 * "should be properly editable on mobile".
 *
 * The first tap on the open colour field takes the whole value, so a typed
 * colour replaces it and Go commits it; the next tap places the caret. WebKit
 * places a tap's caret just after the tap's click, so the field answers that
 * caret where it lands. Before, the tap left a caret mid-value with nothing
 * selected, the typed colour landed inside the old one ("broklch(…)own") and
 * Enter refused it.
 */

test.beforeEach(({}, testInfo) => {
    testInfo.setTimeout(120_000);
});

async function openColourField(page: Page) {
    await dockSettled(page);
    await page.getByRole("button", { name: "Toggle action bar" }).first().tap();
    await dockSettled(page);
    await page.getByRole("button", { name: "Open color input" }).first().tap();
    const field = page.getByRole("textbox", { name: "Enter a CSS color" });
    await expect(field).toBeVisible({ timeout: 10_000 });
    return field;
}

const selection = (page: Page) =>
    page.evaluate(() => {
        const el = document.querySelector<HTMLInputElement>('[aria-label="Enter a CSS color"]')!;
        return { start: el.selectionStart, end: el.selectionEnd, length: el.value.length };
    });

test("WebKit: the first tap takes the whole value, typing replaces it, Enter commits; the next tap places the caret", async ({
    page,
}) => {
    await page.goto("/#/?color=brown", { waitUntil: "load" });
    await expect(page.locator(".glass-dock").first()).toBeVisible({ timeout: 60_000 });
    const field = await openColourField(page);
    await expect(field).toHaveValue("brown");

    await field.tap();
    await page.waitForTimeout(400);
    await expect(field).toBeFocused();
    expect(await selection(page), "the first tap selected the whole value").toEqual({ start: 0, end: 5, length: 5 });

    // A second tap is the person editing: the engine's caret stands.
    await field.tap();
    await page.waitForTimeout(400);
    const caret = await selection(page);
    expect(caret.start, "the second tap placed a caret").toBe(caret.end);

    // Left and pressed afresh, the press takes the whole value again, and
    // Enter commits what replaced it.
    await field.evaluate((el) => (el as HTMLInputElement).blur());
    await expect(field).not.toBeFocused();
    await field.tap();
    await page.waitForTimeout(400);
    await page.keyboard.type("rgb(10 200 30)");
    await expect(field, "the tap selected the whole value, so the typing replaced it").toHaveValue(
        "rgb(10 200 30)",
    );
    await page.keyboard.press("Enter");
    await expect(page).toHaveTitle(/rgb\(10 200 30\)/, { timeout: 5_000 });
});

test("WebKit: a key straight after the first tap is the person editing: End places the caret at the end", async ({
    page,
}) => {
    await page.goto("/#/?color=brown", { waitUntil: "load" });
    await expect(page.locator(".glass-dock").first()).toBeVisible({ timeout: 60_000 });
    const field = await openColourField(page);
    await expect(field).toHaveValue("brown");

    await field.tap();
    await page.waitForTimeout(150);
    expect(await selection(page), "the first tap selected the whole value").toEqual({ start: 0, end: 5, length: 5 });
    // Before, WebKit's collapse for the key was taken for the tap's and the
    // whole value was selected again.
    await page.keyboard.press("End");
    await page.waitForTimeout(400);
    expect(await selection(page), "End placed the caret at the end").toEqual({ start: 5, end: 5, length: 5 });
});
