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
 *
 * Born red against dd7b4b045 (the c20 judge):
 *   · N1: from Radial, Conic's row came back reading "Direction" and turned to
 *     "From" inside its entrance; under reduced motion the two words lay over
 *     each other ("Fromtion");
 *   · a minted stop's easing interval appeared in one frame, and the CSS well
 *     under it jumped.
 *
 * Born red against 402f5d330 (the c20 judge, round 2):
 *   · N1b: Conic pressed within a quarter second of Radial found the row still
 *     folding (a trace of opacity), handed its name over inside the row's
 *     return, and the row came back reading "Direction" before "From".
 *
 * Born red against b12c70756 (the c20 judge's should-fix 1, round 2):
 *   · a minted stop's line made the CSS well a line taller in one frame (27 px
 *     at 1440, 52 px on a phone), and a removed stop's took it back the same.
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

// Born red against b447e4304: the angle's seat was five characters wide, so on a
// phone the row clipped a three-digit angle ("285deg" lost its last letter).
for (const width of [1440, 390]) {
    test(`every angle is read whole, and the slider keeps its width as the digits change (${width})`, async ({ page }) => {
        const consoleErrors = setupEnvNoise(page);
        const main = await openGradient(page, width, width === 390 ? 844 : 900);
        const readout = main.locator(".angle-readout");
        const track = main.locator(".angle-slider");
        await expect(readout).toHaveText("90deg");
        const rest = (await box(track)).width;
        const seat = await box(readout);
        await main.getByRole("slider", { name: "Gradient direction" }).press("End");
        await expect(readout).toHaveText("360deg");
        const fit = await readout.evaluate((el) => {
            const text = document.createRange();
            text.selectNodeContents(el);
            const t = text.getBoundingClientRect();
            const row = el.closest(".angle-row")!.getBoundingClientRect();
            return { left: t.left, right: t.right, rowRight: row.right };
        });
        expect(fit.right, `the whole angle is inside its row: ${JSON.stringify(fit)}`).toBeLessThanOrEqual(fit.rowRight + 0.5);
        expect(fit.right).toBeLessThanOrEqual(seat.x + seat.width + 0.5);
        expect(fit.left).toBeGreaterThanOrEqual(seat.x - 0.5);
        expect(Math.abs((await box(track)).width - rest), "the slider's width holds").toBeLessThanOrEqual(0.5);
        expect(consoleErrors).toEqual([]);
    });
}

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

/** Choose a type: the three seats from 640 px, glass's Select under it. */
async function chooseType(page: Page, main: Locator, name: "Linear" | "Radial" | "Conic") {
    const seats = main.getByRole("group", { name: "Gradient type" });
    if (await seats.isVisible()) {
        await seats.getByRole("button", { name }).click();
        return;
    }
    await main.getByRole("combobox", { name: "Gradient type" }).click();
    await page.getByRole("option", { name }).click();
}

type NameFrame = { row: number; words: { text: string; opacity: number }[] };

