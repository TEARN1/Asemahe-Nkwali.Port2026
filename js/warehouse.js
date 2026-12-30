// Scene 2 onwards of "Follow the crate": a working warehouse built from the CV.
// The counts are real and meant to be counted: 136 pick lights (product codes),
// 6 bottling lines, 300 dispatch lights (healthcare sites). Bars on the planning
// board are an example, not real production data.
// The entrance is at z = 0 and everything runs towards -z. Units are metres.
import * as THREE from './vendor/three-r136.min.js';
import { lerp, clamp01, smooth, mod, makeRandom, linear, join, box, tube, scatter, makeSign, softDot } from './kit.js';
import { forkliftParts, bottleSmall, capGeometry, hull, soft, bend } from './shapes.js';
import { createCrew } from './people.js';
import { journey, SHELF, EXIT_Z, DOCK } from './journey.js';
import { buildTruck } from './sunrise.js';

const HALF = 20, HIGH = 11, END = -200;
const LINE_X = [5.6, 9.4, 13.2, -5.6, -9.4, -13.2];
const LINE_START = -96, LINE_END = -126;

const TEAL = 0x0c5a66, AMBER = 0xf0a030, STEEL = 0x8b9299, DARK = 0x23272e, BLUE = 0x2a5f9e;

// Where the camera stands for each part of the page (matched by data-shot in index.html).
const SHOTS = {
    door:       { pos: [0, 3.2, 1],       look: [0, 2.6, -20],     crate: -13 },
    receiving:  { pos: [-3.2, 3.2, -5],   look: [2.1, 0.9, -15.2], crate: -13 },
    checking:   { pos: [4.2, 3.0, -4],    look: [-6, 1.5, -20],    crate: -15 },
    stock:      { pos: [-2.5, 2.5, -28.4], look: [1.9, 1.7, -39],  crate: SHELF.z },
    picking:    { pos: [1.9, 2.3, -62],   look: [-3.0, 1.5, -78],  crate: -72 },
    production: { pos: [-0.7, 1.8, -93.4], look: [1.9, 1.42, -98.5], crate: -104 },
    planning:   { pos: [0, 5.2, -99],     look: [0, 5.4, -131],    crate: -114 },
    systems:    { pos: [0, 2.7, -134],    look: [0, 2.6, -154],    crate: -144 },
    projects:   { pos: [1.4, 3.2, -139],  look: [-3, 2.6, -158],   crate: -150 },
    training:   { pos: [0, 4.6, -156],    look: [0, 1.4, -176],    crate: -168 },
    dispatch:   { pos: [4.5, 7.4, -159],  look: [-1.2, 0, -177],   crate: -177 },
    loading:    { pos: [-6.8, 3.3, -181.5], look: [0.6, 1.5, -195], crate: -188.5 },
    delivered:  { pos: [-2.0, 2.6, -181], look: [0.6, 2.3, -197],  crate: -188.5 },
};

