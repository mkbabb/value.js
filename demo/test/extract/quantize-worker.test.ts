/**
 * The quantize worker decodes a picture once and answers every later change of
 * the options from the pixels it kept. The decoder is the one stub: jsdom has
 * no `createImageBitmap` and no `OffscreenCanvas`.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { QuantizeWorkerRequest, QuantizeWorkerResponse } from "../../workbenches/extract/quantize-worker";

/** Two reds and two blues. */
const PIXELS = [255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255];
let decodes = 0;
let answers: QuantizeWorkerResponse[] = [];

beforeEach(async () => {
    vi.resetModules();
    decodes = 0;
    answers = [];
    vi.stubGlobal("postMessage", (r: QuantizeWorkerResponse) => void answers.push(r));
    vi.stubGlobal("createImageBitmap", async (file: Blob) => {
        decodes++;
        if (file.type !== "image/png") throw new DOMException("no", "InvalidStateError");
        return { width: 2, height: 2, close() {} };
    });
    vi.stubGlobal("OffscreenCanvas", class {
        getContext() {
            return { drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(PIXELS) }) };
        }
    });
    await import("../../workbenches/extract/quantize-worker");
});
afterEach(() => {
    self.onmessage = null;
    vi.unstubAllGlobals();
});

const ask = (data: QuantizeWorkerRequest) =>
    (self.onmessage as unknown as (e: { data: QuantizeWorkerRequest }) => Promise<void>)({ data });
const png = () => new Blob([new Uint8Array(3)], { type: "image/png" });

it("one decode serves every option; each answer is its own", async () => {
    await ask({ id: 1, file: png(), options: { k: 2 } });
    await ask({ id: 2, options: { k: 1 } });
    await ask({ id: 3, options: { k: 2 } });
    expect(decodes).toBe(1);
    expect(answers.map((a) => (a.type === "result" ? a.palette.length : a.error))).toEqual([2, 1, 2]);
    expect(answers[2]).toEqual({ ...answers[0], id: 3 });
});

it("a new picture replaces the old, and an unreadable one says so", async () => {
    await ask({ id: 1, file: png() });
    await ask({ id: 2, file: new Blob(["x"], { type: "text/plain" }) });
    await ask({ id: 3, options: { k: 1 } });
    expect(decodes).toBe(2);
    expect(answers.map((a) => (a.type === "error" ? a.error : a.type))).toEqual(["result", "decode", "decode"]);
});

it("only the latest of the requests that wait on one decode is answered", async () => {
    await Promise.all([ask({ id: 1, file: png() }), ask({ id: 2 }), ask({ id: 3 })]);
    expect(answers.map((a) => a.id)).toEqual([3]);
});
