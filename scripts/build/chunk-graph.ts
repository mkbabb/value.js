import type { Rollup } from "vite";

type Bundle = Rollup.OutputBundle;

/** The chunk that holds `module` (an absolute id, query ignored). */
export function chunkOf(bundle: Bundle, module: string): Rollup.OutputChunk | undefined {
    return Object.values(bundle).find(
        (output): output is Rollup.OutputChunk =>
            output.type === "chunk" &&
            output.moduleIds.some((id) => id.split("?")[0] === module),
    );
}

/** `chunk` and every chunk it imports statically, however far. */
export function staticGraph(bundle: Bundle, chunk: Rollup.OutputChunk): Rollup.OutputChunk[] {
    const seen = new Set<Rollup.OutputChunk>([chunk]);
    for (const each of seen)
        for (const file of each.imports) {
            const next = bundle[file];
            if (next?.type === "chunk") seen.add(next);
        }
    return [...seen];
}

/**
 * The files a dynamic import of `entries` fetches beyond what the document's
 * own entry has already asked for: scripts and sheets, each once.
 */
export function lazyFiles(
    bundle: Bundle,
    entries: readonly Rollup.OutputChunk[],
    documentEntry: Rollup.OutputChunk,
): string[] {
    const files = (chunks: readonly Rollup.OutputChunk[]) =>
        chunks.flatMap((chunk) => [
            chunk.fileName,
            ...(chunk.viteMetadata?.importedCss ?? []),
        ]);
    const held = new Set(files(staticGraph(bundle, documentEntry)));
    return [
        ...new Set(files(entries.flatMap((entry) => staticGraph(bundle, entry)))),
    ].filter((file) => !held.has(file));
}

/** The document's own entry chunk. */
export function documentEntry(bundle: Bundle): Rollup.OutputChunk {
    const entry = Object.values(bundle).find(
        (output): output is Rollup.OutputChunk => output.type === "chunk" && output.isEntry,
    );
    if (entry === undefined) throw new Error("[chunk-graph] the build has no entry chunk");
    return entry;
}

/** The preload tag of one built file, as Vite writes its own. */
export function preloadTag(file: string, base: string): string {
    return file.endsWith(".css")
        ? `<link rel="preload" as="style" crossorigin href="${base}${file}">`
        : `<link rel="modulepreload" crossorigin href="${base}${file}">`;
}
