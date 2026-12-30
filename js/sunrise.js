// Scene 1 of "Follow the crate": sunrise on the Highveld.
// A truck carries one glowing crate to the depot. Time raises the sun; scrolling
// drives the truck. galaxy.js owns the renderer and decides which scene to draw.
import * as THREE from './vendor/three-r136.min.js';
import { lerp, clamp01, smooth, mod, makeRandom, linear, join, box, tube, scatter, makeSign, softDot } from './kit.js';
import { cabParts, bumper, arch, hull, soft, bend } from './shapes.js';

const PERIOD = 240;          // the land repeats every 240 m, so the road never ends
const CRUISE = 9;            // metres per second while nobody scrolls
const DEPOT_START = -430;    // depot distance at the top of the page
const DEPOT_END = 9;         // at the end the camera is just inside the door


// ─── SKY AND AIR ─────────────────────────────────────────────────────────────
// One function colours both the sky and the haze over the land, so distant hills
// melt into exactly the sky behind them. It is a simplified scattering model:
// blue overhead, warm along the horizon, and a forward glow around the sun.
const SKY_GLSL = /* glsl */`
uniform vec3 uSunDir, uZenith, uHorizon, uGlow, uSunCol;
uniform float uMie;
vec3 skyColor(vec3 d) {
    float h = max(d.y, 0.0);
    float mu = dot(d, uSunDir);
    vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-h * 3.6));
    c = mix(c, uGlow, pow(mu * 0.5 + 0.5, 3.0) * exp(-h * 5.0) * 0.9);
    float g = 0.82;
    float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.08;
    return c + uSunCol * min(phase, 2.0) * exp(-h * 2.0) * uMie;
}`;

const skyUniforms = {
    uSunDir:  { value: new THREE.Vector3(0, 0, 1) },
    uZenith:  { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uGlow:    { value: new THREE.Color() },
    uSunCol:  { value: new THREE.Color() },
    uMie:     { value: 0 },
    uTime:    { value: 0 },
    uScroll:  { value: 0 },
};

const DAWN = { zenith: linear(0x0c1a3d), horizon: linear(0x4a3a63), glow: linear(0xb04a34), sun: linear(0xff6a30), key: linear(0xff7a45) };
const GOLD = { zenith: linear(0x2f6296), horizon: linear(0xd8a67c), glow: linear(0xffa04a), sun: linear(0xffc27a), key: linear(0xffb066) };

// Adds distance haze to any built-in material. `wind` makes instances sway.
function inAir(material, wind = 0) {
    material.fog = false;
    material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, skyUniforms);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vAirDir;\nuniform float uTime;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                ${wind ? `
                vec3 root = instanceMatrix[3].xyz;
                float bend = position.y * position.y * ${wind.toFixed(2)};
                transformed.x += sin(uTime * 1.7 + root.x * 0.35 + root.z * 0.2) * bend;
                transformed.z += cos(uTime * 1.3 + root.x * 0.2) * bend * 0.6;` : ''}`)
            .replace('#include <project_vertex>', `#include <project_vertex>
                vAirDir = (inverse(viewMatrix) * mvPosition).xyz - cameraPosition;`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vAirDir;\n${SKY_GLSL}`)
            .replace('#include <tonemapping_fragment>', `
                float airDist = length(vAirDir);
                vec3 airDir = vAirDir / max(airDist, 0.001);
                float air = 1.0 - exp(-pow(airDist * 0.0052, 1.35));
                gl_FragColor.rgb = mix(gl_FragColor.rgb, skyColor(normalize(vec3(airDir.x, max(airDir.y, 0.0) + 0.01, airDir.z))), air);
                #include <tonemapping_fragment>`);
    };
    material.customProgramCacheKey = () => 'air' + wind;
    return material;
}

function buildSky() {
    const material = new THREE.ShaderMaterial({
        uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false,
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec3 vDir; uniform float uTime; ${SKY_GLSL}
            float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
            float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
                return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
            float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.1 + 7.0; a *= 0.5; } return s; }
            void main(){
                vec3 d = normalize(vDir);
                vec3 c = skyColor(d);
                float mu = dot(d, uSunDir);
                // Thin cloud streaks, lit from underneath by the low sun.
                vec2 uv = d.xz / max(d.y + 0.09, 0.05);
                float cloud = smoothstep(0.5, 0.86, fbm(uv * vec2(0.55, 1.5) + uTime * 0.006));
                cloud *= smoothstep(0.03, 0.2, d.y) * (1.0 - smoothstep(0.5, 0.95, d.y));
                c = mix(c, mix(uHorizon, uGlow * 1.35, pow(mu * 0.5 + 0.5, 2.0)), cloud * 0.6);
                c += uSunCol * smoothstep(0.99925, 0.9996, mu) * 7.0;
                gl_FragColor = vec4(c, 1.0);
                #include <tonemapping_fragment>
                #include <encodings_fragment>
            }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), material);
    sky.frustumCulled = false;
    return sky;
}

