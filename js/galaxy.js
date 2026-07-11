import * as THREE from 'https://cdn.skypack.dev/three@0.136.0';
import { FontLoader } from 'https://cdn.skypack.dev/three@0.136.0/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'https://cdn.skypack.dev/three@0.136.0/examples/jsm/geometries/TextGeometry.js';

// --- CONFIGURATION & CONSTANTS ---
const WAREHOUSE_DEPTH = 300;
const FLOOR_Y = -25;
const CEILING_Y = 35;

// --- STATE ---
let scrollY = 0;
let scrollPercent = 0;
let smoothScrollPercent = 0;
let mouseX = 0;
let mouseY = 0;
let currentBrand = 'default';
let isDarkMode = true;
let systemFont = null;
let textParticles = [];

// Arrays to animate objects
let conveyorBoxes = [];
let agvRobots = [];
let ambientLight, pointLight1, pointLight2, pointLight3, spotlight;
let laserSweepMesh;
let gantryCraneMesh;
let warehouseGroup = new THREE.Group();
let cargoBoxes = [];
let codingGridParticles = null;

const codingWords = [
    'MSD 365', 'WMS', 'ERP', 'SQL', 'TypeScript', 'Node.js', 'React', 'Docker',
    'Python', 'Blue Yonder', 'NeuralNet', 'SymbolicLogic', 'GenAI', 'Agentic'
];

// --- SETUP SCENE & RENDERER ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a0a16, 0.007); // High-tech atmospheric haze

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
// Start camera at a default position
camera.position.set(0, 15, 120);

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
container.appendChild(renderer.domElement);

scene.add(warehouseGroup);

// --- MATRIX RAIN CANVAS (Legacy Overlay Compatibility) ---
const matrixCanvas = document.getElementById('matrix-canvas');
const mCtx = matrixCanvas ? matrixCanvas.getContext('2d') : null;
let matrixColumns = [];

function resizeMatrix() {
    if (!matrixCanvas) return;
    matrixCanvas.width = window.innerWidth;
    matrixCanvas.height = window.innerHeight;
    const fontSize = 14;
    const columns = matrixCanvas.width / fontSize;
    matrixColumns = Array(Math.floor(columns)).fill(1);
}
resizeMatrix();

function drawMatrixRain() {
    if (!mCtx || !matrixCanvas) return;
    mCtx.fillStyle = 'rgba(0, 0, 0, 0.08)';
    mCtx.fillRect(0, 0, matrixCanvas.width, matrixCanvas.height);
    mCtx.fillStyle = '#00FF41';
    mCtx.font = '14px monospace';

    for(let i = 0; i < matrixColumns.length; i++) {
        const text = String.fromCharCode(0x30A0 + Math.random() * 96);
        mCtx.fillText(text, i * 14, matrixColumns[i] * 14);
        if(matrixColumns[i] * 14 > matrixCanvas.height && Math.random() > 0.985) {
            matrixColumns[i] = 0;
        }
        matrixColumns[i]++;
    }
}

// --- LIGHTING ---
function initLights() {
    ambientLight = new THREE.AmbientLight(0xffffff, 0.1);
    scene.add(ambientLight);

    pointLight1 = new THREE.PointLight(0x00f2ff, 3, 120); // Cyan logistics light
    pointLight1.position.set(-20, 10, 40);
    scene.add(pointLight1);

    pointLight2 = new THREE.PointLight(0x7000ff, 3, 120); // Purple core tech light
    pointLight2.position.set(20, 10, -40);
    scene.add(pointLight2);

    pointLight3 = new THREE.PointLight(0x00ff41, 2, 80); // Green operational signal
    pointLight3.position.set(0, -10, 0);
    scene.add(pointLight3);

    // Spotlight pointing down the central aisle
    spotlight = new THREE.SpotLight(0xffffff, 4, 180, Math.PI / 4, 0.5, 1);
    spotlight.position.set(0, 30, 100);
    spotlight.target.position.set(0, 0, -100);
    scene.add(spotlight);
    scene.add(spotlight.target);
}
initLights();

// --- 3D WAREHOUSE CONVERTER & BUILDER ---

