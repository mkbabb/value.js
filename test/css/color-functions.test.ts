// `parseCssColor` over what css-color-5 and css-values-4 §10 let a colour hold: `contrast-color()`, every
// math function in a channel, and a relative colour's missing components. The Web Platform Tests hold the
// same ground (`bench/wpt-conformance/`); these are the edges they leave.

import { describe, expect, it } from "vitest";

import { parseCssColor, parseCssScalar, parseTimingFunction, serializeCssColor } from "../../src/css/index";

const color = (source: string) => {
    const parsed = parseCssColor(source);
    if (!parsed.ok) return parsed.diagnostics[0].code;
    const text = serializeCssColor(parsed.value);
    return text.ok ? text.value : text.error.code;
};

describe("contrast-color() (css-color-5 §7)", () => {
    it.each([
        ["contrast-color(white)", "rgb(0 0 0)"],
        ["contrast-color(navy)", "rgb(255 255 255)"],
        // The crossing: white and black contrast equally with a luminance of √0.0525 − 0.05 (0.1791).
        ["contrast-color(#757575)", "rgb(255 255 255)"],
        ["contrast-color(#767676)", "rgb(0 0 0)"],
        ["contrast-color(rgb(0 0 0 / 0))", "rgb(255 255 255)"],
        ["contrast-color(currentcolor)", "color_context_required"],
        ["contrast-color()", "css_syntax"],
        ["contrast-color(red, blue)", "css_syntax"],
    ])("%j → %j", (source, expected) => expect(color(source)).toBe(expected));

    it("is a colour in a scalar position", () =>
        expect(parseCssScalar("contrast-color(white)")).toMatchObject({ ok: true, value: { payload: { type: "color" } } }));
});

describe("math functions in a channel (css-values-4 §10.2–§10.7)", () => {
    it.each([
        ["rgb(round(up, 1.2) round(2.5) round(down, 7, 5))", "rgb(2 3 5)"],
        ["rgb(round(to-zero, 9.9) round(nearest, 12, 5) round(-7, infinity))", "rgb(9 10 0)"],
        ["rgb(mod(-1, 5) rem(8, 5) mod(7, 5))", "rgb(4 3 2)"],
        ["rgb(pow(2, 5) sqrt(81) hypot(3, 4))", "rgb(32 9 5)"],
        ["rgb(log(8, 2) exp(0) calc(log(e) * 10))", "rgb(3 1 10)"],
        ["rgb(clamp(none, 300, 200) clamp(5, 1, none) clamp(none, 7, none))", "rgb(200 5 7)"],
        ["hsl(atan2(1, 1) 100% 50%)", "hsl(45deg 100% 50%)"],
        ["hsl(calc(asin(sin(30deg)) * 2) 100% 50%)", "hsl(60deg 100% 50%)"],
        ["rgb(calc(96px / 1in) calc(180deg / 1turn * 10) 0)", "rgb(1 5 0)"],
        ["rgb(round(5, 0) 0 0)", "rgb(0 0 0)"], // NaN, censored to the range's floor (§10.9)
        ["rgb(sin(1em / 1px) 0 0)", "color_context_required"],
    ])("%j → %j", (source, expected) => expect(color(source)).toBe(expected));

    it.each([
        "rgb(calc(1, 2) 0 0)", "rgb(pow(2) 0 0)", "rgb(clamp(1, 2) 0 0)", "rgb(round(up) 0 0)", "rgb(round(none, 2) 0 0)", "rgb(round(1.2, up) 0 0)",
        "rgb(min(up, 2) 0 0)", "rgb(max(none, 2) 0 0)", "rgb(sqrt(4%) 0 0)", "rgb(sin(50%) 0 0)", "rgb(hypot(1, 2%) 0 0)", "rgb(atan2(1, 1) 0 0)", "rgb(calc(1px * 1px) 0 0)",
    ])("%j is refused", (source) => expect(color(source)).toBe("css_syntax"));
});