// ─── LAND ────────────────────────────────────────────────────────────────────
const lattice = (() => {
    const random = makeRandom(7);
    return Array.from({ length: 4096 }, random);
})();

// Value noise that wraps along z, which is what lets the land repeat unseen.
function landNoise(x, z, cell, salt) {
    const wrap = PERIOD / cell;
    const gx = x / cell, gz = mod(z, PERIOD) / cell;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
    const at = (a, b) => lattice[mod(a * 57 + mod(b, wrap) * 131 + salt * 977, 4096)];
    return lerp(lerp(at(ix, iz), at(ix + 1, iz), sx), lerp(at(ix, iz + 1), at(ix + 1, iz + 1), sx), sz);
}

function landHeight(x, z) {
    const away = Math.abs(x);
    const hills = landNoise(x, z, 60, 1) * 15 + landNoise(x, z, 30, 2) * 5 - 5;
    const bumps = landNoise(x, z, 6, 3) * 0.7 - 0.35;
    return hills * smooth(14, 130, away) + bumps * smooth(4.5, 12, away) - 0.25 * smooth(3.4, 5.5, away);
}

function buildGroundGeometry() {
    const halfWidth = 230, columns = 120, rows = 80;
    const positions = [], normals = [], colors = [], index = [];
    const grass = linear(0x8f7138), dry = linear(0xb8934f), green = linear(0x5e6a34), gravel = linear(0x7c5a40);
    const c = new THREE.Color(), n = new THREE.Vector3();
    for (let r = 0; r <= rows; r++) {
        for (let k = 0; k <= columns; k++) {
            const u = (k / columns) * 2 - 1;
            const x = Math.sign(u) * Math.pow(Math.abs(u), 1.9) * halfWidth;   // finer near the road
            const z = -PERIOD / 2 + (r / rows) * PERIOD;
            positions.push(x, landHeight(x, z), z);
            n.set(landHeight(x - 0.8, z) - landHeight(x + 0.8, z), 1.6, landHeight(x, z - 0.8) - landHeight(x, z + 0.8)).normalize();
            normals.push(n.x, n.y, n.z);
            c.copy(grass).lerp(dry, landNoise(x, z, 20, 4)).lerp(green, landNoise(x, z, 40, 5) * 0.55);
            c.lerp(gravel, 1 - smooth(4, 6.5, Math.abs(x)));
            colors.push(c.r, c.g, c.b);
        }
    }
    const row = columns + 1;
    for (let r = 0; r < rows; r++) for (let k = 0; k < columns; k++) {
        const a = r * row + k;
        index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(index);
    return geo;
}

function makeRoadTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 512;
    const g = c.getContext('2d'), random = makeRandom(11);
    g.fillStyle = '#3b3836'; g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 9000; i++) {
        const v = 40 + random() * 45;
        g.fillStyle = `rgba(${v + 6},${v + 2},${v},0.55)`;
        g.fillRect(random() * 256, random() * 512, 1.6, 1.6);
    }
    g.fillStyle = 'rgba(20,18,18,0.28)';
    [44, 88, 150, 194].forEach(x => g.fillRect(x, 0, 20, 512));       // worn tyre tracks
    g.fillStyle = '#c9a233'; g.fillRect(9, 0, 5, 512); g.fillRect(242, 0, 5, 512);
    g.fillStyle = '#d8d2c4'; g.fillRect(125, 60, 6, 230);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, PERIOD / 12);
    t.anisotropy = 8;
    return t;
}