// Floor & Ceiling grids
function createStructuralShell() {
    // Floor grid (Logistics zones)
    const floorHelper = new THREE.GridHelper(400, 40, 0x00f2ff, 0x112233);
    floorHelper.position.y = FLOOR_Y;
    floorHelper.material.opacity = 0.4;
    floorHelper.material.transparent = true;
    warehouseGroup.add(floorHelper);

    // Ceiling trusses (Structural grid)
    const ceilingHelper = new THREE.GridHelper(400, 40, 0x7000ff, 0x111122);
    ceilingHelper.position.y = CEILING_Y;
    ceilingHelper.material.opacity = 0.2;
    ceilingHelper.material.transparent = true;
    warehouseGroup.add(ceilingHelper);

    // Side Walls - Glowing conduits
    const lineMat = new THREE.LineBasicMaterial({ color: 0x00f2ff, transparent: true, opacity: 0.15 });
    const wallLinesGeo = new THREE.BufferGeometry();
    const wallPositions = [];
    for (let z = -WAREHOUSE_DEPTH; z <= WAREHOUSE_DEPTH; z += 15) {
        // Vertical pillars
        wallPositions.push(-55, FLOOR_Y, z, -55, CEILING_Y, z);
        wallPositions.push(55, FLOOR_Y, z, 55, CEILING_Y, z);
        // Horizontal connectors
        if (z < WAREHOUSE_DEPTH) {
            wallPositions.push(-55, FLOOR_Y + 10, z, -55, FLOOR_Y + 10, z + 15);
            wallPositions.push(55, FLOOR_Y + 10, z, 55, FLOOR_Y + 10, z + 15);
            wallPositions.push(-55, CEILING_Y - 10, z, -55, CEILING_Y - 10, z + 15);
            wallPositions.push(55, CEILING_Y - 10, z, 55, CEILING_Y - 10, z + 15);
        }
    }
    wallLinesGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
    const wallGrid = new THREE.LineSegments(wallLinesGeo, lineMat);
    warehouseGroup.add(wallGrid);
}

// Generate Racking systems
function buildRacks() {
    const rackWidth = 6;
    const rackLength = 120;
    
    // Positions of racks flanking the central and outer aisles
    const rackXPositions = [-35, -18, 18, 35];
    
    rackXPositions.forEach((x, index) => {
        // Build front and rear racks along Z
        const zRanges = [[-130, -10], [10, 130]];
        
        zRanges.forEach(([zStart, zEnd]) => {
            const rack = createSingleRack(x, zStart, zEnd, rackWidth);
            warehouseGroup.add(rack);
        });
    });
}

function createSingleRack(x, zStart, zEnd, width) {
    const group = new THREE.Group();
    const height = CEILING_Y - FLOOR_Y - 12;
    const shelfLevels = [-15, -5, 5, 15]; // Shelf Heights relative to origin (Y=0)
    
    const postGeo = new THREE.BoxGeometry(0.6, height, 0.6);
    const postMat = new THREE.MeshPhongMaterial({ color: 0x1f232b, shininess: 30 });
    
    const beamGeo = new THREE.BoxGeometry(0.3, 0.4, zEnd - zStart);
    const beamMat = new THREE.MeshPhongMaterial({ color: 0x3a4050 });
    
    // Draw columns at intervals along the rack
    const bays = 4;
    const zStep = (zEnd - zStart) / bays;
    
    for (let i = 0; i <= bays; i++) {
        const z = zStart + i * zStep;
        
        // Front column
        const colF = new THREE.Mesh(postGeo, postMat);
        colF.position.set(x - width/2, (FLOOR_Y + CEILING_Y)/2 - 5, z);
        group.add(colF);
        
        // Back column
        const colB = new THREE.Mesh(postGeo, postMat);
        colB.position.set(x + width/2, (FLOOR_Y + CEILING_Y)/2 - 5, z);
        group.add(colB);

        // Cross bracing diagonal rods for structure details
        if (i < bays) {
            const braceMat = new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.5 });
            const braceGeo = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(x - width/2, FLOOR_Y, z),
                new THREE.Vector3(x + width/2, CEILING_Y - 12, z + zStep)
            ]);
            group.add(new THREE.Line(braceGeo, braceMat));
        }
    }
    
    // Horizontal beams connecting columns
    shelfLevels.forEach(level => {
        // Front beam
        const beamF = new THREE.Mesh(beamGeo, beamMat);
        beamF.position.set(x - width/2, level, (zStart + zEnd)/2);
        group.add(beamF);
        
        // Back beam
        const beamB = new THREE.Mesh(beamGeo, beamMat);
        beamB.position.set(x + width/2, level, (zStart + zEnd)/2);
        group.add(beamB);
        
        // Add shelves (wire grids)
        const shelfGeo = new THREE.BoxGeometry(width, 0.1, zEnd - zStart);
        const shelfMesh = new THREE.Mesh(shelfGeo, new THREE.MeshBasicMaterial({ color: 0x111622, wireframe: true }));
        shelfMesh.position.set(x, level, (zStart + zEnd)/2);
        group.add(shelfMesh);

        // Populate shelves with inventory cargo boxes
        populateShelfCargo(x, zStart, zEnd, level, width, zStep, bays);
    });
    
    return group;
}