/** From now, every frame: the angle row's opacity and each word in its name, with its own. */
async function recordAngleName(page: Page) {
    await page.evaluate(() => {
        const w = window as unknown as { __name: NameFrame[]; __nameOn: boolean };
        w.__name = [];
        w.__nameOn = true;
        const row = document.querySelector<HTMLElement>(".angle-presence")!;
        const tick = () => {
            if (!w.__nameOn) return;
            w.__name.push({
                row: Number(getComputedStyle(row).opacity),
                words: [...row.querySelectorAll<HTMLElement>(".angle-label__word")].map((el) => ({
                    text: el.textContent!.trim(),
                    opacity: Number(getComputedStyle(el).opacity),
                })),
            });
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        // Each word that mounts, the longest clock it arrives on, and every
        // word the name holds at that moment (a word handed over from stays
        // mounted while it leaves).
        const w2 = window as unknown as { __arrivals: { text: string; ms: number; held: string[] }[] };
        w2.__arrivals = [];
        new MutationObserver((records) => {
            for (const r of records)
                for (const node of r.addedNodes) {
                    if (!(node instanceof HTMLElement) || !node.matches(".angle-label__word")) continue;
                    const ms = Math.max(0, ...node.getAnimations().map((a) => Number(a.effect?.getTiming().duration) || 0));
                    const held = [...row.querySelectorAll(".angle-label__word")].map((el) => el.textContent!.trim());
                    w2.__arrivals.push({ text: node.textContent!.trim(), ms, held });
                }
        }).observe(row, { childList: true, subtree: true });
    });
}

async function angleNameFrames(page: Page): Promise<NameFrame[]> {
    const frames = await page.evaluate(() => {
        const w = window as unknown as { __name?: NameFrame[]; __nameOn: boolean };
        w.__nameOn = false;
        return w.__name ?? null;
    });
    // The recorder lives in the page: a page that loaded again lost it.
    expect(frames, "the page did not reload while its frames were read").not.toBeNull();
    return frames!;
}

/** The angle row and its name are at rest: no animation on the row or under it. */
async function angleRowRests(page: Page) {
    await page.waitForFunction(() => {
        const row = document.querySelector<HTMLElement>(".angle-presence")!;
        const label = row.querySelector(".angle-row label")!;
        return row.getAnimations().length === 0 && label.getAnimations({ subtree: true }).length === 0;
    });
    await page.waitForTimeout(100);
}

/** What a frame shows of the name: each word at its strength on the row. */
const shownWords = (f: NameFrame) => f.words.filter((x) => f.row * x.opacity > 0.02);

for (const motion of ["no-preference", "reduce"] as const) {
    for (const [width, height] of [
        [1440, 900],
        [390, 844],
    ] as const) {
        test(`N1: from Radial, Conic's row comes back already named "From" (${width}, ${motion})`, async ({ page }) => {
            await page.emulateMedia({ reducedMotion: motion });
            const consoleErrors = setupEnvNoise(page);
            const main = await openGradient(page, width, height);
            const row = main.locator(".angle-presence");
            await chooseType(page, main, "Radial");
            await expect(row).not.toHaveAttribute("data-present", "");
            await expect.poll(() => row.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(0);
            await angleRowRests(page);

            await recordAngleName(page);
            await chooseType(page, main, "Conic");
            await expect(row).toHaveAttribute("data-present", "");
            await expect.poll(() => row.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
            await angleRowRests(page);
            const frames = await angleNameFrames(page);

            // The folded row takes its new name at once: when "From" mounts,
            // the old name is not kept to be handed over inside the row's
            // entrance (where it shows while the row fades in, however short
            // the overlap, on any frame clock).
            const arrivals = await page.evaluate(
                () => (window as unknown as { __arrivals: { text: string; held: string[] }[] }).__arrivals,
            );
            expect(arrivals.map((a) => a.text), "the row is named once").toEqual(["From"]);
            expect(arrivals[0]!.held, "no word is handed over from inside a folded row").toEqual(["From"]);

            // Every frame the row shows reads "From", one word, never the old name.
            const shown = frames.filter((f) => shownWords(f).length > 0);
            expect(shown.length, "the row comes back").toBeGreaterThan(0);
            for (const f of frames) {
                expect(shownWords(f).length, `one word at a time: ${JSON.stringify(f)}`).toBeLessThanOrEqual(1);
                expect(
                    shownWords(f).map((x) => x.text),
                    `the row comes back named "From": ${JSON.stringify(f)}`,
                ).not.toContain("Direction");
            }
            await expect(main.locator(".angle-row label")).toHaveText(/^\s*From\s*$/, { useInnerText: true });
            expect(consoleErrors).toEqual([]);
        });
    }

    test(`a shown row hands its name over one word at a time, never two over each other (${motion})`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: motion });
        const consoleErrors = setupEnvNoise(page);
        const main = await openGradient(page, 1440, 900);
        await angleRowRests(page);
        await recordAngleName(page);
        await chooseType(page, main, "Conic");
        await expect(main.locator(".angle-row label")).toHaveText(/^\s*From\s*$/, { timeout: 3000, useInnerText: true });
        await angleRowRests(page);
        const frames = await angleNameFrames(page);
        for (const f of frames) {
            expect(shownWords(f).length, `one word at a time: ${JSON.stringify(f)}`).toBeLessThanOrEqual(1);
        }
        // Never a blank seat on the way: the name is shown on every frame, at half strength at least.
        for (const f of frames) {
            const strength = Math.max(0, ...f.words.map((x) => f.row * x.opacity));
            expect(strength, `the name never blanks: ${JSON.stringify(f)}`).toBeGreaterThanOrEqual(0.5);
        }
        // And the new word was handed in on the hand-over's clock (two
        // `--duration-instant`), not swapped in one frame.
        const arrivals = await page.evaluate(() => (window as unknown as { __arrivals: unknown[] }).__arrivals);
        expect(arrivals, "the new word is handed in").toContainEqual(expect.objectContaining({ text: "From", ms: 200 }));
        expect(consoleErrors).toEqual([]);
    });
}

