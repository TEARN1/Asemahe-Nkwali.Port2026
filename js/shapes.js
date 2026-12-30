// Curved bodywork: surfaces swept through changing cross-sections, the way vehicle
// panels are drawn, instead of boxes and cylinders pushed together. Metres.
import * as THREE from './vendor/three-r136.min.js';
import { lerp, clamp01, smooth, linear, join, tube, makeSign } from './kit.js';

export const soft = (w, h, d, r = 0.03, segments = 3) => new THREE.RoundedBoxGeometry(w, h, d, segments, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

function gridGeometry(columns, rows, at, flip = false) {
    const positions = [], uvs = [], index = [], v = new THREE.Vector3();
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= columns; c++) {
        at(c / columns, r / rows, v); positions.push(v.x, v.y, v.z); uvs.push(c / columns, r / rows);
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
        const a = r * (columns + 1) + c, b = a + 1, d = a + columns + 1, e = d + 1;
        flip ? index.push(a, d, b, b, d, e) : index.push(a, b, d, b, e, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index); g.computeVertexNormals();
    return g;
}
export const bend = (points, radius, segments = 40, sides = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.25), segments, radius, sides);

// A closed body through rounded-rectangle sections placed along z.
// section: { z, w, lo, hi, r } = position, width, bottom, top, corner radius
export function hull(sections, around = 44, along = 40) {
    const keys = ['z', 'w', 'lo', 'hi', 'r'], n = sections.length - 1;
    const read = t => {                                    // smooth curve through the sections
        const f = t * n, i = Math.min(Math.floor(f), n - 1), u = f - i, out = {};
        const p = k => sections[Math.max(0, Math.min(n, k))];
        for (const key of keys) {
            const a = p(i - 1)[key], b = p(i)[key], c = p(i + 1)[key], d = p(i + 2)[key];
            out[key] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
        }
        return out;
    };
    const ring = (s, a, v) => {
        const hw = s.w / 2, hh = (s.hi - s.lo) / 2, r = Math.max(0.001, Math.min(s.r, hw, hh)), c = Math.cos(a), q = Math.sin(a);
        const power = 2 / Math.max(2, 2 + 5 * (1 - r / Math.min(hw, hh)));
        v.set(hw * Math.sign(c) * Math.pow(Math.abs(c), power), (s.lo + s.hi) / 2 + hh * Math.sign(q) * Math.pow(Math.abs(q), power), s.z);
    };
    return gridGeometry(around, along + 2, (u, t, v) => {
        const row = Math.round(t * (along + 2)), k = clamp01((row - 1) / along), s = read(k);
        ring(s, u * Math.PI * 2, v);
        if (row === 0 || row === along + 2) v.set(0, (s.lo + s.hi) / 2, s.z);      // close the ends
    }, true);
}

