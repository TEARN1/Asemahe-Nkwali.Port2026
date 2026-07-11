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

// Animations arrays
let conveyorBoxes = [];
let agvRobots = [];
let serverLEDs = [];
let networkPackets = [];
let ambientLight, pointLight1, pointLight2, pointLight3, spotlight;
let laserSweepMesh;
let gantryCraneMesh;
let warehouseGroup = new THREE.Group();
let cargoBoxes = [];
let codingGridParticles = null;

// Holographic panels
let wmsPanelMesh, cokePanelMesh, aiPanelMesh;

const codingWords = [
    'MSD 365', 'WMS', 'ERP', 'SQL', 'TypeScript', 'Node.js', 'React', 'Docker',
    'Python', 'Blue Yonder', 'NeuralNet', 'SymbolicLogic', 'GenAI', 'Agentic'
];

// --- SETUP SCENE & RENDERER ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a0a16, 0.007); // High-tech atmospheric haze

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 15, 120);

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
container.appendChild(renderer.domElement);

scene.add(warehouseGroup);

// --- MATRIX RAIN CANVAS (Legacy Compatibility) ---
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
    ambientLight = new THREE.AmbientLight(0xffffff, 0.15);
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

// --- TEXTURE HELPER FOR HOLOGRAPHIC PANELS ---
function createTextTexture(lines, colorStr) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    
    // Transparent black background
    ctx.fillStyle = 'rgba(0, 6, 15, 0.85)';
    ctx.fillRect(0, 0, 512, 256);
    
    // Draw border
    ctx.strokeStyle = colorStr;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 236);
    
    // Inner border lines for details
    ctx.strokeStyle = colorStr;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(18, 18, 476, 220);

    // Header bar
    ctx.fillStyle = colorStr;
    ctx.fillRect(18, 18, 476, 40);

    ctx.fillStyle = '#000000';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(lines[0], 256, 46);

    // Content lines
    ctx.fillStyle = colorStr;
    ctx.font = 'bold 24px monospace';
    lines.slice(1).forEach((line, index) => {
        ctx.fillText(line, 256, 110 + index * 50);
    });
    
    const texture = new THREE.CanvasTexture(canvas);
    return texture;
}

// --- 3D WAREHOUSE CONVERTER & BUILDER ---

function createStructuralShell() {
    // Floor grid (Logistics zones)
    const floorHelper = new THREE.GridHelper(400, 40, 0x00f2ff, 0x112233);
    floorHelper.position.y = FLOOR_Y;
    floorHelper.material.opacity = 0.35;
    floorHelper.material.transparent = true;
    warehouseGroup.add(floorHelper);

    // Ceiling trusses (Structural grid)
    const ceilingHelper = new THREE.GridHelper(400, 40, 0x7000ff, 0x111122);
    ceilingHelper.position.y = CEILING_Y;
    ceilingHelper.material.opacity = 0.15;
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
    const shelfLevels = [-15, -5, 5, 15]; // Shelf Heights Y levels
    
    const postGeo = new THREE.BoxGeometry(0.6, height, 0.6);
    const postMat = new THREE.MeshPhongMaterial({ color: 0x1f232b, shininess: 30 });
    
    const beamGeo = new THREE.BoxGeometry(0.3, 0.4, zEnd - zStart);
    const beamMat = new THREE.MeshPhongMaterial({ color: 0x3a4050 });
    
    const bays = 4;
    const zStep = (zEnd - zStart) / bays;
    
    for (let i = 0; i <= bays; i++) {
        const z = zStart + i * zStep;
        
        // Column posts
        const colF = new THREE.Mesh(postGeo, postMat);
        colF.position.set(x - width/2, (FLOOR_Y + CEILING_Y)/2 - 5, z);
        group.add(colF);
        
        const colB = new THREE.Mesh(postGeo, postMat);
        colB.position.set(x + width/2, (FLOOR_Y + CEILING_Y)/2 - 5, z);
        group.add(colB);

        // Cross bracing diagonal rods
        if (i < bays) {
            const braceMat = new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.5 });
            const braceGeo = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(x - width/2, FLOOR_Y, z),
                new THREE.Vector3(x + width/2, CEILING_Y - 12, z + zStep)
            ]);
            group.add(new THREE.Line(braceGeo, braceMat));
        }
    }
    
    // Horizontal beams and wire shelves
    shelfLevels.forEach(level => {
        const beamF = new THREE.Mesh(beamGeo, beamMat);
        beamF.position.set(x - width/2, level, (zStart + zEnd)/2);
        group.add(beamF);
        
        const beamB = new THREE.Mesh(beamGeo, beamMat);
        beamB.position.set(x + width/2, level, (zStart + zEnd)/2);
        group.add(beamB);
        
        const shelfGeo = new THREE.BoxGeometry(width, 0.1, zEnd - zStart);
        const shelfMesh = new THREE.Mesh(shelfGeo, new THREE.MeshBasicMaterial({ color: 0x111622, wireframe: true }));
        shelfMesh.position.set(x, level, (zStart + zEnd)/2);
        group.add(shelfMesh);

        // Populate shelves with either normal cargo or AI Server motherboards (based on Z position)
        if (zStart < -50 && (x === -18 || x === 18)) {
            // Zone 4: Neuro-Symbolic Mainframe Server modules
            buildServerModule(x, zStart, zEnd, level, width, zStep, bays, group);
        } else {
            // Standard inventory cargo
            populateShelfCargo(x, zStart, zEnd, level, width, zStep, bays);
        }
    });
    
    return group;
}

