// Directs the 3D background: owns the renderer, works out where the reader is on
// the page, and draws either the sunrise road or the warehouse.
import * as THREE from './vendor/three-r136.min.js';
import { clamp01, smooth } from './kit.js';
import { createSunrise } from './sunrise.js';
import { createWarehouse } from './warehouse.js';

const lite = matchMedia('(max-width: 768px), (pointer: coarse)').matches;
const container = document.getElementById('canvas-container');
const curtain = document.getElementById('scene-curtain');

const renderer = new THREE.WebGLRenderer({ antialias: true });
if (!renderer.capabilities.isWebGL2) throw new Error('WebGL 2 is needed for the 3D scene');
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.debug.checkShaderErrors = false;         // reading the reports back holds up the first picture
container.appendChild(renderer.domElement);

// Fewer pixels if the device struggles; checked once a second in the loop below.
let sharpness = Math.min(devicePixelRatio, lite ? 1.5 : 2);
function resize() { renderer.setPixelRatio(sharpness); renderer.setSize(innerWidth, innerHeight); measure(); }

// ─── WHERE THE READER IS ─────────────────────────────────────────────────────
let driveEnd = 1, stops = [];
function measure() {
    const drive = document.getElementById('drive').getBoundingClientRect();
    driveEnd = drive.bottom + scrollY - innerHeight * 0.55;
    stops = [{ at: driveEnd, shot: 'door', side: 0 }];
    document.querySelectorAll('[data-shot]').forEach(el => {
        const r = el.getBoundingClientRect(), top = r.top + scrollY, middle = top + r.height / 2 - innerHeight / 2;
        // Hold the shot while its part of the page fills the screen, travel in between.
        const hold = Math.max(0, r.height - innerHeight) / 2 + innerHeight * 0.12;
        const stop = { shot: el.dataset.shot, side: el.classList.contains('sheet') ? 1 : 0 };   // 1: words on the left, so the view moves right
        stops.push({ ...stop, at: middle - hold }, { ...stop, at: middle + hold });
    });
    for (let i = 1; i < stops.length; i++) stops[i].at = Math.max(stops[i].at, stops[i - 1].at + 1);
}
new ResizeObserver(measure).observe(document.body);
let resizeDue = false;                           // resizing wipes the picture, so it waits for the next draw
addEventListener('resize', () => { resizeDue = true; });

const sunrise = createSunrise(renderer, { lite });
let warehouse = null;                              // built while the reader watches the sunrise
resize();

let isDark = true, speed = 1, wantedSpeed = 1;
let mouseX = 0, mouseY = 0, lookX = 0, lookY = 0;
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouseX = e.clientX / innerWidth * 2 - 1; mouseY = 1 - e.clientY / innerHeight * 2; } });

// ─── LOOP ────────────────────────────────────────────────────────────────────
let position = scrollY, clock = 0, last = performance.now(), slow = 0, frames = 0, checkAt = last + 4000, started = null;
let drawn = 0, outside = true;
renderer.shadowMap.autoUpdate = !lite; renderer.shadowMap.needsUpdate = true;
const body = document.body;

function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (started === null) started = now;
    if (resizeDue) { resizeDue = false; resize(); }
    speed += (wantedSpeed - speed) * 0.05;
    clock += dt * speed;
    const ease = 1 - Math.exp(-dt * 5);
    position += (scrollY - position) * ease;
    lookX += (mouseX - lookX) * ease; lookY += (mouseY - lookY) * ease;

    const age = (now - started) / 1000, p = position / driveEnd;
    const rise = Math.max(smooth(0.8, 7, age), smooth(0, 0.3, p));

    // Phones redraw the shadows every second frame; nobody can tell
    if (lite) { renderer.shadowMap.needsUpdate = ++drawn % 2 === 0 || (p < 1) !== outside; outside = p < 1; }
    const size = { width: innerWidth, height: innerHeight, mouseX: lookX, mouseY: lookY };
    if (p < 1) {
        renderer.toneMappingExposure = 0.8;
        sunrise.update({ seconds: clock, dt: dt * speed, rise, p: clamp01(p), ...size });
        renderer.render(sunrise.scene, sunrise.camera);
    } else if (warehouse) {
        let i = 0;
        while (i < stops.length - 2 && position > stops[i + 1].at) i++;
        const s = stops[i], e = stops[i + 1];
        renderer.toneMappingExposure = 1.12;
        warehouse.update({ seconds: clock, from: s.shot, to: e.shot, f: clamp01((position - s.at) / (e.at - s.at)), dark: isDark, snap: p < 1.02, sides: [s.side, e.side], ...size });
        renderer.render(warehouse.scene, warehouse.camera);
    }
    // A short dip as the camera passes through the depot door
    curtain.style.opacity = !warehouse ? smooth(0.8, 0.9, p) : p < 1 ? smooth(0.9, 0.995, p) : 1 - smooth(1.0, 1.1, p);

    frames++;
    if (now > checkAt) {
        const fps = frames / ((now - checkAt + 1000) / 1000); frames = 0; checkAt = now + 1000;
        slow = fps < 32 ? slow + 1 : 0;
        if (slow >= 2 && sharpness > 0.75) { sharpness = Math.max(0.75, sharpness * 0.8); slow = 0; resizeDue = true; }
    }
    if (window.__debug3d) window.__stats = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, p: +p.toFixed(2) };
}
renderer.info.autoReset = true;
requestAnimationFrame(frame);
// First the sunrise, so there is something to see; then the warehouse behind it.
export const firstPicture = new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
firstPicture.then(() => createWarehouse(renderer, { lite })).then(w => { renderer.compile(w.scene, w.camera); warehouse = w; })
    .catch(e => { console.warn('The warehouse could not be built:', e.message); body.classList.add('still'); });

export function setDark(value) { isDark = value; }
export function setTargetSpeed(value) { wantedSpeed = value; }