// ─── TRUCK CAB ───────────────────────────────────────────────────────────────
// Every panel, window and seam is cut from the same curved skin. A place on the
// skin is `d` metres round from the centre of the nose, and `y` metres up.
const CAB = { half: 1.21, back: -2.58, corner: 0.36, top: 2.98, bottom: 0.72 };
const noseAt = y => 4.4 + 0.05 * Math.sin(clamp01((y - 0.7) / 1.1) * Math.PI) - 0.5 * Math.pow(clamp01((y - 1.62) / 1.4), 1.5);
const sideLength = y => noseAt(y) + CAB.back - CAB.corner;
const flat = CAB.half - CAB.corner, arc = CAB.corner * Math.PI / 2;
function skin(d, y, v, out = 0) {
    const round = 0.26, over = clamp01((y - (CAB.top - round)) / round), inset = round * (1 - Math.sqrt(1 - over * over));
    const nose = noseAt(y), s = Math.sign(d) || 1, e = Math.abs(d), R = CAB.corner;
    let x, z, nx, nz;
    if (e < flat) { x = e; z = nose; nx = 0; nz = 1; }
    else if (e < flat + arc) { const a = (e - flat) / R; x = flat + Math.sin(a) * R; z = nose - R + Math.cos(a) * R; nx = Math.sin(a); nz = Math.cos(a); }
    else { x = CAB.half; z = nose - R - (e - flat - arc); nx = 1; nz = 0; }
    const tuck = 0.05 * Math.pow(clamp01((y - 1.6) / 1.4), 2);                    // the cab narrows slightly to the roof
    x += nx * (out - inset) - tuck * nx; z += nz * (out - inset);
    v.set(s * x, y + out * over, -z);
    return v;
}
// A round-cornered panel lying on the skin
function panel(d0, d1, y0, y1, out, corner = 0.35, columns = 28, rows = 14) {
    return gridGeometry(columns, rows, (u, t, v) => {
        let a = u * 2 - 1, b = t * 2 - 1;
        const p = 2 / corner, l = Math.pow(Math.pow(Math.abs(a), p) + Math.pow(Math.abs(b), p), 1 / p), m = Math.max(Math.abs(a), Math.abs(b));
        if (l > 0) { a *= m / l; b *= m / l; }
        skin(lerp(d0, d1, (a + 1) / 2), lerp(y0, y1, (b + 1) / 2), v, out * (1 - 0.6 * Math.pow(m, 10)));
    }, d1 > d0);
}
function seam(d0, d1, y0, y1, radius, r = 0.1) {
    const pts = [], add = (d, y) => pts.push(skin(d, y, new THREE.Vector3(), 0.001));
    const w = d1 - d0, h = y1 - y0;
    for (let i = 0; i <= 12; i++) add(d0 + r + (w - 2 * r) * i / 12, y1);
    for (let i = 1; i <= 12; i++) add(d1, y1 - r - (h - 2 * r) * i / 12);
    for (let i = 0; i <= 12; i++) add(d1 - r - (w - 2 * r) * i / 12, y0);
    for (let i = 1; i <= 12; i++) add(d0, y0 + r + (h - 2 * r) * i / 12);
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.2), 120, radius, 6, true);
}
export function cabParts() {
    const reach = y => flat + arc + sideLength(y);
    const shell = gridGeometry(110, 46, (u, t, v) => {
        const y = lerp(CAB.bottom, CAB.top, Math.pow(t, 0.9));
        skin((u * 2 - 1) * reach(y), y, v);
        v.z = Math.min(v.z, CAB.back * 1 + 0);                                     // flat rear edge
    }, true);
    const roofEdge = (u, v) => { skin((u * 2 - 1) * reach(CAB.top), CAB.top, v); v.z = Math.min(v.z, CAB.back); return v; };
    const roof = gridGeometry(110, 8, (u, t, v) => {
        roofEdge(u, v); const cx = 0, cz = -3.2, k = 1 - t; v.x = cx + (v.x - cx) * k; v.z = cz + (v.z - cz) * k; v.y += 0.05 * (1 - k * k);
    }, true);
    return {
        paint: [shell, roof,
            hull([{ z: -3.75, w: 1.6, lo: 3.0, hi: 3.06, r: 0.03 }, { z: -3.4, w: 1.85, lo: 2.98, hi: 3.26, r: 0.12 }, { z: -2.95, w: 1.95, lo: 2.96, hi: 3.44, r: 0.2 }, { z: -2.72, w: 1.95, lo: 2.96, hi: 3.48, r: 0.2 }, { z: -2.6, w: 1.88, lo: 2.96, hi: 3.44, r: 0.2 }, { z: -2.54, w: 1.7, lo: 2.96, hi: 3.34, r: 0.18 }], 48, 34),
            // the back wall of the cab, rounded into the sides and roof
            hull([{ z: -2.62, w: 2.36, lo: 0.74, hi: 2.99, r: 0.24 }, { z: -2.56, w: 2.41, lo: 0.72, hi: 3.02, r: 0.26 }, { z: -2.46, w: 2.38, lo: 0.74, hi: 3.0, r: 0.25 }], 60, 10)],
        glass: [panel(-1.2, 1.2, 1.74, 2.66, 0.012, 0.3, 44, 16), panel(1.5, 2.3, 1.78, 2.6, 0.012, 0.32), panel(-1.5, -2.3, 1.78, 2.6, 0.012, 0.32)],
        dark: [soft(1.3, 0.2, 0.05, 0.08, 4).translate(0, 3.17, -2.535),   // back of the wind deflector
            soft(1.5, 0.62, 0.05, 0.12, 5).translate(0, 2.3, -2.45), ...[0, 1, 2, 3].map(i => soft(1.1, 0.05, 0.05, 0.02).translate(0, 1.3 + i * 0.13, -2.45)),   // rear window and vents
            panel(-0.84, 0.84, 1.0, 1.5, 0.012, 0.22, 24, 10), ...[1, -1].flatMap(s => [seam(...(s > 0 ? [1.42, 2.52] : [-2.52, -1.42]), 0.92, 2.72, 0.006)]),
            seam(-1.23, 1.23, 1.71, 2.69, 0.014, 0.12), bend([[-0.75, 1.72, -4.5], [-0.3, 1.86, -4.47], [0.05, 2.35, -4.3]], 0.012), bend([[0.2, 1.72, -4.5], [0.55, 1.86, -4.46], [0.85, 2.35, -4.3]], 0.012)],
        chrome: [...[1.09, 1.2, 1.31, 1.42].map(y => panel(-0.78, 0.78, y - 0.014, y + 0.014, 0.034, 0.8, 24, 4)), ...[1, -1].map(s => panel(s * 1.52, s * 1.72, 1.52, 1.57, 0.045, 0.7, 10, 5))],
        lamps: [1, -1].map(s => panel(s * 0.6, s * 1.24, 0.78, 0.96, 0.02, 0.4, 20, 8)),
        amber: [1, -1].map(s => panel(s * 1.26, s * 1.5, 0.8, 0.94, 0.02, 0.5, 10, 6)),
    };
}
export const bumper = () => hull([{ z: -4.6, w: 1.7, lo: 0.44, hi: 0.6, r: 0.08 }, { z: -4.52, w: 2.3, lo: 0.36, hi: 0.72, r: 0.12 }, { z: -4.35, w: 2.5, lo: 0.34, hi: 0.74, r: 0.12 }, { z: -4.05, w: 2.5, lo: 0.38, hi: 0.74, r: 0.12 }], 40, 20);
export const arch = (radius, width) => { const g = new THREE.TorusGeometry(radius, 0.045, 10, 30, Math.PI); g.scale(1, 1, width / 0.09); g.rotateY(Math.PI / 2); return g; };