function buildGrassTuft() {
    const random = makeRandom(5), positions = [], colors = [], normals = [];
    const root = linear(0x4b3a1a), tip = linear(0xe0b566);
    for (let i = 0; i < 7; i++) {
        const a = random() * Math.PI * 2, lean = 0.12 + random() * 0.3, h = 0.55 + random() * 0.5, w = 0.028;
        const ox = (random() - 0.5) * 0.3, oz = (random() - 0.5) * 0.3, dx = Math.cos(a), dz = Math.sin(a);
        positions.push(ox - dz * w, 0, oz + dx * w, ox + dz * w, 0, oz - dx * w, ox + dx * lean, h, oz + dz * lean);
        colors.push(root.r, root.g, root.b, root.r, root.g, root.b, tip.r, tip.g, tip.b);
        for (let k = 0; k < 3; k++) normals.push(0, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geo;
}

function buildThornTree() {
    const parts = [
        [tube(0.1, 2.6, 6, 0.2), 0x3d2a1c, 0, 1.3, 0, 0, 0, 0.08],
        [tube(0.06, 2.0, 5, 0.09), 0x3d2a1c, 0.6, 2.9, 0.1, 0, 0, -0.75],
        [tube(0.06, 1.9, 5, 0.09), 0x3d2a1c, -0.75, 2.9, -0.1, 0.2, 0, 0.8],
    ];
    const random = makeRandom(21);
    for (let i = 0; i < 9; i++) {
        const a = random() * 6.28, r = Math.sqrt(random()) * 1.9, s = 0.75 + random() * 0.65;
        const g = new THREE.IcosahedronGeometry(s, 1); g.scale(1.25, 0.42, 1.25);
        parts.push([g, i % 3 ? 0x4a5426 : 0x5f6630, Math.cos(a) * r, 3.65 + random() * 0.45, Math.sin(a) * r, 0, a, 0]);
    }
    return join(parts);
}

function buildLand(lite) {
    const land = new THREE.Group();
    const ground = buildGroundGeometry();
    const groundMat = inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    const roadGeo = new THREE.PlaneGeometry(7.6, PERIOD); roadGeo.rotateX(-Math.PI / 2);
    const roadMat = inAir(new THREE.MeshStandardMaterial({ map: makeRoadTexture(), roughness: 0.62 }));
    const grassMat = inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x3a2408, emissiveIntensity: 0.5 }), 0.09);
    const plainMat = inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    const tuft = buildGrassTuft(), tree = buildThornTree();
    const pole = join([
        [tube(0.1, 8, 7, 0.14), 0x4a3626, 0, 4, 0],
        [box(2.2, 0.12, 0.12), 0x4a3626, 0, 7.5, 0],
        [tube(0.05, 0.2, 6), 0xb9b2a2, -0.95, 7.65, 0], [tube(0.05, 0.2, 6), 0xb9b2a2, 0.95, 7.65, 0],
        // the two wires to the next pole, 40 m on, sagging a little
        ...[-0.95, 0.95].flatMap(x => Array.from({ length: 8 }, (_, i) => {
            const y = t => 7.7 - 4 * 0.7 * t * (1 - t), a = i / 8, b = (i + 1) / 8;
            return [box(0.022, 0.022, 5.02), 0x1c1a1a, x, (y(a) + y(b)) / 2, (a + b) * 20, Math.atan2(y(a) - y(b), 5), 0, 0];
        })),
    ]);
    const tuftCount = lite ? 2600 : 11000;

    for (const copy of [-1, 0, 1]) {
        const strip = new THREE.Group();
        strip.position.z = copy * PERIOD;
        const g = new THREE.Mesh(ground, groundMat); g.receiveShadow = true; strip.add(g);
        const road = new THREE.Mesh(roadGeo, roadMat); road.position.y = 0.02; road.receiveShadow = true; strip.add(road);

        let random = makeRandom(31);
        const tufts = scatter(tuft, grassMat, tuftCount, d => {
            const side = random() < 0.5 ? -1 : 1, x = side * (4.6 + Math.pow(random(), 1.7) * 48), z = (random() - 0.5) * PERIOD;
            d.position.set(x, landHeight(x, z) - 0.03, z);
            d.rotation.set(0, random() * 6.28, 0);
            d.scale.setScalar(0.55 + random() * 0.75);
        }, 6);
        tufts.children.forEach(t => { t.receiveShadow = true; }); strip.add(tufts);

        random = makeRandom(43);
        const trees = scatter(tree, plainMat, 46, d => {
            const side = random() < 0.5 ? -1 : 1, x = side * (24 + Math.pow(random(), 1.3) * 120), z = (random() - 0.5) * PERIOD;
            d.position.set(x, landHeight(x, z) - 0.15, z);
            d.rotation.set(0, random() * 6.28, 0);
            d.scale.setScalar(0.8 + random() * 0.9);
        }, 3);
        strip.add(trees);
        strip.add(scatter(pole, plainMat, PERIOD / 40, (d, i) => d.position.set(9.5, -0.3, -PERIOD / 2 + i * 40)));
        land.add(strip);
    }
    return land;
}

