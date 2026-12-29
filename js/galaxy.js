import * as THREE from 'https://cdn.skypack.dev/three@0.136.0';
import { FontLoader } from 'https://cdn.skypack.dev/three@0.136.0/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'https://cdn.skypack.dev/three@0.136.0/examples/jsm/geometries/TextGeometry.js';

// ─── CONSTANTS ───────────────────────────────────────────────────────────────
const FLOOR_Y  = -22;
const CEIL_Y   = 32;
const W_HALF   = 58;  // half-width of warehouse
const DEPTH    = 280; // total z-length each side

// ─── STATE ───────────────────────────────────────────────────────────────────
let isDarkState       = true;
let targetSpeed       = 0.2;
let currentSpeed      = 0.2;
let scrollPercent     = 0;
let smoothScroll      = 0;
let mouseX = 0, mouseY = 0;
let conveyorBoxes     = [];
let agvRobots         = [];
let serverLEDs        = [];
let networkPackets    = [];
let dustParticles     = null;
let laserLine         = null;
let gantryCrane       = null;
let cargoGlows        = [];
let floatingLabels    = [];
let systemFont        = null;

// Zone ambient point lights (one per zone)
let zoneLight1, zoneLight2, zoneLight3, zoneLight4, zoneLight5;
let ambientLight, sunLight;

// Holographic panels
let panels = [];

// ─── SCENE / RENDERER ────────────────────────────────────────────────────────
const container = document.getElementById('canvas-container');
const scene     = new THREE.Scene();
scene.background = new THREE.Color(0x04010d);
scene.fog        = new THREE.Fog(0x04010d, 60, 220);

const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.3, 600);
camera.position.set(0, 10, 110);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled  = true;
renderer.shadowMap.type     = THREE.PCFSoftShadowMap;
renderer.outputEncoding     = THREE.sRGBEncoding;
renderer.toneMapping        = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
container.appendChild(renderer.domElement);

const warehouseGroup = new THREE.Group();
scene.add(warehouseGroup);

// ─── LIGHTING ────────────────────────────────────────────────────────────────
function initLights() {
    ambientLight = new THREE.AmbientLight(0x151525, 1.0);
    scene.add(ambientLight);

    // Main directional fill from above
    sunLight = new THREE.DirectionalLight(0xc8d8ff, 0.4);
    sunLight.position.set(0, 50, 50);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far  = 300;
    sunLight.shadow.camera.left = -80;
    sunLight.shadow.camera.right = 80;
    sunLight.shadow.camera.top  = 60;
    sunLight.shadow.camera.bottom = -60;
    scene.add(sunLight);

    // Zone 1 – Hero: cool blue-white industrial
    zoneLight1 = new THREE.PointLight(0x7fc8ff, 6, 160);
    zoneLight1.position.set(0, CEIL_Y - 5, 90);
    scene.add(zoneLight1);

    // Zone 2 – WMS Scan: red scanner glow
    zoneLight2 = new THREE.PointLight(0xff2244, 8, 100);
    zoneLight2.position.set(-20, 5, 40);
    scene.add(zoneLight2);

    // Zone 3 – Coke Conveyor: warm amber/red
    zoneLight3 = new THREE.PointLight(0xff6020, 8, 120);
    zoneLight3.position.set(0, 0, -5);
    scene.add(zoneLight3);

    // Zone 4 – Mainframe: electric blue/violet
    zoneLight4 = new THREE.PointLight(0x4040ff, 10, 130);
    zoneLight4.position.set(0, 10, -80);
    scene.add(zoneLight4);

    // Zone 5 – Network Map: cyan-green
    zoneLight5 = new THREE.PointLight(0x00ffcc, 8, 140);
    zoneLight5.position.set(0, -10, -140);
    scene.add(zoneLight5);

    // Fluorescent tube lights above aisles (added as part of structural build)
}
initLights();

// ─── TEXTURE HELPERS ─────────────────────────────────────────────────────────
function makeHUDTexture(title, lines, accentHex) {
    const c  = document.createElement('canvas');
    c.width  = 512; c.height = 256;
    const ctx = c.getContext('2d');

    // Dark background
    ctx.fillStyle = 'rgba(4, 6, 20, 0.92)';
    ctx.fillRect(0, 0, 512, 256);

    // Outer border
    ctx.strokeStyle = accentHex;
    ctx.lineWidth   = 5;
    ctx.strokeRect(8, 8, 496, 240);

    // Title bar
    ctx.fillStyle = accentHex;
    ctx.fillRect(8, 8, 496, 42);
    ctx.fillStyle = '#000';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 36);

    // Content rows
    ctx.fillStyle = accentHex;
    ctx.font = 'bold 18px monospace';
    lines.forEach((ln, i) => {
        ctx.fillText(ln, 256, 95 + i * 52);
    });

    // Corner decorators
    const cs = 16;
    [[8,8],[504,8],[8,248],[504,248]].forEach(([x,y]) => {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth   = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - cs, y); ctx.lineTo(x + cs, y);
        ctx.moveTo(x, y - cs); ctx.lineTo(x, y + cs);
        ctx.stroke();
    });

    return new THREE.CanvasTexture(c);
}

function makeFloorLaneTexture() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#1c1c22';
    ctx.fillRect(0, 0, 512, 512);

    // Yellow aisle lane markings
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 244, 512, 12);
    ctx.fillRect(0, 256, 512, 12);

    // White boundary lines
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, 0, 4, 512);
    ctx.fillRect(508, 0, 4, 512);

    return new THREE.CanvasTexture(c);
}

function makeCrateFaceTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');

    // Red face
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 256, 256);

    // Ribbed slats
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = 0; y < 256; y += 36) {
        ctx.fillRect(0, y, 256, 5);
    }

    // White label rectangle
    ctx.fillStyle = '#fff';
    ctx.fillRect(40, 80, 176, 96);

    // Coca‑Cola text simulation
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 24px serif';
    ctx.textAlign = 'center';
    ctx.fillText('Coca-Cola', 128, 128);

    ctx.fillStyle = '#111';
    ctx.font = '12px monospace';
    ctx.fillText('SKU: CCBSA-330ML', 128, 155);

    return new THREE.CanvasTexture(c);
}

function makeServerFaceTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#050d1a';
    ctx.fillRect(0, 0, 256, 64);

    ctx.strokeStyle = '#1e3a5f';
    ctx.lineWidth = 1;
    ctx.strokeRect(2, 2, 252, 60);

    // LED dots
    const cols = ['#00ff41','#00f2ff','#f59e0b','#00ff41','#00f2ff','#ff0040'];
    cols.forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(20 + i * 36, 32, 4, 0, Math.PI * 2);
        ctx.fill();
    });

    ctx.fillStyle = '#1e3a5f';
    ctx.font = '9px monospace';
    ctx.fillText('MSD-365 NODE', 6, 12);
    ctx.fillText('ONLINE', 200, 12);

    return new THREE.CanvasTexture(c);
}

// ─── FLOOR ───────────────────────────────────────────────────────────────────
function buildFloor() {
    const laneTexture = makeFloorLaneTexture();
    laneTexture.wrapS = laneTexture.wrapT = THREE.RepeatWrapping;
    laneTexture.repeat.set(6, 30);

    const geo = new THREE.PlaneGeometry(W_HALF * 2, DEPTH * 2);
    const mat = new THREE.MeshStandardMaterial({
        map:          laneTexture,
        roughness:    0.85,
        metalness:    0.05,
    });
    const floor = new THREE.Mesh(geo, mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y  = FLOOR_Y;
    floor.receiveShadow = true;
    warehouseGroup.add(floor);

    // Reflective gloss strip down center aisle
    const stripGeo = new THREE.PlaneGeometry(6, DEPTH * 2);
    const stripMat = new THREE.MeshStandardMaterial({
        color: 0x00f2ff, transparent: true, opacity: 0.04,
        roughness: 0.1, metalness: 0.9, emissive: 0x00f2ff, emissiveIntensity: 0.03
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, FLOOR_Y + 0.02, 0);
    warehouseGroup.add(strip);
}

// ─── STRUCTURAL SHELL ─────────────────────────────────────────────────────────
function buildShell() {
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x2a2a3a, roughness: 0.7, metalness: 0.5 });
    const height  = CEIL_Y - FLOOR_Y;

    // Vertical columns every 20 units along Z
    for (let z = -DEPTH; z <= DEPTH; z += 20) {
        for (const x of [-W_HALF, W_HALF]) {
            const geo = new THREE.BoxGeometry(0.8, height, 0.8);
            const col = new THREE.Mesh(geo, beamMat);
            col.position.set(x, (FLOOR_Y + CEIL_Y) / 2, z);
            col.castShadow = true;
            warehouseGroup.add(col);
        }
    }

    // I-beam ceiling trusses across every 20 units
    for (let z = -DEPTH; z <= DEPTH; z += 20) {
        // Horizontal cross-beam (flange)
        const flangeGeo = new THREE.BoxGeometry(W_HALF * 2, 0.5, 0.4);
        const flange    = new THREE.Mesh(flangeGeo, beamMat);
        flange.position.set(0, CEIL_Y, z);
        flange.castShadow = true;
        warehouseGroup.add(flange);

        // Web of I-beam
        const webGeo = new THREE.BoxGeometry(W_HALF * 2, 1.8, 0.15);
        const web    = new THREE.Mesh(webGeo, beamMat);
        web.position.set(0, CEIL_Y - 1.0, z);
        warehouseGroup.add(web);

        // Bottom flange
        const bfGeo = new THREE.BoxGeometry(W_HALF * 2, 0.4, 0.55);
        const bf    = new THREE.Mesh(bfGeo, beamMat);
        bf.position.set(0, CEIL_Y - 2.0, z);
        warehouseGroup.add(bf);

        // Bolt connectors at columns
        for (const x of [-W_HALF, 0, W_HALF]) {
            const boltGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.6, 8);
            const bolt    = new THREE.Mesh(boltGeo, new THREE.MeshStandardMaterial({ color: 0x555566, metalness: 0.9 }));
            bolt.rotation.z = Math.PI / 2;
            bolt.position.set(x, CEIL_Y - 0.05, z);
            warehouseGroup.add(bolt);
        }

        // Fluorescent tube light above aisles
        addFluorescentTube(0, CEIL_Y - 3, z);
    }
}