// ─── FORKLIFT ────────────────────────────────────────────────────────────────
// Faces -z, forks separate so that they can lift.
export function forkliftParts(color = 0xf0a030) {
    const body = [
        [hull([{ z: -0.72, w: 0.95, lo: 0.34, hi: 0.52, r: 0.08 }, { z: -0.5, w: 1.05, lo: 0.2, hi: 0.62, r: 0.1 }, { z: 0.1, w: 1.08, lo: 0.18, hi: 0.72, r: 0.12 }, { z: 0.42, w: 1.12, lo: 0.2, hi: 1.02, r: 0.16 }, { z: 0.95, w: 1.14, lo: 0.24, hi: 1.12, r: 0.24 }, { z: 1.25, w: 0.98, lo: 0.34, hi: 1.02, r: 0.28 }, { z: 1.36, w: 0.6, lo: 0.5, hi: 0.86, r: 0.17 }], 48, 40), color],
        [hull([{ z: 1.0, w: 1.06, lo: 0.22, hi: 0.6, r: 0.14 }, { z: 1.3, w: 1.0, lo: 0.24, hi: 0.6, r: 0.16 }, { z: 1.42, w: 0.7, lo: 0.3, hi: 0.54, r: 0.11 }], 40, 16), 0x24282d],
        [hull([{ z: 0.02, w: 0.44, lo: 0.86, hi: 0.96, r: 0.05 }, { z: 0.12, w: 0.5, lo: 0.82, hi: 1.0, r: 0.08 }, { z: 0.42, w: 0.5, lo: 0.82, hi: 0.98, r: 0.08 }, { z: 0.52, w: 0.46, lo: 0.84, hi: 0.96, r: 0.06 }], 32, 16), 0x15171a],
        [soft(0.48, 0.52, 0.13, 0.06, 5), 0x15171a, 0, 1.24, 0.56, 0.16],
        [new THREE.TorusGeometry(0.17, 0.018, 10, 30), 0x15171a, 0, 1.18, -0.3, -1.05], [tube(0.022, 0.5, 10), 0x24282d, 0, 0.98, -0.42, 0.5],
        [soft(0.86, 0.34, 0.12, 0.05), color, 0, 0.72, -0.62, 0.25],
        ...[-1, 1].flatMap(s => [
            [bend([[s * 0.47, 0.62, -0.62], [s * 0.48, 1.4, -0.52], [s * 0.47, 2.0, -0.36], [s * 0.45, 2.12, -0.2], [s * 0.45, 2.15, 0.5], [s * 0.46, 2.05, 0.74], [s * 0.48, 1.05, 0.9]], 0.033, 60), 0x1b1e22],
            [soft(0.09, 2.15, 0.13, 0.02), 0x2c3136, s * 0.34, 1.2, -0.86], [soft(0.05, 2.1, 0.09, 0.015), 0x9aa1a8, s * 0.27, 1.2, -0.88],
            [arch(0.33, 0.24), 0x24282d, s * 0.52, 0.32, -0.45],
        ]),
        ...[0, 1, 2, 3, 4].map(i => [tube(0.016, 0.88, 8), 0x1b1e22, 0, 2.15, -0.12 + i * 0.15, 0, 0, Math.PI / 2]),
        [tube(0.035, 1.9, 14), 0xc9ced3, 0, 1.15, -0.84], [soft(0.72, 0.09, 0.1, 0.02), 0x2c3136, 0, 2.24, -0.86],
        [bend([[0.1, 0.4, -0.8], [0.12, 1.4, -0.78], [0.1, 2.1, -0.8], [0.06, 1.5, -0.95]], 0.014, 40, 6), 0x101113],
    ];
    const wheel = (r, w) => { const p = [[r * 0.5, -w / 2], [r * 0.88, -w / 2], [r, -w * 0.32], [r, w * 0.32], [r * 0.88, w / 2], [r * 0.5, w / 2]].map(q => new THREE.Vector2(...q)); return new THREE.LatheGeometry(p, 30); };
    for (const s of [-1, 1]) {
        body.push([wheel(0.3, 0.22), 0x141517, s * 0.52, 0.3, -0.45, 0, 0, Math.PI / 2], [tube(0.15, 0.2, 20), 0xd8dcdf, s * 0.52, 0.3, -0.45, 0, 0, Math.PI / 2]);
        body.push([wheel(0.24, 0.18), 0x141517, s * 0.46, 0.24, 0.85, 0, 0, Math.PI / 2], [tube(0.12, 0.17, 20), 0xd8dcdf, s * 0.46, 0.24, 0.85, 0, 0, Math.PI / 2]);
    }
    const tine = s => bend([[s * 0.24, 0.62, -0.99], [s * 0.24, 0.12, -0.99], [s * 0.24, 0.06, -1.1], [s * 0.24, 0.055, -2.05]], 0.03, 40, 8);
    const forks = [[soft(0.92, 0.09, 0.06, 0.015), 0x2c3136, 0, 0.24, -0.96], [soft(0.92, 0.09, 0.06, 0.015), 0x2c3136, 0, 0.58, -0.96],
        ...[-1, 1].map(s => [tine(s), 0x50575e]), ...[-0.42, -0.21, 0, 0.21, 0.42].map(x => [tube(0.014, 0.9, 8), 0x2c3136, x, 1.05, -0.95])];
    return { body: join(body), forks: join(forks) };
}

