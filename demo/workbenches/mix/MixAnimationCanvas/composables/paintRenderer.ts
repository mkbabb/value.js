/**
 * The paint's one small WebGL2 program (FIFTY-THIRD L). One full-canvas
 * triangle, one fragment program: per pixel it reads the blobs' outline field
 * (each source's group alone, plus the pool body, so neighbouring chips never
 * bridge), anti-aliases the edge on the field's own screen derivative, turns
 * the point by the fold to find which paint it belongs to, carries that paint
 * toward the mix in OKLab and writes premultiplied sRGB. Flat paint: no
 * highlight, no shading.
 *
 * The program is built BEFORE the press (judge B1: building the context and
 * linking the program at the press cost the press a 40 to 60 ms task at 4x
 * CPU, over the 100 ms answer band). `useMixingAnimation` makes the renderer
 * when the pane is idle and keeps it while the pane lives: the link runs off
 * the page's thread where the engine offers `KHR_parallel_shader_compile`, and
 * `complete()` reads the result only once `pending()` says it is ready. The
 * stage (the paints and the mix) is set per narration, and the drawing buffer
 * is sized per narration and given back after it (the canvas is parked at
 * 0 x 0, off the document). `dispose` deletes the program and buffer and loses
 * the context, when the pane is deactivated or unmounted.
 */

import type { PaintFrame, PaintStage } from "./paintStage";
import { FOLD_FALLOFF, MAX_BALLS, MAX_SOURCES, OUTLINE_SAMPLES, REACH, frameBounds } from "./paintStage";

export interface PaintRenderer {
    /** True while the engine is still linking the program off the page's thread. */
    pending(): boolean;
    /** Finish the build (waits for the link if it is still running); false if it failed. */
    complete(): boolean;
    /** The narration's paints and each chip's outline, at the press. */
    setStage(stage: PaintStage): void;
    /** The mix, once it has landed: its colour and the outline of the dot it pours into. */
    setLanding(stage: PaintStage): void;
    /** Draw one frame; `width`/`height` are the canvas's CSS size. */
    draw(frame: PaintFrame, width: number, height: number, dpr: number): void;
    /** The engine took the context back (a GPU reset): make a new renderer. */
    lost(): boolean;
    dispose(): void;
}

