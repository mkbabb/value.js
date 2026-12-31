// SERVED MODEL: claude-opus-5-5
/**
 * SS-8 Z1-app-chassis — the falsifiers for the batch's consumer cures
 * (docs/tranches/X/execution/SS8/packets/Z1-app-chassis.md § cures).
 *
 *   Z-Dock-5   Tools → "Open color input" moves focus into the colour field,
 *              and typed text lands there (Dock G-K(ii)).
 *   Z-Dock-10  The main dock layer shows no visible separator (Dock G-M).
 *   Z-Dock-13  The dock backdrop sampler is bound to the atmosphere field
 *              (Dock G-P, consumer half; the readback half is glass's).
 *   Z-chassis-2  Browse composes preview-dominant (2:1, the field the major
 *                track). Library's row moved to Z-chassis-3m with the owner's
 *                FORTIETH order, A: the shared picker keeps one box.
 *   Z-chassis-3  Generate / Gradient / Extract compose golden (61.8 / 38.2,
 *                the stage the major track).
 *   Z-chassis-3m Picker / Mix / Library seat the shared picker, whose stage
 *                stands AT `--picker-measure` (card × √φ, X·§0ho OD-19) at
 *                1440 and 3440 alike; its companion stands at it too.
 *   Z-LG-3/4   The surplus reaches the stage (workbench routes: stage@3440 >
 *              stage@1440) or stands outside the pair (picker routes, below),
 *              and the pane row covers ≥ 90 % of a 3440 viewport.
 *   Z-PAIR     The two cards of a route stand together (owner, 2026-12-31:
 *              "cards are too far apart"): on every two-card route, at 1024 to
 *              2560, the space between the two CARDS is `--pane-gap`, the pair
 *              is centred in the band, and the picker's card has one box on
 *              every route that shows it.
 *   Z-LG-5     `--pane-max` (the page cap) is gone.
 *   Z-LG-6     The gutter is clamp(0.75rem, 2.5cqi, 3rem): 12 / 36 / 48 px at
 *              390 / 1440 / 3440.
 *
 * Widths are LAYOUT widths (`offsetWidth`): the pane-enter family moves the
 * regions by transform, which a bounding box would count.
 */
import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { expandDock, mainPane, dockSettled } from "./fixtures/dock";

const DESK = { width: 1440, height: 900 };
const ULTRA = { width: 3440, height: 1440 };

/** The two regions each two-region route seats, stage first (viewSchema). */
const ROUTES: Record<string, [string, string]> = {
    "/": ["color-picker", "about"],
    "/generate": ["generate", "palettes"],
    "/gradient": ["gradient", "palettes"],
    "/extract": ["extract", "palettes"],
    "/mix": ["color-picker", "mix"],
    "/browse": ["browse", "palettes"],
    "/palettes": ["color-picker", "palettes"],
    "/blob": ["color-picker", "blob"],
};

const GOLDEN = 61.8033989 / 100;

async function go(page: Page, route: string) {
    const [stage, inspector] = ROUTES[route]!;
    await page.evaluate((r) => (location.hash = `#${r}`), route);
    await expect(
        page.locator(
            `.pane-container > .pane-wrapper--stage[data-pane="${stage}"] + .pane-wrapper--inspector[data-pane="${inspector}"]`,
        ),
    ).toHaveCount(1, { timeout: 20_000 });
    // The tracks are read at rest: past the commit's travel, and a route's
    // first visit on the dev server spends seconds transforming its modules
    // before it paints one (locally 5 frames in 4 s on /generate; CI
    // 42742430225 missed a 5 s budget on all three attempts), so rest gets the
    // route's own budget. Rest is both regions DISPLAYING the route's panes
    // (the slot stamps `data-shown` when it commits, after the press's frame
    // has painted) and their swaps' animations done. The container's own
    // animations no longer say it: since the FORTIETH A no track tween runs
    // on it, so that wait passed before the stage had committed.
    await page.waitForFunction(
        ([stage, inspector]) => {
            const row = document.querySelector(".pane-container");
            const shown = (role: string) =>
                row?.querySelector<HTMLElement>(`:scope > .pane-wrapper--${role}`)?.dataset.shown;
            if (shown("stage") !== stage || shown("inspector") !== inspector) return false;
            return row!
                .getAnimations({ subtree: true })
                .filter((a) => a.timeline === document.timeline && a.effect?.getComputedTiming().endTime !== Infinity)
                .every((a) => a.playState !== "running");
        },
        [stage, inspector] as const,
        { timeout: 20_000 },
    );
}

