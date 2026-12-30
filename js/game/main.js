// Warehouse Shift: you walk in, take any job, and swap when you like.
// sim.js holds the physics, view.js the drawing, tasks.js the desk work. This file is the
// player, the rules, the seven jobs and the screen around them.
import RAPIER from '../vendor/rapier-0.14.min.js';
import * as L from './layout.js';
import { createSim, STEP, headingOf } from './sim.js';
import { createView } from './view.js';
import * as K from './tasks.js';

const $ = id => document.getElementById(id), touch = matchMedia('(pointer: coarse)').matches, lite = touch || innerWidth < 760;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), num = n => n.toLocaleString('en-ZA');
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const kmh = v => Math.abs(v) * 3.6;

let sim, view, me, forklift, ppt, truck, helper, robot;
const G = { on: false, paused: true, over: false, job: null, safety: 100, done: 0, by: {}, time: 0, gear: false, checked: new Set(), record: [], camera: 0, yaw: 0, pitch: 0.28, look: 0, tagged: new Set(), indicator: 0, lit: false, bay: {}, sound: true, assist: true };
const keys = new Set(), held = {}, stick = { x: 0, y: 0 };

// ─── MESSAGES AND RULES ──────────────────────────────────────────────────────
function note(text, kind = '') { const p = document.createElement('p'); p.textContent = text; p.className = kind; $('notes').append(p); while ($('notes').children.length > (lite ? 2 : 4)) $('notes').firstChild.remove(); setTimeout(() => p.remove(), 6500); }
const lastTold = {};
function unsafe(rule, points, text, wait = 14) { if (G.over || G.time - (lastTold[rule] ?? -99) < wait) return; lastTold[rule] = G.time; G.safety = Math.max(0, G.safety - points); G.record.push([Math.floor(G.time), text, points]); note(`${text} −${points} safety`, 'bad'); if (G.safety <= 0) gameOver('The shift was stopped', 'Too many unsafe acts. The supervisor closed the floor.'); }
function finish(text, points = 6) { G.done++; G.by[G.job] = (G.by[G.job] || 0) + 1; G.safety = Math.min(100, G.safety + points); note(text, 'good'); sound('good'); if (Object.keys(G.by).length === JOBS.length && !G.all) { G.all = true; note('You have now done every job in the warehouse.', 'good'); } }
function gameOver(title, why, instead = '') {
    if (G.over) return; G.over = true; sound('crash');
    setTimeout(() => dialog(title, `<p>${esc(why)}</p>${instead ? `<p><b>What keeps you safe:</b> ${esc(instead)}</p>` : ''}<table><tr><th>Tasks done</th><th>Safety left</th><th>Time</th></tr><tr><td>${G.done}</td><td>${Math.round(G.safety)}</td><td>${clock(G.time)}</td></tr></table>${G.record.length ? `<h3>What went wrong this shift</h3><table>${G.record.slice(-7).map(([t, x, p]) => `<tr><td>${clock(t)}</td><td>${esc(x)}</td><td>−${p}</td></tr>`).join('')}</table>` : ''}`, [['Start a new shift', () => { try { sessionStorage.setItem('shift-again', '1'); } catch { /* starts from the title instead */ } location.reload(); }]], { stay: true }), 1700);
}
const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ─── DIALOGS ─────────────────────────────────────────────────────────────────
let shut = null, before = null;
function dialog(title, html, buttons = [], { stay = false } = {}) {
    before = document.activeElement; G.paused = true; keys.clear(); Object.keys(held).forEach(k => delete held[k]);
    $('dialog').innerHTML = `${stay ? '' : `<button class="shut" aria-label="Close ${esc(title)}">✕</button>`}<h2 id="dialog-title">${esc(title)}</h2><div class="wrong"></div>${html}<div>${buttons.map(([t], i) => `<button class="${i ? 'second' : 'main'}" data-i="${i}">${esc(t)}</button>`).join(' ')}</div>`;
    $('shade').hidden = false; $('dialog').scrollTop = 0; $('dialog').focus();
    shut = stay ? null : closeDialog; const x = $('dialog').querySelector('.shut'); if (x) x.onclick = closeDialog;
    $('dialog').querySelectorAll('[data-i]').forEach(b => { b.onclick = () => buttons[b.dataset.i][1]($('dialog')); });
}
function closeDialog() { $('shade').hidden = true; shut = null; if (G.on && !G.over) G.paused = false; before?.focus?.(); if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); }
const wrong = list => { const w = $('dialog').querySelector('.wrong'); w.innerHTML = `<div class="bad"><ul>${list.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`; $('dialog').scrollTop = 0; };
$('shade').addEventListener('keydown', e => { if (e.key === 'Tab') { const f = [...$('dialog').querySelectorAll('button,input,select')], i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1)?.focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0]?.focus(); } } });

// ─── SOUND, made on the spot ─────────────────────────────────────────────────
let audio, hum, humGain, beeper = 0;
function sound(kind) {
    if (!audio || !G.sound) return; const t = audio.currentTime, g = audio.createGain(); g.connect(audio.destination);
    const tone = (f, start, long, loud, type = 'square') => { const o = audio.createOscillator(), a = audio.createGain(); o.type = type; o.frequency.value = f; a.gain.setValueAtTime(loud, t + start); a.gain.exponentialRampToValueAtTime(0.0001, t + start + long); o.connect(a).connect(g); o.start(t + start); o.stop(t + start + long); };
    if (kind === 'horn') { tone(410, 0, 0.45, 0.16, 'sawtooth'); tone(515, 0, 0.45, 0.12, 'sawtooth'); }
    if (kind === 'beep') tone(1150, 0, 0.22, 0.05); if (kind === 'tick') tone(1700, 0, 0.03, 0.04);
    if (kind === 'good') { tone(620, 0, 0.16, 0.08, 'triangle'); tone(930, 0.13, 0.3, 0.08, 'triangle'); }
    if (kind === 'crash' || kind === 'thud') { const n = audio.createBuffer(1, audio.sampleRate * 0.5, audio.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (kind === 'crash' ? 4200 : 1800)); const s = audio.createBufferSource(), f = audio.createBiquadFilter(); f.frequency.value = kind === 'crash' ? 1500 : 420; s.buffer = n; g.gain.value = 0.5; s.connect(f).connect(g); s.start(); }
}
function engineSound() { if (!audio) return; const m = me.riding, on = m && m.engine && !G.paused && G.sound; humGain.gain.setTargetAtTime(on ? (m.type === 'ppt' ? 0.012 : 0.035) : 0, audio.currentTime, 0.1); if (on) hum.frequency.setTargetAtTime((m.type === 'truck' ? 38 : m.type === 'ppt' ? 140 : 52) * (1 + Math.abs(m.speed) / m.spec.fast * 1.1 + Math.abs(m.lifting || 0) * 0.5), audio.currentTime, 0.08); }

// ─── WORLD ───────────────────────────────────────────────────────────────────
function stockUp() { sim.pallets.forEach(p => dress(p)); }
function dress(p) { p.expiry = K.between(12, 320); p.cases = Math.round(p.tall * 60 / 6) * 6; }
function restock(p) { const empty = sim.slots.filter(s => !s.pallet && s !== order?.slot && !sim.beams.some(b => b.loose && b.rack === s.rack && b.bay === s.bay) && far(s, me.body.translation()) > 12 && far(s, helper.at) > 9); const s = K.pick(empty); if (!s || !p.whole) return; p.gone = false; p.body.setEnabled(true); p.body.setTranslation({ x: s.x, y: s.y + 0.004, z: s.z }, true); p.body.setRotation({ x: 0, y: Math.sin(s.turn / 2), z: 0, w: Math.cos(s.turn / 2) }, true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true); p.slot = s; s.pallet = p; dress(p); }
const inZone = (p, z) => { const t = p.body.translation(); return Math.abs(t.x - z.x) < z.w / 2 + 0.1 && Math.abs(t.z - z.z) < z.d / 2 + 0.1; };
const settled = p => { const v = p.body.linvel(), t = p.body.translation(); return t.y < 0.06 && Math.hypot(v.x, v.y, v.z) < 0.08; };
const levelName = l => ['floor', 'first shelf', 'top shelf'][l];

// ─── THE JOBS ────────────────────────────────────────────────────────────────
let order = null, slipNo = 4100;
function newSlip() {
    const free = sim.slots.filter(s => s.pallet && s.pallet.whole && s.pallet !== helper.holding && !helper.plan.some(p => p.grab === s) && !sim.uprights.some(u => u.loose && u.rack === s.rack && Math.abs(u.bay - s.bay) < 2));
    const n = G.by.forklift || 0, wanted = free.filter(s => n < 1 ? s.level === 0 : n < 2 ? s.level === 1 : true), s = K.pick(wanted.length ? wanted : free); if (!s) return null;
    const bay = K.pick(['bay1', 'bay2', 'bay3']); return { no: ++slipNo, slot: s, pallet: s.pallet, bay };
}
const sideOf = s => (L.RACKS[s.rack].face > 0) === !!s.side ? 'left' : 'right';   // as you face the shelf
const locate = s => `${L.slotName(s.rack, s.bay)} ${levelName(s.level)}, ${sideOf(s)}`;
const slipHtml = o => `<dl><dt>Slip</dt><dd>${o.no}</dd><dt>Product</dt><dd>${esc(o.pallet.name)}</dd><dt>From</dt><dd>Aisle ${L.RACKS[o.slot.rack].aisle}, ${L.slotName(o.slot.rack, o.slot.bay)}</dd><dt>Level</dt><dd>${levelName(o.slot.level)}, ${sideOf(o.slot)} side</dd><dt>Weight</dt><dd>${num(o.pallet.mass)} kg</dd><dt>Take to</dt><dd>${L.ZONES[o.bay].name}</dd></dl>`;

