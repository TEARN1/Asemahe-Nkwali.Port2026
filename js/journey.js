// The crate's journey, driven by the reader's scroll so it plays forwards and back:
// it arrives on the truck, is unloaded and scanned, goes up on a shelf and down
// again, rides through the site, and leaves on another truck. All pure numbers in,
// positions out: nothing here remembers the last frame, so jumping around is safe.
import { lerp, clamp01, smooth } from './kit.js';

export const DOCK = { x: 9, z: -20 };                 // where the arriving truck parks
export const SHELF = { x: 4.7, y: 2.17, z: -37.57 };  // the empty place kept for the crate
export const EXIT_Z = -201.2;                         // the leaving truck, backed up to door 2
const REACH = 2.1, HALF_CRATE = 0.66, ON_CART = 0.46, ON_TRUCK = 1.28, SPOT = 3.55, FORK = 0.08;
const QUARTER = Math.PI / 2;

// How far each stop has played: 0 before it, 0 to 1 while it is on screen, 1 after.
export function progress(order, from, to, f) {
    const at = order.indexOf(from);
    return name => { const i = order.indexOf(name); return i < at ? 1 : i > at ? 0 : from === to ? f : 1; };
}

export function journey(order, from, to, f, cartZ) {
    const done = progress(order, from, to, f), part = (v, a, b) => smooth(a, b, v);
    const r = done('receiving'), s = done('stock'), l = done('loading'), end = done('delivered');
    const away = from === 'loading' && to === 'delivered' ? f * 0.3 : end > 0 || done('loading') === 1 && from === 'delivered' ? 0.3 + end * 0.7 : 0;

    // Arriving truck: in through the door, then an easy S-bend into its bay
    const u = clamp01((from === 'door' ? f : 1) * 0.62 + clamp01(r / 0.16) * 0.38), k = smooth(0, 1, u);
    const truck = { x: DOCK.x * k, z: lerp(-8, DOCK.z, u), turn: 0, rolled: u * 15 };
    truck.turn = -Math.atan2(DOCK.x * 6 * u * (1 - u), 12);

    const cart = { x: 0, z: cartZ };
    let crate, lift, scan = 0, checked = 0;
    const carried = () => ({ x: lift.x - Math.sin(lift.turn) * REACH, y: lift.fork + FORK + HALF_CRATE, z: lift.z - Math.cos(lift.turn) * REACH, turn: lift.turn });
    const onCart = () => ({ x: cart.x, y: ON_CART + HALF_CRATE, z: cart.z, turn: 0 });

    if (s === 0) {                                                 // 1. unloaded from the truck, set on the cart, scanned
        const pick = DOCK.z + SPOT + REACH, put = -13;
        const come = part(r, 0.14, 0.28), back = part(r, 0.36, 0.48), bend = part(r, 0.46, 0.62), give = part(r, 0.6, 0.69), leave = part(r, 0.77, 0.9);
        const a = bend * QUARTER;
        lift = { x: DOCK.x, z: lerp(-6.5, pick, come), turn: a, fork: 0 };
        lift.z = lerp(lift.z, -8.5, back) + (put + 8.5) * Math.sin(a);
        lift.x = DOCK.x - 4 * (1 - Math.cos(a)) - (5 - REACH) * give + 3.4 * leave;
        const deck = ON_TRUCK - FORK;
        lift.fork = lerp(lerp(lerp(0.02, deck, part(r, 0.14, 0.24)), deck + 0.35, part(r, 0.3, 0.36)), 0.75, part(r, 0.42, 0.52));
        lift.fork = lerp(lift.fork, ON_CART - FORK, part(r, 0.69, 0.76)); lift.fork = lerp(lift.fork, 0.05, part(r, 0.88, 0.95));
        if (r < 0.31) crate = { x: truck.x + Math.sin(truck.turn) * SPOT, y: ON_TRUCK + HALF_CRATE, z: truck.z + Math.cos(truck.turn) * SPOT, turn: truck.turn };
        else crate = r < 0.755 ? carried() : onCart();
        if (r >= 0.755) crate.turn = 0;
        scan = r > 0.8 && r < 0.95 ? (r - 0.8) / 0.15 : 0; checked = part(r, 0.93, 0.96) * (r < 1 ? 1 : 0);
    } else if (l === 0 && done('picking') === 0) {                 // 2. up to the shelf and down again
        const near = -REACH, wait = -2.8, shelf = SHELF.x - REACH;
        const go = part(s, 0.18, 0.36) - part(s, 0.62, 0.8), up = part(s, 0.2, 0.34) - part(s, 0.66, 0.8), clear = part(s, 0.4, 0.5) - part(s, 0.52, 0.6);
        const onShelf = s > 0.39 && s < 0.61, high = SHELF.y - FORK;
        lift = { x: lerp(lerp(wait, near, part(s, 0, 0.07) - part(s, 0.93, 1)), shelf, go) - clear * 2.2, z: SHELF.z, turn: -QUARTER, fork: 0 };
        lift.fork = lerp(ON_CART - FORK, high + 0.16, up) - 0.16 * (part(s, 0.36, 0.39) - part(s, 0.61, 0.64)) + 0.22 * (part(s, 0.07, 0.12) - part(s, 0.2, 0.34)) + 0.22 * (part(s, 0.66, 0.8) - part(s, 0.88, 0.93));
        cart.z = cartZ - 4.4 * (part(s, 0.12, 0.2) - part(s, 0.8, 0.88));
        crate = s < 0.07 || s > 0.93 ? onCart() : onShelf ? { x: SHELF.x, y: SHELF.y + HALF_CRATE, z: SHELF.z, turn: 0 } : carried();
        crate.turn = 0; checked = part(s, 0.4, 0.44) - part(s, 0.56, 0.6);
    } else {                                                       // 3. loaded and gone
        const spot = -188.5, aim = part(l, 0.02, 0.18), drive = part(l, 0.36, 0.58), leave = part(l, 0.68, 0.88);
        lift = { x: 3.8 * (1 - aim), z: lerp(-179.5, spot + REACH, clamp01(l / 0.18)), turn: 0, fork: 0 };
        const v = clamp01(l / 0.18); lift.x = 3.8 * (1 - smooth(0, 1, v)); lift.turn = Math.atan2(3.8 * 6 * v * (1 - v), 6.9);
        lift.z = lerp(lerp(lift.z, EXIT_Z + SPOT + REACH, drive), -189.5, leave);
        const deck = ON_TRUCK - FORK;
        lift.fork = lerp(lerp(lerp(0.02, ON_CART - FORK, part(l, 0, 0.12)), deck + 0.25, part(l, 0.19, 0.28)), deck, part(l, 0.59, 0.65)); lift.fork = lerp(lift.fork, 0.1, part(l, 0.86, 0.95));
        cart.x = -3.4 * part(l, 0.27, 0.36);
        crate = l < 0.19 ? onCart() : l < 0.65 ? carried() : { x: 0, y: ON_TRUCK + HALF_CRATE, z: EXIT_Z + SPOT, turn: 0 };
        if (l < 0.65) crate.turn = 0;
    }
    if (away > 0) {                                                // the forklift backs off to the side, clear of the door
        const v = clamp01((away - 0.05) / 0.4), z = 6;
        lift.x = 5.6 * smooth(0, 1, v); lift.z = -189.5 + z * v; lift.turn = Math.atan2(5.6 * 6 * v * (1 - v), z);
        cart.x = -3.4 - 2.6 * smooth(0.1, 0.4, away);
    }
    const gone = smooth(0, 1, clamp01(away / 0.85)) * 62;
    if (away > 0) crate.z -= gone;
    return { truck, cart, crate, lift, scan, checked, exit: EXIT_Z - gone, gone, door: smooth(0.84, 1, away) };
}