// Populate shelves with boxes
function populateShelfCargo(x, zStart, zEnd, level, rackWidth, zStep, bays) {
    const boxSize = 2.4;
    const colors = [0x00f2ff, 0x7000ff, 0xff007f, 0x00ff41, 0xffb700, 0x94a3b8];

    for (let bay = 0; bay < bays; bay++) {
        const bayZCenter = zStart + (bay * zStep) + (zStep / 2);
        
        // Randomly place 1 to 2 packages per shelf bay
        const count = Math.floor(Math.random() * 2) + 1;
        const spacing = zStep / (count + 1);

        for (let c = 0; c < count; c++) {
            // Keep some slots empty for realism
            if (Math.random() < 0.25) continue;

            const zOffset = (c + 1) * spacing - (zStep / 2);
            const z = bayZCenter + zOffset;

            // Vary box dimensions slightly
            const w = boxSize * (0.8 + Math.random() * 0.4);
            const h = boxSize * (0.8 + Math.random() * 0.4);
            const d = boxSize * (0.8 + Math.random() * 0.4);

            const boxGeo = new THREE.BoxGeometry(w, h, d);
            const baseColor = colors[Math.floor(Math.random() * colors.length)];
            
            const boxMat = new THREE.MeshPhongMaterial({
                color: baseColor,
                emissive: baseColor,
                emissiveIntensity: 0.1,
                shininess: 40,
                transparent: true,
                opacity: 0.85
            });

            const boxMesh = new THREE.Mesh(boxGeo, boxMat);
            boxMesh.position.set(x + (Math.random() - 0.5) * 0.4, level + h/2 + 0.1, z);
            
            // Add wireframe outline to give the box a digitized "coding" look
            const edges = new THREE.EdgesGeometry(boxGeo);
            const edgeLines = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: baseColor, linewidth: 1.5 }));
            boxMesh.add(edgeLines);

            warehouseGroup.add(boxMesh);
            cargoBoxes.push(boxMesh);
        }
    }
}