const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAGMENT = `#version 300 es
precision highp float;
#define MAX_BALLS ${MAX_BALLS}
#define MAX_SOURCES ${MAX_SOURCES}
#define OUTLINE_N ${OUTLINE_SAMPLES}
// x, y, r (css px), then the blob's kind: -1 the pool body; g a drop (or its
// tail, or a palette's pigment) of source g; g + MAX_SOURCES the paint on
// source g's chip, on the chip's outline. A source blob carries its own paint.
uniform vec4 uBalls[MAX_BALLS];
uniform int uCount;
uniform vec3 uLab[MAX_SOURCES];
uniform vec3 uResult;
uniform vec3 uPool;               // x, y, fold radius
uniform float uSwirl;
uniform float uMix;
uniform float uAlpha;
uniform float uDpr;
uniform float uHeight;            // device px
// The outlines, OUTLINE_N radii each over the round radius, four to a vec4:
// first the result dot's, then each source chip's (all 1 where there is none).
uniform vec4 uOutlines[(MAX_SOURCES + 1) * OUTLINE_N / 4];
uniform float uShape;             // 0 a round pool body, 1 the dot's own outline
out vec4 outColor;

const float REACH = ${REACH.toFixed(4)};
const float FOLD_FALLOFF = ${FOLD_FALLOFF.toFixed(4)};
const float ISO = ${((1 - 1 / (REACH * REACH)) ** 2).toFixed(6)};

vec3 oklabToLinear(vec3 c) {
    float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
    float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
    float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
    l = l * l * l; m = m * m * m; s = s * s * s;
    return vec3(
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
}

float outlineAt(int slot, int i) {
    int j = slot * OUTLINE_N + i;
    return uOutlines[j / 4][j % 4];
}

// The radius of outline slot along e (over the round radius), between samples.
float outlineScale(int slot, vec2 e) {
    float u = (atan(e.y, e.x) + 3.14159265) / 6.28318531 * float(OUTLINE_N);
    int i = int(floor(u));
    float k = u - float(i);
    int i0 = (i % OUTLINE_N + OUTLINE_N) % OUTLINE_N;
    int i1 = (i0 + 1) % OUTLINE_N;
    return mix(outlineAt(slot, i0), outlineAt(slot, i1), k);
}

// The pool body's reach along e: round, or (by uShape) the dot's outline.
float bodyScale(vec2 e) {
    if (uShape <= 0.0) return 1.0;
    return mix(1.0, outlineScale(0, e), uShape);
}

vec3 encode(vec3 x) {
    x = clamp(x, 0.0, 1.0);
    vec3 lo = 12.92 * x;
    vec3 hi = 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), x));
}

void main() {
    vec2 p = vec2(gl_FragCoord.x, uHeight - gl_FragCoord.y) / uDpr;

    // The fold turns the point about the pool: most at the centre, none at its edge.
    vec2 d = p - uPool.xy;
    float theta = uSwirl * exp(-dot(d, d) / (uPool.z * uPool.z * FOLD_FALLOFF));
    float cs = cos(theta);
    float sn = sin(theta);
    vec2 q = uPool.xy + vec2(cs * d.x - sn * d.y, sn * d.x + cs * d.y);

    float body = 0.0;
    float groups[MAX_SOURCES];
    for (int g = 0; g < MAX_SOURCES; g++) groups[g] = 0.0;
    vec3 acc = vec3(0.0);
    float wsum = 0.0;
    for (int i = 0; i < MAX_BALLS; i++) {
        if (i >= uCount) break;
        vec4 b = uBalls[i];
        vec2 e = p - b.xy;
        int kind = int(floor(b.w + 0.5));
        bool anchor = kind >= MAX_SOURCES;
        int grp = anchor ? kind - MAX_SOURCES : kind;
        float R = b.z * REACH * (grp < 0 ? bodyScale(e) : anchor ? outlineScale(grp + 1, e) : 1.0);
        float k = max(0.0, 1.0 - dot(e, e) / (R * R));
        k = k * k / ISO;
        if (grp < 0) {
            body += k;
        } else {
            groups[grp] += k;
            vec2 eq = q - b.xy;
            float w = b.z * b.z / (dot(eq, eq) + 1.0);
            w = w * w * w;
            acc += w * uLab[grp];
            wsum += w;
        }
    }
    float strongest = 0.0;
    for (int g = 0; g < MAX_SOURCES; g++) strongest = max(strongest, groups[g]);
    float field = body + strongest;

    float aa = max(fwidth(field), 1e-4);
    float a = smoothstep(1.0 - aa, 1.0 + aa, field) * uAlpha;
    if (a <= 0.0) discard;

    vec3 lab = wsum > 0.0 ? acc / wsum : uResult;
    lab = mix(lab, uResult, uMix);
    outColor = vec4(encode(oklabToLinear(lab)) * a, a);
}
`;

/**
 * The renderer on `canvas`, or null when the engine gives no WebGL2 context.
 * The program's link starts here and is read in `complete()`: where the
 * engine links off the page's thread, `pending()` says when reading it would
 * no longer wait. A program that does not build makes `complete()` false (the
 * caller then settles at once: the result inks in with its fade).
 */
