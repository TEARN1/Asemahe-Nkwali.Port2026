// A small neural network that guesses what a sentence is about. Words, word pairs and letter groups go in,
// one hidden layer mixes them, and one score per topic comes out. Trained by tools/train-chat.mjs.
export const INPUTS = 2048;
export const tidy = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’‘']/g, '').replace(/[^\p{L}\p{N}#+ ]/gu, ' ').replace(/(.)\1{2,}/g, '$1$1').replace(/\s+/g, ' ').trim();
const slot = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ h >>> 15) >>> 0 & INPUTS - 1; };
const LIGHT = new Set('a an the of to is are was be been do does did i you he she it they we my your his her their this that in on at for with me and or so just some any there can could would will please have has had'.split(' '));
export function features(sentence) {
    const words = tidy(sentence).split(' ').filter(Boolean).slice(0, 40), found = new Map(), put = (k, v) => { const i = slot(k); found.set(i, (found.get(i) || 0) + v); };
    words.forEach((w, i) => { const k = LIGHT.has(w) ? 0.45 : 1; put('w' + w, k); put('p' + (words[i - 1] || '^') + ' ' + w, 0.7); const t = `<${w}>`; for (let j = 0; j + 3 <= t.length; j++) put('c' + t.slice(j, j + 3), 0.35 * k); });
    put('n' + Math.min(6, words.length), 0.3);
    const size = Math.hypot(...found.values()) || 1; return [...found].map(([i, v]) => [i, v / size]);
}
export function createBrain({ labels, hidden, first, bias1, second, bias2 }) {
    const open = s => { const raw = atob(s), out = new Int8Array(raw.length); for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i) << 24 >> 24; return out; };
    const A = open(first.data), B = open(second.data), n = labels.length;
    return sentence => {
        const h = Float32Array.from(bias1); for (const [i, v] of features(sentence)) for (let j = 0; j < hidden; j++) h[j] += v * A[i * hidden + j] * first.scale;
        for (let j = 0; j < hidden; j++) h[j] = Math.max(0, h[j]);
        const y = bias2.map((b, k) => { let s = b; for (let j = 0; j < hidden; j++) s += h[j] * B[j * n + k] * second.scale; return s; }), top = Math.max(...y);
        let all = 0; const p = y.map(v => { const e = Math.exp(v - top); all += e; return e; }); let k = 0; p.forEach((v, i) => { if (v > p[k]) k = i; });
        const order = p.map((v, i) => i).sort((a, c) => p[c] - p[a]).slice(1, 4); return { id: labels[k], sure: p[k] / all, others: order.map(i => ({ id: labels[i], sure: p[i] / all })) };
    };
}