// Far hills stand still while the near land rolls past: that is what the sun clears.
function buildFarHills() {
    const positions = [], index = [], segments = 220;
    for (const [layer, radius, high] of [[0, 520, 40], [1, 380, 23]]) {
        const start = positions.length / 3;
        for (let i = 0; i <= segments; i++) {
            const a = (i / segments) * Math.PI * 2, z = (i / segments) * PERIOD;
            const h = high * (0.3 + landNoise(5 + layer * 90, z, 24, 8) * 0.6 + landNoise(9 + layer * 90, z, 6, 9) * 0.16);
            positions.push(Math.sin(a) * radius, -12, Math.cos(a) * radius, Math.sin(a) * radius * 1.04, h, Math.cos(a) * radius * 1.04);
            if (i < segments) { const k = start + i * 2; index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(index);
    const hills = new THREE.Mesh(geo, inAir(new THREE.MeshBasicMaterial({ color: linear(0x2a2238), side: THREE.DoubleSide })));
    hills.frustumCulled = false;
    return hills;
}

// ─── TRUCK ───────────────────────────────────────────────────────────────────
// Faces -z. All measurements are in metres.
export function buildTruck(envMap) {
    const truck = new THREE.Group();
    const add = (geo, mat, x = 0, y = 0, z = 0, shadow = true) => {
        const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = shadow; truck.add(m); return m;
    };
    // Clearcoat: a glossy lacquer over deep teal paint, so the sunrise slides along it.
    const paint = inAir(new THREE.MeshPhysicalMaterial({ color: linear(0x0c5a66), metalness: 0.35, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.05, envMap, envMapIntensity: 1.5 }));
    const glass = inAir(new THREE.MeshPhysicalMaterial({ color: 0x05080b, roughness: 0.05, metalness: 0.1, clearcoat: 1, envMap, envMapIntensity: 1.6 }));
    const parts = inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35, envMap, envMapIntensity: 0.9 }));
    const wood = inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));

    const lampMat = (hex, power) => new THREE.MeshBasicMaterial({ color: linear(hex).multiplyScalar(power), fog: false });
    const headMat = lampMat(0xfff0cc, 3), tailMat = lampMat(0xff2010, 2), amberMat = lampMat(0xff9020, 1.6);
    const black = inAir(new THREE.MeshStandardMaterial({ color: linear(0x141619), roughness: 0.5, metalness: 0.2, envMap, side: THREE.DoubleSide }));
    const chrome = inAir(new THREE.MeshStandardMaterial({ color: linear(0xd5dade), roughness: 0.18, metalness: 1, envMap, envMapIntensity: 1.3 }));
    paint.side = THREE.DoubleSide;

    // Cab: curved panels, wraparound glass and seams, all cut from one skin (see shapes.js)
    const cab = cabParts();
    const finish = { paint, glass, dark: black, chrome, lamps: headMat, amber: amberMat };
    const whole = list => THREE.mergeBufferGeometries(list.map(g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; }));
    for (const [name, list] of Object.entries(cab)) add(whole(list), finish[name], 0, 0, 0, name === 'paint');
    add(bumper(), black);

    // Painted lettering on the doors
    const door = makeSign(512, 256, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.fillStyle = '#fff4e0'; g.font = '900 170px "Space Grotesk", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('AN', w / 2, 160);
        g.fillStyle = '#ffb35c'; g.fillRect(w / 2 - 105, 186, 210, 10);
    });
    const doorMat = inAir(new THREE.MeshStandardMaterial({ map: door, transparent: true, roughness: 0.4 }));
    for (const s of [-1, 1]) add(new THREE.PlaneGeometry(0.96, 0.48), doorMat, s * 1.216, 1.3, -3.47, false).rotation.y = s * Math.PI / 2;

    // Everything that never moves becomes one mesh.
    const fixed = [];
    const put = (...p) => fixed.push(p);
    for (const s of [-1, 1]) {
        put(box(0.14, 0.24, 7.6), 0x17181b, s * 0.45, 0.82, 0.4);                            // chassis rails
        put(hull([{ z: -4.18, w: 0.12, lo: 2.0, hi: 2.44, r: 0.05 }, { z: -4.1, w: 0.2, lo: 1.93, hi: 2.52, r: 0.08 }, { z: -4.02, w: 0.18, lo: 1.95, hi: 2.5, r: 0.08 }], 28, 10), 0x111214, s * 1.5, 0.05, 0.05);   // mirror
        put(bend([[s * 1.14, 2.66, -3.95], [s * 1.34, 2.72, -4.04], [s * 1.47, 2.6, -4.05], [s * 1.48, 2.45, -4.04]], 0.018), 0x111214);
        put(arch(0.64, 0.42), 0x111214, s * 1.0, 0.5, -3.45);                                 // round mudguards
        put(arch(0.62, 0.66), 0x111214, s * 0.92, 0.5, 2.0); put(arch(0.62, 0.66), 0x111214, s * 0.92, 0.5, 3.15);
        put(soft(0.3, 0.05, 0.5, 0.02), 0x2a2c30, s * 1.08, 0.42, -2.78);                      // step
        put(box(0.6, 0.5, 0.02), 0x0c0c0d, s * 0.92, 0.62, 3.62);                            // mudflap
        put(box(0.06, 0.16, 6.6), 0x0c5a66, s * 1.23, 1.17, 1.05);                           // deck edge
        put(box(0.02, 0.06, 6.4), 0xffa63d, s * 1.265, 1.17, 1.05);                          // reflective strip
        for (let i = 0; i < 6; i++) put(box(0.05, 0.62, 0.07), 0x9aa0a6, s * 1.22, 1.5, -1.95 + i * 1.18);   // stakes
        put(box(0.035, 0.07, 6.1), 0x9aa0a6, s * 1.22, 1.5, 1.0); put(box(0.035, 0.07, 6.1), 0x9aa0a6, s * 1.22, 1.78, 1.0);
        for (let i = 0; i < 3; i++) put(box(0.07, 0.07, 6.6), 0x202226, s * (0.2 + i * 0.35), 1.02, 1.05);
    }
    put(tube(0.31, 1.3, 20), 0xb9bec4, 1.0, 0.72, -1.35, Math.PI / 2);                        // fuel tank
    for (const dz of [-0.4, 0.4]) put(tube(0.325, 0.06, 20), 0x3a3d42, 1.0, 0.72, -1.35 + dz, Math.PI / 2);
    put(tube(0.07, 2.6, 12), 0xc4c8cc, 1.02, 2.1, -2.42); put(tube(0.1, 1.2, 12), 0x8b9096, 1.02, 1.85, -2.42);  // exhaust stack
    put(soft(2.46, 1.5, 0.08, 0.03), 0x23262b, 0, 1.95, -2.26);                               // headboard
    put(soft(0.6, 0.5, 0.9, 0.06), 0x1d1f23, -1.0, 0.72, -1.4);                               // battery box
    for (let i = 0; i < 12; i++) put(soft(0.2, 0.1, 6.7, 0.015, 1), i % 2 ? 0x6a5238 : 0x735a3e, -1.147 + i * 0.2085, 1.2, 1.05);                                          // deck
    for (let i = 0; i < 5; i++) put(box(0.07, 1.5, 0.05), 0x9aa0a6, -1.0 + i * 0.5, 1.95, -2.2);
    put(box(2.46, 0.2, 0.1), 0x202328, 0, 0.92, 4.42); put(box(2.2, 0.1, 0.08), 0x202328, 0, 0.55, 4.4);
    add(join(fixed), parts);

    for (const s of [-1, 1]) {
        add(soft(0.36, 0.13, 0.05, 0.03), tailMat, s * 0.98, 0.92, 4.485, false);
        add(soft(0.14, 0.05, 0.08, 0.02), amberMat, s * 0.75, 3.05, -3.78, false);
    }
    const plate = makeSign(256, 64, (g, w, h) => {
        g.fillStyle = '#f3ecd8'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b2a3a'; g.font = '700 44px Arial'; g.textAlign = 'center'; g.fillText('AN 2026', w / 2, 48);
    });
    add(new THREE.PlaneGeometry(0.62, 0.155), inAir(new THREE.MeshStandardMaterial({ map: plate, roughness: 0.6 })), 0, 0.92, 4.475, false);

    // Wheels: a turned tyre profile with a steel rim and nuts
    const profile = [[0.28, -0.13], [0.42, -0.14], [0.5, -0.11], [0.52, -0.06], [0.52, 0.06], [0.5, 0.11], [0.42, 0.14], [0.28, 0.13]].map(p => new THREE.Vector2(...p));
    const wheelParts = [[new THREE.LatheGeometry(profile, 28), 0x0d0d0e], [tube(0.29, 0.2, 22), 0xaab0b6], [tube(0.12, 0.29, 14), 0x4c5056]];
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; wheelParts.push([tube(0.022, 0.24, 6), 0x2b2d30, Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19]); }
    for (let i = 0; i < 30; i++) { const a = i * Math.PI / 15; wheelParts.push([box(0.03, 0.25, 0.035), 0x080808, Math.cos(a) * 0.52, 0, Math.sin(a) * 0.52, 0, -a, 0]); }
    const wheelGeo = join(wheelParts); wheelGeo.rotateZ(Math.PI / 2);
    const wheels = [];
    for (const s of [-1, 1]) for (const [z, twin] of [[-3.45, 0], [2.0, 1], [3.15, 1]])
        for (let i = 0; i <= twin; i++) wheels.push(add(wheelGeo, parts, s * (1.02 - i * 0.31), 0.52, z));

    // Ordinary wooden crates, strapped down
    const crateParts = (w, h, d, tone) => {
        const out = [[box(w - 0.08, h - 0.08, d - 0.08), 0x3a2817]];
        const planks = Math.round(h / 0.16);
        for (let i = 0; i < planks; i++) out.push([soft(w - 0.05, h / planks - 0.014, d - 0.05, 0.012, 1), tone, 0, -h / 2 + (i + 0.5) * h / planks, 0]);
        const slat = 0x8a6338;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push([soft(0.09, h, 0.09, 0.012, 1), slat, sx * (w / 2 - 0.045), 0, sz * (d / 2 - 0.045)]);
        for (const sy of [-1, 1]) for (const s of [-1, 1]) {
            out.push([soft(w, 0.09, 0.05, 0.012, 1), slat, 0, sy * (h / 2 - 0.045), s * (d / 2 - 0.02)]);
            out.push([soft(0.05, 0.09, d, 0.012, 1), slat, s * (w / 2 - 0.02), sy * (h / 2 - 0.045), 0]);
        }
        return out;
    };
    const cargo = [];
    const load = (w, h, d, x, z, tone, y = 1.25) => crateParts(w, h, d, tone).forEach(([g, c, px = 0, py = 0, pz = 0]) => cargo.push([g, c, x + px, y + h / 2 + py, z + pz]));
    load(1.05, 1.0, 1.2, -0.58, -1.45, 0x6d4b2a); load(1.05, 1.25, 1.2, 0.56, -1.45, 0x7a5531);
    load(1.05, 0.85, 1.15, -0.58, -0.15, 0x74522f); load(1.05, 1.0, 1.15, 0.56, -0.15, 0x684726);
    load(0.8, 0.6, 0.8, -0.55, -1.4, 0x7a5531, 2.26);
    load(1.05, 0.7, 1.05, -0.58, 1.05, 0x7a5531); load(1.05, 0.7, 1.05, 0.56, 1.05, 0x6d4b2a);
    add(join(cargo), wood);

    // The crate this whole story follows
    const hero = new THREE.Group();
    const edge = 1.25, half = edge / 2;
    const shell = new THREE.Mesh(soft(edge - 0.1, edge - 0.1, edge - 0.1, 0.05), inAir(new THREE.MeshStandardMaterial({ color: linear(0x0a2a33), roughness: 0.35, metalness: 0.4, emissive: linear(0x00a8c0), emissiveIntensity: 0.55, envMap })));
    shell.castShadow = true;
    const beams = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
        beams.push([soft(edge, 0.07, 0.07, 0.03), 0x00f2ff, 0, a * half, b * half]);
        beams.push([soft(0.07, edge, 0.07, 0.03), 0x00f2ff, a * half, 0, b * half]);
        beams.push([soft(0.07, 0.07, edge, 0.03), 0x00f2ff, a * half, b * half, 0]);
    }
    const beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    const label = makeSign(256, 256, (g, w, h) => {
        g.clearRect(0, 0, w, h); g.fillStyle = '#dffcff'; g.textAlign = 'center';
        g.font = '900 120px "Space Grotesk", Arial, sans-serif'; g.fillText('AN', w / 2, 140);
        g.font = '700 36px "Courier Prime", monospace'; g.fillText('CRATE 2026', w / 2, 196);
    });
    const labelMat = new THREE.MeshBasicMaterial({ map: label, transparent: true, fog: false });
    hero.add(shell, new THREE.Mesh(join(beams), beamMat));
    for (const [x, z, ry] of [[0, half - 0.04, 0], [half - 0.04, 0, Math.PI / 2], [-half + 0.04, 0, -Math.PI / 2]]) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), labelMat); l.position.set(x, 0, z); l.rotation.y = ry; hero.add(l);
    }
    const glow = new THREE.PointLight(0x20e8ff, 2.2, 9, 1.6);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: linear(0x18d8ee), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.scale.setScalar(4.2);
    hero.add(glow, halo);
    hero.position.set(0, 1.25 + half + 0.03, 3.0);
    truck.add(hero);

    // Headlight pools on the road, only needed before the sun is up
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 20), new THREE.MeshBasicMaterial({ map: softDot(), color: linear(0xffd9a0), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.06, -13);
    truck.add(pool);

    return { truck, wheels, hero, glow, halo, beamMat, pool, headMat };
}