// ─── BOTTLE ──────────────────────────────────────────────────────────────────
// The waisted, ribbed glass bottle shape. y runs 0 to 1, scaled when it is used.
const OUTLINE = [[0, 0.118], [0.02, 0.133], [0.07, 0.138], [0.16, 0.13], [0.26, 0.117], [0.33, 0.12], [0.42, 0.137], [0.5, 0.144], [0.57, 0.14], [0.65, 0.118], [0.73, 0.084], [0.81, 0.06], [0.9, 0.05], [0.95, 0.05], [0.955, 0.056], [0.985, 0.056], [1, 0.052]];
const outline = new THREE.CatmullRomCurve3(OUTLINE.map(([y, r]) => new THREE.Vector3(r, y, 0)), false, 'catmullrom', 0.5).getPoints(160);
function radiusAt(y) { let i = 1; while (i < outline.length - 1 && outline[i].y < y) i++; const a = outline[i - 1], b = outline[i]; return lerp(a.x, b.x, clamp01((y - a.y) / Math.max(1e-6, b.y - a.y))); }
function bottleSurface(y0, y1, around, up, shrink, ribs = 1) {
    return gridGeometry(around, up + 2, (u, t, v) => {
        const row = Math.round(t * (up + 2)), y = lerp(y0, y1, clamp01((row - 1) / up)), a = u * Math.PI * 2;
        const band = smooth(0.05, 0.12, y) * (1 - smooth(0.32, 0.4, y)) + smooth(0.54, 0.6, y) * (1 - smooth(0.7, 0.8, y));    // plain where the label goes
        const r = row === 0 || row === up + 2 ? 0 : (radiusAt(y) - shrink) * (1 + ribs * 0.035 * band * Math.cos(a * 10));
        v.set(Math.cos(a) * r, y, Math.sin(a) * r);
    }, true);
}
export const bottleGeometry = (around = 80, up = 70) => bottleSurface(0, 1, around, up, 0);
export const liquidGeometry = (around = 60, up = 50, level = 0.98) => bottleSurface(0.025, level, around, up, 0.008);
export const bottleSmall = () => ({ glass: bottleSurface(0, 1, 14, 16, 0, 0), liquid: bottleSurface(0.02, 0.8, 12, 12, 0.006, 0) });
export function capGeometry() {
    return gridGeometry(84, 8, (u, t, v) => {
        const a = u * Math.PI * 2, k = [0, 0, 0.35, 0.7, 0.9, 1, 1, 1, 1][Math.round(t * 8)], y = [0.955, 0.955, 0.975, 0.995, 1.008, 1.012, 1.013, 1.014, 1.014][Math.round(t * 8)];
        const r = lerp(0.068, 0.054, k) * (1 + 0.035 * (1 - k) * Math.cos(a * 21)), close = [1, 1, 1, 1, 1, 0.9, 0.6, 0.3, 0][Math.round(t * 8)];
        v.set(Math.cos(a) * r * close, y, Math.sin(a) * r * close);
    }, true);
}

