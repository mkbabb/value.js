// SERVED MODEL: claude-opus-5-5
//
// X.P.W6.b — the semantic actions of `math.bbnf` and the numeric tokens of `tokens.bbnf`:
// each token becomes a TYPED quantity (css-values-4 §10.8's types — number, percentage, angle,
// length, and any other dimension by its unit), and a math function becomes the quantity it
// computes to. What cannot be known at parse time is carried as UNRESOLVED, with its reason:
//   context  — `var()`/`env()`, or a length relative to the font or viewport (`1em`, `2vw`):
//              known only at computed-value time;
//   keyword  — a bare ident inside a calculation: a relative colour's channel name;
//   invalid  — a type error (§10.8: `1px + 2`, `2% * 3%`, `1 / 2deg`).

import type { Actions } from "./generated/grammar";

/** `math` marks the result of a math function (a top-level calculation, css-values-4 §10.9). */
export type Quantity = Readonly<{ kind: "quantity"; type: string; value: number; math?: true }>;
/**
 * `bind`, on a `keyword` calculation only: the calculation re-evaluated once its channel keywords are bound
 * (a relative colour's origin, css-color-5 §4; X.P.W10 `.r10`). An unbound name answers INVALID.
 * `name`: a keyword standing alone, outside any calculation.
 */
export type Unresolved = Readonly<{ kind: "unresolved"; reason: "context" | "keyword" | "invalid"; name?: string; bind?: (env: Env) => Numeric }>;
export type Env = (name: string) => Quantity | undefined;
export type Numeric = Quantity | Unresolved;
export type NoneToken = Readonly<{ kind: "none" }>;

export const NONE: NoneToken = Object.freeze({ kind: "none" });
const unresolved = (reason: Unresolved["reason"]): Unresolved => Object.freeze({ kind: "unresolved", reason });
export const CONTEXT = unresolved("context");
export const KEYWORD = unresolved("keyword");
export const INVALID = unresolved("invalid");
export const quantity = (type: string, value: number): Quantity => Object.freeze({ kind: "quantity", type, value });

/** css-values-4 §6.1 (angles, canonical deg) and §6.2 (absolute lengths, canonical px). */
const ANGLE: Readonly<Record<string, (value: number) => number>> = {
    deg: (v) => v, grad: (v) => v * 0.9, rad: (v) => (v * 180) / Math.PI, turn: (v) => v * 360,
};
const ABSOLUTE_LENGTH: Readonly<Record<string, number>> = {
    px: 1, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6, in: 96, pt: 4 / 3, pc: 16,
};
/** §6.1.1–§6.1.2: the font- and viewport-relative lengths — unknown at parse time. */
const RELATIVE_LENGTH = /^(?:r?(?:em|ex|cap|ch|ic|lh)|[sld]?v(?:w|h|i|b|min|max)|cq(?:w|h|i|b|min|max))$/;

/**
 * An `angle` or `dimension` TOKEN as its typed quantity. The leaf (`tokens.bbnf`) captured the number
 * and the unit as its two groups (a `groups` action), so nothing here re-splits the text.
 */
export function tokenQuantity(digits: string, rawUnit: string): Numeric {
    const value = Number(digits);
    const unit = rawUnit.toLowerCase();
    const angle = ANGLE[unit];
    if (angle !== undefined) return quantity("angle", angle(value));
    const length = ABSOLUTE_LENGTH[unit];
    if (length !== undefined) return quantity("length", value * length);
    if (RELATIVE_LENGTH.test(unit)) return CONTEXT;
    return quantity(unit, value);
}

/**
 * The `<number>` and `<percentage>` leaves (`tokens.bbnf`) have already proved their token's shape, so
 * the type is known and the number is the token itself (`parseFloat` stops at the `%`): no re-split,
 * no unit read. A quantity is an intermediate value, never a result node: the actions read it (a
 * selector's percent, a channel, a timing number) and publish what they build from it, frozen at its
 * construction (`../result`). So the per-token quantity is a plain literal (`Readonly` by type); an
 * `Object.freeze` here costs ~83 ns a call on SpiderMonkey (X.P.W7.k2 receipt) and guards nothing a
 * caller can reach — `test/css/bbnf-frozen.test.ts` reads every published node frozen without it.
 */