// --- CONVEYOR BELT SYSTEM ---
function buildConveyorSystem() {
    const conveyorGroup = new THREE.Group();
    const length = 280;
    const width = 5;
    const y = FLOOR_Y + 2.5;

    // Conveyor structural frame
    const frameGeo = new THREE.BoxGeometry(width, 0.4, length);
    const frameMat = new THREE.MeshPhongMaterial({ color: 0x27272a, metallic: 0.8 });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.set(0, y, 0);
    conveyorGroup.add(frame);

    // Rollers along the belt
    const rollerGeo = new THREE.CylinderGeometry(0.18, 0.18, width + 0.2, 8);
    const rollerMat = new THREE.MeshBasicMaterial({ color: 0x71717a, wireframe: true });
    
    for (let z = -length/2; z <= length/2; z += 4) {
        const roller = new THREE.Mesh(rollerGeo, rollerMat);
        roller.rotation.z = Math.PI / 2;
        roller.position.set(0, y + 0.25, z);
        conveyorGroup.add(roller);
    }

    // Conveyor support stands
    const legGeo = new THREE.BoxGeometry(0.3, y - FLOOR_Y, 0.3);
    const legMat = new THREE.MeshPhongMaterial({ color: 0x18181b });
    for (let z = -length/2 + 10; z <= length/2 - 10; z += 30) {
        const legL = new THREE.Mesh(legGeo, legMat);
        legL.position.set(-width/2 + 0.2, (y + FLOOR_Y)/2, z);
        conveyorGroup.add(legL);

        const legR = new THREE.Mesh(legGeo, legMat);
        legR.position.set(width/2 - 0.2, (y + FLOOR_Y)/2, z);
        conveyorGroup.add(legR);
    }

    warehouseGroup.add(conveyorGroup);

    // Add moving boxes on the conveyor
    const boxCount = 7;
    const spacing = length / boxCount;
    for (let i = 0; i < boxCount; i++) {
        const cBoxGeo = new THREE.BoxGeometry(2.2, 1.8, 2.2);
        // Random tech/metrics label base color
        const color = i % 2 === 0 ? 0x00f2ff : 0x7000ff;
        const cBoxMat = new THREE.MeshPhongMaterial({
            color: color,
            emissive: color,
            emissiveIntensity: 0.15,
            shininess: 30
        });

        const cBoxMesh = new THREE.Mesh(cBoxGeo, cBoxMat);
        const edges = new THREE.EdgesGeometry(cBoxGeo);
        const edgeLines = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: color }));
        cBoxMesh.add(edgeLines);

        // Position along Z
        const z = -length/2 + i * spacing;
        cBoxMesh.position.set(0, y + 1.15, z);

        // Store animation variables
        cBoxMesh.userData = {
            zMin: -length/2,
            zMax: length/2,
            speed: 0.4 + Math.random() * 0.15
        };

        warehouseGroup.add(cBoxMesh);
        conveyorBoxes.push(cBoxMesh);
    }
}

// --- ROBOTIC AGV CARTS ---
function buildAGVRobots() {
    const agvCount = 3;
    const colors = [0x00f2ff, 0x00ff41, 0xff007f];

    for (let i = 0; i < agvCount; i++) {
        const agv = new THREE.Group();
        
        // Base plate
        const baseGeo = new THREE.BoxGeometry(4, 0.6, 4);
        const baseMat = new THREE.MeshPhongMaterial({ color: 0x18181b, metallic: 0.9 });
        const base = new THREE.Mesh(baseGeo, baseMat);
        agv.add(base);

        // Wheels
        const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.5, 12);
        const wheelMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
        const wheels = [];
        const offsets = [
            [-1.8, -0.2, -1.5], [1.8, -0.2, -1.5],
            [-1.8, -0.2, 1.5], [1.8, -0.2, 1.5]
        ];
        offsets.forEach(([wx, wy, wz]) => {
            const wheel = new THREE.Mesh(wheelGeo, wheelMat);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(wx, wy, wz);
            agv.add(wheel);
            wheels.push(wheel);
        });

        // Glowing indicators
        const indicatorGeo = new THREE.BoxGeometry(4.1, 0.15, 4.1);
        const indicatorMat = new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.8 });
        const indicator = new THREE.Mesh(indicatorGeo, indicatorMat);
        indicator.position.y = 0.2;
        agv.add(indicator);

        // Load a smaller cargo package on top
        const pSize = 1.8;
        const cargoGeo = new THREE.BoxGeometry(pSize, pSize, pSize);
        const cargoMat = new THREE.MeshPhongMaterial({ color: colors[i], emissive: colors[i], emissiveIntensity: 0.1 });
        const cargo = new THREE.Mesh(cargoGeo, cargoMat);
        cargo.position.y = 1.1;
        
        const edges = new THREE.EdgesGeometry(cargoGeo);
        const cargoOutline = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: colors[i] }));
        cargo.add(cargoOutline);
        agv.add(cargo);

        // Define movement zones (loop paths)
        const startZ = -100 + i * 80;
        agv.position.set(i % 2 === 0 ? -26 : 26, FLOOR_Y + 0.6, startZ);

        agv.userData = {
            dirZ: Math.random() > 0.5 ? 1 : -1,
            speed: 0.15 + Math.random() * 0.1,
            zMin: startZ - 30,
            zMax: startZ + 30,
            wheels: wheels
        };

        warehouseGroup.add(agv);
        agvRobots.push(agv);
    }
}