// Populate shelves with boxes
function populateShelfCargo(x, zStart, zEnd, level, rackWidth, zStep, bays) {
    const boxSize = 2.4;
    const colors = [0x00f2ff, 0x7000ff, 0xff007f, 0x00ff41, 0xffb700, 0x94a3b8];

    for (let bay = 0; bay < bays; bay++) {
        const bayZCenter = zStart + (bay * zStep) + (zStep / 2);
        const count = Math.floor(Math.random() * 2) + 1;
        const spacing = zStep / (count + 1);

        for (let c = 0; c < count; c++) {
            if (Math.random() < 0.2) continue; // Random empty slots

            const zOffset = (c + 1) * spacing - (zStep / 2);
            const z = bayZCenter + zOffset;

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
            
            const edges = new THREE.EdgesGeometry(boxGeo);
            const edgeLines = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: baseColor }));
            boxMesh.add(edgeLines);

            warehouseGroup.add(boxMesh);
            cargoBoxes.push(boxMesh);
        }
    }
}

// Zone 4: Server racks builder
function buildServerModule(x, zStart, zEnd, level, rackWidth, zStep, bays, parentGroup) {
    for (let bay = 0; bay < bays; bay++) {
        if (Math.random() < 0.3) continue;

        const z = zStart + (bay * zStep) + (zStep / 2);
        
        // Chassis Box (representing server drawer)
        const serverGeo = new THREE.BoxGeometry(rackWidth - 0.4, 1.4, zStep - 0.8);
        const serverMat = new THREE.MeshPhongMaterial({ color: 0x090d16, metallic: 0.9, shininess: 50 });
        const serverMesh = new THREE.Mesh(serverGeo, serverMat);
        serverMesh.position.set(x, level + 0.8, z);
        
        // Face plate layout with grid of small LED lights
        const ledGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
        const greenMat = new THREE.MeshBasicMaterial({ color: 0x00ff41 });
        const blueMat = new THREE.MeshBasicMaterial({ color: 0x00f2ff });

        for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 6; c++) {
                const led = new THREE.Mesh(ledGeo, Math.random() > 0.5 ? greenMat : blueMat);
                // Position LEDs on the front facing the central aisle
                const ledX = x > 0 ? -rackWidth/2 + 0.1 : rackWidth/2 - 0.1;
                const ledZ = z - 2.5 + c * 1.0;
                led.position.set(ledX, 0.3 - r * 0.6, ledZ - z); // Relative to chassis
                serverMesh.add(led);
                serverLEDs.push(led);
            }
        }

        // Connections wiring wireframes
        const wireMat = new THREE.LineBasicMaterial({ color: 0x7000ff, transparent: true, opacity: 0.4 });
        const wireGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(x, level + 0.8, z),
            new THREE.Vector3(x, level + 3.0, z + zStep * 0.5)
        ]);
        const wire = new THREE.Line(wireGeo, wireMat);
        warehouseGroup.add(wire);

        warehouseGroup.add(serverMesh);
    }
}