function widths(page: Page) {
    return page.evaluate(() => {
        const w = (sel: string) =>
            (document.querySelector(sel) as HTMLElement | null)?.offsetWidth ?? 0;
        return {
            stage: w(".pane-container > .pane-wrapper--stage"),
            inspector: w(".pane-container > .pane-wrapper--inspector"),
            row: w(".pane-container"),
        };
    });
}

/** `--picker-measure` resolved to layout px, read the way a track reads it. */
function pickerMeasure(page: Page) {
    return page.evaluate(() => {
        const probe = document.createElement("div");
        probe.style.cssText = "position:absolute;visibility:hidden;width:var(--picker-measure)";
        document.body.append(probe);
        const px = probe.getBoundingClientRect().width;
        probe.remove();
        return px;
    });
}

test.describe("Z1-app-chassis — the row composition", () => {
    test.setTimeout(180_000);

    test("Z-chassis-2/3 · Z-LG-3/4 — per-route tracks at 1440, surplus to the stage at 3440", async ({
        page,
    }) => {
        await page.setViewportSize(DESK);
        await page.goto("/#/", { timeout: 60_000 });
        await expect(mainPane(page)).toBeVisible({ timeout: 30_000 });

        const at1440: Record<string, { stage: number; inspector: number; row: number }> = {};
        for (const route of Object.keys(ROUTES)) {
            await go(page, route);
            at1440[route] = await widths(page);
        }
        const share = (r: string, side: "stage" | "inspector") =>
            at1440[r]![side] / (at1440[r]!.stage + at1440[r]!.inspector);

        // Z-chassis-3: the workbench stage takes the golden major track.
        for (const r of ["/generate", "/gradient", "/extract"]) {
            expect(share(r, "stage"), `${r} stage share`).toBeCloseTo(GOLDEN, 2);
        }
        // Z-chassis-3m (X·§0ho OD-19): the shared picker's stage stands at the
        // measure — the ceiling binds below the golden track at 1440 — and its
        // companion stands at the same measure. Library joined this row with the owner's
        // FORTIETH order, A: its 2 : 1 field narrowed the picker on every
        // change to and from Home.
        const measure = await pickerMeasure(page);
        expect(measure, "--picker-measure = 32rem × √φ").toBeCloseTo(32 * 16 * 1.272, 0);
        for (const r of ["/", "/mix", "/palettes"]) {
            expect(Math.abs(at1440[r]!.stage - measure), `${r} stage@1440 = measure`).toBeLessThanOrEqual(1);
            expect(Math.abs(at1440[r]!.inspector - measure), `${r} inspector@1440 = measure`).toBeLessThanOrEqual(1);
        }
        // Z-chassis-2: the FIELD takes 64–66.7 % — Browse's field is its stage.
        const f = share("/browse", "stage");
        expect(f, "/browse field share").toBeGreaterThanOrEqual(0.64);
        expect(f, "/browse field share").toBeLessThanOrEqual(0.667);

        await page.setViewportSize(ULTRA);
        for (const route of ["/", "/generate", "/browse", "/mix", "/palettes"]) {
            await go(page, route);
            const u = await widths(page);
            if (route === "/" || route === "/mix" || route === "/palettes") {
                // Z-LG-3 (picker routes): both ceilings hold.
                expect(Math.abs(u.stage - measure), `${route} stage@3440 = measure`).toBeLessThanOrEqual(1);
                expect(Math.abs(u.inspector - measure), `${route} inspector@3440 = measure`).toBeLessThanOrEqual(1);
            } else {
                // Z-LG-3: the stage spends the surplus.
                expect(u.stage, `${route} stage@3440 vs @1440`).toBeGreaterThan(at1440[route]!.stage);
            }
            // Z-LG-4: the row covers ≥ 90 % of the viewport.
            expect(u.row / ULTRA.width, `${route} row coverage`).toBeGreaterThanOrEqual(0.9);
        }
    });

    test("Z-PAIR — the two cards of a route stand the gap apart, centred, at 1024 to 2560", async ({ page }) => {
        await page.setViewportSize(DESK);
        await page.goto("/#/", { timeout: 60_000 });
        await expect(mainPane(page)).toBeVisible({ timeout: 30_000 });
        for (const width of [1024, 1280, 1440, 1920, 2560]) {
            await page.setViewportSize({ width, height: width === 1024 ? 768 : 900 });
            const picker: Record<string, { left: number; width: number }> = {};
            for (const route of Object.keys(ROUTES)) {
                await go(page, route);
                const r = await page.evaluate(() => {
                    // the painted card of a region: the widest plate in it
                    const card = (role: string) =>
                        [...document.querySelectorAll(`.pane-container > .pane-wrapper--${role} .glass-resting`)]
                            .map((e) => e.getBoundingClientRect())
                            .sort((a, b) => b.width - a.width)[0]!;
                    const row = document.querySelector(".pane-container")!;
                    const band = row.getBoundingClientRect();
                    const [a, b] = [card("stage"), card("inspector")];
                    return {
                        stage: { left: a.left, width: a.width },
                        gap: b.left - a.right,
                        token: parseFloat(getComputedStyle(row).columnGap),
                        before: a.left - band.left,
                        after: band.right - b.right,
                    };
                });
                const say = `${route}@${width} ${JSON.stringify(r)}`;
                expect(Math.abs(r.gap - r.token), `the cards stand the gap apart: ${say}`).toBeLessThanOrEqual(1);
                expect(Math.abs(r.before - r.after), `the pair is centred: ${say}`).toBeLessThanOrEqual(1);
                if (ROUTES[route]![0] === "color-picker") picker[route] = r.stage;
            }
            const home = picker["/"]!;
            for (const [route, box] of Object.entries(picker)) {
                expect(Math.abs(box.left - home.left), `${route}@${width} picker x`).toBeLessThanOrEqual(1);
                expect(Math.abs(box.width - home.width), `${route}@${width} picker width`).toBeLessThanOrEqual(1);
            }
        }
    });

    test("Z-LG-5 — no page cap token", async ({ page }) => {
        await page.setViewportSize(DESK);
        await page.goto("/#/", { timeout: 60_000 });
        await expect(mainPane(page)).toBeVisible({ timeout: 30_000 });
        expect(
            await page.evaluate(() =>
                getComputedStyle(document.documentElement).getPropertyValue("--pane-max").trim(),
            ),
        ).toBe("");
    });

    test("Z-LG-6 — the fluid gutter", async ({ page }) => {
        await page.setViewportSize(DESK);
        await page.goto("/#/", { timeout: 60_000 });
        await expect(mainPane(page)).toBeVisible({ timeout: 30_000 });
        for (const [width, px] of [
            [390, 12],
            [1440, 36],
            [3440, 48],
        ] as const) {
            await page.setViewportSize({ width, height: 900 });
            const pad = await page.evaluate(() =>
                parseFloat(getComputedStyle(document.querySelector(".app-layout")!).paddingLeft),
            );
            expect(pad, `gutter at ${width}`).toBeCloseTo(px, 0);
        }
    });
});