// --- OVERHEAD GANTRY CRANE ---
function buildGantryCrane() {
    const craneGroup = new THREE.Group();
    
    // Gantry bridge running across the roof width (X axis)
    const bridgeGeo = new THREE.BoxGeometry(110, 1.2, 2.5);
    const bridgeMat = new THREE.MeshPhongMaterial({ color: 0x3f3f46, wireframe: false });
    const bridge = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridge.position.set(0, CEILING_Y - 2, 0);
    craneGroup.add(bridge);

    // Crane trolley (carriage) that slides on the bridge
    const trolleyGeo = new THREE.BoxGeometry(5, 1.5, 4);
    const trolleyMat = new THREE.MeshPhongMaterial({ color: 0x18181b, emissive: 0x7000ff, emissiveIntensity: 0.2 });
    const trolley = new THREE.Mesh(trolleyGeo, trolleyMat);
    trolley.position.set(0, CEILING_Y - 2, 0);
    craneGroup.add(trolley);
    gantryCraneMesh = trolley; // Keep reference to animate it sliding

    // Steel hoist cables extending down
    const cableGeo = new THREE.CylinderGeometry(0.05, 0.05, 15, 6);
    const cableMat = new THREE.MeshBasicMaterial({ color: 0xaaaaaa });
    const cable = new THREE.Mesh(cableGeo, cableMat);
    cable.position.set(0, CEILING_Y - 9, 0);
    craneGroup.add(cable);

    // Electric magnet lifting rig (claw)
    const clawGeo = new THREE.BoxGeometry(3, 0.5, 3);
    const clawMat = new THREE.MeshPhongMaterial({ color: 0x27272a, emissive: 0x00f2ff, emissiveIntensity: 0.3 });
    const claw = new THREE.Mesh(clawGeo, clawMat);
    claw.position.set(0, CEILING_Y - 16.5, 0);
    craneGroup.add(claw);

    craneGroup.position.set(0, 0, -40); // Initial Z positioning
    craneGroup.userData = {
        dirZ: 1,
        zMin: -120,
        zMax: 120,
        speedZ: 0.06,
        dirX: 1,
        xMin: -40,
        xMax: 40,
        speedX: 0.15
    };

    warehouseGroup.add(craneGroup);
}

// --- LASER SCANNER SWEEP ---
function buildLaserSweep() {
    // Red semi-transparent barcode scanning plane
    const planeGeo = new THREE.PlaneGeometry(60, 20);
    const planeMat = new THREE.MeshBasicMaterial({
        color: 0xff004f,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide
    });
    laserSweepMesh = new THREE.Mesh(planeGeo, planeMat);
    laserSweepMesh.rotation.x = Math.PI / 2; // Flat horizontal plane
    laserSweepMesh.position.set(0, -5, 0); // Mid level
    
    // Add glowing perimeter borders
    const edges = new THREE.EdgesGeometry(planeGeo);
    const border = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xff004f, linewidth: 2 }));
    laserSweepMesh.add(border);

    warehouseGroup.add(laserSweepMesh);
}