const numberQuantity = (token: string): Quantity => ({ kind: "quantity", type: "number", value: Number(token) });
const percentageQuantity = (token: string): Quantity => ({ kind: "quantity", type: "percentage", value: parseFloat(token) });

/** §10.7.1's constants — `e`, `pi`, `infinity`, `-infinity`, `NaN` (ASCII case-insensitive). */
export function constantQuantity(token: string): Quantity {
    switch (token.toLowerCase()) {
        case "e": return quantity("number", Math.E);
        case "pi": return quantity("number", Math.PI);
        case "infinity": return quantity("number", Infinity);
        case "-infinity": return quantity("number", -Infinity);
        default: return quantity("number", NaN);
    }
}

/** The first unresolved operand decides: a type error outranks context, context outranks a keyword. */
function firstUnresolved(operands: readonly Numeric[]): Unresolved | null {
    const open = operands.filter((o): o is Unresolved => o.kind === "unresolved");
    if (open.length === 0) return null;
    return open.find((o) => o.reason === "invalid") ?? open.find((o) => o.reason === "context") ?? KEYWORD;
}

/** `q` under the bound keywords `env`: a keyword calculation re-evaluated, anything else as it is. */
export const bindUnder = (q: Numeric, env: Env): Numeric => (q.kind === "unresolved" && q.bind !== undefined ? q.bind(env) : q);

/**
 * A step over `operands` that holds a channel keyword: deferred, so the relative colour that binds the
 * keywords can evaluate it (`step` is re-run on the bound operands); a type error or a context operand
 * still decides at once.
 */
function deferred(operands: readonly Numeric[], step: (bound: readonly Numeric[]) => Numeric): Numeric | null {
    const open = firstUnresolved(operands);
    if (open !== KEYWORD) return null;
    return Object.freeze({ kind: "unresolved", reason: "keyword", bind: (env: Env) => step(operands.map((o) => bindUnder(o, env))) });
}

type Step = readonly [op: string, operand: Numeric];

/** `calcSum` / `calcProduct`: the first operand, then each `[operator, operand]` step (§10.8). */
export function fold(first: Numeric, steps: readonly Step[]): Numeric {
    const later = deferred([first, ...steps.map(([, o]) => o)], ([f, ...os]) => fold(f ?? first, steps.map(([op, o], i) => [op, os[i] ?? o] as const)));
    if (later !== null) return later;
    let acc: Numeric = first;
    for (const [op, operand] of steps) {
        const open = firstUnresolved([acc, operand]);
        if (open !== null) { acc = open; continue; }
        const a = acc as Quantity;
        const b = operand as Quantity;
        switch (op) {
            case "+":
            case "-":
                acc = a.type === b.type ? quantity(a.type, op === "+" ? a.value + b.value : a.value - b.value) : INVALID;
                break;
            case "*":
                acc = a.type === "number" ? quantity(b.type, a.value * b.value)
                    : b.type === "number" ? quantity(a.type, a.value * b.value)
                        : INVALID;
                break;
            default: //   "/": by a <number>, or by the dividend's own type, whose quotient is a <number> (§10.8)
                acc = b.type === "number" ? quantity(a.type, a.value / b.value)
                    : a.type === b.type ? quantity("number", a.value / b.value) : INVALID;
        }
    }
    return acc;
}