// A glass bottle whose drink moves. The surface of the drink behaves like a weight
// on a spring: gravity pulls it level, moving the bottle throws it off level, and it
// swings back past level a few times before settling. `drink()` lowers the level.
export function liquidBottle(envMap, height = 0.27, colour = 0x5a1c0a) {
    const group = new THREE.Group();
    const glass = new THREE.Mesh(bottleGeometry(), new THREE.MeshPhysicalMaterial({ color: linear(0xcfe8dc), roughness: 0.04, metalness: 0, transparent: true, opacity: 0.24, clearcoat: 1, clearcoatRoughness: 0.03, envMap, envMapIntensity: 1.6, depthWrite: false }));
    const uniforms = { uPlane: { value: new THREE.Vector4(0, 1, 0, 0) }, uTop: { value: linear(0xa8542a) } };
    const drink = new THREE.MeshPhysicalMaterial({ color: linear(colour), roughness: 0.12, envMap, envMapIntensity: 0.7, side: THREE.DoubleSide, emissive: linear(colour), emissiveIntensity: 0.25 });
    drink.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform vec4 uPlane; uniform vec3 uTop;')
            .replace('#include <clipping_planes_fragment>', 'float over = dot(vAt, uPlane.xyz) - uPlane.w; if (over > 0.0) discard;')
            // Looking past the front you see the inside of the far wall: draw it as the flat top of the drink.
            .replace('#include <tonemapping_fragment>', 'if (!gl_FrontFacing) gl_FragColor.rgb = uTop * 0.8; else gl_FragColor.rgb += uTop * 0.5 * smoothstep(-0.006, 0.0, over);\n#include <tonemapping_fragment>');
    };
    const liquid = new THREE.Mesh(liquidGeometry(), drink); liquid.frustumCulled = false;
    const label = makeSign(1024, 256, (g, w, h) => { g.fillStyle = '#c8321e'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff4e0'; g.fillRect(0, 14, w, 8); g.fillRect(0, h - 22, w, 8); g.textAlign = 'center'; g.font = 'italic 800 150px Georgia, serif'; for (const x of [0.25, 0.75]) g.fillText('Asé', w * x, 178); });
    const band = new THREE.Mesh(gridGeometry(48, 8, (u, t, v) => { const a = -u * Math.PI * 2, y = lerp(0.41, 0.555, t), r = radiusAt(y) + 0.0015; v.set(Math.cos(a) * r, y, Math.sin(a) * r); }), new THREE.MeshStandardMaterial({ map: label, roughness: 0.5, side: THREE.DoubleSide }));
    const cap = new THREE.Mesh(capGeometry(), new THREE.MeshStandardMaterial({ color: linear(0xd8a020), metalness: 0.8, roughness: 0.3, envMap }));
    glass.castShadow = true; liquid.renderOrder = 1; band.renderOrder = 2; glass.renderOrder = 3;
    group.add(liquid, band, cap, glass);
    group.scale.setScalar(height);

    const at = new THREE.Vector3(), was = new THREE.Vector3(), velocity = new THREE.Vector3(), before = new THREE.Vector3(), push = new THREE.Vector3();
    const tilt = new THREE.Vector2(), spin = new THREE.Vector2(), up = new THREE.Vector3(), normal = new THREE.Vector3(), p = new THREE.Vector3();
    let level = 0.86, first = true;
    return {
        group, cap,
        get level() { return level; }, set level(v) { level = clamp01(v); },
        update(dt) {
            if (dt <= 0) return;
            group.updateWorldMatrix(true, false);
            const m = group.matrixWorld, size = new THREE.Vector3().setFromMatrixScale(m).y;
            at.set(0, 0.45, 0).applyMatrix4(m);
            if (first) { was.copy(at); first = false; }
            velocity.copy(at).sub(was).divideScalar(dt); was.copy(at);
            push.copy(velocity).sub(before).divideScalar(dt).clampLength(0, 14); before.copy(velocity);
            const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
            for (let i = 0; i < steps; i++) {              // swing back towards level, losing a little each time
                spin.x += (-170 * tilt.x - 5 * spin.x - push.x * 16) * h; spin.y += (-170 * tilt.y - 5 * spin.y - push.z * 16) * h;
                tilt.x += spin.x * h; tilt.y += spin.y * h;
            }
            tilt.x = Math.max(-0.7, Math.min(0.7, tilt.x)); tilt.y = Math.max(-0.7, Math.min(0.7, tilt.y));
            normal.set(-tilt.x, 1, -tilt.y).normalize();
            // Find the height where the drink fills the right share of the bottle as it lies now.
            up.copy(normal); let low = Infinity, high = -Infinity; const cuts = [];
            for (let i = 0; i <= 24; i++) for (let k = 0; k < 6; k++) {
                const y = i / 24, r = radiusAt(y), a = k * Math.PI / 3; p.set(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m);
                const s = p.dot(up); cuts.push([s, r * r]); low = Math.min(low, s); high = Math.max(high, s);
            }
            cuts.sort((x, y) => x[0] - y[0]); let whole = 0; cuts.forEach(c => { whole += c[1]; });
            let sum = 0, w = low; for (const c of cuts) { sum += c[1]; w = c[0]; if (sum >= whole * level) break; }
            uniforms.uPlane.value.set(normal.x, normal.y, normal.z, level <= 0.01 ? low - size : w);
        },
    };
}
