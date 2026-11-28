import { test, expect, type Locator, type Page } from "@playwright/test";
import { setupEnvNoise } from "../fixtures/env-noise";
import { mainPane } from "../fixtures/dock";
import { regionSettled } from "../fixtures/settle";

/**
 * The Gradient page, "this too, entirely" (owner, FIFTY-THIRD I, his frame of
 * the pane: the bar with two end stops, Interpolation with Type, Color space
 * and Hue method, the Direction slider, the Easing select, the CSS), read with
 * the frames around it (H: "thicker, shorter slider. with stops as dots"; G:
 * "toolbar should be the bottom right corner") and his [62] on the stops ("they
 * should more border the gradient selector ... maybe make them bigger?").
 *
 * Born red against 561137225:
 *   · the true render was a 96x135 tile beside the selects (48 px on a phone);
 *   · the stops were 20 px discs floating below the ramp;
 *   · a stop's colour could not be changed except by typing CSS;
 *   · Type was a select (two presses);
 *   · the Direction slider was a 6 px line across the whole pane, no dots;
 *   · the CSS copy sat in the well's top corner;
 *   · a type change swapped the render in one frame.
 */

test.describe.configure({ timeout: 90_000 });

async function openGradient(page: Page, width: number, height: number): Promise<Locator> {
    await page.setViewportSize({ width, height });
    await page.goto("/#/gradient");
    const main = mainPane(page);
    const rail = main.getByTestId("gradient-stop-bar");
    await expect(rail).toBeVisible({ timeout: 60_000 });
    await regionSettled(rail);
    return main;
}

const box = async (l: Locator) => (await l.boundingBox())!;

for (const [width, height] of [
    [1440, 900],
    [390, 844],
] as const) {
    test(`the render leads the pane and the stops border the ramp (${width})`, async ({ page }) => {
        const consoleErrors = setupEnvNoise(page);
        const main = await openGradient(page, width, height);
        const hero = await box(main.getByTestId("gradient-render-tile"));
        const rail = await box(main.getByTestId("gradient-stop-bar"));

        // The render is the pane's largest thing, across its width, above the ramp.
        expect(hero.width).toBeGreaterThanOrEqual(rail.width - 1);
        expect(hero.height).toBeGreaterThanOrEqual(rail.height * 3);
        expect(hero.y + hero.height).toBeLessThanOrEqual(rail.y);
        const aspect = hero.width / hero.height;
        if (width < 640) {
            expect(aspect).toBeGreaterThan(1.6);
            expect(aspect).toBeLessThan(1.9);
        } else {
            expect(aspect).toBeGreaterThan(3);
        }

        // Each stop is centred on the ramp's lower edge, and larger than it was.
        const faces = await main
            .getByTestId("gradient-stop-bar")
            .locator("[data-stop-id] .rail-handle-face")
            .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
        expect(faces.length).toBe(2);
        for (const f of faces) {
            expect(Math.abs(f.y + f.height / 2 - (rail.y + rail.height))).toBeLessThanOrEqual(1.5);
            expect(f.width).toBeGreaterThanOrEqual(27.5);
        }
        expect(consoleErrors).toEqual([]);
    });
}