// N1b: the second press lands while the row is still on its way out. The two
// presses are the seats' own clicks, made in the page so the gap is the one
// named (a round trip from the runner would add its own).
for (const motion of ["no-preference", "reduce"] as const) {
    for (const gap of [80, 120, 200] as const) {
        test(`N1b: Conic ${gap} ms after Radial: the row still folding comes back named "From" (${motion})`, async ({ page }) => {
            await page.emulateMedia({ reducedMotion: motion });
            const consoleErrors = setupEnvNoise(page);
            const main = await openGradient(page, 1440, 900);
            const row = main.locator(".angle-presence");
            await expect(main.getByRole("group", { name: "Gradient type" })).toBeVisible();
            await angleRowRests(page);
            await recordAngleName(page);
            const pressed = await page.evaluate(async (gap) => {
                const w = window as unknown as { __name: NameFrame[] };
                const seats = document.querySelector<HTMLElement>("[role=group][aria-label='Gradient type']")!;
                const seat = (name: string) => [...seats.querySelectorAll("button")].find((b) => b.textContent!.trim() === name)!;
                const at: { t: number; frame: number; row: number }[] = [];
                const press = (name: string) => {
                    const el = document.querySelector<HTMLElement>(".angle-presence")!;
                    at.push({ t: performance.now(), frame: w.__name.length, row: Number(getComputedStyle(el).opacity) });
                    seat(name).click();
                };
                press("Radial");
                await new Promise((r) => setTimeout(r, gap));
                press("Conic");
                return at;
            }, gap);
            await expect(row).toHaveAttribute("data-present", "");
            await expect.poll(() => row.evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1);
            await angleRowRests(page);
            // Every frame of the return is read, however slowly the page draws
            // them (software GL under load): a dozen frames after the press at
            // least, the row at rest by then.
            await page.waitForFunction(
                (n) => ((window as unknown as { __name?: NameFrame[] }).__name?.length ?? Infinity) >= n,
                pressed[1]!.frame + 12,
                { timeout: 60_000 },
            );
            const frames = await angleNameFrames(page);
            const [radial, conic] = pressed;
            const took = conic!.t - radial!.t;
            // Conic comes inside the row's fold (300 ms; under reduced motion
            // its 100 ms fade, which the 200 ms cell has passed).
            expect(took, "the presses are as far apart as named").toBeGreaterThanOrEqual(gap - 1);
            expect(took, "the presses are as far apart as named").toBeLessThan(gap + 90);
            const after = frames.slice(conic!.frame);
            const trace = JSON.stringify({ gap: Math.round(took), rowAtPress: conic!.row, frames: after.slice(0, 40) });
            expect(after.length, "frames after the press").toBeGreaterThan(3);
            // The returning row takes "From" at once: the old name is never
            // kept to be handed over inside the row's return.
            const arrivals = await page.evaluate(
                () => (window as unknown as { __arrivals: { text: string; held: string[] }[] }).__arrivals,
            );
            expect(arrivals.map((a) => a.text), `the row is named once: ${trace}`).toEqual(["From"]);
            expect(arrivals[0]!.held, `nothing is handed over inside the return: ${trace}`).toEqual(["From"]);
            // And no frame after the press shows "Direction", or two words.
            for (const f of after) {
                expect(shownWords(f).length, `one word at a time: ${trace}`).toBeLessThanOrEqual(1);
                expect(shownWords(f).map((x) => x.text), `the row comes back named "From": ${trace}`).not.toContain("Direction");
            }
            await expect(main.locator(".angle-row label")).toHaveText(/^\s*From\s*$/, { useInnerText: true });
            expect(consoleErrors).toEqual([]);
        });
    }
}