// --- DIGITIZED DATA PARTICLES & MATRIX CODES ---
function createCodingGrid() {
    const particleCount = 1500;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const colorObj = new THREE.Color();

    for (let i = 0; i < particleCount; i++) {
        // Distribute particles mainly in racking columns (X = -35, -18, 18, 35) or along conveyor floor
        const zone = Math.floor(Math.random() * 5);
        let px = 0;
        if (zone === 0) px = -35 + (Math.random() - 0.5) * 6;
        else if (zone === 1) px = -18 + (Math.random() - 0.5) * 6;
        else if (zone === 2) px = 18 + (Math.random() - 0.5) * 6;
        else if (zone === 3) px = 35 + (Math.random() - 0.5) * 6;
        else px = (Math.random() - 0.5) * 100; // random floor scatter

        const py = FLOOR_Y + Math.random() * (CEILING_Y - FLOOR_Y);
        const pz = (Math.random() - 0.5) * WAREHOUSE_DEPTH;

        positions[i * 3] = px;
        positions[i * 3 + 1] = py;
        positions[i * 3 + 2] = pz;

        // Colors based on theme (Default: Cyan/Purple/Blue)
        const rgb = i % 2 === 0 ? 0x00f2ff : 0x7000ff;
        colorObj.setHex(rgb);
        colors[i * 3] = colorObj.r;
        colors[i * 3 + 1] = colorObj.g;
        colors[i * 3 + 2] = colorObj.b;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // Simple round star texture helper
    const canvas = document.createElement('canvas');
    canvas.width = 16; canvas.height = 16;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 16);
    const tex = new THREE.Texture(canvas);
    tex.needsUpdate = true;

    const mat = new THREE.PointsMaterial({
        size: 0.55,
        vertexColors: true,
        transparent: true,
        opacity: 0.6,
        map: tex,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });

    codingGridParticles = new THREE.Points(geo, mat);
    warehouseGroup.add(codingGridParticles);
}

// --- TEXT PARTICLES ---
const loader = new FontLoader();
loader.load('https://unpkg.com/three@0.136.0/examples/fonts/helvetiker_regular.typeface.json', function(font) {
    systemFont = font;
    for (let i = 0; i < 8; i++) {
        addTextParticle();
    }
});

function addTextParticle() {
    if (!systemFont) return;
    const word = codingWords[Math.floor(Math.random() * codingWords.length)];
    const geo = new TextGeometry(word, { font: systemFont, size: 2.2, height: 0.2, curveSegments: 4 });
    
    // Glowing emissive wire material
    const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setHSL(0.5 + Math.random() * 0.2, 0.9, 0.6),
        transparent: true,
        opacity: 0.8,
        wireframe: true
    });
    
    const mesh = new THREE.Mesh(geo, mat);
    
    // Position floating in aisle vertical voids
    const x = (Math.random() - 0.5) * 20; // inside aisle
    const y = FLOOR_Y + 5 + Math.random() * 20;
    const z = (Math.random() - 0.5) * 160;

    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.PI / (Math.random() > 0.5 ? 2 : -2); // Turn perpendicular to camera
    
    // drift velocities
    mesh.userData = {
        vx: 0,
        vy: 0.03 + Math.random() * 0.04,
        vz: (Math.random() - 0.5) * 0.05,
        fade: 0.992 + Math.random() * 0.003
    };

    warehouseGroup.add(mesh);
    textParticles.push(mesh);
}

// --- INIT SCENE BUILDING ---
createStructuralShell();
buildRacks();
buildConveyorSystem();
buildAGVRobots();
buildGantryCrane();
buildLaserSweep();
createCodingGrid();

// --- SCROLL-LINKED SPLINE PATHWAY (INTERPOLATION) ---
// Keyframes mapping scroll percentage (0.0 -> 1.0) to camera coords & targeting
const cameraPath = [
    { p: 0.0, cam: { x: 0, y: 15, z: 130 }, look: { x: 0, y: 5, z: -100 } },        // 0.0 (Hero Intro Aisle)
    { p: 0.2, cam: { x: -28, y: 6, z: 80 }, look: { x: -18, y: 5, z: 40 } },        // 0.2 (About Section - Right rack bay zoom)
    { p: 0.4, cam: { x: 26, y: -2, z: 10 }, look: { x: 18, y: -5, z: -20 } },        // 0.4 (Skills System - Left rack grid detail)
    { p: 0.6, cam: { x: 0, y: -19, z: -50 }, look: { x: 0, y: -23, z: 50 } },       // 0.6 (Experience - Conveyor belt eye level)
    { p: 0.8, cam: { x: -30, y: 22, z: -110 }, look: { x: 0, y: 5, z: -125 } },      // 0.8 (Projects Grid - High Rack Scan)
    { p: 1.0, cam: { x: 0, y: 52, z: -30 }, look: { x: 0, y: -25, z: -40 } }        // 1.0 (Contact - Network overhead map view)
];