// --- CONVEYOR BELT SYSTEM WITH COCA-COLA RED CRATES ---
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

    // Add moving boxes (Coca-Cola red crates with bottles inside!)
    const boxCount = 8;
    const spacing = length / boxCount;
    for (let i = 0; i < boxCount; i++) {
        const crateGroup = new THREE.Group();

        // 1. Red Crate Base
        const crateGeo = new THREE.BoxGeometry(2.4, 1.4, 2.4);
        const crateMat = new THREE.MeshPhongMaterial({
            color: 0xef4444, // Coke Red
            emissive: 0xe11d48,
            emissiveIntensity: 0.12,
            shininess: 45
        });
        const crateMesh = new THREE.Mesh(crateGeo, crateMat);
        crateGroup.add(crateMesh);

        // White border decals for branding
        const edges = new THREE.EdgesGeometry(crateGeo);
        const edgeLines = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xffffff, linewidth: 2 }));
        crateMesh.add(edgeLines);

        // 2. Load 3x3 grid of Coca-Cola bottles inside the crate
        const bottleGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.1, 6);
        const glassMat = new THREE.MeshPhongMaterial({ color: 0x0f2a1d, transparent: true, opacity: 0.7, shininess: 80 });
        const capMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); // white cap

        for (let bx = -1; bx <= 1; bx++) {
            for (let bz = -1; bz <= 1; bz++) {
                const bottle = new THREE.Mesh(bottleGeo, glassMat);
                bottle.position.set(bx * 0.7, 0.5, bz * 0.7); // lift up to sit inside crate
                
                // Add bottle cap
                const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.15, 6), capMat);
                cap.position.y = 0.6;
                bottle.add(cap);
                
                crateGroup.add(bottle);
            }
        }

        // Initial conveyor Z position
        const z = -length/2 + i * spacing;
        crateGroup.position.set(0, y + 1.0, z);

        crateGroup.userData = {
            zMin: -length/2,
            zMax: length/2,
            speed: 0.45 + (i % 3) * 0.05
        };

        warehouseGroup.add(crateGroup);
        conveyorBoxes.push(crateGroup);
    }
}

// --- COCA-COLA LOGISTICS TRUCK AT DISPATCH DOCK ---
function buildLogisticsTruck() {
    const truck = new THREE.Group();
    const z = 60; // Positioned in Zone 3
    const y = FLOOR_Y + 4;
    const x = -48; // Docked at the left wall

    // Trailer cargo box (glowing CCBSA graphics)
    const trailerGeo = new THREE.BoxGeometry(8, 7.5, 20);
    const trailerMat = new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.05 });
    const trailer = new THREE.Mesh(trailerGeo, trailerMat);
    trailer.position.set(0, 1, 0);
    truck.add(trailer);

    // Glowing Coca-Cola Red stripes on side
    const stripeGeo = new THREE.BoxGeometry(8.2, 1.8, 18);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.8 });
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.y = 1;
    trailer.add(stripe);

    // Truck cab front
    const cabGeo = new THREE.BoxGeometry(7.5, 6.2, 5);
    const cabMat = new THREE.MeshPhongMaterial({ color: 0xef4444, shininess: 50 });
    const cab = new THREE.Mesh(cabGeo, cabMat);
    cab.position.set(0, 0.35, 12);
    truck.add(cab);

    // Windshield (glowing glass)
    const windowGeo = new THREE.BoxGeometry(6.6, 2, 0.1);
    const windowMat = new THREE.MeshBasicMaterial({ color: 0x00f2ff, transparent: true, opacity: 0.8 });
    const windshield = new THREE.Mesh(windowGeo, windowMat);
    windshield.position.set(0, 1.8, 14.5);
    cab.add(windshield);

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(1.6, 1.6, 1.2, 16);
    const wheelMat = new THREE.MeshBasicMaterial({ color: 0x0a0a0c });
    const wheelOffsets = [
        [-3.8, -2.5, -7], [3.8, -2.5, -7],
        [-3.8, -2.5, -4], [3.8, -2.5, -4],
        [-3.8, -2.5, 9], [3.8, -2.5, 9]
    ];
    wheelOffsets.forEach(([wx, wy, wz]) => {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, wy, wz);
        truck.add(wheel);
    });

    // Outer loading bay frame with hazard stripes on the wall
    const dockFrame = new THREE.Group();
    const frameGeo = new THREE.BoxGeometry(1, 10, 8);
    const frameMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: true }); // safety orange
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.set(x + 4, y, z);
    dockFrame.add(frame);
    warehouseGroup.add(dockFrame);

    truck.position.set(x + 4, y + 1.2, z - 8);
    warehouseGroup.add(truck);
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

        // Path bounds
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
    
    const bridgeGeo = new THREE.BoxGeometry(110, 1.2, 2.5);
    const bridgeMat = new THREE.MeshPhongMaterial({ color: 0x3f3f46 });
    const bridge = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridge.position.set(0, CEILING_Y - 2, 0);
    craneGroup.add(bridge);

    const trolleyGeo = new THREE.BoxGeometry(5, 1.5, 4);
    const trolleyMat = new THREE.MeshPhongMaterial({ color: 0x18181b, emissive: 0x7000ff, emissiveIntensity: 0.2 });
    const trolley = new THREE.Mesh(trolleyGeo, trolleyMat);
    trolley.position.set(0, CEILING_Y - 2, 0);
    craneGroup.add(trolley);
    gantryCraneMesh = trolley;

    const cableGeo = new THREE.CylinderGeometry(0.05, 0.05, 15, 6);
    const cableMat = new THREE.MeshBasicMaterial({ color: 0xaaaaaa });
    const cable = new THREE.Mesh(cableGeo, cableMat);
    cable.position.set(0, CEILING_Y - 9, 0);
    craneGroup.add(cable);

    const clawGeo = new THREE.BoxGeometry(3, 0.5, 3);
    const clawMat = new THREE.MeshPhongMaterial({ color: 0x27272a, emissive: 0x00f2ff, emissiveIntensity: 0.3 });
    const claw = new THREE.Mesh(clawGeo, clawMat);
    claw.position.set(0, CEILING_Y - 16.5, 0);
    craneGroup.add(claw);

    craneGroup.position.set(0, 0, -40);
    craneGroup.userData = {
        dirZ: 1,
        zMin: -120,
        zMax: 120,
        speedZ: 0.08,
        dirX: 1,
        xMin: -40,
        xMax: 40,
        speedX: 0.18
    };

    warehouseGroup.add(craneGroup);
}