// ─── DEPOT ───────────────────────────────────────────────────────────────────
// Its open door is the way into the warehouse scene. The door sits at z = 0.
function buildDepot() {
    const depot = new THREE.Group();
    const ribs = [], wall = 0x8d8a84;
    const W = 46, H = 12, door = 9, doorH = 6.4, sideW = (W - door) / 2;
    for (const s of [-1, 1]) {
        ribs.push([box(sideW, H, 0.5), wall, s * (door / 2 + sideW / 2), H / 2, -0.25]);
        for (let i = 0; i < 26; i++) ribs.push([box(0.22, H, 0.16), 0x76736d, s * (door / 2 + 1 + i * 0.7), H / 2, 0.06]);
        ribs.push([box(0.45, doorH, 0.7), 0xe59a2f, s * (door / 2 + 0.2), doorH / 2, 0]);
        ribs.push([box(0.5, H, 60), wall, s * W / 2, H / 2, -30]);
        ribs.push([box(0.4, doorH, 58), 0x2a2d38, s * (door / 2 + 0.6), doorH / 2, -29.6]);
    }
    ribs.push([box(door, H - doorH, 0.5), wall, 0, (H + doorH) / 2, -0.25]);
    ribs.push([box(door + 0.9, 0.5, 0.7), 0xe59a2f, 0, doorH + 0.2, 0]);
    ribs.push([box(W + 1, 0.5, 61), 0x4b4a4a, 0, H + 0.2, -30]);
    ribs.push([box(door + 2, 0.3, 58), 0x20222b, 0, doorH + 0.4, -29.6]);
    ribs.push([box(W + 4, 0.2, 80), 0x5a5550, 0, -0.07, -30]);
    const shell = new THREE.Mesh(join(ribs), inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1 })));
    shell.castShadow = shell.receiveShadow = true;
    depot.add(shell);

    const strips = [];
    for (let i = 0; i < 9; i++) strips.push([box(5.5, 0.08, 0.35), 0xbfe9ff, 0, doorH + 0.15, -4 - i * 6]);
    strips.push([box(door + 1, doorH, 0.1), 0x1d5d7c, 0, doorH / 2, -57]);
    depot.add(new THREE.Mesh(join(strips), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));

    const inside = new THREE.PointLight(0x9fdcff, 1.6, 45, 1.2); inside.position.set(0, 5, -8); depot.add(inside);
    const sign = makeSign(1024, 160, (g, w, h) => {
        g.fillStyle = '#123e47'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff1d8'; g.font = '800 104px "Space Grotesk", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('AN  ·  DEPOT 01', w / 2, 116);
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(15, 2.35), inAir(new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.35 })));
    board.position.set(0, 9.3, 0.2); depot.add(board);
    const spill = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: linear(0x6fc8f0), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    spill.scale.set(17, 12, 1); spill.position.set(0, 3.2, 1); depot.add(spill);
    return { depot, spill };
}

