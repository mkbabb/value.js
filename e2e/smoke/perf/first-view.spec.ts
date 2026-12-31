import { test, expect, type Page } from "@playwright/test";
import {
    SCENES,
    expectColdLoadSettled,
    installColdLoadWitness,
} from "../fixtures/cold-load";

/**
 * The first view of every address, on the BUILT bundle (the only origin that
 * serves it). Two gains are held here by count, never by time:
 *
 *   · A page asks for its own files. The app used to fetch all ten lazy panes
 *     after every first load, whichever page was opened.
 *   · A link to Palettes, Browse, Extract or Mix, and a return to `/` with a
 *     colour, paints the scene's plates and titles from the HTML, and the app
 *     mounts over them without moving one.
 */

/** Each lazy pane's own chunk, by the name the build gives it. */
const PANES = [
    "AboutPane",
    "PalettesPane",
    "BrowsePane",
    "ExtractPane",
    "GeneratePane",
    "GradientPane",
    "MixPane",
    "AdminPane",
    "AuroraPane",
    "BlobPane",
] as const;
const OWN: Readonly<Record<string, readonly string[]>> = {
    "#/": ["AboutPane"],
    "#/palettes": ["PalettesPane"],
    "#/browse": ["BrowsePane", "PalettesPane"],
    "#/extract": ["ExtractPane", "PalettesPane"],
    "#/mix": ["MixPane"],
    "#/generate": ["GeneratePane", "PalettesPane"],
    "#/gradient": ["GradientPane", "PalettesPane"],
    "#/atmosphere": ["AuroraPane"],
    "#/blob": ["BlobPane"],
};

const mounted = (page: Page) =>
    page.waitForFunction(() => "__vue_app__" in (document.getElementById("app") ?? {}));

for (const [hash, own] of Object.entries(OWN)) {
    test(`a first load of ${hash} fetches its own panes and no other`, async ({ page }) => {
        const asked = new Set<string>();
        page.on("request", (request) => {
            const file = new URL(request.url()).pathname.split("/").pop()!;
            const pane = PANES.find((name) => file.startsWith(`${name}-`) && file.endsWith(".js"));
            if (pane) asked.add(pane);
        });
        await page.goto(`/${hash}`, { waitUntil: "load" });
        await mounted(page);
        await expect(page.locator(".pane-wrapper .pane-shell").first()).toBeVisible();
        // Long enough for idle work the load queued to have run.
        await page.waitForTimeout(3000);
        expect([...asked].sort()).toEqual([...own].sort());
    });
}

const STORED = JSON.stringify({ inputColor: "lab(50% 20 30)", savedColors: [] });
const FRAMED: readonly { name: string; hash: string; stored?: string }[] = [
    { name: "#/palettes", hash: "#/palettes" },
    { name: "#/browse", hash: "#/browse" },
    { name: "#/extract", hash: "#/extract" },
    { name: "#/mix", hash: "#/mix" },
    { name: "#/ with a stored colour", hash: "#/", stored: STORED },
    { name: "#/ with a linked colour", hash: "#/?space=lab&color=lab(50%25%2020%2030)" },
];

/** Every plate and title the scene shows: its box, and the words in it. */
const drawn = (page: Page) =>
    page.evaluate(() =>
        [
            ...document.querySelectorAll(
                '.pane-wrapper > .pane-shell, .pane-header-title, [aria-label="Select color space"] > span',
            ),
        ].map((el) => {
            const { x, y, width } = el.getBoundingClientRect();
            return {
                x: Math.round(x),
                y: Math.round(y),
                width: Math.round(width),
                text: el.matches(".pane-shell") ? "" : el.textContent!.trim(),
            };
        }),
    );

for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
]) {
    for (const { name, hash, stored } of FRAMED) {
        test(`${name} at ${viewport.width} paints its plates before the app, and keeps them`, async ({
            page,
        }) => {
            await page.setViewportSize(viewport);
            if (stored)
                await page.addInitScript(
                    (record) => localStorage.setItem("color-picker", record),
                    stored,
                );
            let release!: () => void;
            const held = new Promise<void>((resolve) => (release = resolve));
            await page.route(/\/assets\/index-[^/]*\.js$/, async (route) => {
                await held;
                await route.continue();
            });
            await page.goto(`/${hash}`, { waitUntil: "commit" });
            // The entry has not arrived, and the scene stands.
            await expect(page.locator("#app[data-frame] .pane-shell").first()).toBeVisible();
            await expect
                .poll(() =>
                    page.evaluate(
                        () =>
                            document
                                .getAnimations()
                                .filter(
                                    (a) =>
                                        a instanceof CSSAnimation &&
                                        a.animationName === "overture-shell-settle",
                                ).length,
                    ),
                )
                .toBe(0);
            const frame = await drawn(page);
            expect(frame.some(({ text }) => text !== "")).toBe(true);
            // Nothing in it offers a press that could not be answered.
            const controls = page.locator(
                "#app[data-frame] :is(button, input, [role=slider], [tabindex='0'])",
            );
            for (const control of await controls.all())
                expect(
                    await control.evaluate(
                        (el) =>
                            getComputedStyle(el).visibility === "visible" &&
                            el.closest("[inert]") === null,
                    ),
                ).toBe(false);

            release();
            await mounted(page);
            await expect(page.locator("html")).toHaveAttribute("data-shell-settled", "");
            const scene = await drawn(page);
            expect(scene.length).toBe(frame.length);
            for (const [i, was] of frame.entries()) {
                expect(scene[i]!.text).toBe(was.text);
                for (const side of ["x", "y", "width"] as const)
                    expect(Math.abs(scene[i]![side] - was[side])).toBeLessThanOrEqual(1);
            }
        });
    }

    for (const scene of SCENES.filter(({ hash }) => hash !== "#/")) {
        test(`the built cold load of ${scene.hash} at ${viewport.width} never shifts`, async ({
            page,
        }) => {
            await page.setViewportSize(viewport);
            await installColdLoadWitness(page);
            await expectColdLoadSettled(page, scene);
        });
    }
}

for (const [slice, other] of [
    ["picker", "EmbedGradient"],
    ["gradient", "EmbedPicker"],
] as const) {
    test(`the ${slice} embed fetches its own slice, and names its icon`, async ({ page }) => {
        const files: string[] = [];
        page.on("request", (r) => files.push(new URL(r.url()).pathname.split("/").pop()!));
        await page.goto(`/embed/index.html#/${slice}`, { waitUntil: "load" });
        await expect(page.locator(`.embed-slice[data-slice="${slice}"] > *`)).toBeVisible();
        expect(files.filter((file) => file.startsWith(`${other}-`))).toEqual([]);
        await expect(page.locator('link[rel="icon"]')).toHaveCount(1);
    });
}