function addFluorescentTube(x, y, z) {
    const tubeGeo = new THREE.CylinderGeometry(0.08, 0.08, 8, 8);
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0xe8f0ff });
    const tube    = new THREE.Mesh(tubeGeo, tubeMat);
    tube.rotation.z = Math.PI / 2;
    tube.position.set(x, y, z);
    warehouseGroup.add(tube);

    // Light emitted downward
    const ptLight = new THREE.PointLight(0xd8e8ff, 1.5, 35);
    ptLight.position.set(x, y - 1, z);
    warehouseGroup.add(ptLight);

    // Glow halo
    const haloGeo = new THREE.PlaneGeometry(10, 0.6);
    const haloMat = new THREE.MeshBasicMaterial({
        color: 0xd8e8ff, transparent: true, opacity: 0.06, side: THREE.DoubleSide
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(x, y - 0.3, z);
    warehouseGroup.add(halo);
}

// ─── RACKING SYSTEM ───────────────────────────────────────────────────────────
const RACK_X   = [-42, -28, 28, 42];
const SHELF_Y  = [-14, -4, 6, 16];
const CRATE_TEX = makeCrateFaceTexture();

function buildRacks() {
    RACK_X.forEach((rx, ri) => {
        for (let z = -DEPTH + 10; z <= DEPTH - 10; z += 22) {
            buildRackBay(rx, z, ri);
        }
    });
}

function buildRackBay(rx, z, rackIndex) {
    const postMat  = new THREE.MeshStandardMaterial({ color: 0x23243a, roughness: 0.6, metalness: 0.7 });
    const beamMat  = new THREE.MeshStandardMaterial({ color: 0xee6611, roughness: 0.5, metalness: 0.4 }); // Safety orange cross-beams

    const height = CEIL_Y - FLOOR_Y - 8;

    // Front & back post
    for (const dz of [-9, 9]) {
        const postGeo = new THREE.BoxGeometry(0.5, height, 0.5);
        const post    = new THREE.Mesh(postGeo, postMat);
        post.position.set(rx, (FLOOR_Y + CEIL_Y) / 2 - 3, z + dz);
        post.castShadow = true;
        warehouseGroup.add(post);
    }

    // Shelf beams + cargo
    SHELF_Y.forEach(sy => {
        // Front beam
        const beamGeo = new THREE.BoxGeometry(0.3, 0.4, 18);
        const beam    = new THREE.Mesh(beamGeo, beamMat);
        beam.position.set(rx, sy, z);
        warehouseGroup.add(beam);

        // Shelf deck
        const deckGeo = new THREE.BoxGeometry(3.5, 0.08, 17);
        const deckMat = new THREE.MeshStandardMaterial({ color: 0x1a1a28, roughness: 0.9 });
        const deck    = new THREE.Mesh(deckGeo, deckMat);
        deck.position.set(rx, sy + 0.25, z);
        deck.receiveShadow = true;
        warehouseGroup.add(deck);

        // Populate cargo
        const isServerZone = (z < -55) && (rackIndex === 1 || rackIndex === 2);
        if (isServerZone) {
            addServerDrawer(rx, sy + 0.6, z);
        } else {
            const chance = Math.random();
            if (chance > 0.15) {
                addCargoCrate(rx, sy + 0.3, z + (Math.random() - 0.5) * 10, rackIndex === 0 || rackIndex === 3);
            }
        }
    });
}

function addCargoCrate(x, y, z, isCoke) {
    const w = 2.0 + Math.random() * 0.8;
    const h = 1.4 + Math.random() * 0.6;
    const d = 2.0 + Math.random() * 0.8;
    const geo = new THREE.BoxGeometry(w, h, d);

    let mat;
    if (isCoke && Math.random() > 0.5) {
        mat = new THREE.MeshStandardMaterial({ map: CRATE_TEX, roughness: 0.6, metalness: 0.1 });
    } else {
        const cols = [0x2563eb, 0x7c3aed, 0x059669, 0xd97706, 0x6b7280];
        const col  = cols[Math.floor(Math.random() * cols.length)];
        mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.65, metalness: 0.1 });
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    warehouseGroup.add(mesh);

    // Emissive glow rim
    const rimGeo  = new THREE.EdgesGeometry(geo);
    const rimMat  = new THREE.LineBasicMaterial({ color: isCoke ? 0xff3333 : 0x00f2ff, transparent: true, opacity: 0.35 });
    const rim     = new THREE.LineSegments(rimGeo, rimMat);
    mesh.add(rim);
    cargoGlows.push({ rim, time: Math.random() * Math.PI * 2 });
}

const SRV_TEX = makeServerFaceTexture();
function addServerDrawer(x, y, z) {
    const geo = new THREE.BoxGeometry(3.2, 1.1, 16);
    const mat = new THREE.MeshStandardMaterial({ color: 0x080e1a, roughness: 0.3, metalness: 0.85 });
    const srv = new THREE.Mesh(geo, mat);
    srv.position.set(x, y + 0.55, z);
    srv.castShadow = true;
    warehouseGroup.add(srv);

    // Face plate with texture
    const faceGeo = new THREE.PlaneGeometry(3.1, 1.0);
    const faceMat = new THREE.MeshBasicMaterial({ map: SRV_TEX, transparent: true });
    const face    = new THREE.Mesh(faceGeo, faceMat);
    // Orient to face the central aisle
    face.position.set(x > 0 ? -1.65 : 1.65, y + 0.55, z);
    face.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2;
    warehouseGroup.add(face);

    // Small LED indicator dots (dynamic)
    for (let i = 0; i < 4; i++) {
        const ledGeo = new THREE.SphereGeometry(0.07, 6, 6);
        const ledMat = new THREE.MeshBasicMaterial({ color: Math.random() > 0.4 ? 0x00ff41 : 0x00f2ff });
        const led    = new THREE.Mesh(ledGeo, ledMat);
        led.position.set(x > 0 ? -1.7 : 1.7, y + 0.55, z - 5 + i * 3.2);
        warehouseGroup.add(led);
        serverLEDs.push(led);
    }
}

// ─── CONVEYOR WITH COCA-COLA CRATES ──────────────────────────────────────────
function buildConveyor() {
    const LENGTH = 260;
    const CY     = FLOOR_Y + 2.8;

    // Frame
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1f2030, roughness: 0.7, metalness: 0.8 });
    const frameGeo = new THREE.BoxGeometry(4.5, 0.35, LENGTH);
    const frame    = new THREE.Mesh(frameGeo, frameMat);
    frame.position.set(0, CY, 0);
    frame.receiveShadow = true;
    warehouseGroup.add(frame);

    // Side rails
    for (const ox of [-2.4, 2.4]) {
        const railGeo = new THREE.BoxGeometry(0.18, 0.6, LENGTH);
        const rail    = new THREE.Mesh(railGeo, frameMat);
        rail.position.set(ox, CY + 0.3, 0);
        warehouseGroup.add(rail);
    }

    // Rollers
    const rollerMat = new THREE.MeshStandardMaterial({ color: 0x44475a, metalness: 0.9, roughness: 0.3 });
    for (let z = -LENGTH / 2; z <= LENGTH / 2; z += 3.5) {
        const rGeo = new THREE.CylinderGeometry(0.16, 0.16, 4.3, 8);
        const r    = new THREE.Mesh(rGeo, rollerMat);
        r.rotation.z = Math.PI / 2;
        r.position.set(0, CY + 0.2, z);
        warehouseGroup.add(r);
    }

    // Support legs
    const legMat = new THREE.MeshStandardMaterial({ color: 0x111118, metalness: 0.8 });
    for (let z = -LENGTH / 2 + 15; z <= LENGTH / 2 - 15; z += 25) {
        for (const ox of [-1.8, 1.8]) {
            const legGeo = new THREE.BoxGeometry(0.22, CY - FLOOR_Y, 0.22);
            const leg    = new THREE.Mesh(legGeo, legMat);
            leg.position.set(ox, (FLOOR_Y + CY) / 2, z);
            warehouseGroup.add(leg);
        }
    }

    // Coca-Cola crates on the belt
    for (let i = 0; i < 10; i++) {
        const crate = buildCokeCrate();
        const startZ = -LENGTH / 2 + i * (LENGTH / 10);
        crate.position.set(0, CY + 1.05, startZ);
        crate.userData = { zMin: -LENGTH / 2, zMax: LENGTH / 2, speed: 0.38 + (i % 3) * 0.04 };
        warehouseGroup.add(crate);
        conveyorBoxes.push(crate);
    }
}

