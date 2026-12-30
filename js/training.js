// The 3D objects in Education & Certifications: one real thing for each course,
// slowly turning. One small renderer draws them all and copies each into its card.
import * as THREE from './vendor/three-r136.min.js';
import { box, tube, join, linear, makeSign, makeRandom } from './kit.js';
import { soft, bend, hull, forkliftParts } from './shapes.js';

const W = 480, H = 270, FONT = '"Space Grotesk", Arial, sans-serif';
const canvases = [...document.querySelectorAll('canvas[data-object]')];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(W, H, false); renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const studio = new THREE.Scene(); studio.background = linear(0x55606a);
for (const [x, y, z, w, h] of [[-4, 4, 3, 3, 3], [4, 3, 2, 2, 4], [0, 5, -3, 6, 2]]) { const l = new THREE.Mesh(box(w, h, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.6, 5) })); l.position.set(x, y, z); l.lookAt(0, 0, 0); studio.add(l); }
const maker = new THREE.PMREMGenerator(renderer), envMap = maker.fromScene(studio, 0.03).texture; maker.dispose();

const satin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15, clearcoat: 0.5, clearcoatRoughness: 0.2, envMapIntensity: 0.9 });
const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.1 });
const paper = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.6 });
const mesh = (parts, material) => { const m = new THREE.Mesh(join(parts), material); m.castShadow = m.receiveShadow = true; return m; };
const face = (w, h, texture, x, y, z, rx = 0, lit = true) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit ? new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 }));
    m.position.set(x, y, z); m.rotation.x = rx; return m;
};
const group = (...things) => { const g = new THREE.Group(); g.add(...things); return g; };
const code = (g, x, y, rows, seed, colours, size = 14) => {
    const r = makeRandom(seed);
    for (let i = 0; i < rows; i++) { let at = x + [0, 24, 48, 48, 24][Math.floor(r() * 5)]; for (let k = 0; k < 2 + r() * 3; k++) { const w = 24 + r() * 70; g.fillStyle = colours[Math.floor(r() * colours.length)]; g.fillRect(at, y + i * size * 1.9, w, size); at += w + 12; } }
};
const INK = ['#6fd6e6', '#ffc878', '#c9d6da', '#8fe0a8', '#ff9a7a'];

