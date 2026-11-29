/**
 * The KaTeX engine, loaded once and shared by every formula on the page.
 *
 * X.W11.p2 (COHESION §0ge.1(ii)): the engine (vendor-katex, ~74 KB gz) and
 * its stylesheet load with their consumer, never on the boot path of `/`.
 * The stylesheet is a script-side import, so it can never be scoped (AB-1,
 * Katex.vue). `loadKatex` starts the load (a formula coming within a
 * viewport of being seen, or the guide asking for its whole layout);
 * `katexEngine` resolves once the engine is in, whoever asked, and every
 * formula renders on it then: a guide's formulas are typeset together, so
 * its length is settled before it is read, never formula by formula under
 * the reader.
 */
import type katexModule from "katex";

type Katex = typeof katexModule;

let resolveEngine: (engine: Katex) => void = () => {};
/** The engine once it is in, for a formula that typesets in its own render. */
let engineIn: Katex | null = null;
export const katexEngine: Promise<Katex> = new Promise((resolve) => {
    resolveEngine = (engine) => {
        engineIn = engine;
        resolve(engine);
    };
});

let attempt: Promise<boolean> | null = null;
export function loadKatex(): Promise<Katex> {
    attempt ??= Promise.all([import("katex"), import("katex/dist/katex.min.css")]).then(
        ([engine]) => {
            resolveEngine(engine.default);
            return true;
        },
        () => false,
    );
    return katexEngine;
}

/**
 * c60s: starts the load if nobody has, and settles once the engine is in
 * (true) or its chunk failed (false). About's worked sections wait on it so
 * their formulas typeset in their first frame; a failed chunk still lets
 * them show, unset, rather than never.
 */
export function katexSettled(): Promise<boolean> {
    void loadKatex();
    return attempt!;
}

/**
 * c19 repair (the judge on 72e75034a: a space change's longest frame). A
 * formula's markup, typeset once and kept: the same formula on a later
 * render, or one set ahead of it (About's prepare.ts, while the old space
 * fades out), costs a lookup, and a new space's road lands in the frame it
 * is drawn instead of typesetting every formula there. Null until the
 * engine is in.
 */
const typeset = new Map<string, string>();
const TYPESET_KEPT = 400;

export function typesetNow(expression: string, displayMode: boolean): string | null {
    if (!engineIn) return null;
    const key = `${displayMode ? "D" : "I"}${expression}`;
    let html = typeset.get(key);
    if (html === undefined) {
        html = engineIn.renderToString(expression, {
            displayMode,
            throwOnError: false,
            // SS8-0272 (R5): a formula KaTeX cannot parse prints its source in
            // the error colour. KaTeX's #cc0000 read 2.35:1 light / 2.03:1 dark
            // on the tinted card; the in-pane destructive ink is certified on
            // this plate (shell.css `--destructive: var(--ink-destructive)`).
            errorColor: "var(--destructive)",
            // htmlAndMathml (P2-1 / S-22): the KaTeX HTML layer renders with the
            // self-hosted KaTeX fonts (shipped via the katex.min.css import)
            // for cross-browser typeset consistency; the MathML layer remains
            // for the accessibility tree (hidden by the same stylesheet —
            // `.katex-mathml { clip; position: absolute }`). MathML-only
            // delegated glyph metrics to each browser's math engine — WebKit's
            // MathML-Core is the least mature, an S-22 (Safari-truth) risk.
            output: "htmlAndMathml",
        });
        if (typeset.size >= TYPESET_KEPT) typeset.delete(typeset.keys().next().value!);
        typeset.set(key, html);
    }
    return html;
}

/** Whether the engine is in, so a formula can typeset in its own render. */
export function katexIn(): boolean {
    return engineIn !== null;
}

/** Whether `expression` is already typeset (a lookup, no work). */
export function typesetKept(expression: string, displayMode: boolean): boolean {
    return typeset.has(`${displayMode ? "D" : "I"}${expression}`);
}