function buildCokeCrate() {
    const g = new THREE.Group();

    // Red crate shell with canvas texture on all 6 faces
    const crateGeo = new THREE.BoxGeometry(2.2, 1.3, 2.2);
    const materials = [
        new THREE.MeshStandardMaterial({ map: CRATE_TEX, roughness: 0.55 }), // +x
        new THREE.MeshStandardMaterial({ map: CRATE_TEX, roughness: 0.55 }), // -x
        new THREE.MeshStandardMaterial({ color: 0xcc1111, roughness: 0.55 }), // +y top
        new THREE.MeshStandardMaterial({ color: 0xcc1111, roughness: 0.55 }), // -y bot
        new THREE.MeshStandardMaterial({ map: CRATE_TEX, roughness: 0.55 }), // +z
        new THREE.MeshStandardMaterial({ map: CRATE_TEX, roughness: 0.55 }), // -z
    ];
    const crate = new THREE.Mesh(crateGeo, materials);
    crate.castShadow = true;
    g.add(crate);

    // Edge highlight
    const edges = new THREE.EdgesGeometry(crateGeo);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 });
    crate.add(new THREE.LineSegments(edges, edgeMat));

    // 3×3 bottles inside crate (visible through open top)
    const bottleMat  = new THREE.MeshStandardMaterial({ color: 0x0f2a1d, transparent: true, opacity: 0.72, roughness: 0.1, metalness: 0.3 });
    const capMat     = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.4 });
    for (let bx = -1; bx <= 1; bx++) {
        for (let bz = -1; bz <= 1; bz++) {
            const btlGeo = new THREE.CylinderGeometry(0.14, 0.18, 1.05, 8);
            const btl    = new THREE.Mesh(btlGeo, bottleMat);
            btl.position.set(bx * 0.62, 0.52, bz * 0.62);

            const capGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.14, 8);
            const cap    = new THREE.Mesh(capGeo, capMat);
            cap.position.y = 0.59;
            btl.add(cap);
            g.add(btl);
        }
    }
    return g;
}

// ─── COCA-COLA LOGISTICS TRUCK ────────────────────────────────────────────────
function buildTruck() {
    const g = new THREE.Group();
    const dockX = -W_HALF + 2;
    const dockZ = 60;

    // Trailer
    const trailerMat = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.5 });
    const trailerGeo = new THREE.BoxGeometry(7, 6.5, 18);
    const trailer    = new THREE.Mesh(trailerGeo, trailerMat);
    trailer.castShadow = true;
    g.add(trailer);

    // Red stripe on trailer sides
    const stripeGeo = new THREE.BoxGeometry(7.05, 1.6, 17);
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, emissive: 0x440000, emissiveIntensity: 0.3 });
    const stripe    = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.y = 0;
    g.add(stripe);

    // Cab
    const cabMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.3 });
    const cabGeo = new THREE.BoxGeometry(6.8, 5.8, 4.5);
    const cab    = new THREE.Mesh(cabGeo, cabMat);
    cab.position.set(0, -0.5, 11.2);
    cab.castShadow = true;
    g.add(cab);

    // Windshield glow
    const wsGeo = new THREE.PlaneGeometry(5.6, 2.2);
    const wsMat = new THREE.MeshBasicMaterial({ color: 0x00ccff, transparent: true, opacity: 0.55 });
    const ws    = new THREE.Mesh(wsGeo, wsMat);
    ws.position.set(0, 1.4, 13.5);
    ws.rotation.x = -0.15;
    g.add(ws);

    // Headlights
    [-2, 2].forEach(ox => {
        const hlGeo = new THREE.CircleGeometry(0.4, 12);
        const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff5cc });
        const hl    = new THREE.Mesh(hlGeo, hlMat);
        hl.position.set(ox, -0.8, 13.52);
        g.add(hl);

        const hlLight = new THREE.SpotLight(0xfff5cc, 3, 50, Math.PI / 8, 0.5);
        hlLight.position.set(dockX + ox, FLOOR_Y + 4.5, dockZ + 13.5);
        hlLight.target.position.set(dockX + ox, FLOOR_Y + 2, dockZ + 40);
        scene.add(hlLight);
        scene.add(hlLight.target);
    });

    // Wheels
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x090909, roughness: 0.9 });
    const rimMat   = new THREE.MeshStandardMaterial({ color: 0x888899, metalness: 0.9 });
    const wPositions = [
        [-3.7, -3.0, -5], [3.7, -3.0, -5],
        [-3.7, -3.0, -8], [3.7, -3.0, -8],
        [-3.7, -3.0, 9],  [3.7, -3.0,  9],
    ];
    wPositions.forEach(([wx, wy, wz]) => {
        const wGeo = new THREE.CylinderGeometry(1.5, 1.5, 1.0, 18);
        const wheel = new THREE.Mesh(wGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, wy, wz);
        g.add(wheel);

        const rimGeo = new THREE.CylinderGeometry(0.9, 0.9, 1.05, 12);
        const rimMesh = new THREE.Mesh(rimGeo, rimMat);
        rimMesh.rotation.z = Math.PI / 2;
        rimMesh.position.set(wx, wy, wz);
        g.add(rimMesh);
    });

    g.position.set(dockX + 4, FLOOR_Y + 3.25, dockZ);
    g.rotation.y = Math.PI / 2;
    warehouseGroup.add(g);

    // Loading dock floor markings
    const dockGeo = new THREE.PlaneGeometry(12, 20);
    const dockMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.18 });
    const dock    = new THREE.Mesh(dockGeo, dockMat);
    dock.rotation.x = -Math.PI / 2;
    dock.position.set(dockX + 8, FLOOR_Y + 0.05, dockZ);
    warehouseGroup.add(dock);
}