const gearFirst = () => !G.gear ? { text: 'Put on your safety gear first: vest, boots and hard hat.', at: { ...L.POINTS.ppe, r: 1 } } : null;
const goTo = (p, text) => far(me.body.translation(), p) < (p.r || 2) && Math.abs(me.body.translation().y - 0.9 - (p.y || 0)) < 1 ? null : { text, at: { ...p, r: 1 } };
const onMachine = (m, text) => me.riding === m ? null : { text: me.riding ? 'Get out of this machine first.' : text, at: { x: m.body.translation().x, z: m.body.translation().z, high: 3.1, r: 1.6 } };

const JOBS = [
    { id: 'forklift', name: 'Forklift driver', what: 'Get a picking slip, fetch the pallet, bring it to the bay.', cv: 'From my freight handling certificate and warehouse work',
      start() { order = newSlip(); if (order) note(`Picking admin: slip ${order.no}. ${order.pallet.name} from aisle ${L.RACKS[order.slot.rack].aisle}.`); },
      slip: () => order ? slipHtml(order) : '<p>No stock can be reached. Start a new shift.</p>',
      guide() {
          if (!order) return null; const m = forklift, p = order.pallet, t = p.body.translation(), g = gearFirst() || onMachine(m, 'Walk to the orange forklift and get on.'); if (g) return g;
          if (!m.belt) return { text: 'Fasten your seat belt.', need: 'belt' }; if (m.fuel <= 0) return { text: 'The gas is finished. Get off and change the cylinder.' }; if (!m.engine) return { text: 'Start the engine.', need: 'engine' }; if (m.brakeOn) return { text: 'Release the parking brake.', need: 'park' };
          if (m.carrying && m.carrying !== p) return { text: `That is not the right pallet. The slip says ${esc(p.name)}, ${locate(order.slot)}.`, box: p };
          const bay = L.ZONES[order.bay], a = m.body.translation();
          if (m.carrying === p) { if (inZone(p, bay)) return { text: 'In the bay. Lower the forks to the floor, then back out.', need: 'down', at: bay }; if (m.lift > 0.5 && !(t.y > 0.6 && far(a, order.slot) < 3.2)) return { text: 'Lower the load to about ankle height before you drive.', need: 'down', at: bay }; if (t.y > 0.6 && far(a, order.slot) < 3.2) return { text: 'Back out slowly until the load is clear of the shelf.', at: { x: L.AISLES.find(q => q.name === L.RACKS[order.slot.rack].aisle).x + L.RACKS[order.slot.rack].face * 0.6, z: order.slot.z } }; return { text: `Drive to ${bay.name}. Sound the horn at the end of the aisle.`, at: bay }; }
          if (inZone(p, bay)) return { text: 'Back out until the forks are clear.', at: bay };
          const aim = { x: t.x, z: t.z, y: t.y, high: 2, r: 0.8 }, height = t.y + 0.07;
          if (far(a, t) > 5) return { text: `Go to aisle ${L.RACKS[order.slot.rack].aisle}. The pallet is on the ${levelName(order.slot.level)}.`, at: { ...aim, high: 4.6 - t.y }, box: p };
          if (Math.abs(m.lift - height) > 0.045 && far(a, t) > 1.75) return { text: m.lift < height ? 'Square up to the pallet and raise the forks to the yellow mark.' : 'Lower the forks to the yellow mark.', need: m.lift < height ? 'up' : 'down', at: aim, box: p, height };
          return { text: far(a, t) > 1.8 ? 'Drive in slowly until the forks are right under the pallet.' : 'Lift until the pallet comes off, then tilt back a little.', need: far(a, t) > 1.8 ? '' : 'up', at: aim, box: p, height };
      },
      tick() { if (!order) return; const p = order.pallet; if (!p.whole) { note('That pallet burst. Clean-up is called, and here is a new slip.', 'bad'); this.start(); return; } if (inZone(p, L.ZONES[order.bay]) && settled(p) && forklift.carrying !== p && !forksUnder(forklift, p)) { finish(`Slip ${order.no} done. ${p.name} is in ${L.ZONES[order.bay].name}.`); if (p.slot) { p.slot.pallet = null; p.slot = null; } this.start(); } } },

    { id: 'admin', name: 'Picking admin', what: 'Choose the right stock for each order and send slips to the driver.', cv: 'From stock and warehouse work at Coca-Cola Beverages',
      start() { G.queue = [0, 1, 2].map(() => adminOrder()); G.sent = 0; }, at: 'admin',
      slip: () => `<p>Orders waiting: <b>${G.queue.length}</b></p><p>Slips with the driver: <b>${G.sent || 0}</b></p><p>First out: the pallet with the earliest use-by date.</p>`,
      guide() { return gearFirst() || goTo(L.POINTS.admin, 'Go to the picking admin desk.') || { text: G.queue.length ? 'Open the desk and make out a slip.' : 'All slips are out. Watch the blue forklift do the work.', at: { x: helper.at.x, z: helper.at.z, high: 3 } }; },
      open: adminDesk },

    { id: 'picker', name: 'Picker', what: 'Read the codes, pick the cases, load the robot.', cv: 'From the picker training tool I built, used by about 40 pickers',
      start() { G.pick = { lines: K.makePickSlip(G.codes), errors: 0 }; }, slip: () => `<p>Find each code on the picking shelf.</p><ul>${G.pick.lines.map(l => `<li class="${l.got >= l.want ? 'ok' : ''}"><span>${l.code}</span><span>${l.got} of ${l.want}</span></li>`).join('')}</ul>`,
      guide() { const g = gearFirst(); if (g) return g; if (me.riding) return { text: 'Get out first. Picking is done on foot.' }; const left = G.pick.lines.filter(l => l.got < l.want); if (left.length) { const t = me.body.translation(), near = Math.abs(t.x - (L.PICK.x - 0.5)) < 1.6 && Math.abs(t.z) < 6; return { text: near ? `Read the codes. Next: ${left.map(l => l.code).join(', ')}.` : 'Go to the picking shelf. Watch for the robot on the blue track.', at: near ? null : { x: L.PICK.x - 0.8, z: 0, r: 1 } }; } const r = robot.body.translation(); return { text: 'Everything is picked. Step near the robot and load it. It stops for you.', at: { x: r.x, z: r.z, high: 1.9, r: 1.3 } }; } },

    { id: 'stock', name: 'Stock controller', what: 'Count what is really there and find out why the system disagrees.', cv: 'From balancing stock against the floor every day in Dynamics 365',
      start() { const s = K.pick(sim.slots.filter(q => q.level === 0 && q.pallet && q.pallet.whole && !helper.plan.some(p => p.grab === q))); G.count = s && { slot: s, pallet: s.pallet, ...K.makeCount(s.pallet.cases) }; G.fefo = false; },
      slip: () => G.fefo ? '<p>Go back to the stock desk and tag the stock that must leave first.</p>' : G.count ? `<dl><dt>Count</dt><dd>${esc(G.count.pallet.name)}</dd><dt>At</dt><dd>Aisle ${L.RACKS[G.count.slot.rack].aisle}, ${L.slotName(G.count.slot.rack, G.count.slot.bay)}</dd><dt>Level</dt><dd>floor, ${sideOf(G.count.slot)} side</dd></dl><p>The system says <b>${G.count.system}</b> cases.</p>` : '<p>No pallets left on the floor level.</p>',
      guide() { const g = gearFirst(); if (g) return g; if (me.riding) return { text: 'Get out first. Counting is done on foot.' }; if (G.fefo) return goTo(L.POINTS.stock, 'Go to the stock control desk.') || { text: 'Open the desk and tag the first stock to move.' }; if (!G.count) return null; const t = G.count.pallet.body.translation(); return { text: `Walk to ${L.slotName(G.count.slot.rack, G.count.slot.bay)} in aisle ${L.RACKS[G.count.slot.rack].aisle} and count the cases. Watch for forklifts.`, at: { x: t.x, z: t.z, high: 2.2, r: 0.8 }, box: G.count.pallet }; }, open: fefoDesk },

    { id: 'lines', name: 'Production planner', what: 'Put six orders on six bottling lines and solve a shortage.', cv: 'From planning six bottling lines a day at Coca-Cola Beverages', at: 'lines',
      start() { G.plan = K.makePlan(); }, slip: () => '<p>Six orders, six lines, eight hours. One cap colour has run out.</p>',
      guide() { return gearFirst() || goTo(L.POINTS.lines, 'Climb the stairs to the planning desks. Hold the rail side and keep away from the open edge.') || { text: 'Open the desk and make the plan.' }; }, open: linesDesk },

    { id: 'supply', name: 'Supply planner', what: 'Work out how many containers each clinic needs.', cv: 'From planning daily supply for about 300 healthcare sites', at: 'supply',
      start() { G.supply = K.makeSupply(); }, slip: () => '<p>Five sites need containers. Send enough, not too many.</p>',
      guide() { return gearFirst() || goTo(L.POINTS.supply, 'Climb the stairs to the supply planning desk.') || { text: 'Open the desk and plan the containers.' }; }, open: supplyDesk },

    { id: 'truck', name: 'Truck driver', what: 'Load, strap down, drive to the clinic and come back.', cv: 'From dispatch and fleet loading work', start() { G.trip = { stage: 'load', next: 1, loaded: 0 }; },
      slip: () => { const n = sim.onDeck(truck).length, s = G.trip.stage; return `<ul>${[['Load pallets', n >= 2 || s !== 'load'], ['Strap them down', truck.straps?.length > 0 || s === 'back'], ['Deliver to the clinic', s === 'back'], ['Bring the truck back', false]].map(([t, ok]) => `<li class="${ok ? 'ok' : ''}"><span>${t}</span><span>${ok ? 'Done' : ''}</span></li>`).join('')}</ul><p>On the truck: ${n}</p>`; },
      guide() {
          const g = gearFirst(); if (g) return g; const T = truck.body.translation(), n = sim.onDeck(truck).length, trip = G.trip;
          if (trip.stage === 'load' && n < 2) return { text: me.riding === forklift ? 'Lift pallets onto the truck from the side, or get off and ask the loader.' : 'Go to the truck in the yard and ask the loader to load it. Or load it yourself with the forklift.', at: { x: T.x, z: T.z, high: 4.4, r: 2.5 } };
          if (trip.stage === 'load' && !truck.straps?.length) return { text: 'Strap the load down before you move.', at: { x: T.x, z: T.z, high: 4.4, r: 2.5 } };
          const m = onMachine(truck, 'Get into the truck.'); if (m) return { ...m, at: { ...m.at, high: 4.4 } }; if (!truck.belt) return { text: 'Fasten your seat belt.', need: 'belt' }; if (!truck.engine) return { text: 'Start the engine.', need: 'engine' };
          const site = L.ZONES.clinic; if (trip.stage === 'load' && far(T, site) < 7 && Math.abs(T.z - site.z) < 3.6) return Math.abs(truck.speed) < 0.3 ? { text: 'You are in the unloading zone. Unload.' } : { text: 'Stop here to unload.', at: site };
          if (trip.stage === 'back' && far(T, { x: 0, z: 35 }) < 13 && trip.next >= L.ROAD.length - 1) return { text: 'Stop and put on the parking brake.', need: 'park', at: { x: 0, z: 35, r: 3 } }; if (truck.brakeOn) return { text: 'Release the parking brake.', need: 'park' };
          const w = L.ROAD[trip.next]; if (w && Math.hypot(T.x - w[0], T.z - w[1]) < 11) trip.next++; const q = L.ROAD[Math.min(trip.next, L.ROAD.length - 1)], to = trip.stage === 'load' && trip.next >= 4 ? site : { x: q[0], z: q[1] };
          return { text: Math.abs(T.x + 46) < 6 && Math.abs(T.z - 98) < 24 ? 'People cross here. Slow down.' : trip.next === 3 && T.z > 72 && T.z < 125 ? 'Roadworks: keep left of the cones.' : `Follow the road to the ${trip.stage === 'load' ? 'clinic' : 'warehouse yard'}. ${Math.round(far(T, to))} m to the next mark.`, at: { x: to.x, z: to.z, r: 3, high: 5 } };
      },
      tick() { if (G.trip.stage === 'back' && G.trip.next >= L.ROAD.length - 1 && far(truck.body.translation(), { x: 0, z: 35 }) < 14 && Math.abs(truck.speed) < 0.2 && truck.brakeOn) { finish(`Trip done. ${G.trip.loaded} pallets delivered.`, 10); this.start(); } } },
];
const jobNow = () => JOBS.find(j => j.id === G.job);
function takeJob(id) { G.job = id; const j = jobNow(); j.start(); $('slip-title').textContent = j.name; closeDialog(); slipText = ''; }
function jobsDialog() { dialog('Choose a job', `<p>Swap at any time. Whatever you do not do, your colleagues carry on with.</p><div class="g-jobs">${JOBS.map(j => `<button data-job="${j.id}" aria-current="${j.id === G.job}"><b>${j.name}</b><span>${j.what}</span><em>${j.cv}</em>${G.by[j.id] ? `<em>Done ${G.by[j.id]}</em>` : ''}</button>`).join('')}</div>`, [], { stay: !G.job }); $('dialog').querySelectorAll('[data-job]').forEach(b => { b.onclick = () => takeJob(b.dataset.job); }); }