// Helper to interpolate between spline points
function interpolateCamera(percent) {
    // Clamp pct
    const pct = Math.max(0, Math.min(1, percent));
    
    // Find keyframe interval
    let segmentStart = cameraPath[0];
    let segmentEnd = cameraPath[cameraPath.length - 1];
    
    for (let i = 0; i < cameraPath.length - 1; i++) {
        if (pct >= cameraPath[i].p && pct <= cameraPath[i + 1].p) {
            segmentStart = cameraPath[i];
            segmentEnd = cameraPath[i + 1];
            break;
        }
    }
    
    const segmentRange = segmentEnd.p - segmentStart.p;
    const factor = segmentRange === 0 ? 0 : (pct - segmentStart.p) / segmentRange;

    // Linear interpolate position
    const camX = THREE.MathUtils.lerp(segmentStart.cam.x, segmentEnd.cam.x, factor);
    const camY = THREE.MathUtils.lerp(segmentStart.cam.y, segmentEnd.cam.y, factor);
    const camZ = THREE.MathUtils.lerp(segmentStart.cam.z, segmentEnd.cam.z, factor);

    // Linear interpolate target
    const lookX = THREE.MathUtils.lerp(segmentStart.look.x, segmentEnd.look.x, factor);
    const lookY = THREE.MathUtils.lerp(segmentStart.look.y, segmentEnd.look.y, factor);
    const lookZ = THREE.MathUtils.lerp(segmentStart.look.z, segmentEnd.look.z, factor);

    return {
        cam: new THREE.Vector3(camX, camY, camZ),
        look: new THREE.Vector3(lookX, lookY, lookZ)
    };
}

// --- STATE/THEME INTERACTION OVERRIDES ---
export function setGalaxyState(brand, isDark) {
    currentBrand = brand;
    isDarkMode = isDark;
    
    // Update theme specific lighting colors and haze fog
    if (brand === 'terminal' || brand === 'matrix') {
        scene.fog.color.setHex(0x000800); // Matrix green backdrop
        renderer.setClearColor(0x000000, 1.0);
        pointLight1.color.setHex(0x00ff41);
        pointLight2.color.setHex(0x008f11);
        pointLight3.color.setHex(0x003b00);
        spotlight.color.setHex(0x00ff41);
    } else if (brand === 'logistics') {
        scene.fog.color.setHex(0x000b1a); // Deep blue industrial fog
        renderer.setClearColor(0x000612, 1.0);
        pointLight1.color.setHex(0x0055ff);
        pointLight2.color.setHex(0x0088ff);
        pointLight3.color.setHex(0x0033aa);
        spotlight.color.setHex(0x66ccff);
    } else { // default (Nebula purple/cyan)
        scene.fog.color.setHex(0x06020c); 
        renderer.setClearColor(0x040008, 1.0);
        pointLight1.color.setHex(0x00f2ff);
        pointLight2.color.setHex(0x7000ff);
        pointLight3.color.setHex(0xff00ff);
        spotlight.color.setHex(0xffffff);
    }
}

export function rebuildShapes(brand, theme, isDark) {
    // Compatibility interface: Rebuilding shapes maps to cycling cargo package states
    cargoBoxes.forEach(box => {
        const index = Math.floor(Math.random() * theme.stars.length);
        const hexColor = theme.stars[index];
        box.material.color.setHex(hexColor);
        box.material.emissive.setHex(hexColor);
        if (box.children[0]) {
            box.children[0].material.color.setHex(hexColor);
        }
    });
}

export function updateStarColors(palette, isDark) {
    // Cycle cargo lights to theme colors
    const colors = palette || [0x00f2ff, 0x7000ff, 0x00ff41];
    pointLight1.color.setHex(colors[0]);
    pointLight2.color.setHex(colors[1 % colors.length]);
    pointLight3.color.setHex(colors[2 % colors.length]);
}

