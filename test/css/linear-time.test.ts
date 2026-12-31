// @vitest-environment node
// The parser is linear on input that does not parse. A leaf that could end a comment in two places, or a name
// read once by its own production and again as a generic call, tries 2^n readings of n comments or n open
// parentheses: 28 of them took seconds. Each source here runs in a worker that is stopped at a deadline, since a
// hung synchronous parse cannot be timed out from its own thread. 60 repeats is linear work or none that ends.

import { build } from "esbuild";
import { Worker } from "node:worker_threads";
import { beforeAll, describe, expect, it } from "vitest";

const N = 60;
const DEADLINE = 5_000;
let bundle: string;

beforeAll(async () => {
    const out = await build({
        stdin: {
            contents: `import * as css from "./src/css/index"; import { workerData, parentPort } from "node:worker_threads";
                for (const [entry, source] of workerData) { parentPort.postMessage({ source }); parentPort.postMessage({ ok: css[entry](source).ok }); }`,
            resolveDir: process.cwd(), loader: "ts",
        },
        bundle: true, platform: "node", format: "cjs", write: false,
    });
    bundle = out.outputFiles[0]!.text;
});

/** Parses each source in turn: whether each was accepted, or the first the deadline cut off. */
const parse = (cases: readonly (readonly [string, string])[]) => new Promise<readonly boolean[]>((resolve, reject) => {
    const worker = new Worker(bundle, { eval: true, workerData: cases });
    const accepted: boolean[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    worker.on("message", (message: { source?: string; ok?: boolean }) => {
        clearTimeout(timer);
        if (message.ok !== undefined) accepted.push(message.ok);
        if (message.source !== undefined) {
            timer = setTimeout(() => {
                void worker.terminate();
                reject(new Error(`no answer in ${DEADLINE} ms: ${message.source}`));
            }, DEADLINE);
        }
    });
    worker.on("error", reject);
    worker.on("exit", () => { clearTimeout(timer); resolve(accepted); });
});

describe.each(["/**/", "/* x */ ", " /***/", "/*/*/", "/* / */"])("a run of %j", (comment) => {
    const run = comment.repeat(N);
    it.each([
        ["a declaration with no colon", "parseStylesheet", [`a{b${run}}`, `a{b${run}c}`, `a{color red ${run}; width:1px}`]],
        ["a flag that is not `!important`", "parseStylesheet", [`a{b:c !${run}x}`, `a{b:c !important${run}x}`]],
        ["a unicode range", "parseCssValue", [`U${run}+@`, `U+1?${run}?x`, `U+${run}`, `U+1-${run}`]],
        ["a value no separator or bracket ends", "parseCssValue", [`a${run}@,`, `f(a${run}`, `calc((1px${run}`, `var(--a,${run}`, `if(a:b;${run}`, `[a${run}`]],
        ["a colour", "parseCssColor", [`rgb(1${run}@ 1 1)`, `rgb(1,1${run}@`, `rgb(1 1 1${run}@`, `rgb(from red r g b${run}@`, `color-mix(in lab,red${run}@`, `light-dark(red${run}@`]],
        ["an easing", "parseTimingFunction", [`steps(1${run}@`, `linear(0${run}@`, `cubic-bezier(0${run}@`]],
    ] as const)("%s", async (_, entry, sources) =>
        expect(await parse(sources.map((source) => [entry, source] as const))).toEqual(sources.map(() => false)), 40_000);

    it("the same run is read where it may stand", async () =>
        expect(await parse([
            ["parseStylesheet", `a{${run}b${run}:${run}c${run}!${run}important${run};${run}}`],
            ["parseCssValue", `U${run}+${run}1${run}-${run}2${run} f(${run}a${run},${run}b${run})`],
            ["parseCssColor", `rgb(1${run} 2 3${run}/${run}1${run})`],
        ])).toEqual([true, true, true]), 40_000);
});

describe("functions opened and not closed", () => {
    it.each(["calc(", "max(1px,", "var(", "var(--a,", "env(a,", "if(", "if(a:", "color-mix(in lab,", "f(", "calc(("])("%s", async (open) =>
        expect(await parse(["", "1", "1)", "@"].map((tail) => ["parseCssValue", open.repeat(N) + tail] as const))).toEqual([false, false, false, false]), 40_000);
});