test.describe("Z1-app-chassis — the dock", () => {
    test.use({ viewport: DESK });
    test.setTimeout(90_000);

    test.beforeEach(async ({ page }) => {
        await page.goto("/#/", { timeout: 60_000 });
        await expect(mainPane(page)).toBeVisible({ timeout: 30_000 });
        await expandDock(page);
    });

    test("Z-Dock-10 — the main layer shows no visible separator", async ({ page }) => {
        const seps = await page.evaluate(() =>
            [...document.querySelectorAll(".glass-dock .dock-separator, .glass-dock [role=separator]")].filter((e) => {
                const r = e.getBoundingClientRect();
                return (
                    r.width > 0 &&
                    r.height > 0 &&
                    getComputedStyle(e).visibility !== "hidden" &&
                    !e.closest("[inert]")
                );
            }).length,
        );
        expect(seps).toBe(0);
    });

    test("Z-Dock-13 — the dock's sampler is bound to the atmosphere field", async ({ page }) => {
        // The consumer half of G-P: the live sampler FINDS the field canvas
        // (before the cure GlassDock's getter answered null: `source-unavailable`).
        // Whether the canvas's pixels are readable is the producer's half: in
        // headless Chromium the field paints as the canvas box's CSS gradient
        // fallback (backing store 300×150, untouched), the readback's mean alpha
        // is 0, and glass 10.1.0 reports `sample-unavailable` with no fall-back
        // to its static walk (packet § cures, Z-Dock-13 → glass O-row).
        const dock = page.locator(".glass-dock").first();
        await expect(dock).toHaveAttribute("data-backdrop-sample-state", /.+/, { timeout: 20_000 });
        await page.waitForTimeout(1500);
        await expect(dock).not.toHaveAttribute("data-backdrop-sample-reason", "source-unavailable");
    });

    test("Z-Dock-5 — Open color input focuses the field and typing lands in it", async ({
        page,
    }) => {
        await page.getByRole("button", { name: "Toggle action bar" }).click();
        await dockSettled(page);
        await page.getByRole("button", { name: "Open color input" }).click();
        const field = page.getByRole("textbox", { name: "Enter a CSS color" });
        await expect(field).toBeFocused({ timeout: 5000 });
        await page.keyboard.press("ControlOrMeta+A");
        await page.keyboard.type("red");
        // O60 E: the field is a native text input, so what was typed is its value.
        await expect(field).toHaveValue("red");
    });
});
