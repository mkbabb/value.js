/**
 * c19 repair: the code blocks' highlighting, kept per block. A block printed
 * once (the space's code for a colour) is a lookup the next time, and a new
 * space's blocks are highlighted ahead of the frame that draws them
 * (prepare.ts), so that frame does not run highlight.js.
 */
import hljs from "highlight.js/lib/core";
import javascript from "highlight.js/lib/languages/javascript";
import css from "highlight.js/lib/languages/css";

hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("css", css);

const kept = new Map<string, string>();
const KEPT = 96;

export function highlight(code: string, lang: "javascript" | "css"): string {
    const key = `${lang}\n${code}`;
    let html = kept.get(key);
    if (html === undefined) {
        try {
            html = hljs.highlight(code, { language: lang }).value;
        } catch {
            html = code.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
        }
        if (kept.size >= KEPT) kept.delete(kept.keys().next().value!);
        kept.set(key, html);
    }
    return html;
}
