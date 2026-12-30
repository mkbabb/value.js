import { test, expect, type Page } from "@playwright/test";

/**
 * The scrubber's thumb is the fill's end (his FORTY-SECOND C: "capped and
 * invisible, like you're just pulling the track"). No scalar slider draws a
 * knob or paints its thumb (glass's thumbless default, 11.4.0), so no disc
 * shows at the value, and the fill wears his colour over the quiet track;
 * tabbed to, the slider still shows glass's ring. In light and in dark, at 1440 and
 * at 390. The picker's channel rings (glass's spectrum variant) are not
 * scrubbers and are not read.
 */

test.beforeEach(({}, testInfo) => {
    testInfo.setTimeout(180_000);
});

const CELLS = [
    { width: 1440, height: 900, scheme: "light" },
    { width: 1440, height: 900, scheme: "dark" },
    { width: 390, height: 844, scheme: "light" },
    { width: 390, height: 844, scheme: "dark" },
] as const;

/** Every visible scrubber: what its thumb paints, its fill and its track, and the tokens they should be. */
async function readScrubbers(page: Page) {
    return page.evaluate(() => {
        const rows = [];
        for (const root of document.querySelectorAll<HTMLElement>('.glass-slider:not([data-variant="spectrum"])')) {
            const thumb = root.querySelector<HTMLElement>(".slider-thumb");
            const range = root.querySelector<HTMLElement>(".slider-range");
            const track = root.querySelector<HTMLElement>(".slider-track");
            if (!thumb || !range || !track || root.getBoundingClientRect().width === 0) continue;
            const probe = document.createElement("div");
            root.append(probe);
            const resolve = (css: string) => {
                probe.style.backgroundColor = css;
                return getComputedStyle(probe).backgroundColor;
            };
            const t = getComputedStyle(thumb);
            rows.push({
                name: thumb.getAttribute("aria-label") ?? "",
                knobs: root.querySelectorAll(".slider-knob").length,
                thumb: `${t.backgroundColor} ${t.backgroundImage} ${t.borderStyle}`,
                fill: getComputedStyle(range).backgroundColor,
                colour: resolve("var(--slider-range-bg)"),
                track: getComputedStyle(track).backgroundColor,
                quiet: resolve("var(--muted-medium)"),
            });
            probe.remove();
        }
        return rows;
    });
}

for (const cell of CELLS) {
    test(`Extract and Gradient (${cell.width}, ${cell.scheme}): no scrubber draws a knob and its fill is his colour; a tabbed slider shows its ring`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: cell.width, height: cell.height });
        await page.emulateMedia({ colorScheme: cell.scheme });
        for (const hash of ["#/extract", "#/gradient"]) {
            await page.goto(`/${hash}`, { waitUntil: "load" });
            await page.locator('.glass-slider:not([data-variant="spectrum"])').first().waitFor({ state: "visible", timeout: 60_000 });
            await page.waitForTimeout(1500);
            const rows = await readScrubbers(page);
            expect(rows.length, `${hash}: scrubbers on the page`).toBeGreaterThan(0);
            for (const row of rows) {
                const at = `${hash} ${row.name}`;
                expect(row.knobs, `${at}: no knob`).toBe(0);
                expect(row.thumb, `${at}: the thumb paints nothing`).toBe("rgba(0, 0, 0, 0) none none");
                expect(row.fill, `${at}: the fill is his colour`).toBe(row.colour);
                expect(row.track, `${at}: the empty track is the quiet one`).toBe(row.quiet);
            }
        }

        // The ring: the first scrubber, reached by the keyboard, shows glass's
        // focus ring on its track.
        const thumb = page.locator('.glass-slider:not([data-variant="spectrum"]) [role="slider"]').first();
        await thumb.focus();
        await page.keyboard.press("ArrowRight");
        await page.waitForTimeout(300);
        const ring = await thumb.evaluate((el) => {
            const track = el.closest(".glass-slider")?.querySelector<HTMLElement>(".slider-track");
            return track ? getComputedStyle(track).outlineStyle : "none";
        });
        expect(ring, "the tabbed slider's track wears the focus ring").toBe("solid");
        const width = await thumb.evaluate((el) =>
            parseFloat(getComputedStyle(el.closest(".glass-slider")!.querySelector(".slider-track")!).outlineWidth),
        );
        expect(width, "the ring's width").toBeGreaterThanOrEqual(2);
    });
}