// ─── AGV ROBOTS ───────────────────────────────────────────────────────────────
function buildAGVs() {
    const configs = [
        { x: -24, startZ: -60, col: 0x00f2ff },
        { x:  24, startZ:  20, col: 0x00ff41 },
        { x: -24, startZ:  80, col: 0x7000ff },
    ];

    configs.forEach(cfg => {
        const g = new THREE.Group();

        // Body
        const bodyGeo = new THREE.BoxGeometry(3.8, 0.55, 3.8);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x14141e, metalness: 0.85, roughness: 0.25 });
        const body    = new THREE.Mesh(bodyGeo, bodyMat);
        body.castShadow = true;
        g.add(body);

        // Accent border on top
        const borderGeo = new THREE.BoxGeometry(3.85, 0.12, 3.85);
        const borderMat = new THREE.MeshBasicMaterial({ color: cfg.col, transparent: true, opacity: 0.8 });
        const border    = new THREE.Mesh(borderGeo, borderMat);
        border.position.y = 0.22;
        g.add(border);

        // Safety beacon dome on top
        const domeGeo = new THREE.SphereGeometry(0.22, 10, 10, 0, Math.PI * 2, 0, Math.PI / 2);
        const domeMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.9 });
        const dome    = new THREE.Mesh(domeGeo, domeMat);
        dome.position.y = 0.35;
        g.add(dome);
        // Reference for blinking
        g.userData.beacon = dome;

        // Fork geometry (two flat prongs extending forward)
        const forkMat = new THREE.MeshStandardMaterial({ color: 0x333344, metalness: 0.9 });
        [-0.9, 0.9].forEach(ox => {
            const fGeo = new THREE.BoxGeometry(0.28, 0.14, 2.0);
            const fork = new THREE.Mesh(fGeo, forkMat);
            fork.position.set(ox, -0.23, -2.8);
            g.add(fork);
        });

        // Wheels (4 corners)
        const wMat = new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.95 });
        [[-1.6,-0.36,-1.5],[1.6,-0.36,-1.5],[-1.6,-0.36,1.5],[1.6,-0.36,1.5]].forEach(([wx,wy,wz]) => {
            const wg   = new THREE.CylinderGeometry(0.36, 0.36, 0.44, 12);
            const wheel = new THREE.Mesh(wg, wMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(wx, wy, wz);
            g.add(wheel);
        });

        // Cargo package on top (with rim)
        const cargoGeo = new THREE.BoxGeometry(2.0, 2.0, 2.0);
        const cargoMat = new THREE.MeshStandardMaterial({ color: cfg.col, roughness: 0.5, emissive: cfg.col, emissiveIntensity: 0.08 });
        const cargo    = new THREE.Mesh(cargoGeo, cargoMat);
        cargo.position.y = 1.3;
        cargo.castShadow = true;
        cargo.add(new THREE.LineSegments(new THREE.EdgesGeometry(cargoGeo), new THREE.LineBasicMaterial({ color: cfg.col, transparent: true, opacity: 0.6 })));
        g.add(cargo);

        g.position.set(cfg.x, FLOOR_Y + 0.65, cfg.startZ);
        g.userData.speed  = 0.18;
        g.userData.dir    = 1;
        g.userData.zMin   = cfg.startZ - 40;
        g.userData.zMax   = cfg.startZ + 40;
        g.userData.beaconPhase = Math.random() * Math.PI * 2;

        warehouseGroup.add(g);
        agvRobots.push(g);
    });
}

// ─── OVERHEAD GANTRY CRANE ───────────────────────────────────────────────────
function buildCrane() {
    const g = new THREE.Group();

    // Bridge beam
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x2d2d3e, metalness: 0.8, roughness: 0.4 });
    const bridgeGeo = new THREE.BoxGeometry(W_HALF * 2, 1.0, 2.2);
    const bridge    = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridge.position.set(0, CEIL_Y - 3, 0);
    g.add(bridge);

    // End trucks
    for (const ox of [-W_HALF + 1, W_HALF - 1]) {
        const etGeo = new THREE.BoxGeometry(3, 1.5, 4);
        const et    = new THREE.Mesh(etGeo, bridgeMat);
        et.position.set(ox, CEIL_Y - 3, 0);
        g.add(et);
    }

    // Trolley on bridge
    const trolleyMat = new THREE.MeshStandardMaterial({ color: 0x111120, emissive: 0x5000aa, emissiveIntensity: 0.3, metalness: 0.7 });
    const trolleyGeo = new THREE.BoxGeometry(5, 1.4, 3.5);
    const trolley    = new THREE.Mesh(trolleyGeo, trolleyMat);
    trolley.position.set(0, CEIL_Y - 3, 0);
    g.add(trolley);
    g.userData.trolley = trolley;
    g.userData.trolleyDir = 1;
    g.userData.trolleyX   = 0;

    // Hoist cable (line)
    const cableGeo = new THREE.CylinderGeometry(0.05, 0.05, 18, 6);
    const cableMat = new THREE.MeshBasicMaterial({ color: 0x888888 });
    const cable    = new THREE.Mesh(cableGeo, cableMat);
    cable.position.set(0, CEIL_Y - 12, 0);
    g.add(cable);
    g.userData.cable = cable;

    // Hook + spreader beam
    const hookGeo = new THREE.BoxGeometry(4, 0.4, 0.4);
    const hookMat = new THREE.MeshStandardMaterial({ color: 0x444455, metalness: 0.9 });
    const hook    = new THREE.Mesh(hookGeo, hookMat);
    hook.position.set(0, CEIL_Y - 21.5, 0);
    g.add(hook);

    g.position.z = -30;
    g.userData.dirZ  = 1;
    g.userData.zMin  = -110;
    g.userData.zMax  = 110;
    g.userData.speedZ = 0.07;

    warehouseGroup.add(g);
    gantryCrane = g;
}