// Picking admin
function adminOrder() { const names = [...new Set(sim.slots.filter(s => s.pallet?.whole).map(s => s.pallet.name))], product = K.pick(names); return { product, customer: `Order ${K.between(200, 899)}` }; }
function adminDesk() {
    if (!G.queue.length) { if (helper.plan.length) { note('The driver is still busy. New orders come in soon.'); return; } G.queue = [adminOrder(), adminOrder()]; }
    const o = G.queue[0], choices = sim.slots.filter(s => s.pallet?.whole && s.pallet.name === o.product && !helper.plan.some(p => p.grab === s) && !(G.jobsOut || []).some(q => q.slot === s)).sort((a, b) => a.rack - b.rack || a.bay - b.bay || a.level - b.level); if (!choices.length) { G.queue.shift(); if (G.queue.length) adminDesk(); return; }
    const first = Math.min(...choices.map(s => s.pallet.expiry)), show = K.shuffle(choices.filter(s => s.pallet.expiry !== first)).slice(0, 5).concat(choices.find(s => s.pallet.expiry === first)).sort((a, b) => a.rack - b.rack || a.bay - b.bay);
    dialog('Picking admin desk', `<p><b>${o.customer}</b> needs one pallet of <b>${esc(o.product)}</b>. Choose the pallet that must leave first, and a bay.</p><table><tr><th>Place</th><th>Level</th><th>Use by</th><th>Weight</th></tr>${show.map((s, i) => `<tr><td><label><input type="radio" name="slot" value="${i}">${L.slotName(s.rack, s.bay)}</label></td><td>${levelName(s.level)}</td><td>${K.day(s.pallet.expiry)}</td><td>${num(s.pallet.mass)} kg</td></tr>`).join('')}</table><p><label>Bay&nbsp; <select id="d-bay"><option value="bay1">Bay 1</option><option value="bay2">Bay 2</option><option value="bay3">Bay 3</option></select></label></p>`, [['Send the slip', box => {
        const v = box.querySelector('[name=slot]:checked'); if (!v) return wrong(['Choose a pallet first.']); const s = show[v.value]; if (s.pallet.expiry !== first) return wrong(['There is stock with an earlier use-by date. That must leave first.']);
        (G.jobsOut = G.jobsOut || []).push({ slot: s, bay: box.querySelector('#d-bay').value }); G.queue.shift(); G.sent = (G.sent || 0) + 1; closeDialog(); finish(`Slip sent: ${o.product} from ${L.slotName(s.rack, s.bay)}. The driver has it.`, 3);
    }]]);
}
function runHelper() {
    if (helper.plan.length || G.over) return; const go = (slot, bay, mine) => { helper.plan = sim.fetchPlan(slot, L.ZONES[bay], ok => { if (mine) G.sent--; if (!ok) note('The blue forklift could not get that pallet.'); else if (mine) note(`The blue forklift put the pallet in ${L.ZONES[bay].name}.`, 'good'); }); };
    const next = (G.jobsOut || []).shift(); if (next) { if (next.slot.pallet?.whole) go(next.slot, next.bay, true); else G.sent--; return; }
    if (G.job === 'admin' || G.time < (G.helperNext || 12)) return; G.helperNext = G.time + 35;
    const s = K.pick(sim.slots.filter(q => q.pallet?.whole && q !== order?.slot && q !== G.count?.slot && (G.job !== 'forklift' && G.job !== 'stock' || L.RACKS[q.rack].aisle !== L.RACKS[(G.job === 'stock' ? G.count : order)?.slot.rack ?? 0].aisle) && !sim.uprights.some(u => u.loose && u.rack === q.rack))); if (s) go(s, K.pick(['bay1', 'bay2', 'bay3'].filter(b => b !== order?.bay)), false);
}
function clearBays() {                                              // full bays are loaded and sent while nobody stands there
    for (const k of ['bay1', 'bay2', 'bay3', 'bay4']) { const z = L.ZONES[k], here = sim.pallets.filter(p => !p.gone && p !== order?.pallet && p !== forklift.carrying && p !== ppt.carrying && p !== helper.holding && inZone(p, z) && settled(p)); if (here.length >= (G.job === 'truck' ? 5 : 3) && far(me.body.translation(), z) > 7 && far(helper.at, z) > 8 && far(forklift.body.translation(), z) > 5) { here.forEach(p => sim.take(p)); here.forEach(p => restock(p)); note(`${z.name} was loaded and sent out.`); } }
}
// Stock controller
function countDialog() {
    const c = G.count, full = c.pallet.cases, layers = Math.ceil(full / 6), rows = Array.from({ length: layers }, (_, l) => Array.from({ length: 6 }, (_, i) => l * 6 + i < c.floor));
    dialog(`Count: ${c.pallet.name}`, `<p>The system says <b>${c.system}</b> cases. Each box below is one case. Count what is really here.</p><div class="g-layers">${rows.map((r, i) => `<div><p>Layer ${i + 1}</p><div class="g-stack" style="width:170px" role="img" aria-label="Layer ${i + 1}: ${r.filter(Boolean).length} cases">${r.map(x => `<i class="${x ? '' : 'none'}"></i>`).join('')}</div></div>`).join('')}</div><p><label>Cases on the floor&nbsp; <input type="number" id="d-count" min="0" inputmode="numeric"></label></p><h3>Which record explains any difference?</h3><p>${c.log.map((l, i) => `<label><input type="radio" name="why" value="${i}">${l.text}</label><br>`).join('')}<label><input type="radio" name="why" value="-1">There is no difference</label></p>`, [['Book the count', box => {
        const n = parseInt(box.querySelector('#d-count').value, 10), w = box.querySelector('[name=why]:checked'); if (!Number.isFinite(n) || !w) return wrong(['Type your count and choose a record.']); const notes = K.markCount(c, n, +w.value); if (notes.length) return wrong(notes);
        c.pallet.cases = c.floor; G.fefo = true; closeDialog(); note('Count booked. The system and the floor agree again.', 'good');
    }]]);
}
function fefoDesk() {
    if (!G.fefo) { note('Count a pallet first, then come back here.'); return; }
    const name = K.pick([...new Set(sim.slots.filter(s => s.pallet?.whole).map(s => s.pallet.name))]), list = K.shuffle(sim.slots.filter(s => s.pallet?.whole && s.pallet.name === name)).slice(0, 5), first = Math.min(...list.map(s => s.pallet.expiry));
    dialog('Stock control desk', `<p>Tag the ${esc(name.toLowerCase())} that must leave first. The pallet gets a red tag on the floor.</p><table><tr><th>Place</th><th>Cases</th><th>Use by</th></tr>${list.map((s, i) => `<tr><td><label><input type="radio" name="tag" value="${i}">${L.slotName(s.rack, s.bay)}, ${levelName(s.level)}</label></td><td>${s.pallet.cases}</td><td>${K.day(s.pallet.expiry)}</td></tr>`).join('')}</table>`, [['Tag it red', box => { const v = box.querySelector('[name=tag]:checked'); if (!v) return wrong(['Choose a pallet.']); const p = list[v.value].pallet; if (p.expiry !== first) return wrong(['Another pallet expires sooner. First to expire is first to leave.']); G.tagged.add(p); closeDialog(); finish('Red tag on. Supervisors can see what to move first.'); jobNow().start(); }]]);
}
// Planners
function linesDesk() {
    const p = G.plan, s = p.short, o = p.orders[s.order];
    dialog('Production planning desk', `<p>Give every order a line that can run its pack size and finish within ${p.hours} hours.</p><table><tr><th>Line</th><th>Can run</th><th>Cases an hour</th></tr>${p.lines.map(l => `<tr><td>${l.name}</td><td>${l.runs.join(' or ')}</td><td>${num(l.rate)}</td></tr>`).join('')}</table><table><tr><th>Order</th><th>Cases</th><th>Line</th></tr>${p.orders.map((q, i) => `<tr><td>${i + 1}. ${q.size}</td><td>${num(q.cases)}</td><td><select data-o="${i}" aria-label="Line for order ${i + 1}"><option value="">Choose</option>${p.lines.map((l, k) => `<option value="${k}">${l.name}</option>`).join('')}</select></td></tr>`).join('')}</table><h3>Shortage</h3><p>The red caps for order ${s.order + 1} have run out. It needs ${num(o.cases)} caps with a ${s.neck} neck. Choose a replacement.</p><p>${s.caps.map((c, i) => `<label><input type="radio" name="cap" value="${i}">${c.name}, ${c.neck}, ${num(c.stock)} in stock</label><br>`).join('')}</p>`, [['Release the plan', box => { const chosen = [...box.querySelectorAll('[data-o]')].map(q => q.value === '' ? -1 : +q.value), c = box.querySelector('[name=cap]:checked'), bad = K.markPlan(p, chosen, c ? +c.value : -1); if (bad.length) return wrong(bad); closeDialog(); finish('The plan is released. All six lines can run.'); jobNow().start(); }]]);
}
function supplyDesk() {
    const p = G.supply;
    dialog('Supply planning desk', `<p>The next delivery is in ${p.days} days. Keep ${p.spare} days spare. How many containers does each site need now?</p><table><tr><th>Site</th><th>Uses a day</th><th>Has now</th><th>Send</th></tr>${p.sites.map((s, i) => `<tr><td>${s.name}</td><td>${s.daily}</td><td>${s.hand}</td><td><input type="number" min="0" inputmode="numeric" data-s="${i}" aria-label="Containers for ${s.name}"></td></tr>`).join('')}</table>`, [['Capture the orders', box => { const bad = K.markSupply(p, [...box.querySelectorAll('[data-s]')].map(q => parseInt(q.value, 10))); if (bad.length) return wrong(bad); closeDialog(); finish('Orders captured. No site runs out.'); jobNow().start(); }]]);
}
// Before the first drive
function checkDialog(m) {
    const c = K.makeCheck();
    dialog('Check it before you drive', `<p>Walk around the ${m.type === 'forklift' ? 'forklift' : 'machine'}. Tick anything that is not right.</p><table>${c.rows.map((r, i) => `<tr><td><label><input type="checkbox" value="${i}">${r.name}</label></td><td>${r.seen}</td></tr>`).join('')}</table>`, [['Finish the check', box => {
        const r = K.markCheck(c, [...box.querySelectorAll('input:checked')].map(q => +q.value)); if (r.wrong) return wrong(['Something you ticked is fine. Read each line again.']); G.checked.add(m); closeDialog();
        if (r.missed) { unsafe('check', 10, `You missed a fault: ${c.rows[c.fault].name.toLowerCase()}. The mechanic caught it.`); } else note(r.found ? 'Good catch. The mechanic fixed it before anyone got hurt.' : 'All good. The forklift is safe to use.', 'good'); board(m);
    }], ['Skip the check', () => { closeDialog(); G.checked.add(m); if (c.fault === 4) { m.badBrake = true; } unsafe('check', 10, 'You drove without checking the machine.'); board(m); }]]);
}
function board(m) { sim.ride(me, m); m.belt = false; m.brakeOn = true; G.camera = 0; G.look = 0; G.pitch = m.type === 'truck' ? 0.3 : 0.42; G.indicator = 0; buildPanel(m); }
function leave() {
    const m = me.riding; if (!m) return; if (Math.abs(m.speed) > 0.4) return note('Stop before you get out.'); const bad = []; if (m.lift > 0.3) bad.push('forks up'); if (m.engine) bad.push('engine on'); if (!m.brakeOn) bad.push('parking brake off');
    if (!sim.stepOff(me)) return note('There is no room to get out here.'); if (bad.length) unsafe('park', 4, `You left the machine with ${bad.join(', ')}.`, 5); m.belt = false; m.brakeOn = true; G.yaw = headingOf(m.body.rotation()); G.pitch = 0.2; $('panel').hidden = true; me.turn = G.yaw + Math.PI;
}
const forksUnder = (m, p) => { const f = sim.inFrame(m, p.body.translation()); return Math.abs(f.x) < 0.7 && f.z > -2.45 && f.z < 0 && m.lift < 0.2; };