// --- LASER SCANNER SWEEP ---
function buildLaserSweep() {
    const planeGeo = new THREE.PlaneGeometry(36, 12);
    const planeMat = new THREE.MeshBasicMaterial({
        color: 0xff004f,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide
    });
    laserSweepMesh = new THREE.Mesh(planeGeo, planeMat);
    laserSweepMesh.rotation.x = Math.PI / 2;
    laserSweepMesh.position.set(-18, 0, 0); // Scans left rack primarily in Zone 2

    const edges = new THREE.EdgesGeometry(planeGeo);
    const border = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xff004f }));
    laserSweepMesh.add(border);

    warehouseGroup.add(laserSweepMesh);
}

// --- ZONE 5: GLOBAL LOGISTICS DISTRIBUTION MAP ---
function buildWorldNetworkMap() {
    const mapGroup = new THREE.Group();
    const mapY = FLOOR_Y + 0.15;
    
    // Core distribution nodes [X, Z] relative to origin, placed at the end zone Z = -110 (Contact)
    const nodes = {
        midrand: [0, -110], // Central Hub (Midrand)
        london: [-35, -145],
        newyork: [-50, -85],
        sydney: [40, -65],
        tokyo: [30, -135],
        capetown: [-5, -60]
    };

    // Draw nodes as glowing pulsing cylinders/points
    const nodeGeo = new THREE.CylinderGeometry(1.2, 1.2, 0.2, 12);
    const nodeMatMap = {};

    Object.entries(nodes).forEach(([name, [nx, nz]]) => {
        const isHub = name === 'midrand';
        const color = isHub ? 0x00f2ff : 0x7000ff;
        
        const mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.8 });
        const mesh = new THREE.Mesh(nodeGeo, mat);
        mesh.position.set(nx, mapY, nz);
        mapGroup.add(mesh);
        
        // Add outer halo rings
        const ringGeo = new THREE.RingGeometry(1.6, 2.2, 16);
        const ringMat = new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide, transparent: true, opacity: 0.4 });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(nx, mapY + 0.05, nz);
        mapGroup.add(ring);

        // Store connections from central Midrand hub
        if (!isHub) {
            const lineMat = new THREE.LineBasicMaterial({ color: 0x00f2ff, transparent: true, opacity: 0.3 });
            const points = [];
            const [hx, hz] = nodes.midrand;
            
            // Draw arc lines
            for (let t = 0; t <= 10; t++) {
                const factor = t / 10;
                const lx = THREE.MathUtils.lerp(hx, nx, factor);
                const lz = THREE.MathUtils.lerp(hz, nz, factor);
                // Lift arc Y coordinate in the middle for a 3D parabolic shape!
                const ly = mapY + Math.sin(factor * Math.PI) * 12;
                points.push(new THREE.Vector3(lx, ly, lz));
            }
            
            const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
            const line = new THREE.Line(lineGeo, lineMat);
            mapGroup.add(line);
        }
    });

    warehouseGroup.add(mapGroup);
}