// ─── CAMERA ──────────────────────────────────────────────────────────────────
// Positions are relative to the truck. Between them the shot eases in and out,
// which gives the slow - fast - slow rhythm as you scroll.
const SHOTS = [
    { p: 0.00, pos: [-8.6, 1.35, -8.2], look: [0.2, 1.75, -0.4] },   // low and close, three-quarter front
    { p: 0.30, pos: [-9.6, 2.3, 4.5],   look: [0, 1.6, 0.6] },       // slides down the side
    { p: 0.56, pos: [-3.6, 3.0, 11.5],  look: [0, 1.9, -5] },        // swings behind: the crate, the road, the depot
    { p: 0.84, pos: [0, 3.5, 11.6],     look: [0, 2.5, -20] },       // straight down the road
    { p: 1.00, pos: [0, 3.2, 10.5],     look: [0, 2.8, -20] },
];
const posCurve = new THREE.CatmullRomCurve3(SHOTS.map(s => new THREE.Vector3(...s.pos)));
const lookCurve = new THREE.CatmullRomCurve3(SHOTS.map(s => new THREE.Vector3(...s.look)));
function shotAt(p) {
    let i = 0;
    while (i < SHOTS.length - 2 && p > SHOTS[i + 1].p) i++;
    const f = clamp01((p - SHOTS[i].p) / (SHOTS[i + 1].p - SHOTS[i].p));
    const eased = lerp(f, f * f * f * (f * (f * 6 - 15) + 10), 0.7);
    return (i + eased) / (SHOTS.length - 1);
}