test("the type is three seats: one press changes it, and the render fades over", async ({ page }) => {
    const consoleErrors = setupEnvNoise(page);
    const main = await openGradient(page, 1440, 900);
    await expect(main.getByRole("combobox", { name: /type/i })).toHaveCount(0);
    const types = main.getByRole("group", { name: "Gradient type" });
    for (const name of ["Linear", "Radial", "Conic"]) await expect(types.getByRole("button", { name })).toBeVisible();

    const hero = main.getByTestId("gradient-render-tile");
    // Record the fades the render's old-paint layer is given (the Web
    // Animations call itself: a slow software frame clock cannot hide it).
    await page.evaluate(() => {
        const w = window as unknown as { __fade: number | null };
        w.__fade = null;
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (this: Element, frames, options) {
            if (this.matches("[data-testid=gradient-render-tile] .render-was") && typeof options === "object")
                w.__fade = Number(options.duration);
            return animate.call(this, frames, options);
        };
    });
    await types.getByRole("button", { name: "Conic" }).click();
    await expect
        .poll(() => hero.evaluate((el) => getComputedStyle(el).backgroundImage))
        .toMatch(/^conic-gradient\(/);
    const fade = await page.evaluate(() => (window as unknown as { __fade: number | null }).__fade);
    expect(fade, "the old render fades off: never a cut").not.toBeNull();
    expect(fade!).toBeGreaterThanOrEqual(120);
    expect(fade!).toBeLessThanOrEqual(300);
    expect(consoleErrors).toEqual([]);
});

test("the angle is a short, thick slider with a dot every 45 degrees; radial folds it away", async ({ page }) => {
    const consoleErrors = setupEnvNoise(page);
    const main = await openGradient(page, 390, 844);
    const slider = main.locator(".angle-slider");
    const sb = await box(slider);
    // A dot at every 45 degrees between the ends (the ends are the track's own).
    expect(await slider.locator(".glass-value-mark").count()).toBe(7);
    expect(sb.width).toBeLessThanOrEqual(320);
    const track = await box(slider.locator(".slider-track").first());
    expect(track.height, "thicker than the 6 px line it was").toBeGreaterThanOrEqual(12);

    const row = main.locator(".angle-presence");
    const open = (await box(row)).height;
    // The fold is a tween, never a cut: the row's height transition runs on
    // the press (the page's own transition event, so a starved frame clock on
    // a busy runner, which may paint the tween in a frame or two, cannot hide
    // it or fake it), over a real clock, and then the row is shut.
    await row.evaluate((el) => {
        const w = window as unknown as { __fold: { property: string; ms: number }[] };
        w.__fold = [];
        el.addEventListener("transitionrun", (event) => {
            const e = event as TransitionEvent;
            if (e.target !== el) return;
            const ms = (s: string) => (s.endsWith("ms") ? parseFloat(s) : parseFloat(s) * 1000);
            const style = getComputedStyle(el);
            const props = style.transitionProperty.split(",").map((p) => p.trim());
            const durs = style.transitionDuration.split(",").map((d) => ms(d.trim()));
            w.__fold.push({ property: e.propertyName, ms: durs[props.indexOf(e.propertyName)] ?? durs[0] ?? 0 });
        });
    });
    await main.getByRole("group", { name: "Gradient type" }).getByRole("button", { name: "Radial" }).click();
    await expect.poll(async () => (await row.boundingBox())?.height ?? 0).toBeLessThan(2);
    const fold = await page.evaluate(() => (window as unknown as { __fold: { property: string; ms: number }[] }).__fold);
    const rows = fold.find((f) => f.property === "grid-template-rows");
    expect(rows, JSON.stringify({ open, fold })).toBeTruthy();
    expect(rows!.ms, "the fold has a clock").toBeGreaterThanOrEqual(150);
    // Folded, the angle is out of the keyboard's way too.
    await expect(row).toHaveAttribute("inert", "");
    expect(consoleErrors).toEqual([]);
});

test("a selected stop's colour is a field: a colour applies, a non-colour is refused", async ({ page }) => {
    const consoleErrors = setupEnvNoise(page);
    const main = await openGradient(page, 1440, 900);
    const first = main.getByTestId("gradient-stop-bar").locator("[data-stop-id]").first();
    await first.click();
    const field = main.getByRole("textbox", { name: "Selected stop colour" });
    await expect(field).toBeVisible();
    await expect(field).toHaveValue(/^oklch\(/);

    await field.fill("tomato");
    await field.press("Enter");
    await expect
        .poll(() => first.locator(".rail-handle-face").evaluate((el) => getComputedStyle(el, "::after").backgroundColor))
        .toBe("rgb(255, 99, 71)");
    await expect(main.getByRole("textbox", { name: "Gradient CSS" })).toContainText("tomato");

    await field.fill("not a colour");
    await field.press("Enter");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(main.getByRole("textbox", { name: "Gradient CSS" })).toContainText("tomato");
    expect(consoleErrors).toEqual([]);
});

for (const width of [1440, 390]) {
    test(`interpolation sits on one row and the copy seat is the well's bottom-right corner (${width})`, async ({
        page,
    }) => {
        const consoleErrors = setupEnvNoise(page);
        const main = await openGradient(page, width, width === 390 ? 844 : 900);
        const triggers = main.locator(".interp-band [role=combobox]");
        await expect(triggers).toHaveCount(2);
        const [a, b] = [await box(triggers.nth(0)), await box(triggers.nth(1))];
        expect(Math.abs(a.y - b.y)).toBeLessThan(1);
        // Sized to their values, never stretched across a desk pane.
        expect(a.width).toBeLessThanOrEqual(14 * 16 + 1);
        for (const t of await triggers.all()) {
            expect(await t.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        }

        const well = await box(main.getByRole("textbox", { name: "Gradient CSS" }));
        const copy = await box(main.getByRole("button", { name: /^Copy rendered CSS/ }));
        expect(well.x + well.width - (copy.x + copy.width)).toBeLessThanOrEqual(12);
        expect(well.y + well.height - (copy.y + copy.height)).toBeLessThanOrEqual(12);
        expect(copy.y).toBeGreaterThan(well.y + well.height / 2);
        expect(consoleErrors).toEqual([]);
    });
}