// What the E key does right now
function action() {
    if (G.over) return null; const t = me.body.translation(), here = p => far(t, p) < (p.r || 2) && Math.abs(t.y - 0.9 - (p.y || 0)) < 1;
    if (me.riding) { const m = me.riding; if (m === truck && G.job === 'truck' && G.trip.stage === 'load' && far(truck.body.translation(), L.ZONES.clinic) < 8 && Math.abs(truck.speed) < 0.3) return ['Unload here', () => { const list = sim.onDeck(truck); sim.unstrap(truck); list.forEach(p => sim.take(p)); const lost = Math.max(0, (G.trip.loaded || list.length) - list.length); if (lost) unsafe('lost', 10 * lost, `${lost} ${lost === 1 ? 'pallet' : 'pallets'} fell off on the way.`); G.trip.loaded = list.length; G.trip.stage = 'back'; list.forEach(p => restock(p)); note(`${list.length} pallets delivered. Drive on round the block and back.`, 'good'); }]; return ['Get out', leave]; }
    if (me.state !== 'up') return null;
    if (here(L.POINTS.ppe) && !G.gear) return ['Put on safety gear', () => { G.gear = me.gear = true; note('Vest, boots and hard hat on.', 'good'); }];
    const j = jobNow();
    if (G.job === 'picker' && G.pick.lines.some(l => l.got < l.want) && Math.abs(t.x - L.PICK.x) < 1.7 && t.x < L.PICK.x) { const i = Math.round((t.z - L.PICK.z0) / L.PICK.step); if (i >= 0 && i < L.PICK.count) return [`Pick from ${G.codes[i]}`, () => { const l = G.pick.lines.find(q => q.place === i); if (l && l.got < l.want) { l.got++; sound('tick'); if (l.got === l.want) note(`${l.code} is complete.`, 'good'); } else { G.pick.errors++; note(l ? 'You already have enough of that one.' : `${G.codes[i]} is not on your slip.`, 'bad'); } }]; }
    if (G.job === 'picker' && G.pick.lines.every(l => l.got >= l.want) && far(t, robot.body.translation()) < 2.3) return ['Load the robot', () => { robot.loaded = true; setTimeout(() => { robot.loaded = false; }, 45000); finish(G.pick.errors ? `Order picked, with ${G.pick.errors} wrong tries.` : 'Order picked with no mistakes.', G.pick.errors ? 3 : 8); j.start(); }];
    if (G.job === 'stock' && G.count && !G.fefo && far(t, G.count.pallet.body.translation()) < 2.1) return ['Count this pallet', countDialog];
    for (const [m, p, what, long] of [[forklift, L.POINTS.gas, 'Change the gas cylinder', 7], [ppt, L.POINTS.charger, 'Charge the battery', 6], [truck, L.POINTS.diesel, 'Fill up with diesel', 12]]) if (m.fuel < 0.95 && far(m.body.translation(), p) < p.r + 2 && far(t, m.body.translation()) < long) { if (m.engine) return ['Switch the engine off first', () => { m.engine = false; }]; return [what, () => { m.fuel = 1; note('Full again.', 'good'); }]; }
    if (forklift.fuel <= 0 && far(t, forklift.body.translation()) < 3) return ['Ask a colleague to bring gas', () => { forklift.fuel = 0.5; unsafe('gas', 4, 'You ran out of gas in the middle of the floor.', 0); }];
    for (const m of [truck, forklift, ppt]) { const d = far(t, m === truck ? sim.inWorld(m, { x: -1.9, y: 0, z: -3.3 }) : m.body.translation()); if (m === truck && G.job === 'truck' && G.trip.stage === 'load' && far(t, m.body.translation()) < 6.5) { const n = sim.onDeck(truck).length; if (n < 2 && Math.abs(m.speed) < 0.1 && far(m.body.translation(), { x: 0, z: 35 }) < 20) return ['Ask the loader to load', loadTruck]; if (!m.straps?.length) return ['Strap the load down', () => { const s = sim.strap(truck); G.trip.loaded = s.length; note(`${s.length} pallets strapped.`, 'good'); }]; } if (d < (m === truck ? 2.6 : 2.4)) return [`Get on the ${m === truck ? 'truck' : m === ppt ? 'pallet truck' : 'forklift'}`, () => { if (!G.gear) return unsafe('gear', 5, 'No safety gear, no machine. Collect it at the door.', 3); if (m === forklift && !G.checked.has(m)) return checkDialog(m); board(m); }]; }
    if (here(L.POINTS.board)) return ['See the jobs', jobsDialog];
    for (const id of ['admin', 'stock', 'lines', 'supply']) if (here(L.POINTS[id])) return [G.job === id ? 'Use this desk' : `Work as ${JOBS.find(q => q.id === id).name.toLowerCase()}`, () => { if (G.job !== id) takeJob(id); else jobNow().open(); }];
    return null;
}
function loadTruck() {
    const ready = sim.pallets.filter(p => !p.gone && p.whole && p !== order?.pallet && p !== helper.holding && !helper.plan.some(q => q.grab === p.slot) && p !== forklift.carrying && p !== ppt.carrying && !sim.onDeck(truck).includes(p)).sort((a, b) => a.mass - b.mass).slice(0, 4 - sim.onDeck(truck).length), taken = sim.onDeck(truck).map(p => sim.inFrame(truck, p.body.translation()).z);
    ready.forEach(p => { const z = [-1.35, 0, 1.35, 2.7].find(q => !taken.some(k => Math.abs(k - q) < 1.1)); if (z === undefined) return; taken.push(z); const at = sim.inWorld(truck, { x: 0, y: 1.215, z }); if (p.slot) { p.slot.pallet = null; p.slot = null; } p.body.setTranslation(at, true); p.body.setRotation(truck.body.rotation(), true); p.body.setLinvel({ x: 0, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }); note('Four pallets loaded. They are not tied down yet.');
}

// ─── RULES WATCHED WHILE YOU MOVE ────────────────────────────────────────────
function watch() {
    const m = me.riding, t = me.body.translation();
    if (!G.gear && !m && t.z < 16 && t.z > -26 && Math.abs(t.x) < 21) unsafe('gear', 5, 'You are on the floor without safety gear.', 25);
    if (!m) return; const v = Math.abs(m.speed), a = m.body.translation(), inside = Math.abs(a.x) < 21 && a.z < 26;
    if (m.spec.fast > 3 && !m.belt && v > 0.6) unsafe('belt', 5, 'No seat belt.', 20);
    if (m === forklift && m.lift > 0.7 && v > 1.3) unsafe('high', 5, 'You drove with the forks up. Keep them at ankle height.');
    if (inside && kmh(m.speed) > 13) unsafe('fast', 3, 'Too fast. The floor limit is 12 km/h.');
    if (m === truck && Math.abs(a.x + 46) < 6 && Math.abs(a.z - 98) < 10 && kmh(m.speed) > 30) unsafe('cross', 5, 'Too fast at the crossing.');
    if (v > 1.4) for (const p of sim.people) if (p !== me && p.state === 'up' && !p.away) { const f = sim.inFrame(m, p.body.translation()), d = Math.hypot(f.x, f.z); if (d < (m === truck ? 5 : 3) && Math.sign(-f.z) === Math.sign(m.speed) && Math.abs(f.x) < 1.6) unsafe('near', 5, 'Near miss: a person was right in front of you.', 9); }
    const under = m === forklift && m.lift > 1.2 && sim.people.some(p => p !== me && p.state === 'up' && !p.away && (f => Math.abs(f.x) < 0.7 && f.z < -1 && f.z > -2.2)(sim.inFrame(m, p.body.translation()))); if (under) unsafe('under', 10, 'Someone is standing under raised forks.');
    for (const [k, line] of [[0.25, 'is getting low. Plan a stop.'], [0.1, 'is nearly finished. Refill now.']]) if (m.fuel < k && !(m.warned <= k)) { m.warned = k; note(`${m === forklift ? 'Gas' : m === ppt ? 'Battery' : 'Diesel'} ${line}`, 'bad'); sound('beep'); } if (m.fuel > 0.5) m.warned = 1;
}
function react() {
    for (const h of sim.happened.splice(0)) {
        const mine = h.machine && h.machine === me.riding;
        if (h.type === 'crash') { sound(h.hard > 0.8 ? 'crash' : 'thud'); view.dent(h.machine, h.at, h.hurt); if (mine) { G.jolt = Math.min(1, h.hard * 0.4); unsafe('crash', clamp(Math.round(h.hard * 4), 2, 15), h.into === 'rack' ? 'You hit the racking.' : h.into === 'machine' ? 'You hit another machine.' : 'You crashed.', 1.5); } }
        if (h.type === 'rackHit' && h.hard > 1) sound('thud');
        if (h.type === 'collapse') { sound('crash'); unsafe('collapse', 20, 'Part of the racking came down.', 6); }
        if (h.type === 'strain') { unsafe('strain', 5, 'That shelf is overloaded and starting to bend.'); }
        if (h.type === 'burst') { sound('thud'); if (G.time > 3) unsafe('burst', 6, 'Stock was damaged.', 4); }
        if (h.type === 'broken') note('This machine is badly damaged and can only crawl.', 'bad');
        if (h.type === 'empty' && mine) { note(`${h.machine === forklift ? 'The gas is finished.' : h.machine === ppt ? 'The battery is flat.' : 'The diesel is finished.'} The engine has stopped.`, 'bad'); }
        if (h.type === 'stumble' && h.person === me) unsafe('stumble', 5, 'You jumped down. Use the steps.');
        if (h.type === 'robotBroken') { unsafe('robot', 10, 'The robot is damaged.'); const r = h.robot; setTimeout(() => { r.hurt = 0; r.state = 'moving'; r.at = 1; r.body.setTranslation({ x: 7, y: 0.21, z: -8 }, true); r.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); }, 30000); }
        if (h.type === 'tipped' && h.machine) { sound('crash'); if (mine) { if (h.machine.belt) { unsafe('tip', 30, 'You tipped the machine over. The belt held you in the seat.', 0); setTimeout(() => { sim.recover(h.machine); view.repair(h.machine); h.machine.damage = 0; h.machine.broken = false; h.machine.engine = false; h.machine.brakeOn = true; note('The machine was picked up, repaired and parked.'); }, 4000); } else gameOver('Crushed', 'The machine tipped over and you were not wearing the seat belt.', 'Wear the belt, carry loads low, and slow down before you turn. If it tips, stay in the seat and hold on.'); } }
        if (h.type === 'injured') {
            const p = h.person, w = h.why || {};
            if (p === me) { if (w.fall) gameOver('You fell', `You fell ${w.fall.toFixed(1)} metres to the floor.`, 'Stay well back from open edges, and use the stairs.'); else if (w.machine) gameOver('Struck by a machine', `You were hit at ${Math.round(kmh(w.fast))} km/h.`, 'Use the green walkways, stop at crossings and make eye contact with drivers.'); else gameOver('Struck by falling stock', 'Stock fell on you.', 'Never stand next to a load that is being moved, or under a damaged rack.'); }
            else { unsafe('injury', 40, `${p.name} is injured. First aid is on the way.`, 0); setTimeout(() => { p.away = true; p.body.setEnabled(false); note(`${p.name} is with the medic.`); }, 12000); setTimeout(() => { p.body.setEnabled(true); sim.getUp(p); p.away = false; p.at = 1; note(`${p.name} is back at work.`, 'good'); }, 75000); }
        }
    }
}

// ─── CONTROLS ────────────────────────────────────────────────────────────────
const CONTROLS = {
    engine: ['I', 'Engine', m => { if (m.engine) m.engine = false; else if (m.fuel <= 0) note('It will not start. There is no fuel.', 'bad'); else { m.engine = true; sound('thud'); } }, m => m.engine],
    belt: ['B', 'Seat belt', m => { m.belt = !m.belt; sound('tick'); }, m => m.belt],
    park: ['P', 'Parking brake', m => { m.brakeOn = !m.brakeOn; sound('tick'); }, m => m.brakeOn],
    horn: ['H', 'Horn', m => { sound('horn'); const t = m.body.translation(); sim.people.forEach(p => { if (p !== me && far(p.body.translation(), t) < 9) p.pause = Math.max(p.pause, 3); }); }],
    up: ['R', 'Lift', null, m => m.input.lift > 0], down: ['F', 'Lower', null, m => m.input.lift < 0], tiltback: ['T', 'Tilt back', null, m => m.input.tilt > 0], tiltout: ['G', 'Tilt out', null, m => m.input.tilt < 0],
    left: ['Z', 'Signal left', () => { G.indicator = G.indicator === -1 ? 0 : -1; }, () => G.indicator === -1], right: ['X', 'Signal right', () => { G.indicator = G.indicator === 1 ? 0 : 1; }, () => G.indicator === 1], lights: ['L', 'Lights', () => { G.lit = !G.lit; }, () => G.lit],
    shiftl: ['N', 'Forks left', null], shiftr: ['M', 'Forks right', null], view: ['V', 'Change view', () => { G.camera = (G.camera + 1) % (me.riding.spec.forks ? 3 : 2); G.look = 0; }], assist: ['K', 'Line-up help', () => { G.assist = !G.assist; note(G.assist ? 'Line-up help is on. It squares you up near the pallet.' : 'Line-up help is off. You are on your own.'); }, () => G.assist], brake: ['Space', 'Brake', null, m => m.input.brake > 0],
};
const PANELS = { forklift: ['engine', 'belt', 'park', 'horn', 'lights', 'view', 'up', 'tiltback', 'shiftl', 'left', 'assist', 'brake', 'down', 'tiltout', 'shiftr', 'right'], ppt: ['engine', 'park', 'horn', 'lights', 'view', 'brake', 'up', 'down', 'left', 'right', 'assist'], truck: ['engine', 'belt', 'park', 'horn', 'lights', 'view', 'left', 'right', 'brake'] };
let buttons = {}, dials = {};
function buildPanel(m) {
    const f = m.spec.forks, tall = f && m.type === 'forklift', marks = tall ? L.LEVELS.map((y, i) => `<s data-level="${i}" style="bottom:${(y + 0.02) / 4 * 100}%"></s>`).join('') : '';
    $('panel').dataset.type = m.type; $('panel').innerHTML = `<div class="g-dials"><div>Speed <b data-d="speed"></b></div><div>${m === forklift ? 'Gas' : m === ppt ? 'Battery' : 'Diesel'} <b data-d="fuel"></b></div><i><u data-d="fuelbar"></u></i>${f ? '<div>On the forks <b data-d="load"></b></div>' : ''}<div>Tipping risk <b data-d="risk"></b></div><i><u data-d="riskbar"></u></i><div>Condition <b data-d="health"></b></div></div>${tall ? `<div class="g-mast" role="img" aria-label="Fork height">${marks}<u data-d="mast"></u><em style="top:3px" data-d="lift"></em></div>` : ''}<div class="g-keys">${PANELS[m.type].map(k => `<button data-k="${k}"><kbd>${CONTROLS[k][0]}</kbd>${CONTROLS[k][1]}</button>`).join('')}</div>`;
    buttons = {}; dials = {}; $('panel').querySelectorAll('[data-k]').forEach(b => { buttons[b.dataset.k] = b; const c = CONTROLS[b.dataset.k]; if (c[2]) b.onclick = () => { c[2](me.riding); b.blur(); }; else { const off = () => { delete held[b.dataset.k]; }; b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held[b.dataset.k] = 1; }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = off; b.onkeydown = e => { if (e.key === 'Enter') held[b.dataset.k] = 1; }; b.onkeyup = b.onblur = off; } b.oncontextmenu = e => e.preventDefault(); });
    $('panel').querySelectorAll('[data-d]').forEach(d => { dials[d.dataset.d] = d; }); $('panel').hidden = false;
}
// Finds the pallet you are driving at, for the line-up help
function lineUp(m) {
    m.assist = null; if (!G.assist || !m.spec.forks) return;
    if (m.carrying) { if (G.lineUp && far(m.body.translation(), G.lineUp) < 3) m.assist = G.lineUp; return; }
    const a = m.body.translation(), h = headingOf(m.body.rotation()); let best = null;
    for (const p of sim.pallets) {
        if (p.gone || p === helper.holding) continue; const t = p.body.translation(), d = far(a, t), mine = G.job === 'forklift' && p === order?.pallet; if (d > 3.7 || !mine && Math.abs(t.y + 0.07 - m.lift) > 0.45) continue;
        const f = sim.inFrame(m, t); if (f.z > -1.2 || Math.abs(f.x) > 1) continue;
        const pt = headingOf(p.body.rotation()), turn = Math.cos(pt - h) > 0 ? pt : pt + Math.PI, score = d + Math.abs(f.x) - (mine ? 2 : 0); if (!best || score < best.score) best = { score, x: t.x, z: t.z, turn };
    }
    m.assist = G.lineUp = best;
}
const down = (...k) => k.some(q => keys.has(q)) ? 1 : 0;
function drive(dt) {
    const m = me.riding, w = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - stick.y, a = down('KeyA', 'ArrowLeft') - down('KeyD', 'ArrowRight') - stick.x, slow = down('ShiftLeft', 'ShiftRight') ? 0.35 : 1;
    if (m) {
        const lift = (down('KeyR') || held.up ? 1 : 0) - (down('KeyF') || held.down ? 1 : 0), tilt = (down('KeyT') || held.tiltback ? 1 : 0) - (down('KeyG') || held.tiltout ? 1 : 0), side = (down('KeyM') || held.shiftr ? 1 : 0) - (down('KeyN') || held.shiftl ? 1 : 0);
        let go = Math.abs(w) < 0.12 ? 0 : clamp(w, -1, 1) * slow; const inching = m.spec.forks && order && G.job === 'forklift' && far(m.body.translation(), order.pallet.body.translation()) < 3.6 && !m.carrying; if (inching) go = clamp(go, -0.35, 0.35);
        lineUp(m);
        m.shiftGoal = clamp((m.shiftGoal || 0) + side * dt * 0.12, -0.14, 0.14); const b = down('Space') || held.brake ? 1 : 0;
        m.input = { go: b ? 0 : go, steer: Math.abs(a) < 0.1 ? 0 : clamp(a, -1, 1), brake: b * (m.badBrake ? 0.35 : 1), lift, tilt, shift: m.shiftGoal };
        if (go && m.brakeOn && m.engine && G.time - (G.toldPark || -9) > 6) { G.toldPark = G.time; note('The parking brake is on. Press P.'); } if (go && !m.engine && G.time - (G.toldKey || -9) > 6) { G.toldKey = G.time; note('The engine is off. Press I.'); }
        if (m.speed < -0.3 && G.time > beeper) { beeper = G.time + 0.9; sound('beep'); }
        return;
    }
    if (me.state !== 'up') { me.moving = 0; return; }
    const n = Math.hypot(w, a), v = n > 0.12 ? Math.min(1, n) * (slow < 1 ? 1 : 2.3) : 0; me.moving = v; me.goal = null;
    if (v) { const s = Math.sin(G.yaw), c = Math.cos(G.yaw), dx = (-s * w - c * a) / n, dz = (-c * w + s * a) / n; me.turn = Math.atan2(dx, dz); me.goal = [dx * v * STEP, dz * v * STEP]; } else me.goal = [0, 0];
}
addEventListener('keydown', e => { if (e.key === 'Escape' && shut) { e.preventDefault(); shut(); return; } if (G.paused || e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code); if (e.code === 'KeyE') { const a = action(); if (a) a[1](); return; } if (e.code === 'KeyJ') return jobsDialog(); if (me.riding) for (const k of PANELS[me.riding.type]) { const c = CONTROLS[k]; if (c[2] && e.code === `Key${c[0]}`) c[2](me.riding); } });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
{ let drag = null; const s = $('stage'); s.onpointerdown = e => { drag = [e.clientX, e.clientY, 0]; s.setPointerCapture(e.pointerId); }; s.onpointermove = e => { if (!drag) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag[2] += Math.abs(dx) + Math.abs(dy); drag[0] = e.clientX; drag[1] = e.clientY; if (me?.riding) G.look -= dx * 0.005; else G.yaw -= dx * 0.005; G.pitch = clamp(G.pitch + dy * 0.004, -0.35, 1.2); }; s.onpointerup = s.onpointercancel = e => { if (drag && drag[2] < 7 && G.on && !G.paused && e.type === 'pointerup') clicked(e); drag = null; }; }
function clicked(e) {                                              // click a machine: get on if you are next to it, otherwise it shows you the way
    const { THREE, camera, scene } = view, r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); let best = null;
    for (const m of [forklift, ppt, truck]) { const t = m.body.translation(), d = r.ray.distanceToPoint(new THREE.Vector3(t.x, 1.1, t.z)); if (d < (m === truck ? 2.6 : 1.3) && (!best || d < best[1])) best = [m, d]; }
    if (!best || me.riding) return; const a = action(); if (a && /^Get on/.test(a[0]) && far(me.body.translation(), best[0].body.translation()) < 6) a[1](); else { G.point = { m: best[0], until: G.time + 25 }; note(`${best[0].spec.name}. Walk up to it and press E to get on.`); }
}
{ const s = $('stick'), k = s.firstElementChild; let id = null; const move = e => { const r = s.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const n = Math.max(1, Math.hypot(x, y)); stick.x = x / n; stick.y = y / n; k.style.transform = `translate(${stick.x * R * 0.6}px,${stick.y * R * 0.6}px)`; }; s.onpointerdown = e => { e.preventDefault(); id = e.pointerId; s.setPointerCapture(id); move(e); }; s.onpointermove = e => { if (e.pointerId === id) move(e); }; s.onpointerup = s.onpointercancel = () => { id = null; stick.x = stick.y = 0; k.style.transform = ''; }; }
$('act').onclick = () => { const a = action(); if (a) a[1](); $('act').blur(); }; $('b-jobs').onclick = jobsDialog; $('b-sound').onclick = e => { G.sound = !G.sound; e.currentTarget.setAttribute('aria-pressed', G.sound); };
$('b-help').onclick = () => dialog('Controls and rules', `<h3>On foot</h3><p>${touch ? 'Use the round stick to walk and drag the picture to look around. The yellow button does whatever is next to you.' : 'W A S D or the arrow keys to walk, drag with the mouse to look, E to use what is next to you, J for the jobs. Hold Shift to go slowly.'}</p><h3>In a machine</h3><p>${touch ? 'The stick drives and steers. Everything else is on the panel.' : `W and S drive, A and D steer, Space brakes.</p><table>${Object.values(CONTROLS).filter(c => c[1] !== 'Brake').map(c => `<tr><td><b>${c[0]}</b></td><td>${c[1]}</td></tr>`).join('')}</table><p>`}</p><p>A forklift steers with its back wheels, so the tail swings out.</p><h3>Rules on this floor</h3><ul><li>Safety gear before you cross the green line.</li><li>Check the forklift before the first drive. Belt on.</li><li>Forks at ankle height when you drive. 12 km/h at most.</li><li>Horn at the end of an aisle. People go first.</li><li>Up to 2,000 kg on the forks. Higher loads tip sooner.</li><li>Forks down, engine off, brake on when you leave.</li><li>Stay away from the open edge upstairs. A fall ends the shift.</li></ul>`, [['Back to work', closeDialog]]);