// Spawns traveling packets along logistics routes
function animateNetworkPackets() {
    const nodes = {
        midrand: [0, FLOOR_Y + 0.15, -110],
        london: [-35, FLOOR_Y + 0.15, -145],
        newyork: [-50, FLOOR_Y + 0.15, -85],
        sydney: [40, FLOOR_Y + 0.15, -65],
        tokyo: [30, FLOOR_Y + 0.15, -135],
        capetown: [-5, FLOOR_Y + 0.15, -60]
    };

    if (networkPackets.length < 15 && Math.random() < 0.05) {
        const destNames = ['london', 'newyork', 'sydney', 'tokyo', 'capetown'];
        const destName = destNames[Math.floor(Math.random() * destNames.length)];
        
        const packetGeo = new THREE.SphereGeometry(0.4, 6, 6);
        const packetMat = new THREE.MeshBasicMaterial({ color: 0x00ff41 });
        const packet = new THREE.Mesh(packetGeo, packetMat);
        
        packet.userData = {
            t: 0,
            speed: 0.015 + Math.random() * 0.01,
            start: nodes.midrand,
            end: nodes[destName]
        };
        
        scene.add(packet);
        networkPackets.push(packet);
    }

    for (let i = networkPackets.length - 1; i >= 0; i--) {
        const p = networkPackets[i];
        p.userData.t += p.userData.speed;
        
        if (p.userData.t >= 1) {
            scene.remove(p);
            networkPackets.splice(i, 1);
        } else {
            // Re-calculate parabolic position
            const factor = p.userData.t;
            const px = THREE.MathUtils.lerp(p.userData.start[0], p.userData.end[0], factor);
            const pz = THREE.MathUtils.lerp(p.userData.start[2], p.userData.end[2], factor);
            const py = p.userData.start[1] + Math.sin(factor * Math.PI) * 12;
            p.position.set(px, py, pz);
        }
    }
}

// --- HOLOGRAPHIC DIAGNOSTIC READOUT PANELS ---
function buildDiagnosticPanels() {
    const panelGeo = new THREE.PlaneGeometry(16, 8);
    
    // Panel 1: WMS Scan stats (Zone 2: Z = 40)
    const wmsTex = createTextTexture(["INVENTORY CONTROL WMS", "ACCURACY: 99.5%", "AUDIT COUNT: RUNNING", "RCA CODE: NOMINAL"], "#00f2ff");
    wmsPanelMesh = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ map: wmsTex, transparent: true, side: THREE.DoubleSide }));
    wmsPanelMesh.position.set(-10, 8, 40);
    wmsPanelMesh.rotation.y = Math.PI / 4;
    warehouseGroup.add(wmsPanelMesh);

    // Panel 2: Coca-Cola SCM KPI stats (Zone 3: Z = 80)
    const cokeTex = createTextTexture(["CCBSA PLANNING HUB", "OTD ACCURACY: 98.0%", "LATENCY REDUCTION: 40%", "CAPACITY SECURED: +6H"], "#ef4444");
    cokePanelMesh = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ map: cokeTex, transparent: true, side: THREE.DoubleSide }));
    cokePanelMesh.position.set(10, 5, 80);
    cokePanelMesh.rotation.y = -Math.PI / 6;
    warehouseGroup.add(cokePanelMesh);

    // Panel 3: Nomimi AI Systems stats (Zone 4: Z = -110)
    const aiTex = createTextTexture(["NOMIMI REASONING OS", "ENGINE: NEURO-SYMBOLIC", "DATA FEED: MSD 365", "UPTIME LOGIC: 100%"], "#7000ff");
    aiPanelMesh = new THREE.Mesh(panelGeo, new THREE.MeshBasicMaterial({ map: aiTex, transparent: true, side: THREE.DoubleSide }));
    aiPanelMesh.position.set(12, 10, -110);
    aiPanelMesh.rotation.y = -Math.PI / 4;
    warehouseGroup.add(aiPanelMesh);
}

