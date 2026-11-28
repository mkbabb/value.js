/**
 * The paint's one small WebGL2 program (FIFTY-THIRD L). One full-canvas
 * triangle, one fragment program: per pixel it reads the blobs' outline field
 * (each source's group alone, plus the pool body, so neighbouring chips never
 * bridge), anti-aliases the edge on the field's own screen derivative, turns
 * the point by the fold to find which paint it belongs to, carries that paint
 * toward the mix in OKLab and writes premultiplied sRGB. Flat paint: no
 * highlight, no shading.
 *
 * The context lives only for a narration (`useMixingAnimation` creates the
 * canvas at the press and disposes it here): `dispose` deletes the program and
 * buffer and loses the context, so no GPU store outlives the mix.
 */

import type { PaintFrame, PaintStage } from "./paintStage";
import { FOLD_FALLOFF, MAX_BALLS, MAX_SOURCES, REACH, frameBounds } from "./paintStage";

export interface PaintRenderer {
    /** Draw one frame; `width`/`height` are the canvas's CSS size. */
    draw(frame: PaintFrame, width: number, height: number, dpr: number): void;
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
uniform vec4 uBalls[MAX_BALLS];   // x, y, r (css px), group
uniform float uPaint[MAX_BALLS];  // source index, or -1
uniform int uCount;
uniform vec3 uLab[MAX_SOURCES];
uniform vec3 uResult;
uniform vec3 uPool;               // x, y, fold radius
uniform float uSwirl;
uniform float uMix;
uniform float uAlpha;
uniform float uDpr;
uniform float uHeight;            // device px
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
        float R = b.z * REACH;
        float k = max(0.0, 1.0 - dot(e, e) / (R * R));
        k = k * k / ISO;
        int grp = int(b.w);
        if (grp < 0) body += k;
        else groups[grp] += k;
        int paint = int(uPaint[i]);
        if (paint >= 0) {
            vec2 eq = q - b.xy;
            float w = b.z * b.z / (dot(eq, eq) + 1.0);
            w = w * w * w;
            acc += w * uLab[paint];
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

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
    }
    return shader;
}

/**
 * The renderer for one narration on `canvas`, or null when the engine gives no
 * WebGL2 context or the program does not build (the caller then settles at
 * once: the result inks in with its fade, nothing is stranded).
 */
export function createPaintRenderer(canvas: HTMLCanvasElement, stage: PaintStage): PaintRenderer | null {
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

    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    const program = gl.createProgram();
    if (!vs || !fs || !program) {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        return null;
    }
    gl.useProgram(program);

    // One triangle that covers the clip square.
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const u = (name: string) => gl.getUniformLocation(program, name);
    const uBalls = u("uBalls");
    const uPaint = u("uPaint");
    const uCount = u("uCount");
    const uLab = u("uLab");
    const uResult = u("uResult");
    const uPool = u("uPool");
    const uSwirl = u("uSwirl");
    const uMix = u("uMix");
    const uAlpha = u("uAlpha");
    const uDpr = u("uDpr");
    const uHeight = u("uHeight");

    // The paints and the mix are fixed for the narration: set once.
    const labs = new Float32Array(MAX_SOURCES * 3);
    stage.sources.slice(0, MAX_SOURCES).forEach((s, i) => labs.set(s.lab, i * 3));
    gl.uniform3fv(uLab, labs);
    gl.uniform3f(uResult, stage.result[0], stage.result[1], stage.result[2]);

    const balls = new Float32Array(MAX_BALLS * 4);
    const paints = new Float32Array(MAX_BALLS);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);

    return {
        draw(frame, width, height, dpr) {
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
                balls.set([b.x, b.y, b.r, b.group], i * 4);
                paints[i] = b.paint;
            }
            gl.uniform4fv(uBalls, balls);
            gl.uniform1fv(uPaint, paints);
            gl.uniform1i(uCount, count);
            gl.uniform3f(uPool, frame.pool.x, frame.pool.y, frame.pool.r);
            gl.uniform1f(uSwirl, frame.swirl);
            gl.uniform1f(uMix, frame.mix);
            gl.uniform1f(uAlpha, frame.alpha);
            gl.uniform1f(uDpr, dpr);
            gl.uniform1f(uHeight, H);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
        dispose() {
            gl.deleteBuffer(buffer);
            gl.deleteProgram(program);
            gl.getExtension("WEBGL_lose_context")?.loseContext();
        },
    };
}
