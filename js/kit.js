// Small helpers shared by the 3D scenes.
import * as THREE from './vendor/three-r136.min.js';

export const lerp = THREE.MathUtils.lerp;
export const clamp01 = v => Math.max(0, Math.min(1, v));
export const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mod = (a, n) => ((a % n) + n) % n;

// Repeatable random numbers, so the landscape is the same on every visit.
export function makeRandom(seed) {
    return () => {
        seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const linear = hex => new THREE.Color(hex).convertSRGBToLinear();

// Joins simple shapes into one coloured geometry: one draw instead of dozens.
export function join(parts) {
    const ready = parts.map(([geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]) => {
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        g.applyMatrix4(new THREE.Matrix4().compose(
            new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
        g.deleteAttribute('uv');
        const c = linear(hex), count = g.attributes.position.count, colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        return g;
    });
    return THREE.mergeBufferGeometries(ready);
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const tube = (r, h, s = 10, r2 = r) => new THREE.CylinderGeometry(r, r2, h, s);


// The same data under a new name, so each group of copies can have its own bounds.
export function sameShape(geometry) {
    const g = new THREE.BufferGeometry();
    g.index = geometry.index; Object.assign(g.attributes, geometry.attributes); g.groups = geometry.groups;
    return g;
}
// Many copies of one shape. The bounds cover every copy, so a group that is out of
// view is not drawn. `slices` cuts a long group into shorter ones along the road.
export function scatter(geometry, material, count, place, slices = 1) {
    const dummy = new THREE.Object3D(), all = [];
    for (let i = 0; i < count; i++) { place(dummy, i); dummy.updateMatrix(); all.push(dummy.matrix.clone()); }
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const make = matrices => {
        const shape = sameShape(geometry), mesh = new THREE.InstancedMesh(shape, material, matrices.length), bounds = new THREE.Box3(), one = new THREE.Box3();
        matrices.forEach((m, i) => { mesh.setMatrixAt(i, m); bounds.union(one.copy(geometry.boundingBox).applyMatrix4(m)); });
        shape.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
        mesh.frustumCulled = true;
        return mesh;
    };
    if (slices === 1) return make(all);
    all.sort((a, b) => a.elements[14] - b.elements[14]);
    const group = new THREE.Group(), size = Math.ceil(count / slices);
    for (let i = 0; i < count; i += size) group.add(make(all.slice(i, i + size)));
    return group;
}

export function makeSign(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
}

let dotTexture;
export function softDot() {
    if (dotTexture) return dotTexture;
    return dotTexture = makeSign(128, 128, (g) => {
        const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.4)'); r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    });
}