// ─── LASER SCANNER ───────────────────────────────────────────────────────────
function buildLaser() {
    // Sharp laser line (not a plane)
    const points = [
        new THREE.Vector3(-W_HALF + 10, 0, 0),
        new THREE.Vector3( W_HALF - 10, 0, 0)
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({ color: 0xff0040, linewidth: 3 });
    laserLine = new THREE.Line(geo, mat);
    laserLine.position.set(0, 2, 30);
    warehouseGroup.add(laserLine);

    // Thin translucent scan plane (much more subtle than before)
    const planeGeo = new THREE.PlaneGeometry(W_HALF * 2 - 20, 18);
    const planeMat = new THREE.MeshBasicMaterial({ color: 0xff0040, transparent: true, opacity: 0.04, side: THREE.DoubleSide });
    const plane    = new THREE.Mesh(planeGeo, planeMat);
    plane.rotation.x = Math.PI / 2;
    plane.position.set(0, 2, 30);
    warehouseGroup.add(plane);
    laserLine.userData.plane = plane;
}

// ─── ATMOSPHERE: DUST PARTICLES ───────────────────────────────────────────────
function buildDust() {
    const count = 800;
    const geo   = new THREE.BufferGeometry();
    const pos   = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        pos[i * 3]     = (Math.random() - 0.5) * W_HALF * 2;
        pos[i * 3 + 1] = FLOOR_Y + Math.random() * (CEIL_Y - FLOOR_Y);
        pos[i * 3 + 2] = (Math.random() - 0.5) * DEPTH * 2;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

    const mat = new THREE.PointsMaterial({ color: 0xaabbcc, size: 0.12, transparent: true, opacity: 0.22, sizeAttenuation: true });
    dustParticles = new THREE.Points(geo, mat);
    warehouseGroup.add(dustParticles);
}

// ─── HUD PANELS ───────────────────────────────────────────────────────────────
function buildPanels() {
    const defs = [
        { z: 40,   x: -14, title: 'WMS AUDIT SYSTEM',    lines: ['STOCK: DAILY BALANCE', 'STATUS: RUNNING', 'RCA: NOMINAL'],    hex: '#00f2ff', ry: Math.PI / 5 },
        { z: -5,   x:  14, title: 'CCBSA PLANNING HUB',  lines: ['LINES: 6', 'PICKERS TRAINED: ~40', 'PLAN: DAILY'],   hex: '#ef4444', ry: -Math.PI / 5 },
        { z: -105, x:  14, title: 'NOMIMI AI OS',         lines: ['ENGINE: NEURO-SYM', 'MSD 365 FEED: OK', 'STATUS: PROTOTYPE'],hex: '#7000ff', ry: -Math.PI / 4 },
    ];

    defs.forEach(d => {
        const tex    = makeHUDTexture(d.title, d.lines, d.hex);
        const geo    = new THREE.PlaneGeometry(18, 9);
        const mat    = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide });
        const mesh   = new THREE.Mesh(geo, mat);
        mesh.position.set(d.x, 7, d.z);
        mesh.rotation.y = d.ry;
        mesh.userData.baseY = 7;
        warehouseGroup.add(mesh);
        panels.push(mesh);
    });
}

// ─── GLOBAL NETWORK MAP ───────────────────────────────────────────────────────
function buildNetworkMap() {
    const mapY  = FLOOR_Y + 0.2;
    const nodes = {
        midrand:  { x: 0,   z: -130 },
        london:   { x: -38, z: -165 },
        newyork:  { x: -52, z: -105 },
        sydney:   { x: 42,  z: -90  },
        tokyo:    { x: 34,  z: -158 },
        capetown: { x: -6,  z: -80  },
    };

    // Glowing floor node circles
    Object.entries(nodes).forEach(([name, pos]) => {
        const isHub = name === 'midrand';
        const color = isHub ? 0x00f2ff : 0x7000ff;

        const ringGeo = new THREE.RingGeometry(isHub ? 2.5 : 1.4, isHub ? 3.4 : 2.0, 24);
        const ringMat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.65 });
        const ring    = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pos.x, mapY, pos.z);
        warehouseGroup.add(ring);

        // Vertical beacon pillar at node
        const pillarGeo = new THREE.CylinderGeometry(0.1, 0.1, isHub ? 6 : 3, 6);
        const pillarMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4 });
        const pillar    = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(pos.x, mapY + (isHub ? 3 : 1.5), pos.z);
        warehouseGroup.add(pillar);

        // Arc lines from Midrand to each node
        if (!isHub) {
            const hub = nodes.midrand;
            const arc = [];
            for (let t = 0; t <= 12; t++) {
                const f  = t / 12;
                const ax = hub.x + (pos.x - hub.x) * f;
                const az = hub.z + (pos.z - hub.z) * f;
                const ay = mapY + Math.sin(f * Math.PI) * 15;
                arc.push(new THREE.Vector3(ax, ay, az));
            }
            const arcGeo = new THREE.BufferGeometry().setFromPoints(arc);
            const arcMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.35 });
            warehouseGroup.add(new THREE.Line(arcGeo, arcMat));
        }
    });
    scene.userData.networkNodes = nodes;
}

// ─── NETWORK PACKETS ──────────────────────────────────────────────────────────
function spawnPacket() {
    const nodes = scene.userData.networkNodes;
    if (!nodes) return;
    const hub  = nodes.midrand;
    const dests = ['london', 'newyork', 'sydney', 'tokyo', 'capetown'];
    const dest  = nodes[dests[Math.floor(Math.random() * dests.length)]];

    const geo  = new THREE.SphereGeometry(0.35, 6, 6);
    const mat  = new THREE.MeshBasicMaterial({ color: 0x00ff88 });
    const pkt  = new THREE.Mesh(geo, mat);
    pkt.userData = { t: 0, speed: 0.013 + Math.random() * 0.008,
        sx: hub.x, sz: hub.z, ex: dest.x, ez: dest.z, baseY: FLOOR_Y + 0.2 };
    scene.add(pkt);
    networkPackets.push(pkt);
}

// ─── FLOATING TECH LABELS ─────────────────────────────────────────────────────
const WORDS = ['MSD 365', 'WMS', 'ERP', 'Blue Yonder', 'TypeScript', 'Python',
               'Node.js', 'React', 'SQL', 'NeuralNet', 'GenAI', 'Agentic', 'Docker'];
const loader = new FontLoader();
loader.load('https://unpkg.com/three@0.136.0/examples/fonts/helvetiker_regular.typeface.json', font => {
    systemFont = font;
    for (let i = 0; i < 10; i++) spawnLabel();
});

