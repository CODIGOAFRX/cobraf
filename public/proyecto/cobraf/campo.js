// El campo: cada píxel es una cantidad fija de dinero. Cobrado, sólido; pendiente, un punto;
// vencido, un fragmento que se desprende. Al cambiar un cobro, cada píxel viaja a su nuevo estado.
import { money, pixelUnit } from './logica.js';

const DURATION = 620, SPREAD = 260;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = t => t * t * (3 - 2 * t);
function noise(x, y) {
    const X = Math.floor(x), Y = Math.floor(y), u = smooth(x - X), v = smooth(y - Y);
    return (hash(X, Y) * (1 - u) + hash(X + 1, Y) * u) * (1 - v) + (hash(X, Y + 1) * (1 - u) + hash(X + 1, Y + 1) * u) * v;
}
const cloud = (x, y) => noise(x, y) * .6 + noise(x * 2.3, y * 2.3) * .28 + noise(x * 5, y * 5) * .12;
const ease = t => 1 - (1 - t) ** 4;

export class Campo {
    constructor(canvas, { max = 4200, onLayout } = {}) {
        this.canvas = canvas; this.max = max; this.onLayout = onLayout;
        this.watch = new ResizeObserver(() => { if (this.data) this.set(this.data, false); });
        this.watch.observe(canvas.parentElement);
    }

    destroy() { this.watch.disconnect(); cancelAnimationFrame(this.frame); }

    set(data, animate = true) {
        // Sin dinero que contar, el campo duerme: los mismos puntos, casi apagados.
        const real = data.paid + data.open + data.late, idle = !real, total = real || this.max * 45;
        if (idle) data = { paid: 0, open: total, late: 0 };
        const width = this.canvas.parentElement.clientWidth;
        if (!width) return;
        const height = parseFloat(getComputedStyle(this.canvas.parentElement).getPropertyValue('--campo')) || 280;
        this.unit = pixelUnit(total, this.max);
        // Un pago de céntimos sueltos se redondea a un píxel entero, nunca a cero.
        const px = cents => cents ? Math.max(1, Math.round(cents / this.unit)) : 0;
        const paid = px(data.paid), open = px(data.open), late = px(data.late), count = paid + open + late;
        const rows = Math.max(4, Math.round(height / Math.sqrt(width * height / count))), cell = Math.min(width / Math.ceil(count / rows), height / rows * 1.6);
        const pad = Math.ceil(cell * 3.4), tall = rows * cell;
        const next = this.#shapes({ paid, open, late, count, rows, cell, width: Math.ceil(count / rows) * cell, pad, idle });

        const from = animate && !calm.matches && this.shapes?.length ? this.#now() : null;
        this.data = idle ? { paid: 0, open: 0, late: 0 } : data; this.shapes = next; this.rows = rows;
        const ratio = Math.min(2, devicePixelRatio || 1);
        this.size = [width, tall + pad * 2, ratio];
        Object.assign(this.canvas, { width: Math.round(width * ratio), height: Math.round((tall + pad * 2) * ratio) });
        Object.assign(this.canvas.style, { width: `${width}px`, height: `${tall + pad * 2}px`, marginBlock: `${-pad}px` });
        this.canvas.ariaHidden = String(idle);
        this.canvas.setAttribute('aria-label', `Cobrado ${money(data.paid)}, pendiente ${money(data.open)}, vencido ${money(data.late)}`);
        this.onLayout?.({ unit: idle ? 0 : this.unit, openAt: Math.floor(paid / rows) * cell, lateAt: Math.floor((paid + open) / rows) * cell, width });
        cancelAnimationFrame(this.frame);
        if (!from) { this.from = null; this.#draw(next); return; }
        this.from = from; this.start = performance.now();
        const tick = () => {
            this.#draw(this.#now());
            if (performance.now() - this.start < DURATION + SPREAD) this.frame = requestAnimationFrame(tick);
            else { this.from = null; this.#draw(this.shapes); }
        };
        tick();
    }

    // Dónde está cada píxel en este instante, para poder cambiar de rumbo a mitad de camino.
    #now() {
        if (!this.from) return this.shapes;
        const time = performance.now() - this.start, n = this.shapes.length;
        return this.shapes.map((to, i) => {
            const a = this.from[i] || [to[0], to[1], 0, 0, to[4]];
            const t = ease(Math.min(1, Math.max(0, (time - SPREAD * i / n) / DURATION)));
            return to.map((value, k) => a[k] + (value - a[k]) * t);
        });
    }

    // Cada forma: x, y, ancho, alto y gris.
    #shapes({ paid, open, late, count, rows, cell, width, pad, idle }) {
        const out = new Array(count), gap = cell > 6 ? 1.5 : .8;
        for (let i = 0; i < count; i++) {
            const c = Math.floor(i / rows), r = i % rows, x = c * cell, y = r * cell + pad;
            const tone = Math.max(0, Math.min(1, (cloud(c / rows * 2.2 + 3, r / rows * 3.5 + 7) - .24) * 2.3));
            if (i < paid) out[i] = [x, y, cell - gap, cell - gap, 66 + tone * 178];
            else if (i < paid + open) { const s = cell * (.18 + tone * .42); out[i] = [x + (cell - s) / 2, y + (cell - s) / 2, s, s, idle ? 38 + tone * 46 : 118 + tone * 110]; }
            else {
                const p = (i - paid - open) / late, a = hash(c, r), b = hash(r + 40, c + 9), k = r / rows;
                const w = cell * (.8 + a * a * 2.4 * p), h = cell * (p > .3 && b > .35 ? .22 : .7);
                let fx = x + (a - .35) * cell * 9 * p;
                const edge = width - w, first = Math.floor((paid + open) / rows) * cell;
                if (fx > edge) fx = edge - hash(c + 5, r + 2) * Math.min(cell * 16, edge - first);
                const dy = (b - .72 + k * .4) * cell * 9 * p;
                out[i] = [Math.max(first, fx), Math.min(rows * cell + pad * 1.12, Math.max(1, y + dy)), w, h, 150 + b * 105];
            }
        }
        return out;
    }

    #draw(shapes) {
        const ctx = this.canvas.getContext('2d'), [w, h, ratio] = this.size;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, w, h);
        for (const [x, y, sw, sh, grey] of shapes) {
            const g = Math.round(grey);
            ctx.fillStyle = `rgb(${g},${g},${Math.min(255, g + 2)})`;
            ctx.fillRect(x, y, sw, sh);
        }
    }
}
