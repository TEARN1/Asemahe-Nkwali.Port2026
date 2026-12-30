// The physics of the game, with nothing drawn: bodies, wheels, forks, racks and damage.
// Every machine is a heavy box on sprung wheels. Each wheel pushes the floor only as hard
// as its grip allows, and pallets rest on the forks by contact, so tipping, skidding and
// dropped loads come out of weight and speed. Nothing here is a scripted animation.
import * as L from './layout.js';

export const STEP = 1 / 120;
const G = 9.81;
const V = (x, y, z) => ({ x, y, z });
export const turnY = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
export const spin = (q, v) => {                                  // rotate v by q
    const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
    return V(v.x + q.w * tx + q.y * tz - q.z * ty, v.y + q.w * ty + q.z * tx - q.x * tz, v.z + q.w * tz + q.x * ty - q.y * tx);
};
const back = q => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const add = (a, b, k = 1) => V(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toward = (v, goal, by) => v < goal ? Math.min(goal, v + by) : Math.max(goal, v - by);
export const headingOf = q => { const f = spin(q, V(0, 0, -1)); return Math.atan2(-f.x, -f.z); };

// ─── MACHINES ────────────────────────────────────────────────────────────────
// All face -z. `limit` is what the lifting system can raise; the tipping point is lower
// when the load is high, and that is up to the physics, not a number in this table.
export const MACHINES = {
    forklift: {
        name: 'Counterbalance forklift', mass: 3300, com: [0, 0.5, 0.5], inertia: [2600, 2700, 1100], fast: 4.2, slow: 2.6, pull: 2.1, brake: 4.5, lock: 1.15, steerRate: 2.2, grip: 0.75, sway: 0.03,
        boxes: [[0.54, 0.36, 1.02, 0, 0.62, 0.35], [0.48, 0.05, 0.42, 0, 2.15, 0.2], [0.05, 0.75, 0.05, -0.45, 1.4, 0.8], [0.05, 0.75, 0.05, 0.45, 1.4, 0.8], [0.4, 1.05, 0.07, 0, 1.25, -0.87]],
        wheels: [[-0.52, -0.45, 0.3, 0, 1], [0.52, -0.45, 0.3, 0, 1], [-0.46, 0.95, 0.24, -1, 0], [0.46, 0.95, 0.24, -1, 0]],
        forks: { low: 0.045, high: 3.75, speed: 0.5, tiltMin: -0.07, tiltMax: 0.14, limit: 3000, rated: 2000 }, lasts: 900, seat: [0, 0.06, 0.2], length: 2.4,
    },
    ppt: {
        name: 'Powered pallet truck (PPT)', mass: 620, com: [0, 0.32, 0.25], inertia: [210, 230, 80], fast: 2.6, slow: 1.8, pull: 1.6, brake: 3.4, lock: 1.2, steerRate: 2.8, grip: 0.7, sway: 0.02,
        boxes: [[0.36, 0.34, 0.3, 0, 0.52, -0.35], [0.33, 0.04, 0.26, 0, 0.18, 0.26]],
        wheels: [[-0.27, 0.1, 0.11, -1, 1], [0.27, 0.1, 0.11, -1, 1], [-0.24, -1.62, 0.05, 0, 0], [0.24, -1.62, 0.05, 0, 0]],
        forks: { low: 0.045, high: 0.21, speed: 0.1, tiltMin: 0, tiltMax: 0, limit: 2200, rated: 2000 }, lasts: 1100, seat: [0, 0.22, 0.28], length: 1.2,
    },
    truck: {
        name: 'Delivery truck', mass: 6200, com: [0, 0.85, -0.7], inertia: [26000, 28000, 5200], fast: 13, slow: 3.5, pull: 1.9, brake: 5.5, lock: 0.6, steerRate: 0.9, grip: 0.8, sway: 0.09,
        boxes: [[1.2, 1.0, 0.95, 0, 1.75, -3.5], [1.24, 0.07, 3.35, 0, 1.13, 1.05], [1.24, 0.75, 0.05, 0, 1.95, -2.28], [0.02, 0.05, 3.35, -1.23, 1.25, 1.05], [0.02, 0.05, 3.35, 1.23, 1.25, 1.05], [1.22, 0.05, 0.02, 0, 1.25, 4.39], [0.5, 0.2, 3.4, 0, 0.85, 0.9]],
        wheels: [[-1.02, -3.45, 0.52, 1, 0], [1.02, -3.45, 0.52, 1, 0], [-0.95, 2.0, 0.52, 0, 1], [0.95, 2.0, 0.52, 0, 1], [-0.95, 3.15, 0.52, 0, 1], [0.95, 3.15, 0.52, 0, 1]],
        lasts: 1300, seat: [-0.55, 1.35, -3.3], length: 8.8, deck: { y: 1.2, z0: -2.1, z1: 4.3, w: 1.1 },
    },
};

export function createSim(R, { stock = 0.5, seed = 7 } = {}) {
    const world = new R.World(V(0, -G, 0)); world.timestep = STEP;
    world.integrationParameters.numSolverIterations = 6;
    const events = new R.EventQueue(true);
    let s = seed; const random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const owner = new Map();                                      // collider handle -> what it belongs to
    const happened = [];                                          // things the game should react to
    const say = (type, more) => happened.push({ type, ...more });
    let time = 0;

    const fixedBody = world.createRigidBody(R.RigidBodyDesc.fixed());
    const wall = (hx, hy, hz, x, y, z, turn = 0, tag = { kind: 'wall' }) => {
        const c = world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(turnY(turn)).setFriction(0.7), fixedBody); owner.set(c.handle, tag); return c;
    };
    wall(140, 0.5, 160, 0, -0.5, 80, 0, { kind: 'floor' });
    const { x: HX, z: HZ, high } = L.HALL;
    for (const k of [-1, 1]) wall(0.15, high / 2, HZ, k * HX, high / 2, 0);
    wall(HX, high / 2, 0.15, 0, high / 2, -HZ);
    const edges = [-HX, ...L.DOORS.flatMap(d => [d - L.DOOR_WIDE / 2, d + L.DOOR_WIDE / 2]), HX];
    for (let i = 0; i < edges.length; i += 2) wall((edges[i + 1] - edges[i]) / 2, high / 2, 0.15, (edges[i] + edges[i + 1]) / 2, high / 2, HZ);
    L.COLUMNS.forEach(([x, z]) => wall(0.2, high / 2, 0.2, x, high / 2, z));
    L.HUMPS.forEach(([x, z, along]) => { const c = world.createCollider(R.ColliderDesc.roundCylinder(L.ROAD_WIDE / 2, 0.9, 0.02).setTranslation(x, -0.82, z).setRotation(along ? { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 } : { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }), fixedBody); owner.set(c.handle, { kind: 'floor' }); });
    L.PARKED_CARS.forEach(([x, z, along]) => wall(along ? 2.1 : 0.88, 0.7, along ? 0.88 : 2.1, x, 0.7, z, 0, { kind: 'car' }));

    // The upstairs deck, its stairs and its rails. The stairs are a slope to walk on; a
    // knee wall each side stops you stepping off by accident, the gap in the rail does not.
    const D = L.DECK, mid = (a, b) => (a + b) / 2, deckTag = { kind: 'deck' };
    wall((D.x1 - D.x0) / 2, 0.1, (D.z1 - D.z0) / 2, mid(D.x0, D.x1), D.y - 0.1, mid(D.z0, D.z1), 0, deckTag);
    { const run = D.stairs.z1 - D.stairs.z0, long = Math.hypot(run, D.y), a = Math.atan2(D.y, run), c = world.createCollider(R.ColliderDesc.cuboid(D.stairs.wide / 2, 0.06, long / 2).setTranslation(D.stairs.x, D.y / 2 - 0.06, mid(D.stairs.z0, D.stairs.z1)).setRotation({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) }).setFriction(0.9), fixedBody); owner.set(c.handle, deckTag); }
    const rail = (x0, z0, x1, z1) => wall(Math.max(0.03, (x1 - x0) / 2), 0.55, Math.max(0.03, (z1 - z0) / 2), mid(x0, x1), D.y + 0.55, mid(z0, z1), 0, deckTag);
    rail(D.x0, D.z0, D.x0, D.gap[0]); rail(D.x0, D.gap[1], D.x0, D.z1); rail(D.x0, D.z1, D.stairs.x - D.stairs.wide / 2, D.z1); rail(D.stairs.x + D.stairs.wide / 2, D.z1, D.x1, D.z1); rail(D.x0, D.z0, D.x1, D.z0);
    for (const k of [-1, 1]) for (let i = 0; i < 6; i++) { const h = D.y * (1 - (i + 0.5) / 6) + 0.5; wall(0.03, 0.6, 0.46, D.stairs.x + k * D.stairs.wide / 2, h, D.stairs.z0 + (i + 0.5) * 0.9, 0, deckTag); }
    for (const x of [D.x0 + 0.1, D.x1 - 0.1]) for (const z of [D.z0 + 0.1, -5.5, D.z1 - 0.1]) wall(0.1, D.y / 2 - 0.1, 0.1, x, D.y / 2 - 0.1, z);
    wall(0.35, 0.9, L.PICK.step * L.PICK.count / 2, L.PICK.x + 0.55, 0.9, L.PICK.z0 + L.PICK.step * (L.PICK.count - 1) / 2, 0, { kind: 'wall', what: 'picking shelf' });
    const desk = (p, dx, dz, w = 0.8, d = 0.4) => wall(w, 0.38, d, p.x + dx, p.y + 0.38, p.z + dz);
    desk(L.POINTS.admin, 0, -1.1); desk(L.POINTS.stock, -1.1, 0, 0.4, 0.8); desk(L.POINTS.lines, 0.9, 0, 0.35, 0.8); desk(L.POINTS.supply, 0.9, 0, 0.35, 0.8);
    wall(0.35, 0.95, 1.1, -20.4, 0.95, 14); wall(0.35, 0.7, 0.3, -26, 0.7, 42); wall(0.4, 0.7, 0.3, 14.6, 0.7, 12.6); wall(0.24, 0.95, 0.7, 11.2, 0.95, 18.6);

    // ─── PALLETS AND LOOSE CARTONS ───────────────────────────────────────────
    const pallets = [], cartons = [];
    function addPallet({ x, y = 0, z, turn = 0, mass = 600, tall = 0.95, kind = 0, name = 'Mixed cartons' }) {
        const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(turnY(turn)).setLinearDamping(0.05).setAngularDamping(0.2));
        const p = { body, mass, tall, kind, name, id: pallets.length, whole: true, home: { x, y, z, turn }, blow: 0 };
        const part = (hx, hy, hz, px, py, pz, m, friction = 0.8) => {
            const c = world.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(px, py, pz).setMass(m).setFriction(friction).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(mass * 60), body);
            owner.set(c.handle, { kind: 'pallet', pallet: p }); return c;
        };
        for (const k of [-0.55, 0, 0.55]) part(0.05, 0.07, 0.5, k, 0.07, 0, 5);                 // three bearers, with gaps for the forks
        part(0.6, 0.015, 0.5, 0, 0.155, 0, 10);
        p.load = part(0.56, tall / 2 - 0.01, 0.46, 0, L.PALLET.h + tall / 2, 0, mass);
        pallets.push(p); return p;
    }
    // A load that is hit or dropped hard bursts into its cartons
    function burst(p) {
        if (!p.whole) return; p.whole = false;
        const t = p.body.translation(), q = p.body.rotation(), v = p.body.linvel();
        owner.delete(p.load.handle); world.removeCollider(p.load, true);
        const layers = p.tall > 0.8 ? 2 : 1, h = p.tall / layers, m = p.mass / (layers * 4);
        for (let l = 0; l < layers; l++) for (const a of [-1, 1]) for (const b of [-1, 1]) {
            const at = add(t, spin(q, V(a * 0.285, L.PALLET.h + h * (l + 0.5) + 0.01, b * 0.235)));
            const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(q).setLinvel(v.x + (random() - 0.5) * 1.6, v.y + random() * 0.7, v.z + (random() - 0.5) * 1.6).setAngvel(V(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1)).setLinearDamping(0.1).setAngularDamping(0.5));
            const c = world.createCollider(R.ColliderDesc.cuboid(0.265, h / 2 - 0.012, 0.215).setMass(Math.min(m, 60)).setFriction(0.7), body);
            const box = { body, h, kind: p.kind }; owner.set(c.handle, { kind: 'carton', box }); cartons.push(box);
        }
        say('burst', { pallet: p, at: t });
    }

    // ─── RACKS ───────────────────────────────────────────────────────────────
    // Uprights and beams are separate steel parts. They stand still until they are hit too
    // hard or loaded too heavily; then they come loose and fall like anything else.
    const uprights = [], beams = [];
    L.RACKS.forEach((r, ri) => {
        for (let b = 0; b <= L.BAYS; b++) {
            const body = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(r.x, 0, L.RACK_Z + b * L.BAY));
            const u = { body, rack: ri, bay: b, hurt: 0, shake: 0, loose: false };
            for (const k of [-1, 1]) { const c = world.createCollider(R.ColliderDesc.cuboid(0.045, L.RACK_HIGH / 2, 0.045).setTranslation(k * 0.45, L.RACK_HIGH / 2, 0).setMass(35).setFriction(0.5), body); owner.set(c.handle, { kind: 'rack', upright: u }); }
            uprights.push(u);
        }
        for (let b = 0; b < L.BAYS; b++) for (let l = 1; l < L.LEVELS.length; l++) {
            const body = world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(r.x, L.LEVELS[l] - 0.06, L.RACK_Z + (b + 0.5) * L.BAY));
            const m = { body, rack: ri, bay: b, level: l, hurt: 0, shake: 0, loose: false, load: 0, strain: 0 };
            for (const k of [-1, 1]) { const c = world.createCollider(R.ColliderDesc.cuboid(0.03, 0.06, L.BAY / 2 - 0.05).setTranslation(k * 0.42, 0, 0).setMass(18).setFriction(0.8), body); owner.set(c.handle, { kind: 'rack', beam: m }); }
            beams.push(m);
        }
    });
    const NAMES = ['Bottled water', 'Fruit juice', 'Gloves', 'Face masks', 'Hand soap', 'Cleaning cloths'];
    const slots = [];
    L.RACKS.forEach((r, ri) => { for (let b = 0; b < L.BAYS; b++) for (let l = 0; l < L.LEVELS.length; l++) for (const side of [0, 1]) slots.push({ rack: ri, bay: b, level: l, side, pallet: null, ...L.slotAt(ri, b, side, l) }); });
    const fill = (slot, more = {}) => { const k = Math.floor(random() * NAMES.length); slot.pallet = addPallet({ x: slot.x, y: slot.y + 0.004, z: slot.z, turn: slot.turn, mass: Math.round((350 + random() * 550) / 10) * 10, tall: slot.level === 2 ? 0.7 + random() * 0.4 : 0.75 + random() * 0.35, kind: k, name: NAMES[k], ...more }); slot.pallet.slot = slot; return slot.pallet; };
    slots.forEach(slot => { if (random() < stock) fill(slot); });
    const slotOf = (rack, bay, level, side) => slots.find(q => q.rack === rack && q.bay === bay && q.level === level && q.side === side);

    function comeLoose(part) {
        if (part.loose) return; part.loose = true;
        part.body.setBodyType(R.RigidBodyType.Dynamic, true);
        part.body.setAngvel(V((random() - 0.5) * 0.6, 0, (random() - 0.5) * 0.9), true);
    }
    function collapse(rack, bay) {
        const near = uprights.filter(u => u.rack === rack && u.bay === bay && !u.loose); if (!near.length) return;
        near.forEach(comeLoose);
        beams.filter(m => m.rack === rack && (m.bay === bay || m.bay === bay - 1)).forEach(comeLoose);
        pallets.forEach(p => p.body.wakeUp());
        say('collapse', { rack, bay, at: near[0].body.translation() });
    }
    function rackHit(part, bump, at) {                             // bump: newton-seconds
        const bay = part.bay, hard = bump / 1000;
        const near = [...uprights, ...beams].filter(q => q.rack === part.rack && Math.abs(q.bay - bay) <= 2);
        near.forEach(q => { q.shake = Math.min(1, q.shake + hard * 0.16 / (1 + Math.abs(q.bay - bay))); });
        if (hard > 0.8) pallets.forEach(p => {                     // the knock travels up into the stock
            const t = p.body.translation();
            if (t.y > 0.5 && Math.abs(t.x - L.RACKS[part.rack].x) < 1 && Math.abs(t.z - at.z) < 4) { const k = hard * 0.035 * (1 + t.y * 0.35); p.body.wakeUp(); const v = p.body.linvel(); p.body.setLinvel(V(v.x + (random() - 0.5) * k * 2, v.y + random() * k * 0.5, v.z + (random() - 0.5) * k), true); }
        });
        part.hurt += Math.max(0, hard - 0.7) * 13;
        if (part.upright !== false && part.hurt > 100) collapse(part.rack, bay);
    }

    // ─── MACHINES ────────────────────────────────────────────────────────────
    const machines = [];
    function addMachine(type, { x, z, turn }) {
        const spec = MACHINES[type];
        const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, 0.02, z).setRotation(turnY(turn)).setCanSleep(true).setAngularDamping(0.15)
            .setAdditionalMassProperties(spec.mass, V(...spec.com), V(...spec.inertia), { x: 0, y: 0, z: 0, w: 1 }));
        const m = { type, spec, body, colliders: [], forks: [], home: { x, z, turn }, lift: spec.forks ? spec.forks.low : 0, tilt: 0, shift: 0, steer: 0, speed: 0, damage: 0, engine: false, fuel: 1, belt: false, brakeOn: true, wear: 0, input: { go: 0, steer: 0, brake: 1, lift: 0, tilt: 0 }, wheels: spec.wheels.map(w => ({ spin: 0, press: 0, drop: 0, force: 0 })), carrying: null, over: false, lifting: 0, slip: 0, broken: false };
        const own = (desc, list) => { const c = world.createCollider(desc.setMass(0).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(9000), body); owner.set(c.handle, { kind: 'machine', machine: m, fork: list === m.forks }); list.push(c); return c; };
        spec.boxes.forEach(([hx, hy, hz, cx, cy, cz]) => own(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz).setFriction(type === 'truck' ? 0.25 : 0.35), m.colliders));
        if (spec.forks) {
            for (const k of [-0.24, 0.24]) own(R.ColliderDesc.cuboid(0.055, 0.018, 0.54).setTranslation(k, m.lift, -1.52).setFriction(0.95), m.forks);
            own(R.ColliderDesc.cuboid(0.45, type === 'ppt' ? 0.2 : 0.42, 0.03).setTranslation(0, m.lift + 0.45, -0.965).setFriction(0.5), m.forks);
        }
        machines.push(m); placeForks(m); return m;
    }
    const PIVOT = { y: 0.3, z: -0.86 };
    function placeForks(m) {
        if (!m.forks.length) return;
        const q = { x: Math.sin(m.tilt / 2), y: 0, z: 0, w: Math.cos(m.tilt / 2) };
        const put = (c, x, y, z) => { const v = spin(q, V(x, y - PIVOT.y, z - PIVOT.z)); c.setTranslationWrtParent(V(v.x, v.y + PIVOT.y, v.z + PIVOT.z)); c.setRotationWrtParent(q); };
        put(m.forks[0], -0.24 + m.shift, m.lift, -1.52); put(m.forks[1], 0.24 + m.shift, m.lift, -1.52);
        put(m.forks[2], m.shift, m.lift + (m.type === 'ppt' ? 0.24 : 0.45), -0.965);
    }
    const inFrame = (m, p) => spin(back(m.body.rotation()), add(p, m.body.translation(), -1));
    const inWorld = (m, p) => add(m.body.translation(), spin(m.body.rotation(), p));
    // The same point seen from the forks, which slide on a mast that leans about PIVOT, and back again
    const mastTurn = a => ({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) });
    const onForks = (m, p) => { const v = spin(back(mastTurn(m.tilt)), add(inFrame(m, p), V(0, PIVOT.y, PIVOT.z), -1)); return V(v.x - m.shift, v.y + PIVOT.y - m.lift, v.z + PIVOT.z); };
    const offForks = (at, v) => add(spin(mastTurn(at.tilt), V(v.x + at.shift, v.y + at.lift - PIVOT.y, v.z - PIVOT.z)), V(0, PIVOT.y, PIVOT.z));
    // Carrying a load. The engine sees forks that are moved by hand as standing still, so the forces between forks and load
    // are worked out here: the forks push up but never pull down, grip is limited by the weight resting on them, the backrest
    // stops the load sliding in, and the truck feels every force back. `CARRIED` stops the engine pushing them apart as well.
    const CARRIED = 0x0001ffff, FREE = 0xffffffff, NOT_CARRIED = 0xfffffffe, REST = -0.122, times = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
    function letGo(m) {
        if (!m.grip) return; const b = m.grip.p.body; if (!m.grip.p.gone) for (let i = 0; i < b.numColliders(); i++) b.collider(i).setCollisionGroups(FREE); m.grip = null;
    }
    function holdLoad(m, wasAt) {
        const load = m.carrying && !m.carrying.gone ? m.carrying : null;
        if (m.grip && m.grip.p !== load) letGo(m);
        if (!load) return;
        const p = load.body, q = m.body.rotation(), at = p.translation(), here = onForks(m, at);
        if (here.y > REST + 0.02 + 0.55 * Math.abs(m.tilt)) { letGo(m); m.carrying = null; return; }                    // it has been set down
        if (!m.grip) {
            m.grip = { p: load, x: here.x, z: Math.min(here.z, -1.52), press: load.mass * G * STEP };
            for (const c of [...m.forks, ...m.colliders]) c.setCollisionGroups(0xffff0000 | (NOT_CARRIED & 0xffff));
            for (let i = 0; i < p.numColliders(); i++) p.collider(i).setCollisionGroups(CARRIED);
        }
        const g = m.grip, turn = v => spin(q, spin(mastTurn(m.tilt), v)), axes = [turn(V(0, 1, 0)), turn(V(1, 0, 0)), turn(V(0, 0, 1))], mast = axes[0];
        const now = V(g.x, here.y, g.z), moved = spin(q, add(offForks(m, now), offForks(wasAt, now), -1)), mass = m.body.mass(), own = p.mass(), arm = add(at, m.body.worldCom(), -1), I = m.spec.inertia;
        const eased = [clamp(REST - here.y, -0.02, 0.04) * 10, clamp(g.x - here.x, -0.02, 0.02) * 6, clamp(g.z - here.z, -0.02, 0.02) * 6];
        const lever = axes.map(n => { const t = spin(back(q), times(arm, n)); return { t, round: spin(q, V(t.x / I[0], t.y / I[1], t.z / I[2])), inv: 1 / mass + 1 / own + t.x * t.x / I[0] + t.y * t.y / I[1] + t.z * t.z / I[2] }; });
        let vel = m.body.linvel(), w = m.body.angvel(), pv = add(p.linvel(), V(0, -G * STEP, 0)); const sum = [0, 0, 0], v0 = vel, w0 = w; let slips = false;
        for (let round = 0; round < 4; round++) axes.forEach((n, i) => {
            const rel = dot(add(add(add(vel, times(w, arm)), moved, 1 / STEP), pv, -1), n) + eased[i], had = sum[i], most = 0.65 * g.press;
            let next = had + rel / lever[i].inv;
            if (i === 0) next = Math.max(0, next);
            else { const free = i === 2 && here.z > -1.515 ? -Infinity : -most; if (next > most || next < free) slips = true; next = clamp(next, free, most); }
            const J = next - had; sum[i] = next;
            pv = add(pv, n, J / own); vel = add(vel, n, -J / mass); w = add(w, lever[i].round, -J);
        });
        g.press += (Math.min(sum[0], 3 * own * G * STEP) - g.press) * 0.15;
        if (slips) { g.x = here.x; g.z = here.z; }
        p.setLinvel(add(pv, V(0, G * STEP, 0)), true); m.body.setLinvel(vel, true); m.body.setAngvel(w, true);
        const up = spin(p.rotation(), V(0, 1, 0)), sit = add(add(w, axes[1], (m.tilt - wasAt.tilt) / STEP), times(up, mast), 6), off = add(sit, p.angvel(), -1), big = Math.hypot(off.x, off.y, off.z);
        p.setAngvel(add(p.angvel(), off, Math.min(1, 0.15 / (big || 1))), true);
    }
    function whatIsOnForks(m) {
        let best = null;
        for (const p of pallets) {
            if (p.gone) continue; const t = p.body.translation(), a = m.body.translation(); if (Math.abs(t.x - a.x) > 3 || Math.abs(t.z - a.z) > 3) continue;
            const f = onForks(m, t), out = -f.z;
            if (Math.abs(f.x) < 0.35 && out > 1.0 && out < 2.1 && Math.abs(f.y + 0.122) < 0.07 && ((m.grip && m.grip.p === p) || f.y < -0.11 && t.y - floorUnder(p, t) > 0.012)) best = p;
        }
        return best;
    }
    // How high the pallet's own support is: the floor, a shelf, a deck. Forks do not count.
    function floorUnder(p, t) {
        const ray = new R.Ray(V(t.x, t.y + 0.1, t.z), V(0, -1, 0));
        const hit = world.castRay(ray, 6, true, undefined, undefined, undefined, p.body, c => { const o = owner.get(c.handle); return !(o && o.fork); });
        const shelf = L.LEVELS.slice(1).find(y => Math.abs(t.y - y) < 0.012 && L.RACKS.some(r => Math.abs(r.x - t.x) < 0.5) && t.z < L.RACK_Z + L.BAYS * L.BAY && t.z > L.RACK_Z);
        return shelf ?? (hit ? t.y + 0.1 - hit.timeOfImpact : -9);
    }

    function driveMachine(m) {
        if (m.robotic) return;
        const { spec, body, input } = m, q = body.rotation(), up = spin(q, V(0, 1, 0)), ahead = spin(q, V(0, 0, -1)), vel = body.linvel();
        m.speed = dot(vel, ahead);
        const asked = input.go || Math.abs(input.steer) > 0.01 || input.lift || input.tilt;
        if (asked) body.wakeUp(); else if (body.isSleeping()) return;
        const run = m.engine && m.fuel > 0;                        // no gas, no pull and no hydraulics; steering and brakes still work
        if (run) { const work = 0.25 + (input.go ? 0.55 : 0) + (input.lift ? 0.45 : 0) + (m.carrying ? 0.2 : 0); m.fuel = Math.max(0, m.fuel - work * STEP / spec.lasts); if (!m.fuel) { m.engine = false; say('empty', { machine: m }); } }
        const go = run && !m.brakeOn ? input.go : 0, brake = m.brakeOn ? 1 : input.brake;
        const weak = (m.broken ? 0.25 : 1 - m.damage * 0.004) * (m.fuel < 0.06 ? 0.55 + 0.35 * Math.sin(time * 9) : 1);   // splutters on the last of the gas
        // Steering takes time, and the wheel cannot be thrown over at speed
        const lock = spec.lock / (1 + Math.max(0, Math.abs(m.speed) - 1.2) * (m.type === 'truck' ? 0.16 : 0.42));
        m.steer = toward(m.steer, clamp(input.steer, -1, 1) * lock, spec.steerRate * STEP);
        // Forks
        const f = spec.forks;
        if (f) {
            if (m.forkCheck === undefined || --m.forkCheck < 0) { m.carrying = whatIsOnForks(m); m.forkCheck = 6; }
            const weight = m.carrying ? m.carrying.mass : 0, stuck = weight > f.limit && input.lift > 0, dead = !run && input.lift > 0;
            const goal = stuck || dead ? 0 : input.lift * f.speed * (input.lift > 0 ? 1 - Math.min(0.5, weight / 5000) : 1);
            m.lifting = toward(m.lifting, goal, 1.4 * STEP);        // oil takes a moment to flow
            m.wasAt = { lift: m.lift, tilt: m.tilt, shift: m.shift }; const was = m.lift; m.lift = clamp(m.lift + m.lifting * STEP, f.low, f.high); m.atLimit = input.lift && was === m.lift && !stuck ? Math.sign(input.lift) : 0; m.tooHeavy = stuck;
            m.tilting = toward(m.tilting || 0, (run ? input.tilt : 0) * 0.14, 0.3 * STEP); m.tilt = clamp(m.tilt + m.tilting * STEP, f.tiltMin, f.tiltMax);
            const side = clamp(input.shift || 0, -0.14, 0.14); m.shift = toward(m.shift, side, 0.12 * STEP);
            placeForks(m);
        }
        // Wheels
        const heavy = spec.mass + (m.carrying ? m.carrying.mass : 0), n = spec.wheels.length, driven = spec.wheels.filter(w => w[4]).length;
        const stiff = heavy * G / n / spec.sway, damp = 2 * Math.sqrt(stiff * heavy / n) * 0.55;
        const top = (go < 0 ? spec.slow : spec.fast) * weak;
        m.slip = 0; let touching = 0; const com = body.worldCom();
        spec.wheels.forEach(([wx, wz, radius, steers, drives], i) => {
            const w = m.wheels[i], from = inWorld(m, V(wx, radius + 0.25, wz));
            const hit = world.castRayAndGetNormal(new R.Ray(from, V(-up.x, -up.y, -up.z)), radius + 0.25 + spec.sway * 2, true, undefined, undefined, undefined, body, c => { const o = owner.get(c.handle); return !(o && (o.person || o.kind === 'pallet' || o.kind === 'carton' && m.type === 'truck')); });
            w.force = 0; w.drop = spec.sway * 2;
            if (!hit) { w.spin += w.rate * STEP || 0; return; }
            touching++;
            const squash = radius + 0.25 + spec.sway - hit.timeOfImpact; w.drop = -squash + spec.sway;
            const at = add(from, up, -hit.timeOfImpact), arm = add(at, com, -1), av = body.angvel();
            const vp = V(vel.x + av.y * arm.z - av.z * arm.y, vel.y + av.z * arm.x - av.x * arm.z, vel.z + av.x * arm.y - av.y * arm.x);
            const press = Math.max(0, stiff * squash - damp * dot(vp, hit.normal)); w.force = press;
            if (!press) return;
            const a = steers * m.steer, roll = spin(q, V(-Math.sin(a), 0, -Math.cos(a))), side = spin(q, V(Math.cos(a), 0, -Math.sin(a)));
            const vf = dot(vp, roll), vs = dot(vp, side); w.rate = vf / radius; w.spin += w.rate * STEP;
            const share = heavy / n;
            const pace = drives && !steers ? m.speed : vf;           // a differential: the inner wheel may turn slower
            let push = 0;
            if (brake) push = -clamp(vf * share / STEP * 0.5, -share * spec.brake * brake, share * spec.brake * brake);
            else if (go) { const want = go * top, gap = want - pace; if (pace * go < -0.15) push = -Math.sign(pace) * share * spec.brake * 0.7; else if (drives) push = clamp(gap * heavy * 1.6, -1, 1) * Math.min(Math.abs(gap * heavy * 1.6), heavy * spec.pull / driven); }
            else push = -clamp((steers ? vf : m.speed) * share / STEP * 0.4, -share * 0.75, share * 0.75);
            let cross = -vs * share / STEP * 0.32;
            const most = press * spec.grip, total = Math.hypot(push, cross);
            if (total > most) { const k = most / total; push *= k; cross *= k; m.slip = Math.max(m.slip, Math.abs(vs) + Math.abs(vf) * 0.1); }
            const force = add(add(V(hit.normal.x * press, hit.normal.y * press, hit.normal.z * press), roll, push), side, cross);
            body.applyImpulseAtPoint(V(force.x * STEP, force.y * STEP, force.z * STEP), at, true);
        });
        if (brake > 0.9 && touching > 2 && up.y > 0.98 && Math.hypot(vel.x, vel.z) < 0.3) {   // brake pads hold the machine where it stopped
            const v = body.linvel(), w = body.angvel(), t = body.translation(); m.hold = m.hold || { x: t.x, z: t.z };
            const near = Math.hypot(m.hold.x - t.x, m.hold.z - t.z) < 0.15; if (!near) m.hold = { x: t.x, z: t.z };
            body.setLinvel(V(v.x * 0.5 + (m.hold.x - t.x) * 5, v.y, v.z * 0.5 + (m.hold.z - t.z) * 5), false); body.setAngvel(V(w.x, w.y * 0.5, w.z), false);
        } else m.hold = null;
        // Line-up help: close to the pallet and nearly square, it finishes the squaring up as you roll
        if (m.assist && touching > 2 && !brake && Math.abs(input.steer) < 0.7 && Math.abs(m.speed) > 0.05 && Math.abs(m.speed) < 1.6) {
            const g = m.assist, t = body.translation(), off = Math.atan2(Math.sin(g.turn - headingOf(q)), Math.cos(g.turn - headingOf(q))), s = V(Math.cos(g.turn), 0, -Math.sin(g.turn)), lat = (t.x - g.x) * s.x + (t.z - g.z) * s.z;
            const dist = Math.hypot(t.x - g.x, t.z - g.z);
            if (Math.abs(off) < 0.7 && Math.abs(lat) < 0.75 && dist < 3.6) { const roll = Math.min(1, Math.abs(m.speed) / 0.25), v = body.linvel(), w = body.angvel(), slide = clamp(-lat * 2.2, -0.4, 0.4) * roll, now = v.x * s.x + v.z * s.z, k = (slide - now) * 0.6; body.setLinvel(V(v.x + s.x * k, v.y, v.z + s.z * k), true); body.setAngvel(V(w.x, w.y + (clamp(off * 3, -0.9, 0.9) * roll - w.y) * 0.6, w.z), true); m.helping = 1; } else m.helping = 0;
        } else m.helping = 0;
        m.touching = touching; m.up = up.y;
        if (up.y < 0.6 && !m.over) { m.over = true; say('tipped', { machine: m }); } else if (up.y > 0.85) m.over = false;
    }
    // How close to tipping: 0 is flat and safe, 1 is wheels leaving the floor
    function lean(m) {
        const w = m.wheels, all = w.reduce((a, b) => a + b.force, 0) || 1, left = w.reduce((a, b, i) => a + (m.spec.wheels[i][0] < 0 ? b.force : 0), 0) / all;
        const frontMost = Math.min(...m.spec.wheels.map(q => q[1])), rear = 1 - w.reduce((a, b, i) => a + (m.spec.wheels[i][1] === frontMost ? b.force : 0), 0) / all;
        const flat = m.type === 'forklift' ? 0.62 : 0.5;
        return { side: (0.5 - left) * 2, tip: clamp(1 - rear / flat, 0, 1), risk: clamp(Math.max(Math.abs(0.5 - left) * 2, m.type === 'forklift' ? 1 - rear / flat : 0), 0, 1) };
    }
    function recover(m, at = m.home) {
        letGo(m); m.carrying = null; m.tilting = 0;
        m.body.setTranslation(V(at.x, 0.05, at.z), true); m.body.setRotation(turnY(at.turn || 0), true); m.body.setLinvel(V(0, 0, 0), true); m.body.setAngvel(V(0, 0, 0), true);
        if (m.spec.forks) { m.lift = m.spec.forks.low; m.tilt = 0; m.shift = 0; placeForks(m); } m.over = false; m.lifting = 0; m.steer = 0;
    }

    // ─── THE OTHER DRIVER ────────────────────────────────────────────────────
    // A colleague on a second forklift. It follows a list of poses, stops for anything in
    // its way, and carries out the slips the picking admin gives it.
    function makeRobotic(m) { m.robotic = true; m.vel = V(0, 0, 0); m.plan = []; m.at = { ...m.home, y: 0.02 }; m.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true); m.engine = true; return m; }
    function fetchPlan(slot, bay, done) {
        const aisle = L.AISLES.find(a => a.name === L.RACKS[slot.rack].aisle), f = L.RACKS[slot.rack].face, face = f * Math.PI / 2, shelf = slot.y + 0.075, hold = slot.x + f * 1.55, H = L.HELPER_HOME;
        const spot = [[-0.75, 0.9], [0.75, 0.9], [-0.75, -0.4], [0.75, -0.4]].map(([x, z]) => ({ x: bay.x + x, z: bay.z + z })).find(q => !pallets.some(p => { const t = p.body.translation(); return Math.hypot(t.x - q.x, t.z - q.z) < 1.05 && t.y < 1; })) || { x: bay.x, z: bay.z - 1 };
        return [{ x: aisle.x, z: 0 }, { turn: 0 }, { x: aisle.x, z: slot.z }, { turn: face }, { lift: shelf }, { x: hold, z: slot.z, slow: 1 }, { grab: slot }, { lift: shelf + 0.14 }, { x: aisle.x, z: slot.z, slow: 1, back: 1 }, { lift: 0.2 }, { turn: 0 }, { x: aisle.x, z: 0, back: 1 }, { x: spot.x, z: 8 }, { turn: Math.PI }, { x: spot.x, z: spot.z - 1.55, slow: 1 }, { lift: 0.06 }, { drop: 1 }, { x: spot.x, z: 8, back: 1, slow: 1 }, { done }, { x: H.x, z: H.z }, { turn: H.turn }];
    }
    function driveRobotic(m) {
        const a = m.at, todo = m.plan[0]; m.vel = V(0, 0, 0); m.waiting = false;
        if (!todo) return;
        const next = () => m.plan.shift(), away = g => Math.atan2(Math.sin(g - a.turn), Math.cos(g - a.turn));
        const turnTo = g => { const d = away(g), s = 1.1 * STEP; a.turn += clamp(d, -s, s); m.steer = clamp(d * 3, -1, 1) * -1; return Math.abs(d) < 0.005; };
        if (todo.x !== undefined) {
            const dx = todo.x - a.x, dz = todo.z - a.z, far = Math.hypot(dx, dz); m.steer = 0;
            if (far < 0.015) next();
            else if (far < 0.05 || turnTo(Math.atan2(-dx, -dz) + (todo.back ? Math.PI : 0))) {
                const ux = dx / far, uz = dz / far, start = todo.back ? 1.6 : m.holding ? 2.25 : 2.15; let clear = true;
                if (!todo.slow) for (const k of [-0.6, 0, 0.6]) { const hit = world.castRay(new R.Ray(V(a.x + ux * start - uz * k, 0.55, a.z + uz * start + ux * k), V(ux, 0, uz)), Math.min(2.6, far + 0.4), true, undefined, undefined, undefined, m.body, c => { const o = owner.get(c.handle); return !(o && o.pallet && o.pallet === m.holding); }); if (hit) clear = false; }
                m.waiting = !clear;
                m.pace = toward(m.pace || 0, clear ? Math.min(todo.slow ? 0.7 : 2.2, Math.max(0.15, far * 1.4)) : 0, (clear ? 1.2 : 5) * STEP);
                const go = Math.min(far, m.pace * STEP); a.x += ux * go; a.z += uz * go; m.vel = V(ux * m.pace, 0, uz * m.pace); m.wheels.forEach((w, i) => { w.spin += (todo.back ? -1 : 1) * go / m.spec.wheels[i][2]; });
            }
        } else if (todo.turn !== undefined) { if (turnTo(todo.turn)) next(); }
        else if (todo.lift !== undefined) { m.lift = toward(m.lift, todo.lift, 0.5 * STEP); placeForks(m); if (m.lift === todo.lift) next(); }
        else if (todo.grab) { next(); const p = todo.grab.pallet; if (p && p.whole) { const t = p.body.translation(); if (Math.hypot(t.x - todo.grab.x, t.z - todo.grab.z) < 0.4) { m.holding = p; m.holdAt = m.lift; todo.grab.pallet = null; p.slot = null; p.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true); } } if (!m.holding) { const d = m.plan.find(q => q.done); m.plan = [{ x: L.AISLES.find(q => q.name === L.RACKS[todo.grab.rack].aisle).x, z: todo.grab.z, slow: 1, back: 1 }, { lift: 0.2 }, { turn: 0 }, { x: L.AISLES.find(q => q.name === L.RACKS[todo.grab.rack].aisle).x, z: 0, back: 1 }, { x: L.HELPER_HOME.x, z: L.HELPER_HOME.z }, { turn: 0 }]; d.done(false); } }
        else if (todo.drop) { next(); if (m.holding) { m.holding.body.setBodyType(R.RigidBodyType.Dynamic, true); m.dropped = m.holding; m.holding = null; } }
        else if (todo.done) { next(); todo.done(true, m.dropped); }
        const q = turnY(a.turn); m.body.setNextKinematicTranslation(V(a.x, a.y, a.z)); m.body.setNextKinematicRotation(q); m.speed = m.pace || 0;
        if (m.holding) { const at = add(V(a.x, a.y, a.z), spin(q, V(0, m.lift - 0.115, -1.55))); m.holding.body.setNextKinematicTranslation(at); m.holding.body.setNextKinematicRotation(q); }
    }
    // Ratchet straps: fixed links between the load and the truck
    function strap(truck) {
        const on = pallets.filter(p => { const f = inFrame(truck, p.body.translation()), d = truck.spec.deck; return Math.abs(f.x) < 1.1 && f.y > d.y - 0.1 && f.y < d.y + 0.25 && f.z > d.z0 && f.z < d.z1; });
        truck.straps = on.map(p => { const t = inFrame(truck, p.body.translation()), q = back(truck.body.rotation()), r = p.body.rotation(), turn = { w: q.w * r.w - q.x * r.x - q.y * r.y - q.z * r.z, x: q.w * r.x + q.x * r.w + q.y * r.z - q.z * r.y, y: q.w * r.y - q.x * r.z + q.y * r.w + q.z * r.x, z: q.w * r.z + q.x * r.y - q.y * r.x + q.z * r.w }; return world.createImpulseJoint(R.JointData.fixed(t, turn, V(0, 0, 0), { x: 0, y: 0, z: 0, w: 1 }), truck.body, p.body, true); });
        return on;
    }
    function unstrap(truck) { (truck.straps || []).forEach(j => world.removeImpulseJoint(j, true)); truck.straps = []; }
    const onDeck = truck => pallets.filter(p => !p.gone && (f => Math.abs(f.x) < 1.3 && f.y > 1 && f.y < 1.6 && f.z > -2.4 && f.z < 4.6)(inFrame(truck, p.body.translation())));
    function take(p) { p.gone = true; if (p.slot) { p.slot.pallet = null; p.slot = null; } p.body.setEnabled(false); }

    // ─── THINGS THAT GET KNOCKED ABOUT ───────────────────────────────────────
    const props = [];
    const prop = (kind, desc, x, y, z, mass) => { const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setAngularDamping(0.4).setLinearDamping(0.1)); const c = world.createCollider(desc.setMass(mass).setFriction(0.6), body), p = { kind, body, hit: false, home: [x, z] }; owner.set(c.handle, { kind: 'prop', prop: p }); props.push(p); return p; };
    [...L.CONES, ...L.ROADWORKS].forEach(([x, z]) => prop('cone', R.ColliderDesc.cone(0.35, 0.19), x, 0.36, z, 3));
    L.DRUMS.forEach(([x, z]) => prop('drum', R.ColliderDesc.cylinder(0.44, 0.29), x, 0.45, z, 60));

    // ─── ROBOTS: self-driving carts that stop for what they see ──────────────
    const robots = [];
    function addRobot(points, { loop = true, wait = false } = {}) {
        const [x, z] = points[0], body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, 0.21, z).setAngularDamping(1).setLinearDamping(0.5));
        const c = world.createCollider(R.ColliderDesc.cuboid(0.75, 0.16, 0.85).setMass(700).setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min), body), r = { body, points, at: 1 % points.length, loop, wait, state: 'moving', hurt: 0, blocked: 0 };
        owner.set(c.handle, { kind: 'robot', robot: r }); c.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS); c.setContactForceEventThreshold(26000); robots.push(r); return r;
    }
    function driveRobot(r) {
        const t = r.body.translation(), v = r.body.linvel(), q = r.body.rotation(), head = headingOf(q);
        if (r.state === 'broken') return;
        let fast = 0, turn = 0;
        if (!r.wait) {
            const [gx, gz] = r.points[r.at], dx = gx - t.x, dz = gz - t.z, far = Math.hypot(dx, dz);
            if (far < 0.4) { if (r.at === r.points.length - 1 && !r.loop) { r.wait = true; say('robotArrived', { robot: r }); } else r.at = (r.at + 1) % r.points.length; }
            else {
                const want = Math.atan2(-dx, -dz), off = Math.atan2(Math.sin(want - head), Math.cos(want - head)); turn = clamp(off * 2.5, -1.1, 1.1);
                fast = Math.abs(off) < 0.25 ? Math.min(1.1, far * 1.2) : 0;
                if (fast) {
                    const f = spin(q, V(0, 0, -1)); r.blocked = 0;
                    for (const k of [-0.6, 0, 0.6]) { const from = add(add(t, f, 0.9), spin(q, V(k, 0.12, 0))), hit = world.castRay(new R.Ray(from, f), 1.7, true, undefined, undefined, undefined, r.body); if (hit) r.blocked = 1; }
                    if (r.blocked) fast = 0;
                }
            }
        }
        if (Math.abs(t.y - 0.21) > 0.25) return;
        const f = spin(q, V(0, 0, -1)), k = 0.08, w = r.body.angvel();
        if (r.wait && Math.hypot(v.x, v.z) < 0.02) return;
        r.body.setLinvel(V(v.x + (f.x * fast - v.x) * k, v.y, v.z + (f.z * fast - v.z) * k), !r.wait); r.body.setAngvel(V(w.x, w.y + (turn - w.y) * 0.15, w.z), !r.wait);
    }

    // ─── PEOPLE ──────────────────────────────────────────────────────────────
    // On their feet they are moved along a path; when something heavy hits them they fall.
    const people = [];
    function addPerson({ x, z, route = null, name = 'Colleague', who = 'a' }) {
        const body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0.9, z));
        const c = world.createCollider(R.ColliderDesc.capsule(0.62, 0.26).setMass(78).setFriction(0.6), body);
        const p = { body, collider: c, route, name, who, state: 'up', turn: 0, at: 1, pause: random() * 4, moving: 0, riding: null, player: false, downFor: 0, home: { x, z } };
        owner.set(c.handle, { kind: 'person', person: p }); people.push(p); return p;
    }
    const steps = world.createCharacterController(0.02); steps.enableAutostep(0.2, 0.1, false); steps.enableSnapToGround(0.12); steps.setApplyImpulsesToDynamicBodies(false); steps.setMaxSlopeClimbAngle(0.75);
    // Walks, and falls when there is nothing underfoot. The height of the drop decides what it does to you.
    function movePerson(p, dx, dz) {
        const t = p.body.translation(); p.vy = Math.max(-14, (p.vy || 0) - G * STEP);
        steps.computeColliderMovement(p.collider, V(dx, p.vy * STEP, dz)); const m = steps.computedMovement(), ground = steps.computedGrounded();
        const y = Math.max(0.88, t.y + m.y); p.body.setNextKinematicTranslation(V(t.x + m.x, y, t.z + m.z));
        if (ground || y <= 0.881) {
            const drop = (p.top ?? y) - y; p.top = y; p.vy = 0;
            if (p.airborne > 0.12 && drop > 1.7) knockDown(p, V(dx / STEP * 0.4, 0, dz / STEP * 0.4), { fall: drop }); else if (p.airborne > 0.12 && drop > 0.7) say('stumble', { person: p, drop });
            p.airborne = 0;
        } else { p.airborne = (p.airborne || 0) + STEP; p.top = Math.max(p.top ?? y, y); }
        return Math.hypot(m.x, m.z);
    }
    function ride(p, m) { p.riding = m; p.body.setEnabled(false); m.driver = p; }
    function stepOff(p) {                                          // down on the left, or wherever there is room
        const m = p.riding; if (!m) return true;
        for (const [x, z] of [[-1.25, 0.2], [1.25, 0.2], [0, 2.4], [-2, -3.3], [2, -3.3]]) {
            const at = inWorld(m, V(m.type === 'truck' ? x * 1.55 : x, 0.9, m.type === 'truck' ? -3.3 + z : z));
            if (world.intersectionWithShape(V(at.x, 0.95, at.z), turnY(0), new R.Capsule(0.6, 0.25))) continue;
            p.riding = null; m.driver = null; m.input = { go: 0, steer: 0, brake: 1, lift: 0, tilt: 0 };
            p.body.setEnabled(true); p.body.setTranslation(V(at.x, 0.9, at.z), true); p.top = 0.9; p.vy = 0; return true;
        }
        return false;
    }
    function knockDown(p, push, why) {
        if (p.state !== 'up') return; p.state = 'down'; p.downFor = 0; if (p.riding) { p.riding.driver = null; p.riding = null; p.body.setEnabled(true); }
        p.body.setBodyType(R.RigidBodyType.Dynamic, true); p.body.setLinvel(V(push.x * 0.8, 0.9, push.z * 0.8), true); p.body.setAngvel(V(push.z * 1.1 + 0.4, 0, -push.x * 1.1 + 0.4), true); p.body.setAngularDamping(1.2); p.body.setLinearDamping(0.6);
        say('injured', { person: p, why, at: p.body.translation() });
    }
    function getUp(p, at = p.home) { p.state = 'up'; p.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true); p.body.setTranslation(V(at.x, 0.9, at.z), true); p.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); p.top = 0.9; p.vy = 0; p.airborne = 0; }
    function livePerson(p) {
        if (p.state === 'down') { p.downFor += STEP; return; }
        if (p.riding) return;
        const t = p.body.translation();
        if (t.y < 1.6) for (const m of machines) {                 // struck by a machine?
            const f = inFrame(m, t), half = m.type === 'truck' ? [1.25, -4.6, 4.5] : m.type === 'ppt' ? [0.4, -0.75, 0.55] : [0.58, -1.05, 1.45];
            const tine = m.forks.length && Math.abs(f.x) < 0.45 && f.z < half[1] && f.z > -2.15 && m.lift < 1.6;
            if (Math.abs(f.x) < half[0] + 0.24 && f.z > half[1] - 0.24 && f.z < half[2] + 0.24 || tine) {
                const v = m.robotic ? m.vel : m.body.linvel(), fast = Math.hypot(v.x, v.z);
                if (fast > 0.9) { knockDown(p, v, { machine: m, fast }); return; }
                const o = spin(m.body.rotation(), V(Math.sign(f.x) || 1, 0, 0)); p.shove = o;         // steps out of the way
            }
        }
        for (const list of [pallets, cartons, robots]) for (const b of list) {
            const o = b.body.translation(); if (Math.abs(o.x - t.x) > 1 || Math.abs(o.z - t.z) > 1 || o.y > 2.4 || b.body.isSleeping()) continue;
            const v = b.body.linvel(), fast = Math.hypot(v.x, v.y, v.z);
            if (fast > (list === robots ? 1.6 : 2.2) && Math.hypot(o.x - t.x, o.z - t.z) < 0.85) { knockDown(p, V(v.x * 0.5, 0, v.z * 0.5), { stock: b, fast }); return; }
        }
        if (p.shove) { movePerson(p, p.shove.x * 0.02, p.shove.z * 0.02); p.shove = null; return; }
        if (p.player || !p.route) { if (!p.player) p.moving = 0; return; }
        if (p.pause > 0) { p.pause -= STEP; p.moving = 0; return; }
        const [gx, gz] = p.route[p.at], dx = gx - t.x, dz = gz - t.z, far = Math.hypot(dx, dz);
        if (far < 0.2) { p.at = (p.at + 1) % p.route.length; p.pause = 2 + random() * 4; return; }
        p.turn = Math.atan2(dx, dz);
        const danger = machines.some(m => { const o = m.body.translation(), v = m.robotic ? m.vel : m.body.linvel(), rx = t.x - o.x, rz = t.z - o.z, d = Math.hypot(rx, rz); return Math.hypot(v.x, v.z) > 0.3 && d < 3.4 && (rx * v.x + rz * v.z) > 0 && rx * dx + rz * dz < 0; });
        if (danger) { p.moving = 0; return; }                      // waits for a machine it is walking towards
        p.moving = 1.15; movePerson(p, dx / far * 1.15 * STEP, dz / far * 1.15 * STEP);
    }

    // ─── HITS ────────────────────────────────────────────────────────────────
    function hits() {
        events.drainContactForceEvents(e => {
            const a = owner.get(e.collider1()), b = owner.get(e.collider2()); if (!a || !b) return;
            const bump = e.totalForceMagnitude() * STEP;
            for (const [me, it] of [[a, b], [b, a]]) {
                if (me.kind === 'pallet' && !(it.fork && Math.abs(it.machine.speed) < 0.7)) {   // easing the forks in or out is not a blow, nor is resting weight
                    const p = me.pallet, blow = bump - p.mass * G * STEP * 6; if (blow > 0) p.blow += blow / p.mass;
                }
                if (me.kind === 'machine') {
                    const m = me.machine;
                    if (it.kind === 'floor' && m.up > 0.7 || it.kind === 'prop' || it.kind === 'carton' || it.kind === 'person') continue;
                    if (it.kind === 'pallet' && (me.fork || m.type === 'truck' || m.carrying === it.pallet)) continue;
                    m.blow = (m.blow || 0) + bump; m.blowOn = it;
                    const c = world.getCollider(e.collider1() === undefined ? 0 : (me === a ? e.collider2() : e.collider1())); m.blowAt = c ? nearestOn(m, c) : null;
                    if (it.kind === 'rack') { const part = it.upright || it.beam; part.knock = (part.knock || 0) + bump; part.knockAt = m.body.translation(); }
                    if (it.kind === 'robot' ) it.robot.hurt += bump / 700;
                }
            }
        });
        // A blow is judged over a tenth of a second, so leaning on something slowly is not a crash
        for (const p of pallets) if (p.blow || p.blowSum) { p.blowSum = (p.blowSum || 0) + p.blow; p.blowFor = (p.blowFor || 0) + 1; const end = !p.blow || p.blowFor > 12; p.blow = 0; if (p.blowSum > 4.2) burst(p); if (end || !p.whole) p.blowSum = p.blowFor = 0; }
        for (const m of machines) {
            if (m.blow) { m.blowSum = (m.blowSum || 0) + Math.max(0, m.blow - m.spec.mass * 3 * STEP); m.blowFor = (m.blowFor || 0) + 1; m.blow = 0; if (m.blowFor > 12) m.blowSum = m.blowFor = 0; }
            else if (m.blowSum) {
                m.blowFor = 0;
                const dv = m.blowSum / m.spec.mass; m.blowSum = 0;
                if (dv > 0.3) { const hurt = Math.min(45, (dv - 0.25) * (dv - 0.25) * 9 + (dv - 0.25) * 5); m.damage = Math.min(100, m.damage + hurt); say('crash', { machine: m, hard: dv, hurt, into: m.blowOn.kind, at: m.blowAt }); if (m.damage >= 100 && !m.broken) { m.broken = true; say('broken', { machine: m }); } }
            }
        }
        for (const list of [uprights, beams]) for (const q of list) if (q.knock) { q.knockSum = (q.knockSum || 0) + Math.max(0, q.knock - 3300 * 3 * STEP); q.knock = 0; } else if (q.knockSum) { const k = q.knockSum; q.knockSum = 0; rackHit(q, k, q.knockAt); say('rackHit', { part: q, hard: k / 1000 }); }
        for (const r of robots) if (r.hurt > 3.2 && r.state !== 'broken') { r.state = 'broken'; say('robotBroken', { robot: r }); }
    }
    function nearestOn(m, c) {                                     // where on the machine, in its own frame
        const t = m.body.translation(), p = c.projectPoint(V(t.x, 0.7, t.z), true); const f = p ? inFrame(m, p.point) : V(0, 0.6, -1);
        return V(clamp(f.x, -m.spec.boxes[0][0], m.spec.boxes[0][0]), clamp(f.y, 0.2, 2.2), clamp(f.z, -m.spec.length / 1.6, m.spec.length / 1.6));
    }
    // Shelves feel the weight on them. Too much and they sway, then give way.
    function weighShelves() {
        beams.forEach(b => { b.load = 0; });
        for (const p of pallets) {
            if (p.gone) continue; const t = p.body.translation(); if (t.y < 1) continue;
            const b = beams.find(q => !q.loose && Math.abs(L.LEVELS[q.level] - t.y) < 0.05 && Math.abs(L.RACKS[q.rack].x - t.x) < 0.7 && Math.abs(L.RACK_Z + (q.bay + 0.5) * L.BAY - t.z) < L.BAY / 2);
            if (b) b.load += p.mass;
        }
        beams.forEach(b => {
            if (b.loose) return;
            if (b.load > 2200) { b.strain += 0.25; b.shake = Math.min(1, 0.35 + b.strain * 0.1); if (b.strain === 0.25) say('strain', { beam: b }); if (b.strain > 5) { comeLoose(b); say('collapse', { rack: b.rack, bay: b.bay, at: b.body.translation() }); } } else b.strain = 0;
        });
    }

    let tick = 0;
    function step() {
        time += STEP; tick++;
        machines.forEach(m => { if (m.robotic) return driveRobotic(m); driveMachine(m); if (m.wasAt) { holdLoad(m, m.wasAt); m.wasAt = null; } }); robots.forEach(driveRobot); people.forEach(livePerson);
        world.step(events); hits();
        if (tick % 30 === 0) weighShelves();
        for (const list of [uprights, beams]) for (const q of list) if (q.shake) q.shake = q.shake < 0.004 ? 0 : q.shake * 0.988;
    }
    return { makeRobotic, fetchPlan, strap, unstrap, onDeck, take, ride, stepOff, R, world, step, addMachine, addPallet, addPerson, addRobot, recover, lean, inFrame, inWorld, movePerson, knockDown, getUp, collapse, burst, fill, slotOf, slots, machines, pallets, cartons, uprights, beams, props, robots, people, happened, owner, get time() { return time; } };
}