const build = {
    // GenAI for Software Engineers: a laptop with code on the left and an assistant on the right
    laptop() {
        const screen = makeSign(960, 600, (g, w, h) => {
            g.fillStyle = '#0f252d'; g.fillRect(0, 0, w, h); g.fillStyle = '#16343e'; g.fillRect(0, 0, w, 46); g.fillRect(590, 46, 370, h);
            ['#ff7a66', '#ffc878', '#7fd89a'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(28 + i * 28, 23, 8, 0, 7); g.fill(); });
            code(g, 36, 84, 17, 5, INK, 15);
            g.font = `600 25px ${FONT}`;
            [['Write a test for this', '#ffc878', '#1c1408', 650, 90], ['Here is one. Check', '#24505c', '#eaf6f8', 612, 170], ['the empty case too.', '#24505c', '#eaf6f8', 612, 212], ['Good catch', '#ffc878', '#1c1408', 770, 300]].forEach(([t, b, f, x, y]) => { const tw = g.measureText(t).width; g.fillStyle = b; g.fillRect(x - 14, y - 6, tw + 28, 44); g.fillStyle = f; g.fillText(t, x, y + 25); });
        });
        const keys = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 13; c++) keys.push([soft(0.125, 0.03, 0.115, 0.012, 1), 0x1c2226, -0.9 + c * 0.15, 0.075, -0.42 + r * 0.14]);
        const lid = group(mesh([[soft(2.3, 1.5, 0.06, 0.03), 0xb9c1c6, 0, 0.75, 0]], metal), mesh([[soft(2.2, 1.4, 0.02, 0.01), 0x0a0d10, 0, 0.75, 0.032]], satin), face(2.1, 1.31, screen, 0, 0.76, 0.045));
        lid.position.set(0, 0.05, -0.76); lid.rotation.x = -0.3;
        return group(mesh([[soft(2.3, 0.09, 1.55, 0.04), 0xb9c1c6, 0, 0.02, 0], [soft(0.7, 0.01, 0.42, 0.004), 0x98a1a7, 0, 0.068, 0.5]], metal), mesh(keys, satin), lid);
    },
    // Full Stack: a screen with a website, a phone with the same site, a keyboard
    desk() {
        const page = (w, h, tall) => makeSign(w, h, (g) => {
            g.fillStyle = '#fff6e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c6675'; g.fillRect(0, 0, w, h * 0.09); g.fillStyle = '#ffb35c'; g.fillRect(w * 0.06, h * 0.15, w * 0.88, h * 0.32);
            g.fillStyle = '#1c1408'; g.fillRect(w * 0.12, h * 0.22, w * 0.42, h * 0.045); g.fillRect(w * 0.12, h * 0.29, w * 0.3, h * 0.03); g.fillStyle = '#0c6675'; g.fillRect(w * 0.12, h * 0.36, w * 0.2, h * 0.06);
            const n = tall ? 1 : 3; for (let i = 0; i < 3; i++) { const cw = w * 0.88 / n - (n > 1 ? 14 : 0), x = w * 0.06 + (n > 1 ? i * (cw + 21) : 0), y = h * 0.53 + (n > 1 ? 0 : i * h * 0.15), ch = tall ? h * 0.12 : h * 0.38; g.fillStyle = '#d9ecef'; g.fillRect(x, y, cw, ch); g.fillStyle = ['#35b8d0', '#ff8a6a', '#48c880'][i]; g.fillRect(x + 10, y + 10, tall ? cw * 0.25 : cw - 20, tall ? ch - 20 : ch * 0.45); g.fillStyle = '#5a6a70'; g.fillRect(x + (tall ? cw * 0.35 : 12), y + ch * (tall ? 0.4 : 0.7), cw * 0.5, 9); }
        });
        const keys = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 12; c++) keys.push([soft(0.095, 0.03, 0.09, 0.012, 1), c === 11 && r === 2 ? 0xffb35c : 0xe9edf0, -0.8 + c * 0.112, 0.08, 0.66 + r * 0.108]);
        const phone = group(mesh([[soft(0.42, 0.86, 0.045, 0.04, 5), 0x15191d]], satin), face(0.37, 0.79, page(260, 556, true), 0, 0, 0.026)); phone.position.set(1.28, 0.44, 0.55); phone.rotation.set(-0.22, -0.35, 0);
        const prop = mesh([[soft(0.3, 0.05, 0.3, 0.02), 0xb9c1c6, 1.3, 0.025, 0.5]], metal);
        return group(mesh([[soft(2.3, 1.36, 0.08, 0.04), 0x14181c, 0, 1.12, 0]], satin), face(2.18, 1.23, page(960, 540), 0, 1.12, 0.045),
            mesh([[tube(0.05, 0.5, 24), 0xb9c1c6, 0, 0.3, -0.08], [hull([{ z: -0.3, w: 0.5, lo: 0, hi: 0.04, r: 0.02 }, { z: 0, w: 0.9, lo: 0, hi: 0.05, r: 0.02 }, { z: 0.3, w: 0.7, lo: 0, hi: 0.03, r: 0.014 }], 28, 12), 0xb9c1c6]], metal), mesh([[soft(1.5, 0.06, 0.52, 0.03), 0x9aa5ab, -0.18, 0.03, 0.82]], metal), mesh(keys, satin), phone, prop);
    },
    // Data engineering on Azure: a server cabinet feeding a storage tank through a pipe
    data() {
        const fixed = [[soft(1.0, 2.0, 0.9, 0.05), 0x2b343b, -0.7, 1, 0]], steel = [], lights = [], r = makeRandom(8);
        for (let i = 0; i < 8; i++) { steel.push([soft(0.84, 0.18, 0.05, 0.02), 0x8d989f, -0.7, 0.2 + i * 0.226, 0.45]); for (let k = 0; k < 9; k++) fixed.push([soft(0.03, 0.09, 0.02, 0.008, 1), 0x15191d, -0.98 + k * 0.05, 0.2 + i * 0.226, 0.475]); for (let k = 0; k < 4; k++) lights.push([tube(0.017, 0.012, 10), [0x7dffb0, 0x6fe6ff, 0xffd070][Math.floor(r() * 3)], -0.46 + k * 0.05, 0.2 + i * 0.226, 0.48, Math.PI / 2]); }
        const lid = y => new THREE.LatheGeometry([[0, 0.1], [0.3, 0.09], [0.46, 0.05], [0.5, 0], [0.5, -0.36], [0.47, -0.4], [0, -0.4]].map(p => new THREE.Vector2(...p)), 48);
        for (let i = 0; i < 3; i++) { fixed.push([lid(), [0x0f7f96, 0x1b9cb6, 0x35b8d0][i], 0.75, 0.42 + i * 0.5, 0]); steel.push([new THREE.TorusGeometry(0.5, 0.018, 10, 60), 0xdfe6ea, 0.75, 0.42 + i * 0.5 - 0.2, 0, Math.PI / 2]); }
        steel.push([bend([[-0.7, 2.0, 0], [-0.7, 2.25, 0], [-0.4, 2.36, 0], [0.45, 2.36, 0], [0.75, 2.2, 0], [0.75, 1.5, 0]], 0.05), 0xffb35c]);
        const beads = [0, 1, 2, 3].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), new THREE.MeshBasicMaterial({ color: linear(0xfff0c8), toneMapped: false })));
        const path = new THREE.CatmullRomCurve3([[-0.7, 2.0, 0], [-0.7, 2.25, 0], [-0.4, 2.36, 0], [0.45, 2.36, 0], [0.75, 2.2, 0], [0.75, 1.5, 0]].map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.25);
        const all = group(mesh(fixed, satin), mesh(steel, metal), new THREE.Mesh(join(lights), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })), ...beads);
        all.userData.tick = t => beads.forEach((b, i) => b.position.copy(path.getPoint((t * 0.22 + i / 4) % 1)));
        return all;
    },
    // Data analytics: a chart board (a drawing of a chart, not real figures) and a magnifying glass
    chart() {
        const bars = [0.5, 0.8, 0.62, 1.1, 1.35].map((h, i) => [soft(0.26, h, 0.26, 0.04), [0x35b8d0, 0xffb35c, 0x48c880, 0xff8a6a, 0x35b8d0][i], -0.85 + i * 0.42, 0.1 + h / 2, 0]);
        const glass = new THREE.Mesh(new THREE.SphereGeometry(0.36, 40, 20), new THREE.MeshPhysicalMaterial({ color: linear(0xdff4fa), transparent: true, opacity: 0.25, roughness: 0.02, envMapIntensity: 2 })); glass.scale.z = 0.14;
        const lens = group(glass, mesh([[new THREE.TorusGeometry(0.37, 0.045, 14, 60), 0xd5dade]], metal), mesh([[tube(0.055, 0.7, 20, 0.07), 0x6a3e20, 0, -0.76, 0]], satin)); lens.position.set(0.75, 1.0, 0.52); lens.rotation.z = 0.7;
        return group(mesh([[soft(2.5, 0.1, 0.9, 0.04), 0xe9e2d2, 0, 0.05, 0.05], ...bars], satin), mesh([[bend([[-0.85, 0.85, 0], [-0.43, 1.15, 0], [-0.01, 0.98, 0], [0.41, 1.42, 0], [0.83, 1.68, 0]], 0.028), 0xffffff]], metal), lens);
    },
    // Freight handling: the forklift from the warehouse, carrying a pallet
    forklift() {
        const lift = forkliftParts(0xf0a030), boxes = [[soft(1.2, 0.12, 1.0, 0.02), 0x8a6338, 0, 0.13, -1.6]];
        for (const x of [-0.29, 0.29]) for (const z of [-1.84, -1.36]) for (const y of [0.43, 0.92]) boxes.push([soft(0.56, 0.47, 0.46, 0.02), y > 0.5 ? 0xb58b56 : 0xa87b48, x, y, z], [soft(0.09, 0.475, 0.465, 0.01, 1), 0xe0c898, x, y, z]);
        const part = g => { const m = new THREE.Mesh(g, satin); m.castShadow = m.receiveShadow = true; return m; };
        const load = group(part(lift.forks), mesh(boxes, paper)), all = group(part(lift.body), load);
        all.userData.tick = t => { load.position.y = 0.45 + Math.sin(t * 0.8) * 0.4; };
        all.userData.turn = 0.6;
        return all;
    },
    // Management: hard hat on a clipboard with a plan
    clipboard() {
        const plan = makeSign(600, 800, (g, w, h) => { g.fillStyle = '#fbf7ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c6675'; g.font = `800 58px ${FONT}`; g.fillText('Today', 60, 130); for (let i = 0; i < 6; i++) { const y = 200 + i * 92; g.strokeStyle = '#0c6675'; g.lineWidth = 7; g.strokeRect(60, y, 44, 44); if (i < 4) { g.strokeStyle = '#e2731c'; g.lineWidth = 11; g.beginPath(); g.moveTo(66, y + 20); g.lineTo(82, y + 38); g.lineTo(118, y - 10); g.stroke(); } g.fillStyle = '#8b979b'; g.fillRect(140, y + 12, 220 + (i * 73) % 170, 18); } });
        const board = group(mesh([[soft(1.4, 1.9, 0.06, 0.05), 0x8a5a30]], satin), face(1.2, 1.6, plan, 0, -0.06, 0.036, 0, false), mesh([[soft(0.5, 0.13, 0.08, 0.03), 0xc4ccd1, 0, 0.84, 0.06], [bend([[-0.13, 0.88, 0.06], [-0.1, 1.02, 0.06], [0.1, 1.02, 0.06], [0.13, 0.88, 0.06]], 0.022), 0xc4ccd1]], metal));
        board.position.set(-0.4, 0.93, -0.1); board.rotation.x = -0.24;
        const dome = new THREE.SphereGeometry(0.5, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(0.92, 0.86, 1.1);
        const brim = new THREE.TorusGeometry(0.5, 0.035, 12, 64); brim.rotateX(Math.PI / 2); brim.scale(0.97, 0.8, 1.16);
        const peak = hull([{ z: 0.4, w: 0.86, lo: 0, hi: 0.05, r: 0.02 }, { z: 0.62, w: 0.72, lo: -0.02, hi: 0.03, r: 0.02 }, { z: 0.76, w: 0.36, lo: -0.035, hi: 0.005, r: 0.018 }], 28, 14);
        const ridges = [-0.13, 0, 0.13].map(x => [bend([[x, 0.08, -0.53], [x, 0.36, -0.36], [x, 0.44, 0], [x, 0.36, 0.36], [x, 0.08, 0.53]], 0.03), 0xffc040]);
        const hat = mesh([[dome, 0xf5ae24], [brim, 0xf5ae24], [peak, 0xf5ae24], ...ridges], satin); hat.position.set(0.72, 0.04, 0.55); hat.rotation.y = 0.5;
        return group(board, hat);
    },
    // freeCodeCamp: four courses, four books
    books() {
        const parts = [], pages = [];
        [[0x0c6675, 0.05], [0xe2731c, -0.09], [0x2f8f5a, 0.12], [0xa83222, -0.03]].forEach(([c, ry], i) => { const y = 0.16 + i * 0.3, w = 1.9 - i * 0.1; for (const s of [-1, 1]) parts.push([soft(w, 0.035, 1.3, 0.014), c, 0, y + s * 0.125, 0, 0, ry]); parts.push([soft(0.05, 0.28, 1.3, 0.02), c, -Math.cos(ry) * w / 2, y, Math.sin(ry) * w / 2, 0, ry]); pages.push([soft(w - 0.1, 0.22, 1.22, 0.02), 0xf6eedb, 0.01, y, 0, 0, ry]); });
        const cup = new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.23, 0.03], [0.25, 0.42], [0.225, 0.42], [0.2, 0.06], [0, 0.05]].map(p => new THREE.Vector2(...p)), 40);
        return group(mesh(parts, satin), mesh(pages, paper), mesh([[cup, 0xfff1dc, 0.2, 1.23, 0.1], [new THREE.TorusGeometry(0.12, 0.03, 12, 30), 0xfff1dc, 0.49, 1.45, 0.1], [tube(0.22, 0.01, 30), 0x3a2010, 0.2, 1.57, 0.1]], satin));
    },
};

