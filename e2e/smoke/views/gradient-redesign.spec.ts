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
 *
 * Born red against 0fdc4bac1 (the judge's verdict, c60g repair):
 *   · B2: on a phone the type seats read 12.2 px, under the 13 px floor;
 *   · a selected stop's row faded in only after its growth (legible ~0.5 s);
 *   · an applied colour snapped the stop's face in one frame;
 *   · under reduced motion the Remove seat cut in;
 *   · "Direction" and "From" swapped in one frame and moved the slider;
 *   · a refused colour was told only by a ring.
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
    // On a phone the type is glass's Select (its seats' labels would sit under the floor).
    await main.getByRole("combobox", { name: "Gradient type" }).click();
    await page.getByRole("option", { name: "Radial" }).click();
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

test("B2: under 640 px the type is glass's Select at its select type, named on screen; from 640 px three seats, none under 14 px", async ({ page }) => {
    const consoleErrors = setupEnvNoise(page);
    const size = (l: Locator) => l.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    let main = await openGradient(page, 390, 844);
    const select = main.getByRole("combobox", { name: "Gradient type" });
    await expect(select).toBeVisible();
    await expect(select).toContainText("Linear");
    // Named on screen, as production's was ("Type"), beside it on its row, and
    // starting on the angle slider's line.
    const name = main.locator(".type-row").getByText("Type", { exact: true });
    await expect(name).toBeVisible();
    const [nb, sb, ab] = await Promise.all([name.boundingBox(), select.boundingBox(), main.locator(".angle-slider").boundingBox()]);
    expect(nb!.x + nb!.width, "the name sits before the select").toBeLessThanOrEqual(sb!.x);
    expect(Math.abs(nb!.y + nb!.height / 2 - (sb!.y + sb!.height / 2)), "on the select's row").toBeLessThan(4);
    expect(Math.abs(sb!.x - ab!.x), "the select and the slider start on one line").toBeLessThan(2);
    // The size of the space select beside it (16 px under a finger: smoke-mobile's field floor).
    const space = main.locator(".interp-band [role=combobox]").first();
    expect(await size(select)).toBe(await size(space));
    expect(await size(select)).toBeGreaterThanOrEqual(14);
    // Every text in the type control clears the 13 px floor (STUDY §8 check 4).
    const small = await main.locator(".gradient-type").evaluate((root) =>
        [...root.querySelectorAll<HTMLElement>("*")]
            .filter((el) => el.offsetParent !== null && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
            .map((el) => [el.textContent!.trim(), parseFloat(getComputedStyle(el).fontSize)] as const)
            .filter(([, px]) => px < 13),
    );
    expect(small).toEqual([]);

    main = await openGradient(page, 844, 390);
    const seats = main.getByRole("group", { name: "Gradient type" });
    await expect(main.locator(".type-row").getByText("Type", { exact: true }), "the seats name themselves").toBeHidden();
    for (const name of ["Linear", "Radial", "Conic"]) {
        const seat = seats.getByRole("button", { name });
        await expect(seat).toBeVisible();
        expect(await size(seat)).toBeGreaterThanOrEqual(14);
    }
    expect(consoleErrors).toEqual([]);
});

test("a selected stop's row arrives legible: its content fades with the growth, not after it", async ({ page }) => {
    const consoleErrors = setupEnvNoise(page);
    const main = await openGradient(page, 390, 844);
    const row = main.locator(".row-presence:has([data-testid=gradient-stop-inspector])");
    await main.getByTestId("gradient-stop-bar").locator("[data-stop-id]").first().click();
    await expect(row).toHaveAttribute("data-present", "");
    const fade = await row.evaluate((el) => {
        const ms = (s: string) => (s.endsWith("ms") ? parseFloat(s) : parseFloat(s) * 1000);
        const style = getComputedStyle(el);
        const props = style.transitionProperty.split(",").map((p) => p.trim());
        const i = props.indexOf("opacity");
        return {
            delay: ms(style.transitionDelay.split(",")[i]!.trim()),
            duration: ms(style.transitionDuration.split(",")[i]!.trim()),
        };
    });
    // Read as done inside 300 ms (STUDY §8 check 9): legible by the end of the growth.
    expect(fade.delay + fade.duration, JSON.stringify(fade)).toBeLessThanOrEqual(300);
    expect(fade.duration, "a fade, not a cut").toBeGreaterThanOrEqual(120);
    expect(consoleErrors).toEqual([]);
});

test("an applied colour crosses over on the stop's face, the hero's clock", async ({ page }) => {
    const consoleErrors = setupEnvNoise(page);
    const main = await openGradient(page, 1440, 900);
    const face = main.getByTestId("gradient-stop-bar").locator("[data-stop-id] .rail-handle-face").first();
    const clock = await face.evaluate((el) => {
        const style = getComputedStyle(el, "::after");
        const props = style.transitionProperty.split(",").map((p) => p.trim());
        const i = props.indexOf("background-color");
        const ms = (s: string) => (s.endsWith("ms") ? parseFloat(s) : parseFloat(s) * 1000);
        return i < 0 ? 0 : ms(style.transitionDuration.split(",")[i]!.trim());
    });
    expect(clock).toBeGreaterThanOrEqual(150);
    expect(clock).toBeLessThanOrEqual(220);
    expect(consoleErrors).toEqual([]);
});

test("reduced motion: the Remove seat fades in, never cuts", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const consoleErrors = setupEnvNoise(page);
    const main = await openGradient(page, 1440, 900);
    await page.evaluate(() => {
        const w = window as unknown as { __remove: { from: unknown; to: unknown; ms: number }[] };
        w.__remove = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (this: Element, frames, options) {
            if (this.matches(".stop-inspector-remove") && Array.isArray(frames) && typeof options === "object")
                w.__remove.push({ from: frames[0]?.opacity, to: frames[frames.length - 1]?.opacity, ms: Number(options.duration) });
            return animate.call(this, frames, options);
        };
    });
    // Two stops: Remove is absent (the floor). A third stop makes it arrive.
    await main.getByTestId("gradient-stop-bar").locator("[data-stop-id]").first().click();
    await expect(main.getByRole("button", { name: "Remove selected stop" })).toHaveCount(0);
    const bar = await box(main.getByTestId("gradient-stop-bar"));
    await page.mouse.click(bar.x + bar.width / 2, bar.y + 6);
    await expect(main.getByRole("button", { name: "Remove selected stop" })).toBeVisible();
    const fades = await page.evaluate(() => (window as unknown as { __remove: unknown[] }).__remove);
    expect(fades, "the seat arrives by a fade").toContainEqual(expect.objectContaining({ from: 0, to: 1 }));
    expect(consoleErrors).toEqual([]);
});

test("the angle's name is handed over in place: the slider never moves", async ({ page }) => {
    const consoleErrors = setupEnvNoise(page);
    const main = await openGradient(page, 1440, 900);
    const slider = main.locator(".angle-slider");
    const before = await box(slider);
    const label = main.locator(".angle-row label").first();
    await expect(label).toContainText("Direction");
    await page.evaluate(() => {
        const w = window as unknown as { __words: number };
        w.__words = 0;
        const label = document.querySelector(".angle-row label")!;
        new MutationObserver(() => {
            // While the name changes, the old word and the new one are each animated.
            const animated = [...label.querySelectorAll("*")].filter((el) => el.getAnimations().length > 0);
            w.__words = Math.max(w.__words, animated.length);
        }).observe(label, { childList: true, subtree: true });
    });
    await main.getByRole("group", { name: "Gradient type" }).getByRole("button", { name: "Conic" }).click();
    await expect(label).toHaveText(/^\s*From\s*$/, { timeout: 3000, useInnerText: true });
    const words = await page.evaluate(() => (window as unknown as { __words: number }).__words);
    expect(words, "the words are handed over, not swapped in one frame").toBeGreaterThanOrEqual(1);
    const after = await box(slider);
    expect(Math.abs(after.x - before.x), "the slider holds its place").toBeLessThan(0.5);
    expect(consoleErrors).toEqual([]);
});

test("a refused colour is said under the field, not by the ring alone", async ({ page }) => {
    const consoleErrors = setupEnvNoise(page);
    const main = await openGradient(page, 390, 844);
    await main.getByTestId("gradient-stop-bar").locator("[data-stop-id]").first().click();
    const field = main.getByRole("textbox", { name: "Selected stop colour" });
    await field.fill("notacolour");
    await field.press("Enter");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    const line = main.getByText("Not a colour", { exact: true });
    const lineRow = main.locator(".stop-color .row-presence");
    await expect(lineRow).toHaveAttribute("data-present", "");
    await expect(line).toBeVisible();
    await expect.poll(async () => (await lineRow.boundingBox())?.height ?? 0).toBeGreaterThan(14);
    await expect.poll(() => lineRow.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeGreaterThan(0.95);
    expect(await line.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(14);
    // A readable colour takes it away.
    await field.fill("rebeccapurple");
    await field.press("Enter");
    await expect(lineRow).not.toHaveAttribute("data-present", "");
    await expect.poll(async () => (await lineRow.boundingBox())?.height ?? 99).toBeLessThan(1);
    expect(consoleErrors).toEqual([]);
});