// ─── SCREEN ──────────────────────────────────────────────────────────────────
const map = $('map').getContext('2d'); let slipText = '', guideText = '', guide = null, actText = '';
function drawMap() {
    const g = map, W = 440, H = 560, t = (me.riding || me).body.translation(), out = Math.abs(t.x) > 22 || t.z > 28; g.fillStyle = '#0a1f27'; g.fillRect(0, 0, W, H);
    const s = out ? 3.55 : 9.6, ox = W / 2, oz = out ? 20 : H / 2 + 4, z0 = out ? 8 : 0, X = x => ox + x * s, Z = z => oz + (z - z0) * s;
    if (out) { g.strokeStyle = '#4e6a72'; g.lineWidth = 26; g.lineJoin = 'round'; g.beginPath(); L.ROAD.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); g.stroke(); g.fillStyle = '#36525a'; g.fillRect(X(-30), Z(27), 60 * s, 22 * s); g.fillStyle = '#2d5f6c'; g.fillRect(X(-21), Z(9), 42 * s, 17 * s); g.fillStyle = '#7fd8c0'; g.fillRect(X(-15), Z(152), 14 * s, 8 * s); g.font = '700 22px "Space Grotesk", Arial'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('Warehouse', X(0), Z(20)); g.fillText('Clinic', X(-8), Z(170) - 12); }
    else {
        g.fillStyle = '#1b3d48'; g.fillRect(X(-21), Z(-26), 42 * s, 52 * s); const goal = G.job === 'forklift' && order ? L.RACKS[order.slot.rack].aisle : G.job === 'stock' && G.count && !G.fefo ? L.RACKS[G.count.slot.rack].aisle : '';
        L.AISLES.forEach(a => { g.fillStyle = a.name === goal ? 'rgba(255,181,46,.32)' : 'rgba(255,255,255,.05)'; g.fillRect(X(a.x - 2.3), Z(-22), 4.6 * s, 17 * s); g.fillStyle = a.name === goal ? '#ffd27a' : '#cfe0e2'; g.font = '700 34px "Space Grotesk", Arial'; g.textAlign = 'center'; g.fillText(a.name, X(a.x), Z(-12)); });
        g.fillStyle = '#4f86a8'; L.RACKS.forEach(r => g.fillRect(X(r.x - 0.5), Z(-22), s, 16.8 * s)); g.strokeStyle = '#3aa3e0'; g.lineWidth = 2; g.strokeRect(X(7), Z(-8), 7.4 * s, 16 * s); g.fillStyle = '#8ca9b0'; g.fillRect(X(11.2), Z(-5), 7, 10 * s); g.fillStyle = 'rgba(243,234,217,.24)'; const D = L.DECK; g.fillRect(X(D.x0), Z(D.z0), (D.x1 - D.x0) * s, (D.stairs.z1 - D.z0) * s); g.font = '700 17px "Space Grotesk", Arial'; g.fillStyle = '#f3ead9'; g.fillText('Plan', X(18.7), Z(-6)); g.fillText('Up', X(19.4), Z(6)); g.fillText('Gas', X(-19), Z(14.7));
        for (const k of ['bay1', 'bay2', 'bay3', 'bay4']) { const z = L.ZONES[k]; g.strokeStyle = G.job === 'forklift' && order?.bay === k ? '#ffb52e' : '#dfe8e6'; g.lineWidth = 3; g.strokeRect(X(z.x - z.w / 2), Z(z.z - z.d / 2), z.w * s, z.d * s); g.fillStyle = g.strokeStyle; g.fillText(k.slice(3), X(z.x), Z(z.z) + 7); }
        g.fillStyle = '#0a1f27'; L.DOORS.forEach(d => g.fillRect(X(d - 2.7), Z(26) - 4, 5.4 * s, 8));
    }
    const dot = (p, c, r) => { g.fillStyle = c; g.beginPath(); g.arc(X(p.x), Z(p.z), r, 0, 7); g.fill(); }; sim.people.forEach(p => p !== me && !p.away && dot(p.body.translation(), p.state === 'down' ? '#ff5a3c' : '#9fe0c4', 6)); dot(robot.body.translation(), '#3aa3e0', 8); dot(helper.at, '#6ea2ff', 9); [forklift, ppt, truck].forEach(m => m !== me.riding && dot(m.body.translation(), '#f0a030', 9));
    if (guide?.at) { const p = 9 + Math.sin(G.time * 5) * 4; g.strokeStyle = '#ffb52e'; g.lineWidth = 5; g.beginPath(); g.arc(X(guide.at.x), Z(guide.at.z), p + 6, 0, 7); g.stroke(); g.setLineDash([7, 8]); g.lineWidth = 3; g.beginPath(); g.moveTo(X(t.x), Z(t.z)); g.lineTo(X(guide.at.x), Z(guide.at.z)); g.stroke(); g.setLineDash([]); }
    const h = me.riding ? headingOf(me.riding.body.rotation()) : me.turn + Math.PI; g.save(); g.translate(X(t.x), Z(t.z)); g.rotate(-h); g.fillStyle = '#fff'; g.strokeStyle = '#10262e'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 12); g.lineTo(0, 6); g.lineTo(-12, 12); g.closePath(); g.fill(); g.stroke(); g.restore();
}
const set = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
let calmRisk = 0;
function screen(frame) {
    const j = jobNow(), m = me.riding; guide = j && !G.over ? j.guide() : null; if (G.point && G.time < G.point.until && !m) { const t = G.point.m.body.translation(); guide = { ...(guide || {}), text: `Walk to the ${G.point.m.spec.name.toLowerCase()}.`, at: { x: t.x, z: t.z, high: 3.2, r: 1.6 } }; if (far(me.body.translation(), t) < 2) G.point = null; } else G.point = null;
    const text = guide?.text || ''; if (text !== guideText) { guideText = text; $('guide').innerHTML = text; } if (m) { const r = sim.lean(m).risk; calmRisk += (r - calmRisk) * 0.12; }
    if (frame % 6) return; const a = action(), label = a ? a[0] : ''; if (label !== actText) { actText = label; $('act').hidden = !label; $('act').innerHTML = label ? `<kbd>E</kbd>${esc(label)}` : ''; } document.body.classList.toggle('on-foot', !m);
    const s = j ? j.slip() : ''; if (s !== slipText) { slipText = s; $('slip-body').innerHTML = s; } set($('safety'), String(Math.round(G.safety))); $('safety-bar').style.width = `${G.safety}%`; $('safety-bar').style.background = G.safety > 60 ? '#6fd3a3' : G.safety > 30 ? '#ffb52e' : '#ff7a55'; set($('done'), String(G.done)); set($('clock'), clock(G.time)); set($('map-note'), G.job === 'forklift' && order ? `Aisle ${L.RACKS[order.slot.rack].aisle}, then ${L.ZONES[order.bay].name}` : j ? j.name : ''); drawMap();
    if (!m || !dials.speed) return; set(dials.speed, `${Math.round(kmh(m.speed))} km/h`); set(dials.fuel, `${Math.ceil(m.fuel * 100)}%`); dials.fuelbar.style.width = `${m.fuel * 100}%`; dials.fuelbar.className = m.fuel < 0.25 ? 'low' : ''; set(dials.risk, calmRisk > 0.85 ? 'High' : calmRisk > 0.6 ? 'Careful' : 'Low'); dials.riskbar.style.width = `${calmRisk * 100}%`; dials.riskbar.className = calmRisk > 0.7 ? 'low' : ''; set(dials.health, m.damage > 60 ? 'Bad' : m.damage > 15 ? 'Damaged' : m.damage > 1 ? 'Scratched' : 'Good'); if (dials.load) set(dials.load, m.tooHeavy ? 'Too heavy' : m.carrying ? `${num(m.carrying.mass)} kg` : 'Empty');
    if (dials.mast) { dials.mast.style.bottom = `${m.lift / 4 * 100}%`; set(dials.lift, `${m.lift.toFixed(1)} m`); $('panel').querySelectorAll('[data-level]').forEach(q => q.classList.toggle('goal', G.job === 'forklift' && !!order && !m.carrying && +q.dataset.level === order.slot.level)); }
    for (const k in buttons) { const c = CONTROLS[k]; if (c[3]) { const on = !!c[3](m); buttons[k].classList.toggle('on', on); if (c[2]) buttons[k].setAttribute('aria-pressed', on); } buttons[k].classList.toggle('need', guide?.need === k); }
    if (G.camera === 0 && order && m === forklift && far(m.body.translation(), order.pallet.body.translation()) < 3.4 && !G.toldView && G.job === 'forklift') { G.toldView = true; note('Tip: change the view to see the fork tips.'); }
    view.lights.forEach((l, i) => { const q = G.job === 'picker' && G.pick.lines.find(k => k.place === i); l.material.color.setHex(q && q.got >= q.want ? 0x37e0a0 : 0x24343a); });
}
const eye = { x: 0, y: 0, z: 0 }, see = { x: 0, y: 0, z: 0 }; let first = true, shownYaw = Math.PI;
function moveCamera(dt) {
    const m = me.riding, cam = view.camera; let from, to, quick = 1 - Math.exp(-dt * 9), hide = false;
    if (!m || G.camera === 0) {
        const t = (m || me).body.translation(), long = !m ? 3.7 : m.type === 'truck' ? 13.5 : m.type === 'ppt' ? 5 : 6, up = !m ? 0.75 : m.type === 'truck' ? 1.6 : 0.8; let yaw = G.yaw;
        if (m) { G.look *= Math.abs(m.speed) > 0.5 ? Math.exp(-dt * 0.7) : 1; const h = headingOf(m.body.rotation()), d = Math.atan2(Math.sin(h - shownYaw), Math.cos(h - shownYaw)); shownYaw += d * (1 - Math.exp(-dt * 3.2)); yaw = shownYaw + G.look; G.yaw = yaw; } else shownYaw = G.yaw;
        const cp = Math.cos(G.pitch), dir = { x: Math.sin(yaw) * cp, y: Math.sin(G.pitch), z: Math.cos(yaw) * cp }; to = { x: t.x, y: t.y + up, z: t.z }; if (m?.spec.forks && m.lift > 1) to.y += (m.lift - 1) * 0.5;
        const hit = sim.world.castRay(new sim.R.Ray(to, dir), long, true, undefined, undefined, undefined, (m || me).body, c => { const o = sim.owner.get(c.handle); return !(o && (o.kind === 'pallet' && (o.pallet === m?.carrying || m === truck) || o.kind === 'prop' || o.kind === 'person' || o.kind === 'carton' || m && o.kind === 'rack')); }), go = Math.max(m ? 1.6 : 0.7, hit ? hit.timeOfImpact - 0.25 : long);
        from = { x: to.x + dir.x * go, y: to.y + dir.y * go, z: to.z + dir.z * go }; if (Math.abs(t.x) < 21 && t.z < 26) from.y = Math.min(from.y, 6.9); hide = !m && go < 1.1;
    } else if (G.camera === 1) { const y = m.type === 'truck' ? 2.25 : m.type === 'ppt' ? 1.85 : 1.72; from = sim.inWorld(m, { x: m.spec.seat[0], y, z: m.type === 'truck' ? -4.05 : m.type === 'ppt' ? 0.15 : 0.3 }); const k = G.look; to = sim.inWorld(m, { x: m.spec.seat[0] - Math.sin(k) * 6, y: y - Math.sin(G.pitch - 0.25) * 6, z: -Math.cos(k) * 6 }); quick = 1; hide = true; }
    else { from = sim.inWorld(m, { x: 1.35, y: m.lift + 0.95, z: 0.35 }); to = sim.inWorld(m, { x: 0, y: m.lift + 0.1, z: -1.9 }); quick = 1 - Math.exp(-dt * 16); }
    if (first || Math.hypot(from.x - eye.x, from.z - eye.z) > 9) { quick = 1; first = false; } for (const k of ['x', 'y', 'z']) { eye[k] += (from[k] - eye[k]) * quick; see[k] += (to[k] - see[k]) * Math.min(1, quick * 1.5); }
    G.jolt = (G.jolt || 0) * Math.exp(-dt * 5); const j = G.jolt * 0.12; cam.position.set(eye.x + Math.sin(G.time * 71) * j, eye.y + Math.sin(G.time * 83) * j, eye.z); cam.lookAt(see.x, see.y, see.z); return hide;
}