// Built a room at a time, with a pause for the page to breathe after each one.
const breathe = () => new Promise(done => setTimeout(done, 12));
export async function createWarehouse(renderer, { lite = false } = {}) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color();
    scene.fog = new THREE.FogExp2(0xffffff, 0.011);
    const camera = new THREE.PerspectiveCamera(52, 1, 0.2, 260);
    const ticks = [];                                  // everything that moves
    const far = [];                                    // [object, metres]: not drawn from further away than this
    // What paint, glass and bottles reflect: a dim hall with rows of bright lamps
    const hall = new THREE.Scene(); hall.background = linear(0x39424c);
    const lampGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 7.4, 6.4) });
    for (const x of [-6, 0, 6]) { const l = new THREE.Mesh(box(0.7, 0.1, 30), lampGlow); l.position.set(x, 7, 0); hall.add(l); }
    const maker = new THREE.PMREMGenerator(renderer), envMap = maker.fromScene(hall, 0.02).texture; maker.dispose();
    scene.environment = envMap;
    const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.2, envMapIntensity: 0.45 });
    const lacquer = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 0.8 });
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
    const fixed = [], lamps = [];                      // merged into two meshes at the end
    const put = (...p) => fixed.push(p);
    const shine = part => lamps.push(part);
    const random = makeRandom(12);
    const dummy = new THREE.Object3D();
    const panel = (texture, w, h, x, y, z, ry = 0, bright = 1) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, color: new THREE.Color().setScalar(bright) }));
        m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
    };

    // ─── BUILDING ────────────────────────────────────────────────────────────
    const floorMap = makeSign(512, 512, (g) => {
        g.fillStyle = '#6d6f72'; g.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 5200; i++) { const v = 90 + random() * 45; g.fillStyle = `rgba(${v},${v},${v + 3},0.35)`; g.fillRect(random() * 512, random() * 512, 1 + random() * 3, 1 + random() * 2); }
        g.strokeStyle = 'rgba(30,30,34,0.5)'; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512);
    });
    floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping; floorMap.repeat.set(8, 40);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, -END + 10), new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.55, metalness: 0.15 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, END / 2 + 5); floor.receiveShadow = true; scene.add(floor);

    for (const s of [-1, 1]) {
        put(box(0.2, HIGH, -END + 10), 0x7f8a92, s * HALF, HIGH / 2, END / 2 + 5);
        put(box(0.22, 1.4, -END + 10), TEAL, s * (HALF - 0.02), 0.7, END / 2 + 5);
        put(box(0.12, 0.012, -END), AMBER, s * 3.1, 0.008, END / 2);                    // aisle lines
        for (let z = -4; z > END; z -= 12) put(box(0.35, HIGH, 0.35), 0x59626b, s * (HALF - 0.4), HIGH / 2, z);
        for (let z = -10; z > END; z -= 12) shine([box(0.05, 1.1, 7), 0xcfe6f5, s * (HALF - 0.12), 8.6, z]);   // high windows
    }
    put(box(HALF * 2, 0.2, -END + 10), 0x4c545c, 0, HIGH + 0.9, END / 2 + 5);
    for (let z = -4; z > END; z -= 6) {                                                    // roof trusses
        put(box(HALF * 2, 0.16, 0.16), 0x5d666e, 0, HIGH + 0.6, z);
        put(box(HALF * 2, 0.14, 0.14), 0x5d666e, 0, HIGH - 0.4, z);
        for (let x = -HALF + 1; x < HALF; x += 2) put(box(0.07, 1.35, 0.07), 0x5d666e, x + 0.5, HIGH + 0.1, z, 0, 0, (x / 2) % 2 ? 0.75 : -0.75);
    }
    for (let z = -7; z > END; z -= 12) for (const x of [-10, 0, 10]) {
        shine([box(0.3, 0.06, 4), 0xfff3dc, x, HIGH - 0.7, z]); put(box(0.42, 0.1, 4.1), 0x3a4047, x, HIGH - 0.62, z);
    }
    // Entrance wall, seen if you look back, and the far wall with three dock doors
    for (const s of [-1, 1]) put(box(HALF - 4.5, HIGH, 0.3), 0x7f8a92, s * (4.5 + (HALF - 4.5) / 2), HIGH / 2, 0);
    put(box(9, HIGH - 6.4, 0.3), 0x7f8a92, 0, 6.4 + (HIGH - 6.4) / 2, 0);
    put(box(HALF * 2, HIGH - 4.8, 0.3), 0x7f8a92, 0, 4.8 + (HIGH - 4.8) / 2, END + 4);
    for (const x of [-16.1, -5.5, 5.5, 16.1]) put(box(Math.abs(x) > 10 ? 7.8 : 5, 4.8, 0.3), 0x7f8a92, x, 2.4, END + 4);

    const board = (title, line, z, y = 6.7) => {
        const t = makeSign(1024, 220, (g, w, h) => {
            g.fillStyle = '#10333b'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0a030'; g.fillRect(0, 0, 16, h);
            g.fillStyle = '#fff4e0'; g.font = '800 92px "Space Grotesk", Arial, sans-serif'; g.fillText(title, 50, 104);
            g.fillStyle = '#b9dfe6'; g.font = '600 46px "Space Grotesk", Arial, sans-serif'; g.fillText(line, 52, 176);
        });
        panel(t, 8.4, 1.8, 0, y, z);
        put(box(8.6, 2, 0.1), 0x1a2228, 0, y, z - 0.07);
        for (const s of [-1, 1]) put(box(0.05, HIGH - y - 1, 0.05), STEEL, s * 3.6, (HIGH + y + 1) / 2, z - 0.07);
    };

    await breathe();
    // ─── PEOPLE AND FORKLIFTS ────────────────────────────────────────────────
    const crew = createCrew(scene, envMap, { lite });
    let hired = 0;
    const walk = (x, z, x2, z2, pace = 0.85) => { hired++; crew.add({ who: 'abacab'[hired % 6], route: [x, z, x2, z2], pace, phase: hired * 7.3, extra: hired % 2 === 0 }); };
    const stand = (x, z, turn, who = 'c', clip = 'idle') => crew.add({ who, clip, at: [x, 0, z], turn });

    // A handheld scanner for the person who checks the crate in
    const scanner = () => new THREE.Mesh(join([[soft(0.07, 0.06, 0.17, 0.02), 0xf0a030, 0, 0.05, 0.05], [soft(0.055, 0.035, 0.03, 0.01), 0x40100c, 0, 0.05, 0.14], [soft(0.045, 0.13, 0.05, 0.02), 0x1c2126, 0, -0.03, 0, 0.25]]), solid);
    const lift = forkliftParts(AMBER);
    // The inner mast slides up with the forks, like the real thing
    const mast = join([-1, 1].flatMap(k => [[soft(0.055, 2.15, 0.08, 0.015), 0xb4bbc1, k * 0.215, 1.2, -0.9], [soft(0.03, 2.1, 0.05, 0.01), 0x2c3136, k * 0.17, 1.2, -0.9]]).concat([[soft(0.5, 0.08, 0.08, 0.02), 0x2c3136, 0, 2.24, -0.9], [soft(0.5, 0.06, 0.06, 0.02), 0x2c3136, 0, 0.2, -0.9]]));
    const loadParts = [[soft(1.2, 0.12, 1.0, 0.02), 0x8a6338, 0, 0.13, -1.6]];
    for (const x of [-0.29, 0.29]) for (const z of [-1.84, -1.36]) for (const y of [0.43, 0.92]) loadParts.push([soft(0.56, 0.47, 0.46, 0.02), y > 0.5 ? 0xb58b56 : 0xa87b48, x, y, z]);
    const load = join(loadParts);
    function forklift(route, pace, liftTo) {
        const g = new THREE.Group(), body = new THREE.Mesh(lift.body, lacquer), fork = new THREE.Mesh(lift.forks, solid);
        const goods = new THREE.Mesh(load, solid); goods.castShadow = true; fork.add(goods);
        crew.add({ who: 'b', clip: 'sit', parent: g, at: [0, 0.06, 0.2], turn: Math.PI });
        body.castShadow = fork.castShadow = true; const inner = new THREE.Mesh(mast, solid); g.add(body, fork, inner); scene.add(g);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa020 })); beacon.position.set(0, 2.45, 0.5); g.add(beacon);
        far.push([g, 75]);
        const [a, b] = route.map(p => new THREE.Vector3(p[0], 0, p[1]));
        const facing = Math.atan2(a.x - b.x, a.z - b.z);
        ticks.push(t => {
            const c = mod(t * pace, 1);                 // drive in, lift, back out, lower
            g.position.lerpVectors(a, b, smooth(0, 0.35, c) - smooth(0.6, 0.95, c));
            g.rotation.y = facing;
            fork.position.y = liftTo * (smooth(0.33, 0.45, c) - smooth(0.5, 0.6, c));
            inner.position.y = fork.position.y * 0.55;
            beacon.material.color.setHex(Math.sin(t * 9) > 0 ? 0xffb030 : 0x5a3408);
        });
    }

    await breathe();
    // ─── 1. RECEIVING ────────────────────────────────────────────────────────
    board('1  RECEIVING', 'Freight handling', -5);
    const parked = buildTruck(envMap);
    parked.hero.visible = false; scene.add(parked.truck);
    for (let i = 0; i < 4; i++) put(box(0.12, 0.012, 10), 0xe8e2d0, DOCK.x - 1.7 + i * 3.4, 0.008, DOCK.z);
    const pallet = (x, z, high, tone) => {
        put(box(1.2, 0.13, 1.0), 0x8a6338, x, 0.08, z);
        for (let k = 0; k < high; k++) { for (const bx of [-0.285, 0.285]) for (const bz of [-0.235, 0.235]) put(soft(0.55, 0.52, 0.45, 0.02, 1), (k + (bx > 0)) % 2 ? tone : 0xb58b56, x + bx, 0.42 + k * 0.54, z + bz); put(box(0.3, 0.2, 0.01), 0xf4efe4, x, 0.42 + k * 0.54, z + 0.465); }
    };
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) if (random() > 0.12) pallet(-6 - r * 2.6, -8 - c * 2.7, 1 + Math.floor(random() * 3), [0xa87b48, 0x9c7446, 0xc49a63][c % 3]);
    forklift([[13.5, -21.5], [13.5, -15]], 0.07, 1.0);
    forklift([[-3.9, -21], [-12.4, -21]], 0.055, 0.5);
    crew.add({ who: 'c', clip: 'idle', at: [-1.7, 0, -14.3], turn: 0.92, tool: scanner() }); walk(17.2, -8, 17.2, -20); walk(-4.4, -9, -4.4, -18, 0.7);

    await breathe();
    // ─── 2. STOCK CONTROL ────────────────────────────────────────────────────
    // Tags show stock rotation: red expires first and is moved first.
    board('2  STOCK CONTROL', 'System against floor, every day', -27);
    const RACK_Z0 = -31, BAYS = 10, BAY = 2.9, LEVELS = 4;
    const rackCrates = [];
    for (const x of [-4.7, -9.2, -13.7, 4.7, 9.2, 13.7]) {
        for (let b = 0; b <= BAYS; b++) for (const s of [-0.5, 0.5]) put(box(0.1, 8, 0.1), BLUE, x + s, 4, RACK_Z0 - b * BAY);
        for (let l = 0; l < LEVELS; l++) {
            const y = l * 1.95 + (l ? 0.1 : 0);
            if (l) for (const s of [-0.5, 0.5]) put(box(0.07, 0.14, BAYS * BAY), 0xe07020, x + s, y, RACK_Z0 - BAYS * BAY / 2);
            for (let b = 0; b < BAYS; b++) for (const k of [-0.68, 0.68]) if (random() > 0.1 && !(x === SHELF.x && l === 1 && Math.abs(RACK_Z0 - (b + 0.5) * BAY + k - SHELF.z) < 0.3))
                rackCrates.push({ x, y: y + 0.12, z: RACK_Z0 - (b + 0.5) * BAY + k, h: 0.9 + random() * 0.55, left: Math.floor(random() * 3) });
        }
    }
    const tones = [0xb58b56, 0xa87b48, 0x5f7f92, 0xc9a878, 0x6f8f80].map(linear);
    const carton = makeSign(256, 256, (g) => {
        g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(120,90,60,${random() * 0.12})`; g.fillRect(random() * 256, random() * 256, 1 + random() * 26, 1); }
        g.fillStyle = 'rgba(70,45,25,0.55)'; g.fillRect(0, 126, 256, 3); g.fillRect(126, 0, 3, 256);          // four boxes to a layer
        g.fillStyle = 'rgba(255,240,205,0.8)'; for (const x of [56, 184]) g.fillRect(x, 0, 14, 256);           // tape
        g.strokeStyle = 'rgba(70,45,25,0.5)'; g.lineWidth = 7; g.strokeRect(0, 0, 256, 256);
        for (const [x, y] of [[84, 150], [212, 22]]) { g.fillStyle = '#fbfaf5'; g.fillRect(x - 6, y, 40, 28); g.fillStyle = '#222'; for (let k = 0; k < 9; k++) g.fillRect(x - 2 + k * 3.6, y + 5, 1 + (k % 3), 14); }
    });
    const crates = scatter(soft(1, 1, 1, 0.025, 2), new THREE.MeshStandardMaterial({ map: carton, roughness: 0.85, envMapIntensity: 0.4 }), rackCrates.length, (d, i) => {
        const c = rackCrates[i]; d.position.set(c.x, c.y + c.h / 2, c.z); d.scale.set(1.0, c.h, 1.15);
    });
    rackCrates.forEach((c, i) => crates.setColorAt(i, tones[i % tones.length])); crates.castShadow = !lite; scene.add(crates);
    const wrapped = rackCrates.filter((_, i) => i % 3 === 0);                               // some pallets in shrink wrap
    scene.add(scatter(soft(1.05, 1.03, 1.21, 0.06, 2), new THREE.MeshStandardMaterial({ color: linear(0xdfeaf0), transparent: true, opacity: 0.26, roughness: 0.16, envMapIntensity: 1.8, depthWrite: false }), wrapped.length, (d, i) => { const c = wrapped[i]; d.position.set(c.x, c.y + c.h / 2, c.z); d.scale.set(1, c.h, 1); }));
    scene.add(scatter(soft(1.1, 0.12, 1.2, 0.02, 1), new THREE.MeshStandardMaterial({ color: linear(0x8a6338), roughness: 0.9 }), rackCrates.length, (d, i) => { const c = rackCrates[i]; d.position.set(c.x, c.y - 0.02, c.z); }));
    const FEFO = [linear(0xff3020), linear(0xffb020), linear(0x30d070)];
    const tags = scatter(box(0.03, 0.2, 0.34), new THREE.MeshBasicMaterial(), rackCrates.length, (d, i) => {
        const c = rackCrates[i]; d.position.set(c.x - Math.sign(c.x) * 0.52, c.y + c.h * 0.55, c.z);
    });
    const tint = new THREE.Color();
    const paintTags = t => {
        rackCrates.forEach((c, i) => tags.setColorAt(i, tint.copy(FEFO[c.left]).multiplyScalar(c.left ? 0.75 : 1.1 + Math.sin(t * 3 + c.z) * 0.7)));
        tags.instanceColor.needsUpdate = true;
    };
    paintTags(0); ticks.push(paintTags); scene.add(tags);
    walk(-3.6, -44, -3.6, -58, 0.7); walk(3.7, -58, 3.7, -42, 0.8);
    forklift([[7, -61], [7, -46]], 0.05, 2.9);                                            // up to the high shelves

    await breathe();
    // ─── 3. PICKING ──────────────────────────────────────────────────────────
    // 136 bins = 2 sides x 17 columns x 4 levels. Each has its own light.
    board('3  PICKING', '136 product codes', -64);
    const bins = [];
    for (const s of [-1, 1]) for (let c = 0; c < 17; c++) for (let l = 0; l < 4; l++) bins.push({ s, x: s * (4.6 + l * 0.12), y: 0.45 + l * 0.52, z: -67.5 - c * 1.2 });
    for (const s of [-1, 1]) {
        for (let c = 0; c <= 17; c++) put(box(1.3, 2.7, 0.05), 0x59626b, s * 5.0, 1.35, -66.9 - c * 1.2);
        for (let l = 0; l < 4; l++) put(box(1.2, 0.05, 20.4), STEEL, s * (5.0 + l * 0.1), 0.24 + l * 0.52, -77.1, 0, 0, s * 0.09);
        put(box(1.4, 0.4, 20.4), TEAL, s * 5.1, 2.65, -77.1);
        put(box(0.9, 0.08, 20.4), 0x33393f, s * 3.6, 0.78, -77.1);                          // pick-to belt
        for (let c = 0; c < 9; c++) put(box(0.08, 0.76, 0.08), 0x33393f, s * 3.6, 0.38, -67.4 - c * 2.4);
    }
    const binColors = [0xc0392b, 0x2a6fb0, 0x2f9e6e, 0xe0a030, 0x7a5aa8, 0xd8d2c4].map(linear);
    const binMesh = scatter(box(0.75, 0.3, 0.95), new THREE.MeshStandardMaterial({ roughness: 0.55 }), bins.length, (d, i) => d.position.set(bins[i].x + bins[i].s * 0.3, bins[i].y, bins[i].z));
    bins.forEach((b, i) => binMesh.setColorAt(i, binColors[(i * 5 + (i >> 2)) % binColors.length])); scene.add(binMesh);
    const picks = scatter(box(0.05, 0.1, 0.24), new THREE.MeshBasicMaterial(), bins.length, (d, i) => d.position.set(bins[i].x - bins[i].s * 0.12, bins[i].y + 0.2, bins[i].z));
    const on = linear(0x40ff90).multiplyScalar(1.8), off = linear(0x1d6b46);
    const lightPicks = t => {
        const step = Math.floor(t * 1.6);
        for (let i = 0; i < bins.length; i++) picks.setColorAt(i, (i * 7919 + step * 31) % 11 === 0 ? on : off);
        picks.instanceColor.needsUpdate = true;
    };
    lightPicks(0); ticks.push(lightPicks); scene.add(picks);
    const totes = new THREE.InstancedMesh(join([[box(0.55, 0.32, 0.8), 0x2a6fb0], [box(0.6, 0.05, 0.85), 0x3f8fd8, 0, 0.16, 0], [box(0.4, 0.2, 0.55), 0xd8b070, 0, 0.16, 0]]), solid, 16);
    totes.frustumCulled = false; scene.add(totes);
    ticks.push(t => {
        for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1; dummy.position.set(s * 3.6, 0.99, -67 - mod(t * 0.7 + (i >> 1) * 2.55, 20.4)); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); totes.setMatrixAt(i, dummy.matrix); }
        totes.instanceMatrix.needsUpdate = true;
    });
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1; walk(s * 2.75, -68 - i * 2.8, s * 2.75, -72 - i * 2.8, 0.55); }

    await breathe();
    // ─── 4. PRODUCTION: SIX LINES ────────────────────────────────────────────
    board('4  PRODUCTION', 'Six bottling lines', -88, 8.6);
    const length = LINE_START - LINE_END, FILL_Z = LINE_START - 6.5;
    const wheelsOfBottles = [];
    LINE_X.forEach((x, n) => {
        put(box(0.72, 0.12, length), 0x9aa2a9, x, 1.0, (LINE_START + LINE_END) / 2);
        for (const s of [-1, 1]) put(box(0.04, 0.16, length), 0xd5dade, x + s * 0.38, 1.16, (LINE_START + LINE_END) / 2);
        for (let z = LINE_START - 1; z > LINE_END; z -= 3) for (const s of [-1, 1]) put(box(0.07, 0.98, 0.07), 0x6a737b, x + s * 0.3, 0.49, z);
        // Filler: a housing with a turning wheel of bottles
        put(tube(1.15, 0.9, 28), 0xc5cbd0, x, 0.45, FILL_Z); put(tube(1.2, 0.5, 28), 0xc5cbd0, x, 2.75, FILL_Z); put(tube(0.2, 1.7, 14), 0xe4e8ea, x, 1.7, FILL_Z);
        put(tube(0.09, 5, 8), 0xb9c0c6, x + 0.5, 5.4, FILL_Z); put(tube(1.21, 0.1, 28), AMBER, x, 2.52, FILL_Z);
        // Labeller and packer
        put(box(1.3, 1.6, 2.2), 0xdfe4e6, x, 1.75, LINE_START - 12); put(box(1.32, 0.3, 2.22), TEAL, x, 2.3, LINE_START - 12);
        put(box(1.6, 2.4, 2.8), 0xdfe4e6, x, 1.9, LINE_END + 2.4); put(box(1.62, 0.3, 2.82), AMBER, x, 2.8, LINE_END + 2.4);
        shine([box(0.5, 0.3, 0.03), 0x59e0ff, x, 1.9, LINE_START - 10.88]);
        const plate = makeSign(256, 128, (g, w, h) => { g.fillStyle = '#10333b'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff4e0'; g.font = '800 62px "Space Grotesk", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('LINE ' + (n + 1), w / 2, 86); });
        panel(plate, 1.3, 0.65, x, 3.4, LINE_START - 5.2);
        wheelsOfBottles.push(x);
        shine([tube(0.07, 0.2, 10), 0x40ff80, x + 0.8, 3.15, FILL_Z]); shine([tube(0.07, 0.2, 10), 0x6a4a10, x + 0.8, 3.37, FILL_Z]);
    });
    stand(1.45, -96.4, Math.PI + 0.35 + Math.PI, 'a', 'drink');            // trying the drink: the liquid moves with the bottle
    // Syrup tanks behind the lines
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        put(tube(1.35, 5.4, 28), 0xc9cfd4, s * 17.4, 3.3, -100 - i * 7); put(new THREE.SphereGeometry(1.35, 24, 8, 0, 6.3, 0, 1.57), 0xd8dde1, s * 17.4, 6.0, -100 - i * 7);
        put(tube(1.38, 0.12, 28), TEAL, s * 17.4, 4.6, -100 - i * 7); put(tube(0.08, 12, 8), 0xb9c0c6, s * 11.6, 7.7, -100 - i * 7, 0, 0, Math.PI / 2);
    }
    const perLine = lite ? 34 : 68, wheelSize = 14, total = 6 * (perLine + wheelSize);
    const shape = bottleSmall();
    const bottles = new THREE.InstancedMesh(shape.liquid, new THREE.MeshStandardMaterial({ roughness: 0.15, envMapIntensity: 0.9 }), total);
    const glass = new THREE.InstancedMesh(shape.glass, new THREE.MeshStandardMaterial({ color: linear(0xd8efe6), roughness: 0.05, transparent: true, opacity: 0.3, envMapIntensity: 2, depthWrite: false }), total);
    const caps = new THREE.InstancedMesh(tube(0.062, 0.05, 12), new THREE.MeshStandardMaterial({ color: linear(0xd8a020), metalness: 0.7, roughness: 0.35 }), total);
    const labels = new THREE.InstancedMesh(tube(0.147, 0.14, 14), new THREE.MeshStandardMaterial({ color: linear(0xc8321e), roughness: 0.6 }), total);
    caps.geometry.translate(0, 0.985, 0); labels.geometry.translate(0, 0.485, 0);
    const batch = [bottles, glass, caps, labels];
    batch.forEach(m => { m.frustumCulled = false; scene.add(m); });
    // From far off a bottle is a few pixels high, so a plain shape will do
    shape.liquid.computeBoundingBox();
    const { min, max } = shape.liquid.boundingBox, plainBottle = tube(max.x * 0.7, max.y - min.y, 7, max.x); plainBottle.translate(0, (max.y + min.y) / 2, 0);
    const showBottles = z => {
        const ahead = z - LINE_START, seen = z > LINE_END - 12 && ahead < 110, near = ahead < 32;
        batch.forEach(m => { m.visible = seen && (near || m === bottles); });
        bottles.geometry = near ? shape.liquid : plainBottle;
    };
    const HIDE = new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001), LABEL_Z = LINE_START - 12;
    const place = (i, filled, labelled) => {                 // empty, then filled and capped, then labelled
        glass.setMatrixAt(i, dummy.matrix); bottles.setMatrixAt(i, filled ? dummy.matrix : HIDE); caps.setMatrixAt(i, filled ? dummy.matrix : HIDE); labels.setMatrixAt(i, labelled ? dummy.matrix : HIDE);
    };
    const drinks = [0x7a2a12, 0xe06a10, 0x2f9e4e, 0x7a2a12, 0xd8b020, 0x3f8fd8].map(linear);
    for (let i = 0; i < total; i++) bottles.setColorAt(i, drinks[Math.floor(i / (perLine + wheelSize))]);
    ticks.push(t => {
        if (!bottles.visible) return;
        let i = 0;
        LINE_X.forEach((x, n) => {
            const speed = 1.5 + (n % 3) * 0.25;
            for (let k = 0; k < perLine; k++) {
                let z = LINE_START - mod(t * speed + k * (length / perLine), length);
                dummy.position.set(x, 1.06, z);
                dummy.scale.setScalar(Math.abs(z - FILL_Z) < 1.1 || Math.abs(z - LABEL_Z) < 1.05 || z < LINE_END + 3.6 ? 0.001 : 0.5);    // inside a machine
                dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); place(i++, z < FILL_Z, z < LABEL_Z);
            }
            for (let k = 0; k < wheelSize; k++) {
                const a = k / wheelSize * Math.PI * 2 + t * speed * 0.9;
                dummy.position.set(x + Math.cos(a) * 0.95, 1.25, FILL_Z + Math.sin(a) * 0.95); dummy.scale.setScalar(0.55); dummy.updateMatrix(); place(i++, Math.cos(a) > 0, false);
            }
        });
        batch.forEach(m => { m.instanceMatrix.needsUpdate = true; });
    });
    walk(7.5, -100, 7.5, -122, 0.7); walk(-7.5, -120, -7.5, -99, 0.7); walk(11.3, -118, 11.3, -104, 0.6); walk(-11.3, -103, -11.3, -121, 0.6);

    // The planning board: a day's plan for six lines, with a moving "now" line
    const plan = document.createElement('canvas'); plan.width = 1536; plan.height = 640;
    const planTexture = new THREE.CanvasTexture(plan); planTexture.encoding = THREE.sRGBEncoding; planTexture.anisotropy = 8;
    const jobs = LINE_X.map(() => { const row = []; let at = 0; while (at < 22) { const run = 3 + random() * 4.5; row.push([at, Math.min(run, 24 - at), Math.floor(random() * 4)]); at += run + 0.5; } return row; });
    let drawn = -1;
    function drawPlan(t) {
        const now = mod(t * 0.35, 24), key = Math.floor(t * 4); if (key === drawn) return; drawn = key;
        const g = plan.getContext('2d'), left = 190, scale = (1536 - left - 40) / 24;
        g.fillStyle = '#0b1f26'; g.fillRect(0, 0, 1536, 640);
        g.fillStyle = '#fff4e0'; g.font = '800 50px "Space Grotesk", Arial, sans-serif'; g.textAlign = 'left'; g.fillText('PRODUCTION PLAN', 40, 72);
        g.fillStyle = '#8fb8c0'; g.font = '600 32px "Space Grotesk", Arial, sans-serif'; g.textAlign = 'right'; g.fillText('Example day', 1496, 70);
        jobs.forEach((row, n) => {
            const y = 128 + n * 76; g.textAlign = 'left'; g.fillStyle = '#cfe8ec'; g.font = '700 34px "Space Grotesk", Arial, sans-serif'; g.fillText('Line ' + (n + 1), 40, y + 38);
            row.forEach(([at, run, c]) => {
                const x = left + at * scale, w = run * scale - 5, done = clamp01((now - at) / run);
                g.fillStyle = ['#1b5a68', '#6a4a18', '#24603f', '#54407a'][c]; g.fillRect(x, y, w, 54);
                g.fillStyle = ['#35b8d0', '#f0a030', '#48c880', '#a884e0'][c]; g.fillRect(x, y, w * done, 54);
            });
        });
        g.fillStyle = '#ff5a40'; g.fillRect(left + now * scale - 3, 108, 6, 470);
        g.fillStyle = '#8fb8c0'; g.font = '600 26px "Space Grotesk", Arial, sans-serif'; g.textAlign = 'center';
        for (let h = 0; h <= 24; h += 4) g.fillText(String(h).padStart(2, '0') + ':00', Math.min(left + h * scale, 1490), 616);
        planTexture.needsUpdate = true;
    }
    drawPlan(0); ticks.push(drawPlan);
    panel(planTexture, 15.6, 6.5, 0, 7.0, -130.4); put(box(16, 6.9, 0.2), 0x1a2228, 0, 7.0, -130.55);
    for (const s of [-1, 1]) put(box(0.3, 4, 0.3), 0x3a4047, s * 7.4, 2, -130.6);

    await breathe();
    // ─── 5. SYSTEMS ROOM ─────────────────────────────────────────────────────
    board('5  SYSTEMS', 'Tools and apps I built', -133.2, 5.9);
    const PROJECTS = [
        ['The Resident Crew', 'Live website', 'Next.js, TypeScript', '#35b8d0'], ['Excellency', 'Live website', 'Practise Excel by doing it', '#48c880'],
        ['Picker training tool', 'Used by about 40 pickers', 'React, Tailwind CSS', '#f0a030'], ['Stock rotation app', 'Which stock to check first', 'React, Node.js, SQL', '#ff7a5a'],
        ['Ivory Park Athletics', 'Works offline', 'React, TypeScript, Node.js', '#a884e0'], ['The Gruvs', 'Events app', 'React Native', '#e870a8'],
    ];
    PROJECTS.forEach(([name, what, stack, color], i) => {
        const s = i % 2 ? 1 : -1, z = -141 - (i >> 1) * 6.4;
        const t = makeSign(768, 480, (g, w, h) => {
            g.fillStyle = '#0b1f26'; g.fillRect(0, 0, w, h); g.fillStyle = color; g.fillRect(0, 0, w, 14);
            g.fillStyle = '#fff4e0'; g.font = '800 66px "Space Grotesk", Arial, sans-serif'; g.fillText(name, 44, 118);
            g.fillStyle = color; g.font = '700 42px "Space Grotesk", Arial, sans-serif'; g.fillText(what, 44, 182);
            g.fillStyle = '#a9c8ce'; g.font = '600 36px "Space Grotesk", Arial, sans-serif'; g.fillText(stack, 44, 238);
            for (let k = 0; k < 6; k++) { let x = 44 + (k % 3) * 34; for (let j = 0; j < 4; j++) { const len = 40 + random() * 110; g.fillStyle = ['#35586080', color + '90', '#6f9aa480'][(j + k) % 3]; g.fillRect(x, 284 + k * 28, len, 13); x += len + 14; } }
        });
        const screen = panel(t, 4.6, 2.88, s * 5.9, 3.5, z, -s * 0.62);
        put(box(4.8, 3.06, 0.12), 0x15191d, s * 5.9 + s * 0.04, 3.5, z - 0.07, 0, -s * 0.62);
        put(box(0.12, 2.1, 0.12), 0x3a4047, s * 5.95, 1.0, z - 0.14); put(box(1.3, 0.06, 0.8), 0x3a4047, s * 5.95, 0.03, z - 0.14);
        ticks.push(time => screen.material.color.setScalar(0.95 + Math.sin(time * 1.3 + i) * 0.05));
    });
    const leds = [];
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {                                  // server cabinets
        const z = -138 - i * 2; put(box(1.1, 2.6, 0.9), 0x14181d, s * 12, 1.3, z); put(box(0.02, 2.4, 0.8), 0x222a31, s * 11.44, 1.3, z);
        for (let k = 0; k < 9; k++) leds.push([s * 11.42, 0.3 + k * 0.25, z - 0.28 + random() * 0.5]);
    }
    const ledMesh = scatter(box(0.02, 0.04, 0.16), new THREE.MeshBasicMaterial(), leds.length, (d, i) => d.position.set(...leds[i]));
    const ledOn = linear(0x40f0ff), ledOff = linear(0x0c3a44);
    const blink = t => { const f = Math.floor(t * 5); for (let i = 0; i < leds.length; i++) ledMesh.setColorAt(i, (i * 131 + f * (1 + i % 3) * 17) % 7 < 4 ? ledOn : ledOff); ledMesh.instanceColor.needsUpdate = true; };
    blink(0); ticks.push(blink); scene.add(ledMesh);
    walk(-9, -140, -9, -154, 0.5); walk(9, -152, 9, -139, 0.5);

    await breathe();
    // ─── 6. DISPATCH ─────────────────────────────────────────────────────────
    // 300 lights in rings around one hub. Positions are a pattern, not real places.
    board('6  DISPATCH', 'About 300 healthcare sites', -160, 8.8);
    const HUB = new THREE.Vector3(0, 0.03, -177), sites = [];
    put(box(17, 0.02, 15), 0x0c2a33, 0, 0.012, HUB.z);
    for (let i = 0; i < 300; i++) { const a = i * 2.39996, r = Math.sqrt((i + 6) / 306); sites.push([Math.cos(a) * r * 8.1, Math.sin(a) * r * 7.1]); }
    const dots = scatter(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10), new THREE.MeshBasicMaterial(), 300, (d, i) => d.position.set(sites[i][0], 0.06, HUB.z + sites[i][1]));
    const waiting = linear(0x1f6f86), served = linear(0x50ffc0).multiplyScalar(1.4), flash = new THREE.Color(3, 2.4, 1.2);
    const serve = t => {                                                                      // the day's deliveries, ring by ring
        const done = mod(t * 26, 420);
        for (let i = 0; i < 300; i++) dots.setColorAt(i, i > done ? waiting : done - i < 7 ? flash : served);
        dots.instanceColor.needsUpdate = true;
    };
    serve(0); ticks.push(serve); scene.add(dots);
    const routePoints = [];
    for (let i = 0; i < 300; i += 6) routePoints.push(0, 0.05, HUB.z, sites[i][0], 0.05, HUB.z + sites[i][1]);
    const routes = new THREE.BufferGeometry(); routes.setAttribute('position', new THREE.Float32BufferAttribute(routePoints, 3));
    scene.add(new THREE.LineSegments(routes, new THREE.LineBasicMaterial({ color: linear(0x2f9ab0), transparent: true, opacity: 0.35 })));
    // Reusable lidded containers, stacked ready to go
    const containers = [];
    for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) { const h = 2 + Math.floor(random() * 4); for (let k = 0; k < h; k++) containers.push([s * (10.6 + r * 1.7), 0.3 + k * 0.56, -166 - c * 2.4]); }
    const containerMesh = scatter(join([[box(0.95, 0.46, 0.75), 0xe8b020], [box(1.02, 0.08, 0.82), 0xb02a20, 0, 0.25, 0], [box(0.3, 0.2, 0.01), 0xf8f4ea, 0, 0, 0.38]]), solid, containers.length, (d, i) => { d.position.set(...containers[i]); d.rotation.y = 0; });
    scene.add(containerMesh);
    forklift([[10.8, -185.5], [10.8, -190.4]], 0.06, 1.2); walk(9.2, -168, 9.2, -186, 0.7); walk(-9.2, -184, -9.2, -166, 0.7);
    // Dusk through the open dock doors
    const dusk = makeSign(64, 256, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#3a5f96'); r.addColorStop(0.5, '#e08a5a'); r.addColorStop(0.72, '#ffc070'); r.addColorStop(0.76, '#4a3a3c'); r.addColorStop(1, '#5a4a40'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
const sky = panel(dusk, 460, 56, 0, 16.2, END - 95); sky.material.fog = false;
    // The yard and the road out, for the last drive
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(460, 96), new THREE.MeshStandardMaterial({ color: linear(0x4a4543), roughness: 0.95 })); yard.rotation.x = -Math.PI / 2; yard.position.set(0, -0.015, END - 44); yard.receiveShadow = true; scene.add(yard);
    for (let z = END - 8; z > END - 88; z -= 6) for (const x of [-2.4, 2.4]) put(box(0.16, 0.012, 3.2), 0xf0d8a0, x, 0.0, z);
    const wheelShape = parked.wheels[0].geometry;
    const spare = (x, z) => { const t = parked.truck.clone(); t.traverse(o => { if (o.isPointLight) o.visible = false; }); t.children.forEach(o => { if (o.type === 'Group') o.visible = false; }); t.position.set(x, 0, z); scene.add(t); far.push([t, 110]); return t; };
    spare(10.8, END + 2.2 - 4);
    const leaving = spare(0, EXIT_Z), leavingWheels = leaving.children.filter(o => o.geometry === wheelShape);
    // Door 2 rolls down when the crate has gone
    const slats = []; for (let i = 0; i < 16; i++) slats.push([soft(5.96, 0.285, 0.09, 0.035, 2), i % 2 ? 0x8a949b : 0x7d888f, 0, 0.15 + i * 0.3, 0]);
    const shutter = new THREE.Group(), slatMesh = new THREE.Mesh(join(slats), solid);
    const word = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), new THREE.MeshBasicMaterial({ transparent: true, map: makeSign(1024, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#fff4e0'; g.font = '800 168px "Space Grotesk", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('DELIVERED', w / 2, 190); }) })); word.position.set(0, 2.5, 0.07);
    shutter.add(slatMesh, word); shutter.position.set(0, 4.8, END + 4.12); scene.add(shutter);
    put(tube(0.3, 6.3, 24), 0x59626b, 0, 5.05, END + 4.35, 0, 0, Math.PI / 2);

    await breathe();
    // ─── THE SMALL THINGS THAT MAKE IT A REAL SITE ───────────────────────────
    const words = (w, h, back, fore, lines, size) => makeSign(w, h, (g) => {
        g.fillStyle = back; g.fillRect(0, 0, w, h); g.fillStyle = fore; g.textAlign = 'center';
        lines.forEach((l, i) => { g.font = `800 ${size * (i ? 0.55 : 1)}px "Space Grotesk", Arial, sans-serif`; g.fillText(l, w / 2, h * (lines.length > 1 ? 0.45 : 0.68) + i * size * 0.75); });
    });
    // Aisle letters on the rack ends, and door numbers at dispatch
    [-13.7, -9.2, -4.7, 4.7, 9.2, 13.7].forEach((x, i) => { panel(words(128, 128, '#f0a030', '#14202a', ['ABCDEF'[i]], 100), 0.8, 0.8, x, 2.6, RACK_Z0 + 0.12); });
    [-10.8, 0, 10.8].forEach((x, i) => { panel(words(128, 128, '#f0a030', '#14202a', [String(i + 1)], 100), 1.1, 1.1, x, 5.7, END + 4.2); });
    // Walkway: a painted path with crossings and hazard edges
    for (const s of [-1, 1]) put(box(0.1, 0.012, -END - 30), 0x2f9e6e, s * 2.3, 0.009, END / 2);
    for (const z of [-25, -63.5, -86, -132, -158]) for (let i = 0; i < 6; i++) put(box(0.5, 0.012, 1.4), 0xe8e6de, -2.5 + i, 0.011, z);
    for (let i = 0; i < 26; i++) put(box(0.35, 0.013, 0.9), i % 2 ? 0x15171a : AMBER, -15.6 + i * 1.25, 0.012, END + 6);
    // Safety signs on the columns
    const notices = [['#1f6fb5', '#fff', ['Wear', 'your hard hat']], ['#e8b020', '#14202a', ['Forklifts', 'look both ways']], ['#2f8f5a', '#fff', ['First aid', 'by the office']]];
    [-16, -28, -64, -88, -136, -160].forEach((z, i) => [-1, 1].forEach(s => { const n = notices[(i + (s > 0)) % 3]; panel(words(256, 180, ...n, 52), 1.3, 0.92, s * (HALF - 0.6), 2.4, z + 0.2, -s * 0.9); }));
    // Returns: damaged boxes kept apart from good stock
    panel(words(512, 160, '#a83222', '#fff4e0', ['RETURNS'], 110), 3.2, 1, -14.6, 3.1, -23.2, 0.3);
    for (let i = 0; i < 9; i++) {
        const g = soft(0.7, 0.55, 0.6, 0.04, 5), q = g.attributes.position;
        for (let k = 0; k < q.count; k++) { const y = q.getY(k), dent = Math.max(0, y + 0.1) * (0.35 + 0.3 * Math.sin(i * 3)); q.setXYZ(k, q.getX(k) * (1 + dent * 0.25) + dent * 0.2 * Math.sin(i), y - dent * 0.32 * (1 + Math.sin(q.getX(k) * 7 + i)), q.getZ(k) + dent * 0.15 * Math.cos(i * 2)); }
        g.computeVertexNormals(); put(g, [0x9c7446, 0xa87b48, 0x86623c][i % 3], -13 - (i % 3) * 1.15, i > 5 ? 0.75 : 0.28, -24.4 + Math.floor(i / 3) % 2 * 0.95, 0.05 * i, i * 1.3, i % 2 ? 0.12 : -0.08);
    }
    for (const x of [-16.6, -12.2]) put(tube(0.03, 1.2, 8), AMBER, x, 0.6, -22.6); put(tube(0.02, 4.4, 8), AMBER, -14.4, 1.15, -22.6, 0, 0, Math.PI / 2); put(tube(0.02, 4.4, 8), AMBER, -14.4, 0.65, -22.6, 0, 0, Math.PI / 2);
    // Charging point: a parked forklift on its cable
    const resting = new THREE.Mesh(lift.body, lacquer), restingForks = new THREE.Mesh(lift.forks, solid);
    for (const m of [resting, restingForks]) { m.position.set(-8.6, 0, -23.6); m.rotation.y = 2.6; m.castShadow = true; scene.add(m); far.push([m, 75]); }
    put(soft(0.6, 1.5, 0.4, 0.08), 0xe8ecee, -10.4, 0.75, -25.3); shine([box(0.36, 0.22, 0.02), 0x50ff9a, -10.4, 1.15, -25.09]);
    put(bend([[-10.2, 0.8, -25.1], [-9.9, 0.15, -24.7], [-9.3, 0.1, -24.4], [-9.0, 0.7, -24.3]], 0.03), 0x15171a);
    panel(words(512, 140, '#0f3d2c', '#c8ffe0', ['CHARGING'], 90), 2, 0.55, -10.4, 1.95, -25.2);
    // The wall dashboard: only numbers from the CV and this page
    const dash = makeSign(1280, 640, (g, w, h) => {
        g.fillStyle = '#0b1f26'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff4e0'; g.font = '800 54px "Space Grotesk", Arial, sans-serif'; g.fillText('My work in numbers', 50, 84);
        [['6', 'bottling lines planned', '#35b8d0'], ['136', 'product codes in my tool', '#f0a030'], ['~40', 'pickers trained with it', '#48c880'], ['~300', 'healthcare sites planned', '#ff8a6a']].forEach(([n, l, c], i) => {
            const x = 50 + (i % 2) * 610, y = 130 + Math.floor(i / 2) * 250; g.fillStyle = '#12313a'; g.fillRect(x, y, 570, 220);
            g.fillStyle = c; g.font = '800 128px "Space Grotesk", Arial, sans-serif'; g.fillText(n, x + 30, y + 130); g.fillStyle = '#cfe8ec'; g.font = '600 38px "Space Grotesk", Arial, sans-serif'; g.fillText(l, x + 32, y + 190);
        });
    });
    panel(dash, 7, 3.5, 11.5, 7.0, -26.8); put(soft(7.3, 3.8, 0.16, 0.05), 0x15191d, 11.5, 7.0, -26.92);
    // The supervisor's office, up on a platform behind glass
    const OX = -12.5, OZ = -78;
    put(soft(6, 0.25, 9, 0.05), 0x59626b, OX, 3.1, OZ); put(soft(6.1, 0.2, 9.1, 0.05), 0x3a4047, OX, 6.1, OZ); put(box(0.15, 2.9, 9), 0xaeb8be, OX - 2.9, 4.6, OZ);
    for (const z of [-4.4, 0, 4.4]) { put(soft(0.12, 2.9, 0.12, 0.02), 0x3a4047, OX + 2.9, 4.6, OZ + z); put(tube(0.12, 3, 14), 0x59626b, OX + 2.4, 1.5, OZ + z); }
    put(box(0.1, 0.9, 9), TEAL, OX + 2.9, 3.6, OZ); shine([box(0.3, 0.05, 5), 0xfff0d0, OX, 5.95, OZ]);
    put(soft(0.8, 0.06, 2.6, 0.02), 0xb98b56, OX + 1.8, 3.98, OZ); for (const z of [-0.6, 0.6]) { put(soft(0.06, 0.45, 0.75, 0.02), 0x15171a, OX + 1.9, 4.35, OZ + z); shine([box(0.01, 0.4, 0.7), 0x3aa0b8, OX + 1.86, 4.35, OZ + z]); }
    const windowGlass = new THREE.MeshStandardMaterial({ color: linear(0xbfe0ea), transparent: true, opacity: 0.16, roughness: 0.03, envMapIntensity: 2.2, depthWrite: false, side: THREE.DoubleSide });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(9, 2), windowGlass); pane.position.set(OX + 2.92, 5.05, OZ); pane.rotation.y = Math.PI / 2; scene.add(pane);
    crew.add({ who: 'a', clip: 'idle', at: [OX + 1.0, 3.24, OZ + 0.3], turn: Math.PI / 2 });
    // Soft beams from the high windows, with dust turning in them
    const beam = makeSign(64, 256, (g) => { const r = g.createLinearGradient(0, 0, 0, 256); r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 256); const e = g.createLinearGradient(0, 0, 64, 0); e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(0.5, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = e; g.fillRect(0, 0, 64, 256); });
    const beamMat = new THREE.MeshBasicMaterial({ map: beam, color: linear(0xffe2b0), transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (let z = -10; z > END; z -= 24) for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(6, 15), beamMat); b.rotation.order = 'YXZ'; b.rotation.set(0, s * Math.PI / 2, 0); b.position.set(s * 13.5, 4.6, z); b.rotateX(-0.86); scene.add(b); }
    const motes = lite ? 120 : 360, moteAt = new Float32Array(motes * 3), moteSeed = Array.from({ length: motes * 3 }, random);
    const moteGeo = new THREE.BufferGeometry(); moteGeo.setAttribute('position', new THREE.BufferAttribute(moteAt, 3));
    const moteMesh = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: softDot(), color: linear(0xffe8c4), size: 0.045, transparent: true, opacity: 0.55, depthWrite: false })); moteMesh.frustumCulled = false; scene.add(moteMesh);
    const drift = t => {
        for (let i = 0; i < motes; i++) { const k = i * 3; moteAt[k] = (moteSeed[k] - 0.5) * 16 + Math.sin(t * 0.3 + i) * 0.4; moteAt[k + 1] = 0.3 + mod(moteSeed[k + 1] * 7 + t * 0.06, 7); moteAt[k + 2] = camera.position.z - 1 - mod(moteSeed[k + 2] * 22 - camera.position.z + Math.cos(t * 0.2 + i) * 0.3, 22); }
        moteGeo.attributes.position.needsUpdate = true;
    };

    await breathe();
    // ─── CREATE THE MERGED PARTS ─────────────────────────────────────────────
    // Cut into 40 m rooms, so the ones out of view are not drawn
    const rooms = {};
    fixed.forEach(p => {
        if (!p[0].boundingBox) p[0].computeBoundingBox();
        const { min, max } = p[0].boundingBox, z = (p[4] || 0) + (min.z + max.z) / 2;
        (rooms[max.z - min.z > 60 ? 'long' : Math.floor(z / 40)] ||= []).push(p);
    });
    for (const parts of Object.values(rooms)) { const room = new THREE.Mesh(join(parts), solid); room.receiveShadow = true; room.castShadow = !lite; scene.add(room); }
    const lampMesh = new THREE.Mesh(join(lamps), lit); scene.add(lampMesh);

    await breathe();
    // ─── THE CRATE, now on a self-driving cart ───────────────────────────────
    const cart = new THREE.Group(), cartBody = new THREE.Mesh(join([[hull([{ z: -1.2, w: 1.2, lo: 0.2, hi: 0.36, r: 0.07 }, { z: -1.05, w: 1.66, lo: 0.13, hi: 0.44, r: 0.12 }, { z: 1.05, w: 1.66, lo: 0.13, hi: 0.44, r: 0.12 }, { z: 1.2, w: 1.2, lo: 0.2, hi: 0.36, r: 0.07 }]), 0xdfe4e6], [soft(1.5, 0.05, 1.8, 0.02), 0x1c2329, 0, 0.455, 0], [soft(1.0, 0.06, 0.04, 0.02), AMBER, 0, 0.3, -1.17], ...[-1, 1].flatMap(a => [-1, 1].map(b => [tube(0.16, 0.14, 24), 0x0c0d0f, a * 0.72, 0.16, b * 0.7, 0, 0, Math.PI / 2]))]), solid);
    cartBody.castShadow = true;
    const hero = parked.hero; hero.visible = true; parked.truck.remove(hero);
    cart.add(cartBody); scene.add(cart, hero);
    parked.glow.intensity = 0.7;                                          // softer indoors: the floor is shiny
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: softDot(), color: linear(0x18d8ee), transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = 0.02; scene.add(pool);
    // The forklift that handles the crate, and the scanner's red line
    const handler = new THREE.Group(), handlerBody = new THREE.Mesh(lift.body, lacquer), handlerForks = new THREE.Mesh(lift.forks, solid), handlerMast = new THREE.Mesh(mast, solid);
    handlerBody.castShadow = handlerForks.castShadow = true; handler.add(handlerBody, handlerForks, handlerMast); scene.add(handler);
    crew.add({ who: 'b', clip: 'sit', parent: handler, at: [0, 0.06, 0.2], turn: Math.PI });
    const ray = new THREE.Mesh(box(1.4, 0.035, 1.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.25, 0.15), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(ray);
    far.push([parked.truck, 75], [handler, 90]);
    const order = Object.keys(SHOTS), passed = new THREE.Color(0.5, 1.9, 0.75), normal = new THREE.Color(1, 1, 1);

    // ─── LIGHT ───────────────────────────────────────────────────────────────
    const fill = new THREE.HemisphereLight(0xffffff, 0x4a4038, 1), key = new THREE.DirectionalLight(0xffffff, 1);
    key.castShadow = true; key.shadow.mapSize.setScalar(lite ? 1024 : 2048); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.04;
    Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 70 });
    scene.add(fill, key, key.target);
    // The roof would block the overhead light, so it is lit as if by its lamps.
    const night = { fog: linear(0x46545f), fill: linear(0xc4d4e4), key: linear(0xffe6c4) }, day = { fog: linear(0xb9c6cc), fill: linear(0xe8f0f5), key: linear(0xfff2da) };
    let mood = 0;

    const a = new THREE.Vector3(), b = new THREE.Vector3(), look = new THREE.Vector3();
    return {
        scene, camera, shotNames: Object.keys(SHOTS),
        fogColor: () => scene.fog.color,
        // from/to: shot names, f: 0 to 1 between them
        update({ seconds, from, to, f, dark, snap = false, sides = [0, 0], mouseX = 0, mouseY = 0, width, height }) {
            mood = snap ? (dark ? 0 : 1) : lerp(mood, dark ? 0 : 1, 0.06);
            scene.fog.color.copy(night.fog).lerp(day.fog, mood); scene.background.copy(scene.fog.color);
            fill.color.copy(night.fill).lerp(day.fill, mood); fill.intensity = lerp(1.0, 1.25, mood);
            key.color.copy(night.key).lerp(day.key, mood); key.intensity = lerp(1.8, 1.95, mood);
            ticks.forEach(tick => tick(seconds));

            const s0 = SHOTS[from], s1 = SHOTS[to], e = f * f * f * (f * (f * 6 - 15) + 10);
            camera.position.lerpVectors(a.set(...s0.pos), b.set(...s1.pos), e);
            look.lerpVectors(a.set(...s0.look), b.set(...s1.look), e);
            if (width < height) camera.position.z += 1.5;
            camera.position.x += mouseX * 0.35; camera.position.y += mouseY * 0.2;
            camera.lookAt(look);
            camera.fov = width < height ? 66 : 52; camera.aspect = width / height; camera.updateProjectionMatrix();

            const aside = width >= 1000 ? lerp(sides[0], sides[1], e) * 0.23 * width : 0;      // room for the words
            if (aside > 1) camera.setViewOffset(width, height, -aside, 0, width, height); else camera.clearViewOffset();

            const now = journey(order, from, to, f, lerp(s0.crate, s1.crate, e));
            cart.position.set(now.cart.x, 0, now.cart.z);
            hero.position.set(now.crate.x, now.crate.y, now.crate.z); hero.rotation.y = now.crate.turn;
            pool.position.set(now.crate.x, 0.02, now.crate.z); pool.material.opacity = 0.28 * (1 - smooth(1.2, 2.6, now.crate.y));
            handler.position.set(now.lift.x, 0, now.lift.z); handler.rotation.y = now.lift.turn; handlerForks.position.y = now.lift.fork; handlerMast.position.y = now.lift.fork * 0.55;
            parked.truck.position.set(now.truck.x, 0, now.truck.z); parked.truck.rotation.y = now.truck.turn;
            parked.wheels.forEach(w => { w.rotation.x = -now.truck.rolled / 0.52; });
            leaving.position.z = now.exit; leavingWheels.forEach(w => { w.rotation.x = -now.gone / 0.52; });
            shutter.position.y = lerp(4.8, 0, now.door); shutter.visible = now.door > 0.001;
            ray.visible = now.scan > 0; ray.position.set(now.crate.x, now.crate.y + Math.cos(now.scan * Math.PI * 4) * 0.6, now.crate.z);
            parked.beamMat.color.copy(normal).lerp(passed, now.checked);
            far.forEach(([o, metres]) => { const ahead = camera.position.z - o.position.z; o.visible = ahead > -30 && ahead < metres; });
            showBottles(camera.position.z);
            crew.update(seconds, camera.position.z); drift(seconds);      // after the camera and forklift have moved
            const z = camera.position.z - 14;
            key.position.set(9, 24, z + 9); key.target.position.set(0, 0, z);
        },
    };
}