describe("a relative colour carries its origin's missing components (css-color-5 §4.2, css-color-4 §13.2)", () => {
    it.each([
        ["lch(from lch(50 none 30) l c h)", "lch(50% none 30deg)"],
        ["oklch(from hsl(none 3% 50%) l c h)", /^oklch\(.* none\)$/],
        ["rgb(from rgb(none 51 102 / none) r g b)", "rgb(none 51 102 / none)"],
        ["rgb(from rgb(none 51 102) g r b)", "rgb(51 none 102)"],
        ["rgb(from rgb(none 51 102) calc(r + 10) g b)", "rgb(10 51 102)"],
        ["rgb(from rgb(1 2 3 / none) r g b / calc(alpha + 0.5))", "rgb(1 2 3 / 50%)"],
    ])("%j", (source, expected) => expect(color(source)).toMatch(expected instanceof RegExp ? expected : new RegExp(`^${expected.replace(/[()]/g, "\\$&")}$`)));

    it.each(["rgb(from red srgb r g b)", "color(from red r g b)", "color(from red srgb x y z)"])("%j is refused", (source) =>
        expect(color(source)).toBe("css_syntax"));
});

describe("a comment stands wherever whitespace may (css-syntax-3 §4.3.2)", () => {
    it.each([
        ["rgb(/* red */ 255 0 0)", "rgb(255 0 0)"],
        ["rgb(calc(/**/ 1 /* a */ + /* b */ 2) 2 3)", "rgb(3 2 3)"],
        ["rgb(calc( 8 /**/ - /**/ ( /**/ 2 ) ) 2 3)", "rgb(6 2 3)"],
        ["rgb(calc(4/**/*/**/2) calc(4 /**/ / /**/ 2) 3)", "rgb(8 2 3)"],
        ["rgb(round(up /**/, 1.5) 2 3)", "rgb(2 2 3)"],
        ["color(/**/ srgb 1 1 1)", "rgb(255 255 255)"],
        ["rgb(/**/ from red r g b)", "rgb(255 0 0)"],
        ["color-mix(/**/ in /**/ srgb, white, white)", "rgb(255 255 255)"],
        ["light-dark(/**/ red, blue)", "color_context_required"],
        ["rgb(var(/**/ --a) 1 1)", "color_context_required"],
        // It is not whitespace, which `+` and `-` need on both sides (css-values-4 §10.1), and it joins nothing.
        ["rgb(calc(1/**/+/**/2) 2 3)", "css_syntax"],
        ["rgb(1/***/10 /* a */ 2)", "rgb(1 10 2)"],
        ["lch(10 20 20deg / 1/***/10 /* a */)", "css_syntax"],
    ])("%j → %j", (source, expected) => expect(color(source)).toBe(expected));

    it("in an easing", () => expect(parseTimingFunction("steps(/* two */ 2)").ok && parseTimingFunction("cubic-bezier(/**/0, 0, 1, 1)").ok).toBe(true));
});

describe("the legacy comma form (css-color-4 §5.1, §7) stays rgb()'s and hsl()'s alone", () => {
    it.each(["lab(50, 10, 10)", "hwb(120, 10%, 10%)", "rgb(none, 1, 2)", "rgb(1, 2, 3 / 0.5)", "rgb(1, 2%, 3)", "hsl(120, 50, 50)", "hsl(120, 50%, none)", "rgb(1, 2, 3, none)", "rgb(var(--r), 2%, 3)", "rgb(1deg, 2, 3)"])(
        "%j is refused",
        (source) => expect(color(source)).toBe("css_syntax"),
    );
    it.each([["rgba(10%, 20%, 30%, 50%)", "rgb(25.5 51 76.5 / 50%)"], ["hsla(0.5turn, 50%, 50%, 0.5)", "hsl(180deg 50% 50% / 50%)"], ["rgb(var(--r), 2, 3)", "color_context_required"]])(
        "%j → %j",
        (source, expected) => expect(color(source)).toBe(expected),
    );
});