// ─── THE LOOP ────────────────────────────────────────────────────────────────
let last = 0, owed = 0, frame = 0, slowFrames = 0;
function loop(now) {
    requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000 || 0.016); slowFrames = slowFrames * 0.96 + ((now - last) > 34 ? 0.04 : 0); last = now; frame++;
    if (G.paused && G.on && !G.over && frame % 4) return;                     // rest while a dialog is open
    if (G.test && G.test !== 'draw') return;
    if (!G.test && (!G.paused || G.over)) step(dt, G.over ? 0.5 : 1);
    if (!G.on) { const t = now / 9000; eye.x = Math.sin(t) * 5 + 3; eye.y = 4.3; eye.z = 21; view.camera.position.set(eye.x, eye.y, eye.z); view.camera.lookAt(-6, 1.4, 0); G.time += dt; }
    const hide = G.on ? moveCamera(dt) : true, t = (me.riding || me).body.translation();
    view.draw(now / 1000, dt, { focus: G.on ? t : { x: -4, y: 0, z: 6 }, target: G.on && guide?.at || null, highlight: G.on && guide?.box?.whole ? guide.box : null, indicators: me.riding ? { machine: me.riding, side: G.indicator } : null, lit: G.lit, tagged: G.tagged, player: me, hidePlayer: hide });
    if (frame % 90 === 0 && slowFrames > 0.6 && G.on) { view.sharpen(0.85); slowFrames = 0; }
}
function step(dt, slow = 1) {
    G.time += dt; if (!G.over) drive(dt); else if (me.riding) me.riding.input = { go: 0, steer: 0, brake: 1, lift: 0, tilt: 0 };
    owed = Math.min(owed + dt * slow, 0.05); while (owed >= STEP) { owed -= STEP; if (!me.riding && me.state === 'up' && me.goal) sim.movePerson(me, me.goal[0], me.goal[1]); sim.step(); }
    react(); if (G.on && !G.over) { watch(); jobNow()?.tick?.(); if (G.time > (G.nextRound || 0)) { G.nextRound = G.time + 0.5; runHelper(); clearBays(); } screen(frame); } engineSound();
}
async function begin() {
    await RAPIER.init({}); sim = createSim(RAPIER, { stock: 0.55, seed: 1 + Math.floor(Math.random() * 99999) });
    forklift = sim.addMachine('forklift', L.PARKING.forklift); ppt = sim.addMachine('ppt', L.PARKING.ppt); truck = sim.addMachine('truck', L.PARKING.truck); helper = sim.makeRobotic(sim.addMachine('forklift', L.HELPER_HOME)); forklift.fuel = 0.55 + Math.random() * 0.35; ppt.fuel = 0.8; truck.fuel = 0.7;
    me = sim.addPerson({ x: 6.4, z: 23, who: 'a', name: 'You' }); me.player = true; me.turn = Math.PI;
    sim.addPerson({ x: 8, z: 20, who: 'c', name: 'A colleague', route: [[8.2, 20], [8.2, 12.6], [5.4, 9], [5.4, -7], [5.4, 9]] }); sim.addPerson({ x: -16, z: 24.4, who: 'b', name: 'A colleague', route: [[-16, 24.4], [3, 24.4]] }); sim.addPerson({ x: 10.2, z: -3, who: 'c', name: 'A picker', route: [[10, -4], [10, -1], [10, 2.5], [10, 4]] }); sim.addPerson({ x: -52, z: 98, who: 'a', name: 'A pedestrian', route: [[-52, 98], [-39.5, 98]] }).bare = true;
    robot = sim.addRobot(L.ROBOT_LOOP); stockUp(); G.codes = K.makeCodes(L.PICK.count); order = null;
    for (let i = 0; i < 90; i++) sim.step(); sim.happened.length = 0; sim.pallets.forEach(p => { p.whole || sim.take(p); });
    await Promise.race([document.fonts?.load('700 40px "Space Grotesk"'), new Promise(r => setTimeout(r, 1500))]);
    view = createView($('stage'), sim, { lite }); view.setCodes(G.codes); view.resize(); addEventListener('resize', view.resize); requestAnimationFrame(loop);
    await Promise.race([view.peopleReady, new Promise(r => setTimeout(r, 6000))]); const b = $('start'); b.disabled = false; b.textContent = 'Start the shift';
    b.onclick = () => { G.on = true; G.time = 0; $('intro').hidden = true; $('hud').hidden = false; first = true; try { audio = new (window.AudioContext || window.webkitAudioContext)(); hum = audio.createOscillator(); hum.type = 'sawtooth'; humGain = audio.createGain(); humGain.gain.value = 0; const f = audio.createBiquadFilter(); f.frequency.value = 320; hum.connect(f).connect(humGain).connect(audio.destination); hum.start(); } catch { audio = null; } jobsDialog(); };
    try { if (sessionStorage.getItem('shift-again')) { sessionStorage.removeItem('shift-again'); b.click(); } } catch { /* the title screen is fine */ }
}
begin().catch(e => { console.error(e); $('start').textContent = 'Could not start'; const p = document.createElement('p'); p.textContent = 'This game needs 3D graphics and a recent browser. Try another browser or a computer.'; $('start').parentElement.after(p); });
// For the automatic driving tests
window.shift = { G, stick, held, checkDialog, stepOnly: v => { G.test = v; }, get sim() { return sim; }, get view() { return view; }, get me() { return me; }, get order() { return order; }, get guide() { return guide; }, machines: () => ({ forklift, ppt, truck, helper, robot }), takeJob, action, step, screen, board, keys, L, K };
