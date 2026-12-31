/**
 * The response headers of the embed's files, read off `public/_headers` with
 * the host's own rules: every matching block applies in order, `! Name`
 * detaches a header, and a name set twice is joined with a comma.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const text = readFileSync(
    path.resolve(import.meta.dirname, "../../app/public/_headers"),
    "utf8",
);

function headersFor(url: string): Map<string, string> {
    const headers = new Map<string, string>();
    let applies = false;
    for (const line of text.split("\n")) {
        if (/^\s*(#|$)/.test(line)) continue;
        if (!/^\s/.test(line)) {
            const pattern = line.trim().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace("*", ".*");
            applies = new RegExp(`^${pattern}$`).test(url);
            continue;
        }
        if (!applies) continue;
        const rule = line.trim();
        if (rule.startsWith("!")) {
            headers.delete(rule.slice(1).trim().toLowerCase());
            continue;
        }
        const at = rule.indexOf(":");
        const name = rule.slice(0, at).toLowerCase();
        const value = rule.slice(at + 1).trim();
        headers.set(name, headers.has(name) ? `${headers.get(name)}, ${value}` : value);
    }
    return headers;
}

const YEAR = "public, max-age=31536000, immutable";

describe("the embed's headers", () => {
    it("its hashed files may be compressed, and are kept for a year", () => {
        for (const file of ["index-abc123.js", "index-abc123.css", "HeroBlob-abc123.js"])
            expect(headersFor(`/embed/assets/${file}`).get("cache-control")).toBe(YEAR);
    });

    it("its document is still served untouched, to its one host", () => {
        const headers = headersFor("/embed/");
        expect(headers.get("cache-control")).toBe(
            "public, max-age=0, must-revalidate, no-transform",
        );
        expect(headers.get("content-security-policy")).toContain(
            "frame-ancestors https://daraksha.babb.dev",
        );
        expect(headers.has("x-frame-options")).toBe(false);
    });

    it("the app's own files are as they were", () => {
        expect(headersFor("/assets/index-abc123.js").get("cache-control")).toBe(YEAR);
        expect(headersFor("/").get("x-frame-options")).toBe("DENY");
    });
});
