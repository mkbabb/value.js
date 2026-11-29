import { test, expect, type Page } from "@playwright/test";
import { decodePng, type DecodedImage } from "../fixtures/frame-diff";

/**
 * O60 J, in WebKit (the owner's iPhone's engine; smoke-safari, iPhone 14 at
 * 3x): "the edges of the swaches should not be so jagged", and never blurred.
 *
 * A Generate swatch is read at device scale, in light and dark: down the
 * swatch's top edge (no shadow falls there), the paint must rise from the
 * ground to its own colour within one device pixel, the crisp edge production
 * has. A third of a pixel of feGaussianBlur after the wet edge's displacement
 * smoothed the edge in Chromium but blurred every swatch over about three
 * device pixels in WebKit (four here at 3x), at any stdDeviation.
 */

test.beforeEach(({}, testInfo) => {
    testInfo.setTimeout(120_000);
});

const lum = (img: DecodedImage, x: number, y: number) => {
    const i = (y * img.width + x) * img.channels;
    return 0.2126 * img.data[i]! + 0.7152 * img.data[i + 1]! + 0.0722 * img.data[i + 2]!;
};

/**
 * Down one column from the top of the still: the device pixels the edge takes
 * to go from 10 % to 90 % of the way from the ground (the first three rows) to
 * the paint (the rows a third to a half of the way down). Null when the paint
 * and the ground are too close to read.
 */
function edgeWidth(img: DecodedImage, x: number): number | null {
    const col = Array.from({ length: img.height }, (_, y) => lum(img, x, y));
    const ground = (col[0]! + col[1]! + col[2]!) / 3;
    const from = Math.floor(img.height / 3);
    const to = Math.floor(img.height / 2);
    const inner = col.slice(from, to).reduce((a, b) => a + b, 0) / (to - from);
    if (Math.abs(inner - ground) < 8) return null;
    const cross = (k: number) => {
        const th = ground + k * (inner - ground);
        return col.findIndex((v) => (inner > ground ? v >= th : v <= th));
    };
    return cross(0.9) - cross(0.1);
}

async function swatchStill(page: Page): Promise<DecodedImage> {
    const swatch = page.locator("[data-generate-plate] .generate-swatch").nth(1);
    await swatch.waitFor({ timeout: 60_000 });
    // The swatches have arrived and their wet edges are rasterised.
    await page.waitForTimeout(5000);
    const b = (await swatch.boundingBox())!;
    const png = await page.screenshot({
        clip: { x: b.x - 6, y: b.y - 6, width: b.width + 12, height: b.height + 12 },
        scale: "device",
    });
    return decodePng(png);
}

for (const scheme of ["light", "dark"] as const) {
    test(`WebKit: a Generate swatch's edge is crisp at device scale (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.addInitScript((s) => {
            try {
                localStorage.setItem("vueuse-color-scheme", s);
            } catch {}
        }, scheme);
        await page.goto("/#/generate?seed=305419896", { waitUntil: "load" });
        const img = await swatchStill(page);
        expect(img.width, "a device-scale still (3x)").toBeGreaterThan(120);

        // Five columns across the middle of the swatch's top edge.
        const mid = Math.floor(img.width / 2);
        const widths = [-8, -4, 0, 4, 8].map((d) => edgeWidth(img, mid + d));
        expect(widths.every((w) => w !== null), `the paint reads against the ground (${widths})`).toBe(true);
        expect(Math.max(...(widths as number[])), `the top edge, 10 to 90 % (device px): ${widths}`).toBeLessThanOrEqual(1);
    });
}