// ─── PUBLIC ──────────────────────────────────────────────────────────────────
export function createSunrise(renderer, { lite = false } = {}) {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.2, 1200);
    const sky = buildSky(); scene.add(sky, buildFarHills());
    const land = buildLand(lite); scene.add(land);

    const key = new THREE.DirectionalLight(0xffffff, 1);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(lite ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -16, right: 16, top: 12, bottom: -10, near: 1, far: 140 });
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
    const fill = new THREE.HemisphereLight(0xffffff, 0x806040, 1);
    const bounce = new THREE.DirectionalLight(linear(0xa9c4e8), 0.9); bounce.position.set(-10, 6, -9);   // sky light on the shaded side
    scene.add(key, key.target, fill, bounce);

    const SUN_AZIMUTH = new THREE.Vector2(0.42, 0.91).normalize();    // x, z
    function setSun(rise) {
        const elevation = lerp(-0.045, 0.125, rise), warm = smooth(0.1, 0.9, rise);
        skyUniforms.uSunDir.value.set(SUN_AZIMUTH.x * Math.cos(elevation), Math.sin(elevation), SUN_AZIMUTH.y * Math.cos(elevation));
        skyUniforms.uZenith.value.copy(DAWN.zenith).lerp(GOLD.zenith, warm);
        skyUniforms.uHorizon.value.copy(DAWN.horizon).lerp(GOLD.horizon, warm);
        skyUniforms.uGlow.value.copy(DAWN.glow).lerp(GOLD.glow, warm);
        skyUniforms.uSunCol.value.copy(DAWN.sun).lerp(GOLD.sun, warm);
        skyUniforms.uMie.value = lerp(0.25, 0.6, warm);
        key.color.copy(DAWN.key).lerp(GOLD.key, warm);
        key.intensity = smooth(0.35, 0.85, rise) * 4.2;
        key.position.copy(skyUniforms.uSunDir.value).setY(Math.max(0.13, Math.sin(elevation))).multiplyScalar(60);
        fill.color.copy(skyUniforms.uZenith.value).lerp(skyUniforms.uHorizon.value, 0.45);
        fill.groundColor.setRGB(0.3, 0.17, 0.08);
        fill.intensity = lerp(0.7, 1.5, warm);
        return warm;
    }

    // Photograph the finished sky once so paint and glass have something to reflect.
    setSun(1);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const skyOnly = new THREE.Scene(); skyOnly.add(sky);
    const envMap = pmrem.fromScene(skyOnly, 0, 0.1, 1000).texture;
    pmrem.dispose();
    scene.add(sky);

    const rig = buildTruck(envMap); scene.add(rig.truck);
    const { depot, spill } = buildDepot(); scene.add(depot);

    // Dust kicked up behind the wheels
    const dustCount = lite ? 70 : 190, dustPos = new Float32Array(dustCount * 3), dustSeed = Array.from({ length: dustCount }, makeRandom(77));
    const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({ map: softDot(), color: linear(0xf0b878), size: 1.5, transparent: true, opacity: 0.11, depthWrite: false, fog: false });
    const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; scene.add(dust);

    // Low morning mist lying in the fields
    const mist = [], random = makeRandom(91);
    for (let i = 0; i < (lite ? 7 : 16); i++) {
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), transparent: true, opacity: 0.2, depthWrite: false, fog: false }));
        m.scale.set(50 + random() * 50, 5 + random() * 5, 1);
        m.userData = { x: (random() < 0.5 ? -1 : 1) * (28 + random() * 95), z: random() * PERIOD, y: 1.5 + random() * 3 };
        mist.push(m); scene.add(m);
    }

    let travelled = 0, lastDepot = DEPOT_START;
    const pos = new THREE.Vector3(), look = new THREE.Vector3();

    return {
        scene, camera,
        // seconds: clock, dt: frame time, rise: 0 before dawn to 1 golden, p: 0 to 1 scroll through the scene
        update({ seconds, dt, rise, p, mouseX = 0, mouseY = 0, width, height }) {
            const warm = setSun(rise);
            skyUniforms.uTime.value = seconds;

            // Ground rolls by: gentle cruising, plus whatever distance scrolling covers.
            const depotZ = lerp(DEPOT_START, DEPOT_END, p < 0.5 ? 2 * p * p * 0.9 : 1 - (1 - p) * (1 - p) * 2.2);
            const moved = CRUISE * dt * (1 - smooth(0.6, 0.92, p)) + (depotZ - lastDepot);
            lastDepot = depotZ;
            travelled += moved;
            land.position.z = mod(travelled + PERIOD / 2, PERIOD) - PERIOD / 2;
            depot.position.z = depotZ;
            spill.material.opacity = 0.45 * (1 - smooth(0.8, 0.95, p));

            rig.wheels.forEach(w => { w.rotation.x -= moved / 0.52; });
            rig.truck.position.y = Math.sin(seconds * 7.1) * 0.006 + Math.sin(seconds * 11.3) * 0.004;
            rig.truck.rotation.z = Math.sin(seconds * 2.3) * 0.0035;

            const pulse = 0.85 + Math.sin(seconds * 2.2) * 0.15;
            rig.glow.intensity = lerp(3.2, 2.0, warm) * pulse;
            rig.halo.material.opacity = lerp(0.5, 0.3, warm) * pulse;
            rig.beamMat.color.setScalar(1.6 * pulse);
            rig.pool.material.opacity = 0.28 * (1 - warm);
            rig.headMat.color.copy(linear(0xfff0cc)).multiplyScalar(lerp(3, 1.4, warm));

            for (let i = 0; i < dustCount; i++) {
                const s = dustSeed[i], life = (seconds * (0.35 + s * 0.3) + s * 97) % 1, side = i % 2 ? 1 : -1;
                dustPos[i * 3] = side * (1 + life * (0.6 + s * 2.4));
                dustPos[i * 3 + 1] = 0.15 + life * (0.5 + s * 1.3);
                dustPos[i * 3 + 2] = 3.4 + life * 11 * (0.5 + s);
            }
            dustGeo.attributes.position.needsUpdate = true;
            dustMat.opacity = 0.11 * warm * (1 - smooth(0.7, 0.9, p));

            mist.forEach(m => {
                const z = mod(m.userData.z + travelled, PERIOD) - PERIOD / 2;
                m.position.set(m.userData.x, m.userData.y, z);
                m.material.color.copy(skyUniforms.uHorizon.value).lerp(skyUniforms.uGlow.value, 0.35);
                m.material.opacity = 0.2 * (1 - Math.abs(z) / (PERIOD / 2)) * (1 - 0.35 * warm);
            });

            // Camera: portrait screens stand further back and keep the truck below the words.
            const portrait = height > width, t = shotAt(p);
            posCurve.getPoint(t, pos); lookCurve.getPoint(t, look);
            const back = portrait ? lerp(1.75, 1, smooth(0.55, 0.85, p)) : 1;
            camera.position.set(look.x + (pos.x - look.x) * back + mouseX * 0.35, pos.y + mouseY * 0.2, look.z + (pos.z - look.z) * back);
            camera.lookAt(look);
            camera.fov = lerp(40, 52, smooth(0.45, 0.9, p));
            camera.aspect = width / height;
            const shift = 1 - smooth(0.3, 0.6, p);
            camera.setViewOffset(width, height, portrait ? 0 : -width * 0.235 * shift, portrait ? -height * 0.2 * shift : -height * 0.06 * shift, width, height);
            camera.updateProjectionMatrix();
            sky.position.copy(camera.position);
        },
    };
}
