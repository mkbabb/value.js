import type { DocModule } from "./types";

/**
 * c19 repair: a guide's compiled module, kept once loaded. About fetches the
 * next space's guide while the old body fades out (`preloadDoc`), and the
 * guide then mounts with its text in the frame the new space is drawn: one
 * layout of the card for the change, where it was laid out again a few
 * frames later, under the fade in, for the text after a skeleton.
 */
const loaded = new WeakMap<DocModule, Awaited<ReturnType<DocModule>>>();

export function loadedDoc(module: DocModule): Awaited<ReturnType<DocModule>> | undefined {
    return loaded.get(module);
}

export async function loadDoc(module: DocModule): Promise<Awaited<ReturnType<DocModule>>> {
    const kept = loaded.get(module);
    if (kept) return kept;
    const doc = await module();
    loaded.set(module, doc);
    return doc;
}

/**
 * Start loading a guide now; a failure is the guide's own to show when it
 * mounts. Settles when the guide is in (or has failed).
 */
export function preloadDoc(module: DocModule): Promise<void> {
    return loadDoc(module).then(
        () => undefined,
        () => undefined,
    );
}