const RAD = Math.PI / 180;
/** §10.3 `mod()`: the remainder with the divisor's sign (`rem()`, with the dividend's, is `%`). */
function mod(a: number, b: number): number {
    const r = a % b;
    return r === 0 || r > 0 === b > 0 ? r : r + (Number.isFinite(b) ? b : NaN);
}
const STRATEGY: Readonly<Record<string, (x: number) => number>> = {
    nearest: Math.round, up: Math.ceil, down: Math.floor, "to-zero": Math.trunc,
};
/** §10.3 `round()`: the multiple of `step` that `strategy` picks for `a`. */
function round(strategy: string, a: number, step: number): number {
    const b = Math.abs(step);
    if (b === 0 || (b === Infinity && !Number.isFinite(a))) return NaN;
    if (b === Infinity) return (strategy === "up" && a > 0) || (strategy === "down" && a < 0) ? a * Infinity : a * 0;
    return Number.isFinite(a) ? (STRATEGY[strategy] ?? Math.round)(a / b) * b : a;
}

/**
 * The math functions (§10.2–§10.7), by name: the value over the arguments' canonical numbers, the fewest and
 * the most arguments, the result's type (absent: the arguments' own), and `over`, the arguments' type where
 * it is fixed: `number`, or `radian` for a <number> of radians or an <angle>. Arguments share one type (§10.8).
 */
type MathFunction = Readonly<{ f: (...xs: number[]) => number; least: number; most: number; type?: string; over?: "number" | "radian" }>;
const MANY = Infinity;
const trig = (f: (x: number) => number): MathFunction => ({ f, least: 1, most: 1, type: "number", over: "radian" });
const arc = (f: (x: number) => number): MathFunction => ({ f: (x) => f(x) / RAD, least: 1, most: 1, type: "angle", over: "number" });
const plain = (f: (...xs: number[]) => number, least = 1, most = least): MathFunction => ({ f, least, most, over: "number" });
const MATH: ReadonlyMap<string, MathFunction> = new Map([
    ["calc", { f: (x) => x, least: 1, most: 1 }],
    ["min", { f: Math.min, least: 1, most: MANY }],
    ["max", { f: Math.max, least: 1, most: MANY }],
    ["clamp", { f: (lo, x, hi) => Math.max(lo, Math.min(x, hi)), least: 3, most: 3 }],
    ["abs", { f: Math.abs, least: 1, most: 1 }],
    ["sign", { f: Math.sign, least: 1, most: 1, type: "number" }],
    ["mod", { f: mod, least: 2, most: 2 }],
    ["rem", { f: (a, b) => a % b, least: 2, most: 2 }],
    ["hypot", { f: Math.hypot, least: 1, most: MANY }],
    ["atan2", { f: (y, x) => Math.atan2(y, x) / RAD, least: 2, most: 2, type: "angle" }],
    ["sin", trig(Math.sin)], ["cos", trig(Math.cos)], ["tan", trig(Math.tan)],
    ["asin", arc(Math.asin)], ["acos", arc(Math.acos)], ["atan", arc(Math.atan)],
    ["sqrt", plain(Math.sqrt)], ["exp", plain(Math.exp)], ["pow", plain(Math.pow, 2)],
    ["log", plain((x, base) => (base === undefined ? Math.log(x) : Math.log(x) / Math.log(base)), 1, 2)],
] as [string, MathFunction][]);

/** One math function over its arguments: refused on its arity or types, open while an argument is. */
function evaluate({ f, least, most, type: result, over }: MathFunction, args: readonly Numeric[]): Numeric {
    if (args.length < least || args.length > most) return INVALID;
    const later = deferred(args, (bound) => evaluate({ f, least, most, over, type: result } as MathFunction, bound));
    if (later !== null) return later;
    const open = firstUnresolved(args);
    if (open !== null) return open;
    const qs = args as readonly Quantity[];
    const type = qs[0]?.type ?? "";
    if (qs.some((q) => q.type !== type) || (over !== undefined && type !== "number" && !(over === "radian" && type === "angle"))) return INVALID;
    const scale = over === "radian" && type === "angle" ? RAD : 1;
    return quantity(result ?? type, f(...qs.map((q) => q.value * scale)));
}