const sets = canvases.map(canvas => {
    const scene = new THREE.Scene(); scene.environment = envMap;
    const spin = new THREE.Group(), object = build[canvas.dataset.object]();
    object.userData.tick?.(0.6);
    const size = new THREE.Box3().setFromObject(object), mid = size.getCenter(new THREE.Vector3()), radius = size.getSize(mid.clone()).length() / 2;
    const c = size.getCenter(new THREE.Vector3()); object.position.set(-c.x, -c.y, -c.z); spin.add(object); scene.add(spin);
    const key = new THREE.DirectionalLight(linear(0xffe6c0), 2.4); key.position.set(-radius * 1.5, radius * 2.4, radius * 2); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -radius * 1.2, right: radius * 1.2, top: radius * 1.2, bottom: -radius * 1.2, near: 0.1, far: radius * 7 }); scene.add(key, new THREE.HemisphereLight(0xcfe4f0, 0x6a5038, 0.5));
    const camera = new THREE.PerspectiveCamera(26, W / H, 0.1, 100), d = radius / Math.sin(13 * Math.PI / 180) * 0.8; camera.position.set(0, d * 0.27, d * 0.96); camera.lookAt(0, 0, 0);
    canvas.width = W; canvas.height = H;
    return { canvas, pen: canvas.getContext('2d'), scene, camera, spin, object, seen: false, base: object.userData.turn || 0 };
});
function draw(s, t) {
    s.spin.rotation.y = s.base - 0.35 + Math.sin(t * 0.45) * 0.55; s.object.userData.tick?.(t);
    renderer.render(s.scene, s.camera); s.pen.clearRect(0, 0, W, H); s.pen.drawImage(renderer.domElement, 0, 0);
}
sets.forEach(s => draw(s, 0.6));
if (!still) {
    const watch = new IntersectionObserver(list => { list.forEach(e => { sets.find(s => s.canvas === e.target).seen = e.isIntersecting; }); wake(); });
    sets.forEach(s => watch.observe(s.canvas));
    let running = false, turn = 0;
    const loop = now => {
        const live = sets.filter(s => s.seen); if (!live.length) { running = false; return; }
        for (let i = 0; i < Math.min(2, live.length); i++) draw(live[turn++ % live.length], now / 1000);   // two a frame keeps phones cool
        requestAnimationFrame(loop);
    };
    const wake = () => { if (!running && sets.some(s => s.seen)) { running = true; requestAnimationFrame(loop); } };
}
