/**
 * Web Worker for image quantization: the whole of it, the decode included.
 *
 * A picture is decoded once and its pixels stay here for every later change of
 * the Colors and Vividness sliders. The page decoded the original file at full
 * size and read every pixel back on its own thread for each change (48 MB for
 * a 12-megapixel picture), which showed as a hitch per slider step.
 *
 * X-W7 Repair 1 (XW-34 · EC-36): both directions of the seam are typed — the
 * request carries an `id` the response echoes, so the caller settles exactly
 * the job that answered; the failure is a closed union the caller turns into
 * words, never a raw library code or `String(err)` rendered verbatim.
 */

import { quantizePixels } from "@mkbabb/value.js/quantize";
import type { QuantizeIssue, QuantizeOptions, QuantizedColor } from "@mkbabb/value.js/quantize";

export interface QuantizeWorkerRequest {
    id: number;
    /** The picture, sent with the first request about it; later ones reuse its pixels. */
    file?: Blob;
    options?: Partial<QuantizeOptions>;
}

/** Every way a quantize job can fail: the library's codes, an undecodable file, or the worker itself. */
export type QuantizeFailure = QuantizeIssue["code"] | "decode" | "worker";

export type QuantizeWorkerResponse =
    | { id: number; type: "result"; palette: readonly QuantizedColor[] }
    | { id: number; type: "error"; error: QuantizeFailure };

interface Picture {
    pixels: Uint8ClampedArray;
    width: number;
    height: number;
}

/** Decode a picture to its pixels; null when it is not one. */
async function decode(file: Blob): Promise<Picture | null> {
    let bitmap: ImageBitmap;
    try {
        bitmap = await createImageBitmap(file);
    } catch {
        // `createImageBitmap` rejects (InvalidStateError) on an undecodable
        // file; that is the "decode" outcome, carried as a value.
        return null;
    }
    const { width, height } = bitmap;
    const ctx = new OffscreenCanvas(width, height).getContext("2d");
    ctx?.drawImage(bitmap, 0, 0);
    bitmap.close();
    if (!ctx) return null;
    return { pixels: ctx.getImageData(0, 0, width, height).data, width, height };
}

/** The current picture, decoded once. */
let picture: Promise<Picture | null> = Promise.resolve(null);
let latest = 0;

self.onmessage = async (e: MessageEvent<QuantizeWorkerRequest>) => {
    const { id, file, options } = e.data;
    const post = (response: QuantizeWorkerResponse) =>
        (self as unknown as Worker).postMessage(response);
    latest = id;
    if (file) picture = decode(file);
    try {
        const held = await picture;
        // A later request came in while the picture was decoding; the caller
        // has already settled this one.
        if (id !== latest) return;
        if (!held) {
            post({ id, type: "error", error: "decode" });
            return;
        }
        const result = quantizePixels(held.pixels, held.width, held.height, options);
        post(
            result.ok
                ? { id, type: "result", palette: result.value }
                : { id, type: "error", error: result.error.code },
        );
    } catch {
        // A throw inside the library is reported as the worker's failure —
        // the caller renders it in words and the job settles.
        post({ id, type: "error", error: "worker" });
    }
};
