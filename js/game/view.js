// Draws the game: the building, the yard, the road, and everything the physics moves.
// Repeated things (pallets, cartons, racking) are each drawn in one go.
import * as THREE from '../vendor/three-r136.min.js';
import { join, box, tube, makeSign, scatter, makeRandom, linear, softDot } from '../kit.js';
import { soft, bend, forkliftParts } from '../shapes.js';
import { buildTruck } from '../sunrise.js';
import * as L from './layout.js';

export const KIND_COLOURS = [0x8fc4dc, 0xe59a4b, 0x7d9fd0, 0xb8d3c0, 0xd98fa5, 0xe2c96a];
const Q = (o, q) => o.quaternion.set(q.x, q.y, q.z, q.w), T = (o, t) => o.position.set(t.x, t.y, t.z);

export function createView(canvas, sim, { lite }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: 'high-performance' });
    renderer.debug.checkShaderErrors = false; renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, 0.08, 420);
    scene.background = linear(0x9cc4d6); scene.fog = new THREE.Fog(linear(0xa9c9d6), 90, 330);

    // A small lit room is reflected in paint and steel
    const studio = new THREE.Scene(); studio.background = linear(0x6d7f88);
    for (const [x, y, z, w, h, d, c] of [[0, 9, 0, 14, 0.2, 14, 2.6], [0, -5, 0, 40, 0.2, 40, 0.18], [-14, 2, 0, 0.2, 5, 18, 1.1], [14, 2, 0, 0.2, 5, 18, 0.9]]) { const m = new THREE.Mesh(box(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c, c * 1.03) })); m.position.set(x, y, z); studio.add(m); }
    const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(studio, 0.03).texture; pm.dispose(); scene.environment = env;

    scene.add(new THREE.HemisphereLight(linear(0xdcecf4), linear(0x6f6a60), 0.55));
    const sun = new THREE.DirectionalLight(linear(0xfff0d8), 1.5); sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 60 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);

    const satin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15, envMapIntensity: 0.75 });
    const matt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.4 });
    const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };
    const signBack = new THREE.MeshStandardMaterial({ color: linear(0x4a5457), roughness: 0.8 });
    const sign = (text, w, h, x, y, z, ry, back = '#0f3a44', ink = '#fff4dc', size = 120) => { const t = makeSign(512, Math.round(512 * h / w), (g, W, H) => { g.fillStyle = back; g.fillRect(0, 0, W, H); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${size}px "Space Grotesk", Arial, sans-serif`; text.split('|').forEach((line, i, all) => g.fillText(line, W / 2, H / 2 + (i - (all.length - 1) / 2) * size * 1.15)); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1 })); m.position.set(x, y, z); m.rotation.y = ry; const rear = new THREE.Mesh(m.geometry, signBack); rear.rotation.y = Math.PI; m.add(rear); scene.add(m); return m; };

    // ─── FLOORS AND PAINT ────────────────────────────────────────────────────
    const ground = add(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ color: linear(0x8a9a62), roughness: 1, envMapIntensity: 0.3 }), false); ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.06, 90);
    const flat = (w, d, x, z, y, c, ry = 0) => [box(w, 0.02, d), c, x, y, z, 0, ry];
    const { x: HX, z: HZ, high } = L.HALL, paint = [], stripes = 0xe9b93a;
    const outline = (z, c) => paint.push(flat(z.w, 0.09, z.x, z.z - z.d / 2, 0.002, c), flat(z.w, 0.09, z.x, z.z + z.d / 2, 0.002, c), flat(0.09, z.d, z.x - z.w / 2, z.z, 0.002, c), flat(0.09, z.d, z.x + z.w / 2, z.z, 0.002, c));
    for (const k of ['bay1', 'bay2', 'bay3', 'bay4', 'receiving']) outline(L.ZONES[k], 0xf4f1e6);
    for (const x of [-20.75, 0.4]) paint.push(flat(0.1, 18, x, -13.6, 0.001, stripes));
    paint.push(flat(24, 0.1, -8.6, 11.6, 0.001, stripes), flat(16.4, 0.1, -12.6, -3.6, 0.001, stripes));
    paint.push(flat(38, 1.2, -0.6, 24.4, 0, 0x3f8f6a), flat(1.2, 13, 8.2, 18, 0, 0x3f8f6a), flat(1.2, 21, 5.4, 1, 0, 0x3f8f6a));       // green walkways
    for (let i = 0; i < 9; i++) paint.push(flat(0.5, 1.6, -10 + i * 1.0 - 4 + (i > 3 ? 0 : 0), 21.6, 0.001, 0xf4f1e6));
    for (let i = 0; i < 4; i++) { const [a, b] = [L.ROBOT_LOOP[i], L.ROBOT_LOOP[(i + 1) % 4]]; paint.push(flat(Math.abs(b[0] - a[0]) + 0.08, Math.abs(b[1] - a[1]) + 0.08, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.001, 0x2f7fb8)); }
    const floorMap = makeSign(512, 512, (g, w, h) => { g.fillStyle = '#a9aca8'; g.fillRect(0, 0, w, h); const r = makeRandom(4); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '70,74,74' : '215,216,210'},${r() * 0.09})`; g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 26, 1 + r() * 9, r() * 3, 0, 7); g.fill(); } g.strokeStyle = 'rgba(60,64,64,.45)'; g.lineWidth = 1.5; g.strokeRect(0, 0, w, h); });
    floorMap.wrapS = floorMap.wrapT = THREE.RepeatWrapping; floorMap.repeat.set(7, 9);
    const floor = add(new THREE.PlaneGeometry(HX * 2, HZ * 2), new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.38, metalness: 0.05, envMapIntensity: 0.55 }), false); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.009;

    // Yard, road, crossing, humps, clinic
    const road = [flat(94, 34, 0, 43, -0.045, 0x5c6063)];
    for (let i = 1; i < L.ROAD.length - 1; i++) { const [a, b] = [L.ROAD[i], L.ROAD[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], W = L.ROAD_WIDE; if (!dz && a[1] === 35) continue; road.push(flat(Math.abs(dx) + W, Math.abs(dz) + W, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -0.04 + (dx ? 0.003 : 0), 0x4b4f53)); const n = Math.floor((Math.hypot(dx, dz) - 10) / 5); for (let k = 0; k <= n; k++) { const f = (5 + k * 5) / Math.hypot(dx, dz); road.push(flat(dx ? 2.4 : 0.14, dx ? 0.14 : 2.4, a[0] + dx * f, a[1] + dz * f, -0.028, 0xf1efe6)); } }
    for (let i = 0; i < 6; i++) road.push(flat(0.7, 3.4, L.CROSSING.x - 3.6 + i * 1.44, L.CROSSING.z, -0.026, 0xffffff));
    L.HUMPS.forEach(([x, z, along]) => { for (let i = 0; i < 6; i++) road.push(flat(along ? 1.1 : 0.75, along ? 0.75 : 1.1, along ? x : x - 3.7 + i * 1.5, along ? z - 3.7 + i * 1.5 : z, 0.072, i % 2 ? 0x2a2c2e : 0xf0b429)); });
    outline(L.ZONES.clinic, 0x7fd8c0);
    add(join(road), matt, false); add(join(paint), matt, false).position.y = 0;
    L.HUMPS.forEach(([x, z, along]) => { const m = add(tube(0.9, L.ROAD_WIDE, 40), new THREE.MeshStandardMaterial({ color: linear(0x3c3f42), roughness: 1 }), false); m.position.set(x, -0.82, z); if (along) m.rotation.x = Math.PI / 2; else m.rotation.z = Math.PI / 2; });

    // ─── BUILDING ────────────────────────────────────────────────────────────
    const shellParts = [], trim = [], wallC = 0xd8dcd8, dado = 0x2d5f6c;
    const panel = (w, h, d, x, y, z, c = wallC) => shellParts.push([box(w, h, d), c, x, y, z]);
    for (const k of [-1, 1]) { panel(0.24, high, HZ * 2, k * (HX + 0.02), high / 2, 0); panel(0.26, 1.3, HZ * 2, k * (HX - 0.005), 0.65, 0, dado); }
    panel(HX * 2, high, 0.24, 0, high / 2, -HZ); panel(HX * 2, 1.3, 0.26, 0, 0.65, -HZ + 0.02, dado);
    const edges = [-HX, ...L.DOORS.flatMap(d => [d - L.DOOR_WIDE / 2, d + L.DOOR_WIDE / 2]), HX];
    for (let i = 0; i < edges.length; i += 2) { const w = edges[i + 1] - edges[i], x = (edges[i] + edges[i + 1]) / 2; panel(w, high, 0.24, x, high / 2, HZ); panel(w, 1.3, 0.27, x, 0.65, HZ, dado); }
    L.DOORS.forEach((d, i) => { panel(L.DOOR_WIDE, high - L.DOOR_HIGH, 0.24, d, (high + L.DOOR_HIGH) / 2, HZ); trim.push([soft(L.DOOR_WIDE + 0.5, 0.6, 0.6), 0x9fa8aa, d, L.DOOR_HIGH + 0.3, HZ - 0.35]); for (const k of [-1, 1]) trim.push([box(0.14, L.DOOR_HIGH, 0.34), 0xf0b429, d + k * (L.DOOR_WIDE / 2 + 0.02), L.DOOR_HIGH / 2, HZ], [tube(0.09, 1.1, 12), 0xf0b429, d + k * (L.DOOR_WIDE / 2 - 0.05), 0.55, HZ - 0.75]); sign(`Door ${i + 1}`, 1.7, 0.6, d, L.DOOR_HIGH + 1.05, HZ - 0.14, Math.PI, '#0f3a44', '#fff4dc', 110); });
    add(join(shellParts), matt, false);
    const roof = add(box(HX * 2 + 0.6, 0.15, HZ * 2 + 0.6), new THREE.MeshStandardMaterial({ color: linear(0xb9c1c2), roughness: 0.8 }), false); roof.position.y = high + 0.1;
    for (let z = -24; z <= 24; z += 6) trim.push([box(HX * 2, 0.34, 0.16), 0x8d989b, 0, high - 0.2, z], [box(HX * 2, 0.06, 0.05), 0x8d989b, 0, high - 0.75, z]);
    L.COLUMNS.forEach(([x, z]) => trim.push([box(0.4, high, 0.4), 0x9aa4a6, x, high / 2, z], [box(0.46, 1.2, 0.46), 0xf0b429, x, 0.6, z], [box(0.47, 0.18, 0.47), 0x202326, x, 0.45, z], [box(0.47, 0.18, 0.47), 0x202326, x, 0.9, z]));
    const lamps = []; for (const x of [-17, -10, -3, 5, 12, 18]) for (const z of [-19, -10, -1, 8, 17]) lamps.push([box(0.5, 0.07, 3.2), 0xffffff, x, high - 0.5, z]);
    add(join(lamps), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.25, 2.1) }), false);

    // Upstairs deck and stairs, with real treads
    const D = L.DECK, steel = [], yellow = 0xf0b429, grey = 0x7b878a, W = D.x1 - D.x0, mx = (D.x0 + D.x1) / 2, mz = (D.z0 + D.z1) / 2;
    steel.push([box(W, 0.2, D.z1 - D.z0), 0x596568, mx, D.y - 0.1, mz], [box(W - 0.02, 0.012, D.z1 - D.z0 - 0.02), 0xb3a88f, mx, D.y + 0.004, mz]);
    for (const x of [D.x0 + 0.1, D.x1 - 0.1]) for (const z of [D.z0 + 0.1, -5.5, D.z1 - 0.1]) steel.push([box(0.2, D.y - 0.2, 0.2), grey, x, (D.y - 0.2) / 2, z]);
    const railing = (x0, z0, x1, z1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.2)), w = Math.abs(x1 - x0), d = Math.abs(z1 - z0); for (let i = 0; i <= n; i++) steel.push([tube(0.025, 1.1, 8), yellow, x0 + (x1 - x0) * i / n, D.y + 0.55, z0 + (z1 - z0) * i / n]); for (const y of [0.55, 1.1]) steel.push([box(w + 0.05, 0.045, d + 0.05), yellow, (x0 + x1) / 2, D.y + y, (z0 + z1) / 2]); steel.push([box(w + 0.03, 0.12, d + 0.03), yellow, (x0 + x1) / 2, D.y + 0.07, (z0 + z1) / 2]); };
    const st = D.stairs; railing(D.x0, D.z0, D.x0, D.gap[0]); railing(D.x0, D.gap[1], D.x0, D.z1); railing(D.x0, D.z1, st.x - st.wide / 2, D.z1); railing(D.x0, D.z0, D.x1, D.z0);
    for (let i = 0; i < 18; i++) { const f = (i + 0.5) / 18, y = D.y * (1 - i / 18) - 0.02; steel.push([box(st.wide, 0.045, 0.3), 0x596568, st.x, y - 0.02 - 0.08, st.z0 + f * (st.z1 - st.z0)], [box(st.wide, 0.05, 0.04), yellow, st.x, y - 0.1 + 0.005, st.z0 + (i + 1) / 18 * (st.z1 - st.z0) - 0.03]); }
    for (const k of [-1, 1]) { const x = st.x + k * st.wide / 2, long = Math.hypot(st.z1 - st.z0, D.y), a = Math.atan2(D.y, st.z1 - st.z0), z = (st.z0 + st.z1) / 2; steel.push([box(0.06, 0.24, long), grey, x, D.y / 2 - 0.12, z, a], [box(0.05, 0.05, long), yellow, x, D.y / 2 + 0.95, z, a], [box(0.035, 0.035, long), yellow, x, D.y / 2 + 0.5, z, a]); for (let i = 0; i < 6; i++) steel.push([tube(0.022, 1.0, 8), yellow, x, D.y * (1 - (i + 0.5) / 6) + 0.45, st.z0 + (i + 0.5) * 0.9]); }
    for (let i = 0; i < 5; i++) steel.push([box(0.012, 0.012, 0.25), i % 2 ? 0x202326 : yellow, D.x0 + 0.12, D.y + 0.012, D.gap[0] + 0.25 + i * 0.38, 0, 0.7]);
    // Desks and screens
    const screens = []; const deskAt = (x, y, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry), at = (px, pz) => [x + px * c + pz * s, z - px * s + pz * c], put = (g, col, px, py, pz) => { const [X, Z] = at(px, pz); steel.push([g, col, X, y + py, Z, 0, ry]); }; put(soft(1.6, 0.05, 0.75, 0.02), 0xc9b48e, 0, 0.74, 0); for (const k of [-0.72, 0.72]) put(box(0.05, 0.72, 0.6), 0x4a5457, k, 0.36, 0); put(soft(0.7, 0.42, 0.04, 0.015), 0x1b1f22, -0.25, 1.06, -0.18); put(box(0.06, 0.2, 0.05), 0x1b1f22, -0.25, 0.84, -0.2); put(soft(0.44, 0.02, 0.15, 0.008), 0x2a2f33, -0.25, 0.775, 0.1); put(soft(0.21, 0.015, 0.3, 0.005), 0xf6f3ea, 0.42, 0.775, 0.02); put(tube(0.24, 0.05, 20), 0x2a2f33, 0, 0.5, 0.75); put(tube(0.03, 0.45, 8), 0x7b878a, 0, 0.27, 0.75); const [X, Z] = at(-0.25, -0.155); screens.push([X, y + 1.06, Z, ry]); };
    const PT = L.POINTS; deskAt(PT.admin.x, 0, PT.admin.z - 1.1, 0); deskAt(PT.stock.x - 1.1, 0, PT.stock.z, Math.PI / 2); deskAt(PT.lines.x + 0.9, 3, PT.lines.z, -Math.PI / 2); deskAt(PT.supply.x + 0.9, 3, PT.supply.z, -Math.PI / 2);
    const screenMap = makeSign(256, 154, (g, w, h) => { g.fillStyle = '#0d2c35'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc878'; g.fillRect(12, 12, 90, 10); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#2f6e7c' : '#8fd0dc'; g.fillRect(12, 36 + i * 18, 60 + (i * 53) % 150, 9); } });
    screens.forEach(([x, y, z, ry]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.38), new THREE.MeshBasicMaterial({ map: screenMap })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); });
    // Gas cage, charger, diesel pump, safety gear locker, job board
    for (let i = 0; i < 5; i++) for (const z of [13.2, 13.6, 14, 14.4, 14.8].slice(i, i + 1)) steel.push([tube(0.15, 0.62, 16), i % 2 ? 0xd8dcdf : 0xc7502e, -20.35, 0.36, z], [tube(0.06, 0.12, 10), 0x596568, -20.35, 0.73, z]);
    for (let i = 0; i < 12; i++) steel.push([box(0.02, 1.9, 0.02), 0x9aa4a6, -20.02, 0.95, 12.9 + i * 0.2]);
    steel.push([box(0.74, 0.05, 2.3), 0x596568, -20.4, 1.9, 14], [soft(0.7, 1.4, 0.5, 0.05), 0x2f7fb8, 14.6, 0.7, 12.6], [soft(0.5, 0.3, 0.02, 0.01), 0x10262e, 14.6, 1.05, 12.34], [soft(0.7, 1.5, 0.6, 0.05), 0xc7502e, -26, 0.75, 42], [soft(0.45, 0.3, 0.02, 0.01), 0xf6f3ea, -25.64, 1.1, 42, 0, Math.PI / 2], [box(0.45, 1.9, 1.4), 0x2d5f6c, 11.2, 0.95, 18.6], [box(0.46, 1.7, 0.02), 0x10262e, 11.19, 0.95, 18.6], [soft(0.05, 0.5, 0.34, 0.02), 0xd8f03c, 10.95, 1.25, 18.25], [soft(0.3, 0.2, 0.34, 0.08), 0xffffff, 11.2, 2.0, 18.9]);
    sign('Safety gear', 1.5, 0.42, 10.95, 2.4, 18.6, -Math.PI / 2, '#e8b33a', '#1a2326', 90); sign('Gas cage|No smoking', 1.6, 0.8, -20.84, 2.6, 14, Math.PI / 2, '#c7502e', '#fff', 84); sign('Charging', 1.2, 0.4, 14.6, 1.75, 12.6, Math.PI, '#2f7fb8', '#fff', 110); sign('Diesel', 1.2, 0.45, -26, 1.9, 42, Math.PI / 2, '#c7502e', '#fff', 130);
    const boardMap = makeSign(512, 320, (g, w, h) => { g.fillStyle = '#f7f1df'; g.fillRect(0, 0, w, h); g.fillStyle = '#0f3a44'; g.fillRect(0, 0, w, 66); g.fillStyle = '#fff4dc'; g.font = '700 42px "Space Grotesk", Arial'; g.fillText('Jobs today', 22, 47); g.fillStyle = '#20343a'; g.font = '600 26px "Space Grotesk", Arial'; ['Picking admin', 'Forklift driver', 'Picker', 'Stock controller', 'Production planner', 'Supply planner', 'Truck driver'].forEach((t, i) => g.fillText(t, 24, 102 + i * 32)); });
    const jobBoard = new THREE.Mesh(new THREE.PlaneGeometry(2, 1.25), new THREE.MeshStandardMaterial({ map: boardMap, roughness: 0.7, side: THREE.DoubleSide })); jobBoard.position.set(7.4, 1.7, 25.85); jobBoard.rotation.y = Math.PI; scene.add(jobBoard);
    sign('Picking admin', 1.9, 0.5, PT.admin.x, 2.5, PT.admin.z - 1.5, 0); sign('Stock control', 1.9, 0.5, -20.84, 2.4, PT.stock.z, Math.PI / 2);
    sign('Production plan', 1.9, 0.5, 20.84, 5, PT.lines.z, -Math.PI / 2, '#0f3a44', '#fff4dc', 64); sign('Supply plan', 1.9, 0.5, 20.84, 5, PT.supply.z, -Math.PI / 2, '#0f3a44', '#fff4dc', 76);
    sign('Open edge|Keep back', 1.3, 0.6, D.x0 + 0.02, D.y + 1.6, D.gap[0] - 0.75, Math.PI / 2, '#c7502e', '#fff', 78);
    for (const k of ['bay1', 'bay2', 'bay3', 'bay4']) { const z = L.ZONES[k], m = sign(z.name, 1.5, 0.62, z.x, 0.006, z.z - z.d / 2 - 0.45, 0, '#f4f1e6', '#1a2326', 150); m.rotation.set(-Math.PI / 2, 0, 0); }
    const aisleSigns = L.AISLES.map(a => sign(a.name, 1.0, 1.0, a.x, 5.4, L.RACK_Z + L.BAYS * L.BAY + 0.1, 0, '#e8b33a', '#1a2326', 380));

    // ─── OUTSIDE ─────────────────────────────────────────────────────────────
    const out = [], rnd = makeRandom(11), inRoad = (x, z) => Math.abs(z - 43) < 20 && Math.abs(x) < 50 || Math.abs(Math.abs(x) - 46) < 9 || Math.abs(z - 148) < 13 || Math.abs(x) < 24 && Math.abs(z) < 29;
    out.push([box(22, 5, 9), 0xeae4d6, -8, 2.5, 161], [box(22.6, 0.4, 9.6), 0xa65440, -8, 5.2, 161], [box(2.4, 2.8, 0.2), 0x2d5f6c, -8, 1.4, 156.45], ...[-16, -13, -3, 0].map(x => [box(1.7, 1.3, 0.12), 0x5f8794, x, 2.2, 156.46]));
    sign('Clinic|example site', 3.2, 1.2, -8, 4.05, 156.38, Math.PI, '#ffffff', '#1f7a68', 92);
    for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1, z = 62 + i * 3.3, w = 6 + rnd() * 2; out.push([box(w, 3.2, 5), [0xe5d3b3, 0xd9b99b, 0xcfd6cf, 0xe8dcc8][i % 4], side * (60 + rnd() * 4), 1.6, z], [new THREE.ConeGeometry(4.6, 1.7, 4), [0x9c4a35, 0x6d6f70, 0x8a4030, 0xa65440, 0x6d6f70][i % 5], side * 61.5, 4.05, z, 0, Math.PI / 4]); }
    for (const [x0, z0, x1, z1] of [[-47, 61, -51, 61], [22, 27, 50, 27], [-50, 27, -22, 27]]) for (let x = x0; x <= x1; x += 2.5) out.push([tube(0.04, 1.8, 6), 0x7b878a, x, 0.9, z0], [box(2.5, 0.04, 0.03), 0x7b878a, x + 1.25, 1.7, z0], [box(2.5, 0.04, 0.03), 0x7b878a, x + 1.25, 0.9, z0]);
    add(join(out), matt, false);
    const leaf = join([[new THREE.IcosahedronGeometry(1.5, 1), 0x4f7a3c, 0, 3.4, 0], [new THREE.IcosahedronGeometry(1.1, 1), 0x5f8d45, 0.7, 4.2, 0.4], [new THREE.IcosahedronGeometry(1, 1), 0x44702f, -0.8, 3.9, -0.3], [tube(0.14, 2.6, 7, 0.2), 0x6a5238, 0, 1.3, 0]]);
    const spots = []; while (spots.length < (lite ? 60 : 130)) { const x = -120 + rnd() * 240, z = -30 + rnd() * 260; if (!inRoad(x, z) && Math.abs(Math.abs(x) - 61) > 8 && !(Math.abs(x + 8) < 14 && z > 140 && z < 168)) spots.push([x, z, 0.8 + rnd() * 0.9]); }
    scene.add(scatter(leaf, matt, spots.length, (d, i) => { d.position.set(spots[i][0], 0, spots[i][1]); d.scale.setScalar(spots[i][2]); d.rotation.set(0, i, 0); }, 6));
    const car = join([[soft(1.75, 0.55, 4.1, 0.2), 0xffffff, 0, 0.6, 0], [soft(1.55, 0.55, 2.1, 0.22), 0x1c262b, 0, 1.08, 0.15], ...[-1, 1].flatMap(a => [-1.3, 1.3].map(b => [tube(0.32, 0.2, 18), 0x151719, a * 0.8, 0.32, b, 0, 0, Math.PI / 2]))]);
    L.PARKED_CARS.forEach(([x, z, along], i) => { const m = add(car, new THREE.MeshPhysicalMaterial({ vertexColors: true, color: linear([0xb23a2f, 0xe3e6e6, 0x2c5b8a][i]), roughness: 0.35, clearcoat: 1 })); m.position.set(x, 0, z); if (along) m.rotation.y = Math.PI / 2; });
    add(join([...trim, ...steel]), satin);

    // Picking shelf: twelve places, each with a code and a light
    const P = L.PICK, shelf = [], codes = []; for (let i = 0; i < P.count; i++) { const z = P.z0 + i * P.step; for (const y of [0.35, 0.95, 1.5]) for (const k of [-0.2, 0.2]) shelf.push([soft(0.42, 0.3, 0.36, 0.01, 1), KIND_COLOURS[i % 6], P.x + 0.55, y + 0.16, z + k]); }
    for (const y of [0.32, 0.92, 1.47, 1.95]) shelf.push([box(0.62, 0.05, P.step * P.count), 0x596568, P.x + 0.55, y, P.z0 + P.step * (P.count - 1) / 2]);
    for (let i = 0; i <= P.count; i++) shelf.push([box(0.6, 1.95, 0.04), 0x2d5f6c, P.x + 0.55, 0.97, P.z0 + (i - 0.5) * P.step]);
    add(join(shelf), satin);
    const lights = Array.from({ length: P.count }, (_, i) => { const m = new THREE.Mesh(box(0.05, 0.09, 0.16), new THREE.MeshBasicMaterial({ color: linear(0x24343a) })); m.position.set(P.x + 0.21, 1.98, P.z0 + i * P.step); scene.add(m); return m; });
    const setCodes = list => list.forEach((c, i) => { codes[i] && scene.remove(codes[i]); codes[i] = sign(c, 0.6, 0.2, P.x + 0.22, 1.8, P.z0 + i * P.step, -Math.PI / 2, '#f7f1df', '#10262e', 130); });

    // ─── WHAT THE PHYSICS MOVES ──────────────────────────────────────────────
    const dummy = new THREE.Object3D(), many = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
    const woodParts = []; for (const k of [-0.55, 0, 0.55]) woodParts.push([box(0.1, 0.022, 1), 0xb08a58, k, 0.011, 0], ...[-0.45, 0, 0.45].map(z => [box(0.1, 0.09, 0.1), 0x96703f, k, 0.067, z]), [box(0.1, 0.022, 1), 0xb08a58, k, 0.123, 0]);
    for (let i = 0; i < 6; i++) woodParts.push([box(1.2, 0.022, 0.12), i % 2 ? 0xc29a64 : 0xb58d57, 0, 0.156, -0.44 + i * 0.176]);
    const pallets = many(join(woodParts), matt, 130);
    const cartonMap = makeSign(256, 256, (g, w, h) => { g.fillStyle = '#e8d2ab'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 116, w, 22); g.strokeStyle = 'rgba(60,40,15,.75)'; g.lineWidth = 7; g.strokeRect(0, 0, w, h); g.fillStyle = '#fffdf5'; g.fillRect(150, 160, 78, 56); g.fillStyle = '#222'; for (let i = 0; i < 12; i++) g.fillRect(158 + i * 5, 168, 1 + i % 3, 28); });
    const blocks = []; for (let l = 0; l < 3; l++) for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const g = box(0.366, 0.328, 0.452); g.translate(-0.373 + a * 0.373, (l + 0.5) / 3, -0.23 + b * 0.46); blocks.push(g.index ? g.toNonIndexed() : g); }
    const cartonMat = new THREE.MeshStandardMaterial({ map: cartonMap, roughness: 0.85, envMapIntensity: 0.4 });
    const loads = many(THREE.mergeBufferGeometries(blocks), cartonMat, 130), boxGeo = soft(0.53, 1, 0.43, 0.012, 1), loose = many(boxGeo, cartonMat, 400);
    const upright = [[box(0.09, L.RACK_HIGH, 0.09), 0x2f5f9e, -0.45, L.RACK_HIGH / 2, 0], [box(0.09, L.RACK_HIGH, 0.09), 0x2f5f9e, 0.45, L.RACK_HIGH / 2, 0], ...[-0.45, 0.45].map(k => [box(0.16, 0.45, 0.17), 0xf0b429, k, 0.225, 0])]; for (let i = 0; i < 5; i++) upright.push([box(0.95, 0.04, 0.03), 0x6d8fbd, 0, 0.5 + i * 0.9, 0, 0, 0, i % 2 ? 0.6 : -0.6]);
    const uprights = many(join(upright), satin, sim.uprights.length), beams = many(join([-0.42, 0.42].map(k => [box(0.06, 0.12, L.BAY - 0.1), 0xe8762c, k, 0, 0])), satin, sim.beams.length);
    const cone = join([[new THREE.ConeGeometry(0.17, 0.68, 20), 0xf0641e, 0, 0.02, 0], [box(0.38, 0.04, 0.38), 0x202326, 0, -0.33, 0], [tube(0.075, 0.11, 20, 0.105), 0xffffff, 0, 0.06, 0]]), drum = join([[tube(0.29, 0.88, 24), 0x2f7fb8, 0, 0, 0], ...[-0.15, 0.15].map(y => [tube(0.3, 0.04, 24), 0x24618c, 0, y, 0])]);
    const props = sim.props.map(p => ({ p, mesh: add(p.kind === 'cone' ? cone : drum, satin) }));
    const robotGeo = join([[soft(1.5, 0.26, 1.7, 0.06), 0xf2f3ee, 0, 0, 0], [soft(1.53, 0.08, 1.73, 0.04), 0x1f8fa3, 0, -0.03, 0], [box(1.3, 0.03, 1.5), 0x3a4246, 0, 0.15, 0], [box(0.6, 0.05, 0.02), 0x111416, 0, 0.02, -0.86]]);
    const robots = sim.robots.map(r => { const g = new THREE.Group(), b = new THREE.Mesh(robotGeo, satin), l = new THREE.Mesh(box(1.1, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: linear(0x37e0a0) })); b.castShadow = true; l.position.set(0, 0.08, -0.86); g.add(b, l); const goods = new THREE.Mesh(join([-0.35, 0.35].flatMap(x => [-0.4, 0.4].map(z => [soft(0.6, 0.45, 0.6, 0.02), KIND_COLOURS[(x > 0) * 2 + (z > 0)], x, 0.4, z]))), satin); goods.visible = false; g.add(goods); scene.add(g); return { r, g, l, goods }; });

    // Machines
    function lamp(g, x, y, z, hex, w = 0.1, h = 0.07) { const m = new THREE.Mesh(soft(w, h, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: linear(hex) })); m.position.set(x, y, z); g.add(m); m.userData.hex = linear(hex); return m; }
    const glow = (m, on) => m.material.color.copy(m.userData.hex).multiplyScalar(on ? 3 : 0.35);
    function buildForklift(colour) {
        const g = new THREE.Group(), parts = forkliftParts(colour), mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15, clearcoat: 0.7, clearcoatRoughness: 0.15, envMapIntensity: 0.9 });
        const body = new THREE.Mesh(parts.body, mat), forks = new THREE.Group(), blades = new THREE.Mesh(parts.forks, mat), mast = new THREE.Mesh(join([-0.31, 0.31].map(k => [soft(0.06, 2.1, 0.1, 0.015), 0x4a5259, k, 1.2, -0.9]).concat([[soft(0.66, 0.08, 0.08, 0.02), 0x4a5259, 0, 2.2, -0.9]])), mat);
        blades.position.y = -0.055; forks.add(blades); [body, blades, mast].forEach(m => { m.castShadow = m.receiveShadow = true; });
        const tilt = new THREE.Group(); tilt.position.set(0, 0.3, -0.86); const inner = new THREE.Group(); inner.position.set(0, -0.3, 0.86); inner.add(forks, mast); tilt.add(inner); g.add(body, tilt);
        const gas = new THREE.Mesh(join([[tube(0.16, 0.62, 18), 0xd8dcdf, 0, 1.18, 1.12, 0, 0, Math.PI / 2], [tube(0.05, 0.08, 10), 0xc7502e, -0.35, 1.18, 1.12, 0, 0, Math.PI / 2]]), mat); g.add(gas);
        const lampsOf = { left: [lamp(g, -0.46, 2.06, -0.32, 0xff9020), lamp(g, -0.47, 1.0, 1.16, 0xff9020)], right: [lamp(g, 0.46, 2.06, -0.32, 0xff9020), lamp(g, 0.47, 1.0, 1.16, 0xff9020)], head: [lamp(g, -0.36, 2.02, -0.36, 0xfff2cc, 0.13, 0.1), lamp(g, 0.36, 2.02, -0.36, 0xfff2cc, 0.13, 0.1)], beacon: [lamp(g, 0, 2.27, 0.45, 0xff9020, 0.13, 0.12)] };
        return { g, body, forks, tilt, mast, lampsOf };
    }
    function buildPallet() {
        const g = new THREE.Group(), mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1, clearcoat: 0.6, envMapIntensity: 0.9 }), W1 = 0xf4f3ec;
        const body = new THREE.Mesh(join([[soft(0.72, 0.62, 0.46, 0.09, 4), W1, 0, 0.5, -0.36], [soft(0.68, 0.16, 0.4, 0.06, 4), 0x1f8fa3, 0, 0.88, -0.36], [soft(0.66, 0.06, 0.52, 0.02), 0x2a2f33, 0, 0.19, 0.26], [soft(0.6, 0.02, 0.44, 0.008), 0x596568, 0, 0.225, 0.26], [bend([[-0.3, 0.9, -0.28], [-0.33, 1.25, -0.12], [0, 1.3, -0.06], [0.33, 1.25, -0.12], [0.3, 0.9, -0.28]], 0.024, 40), 0x2a2f33], [tube(0.11, 0.09, 20), 0x15171a, 0, 0.11, 0.1, 0, 0, Math.PI / 2], [soft(0.3, 0.12, 0.05, 0.02), 0x10262e, 0, 1.24, -0.14, -0.5]]), mat);
        const forks = new THREE.Group(), blades = new THREE.Mesh(join([-0.24, 0.24].flatMap(k => [[soft(0.15, 0.045, 1.14, 0.02), 0x1f8fa3, k, 0, -1.5], [tube(0.045, 0.1, 12), 0x15171a, k, -0.02, -1.95, 0, 0, Math.PI / 2]]).concat([[soft(0.66, 0.4, 0.06, 0.02), 0x1f8fa3, 0, 0.22, -0.94]])), mat); forks.add(blades); [body, blades].forEach(m => { m.castShadow = m.receiveShadow = true; }); g.add(body, forks);
        return { g, body, forks, lampsOf: { left: [lamp(g, -0.33, 0.7, -0.14, 0xff9020)], right: [lamp(g, 0.33, 0.7, -0.14, 0xff9020)], head: [lamp(g, 0, 0.72, -0.62, 0xfff2cc)], beacon: [] } };
    }
    function buildLorry() {
        const t = buildTruck(env), i = t.truck.children.indexOf(t.hero), cargo = t.truck.children[i - 1]; t.truck.remove(t.hero, cargo, t.pool);
        const g = t.truck, straps = new THREE.Group(); g.add(straps);
        return { g, body: null, wheels: t.wheels, straps, lampsOf: { left: [lamp(g, -1.12, 0.75, -4.6, 0xff9020, 0.16), lamp(g, -1.1, 0.78, 4.5, 0xff9020, 0.16)], right: [lamp(g, 1.12, 0.75, -4.6, 0xff9020, 0.16), lamp(g, 1.1, 0.78, 4.5, 0xff9020, 0.16)], head: [], beacon: [] } };
    }
    const machines = sim.machines.map(m => { const v = m.type === 'truck' ? buildLorry() : m.type === 'ppt' ? buildPallet() : buildForklift(m.robotic ? 0x3f7fc4 : 0xf0a030); scene.add(v.g); v.m = m; v.shape0 = v.body && v.body.geometry.attributes.position.array.slice(); return v; });
    // A crash pushes the panels in where the hit was, and leaves the paint scraped
    function dent(m, at, hurt) {
        const v = machines.find(q => q.m === m); if (!v || !v.body || !at) return; const pos = v.body.geometry.attributes.position, col = v.body.geometry.attributes.color, reach = 0.32 + Math.min(0.4, hurt * 0.012), deep = Math.min(0.17, 0.03 + hurt * 0.006), len = Math.hypot(at.x, at.z) || 1;
        for (let i = 0; i < pos.count; i++) { const d = Math.hypot(pos.getX(i) - at.x, pos.getY(i) - at.y, pos.getZ(i) - at.z); if (d > reach) continue; const k = 1 - d / reach, n = 0.7 + 0.3 * Math.sin(pos.getX(i) * 31 + pos.getY(i) * 23); pos.setXYZ(i, pos.getX(i) - at.x / len * deep * k * n, pos.getY(i), pos.getZ(i) - at.z / len * deep * k * n); const s = 1 - 0.65 * k; col.setXYZ(i, col.getX(i) * s, col.getY(i) * s, col.getZ(i) * s); }
        pos.needsUpdate = col.needsUpdate = true;
    }
    function repair(m) { const v = machines.find(q => q.m === m); if (!v || !v.body) return; const fresh = m.type === 'ppt' ? buildPallet() : buildForklift(m.robotic ? 0x3f7fc4 : 0xf0a030); v.body.geometry.dispose(); v.body.geometry = fresh.body.geometry; }

    // People: recorded walking and standing, and the physics when they are knocked down
    const models = {}, folk = []; const loader = new THREE.GLTFLoader();
    const peopleReady = Promise.all(['a', 'b', 'c'].map(n => loader.loadAsync(new URL(`../../assets/people/worker-${n}.glb`, import.meta.url).href).then(g => { g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material.envMapIntensity = 0.5; } }); models[n] = g; }))).then(() => { const make = (p, who, geared) => { const body = THREE.cloneSkinned(models[who].scene), holder = new THREE.Group(), mixer = new THREE.AnimationMixer(body), clip = n => { const c = THREE.AnimationClip.findByName(models[who].animations, n); return c && mixer.clipAction(c); }; holder.add(body); body.position.y = -0.88; scene.add(holder); const f = { p, holder, body, mixer, walk: clip('walk').play(), idle: clip('idle').play(), w: 0, geared }; if (p.player && !geared || p.bare) body.traverse(o => { if (o.isMesh && /helmet/.test(o.material.name)) o.visible = false; }); folk.push(f); };
        sim.people.forEach(p => { make(p, p.who, false); if (p.player) make(p, 'b', true); }); const d = THREE.cloneSkinned(models.b.scene), mix = new THREE.AnimationMixer(d); mix.clipAction(THREE.AnimationClip.findByName(models.b.animations, 'sit')).play(); mix.setTime(5); d.rotation.y = Math.PI; driver.add(d); const d2 = THREE.cloneSkinned(models.b.scene), mix2 = new THREE.AnimationMixer(d2); mix2.clipAction(THREE.AnimationClip.findByName(models.b.animations, 'sit')).play(); mix2.setTime(4); d2.rotation.y = Math.PI; d2.position.set(0, 0.06, 0.2); machines.filter(v => v.m.robotic).forEach(v => v.g.add(d2)); }).catch(e => console.warn('Workers could not load:', e.message));
    const driver = new THREE.Group(); driver.visible = false; scene.add(driver);

    // Where to go: a ring on the floor, a pointer above it, and an outline round the right pallet
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 48), new THREE.MeshBasicMaterial({ color: linear(0xffb52e).multiplyScalar(1.6), transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.55, 4), new THREE.MeshBasicMaterial({ color: linear(0xffb52e).multiplyScalar(1.6) })); arrow.rotation.x = Math.PI;
    const frame = new THREE.LineSegments(new THREE.EdgesGeometry(box(1.3, 1.35, 1.1)), new THREE.LineBasicMaterial({ color: linear(0xffd54a).multiplyScalar(2) })); [ring, arrow, frame].forEach(o => { o.visible = false; scene.add(o); });

    const c = new THREE.Color(), kinds = KIND_COLOURS.map(h => linear(h).lerp(new THREE.Color(1, 1, 1), 0.25)), bent = new THREE.Color();
    function draw(time, dt, { focus, target, highlight, indicators, lit, tagged, player, hidePlayer }) {
        let n = 0; sim.pallets.forEach(p => { if (p.gone || n >= 130) return; const t = p.body.translation(), q = p.body.rotation(); T(dummy, t); Q(dummy, q); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); pallets.setMatrixAt(n, dummy.matrix); dummy.scale.set(1, p.whole ? p.tall : 0.0001, 1); dummy.translateY(L.PALLET.h); dummy.updateMatrix(); loads.setMatrixAt(n, dummy.matrix); c.copy(kinds[p.kind]); if (tagged && tagged.has(p)) c.setRGB(1, 0.12, 0.08); loads.setColorAt(n, c); n++; });
        pallets.count = loads.count = n; pallets.instanceMatrix.needsUpdate = loads.instanceMatrix.needsUpdate = true; loads.instanceColor.needsUpdate = true;
        n = 0; for (const b of sim.cartons.slice(-400)) { T(dummy, b.body.translation()); Q(dummy, b.body.rotation()); dummy.scale.set(1, b.h - 0.02, 1); dummy.updateMatrix(); loose.setMatrixAt(n, dummy.matrix); loose.setColorAt(n, kinds[b.kind]); n++; } loose.count = n; loose.instanceMatrix.needsUpdate = true; if (loose.instanceColor) loose.instanceColor.needsUpdate = true;
        for (const [mesh, list] of [[uprights, sim.uprights], [beams, sim.beams]]) { list.forEach((u, i) => { T(dummy, u.body.translation()); Q(dummy, u.body.rotation()); dummy.scale.set(1, 1, 1); if (!u.loose) { dummy.rotation.z += Math.sin(time * 31 + i) * u.shake * 0.012 + Math.min(0.03, u.hurt * 0.0003); if (u.level) { dummy.position.x += Math.sin(time * 31 + u.bay) * u.shake * 0.02 * u.level; dummy.position.y -= Math.min(0.05, u.strain * 0.01); } } dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, bent.setRGB(1, 1 - Math.min(0.6, u.hurt / 120), 1 - Math.min(0.7, u.hurt / 120))); }); mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
        props.forEach(({ p, mesh }) => { T(mesh, p.body.translation()); Q(mesh, p.body.rotation()); });
        robots.forEach(v => { T(v.g, v.r.body.translation()); Q(v.g, v.r.body.rotation()); v.goods.visible = !!v.r.loaded; v.l.material.color.setHex(v.r.state === 'broken' ? 0xff2010 : v.r.blocked ? 0xffa020 : 0x37e0a0); });
        const blink = Math.sin(time * 9) > 0;
        machines.forEach(v => {
            const m = v.m; T(v.g, m.body.translation()); Q(v.g, m.body.rotation());
            if (v.forks) { v.forks.position.set(m.shift, m.lift, 0); if (v.tilt) { v.tilt.rotation.x = m.tilt; v.mast.position.y = m.lift * 0.55; } }
            if (v.wheels) v.wheels.forEach((w, i) => { const front = i % 5 === 0, k = i < 5 ? 0 : 1, idx = front ? k : (i % 5 < 3 ? 2 : 4) + k; w.rotation.order = 'YXZ'; w.rotation.y = front ? m.steer : 0; w.rotation.x = -m.wheels[idx].spin; w.position.y = 0.52 - Math.max(-0.09, Math.min(0.09, m.wheels[idx].drop)); });
            const mine = indicators && indicators.machine === m, side = mine ? indicators.side : 0;
            v.lampsOf.left.forEach(l => glow(l, side < 0 && blink || side === 2 && blink)); v.lampsOf.right.forEach(l => glow(l, side > 0 && blink)); v.lampsOf.head.forEach(l => glow(l, m.robotic || mine && lit)); v.lampsOf.beacon.forEach(l => glow(l, (m.robotic || m.engine) && blink));
        });
        folk.forEach(f => { const { p } = f; f.holder.visible = (!p.player || f.geared === !!p.gear) && !p.riding && !p.away && !(p === player && hidePlayer); if (!f.holder.visible) return; T(f.holder, p.body.translation()); if (p.state === 'down') { Q(f.holder, p.body.rotation()); f.body.rotation.y = p.turn; } else { f.holder.quaternion.set(0, 0, 0, 1); let d = p.turn - f.body.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); f.body.rotation.y += d * Math.min(1, dt * 9); } f.w += ((p.moving && p.state === 'up' ? 1 : 0) - f.w) * Math.min(1, dt * 7); f.walk.setEffectiveWeight(Math.max(0.001, f.w)); f.idle.setEffectiveWeight(Math.max(0.001, 1 - f.w)); f.walk.setEffectiveTimeScale(Math.max(0.6, p.moving / 1.3)); if (p.state === 'up' && Math.hypot(f.holder.position.x - focus.x, f.holder.position.z - focus.z) < 45) f.mixer.update(dt); });
        const m = player && player.riding; driver.visible = !!m && !hidePlayer && m.type !== 'ppt'; if (m && driver.visible) { T(driver, sim.inWorld(m, { x: m.spec.seat[0], y: m.spec.seat[1], z: m.spec.seat[2] })); Q(driver, m.body.rotation()); }
        ring.visible = arrow.visible = !!target; if (target) { const s = target.r ? Math.min(3, target.r) : 1; ring.position.set(target.x, (target.y || 0) + 0.04, target.z); ring.scale.setScalar(s * (1 + Math.sin(time * 4) * 0.05)); arrow.position.set(target.x, (target.y || 0) + (target.high || 2.6) + Math.sin(time * 3) * 0.15, target.z); arrow.rotation.y = time; }
        frame.visible = !!highlight; if (highlight) { T(frame, highlight.body.translation()); Q(frame, highlight.body.rotation()); frame.translateY(0.66); }
        sun.position.set(focus.x + 9, focus.y + 26, focus.z + 11); sun.target.position.set(focus.x, focus.y, focus.z);
        renderer.render(scene, camera);
    }
    let sharp = Math.min(devicePixelRatio || 1, lite ? 1.25 : 1.6);
    function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setPixelRatio(sharp); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    return { renderer, scene, camera, draw, resize, dent, repair, setCodes, lights, roof, peopleReady, sharpen: k => { sharp = Math.max(0.6, Math.min(1.6, sharp * k)); resize(); }, linear, THREE };
}