// --- DIGITIZED DATA PARTICLES ---
function createCodingGrid() {
    const particleCount = 1200;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const colorObj = new THREE.Color();

    for (let i = 0; i < particleCount; i++) {
        const zone = Math.floor(Math.random() * 5);
        let px = 0;
        if (zone === 0) px = -35 + (Math.random() - 0.5) * 6;
        else if (zone === 1) px = -18 + (Math.random() - 0.5) * 6;
        else if (zone === 2) px = 18 + (Math.random() - 0.5) * 6;
        else if (zone === 3) px = 35 + (Math.random() - 0.5) * 6;
        else px = (Math.random() - 0.5) * 100;

        const py = FLOOR_Y + Math.random() * (CEILING_Y - FLOOR_Y);
        const pz = (Math.random() - 0.5) * WAREHOUSE_DEPTH;

        positions[i * 3] = px;
        positions[i * 3 + 1] = py;
        positions[i * 3 + 2] = pz;

        const rgb = i % 2 === 0 ? 0x00f2ff : 0x7000ff;
        colorObj.setHex(rgb);
        colors[i * 3] = colorObj.r;
        colors[i * 3 + 1] = colorObj.g;
        colors[i * 3 + 2] = colorObj.b;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // Simple round star texture
    const canvas = document.createElement('canvas');
    canvas.width = 16; canvas.height = 16;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 16);
    const tex = new THREE.CanvasTexture(canvas);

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

// --- FLOATING TEXT CODE PARTICLES ---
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
    
    const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setHSL(0.5 + Math.random() * 0.2, 0.9, 0.6),
        transparent: true,
        opacity: 0.8,
        wireframe: true
    });
    
    const mesh = new THREE.Mesh(geo, mat);
    
    const x = (Math.random() - 0.5) * 20; 
    const y = FLOOR_Y + 5 + Math.random() * 20;
    const z = (Math.random() - 0.5) * 160;

    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.PI / (Math.random() > 0.5 ? 2 : -2); 
    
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
buildLogisticsTruck();
buildAGVRobots();
buildGantryCrane();
buildLaserSweep();
buildWorldNetworkMap();
buildDiagnosticPanels();
createCodingGrid();

// --- SCROLL-LINKED SPLINE PATHWAY (INTERPOLATION) ---
const cameraPath = [
    { p: 0.0, cam: { x: 0, y: 15, z: 130 }, look: { x: 0, y: 5, z: -100 } },        // 0.0 (Hero Intro Aisle)
    { p: 0.2, cam: { x: -28, y: 8, z: 75 }, look: { x: -10, y: 8, z: 40 } },        // 0.2 (WMS Audit - Left Scan Panel zoom)
    { p: 0.4, cam: { x: 26, y: 2, z: 50 }, look: { x: 0, y: -10, z: 75 } },         // 0.4 (Coca-Cola SCM Conveyor zoom)
    { p: 0.6, cam: { x: 0, y: -19, z: -30 }, look: { x: 0, y: -23, z: 50 } },       // 0.6 (Conveyor bottom check)
    { p: 0.8, cam: { x: -22, y: 15, z: -90 }, look: { x: 12, y: 10, z: -110 } },     // 0.8 (Mainframe Servers detail zoom)
    { p: 1.0, cam: { x: 0, y: 55, z: -95 }, look: { x: 0, y: -25, z: -110 } }       // 1.0 (Global Network Map overhead)
];