test("a minted stop's easing interval grows in: the CSS well under the list slides, never jumps", async ({ page }) => {
    const consoleErrors = setupEnvNoise(page);
    await page.addInitScript(() => {
        // The height tweens the interval rows are given.
        const w = window as unknown as { __grow: { from: unknown; to: unknown; ms: number }[] };
        w.__grow = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (this: Element, frames, options) {
            const kf = Array.isArray(frames) ? frames : [];
            if (this.matches(".easing-row") && kf[0] && "blockSize" in kf[0])
                w.__grow.push({ from: kf[0].blockSize, to: kf[kf.length - 1]!.blockSize, ms: Number((options as KeyframeAnimationOptions).duration) });
            return animate.call(this, frames, options);
        };
    });
    const main = await openGradient(page, 1440, 900);
    const bar = main.getByTestId("gradient-stop-bar");
    // A stop's row is open first, so the interval is all that moves the well.
    await bar.locator("[data-stop-id]").first().click();
    const inspector = main.locator(".row-presence:has([data-testid=gradient-stop-inspector])");
    await expect(inspector).toHaveAttribute("data-present", "");
    // Open and at rest, however long its frames take: still growing, it moves
    // the well itself.
    await expect.poll(async () => (await inspector.boundingBox())?.height ?? 0).toBeGreaterThan(20);
    await expect.poll(() => inspector.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
    await expect(main.locator(".easing-row")).toHaveCount(1);
    await page.evaluate(() => {
        const w = window as unknown as { __well: number[]; __wellOn: boolean };
        w.__well = [];
        w.__wellOn = true;
        const well = document.querySelector<HTMLElement>(".gradient-css")!;
        const tick = () => {
            if (!w.__wellOn) return;
            // The well's place, less what the new interval row takes in this frame.
            const rows = document.querySelectorAll<HTMLElement>(".easing-row");
            const grown = rows.length > 1 ? rows[rows.length - 1]!.getBoundingClientRect().height : 0;
            w.__well.push(well.getBoundingClientRect().top - grown);
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    });
    const b = await box(bar);
    await page.mouse.click(b.x + b.width / 2, b.y + 6);
    await expect(main.locator(".easing-row")).toHaveCount(2);
    // Read until the new row rests at its height, not for a fixed time: its
    // tween starts on the next frame drawn, which on a loaded machine came as
    // late as a second after the press.
    await page.waitForFunction(
        () => {
            const row = [...document.querySelectorAll<HTMLElement>(".easing-row")].pop()!;
            return row.getBoundingClientRect().height > 30 && row.getAnimations().length === 0 && row.style.overflow === "";
        },
        undefined,
        { timeout: 30_000 },
    );
    await page.waitForTimeout(200);
    const tops = await page.evaluate(() => {
        const w = window as unknown as { __well: number[]; __wellOn: boolean };
        w.__wellOn = false;
        return w.__well;
    });
    // The new row grows from nothing to its height on the stop row's clock...
    const grow = await page.evaluate(() => (window as unknown as { __grow: { from: string; to: string; ms: number }[] }).__grow);
    expect(grow.length, "the new interval grows in on a tween").toBe(1);
    expect(parseFloat(grow[0]!.from)).toBe(0);
    expect(parseFloat(grow[0]!.to)).toBeGreaterThan(30);
    expect(grow[0]!.ms).toBeGreaterThanOrEqual(250);
    // ...and on every frame the well under it stands where the growing row
    // puts it: it moves with the row, never ahead of it in one frame.
    const rest = tops[0]!;
    const trace = JSON.stringify(tops.map((t) => Math.round((t - rest) * 10) / 10));
    for (const t of tops) expect(Math.abs(t - rest), `the well rides the row: ${trace}`).toBeLessThanOrEqual(2);
    expect(consoleErrors).toEqual([]);
});

// The well's own height, as a stop is minted and then removed: it glides to its
// new line on the rows' clock, and the frame in which the text gains or loses
// its line still draws the well at the height it stood at. Each frame is read
// after it is drawn (a task queued from its callback): a read inside the
// callback would lay the new text out ahead of the frame's own layout.
for (const [width, height] of [
    [1440, 900],
    [390, 844],
] as const) {
    test(`the CSS well glides to a minted stop's line and back, never a line in one frame (${width})`, async ({ page }) => {
        const consoleErrors = setupEnvNoise(page);
        await page.addInitScript(() => {
            const w = window as unknown as { __glide: { from: number; to: number; ms: number }[] };
            w.__glide = [];
            const animate = Element.prototype.animate;
            Element.prototype.animate = function (this: Element, frames, options) {
                const kf = Array.isArray(frames) ? frames : [];
                if (this.matches(".code-editor") && kf[0] && "blockSize" in kf[0])
                    w.__glide.push({
                        from: parseFloat(String(kf[0].blockSize)),
                        to: parseFloat(String(kf[kf.length - 1]!.blockSize)),
                        ms: Number((options as KeyframeAnimationOptions).duration),
                    });
                return animate.call(this, frames, options);
            };
        });
        const main = await openGradient(page, width, height);
        const bar = main.getByTestId("gradient-stop-bar");
        const well = main.getByRole("textbox", { name: "Gradient CSS" });
        await expect(well).toHaveText(/linear-gradient/);
        await page.waitForTimeout(600);
        type Frame = { h: number; text: string };
        const watch = () =>
            page.evaluate(() => {
                const w = window as unknown as { __wf: Frame[]; __wfOn: boolean };
                w.__wf = [];
                w.__wfOn = true;
                const el = document.querySelector<HTMLElement>(".code-editor")!;
                // The well at rest, then each frame once it is drawn.
                w.__wf.push({ h: el.getBoundingClientRect().height, text: el.textContent ?? "" });
                const drawn = () => {
                    if (!w.__wfOn) return;
                    w.__wf.push({ h: el.getBoundingClientRect().height, text: el.textContent ?? "" });
                    requestAnimationFrame(() => setTimeout(drawn, 0));
                };
                requestAnimationFrame(() => setTimeout(drawn, 0));
            });
        // The window closes once the well has its new text, stands at rest (no
        // tween on it, no height held) and a drawn frame has shown it there,
        // however slowly a loaded software rasteriser draws.
        const settled = () =>
            page.waitForFunction(() => {
                const w = window as unknown as { __wf: Frame[] };
                const el = document.querySelector<HTMLElement>(".code-editor")!;
                const last = w.__wf[w.__wf.length - 1]!;
                return (
                    last.text !== w.__wf[0]!.text &&
                    last.text === (el.textContent ?? "") &&
                    el.getAnimations().length === 0 &&
                    el.style.blockSize === "" &&
                    Math.abs(last.h - el.getBoundingClientRect().height) < 0.5
                );
            });
        const frames = () =>
            page.evaluate(() => {
                const w = window as unknown as { __wf: Frame[]; __wfOn: boolean };
                w.__wfOn = false;
                return w.__wf;
            });
        const check = (fs: Frame[], what: string) => {
            const first = fs[0]!;
            const last = fs[fs.length - 1]!;
            const trace = JSON.stringify(fs.map((f) => Math.round(f.h * 10) / 10));
            // The text gained or lost a line, and the well a line's height.
            expect(Math.abs(last.h - first.h), `${what}: the well changes by a line: ${trace}`).toBeGreaterThan(20);
            // The frame the new text is drawn in still shows the old height...
            const at = fs.findIndex((f) => f.text !== first.text);
            expect(at, `${what}: the text changed: ${trace}`).toBeGreaterThan(0);
            expect(Math.abs(fs[at]!.h - first.h), `${what}: the frame the line arrives in: ${trace}`).toBeLessThanOrEqual(2);
            // ...and from there the well moves one way only, to its new height.
            const sign = Math.sign(last.h - first.h);
            for (let i = 1; i < fs.length; i++) expect(sign * (fs[i]!.h - fs[i - 1]!.h), `${what}: one way: ${trace}`).toBeGreaterThanOrEqual(-0.5);
        };

        await watch();
        const b = await box(bar);
        await page.mouse.click(b.x + b.width / 2, b.y + 6);
        await expect(bar.locator("[data-stop-id]")).toHaveCount(3);
        await settled();
        check(await frames(), "a minted stop");

        await watch();
        await main.getByRole("button", { name: /Remove/ }).first().click();
        await expect(bar.locator("[data-stop-id]")).toHaveCount(2);
        await settled();
        check(await frames(), "a removed stop");

        // Each move rode one tween, on the rows' clock, from the height the
        // well stood at to its new one (the frames between are the clock's,
        // however few a starved software rasteriser draws).
        const glides = await page.evaluate(() => (window as unknown as { __glide: { from: number; to: number; ms: number }[] }).__glide);
        expect(glides.length, JSON.stringify(glides)).toBe(2);
        expect(glides[0]!.to - glides[0]!.from, JSON.stringify(glides)).toBeGreaterThan(20);
        expect(glides[1]!.from - glides[1]!.to, JSON.stringify(glides)).toBeGreaterThan(20);
        for (const g of glides) expect(g.ms).toBeGreaterThanOrEqual(250);
        expect(consoleErrors).toEqual([]);
    });
}