export function createPaintRenderer(canvas: HTMLCanvasElement): PaintRenderer | null {
    const gl = canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: "low-power",
    });
    if (!gl) return null;
    const parallel = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;

    const program = gl.createProgram();
    const vs = gl.createShader(gl.VERTEX_SHADER);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    if (!program || !vs || !fs) {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        return null;
    }
    // No status is read here: reading one waits for the build.
    gl.shaderSource(vs, VERTEX);
    gl.compileShader(vs);
    gl.shaderSource(fs, FRAGMENT);
    gl.compileShader(fs);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    let state: "linking" | "ready" | "failed" = "linking";
    let buffer: WebGLBuffer | null = null;
    const u = {} as Record<
        "uBalls" | "uCount" | "uLab" | "uResult" | "uPool" | "uSwirl" | "uMix" | "uAlpha" | "uDpr" | "uHeight" | "uOutlines" | "uShape",
        WebGLUniformLocation | null
    >;
    const balls = new Float32Array(MAX_BALLS * 4);
    const labs = new Float32Array(MAX_SOURCES * 3);
    const outlines = new Float32Array((MAX_SOURCES + 1) * OUTLINE_SAMPLES);

    const complete = (): boolean => {
        if (state !== "linking") return state === "ready";
        if (gl.isContextLost() || !gl.getProgramParameter(program!, gl.LINK_STATUS)) {
            state = "failed";
            return false;
        }
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        gl.useProgram(program);
        // One triangle that covers the clip square.
        buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const aPos = gl.getAttribLocation(program!, "aPos");
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
        for (const name of Object.keys({
            uBalls: 0, uCount: 0, uLab: 0, uResult: 0, uPool: 0, uSwirl: 0,
            uMix: 0, uAlpha: 0, uDpr: 0, uHeight: 0, uOutlines: 0, uShape: 0,
        }) as (keyof typeof u)[]) {
            u[name] = gl.getUniformLocation(program!, name);
        }
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        state = "ready";
        return true;
    };

    /** The mix's colour and its dot's outline (slot 0), with the chips' outlines as they stand. */
    const land = (stage: PaintStage) => {
        gl.uniform3f(u.uResult, stage.result[0], stage.result[1], stage.result[2]);
        outlines.fill(1, 0, OUTLINE_SAMPLES);
        if (stage.outline?.length === OUTLINE_SAMPLES) outlines.set(stage.outline);
        gl.uniform4fv(u.uOutlines, outlines);
    };

    return {
        pending() {
            return (
                state === "linking" &&
                parallel !== null &&
                !gl.isContextLost() &&
                gl.getProgramParameter(program!, parallel.COMPLETION_STATUS_KHR) === false
            );
        },
        complete,
        setStage(stage) {
            if (!complete()) return;
            // The paints and each chip's outline are fixed for the narration;
            // the mix and its dot's outline come when it lands.
            labs.fill(0);
            stage.sources.slice(0, MAX_SOURCES).forEach((s, i) => labs.set(s.lab, i * 3));
            gl.uniform3fv(u.uLab, labs);
            outlines.fill(1);
            stage.sources.slice(0, MAX_SOURCES).forEach((s, i) => {
                if (s.outline?.length === OUTLINE_SAMPLES) outlines.set(s.outline, (i + 1) * OUTLINE_SAMPLES);
            });
            land(stage);
        },
        setLanding(stage) {
            if (complete()) land(stage);
        },
        draw(frame, width, height, dpr) {
            if (state !== "ready") return;
            const W = Math.round(width * dpr);
            const H = Math.round(height * dpr);
            gl.viewport(0, 0, W, H);
            gl.disable(gl.SCISSOR_TEST);
            gl.clear(gl.COLOR_BUFFER_BIT);
            const box = frameBounds(frame);
            if (!box || frame.alpha <= 0) return;
            // Only the paint's own box is shaded.
            const x0 = Math.max(0, Math.floor(box.x0 * dpr) - 2);
            const x1 = Math.min(W, Math.ceil(box.x1 * dpr) + 2);
            const y0 = Math.max(0, Math.floor(box.y0 * dpr) - 2);
            const y1 = Math.min(H, Math.ceil(box.y1 * dpr) + 2);
            if (x1 <= x0 || y1 <= y0) return;
            gl.enable(gl.SCISSOR_TEST);
            gl.scissor(x0, H - y1, x1 - x0, y1 - y0);

            const count = Math.min(frame.blobs.length, MAX_BALLS);
            for (let i = 0; i < count; i++) {
                const b = frame.blobs[i]!;
                balls.set([b.x, b.y, b.r, b.anchor ? b.group + MAX_SOURCES : b.group], i * 4);
            }
            gl.uniform4fv(u.uBalls, balls);
            gl.uniform1i(u.uCount, count);
            gl.uniform3f(u.uPool, frame.pool.x, frame.pool.y, frame.pool.r);
            gl.uniform1f(u.uSwirl, frame.swirl);
            gl.uniform1f(u.uMix, frame.mix);
            gl.uniform1f(u.uAlpha, frame.alpha);
            gl.uniform1f(u.uDpr, dpr);
            gl.uniform1f(u.uHeight, H);
            gl.uniform1f(u.uShape, frame.shape);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        lost() {
            return gl.isContextLost();
        },
        dispose() {
            if (buffer) gl.deleteBuffer(buffer);
            gl.deleteProgram(program);
            gl.getExtension("WEBGL_lose_context")?.loseContext();
        },
    };
}
