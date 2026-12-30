// The desk work: makes each task and marks what the player did. Nothing here draws.
// Every number is made up for practice. Each task is built from an answer that works,
// so it can always be solved.
export const PRODUCTS = ['Bottled water', 'Fruit juice', 'Gloves', 'Face masks', 'Hand soap', 'Cleaning cloths'];
const pick = (list, r = Math.random) => list[Math.floor(r() * list.length)];
const between = (a, b, r = Math.random) => a + Math.floor(r() * (b - a + 1));
const shuffle = (list, r = Math.random) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export { pick, between, shuffle };

export function day(offset) { const d = new Date(); d.setDate(d.getDate() + offset); return d.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }); }

// ─── FORKLIFT: the check before the first drive ──────────────────────────────
const CHECKS = [
    ['Tyres', 'No cuts, no missing pieces.', 'A deep cut in the left front tyre.'],
    ['Forks', 'Straight, locked in place, no cracks.', 'A crack at the heel of the right fork.'],
    ['Mast chains', 'Both chains equally tight, lightly oiled.', 'One chain hangs loose.'],
    ['Leaks', 'The floor underneath is dry.', 'A fresh patch of oil under the mast.'],
    ['Brakes', 'Pedal is firm.', 'Pedal goes soft and sinks to the floor.'],
    ['Horn and lights', 'Horn is loud, all lights work.', 'The horn makes no sound.'],
    ['Seat belt', 'Pulls out, clicks and holds.', 'The buckle does not click.'],
    ['Gas cylinder', 'Strapped down, valve open, no smell.', 'The strap is undone.'],
];
export function makeCheck(r = Math.random) { const fault = r() < 0.6 ? between(0, CHECKS.length - 1, r) : -1; return { fault, rows: CHECKS.map(([name, good, bad], i) => ({ name, seen: i === fault ? bad : good })) }; }
export const markCheck = (check, faults) => ({ found: check.fault >= 0 && faults.includes(check.fault), missed: check.fault >= 0 && !faults.includes(check.fault), wrong: faults.filter(i => i !== check.fault).length });

// ─── PRODUCTION PLANNER: six lines, six orders, one shortage ─────────────────
export function makePlan(r = Math.random) {
    const sizes = shuffle(['330 ml can', '500 ml bottle', '1 litre bottle', '1.5 litre bottle', '2 litre bottle', '5 litre bottle'], r);
    const lines = sizes.map((main, i) => ({ name: `Line ${i + 1}`, runs: shuffle([main, sizes[(i + 1) % 6]], r), rate: between(6, 14, r) * 100 }));
    const orders = shuffle(lines.map((l, i) => ({ size: sizes[i], cases: l.rate * between(4, 7, r), answer: i })), r);
    const neck = pick(['28 mm', '38 mm'], r), other = neck === '28 mm' ? '38 mm' : '28 mm', short = between(0, 5, r);
    const caps = shuffle([{ name: 'White cap', neck, stock: 1.3 }, { name: 'Green cap', neck, stock: 0.4 }, { name: 'Silver cap', neck: other, stock: 1.6 }], r).map(c => ({ name: c.name, neck: c.neck, stock: Math.round(orders[short].cases * c.stock / 100) * 100 }));
    return { lines, orders, hours: 8, short: { order: short, neck, caps } };
}
export function markPlan(plan, chosen, cap) {                       // chosen[i]: line number for order i
    const notes = [], used = new Map();
    plan.orders.forEach((o, i) => {
        const l = plan.lines[chosen[i]]; if (!l) { notes.push(`Order ${i + 1} has no line yet.`); return; }
        if (used.has(chosen[i])) notes.push(`${l.name} has two orders. Each line runs one order this shift.`); used.set(chosen[i], i);
        if (!l.runs.includes(o.size)) notes.push(`${l.name} cannot run the ${o.size}.`);
        else if (o.cases / l.rate > plan.hours) notes.push(`${l.name} needs ${(o.cases / l.rate).toFixed(1)} hours for order ${i + 1}. The shift is ${plan.hours}.`);
    });
    const c = plan.short.caps[cap], need = plan.orders[plan.short.order].cases;
    if (!c) notes.push('Choose a replacement cap.'); else if (c.neck !== plan.short.neck) notes.push(`${c.name} is ${c.neck}. The bottle neck is ${plan.short.neck}.`); else if (c.stock < need) notes.push(`${c.name} fits, but there are only ${c.stock.toLocaleString('en-ZA')}. You need ${need.toLocaleString('en-ZA')}.`);
    return [...new Set(notes)];
}

// ─── SUPPLY PLANNER: how many containers each site needs ─────────────────────
export function makeSupply(r = Math.random) { return { days: 7, spare: 2, sites: ['Site A', 'Site B', 'Site C', 'Site D', 'Site E'].map(name => { const daily = between(2, 9, r); return { name, daily, hand: between(0, daily * 5, r) }; }) }; }
export const supplyNeed = (plan, s) => Math.max(0, s.daily * (plan.days + plan.spare) - s.hand);
export function markSupply(plan, sent) { return plan.sites.flatMap((s, i) => { const need = supplyNeed(plan, s), n = sent[i]; if (!Number.isFinite(n) || n < 0) return [`${s.name}: type a number.`]; if (n < need) return [`${s.name} runs out: it uses ${s.daily} a day for ${plan.days + plan.spare} days and has ${s.hand}.`]; if (n > need + s.daily) return [`${s.name}: ${n} is more than a day too many. The van space is needed.`]; return []; }); }

// ─── STOCK CONTROLLER: count, then find out why ──────────────────────────────
export function makeCount(full, r = Math.random) {
    const kind = pick(['short', 'over', 'match'], r), gap = kind === 'match' ? 0 : between(2, 6, r), floor = full - (kind === 'over' ? between(0, 3, r) : between(1, 5, r)), system = kind === 'short' ? floor + gap : kind === 'over' ? floor - gap : floor;
    let decoy = between(1, 7, r); if (decoy === gap) decoy = decoy === 7 ? 1 : decoy + 1;
    const why = kind === 'short' ? { text: `${gap} cases broken, taken to waste. Not booked.`, gap } : kind === 'over' ? { text: `${gap} cases returned by a driver. Not booked.`, gap } : { text: 'Nothing else recorded.', gap: 0 };
    const log = shuffle([why, { text: `${decoy} cases picked this morning. Booked.`, gap: -1 }, { text: `${decoy + 1} cases moved here last week. Booked.`, gap: -1 }], r);
    return { floor, system, log, answer: kind === 'match' ? -1 : log.indexOf(why) };
}
export const markCount = (c, count, reason) => { const notes = []; if (count !== c.floor) notes.push('Count again: some cases on the top layer are missing.'); if (reason !== c.answer) notes.push(c.answer < 0 ? 'The floor and the system agree. There is nothing to explain.' : 'That record does not explain the difference.'); return notes; };

// ─── PICKER: codes on a shelf ────────────────────────────────────────────────
export function makeCodes(count, r = Math.random) { const s = new Set(); while (s.size < count) s.add(String(between(1000, 9999, r))); return [...s]; }
export function makePickSlip(codes, r = Math.random) { return shuffle(codes.map((_, i) => i), r).slice(0, 4).map(place => ({ place, code: codes[place], want: between(1, 3, r), got: 0 })); }