function interpolateCamera(percent) {
    const pct = Math.max(0, Math.min(1, percent));
    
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

    const camX = THREE.MathUtils.lerp(segmentStart.cam.x, segmentEnd.cam.x, factor);
    const camY = THREE.MathUtils.lerp(segmentStart.cam.y, segmentEnd.cam.y, factor);
    const camZ = THREE.MathUtils.lerp(segmentStart.cam.z, segmentEnd.cam.z, factor);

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
    
    if (brand === 'terminal' || brand === 'matrix') {
        scene.fog.color.setHex(0x000800);
        renderer.setClearColor(0x000000, 1.0);
        pointLight1.color.setHex(0x00ff41);
        pointLight2.color.setHex(0x008f11);
        pointLight3.color.setHex(0x003b00);
        spotlight.color.setHex(0x00ff41);
    } else if (brand === 'logistics') {
        scene.fog.color.setHex(0x000b1a);
        renderer.setClearColor(0x000612, 1.0);
        pointLight1.color.setHex(0x0055ff);
        pointLight2.color.setHex(0x0088ff);
        pointLight3.color.setHex(0x0033aa);
        spotlight.color.setHex(0x66ccff);
    } else { // default
        scene.fog.color.setHex(0x06020c); 
        renderer.setClearColor(0x040008, 1.0);
        pointLight1.color.setHex(0x00f2ff);
        pointLight2.color.setHex(0x7000ff);
        pointLight3.color.setHex(0xff00ff);
        spotlight.color.setHex(0xffffff);
    }
}

export function rebuildShapes(brand, theme, isDark) {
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
    
    if (currentBrand === 'matrix') drawMatrixRain();

    const time = Date.now() * 0.001;

    // 1. Conveyor Coca-Cola Crates movement
    conveyorBoxes.forEach(crate => {
        crate.position.z += crate.userData.speed * speedMultiplier;
        if (crate.position.z > crate.userData.zMax) {
            crate.position.z = crate.userData.zMin;
        }
    });

    // 2. AGV robots movement
    agvRobots.forEach(agv => {
        agv.position.z += agv.userData.speed * agv.userData.dirZ * speedMultiplier;
        agv.userData.wheels.forEach(w => {
            w.rotation.x += 0.08 * agv.userData.dirZ * speedMultiplier;
        });

        if (agv.position.z > agv.userData.zMax) {
            agv.userData.dirZ = -1;
        } else if (agv.position.z < agv.userData.zMin) {
            agv.userData.dirZ = 1;
        }
    });

    // 3. Gantry crane movement
    if (gantryCraneMesh) {
        const parent = gantryCraneMesh.parent;
        parent.position.z += parent.userData.speedZ * parent.userData.dirZ;
        if (parent.position.z > parent.userData.zMax || parent.position.z < parent.userData.zMin) {
            parent.userData.dirZ *= -1;
        }
        
        gantryCraneMesh.position.x += parent.userData.speedX * parent.userData.dirX;
        if (gantryCraneMesh.position.x > parent.userData.xMax || gantryCraneMesh.position.x < parent.userData.xMin) {
            parent.userData.dirX *= -1;
        }
    }

    // 4. Laser sweep scanning
    if (laserSweepMesh) {
        // Sweep scanning between Zone 2 positions Z = 20 to Z = 70
        laserSweepMesh.position.z = 45 + Math.sin(time * 0.8) * 25;
        laserSweepMesh.material.opacity = 0.20 + Math.sin(time * 5) * 0.08;
    }

    // 5. Pulsing server LED lights (Zone 4)
    serverLEDs.forEach((led, i) => {
        // Toggle opacity or color dynamically to simulate data packets being read
        if (Math.random() < 0.02) {
            led.material.opacity = Math.random() > 0.5 ? 1.0 : 0.2;
        }
    });

    // 6. Holographic panels slow floating rotation
    if (wmsPanelMesh) wmsPanelMesh.position.y = 8 + Math.sin(time * 1.0) * 0.4;
    if (cokePanelMesh) cokePanelMesh.position.y = 5 + Math.sin(time * 0.8) * 0.3;
    if (aiPanelMesh) aiPanelMesh.position.y = 10 + Math.sin(time * 1.2) * 0.5;

    // 7. Pulsing shelf cargo glow
    cargoBoxes.forEach((box, i) => {
        const pulse = Math.sin(time * 1.5 + i) * 0.12 + 0.15;
        box.material.emissiveIntensity = pulse;
    });

    // 8. Drift text particles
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

    // 9. Logistics global network packets animations
    animateNetworkPackets();

    // 10. Dynamic camera spline flight based on scroll position
    smoothScrollPercent += (scrollPercent - smoothScrollPercent) * 0.08;
    const camTransform = interpolateCamera(smoothScrollPercent);
    
    // Apply mouse parallax micro-interaction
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