function spawnLabel() {
    if (!systemFont) return;
    const word = WORDS[Math.floor(Math.random() * WORDS.length)];
    const geo  = new TextGeometry(word, { font: systemFont, size: 1.8, height: 0.12, curveSegments: 4 });
    const mat  = new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(0.52 + Math.random() * 0.22, 0.9, 0.6), transparent: true, opacity: 0.75, wireframe: true });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((Math.random() - 0.5) * 20, FLOOR_Y + 6 + Math.random() * 20, (Math.random() - 0.5) * 200);
    mesh.rotation.y = Math.random() > 0.5 ? Math.PI / 2 : -Math.PI / 2;
    mesh.userData  = { vy: 0.035 + Math.random() * 0.03, fade: 0.994 + Math.random() * 0.003 };
    warehouseGroup.add(mesh);
    floatingLabels.push(mesh);
}

// ─── CAMERA SCROLL PATH ───────────────────────────────────────────────────────
const CAM_PATH = [
    { p: 0.0,  cam: {x:  0, y: 12, z: 115 }, look: {x: 0, y:  4, z: -60 } }, // Hero aisle flythrough
    { p: 0.2,  cam: {x:-22, y:  6, z:  70 }, look: {x:-8, y:  6, z:  40 } }, // WMS scan zone left
    { p: 0.4,  cam: {x: 16, y: -8, z:  30 }, look: {x: 0, y: -8, z: -10 } }, // Conveyor level closeup
    { p: 0.6,  cam: {x: -8, y:  4, z: -20 }, look: {x: 0, y: -8, z:  10 } }, // Low-angle conveyor pov
    { p: 0.8,  cam: {x:-18, y: 14, z: -80 }, look: {x:12, y:  9, z:-105 } }, // Server mainframe zone
    { p: 1.0,  cam: {x:  0, y: 52, z: -95 }, look: {x: 0, y:-22, z:-130 } }, // Global network overhead
];

function interpolateCam(pct) {
    pct = Math.max(0, Math.min(1, pct));
    let s = CAM_PATH[0], e = CAM_PATH[CAM_PATH.length - 1];
    for (let i = 0; i < CAM_PATH.length - 1; i++) {
        if (pct >= CAM_PATH[i].p && pct <= CAM_PATH[i+1].p) { s = CAM_PATH[i]; e = CAM_PATH[i+1]; break; }
    }
    const rng = e.p - s.p;
    const f   = rng === 0 ? 0 : (pct - s.p) / rng;
    return {
        cam:  new THREE.Vector3(THREE.MathUtils.lerp(s.cam.x, e.cam.x, f), THREE.MathUtils.lerp(s.cam.y, e.cam.y, f), THREE.MathUtils.lerp(s.cam.z, e.cam.z, f)),
        look: new THREE.Vector3(THREE.MathUtils.lerp(s.look.x, e.look.x, f), THREE.MathUtils.lerp(s.look.y, e.look.y, f), THREE.MathUtils.lerp(s.look.z, e.look.z, f)),
    };
}

// ─── ZONE-BASED FOG & LIGHTING ───────────────────────────────────────────────
function updateZoneAmbiance(pct) {
    // Blend fog color based on scroll zone and dark/light state
    let fogColor, fogNear, fogFar;

    if (isDarkState) {
        // Dark Mode: Deep industrial neon shades
        if (pct < 0.2) {
            fogColor = new THREE.Color(0x04010d); fogNear = 65; fogFar = 220;
        } else if (pct < 0.4) {
            fogColor = new THREE.Color(0x1a0004); fogNear = 50; fogFar = 180; // Red scan zone
        } else if (pct < 0.6) {
            fogColor = new THREE.Color(0x120600); fogNear = 45; fogFar = 160; // Amber Coke zone
        } else if (pct < 0.8) {
            fogColor = new THREE.Color(0x020410); fogNear = 55; fogFar = 190; // Deep server zone
        } else {
            fogColor = new THREE.Color(0x000810); fogNear = 60; fogFar = 250; // Open global view
        }

        // Apply dark mode light parameters
        if (ambientLight) { ambientLight.color.setHex(0x151525); ambientLight.intensity = 1.0; }
        if (sunLight) { sunLight.color.setHex(0xc8d8ff); sunLight.intensity = 0.4; }
        if (zoneLight1) zoneLight1.intensity = 6.0;
        if (zoneLight2) zoneLight2.intensity = 8.0;
        if (zoneLight3) zoneLight3.intensity = 8.0;
        if (zoneLight4) zoneLight4.intensity = 10.0;
        if (zoneLight5) zoneLight5.intensity = 8.0;
    } else {
        // Light Mode: Softer daytime slates
        if (pct < 0.2) {
            fogColor = new THREE.Color(0xf8fafc); fogNear = 75; fogFar = 240;
        } else if (pct < 0.4) {
            fogColor = new THREE.Color(0xf1f5f9); fogNear = 65; fogFar = 190;
        } else if (pct < 0.6) {
            fogColor = new THREE.Color(0xe2e8f0); fogNear = 60; fogFar = 170;
        } else if (pct < 0.8) {
            fogColor = new THREE.Color(0xf8fafc); fogNear = 70; fogFar = 210;
        } else {
            fogColor = new THREE.Color(0xf1f5f9); fogNear = 75; fogFar = 260;
        }

        // Apply light mode light parameters (daylight feel)
        if (ambientLight) { ambientLight.color.setHex(0xe2e8f0); ambientLight.intensity = 2.4; }
        if (sunLight) { sunLight.color.setHex(0xffffff); sunLight.intensity = 1.1; }
        if (zoneLight1) zoneLight1.intensity = 1.8;
        if (zoneLight2) zoneLight2.intensity = 2.0;
        if (zoneLight3) zoneLight3.intensity = 2.2;
        if (zoneLight4) zoneLight4.intensity = 2.4;
        if (zoneLight5) zoneLight5.intensity = 2.0;
    }

    scene.fog.color.lerp(fogColor, 0.04);
    scene.background.lerp(fogColor, 0.04);
    scene.fog.near = THREE.MathUtils.lerp(scene.fog.near, fogNear, 0.04);
    scene.fog.far  = THREE.MathUtils.lerp(scene.fog.far,  fogFar,  0.04);
}