let speedMultiplier = 1;
export function setTargetSpeed(s) {
    speedMultiplier = s > 1 ? 4 : 1; 
}
export function getTargetSpeed() {
    return speedMultiplier > 1 ? 10 : 0.2;
}

// --- ANIMATION LOOP ---
function animate() {
    requestAnimationFrame(animate);
    
    // Matrix compatibility
    if (currentBrand === 'matrix') drawMatrixRain();

    const time = Date.now() * 0.001;

    // 1. Conveyor box slides
    conveyorBoxes.forEach(box => {
        box.position.z += box.userData.speed * speedMultiplier;
        if (box.position.z > box.userData.zMax) {
            box.position.z = box.userData.zMin;
        }
    });

    // 2. AGV robots movement loops
    agvRobots.forEach(agv => {
        // Move back/forth on Z
        agv.position.z += agv.userData.speed * agv.userData.dirZ * speedMultiplier;
        
        // Spin wheels while moving
        agv.userData.wheels.forEach(w => {
            w.rotation.x += 0.08 * agv.userData.dirZ * speedMultiplier;
        });

        // Ping-pong boundary check
        if (agv.position.z > agv.userData.zMax) {
            agv.userData.dirZ = -1;
        } else if (agv.position.z < agv.userData.zMin) {
            agv.userData.dirZ = 1;
        }
    });

    // 3. Gantry crane movement
    if (gantryCraneMesh) {
        const parent = gantryCraneMesh.parent;
        // Slide crane beam along Z
        parent.position.z += parent.userData.speedZ * parent.userData.dirZ;
        if (parent.position.z > parent.userData.zMax || parent.position.z < parent.userData.zMin) {
            parent.userData.dirZ *= -1;
        }
        
        // Slide crane carriage along X
        gantryCraneMesh.position.x += parent.userData.speedX * parent.userData.dirX;
        if (gantryCraneMesh.position.x > parent.userData.xMax || gantryCraneMesh.position.x < parent.userData.xMin) {
            parent.userData.dirX *= -1;
        }
    }

    // 4. Laser sweep scanning sweep
    if (laserSweepMesh) {
        laserSweepMesh.position.z = Math.sin(time * 0.5) * 110;
        laserSweepMesh.material.opacity = 0.15 + Math.sin(time * 4) * 0.05; // Pulse laser glow
    }

    // 5. Pulsing shelf cargo glow
    cargoBoxes.forEach((box, i) => {
        const pulse = Math.sin(time * 1.5 + i) * 0.12 + 0.15;
        box.material.emissiveIntensity = pulse;
    });

    // 6. Drift text particles
    for (let i = textParticles.length - 1; i >= 0; i--) {
        const mesh = textParticles[i];
        mesh.position.x += mesh.userData.vx;
        mesh.position.y += mesh.userData.vy;
        mesh.position.z += mesh.userData.vz;
        mesh.material.opacity *= mesh.userData.fade;
        
        if (mesh.material.opacity < 0.06) {
            scene.remove(mesh);
            textParticles.splice(i, 1);
            addTextParticle();
        }
    }

    // 7. Dynamic camera spline flight based on scroll position
    smoothScrollPercent += (scrollPercent - smoothScrollPercent) * 0.08;
    const camTransform = interpolateCamera(smoothScrollPercent);
    
    // Apply mouse parallax micro-interaction to camera position
    const parallaxX = mouseX * 2.5;
    const parallaxY = mouseY * 2.5;
    camera.position.x = camTransform.cam.x + parallaxX;
    camera.position.y = camTransform.cam.y + parallaxY;
    camera.position.z = camTransform.cam.z;
    camera.lookAt(camTransform.look);

    renderer.render(scene, camera);
}
animate();

// --- EVENT LISTENERS ---
window.addEventListener('mousemove', e => {
    mouseX = (e.clientX / window.innerWidth) * 2 - 1;
    mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
});

window.addEventListener('scroll', () => {
    scrollY = window.scrollY;
    const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
    scrollPercent = totalHeight <= 0 ? 0 : scrollY / totalHeight;
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    resizeMatrix();
});

export function takeScreenshot() {
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
}
