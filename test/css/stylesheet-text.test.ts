// A sheet as people write it: comments with an apostrophe, a brace or a `;` in them, an at-keyword followed
// by a newline or a `(`, `! important`; and a serialized list that leaves its strings alone. The grammar
// decides each boundary (`src/css/grammar/stylesheet.bbnf`), as css-syntax-3 draws it.

import { describe, expect, it } from "vitest";

import { collectKeyframes, collectStyleRules, parseCssValue, parseStylesheet, serializeCssValue } from "../../src/css/index";

const sheet = (source: string) => {
    const parsed = parseStylesheet(source);
    if (!parsed.ok) throw new Error(`refused: ${source} (${parsed.diagnostics[0].expected.join(", ")})`);
    return parsed.value;
};
/** The first rule's declarations as `name: value` text, `!` marking an important one. */
const declarations = (source: string) => (collectStyleRules(sheet(source))[0]?.rule.declarations ?? []).map(({ name, value, important }) => {
    const text = serializeCssValue(value);
    return `${name}: ${text.ok ? text.value : "?"}${important ? " !" : ""}`;
});

describe("a comment stands for nothing (css-syntax-3 §4.3.2)", () => {
    it.each([
        ["an apostrophe", "a { /* it's the rail's width */ width: 1px; height: 2px }"],
        ["a brace", "a { /* } */ width: 1px; height: 2px /* { */ }"],
        ["a semicolon", "a { width: 1px /* ; */; /* a; b */ height: 2px; }"],
        ["one before the colon", "a { width/**/: 1px; height /* h */ : 2px }"],
        ["one before the block", "a /* don't { */ { width: 1px; height: 2px }"],
        ["one after the last declaration", "a { width: 1px; height: 2px; /* that's all */ }"],
    ])("%s", (_, source) => expect(declarations(source)).toEqual(["width: 1px", "height: 2px"]));

    it("a slash that opens no comment stays in its value", () =>
        expect(declarations("a { font: 12px / 1.5 serif; background: url(http://a.b/c;d.png) }")).toEqual(["font: 12px / 1.5 serif", "background: url(http://a.b/c;d.png)"]));

    it("an unclosed comment is refused", () => expect(parseStylesheet("a { width: 1px } /* open").ok).toBe(false));
});

describe("an at-keyword ends where its identifier does (css-syntax-3 §4.3.1)", () => {
    it.each(["@keyframes\nspin { to { opacity: 0 } }", "@keyframes\tspin{to{opacity:0}}", "@KEYFRAMES /* the wheel's */ spin { to { opacity: 0 } }"])(
        "%j is a keyframes rule",
        (source) => expect(collectKeyframes(sheet(source)).map((found) => found.rule.name)).toEqual(["spin"]),
    );

    it.each([
        ["@media(min-width:1px){a{width:1px}}", "media", "(min-width:1px)"],
        ["@media\n  screen { a { width: 1px } }", "media", "screen"],
        ["@supports (display: grid) { a { width: 1px } }", "supports", "(display: grid)"],
    ])("%j is @%s with its condition", (source, atName, prelude) =>
        expect(sheet(source)).toMatchObject([{ kind: "unknown", atName, prelude }]));

    it("a longer keyword is not a shorter one", () =>
        expect(sheet("@scoped (a) { b { width: 1px } }")).toMatchObject([{ kind: "unknown", atName: "scoped" }]));
});

it("`! important` takes whitespace after the `!` (css-syntax-3 §5.4.6)", () =>
    expect(declarations("a { width: 1px ! important; height: 2px!important }")).toEqual(["width: 1px !", "height: 2px !"]));

describe("a serialized value keeps the text of its strings", () => {
    it.each([
        '"a  :b" c',
        'a "p ; q"',
        'if(style(--label: "x  : y"): "on ; off"; else: "off")',
        '[a b] 1fr [c]',
    ])("%j reads back as itself", (source) => {
        const parsed = parseCssValue(source);
        expect(parsed.ok && serializeCssValue(parsed.value)).toEqual({ ok: true, value: source });
    });

    it("line names are single-spaced, their comments dropped", () => {
        const parsed = parseCssValue("[ a/* the rail's */b ] 1fr []");
        expect(parsed.ok && serializeCssValue(parsed.value)).toEqual({ ok: true, value: "[a b] 1fr []" });
    });
});