// ─── BUILD ALL ────────────────────────────────────────────────────────────────
buildFloor();
buildShell();
buildRacks();
buildConveyor();
buildTruck();
buildAGVs();
buildCrane();
buildLaser();
buildDust();
buildPanels();
buildNetworkMap();

// ─── ANIMATION LOOP ───────────────────────────────────────────────────────────
function animate() {
    requestAnimationFrame(animate);
    const t   = Date.now() * 0.001;
    smoothScroll += (scrollPercent - smoothScroll) * 0.07;
    currentSpeed += (targetSpeed - currentSpeed) * 0.05;
    const speedMultiplier = currentSpeed / 0.2;

    // 1. Conveyor crates
    conveyorBoxes.forEach(box => {
        box.position.z += box.userData.speed * speedMultiplier;
        if (box.position.z > box.userData.zMax) box.position.z = box.userData.zMin;
    });

    // 2. AGV robots
    agvRobots.forEach(agv => {
        agv.position.z += agv.userData.speed * agv.userData.dir * speedMultiplier;
        if (agv.position.z > agv.userData.zMax) agv.userData.dir = -1;
        if (agv.position.z < agv.userData.zMin) agv.userData.dir =  1;
        agv.rotation.y = agv.userData.dir > 0 ? 0 : Math.PI;

        // Blinking safety beacon
        agv.userData.beaconPhase += 0.08 * speedMultiplier;
        agv.userData.beacon.material.opacity = 0.4 + Math.sin(agv.userData.beaconPhase * 3) * 0.5;
    });

    // 3. Gantry crane
    if (gantryCrane) {
        gantryCrane.position.z += gantryCrane.userData.speedZ * gantryCrane.userData.dirZ * speedMultiplier;
        if (gantryCrane.position.z > gantryCrane.userData.zMax) gantryCrane.userData.dirZ = -1;
        if (gantryCrane.position.z < gantryCrane.userData.zMin) gantryCrane.userData.dirZ =  1;

        gantryCrane.userData.trolleyX += 0.15 * gantryCrane.userData.trolleyDir * speedMultiplier;
        if (gantryCrane.userData.trolleyX > W_HALF - 8)  gantryCrane.userData.trolleyDir = -1;
        if (gantryCrane.userData.trolleyX < -(W_HALF - 8)) gantryCrane.userData.trolleyDir = 1;
        gantryCrane.userData.trolley.position.x = gantryCrane.userData.trolleyX;
        gantryCrane.userData.cable.position.x   = gantryCrane.userData.trolleyX;
    }

    // 4. Laser sweep (Zone 2 focus: z = 20-60)
    if (laserLine) {
        const sweepZ = 40 + Math.sin(t * 0.9) * 22;
        laserLine.position.z = sweepZ;
        laserLine.userData.plane.position.z = sweepZ;
        laserLine.material.opacity = 0.55 + Math.sin(t * 8) * 0.3;
    }

    // 5. Server LED flicker
    serverLEDs.forEach((led, i) => {
        if (Math.random() < 0.015) {
            led.material.opacity = Math.random() > 0.5 ? 1 : 0.15;
        }
    });

    // 6. HUD panel float
    panels.forEach((p, i) => {
        p.position.y = p.userData.baseY + Math.sin(t * 0.9 + i * 1.2) * 0.5;
    });

    // 7. Cargo glow pulse
    cargoGlows.forEach(({ rim, time }, i) => {
        rim.material.opacity = 0.2 + Math.sin(t * 1.4 + i) * 0.18;
    });

    // 8. Dust drift
    if (dustParticles) {
        const pos = dustParticles.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            pos.setY(i, pos.getY(i) + 0.003 * speedMultiplier);
            if (pos.getY(i) > CEIL_Y) pos.setY(i, FLOOR_Y);
        }
        pos.needsUpdate = true;
    }

    // 9. Floating labels drift upward & fade
    for (let i = floatingLabels.length - 1; i >= 0; i--) {
        const m = floatingLabels[i];
        m.position.y     += m.userData.vy * speedMultiplier;
        m.material.opacity *= m.userData.fade;
        if (m.material.opacity < 0.06) {
            warehouseGroup.remove(m);
            floatingLabels.splice(i, 1);
            spawnLabel();
        }
    }

    // 10. Network packets
    if (Math.random() < 0.04) spawnPacket();
    for (let i = networkPackets.length - 1; i >= 0; i--) {
        const p = networkPackets[i];
        p.userData.t += p.userData.speed * speedMultiplier;
        if (p.userData.t >= 1) { scene.remove(p); networkPackets.splice(i, 1); continue; }
        const f = p.userData.t;
        p.position.x = p.userData.sx + (p.userData.ex - p.userData.sx) * f;
        p.position.z = p.userData.sz + (p.userData.ez - p.userData.sz) * f;
        p.position.y = p.userData.baseY + Math.sin(f * Math.PI) * 14;
    }

    // 11. Zone ambiance update
    updateZoneAmbiance(smoothScroll);

    // 12. Camera flight
    const xf = interpolateCam(smoothScroll);
    camera.position.x = xf.cam.x + mouseX * 2.2;
    camera.position.y = xf.cam.y + mouseY * 1.8;
    camera.position.z = xf.cam.z;
    camera.lookAt(xf.look);

    renderer.render(scene, camera);
}
animate();

// ─── EVENTS ───────────────────────────────────────────────────────────────────
window.addEventListener('mousemove', e => {
    mouseX =  (e.clientX / innerWidth  * 2 - 1);
    mouseY = -(e.clientY / innerHeight * 2 - 1);
});
window.addEventListener('scroll', () => {
    const total = document.documentElement.scrollHeight - innerHeight;
    scrollPercent = total > 0 ? window.scrollY / total : 0;
});
window.addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
});

// ─── EXPORTS (used by main.js) ────────────────────────────────────────────────
export function setGalaxyState(brand, isDark) {
    isDarkState = isDark;
}
export function rebuildShapes(brand, theme, isDark) {}
export function updateStarColors(palette, isDark) {}
export function setTargetSpeed(s) {
    targetSpeed = s;
}
export function getTargetSpeed() {
    return targetSpeed;
}
export function takeScreenshot() {
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
}