/** A math function's argument: a calculation, or a bare word (`round()`'s strategy, `clamp()`'s `none`). */
type MathArg = Numeric | string;

/** `calcFn`: the function's result, once its bare words are read where that function takes one. */
function mathFunction([rawName, first, rest]: readonly [string, MathArg, readonly MathArg[]]): Numeric {
    const name = rawName.toLowerCase();
    let args = [first, ...rest];
    let fn = MATH.get(name);
    if (name === "round") {
        const strategy = typeof first === "string" ? first : "nearest";
        if (strategy === "none") return INVALID;
        if (typeof first === "string") args = args.slice(1);
        const [only] = args;
        //  B may be omitted (it is 1) only when A is a <number> (§10.3).
        fn = args.length === 1 ? plain((a) => round(strategy, a, 1)) : { f: (a, b) => round(strategy, a, b), least: 2, most: 2 };
        if (only === undefined) return INVALID;
    } else if (name === "clamp" && args.length === 3) {
        //  An absent bound (§10.4): `clamp(none, x, hi)` is `min(x, hi)`, `clamp(lo, x, none)` is `max(lo, x)`.
        const bounds = [args[0] !== "none", true, args[2] !== "none"];
        if (bounds.includes(false)) fn = MATH.get(bounds[0] ? "max" : bounds[2] ? "min" : "calc");
        args = args.filter((_, i) => bounds[i]);
    }
    return fn === undefined || args.some((a) => typeof a === "string") ? INVALID : calculated(evaluate(fn, args as Numeric[]));
}

/** A math function's result, marked as a top-level calculation. */
export const calculated = (q: Numeric): Numeric => {
    if (q.kind === "quantity") return Object.freeze({ ...q, math: true as const });
    const bind = q.bind;
    return bind === undefined ? q : Object.freeze({ kind: "unresolved", reason: q.reason, bind: (env: Env) => calculated(bind(env)) });
};

/**
 * `tokens.bbnf`'s numeric tokens and `math.bbnf`'s calculations, as typed quantities. Each action
 * receives its rule's value where the grammar puts it (positional sequences: an unmatched optional
 * keeps its `undefined` slot).
 */
export const mathActions = {
    number: { kind: "map", fn: numberQuantity },
    percentage: { kind: "map", fn: percentageQuantity },
    angle: { kind: "groups", fn: tokenQuantity },
    channel: { kind: "groups", fn: (digits: string, unit: string): Numeric =>
        unit === "" ? numberQuantity(digits) : unit === "%" ? percentageQuantity(digits) : tokenQuantity(digits, unit) },
    dimension: { kind: "groups", fn: tokenQuantity },
    none: { kind: "map", fn: (): NoneToken => NONE },
    //  `sibling-index()` / `sibling-count()` (css-values-5 §8) read here too: a number the element decides.
    calcConstant: { kind: "map", fn: (token: string): Numeric => (/^s/i.test(token) ? CONTEXT : constantQuantity(token)) },
    //  A channel keyword (css-color-5 §4) is bound by its relative colour; any other name stays INVALID there.
    calcKeyword: { kind: "text", fn: (token: string): Numeric => {
        const name = token.toLowerCase();
        return Object.freeze({ kind: "unresolved", reason: "keyword", name, bind: (env: Env) => env(name) ?? INVALID });
    } },
    varFn: { kind: "text", fn: (): Numeric => CONTEXT },
    calcFn: { kind: "map", fn: mathFunction },
    calcWord: { kind: "map", fn: (word: string) => word.toLowerCase() },
    calcAddOp: { kind: "groups", fn: (op: string) => op },
    calcMulOp: { kind: "groups", fn: (op: string) => op },
    calcSum: { kind: "map", fn: ([first, steps]: readonly [Numeric, readonly Step[]]) => fold(first, steps) },
    calcProduct: { kind: "map", fn: ([first, steps]: readonly [Numeric, readonly Step[]]) => fold(first, steps) },
} as const satisfies Partial<Actions>;
