// Cuentas de CobrAF sin tocar la página: importes, fechas, urgencias y mensajes.
// Los importes van en céntimos y las fechas en AAAA-MM-DD.

export const STAGES = [
    ['idea', 'Idea'], ['proposal', 'Propuesta enviada'], ['active', 'En marcha'],
    ['delivered', 'Entregado'], ['closed', 'Cerrado'], ['lost', 'Perdido']
];
export const KINDS = [['web', 'Web o software'], ['music', 'Música'], ['course', 'Curso'], ['other', 'Otro']];
export const stageName = id => STAGES.find(stage => stage[0] === id)?.[1] || '';
export const kindName = id => KINDS.find(kind => kind[0] === id)?.[1] || '';

// ---- dinero ----

const plain = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
const exact = new Intl.NumberFormat('es-ES', { useGrouping: 'always', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = cents => `${cents % 100 ? exact.format(cents / 100) : plain.format(cents / 100)}\u00a0€`;

// Acepta «1800», «1.800», «1.800,50», «1800,5» y «1800.50». Devuelve null si no se entiende.
export function parseMoney(text) {
    let clean = String(text ?? '').replace(/[\s\u00a0€]/g, '');
    if (!clean) return null;
    if (clean.includes(',')) clean = clean.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(clean)) clean = clean.replace(/\./g, '');
    if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
    return Math.round(Number(clean) * 100);
}

export const editable = cents => (cents / 100).toFixed(cents % 100 ? 2 : 0).replace('.', ',');
export const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);

// ---- fechas ----

export function addDays(iso, days) {
    const date = new Date(`${iso}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
const fmt = options => new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', ...options });
const short = fmt({ day: 'numeric', month: 'short' }), long = fmt({ day: 'numeric', month: 'long' }), full = fmt({ day: 'numeric', month: 'long', year: 'numeric' }), month = fmt({ month: 'long', year: 'numeric' });
const utc = iso => new Date(`${iso}T00:00:00Z`);
export const shortDate = iso => short.format(utc(iso));
export const longDate = (iso, today) => (today && iso.slice(0, 4) === today.slice(0, 4) ? long : full).format(utc(iso));
export const monthName = iso => month.format(utc(iso));

export function relative(iso, today) {
    const n = daysBetween(today, iso);
    if (n === 0) return 'Hoy';
    if (n === 1) return 'Mañana';
    if (n === -1) return 'Ayer';
    if (n < 0) return `Hace ${-n} días`;
    if (n < 7) return `En ${n} días`;
    return `El ${iso.slice(0, 4) === today.slice(0, 4) ? short.format(utc(iso)) : full.format(utc(iso))}`;
}

// ---- trabajos ----

export const isOpen = job => !['closed', 'lost'].includes(job.stage);
const isAgreed = job => ['active', 'delivered', 'closed'].includes(job.stage);

// Base, IVA y total del presupuesto. El IVA se redondea una vez, sobre la base.
export function totals(job) {
    const base = sum(job.lines, line => line.amount), vat = Math.round(base * job.vat / 100);
    return { base, vat, total: base + vat };
}

// Lo pagado, lo pendiente y lo vencido de un trabajo. Una propuesta sin aceptar no debe nada.
export function balance(job, today) {
    const out = { paid: 0, open: 0, late: 0, lateSince: null };
    for (const pay of job.payments) {
        if (pay.paid_on) out.paid += pay.amount;
        else if (!isAgreed(job)) continue;
        else if (pay.due && pay.due < today) {
            out.late += pay.amount;
            if (!out.lateSince || pay.due < out.lateSince) out.lateSince = pay.due;
        } else out.open += pay.amount;
    }
    return out;
}

export const amountOf = job => totals(job).total || sum(job.payments, pay => pay.amount);

// Lo que hay en juego: en un trabajo aceptado, lo que falta por cobrar; antes de eso, la propuesta entera.
export function atStake(job, today) {
    const b = balance(job, today);
    return isAgreed(job) && job.payments.length ? b.open + b.late : amountOf(job);
}

// El campo de la portada: los trabajos en curso y los cerrados que todavía deben algo.
export function overview(jobs, today) {
    const out = { paid: 0, open: 0, late: 0, owing: 0 };
    for (const job of jobs) {
        const b = balance(job, today), owed = b.open + b.late;
        if (!['active', 'delivered'].includes(job.stage) && !owed) continue;
        out.paid += b.paid; out.open += b.open; out.late += b.late;
        if (owed) out.owing += 1;
    }
    return out;
}

// Qué toca en cada trabajo y con cuánta prisa. Un pago vencido se sigue avisando aunque ya haya un paso para más adelante.
// rank: 0 pago vencido, 1 paso atrasado, 2 hoy, 3 sin paso, 4 más adelante.
export function nextMove(job, today) {
    const b = balance(job, today), step = job.next_step, date = job.next_date;
    const later = step && date && date > today;
    if (b.late && !later) {
        return { rank: 0, step: step || 'Reclamar el pago vencido', when: `Vencido ${relative(b.lateSince, today).toLowerCase()}`, late: true, sort: b.lateSince };
    }
    if (!isOpen(job)) return null;
    if (!step) return { rank: 3, step: 'Sin próximo paso', when: 'Pon una fecha', missing: true, sort: '' };
    if (!date) return { rank: 3, step, when: 'Sin fecha', undated: true, sort: '' };
    const rank = date < today ? 1 : date === today ? 2 : 4;
    return { rank, step, when: relative(date, today), sort: date, late: b.late > 0, planned: b.late > 0 };
}

export function queue(jobs, today) {
    return jobs.map(job => ({ job, move: nextMove(job, today) })).filter(item => item.move)
        .sort((a, b) => a.move.rank - b.move.rank || Boolean(b.move.late) - Boolean(a.move.late) || a.move.sort.localeCompare(b.move.sort) || a.job.id - b.job.id);
}

// ¿El siguiente paso es escribir al cliente? Entonces el botón lleva al mensaje.
export function wantsMessage(job, today) {
    const b = balance(job, today);
    return b.late > 0 || job.stage === 'proposal' || (job.stage === 'delivered' && b.open > 0);
}

// ---- mensajes ----

export const TEMPLATES = [
    ['late', 'Recordar un pago vencido'], ['ask', 'Pedir un pago'], ['proposal', 'Preguntar por la propuesta'],
    ['delivery', 'Avisar de una entrega'], ['blank', 'En blanco']
];

export function pickTemplate(job, today) {
    const b = balance(job, today);
    if (b.late) return 'late';
    if (job.stage === 'proposal') return 'proposal';
    if (job.stage === 'delivered' && b.open) return 'ask';
    return job.stage === 'active' ? 'delivery' : 'blank';
}

export function message(kind, { job, client, user, today }) {
    const hello = `Hola${client.contact ? `, ${client.contact}` : ''}:\n\n`, bye = `\n\nUn saludo${user.name ? `,\n${user.name}` : ''}`;
    const pending = job.payments.filter(pay => !pay.paid_on);
    const late = pending.filter(pay => pay.due && pay.due < today), next = pending[0];
    const what = `«${job.title}»`;
    if (kind === 'late' && late.length) {
        const total = money(sum(late, pay => pay.amount));
        const since = late.length === 1 ? `el pago de ${total} que vencía el ${longDate(late[0].due, today)}` : `los pagos que ya han vencido, ${total} en total`;
        return { subject: `Pago pendiente de ${what}`, text: `${hello}Te escribo por ${since}, de ${what}. ¿Puedes mirarlo esta semana?\n\nSi ya lo has enviado, no hagas caso de este mensaje.${bye}` };
    }
    if ((kind === 'ask' || kind === 'late') && next) {
        const when = next.due && next.due > today ? ` Vence el ${longDate(next.due, today)}.` : '';
        return { subject: `Pago de ${what}`, text: `${hello}Ya está entregado ${what}. Queda el pago de ${money(next.amount)}.${when} ¿Me avisas cuando lo hagas?\n\nGracias por confiar en mí.${bye}` };
    }
    if (kind === 'proposal') {
        const total = amountOf(job);
        return { subject: `Propuesta de ${what}`, text: `${hello}¿Has podido ver la propuesta de ${what}${total ? `, de ${money(total)}` : ''}? Si tienes dudas o quieres ajustar algo, lo vemos.${bye}` };
    }
    if (kind === 'delivery') return { subject: `Entrega de ${what}`, text: `${hello}Ya tienes lista una nueva entrega de ${what}. Échale un vistazo y dime qué cambiarías.${bye}` };
    return { subject: job.title, text: `${hello}${bye.trimStart()}` };
}

// wa.me quiere el prefijo del país y sólo cifras. Un número de nueve cifras se toma como español.
export function whatsappNumber(phone) {
    const digits = String(phone || '').replace(/[^\d+]/g, '').replace(/^\+|^00/, '');
    return digits.length === 9 ? `34${digits}` : digits.length > 9 ? digits : '';
}

// ---- campo de píxeles ----

// Cuántos euros vale cada píxel para que el campo quede denso sin pasarse de máximo.
export function pixelUnit(cents, max) {
    for (let power = 10; ; power *= 10) for (const step of [1, 2, 5]) if (cents / (power * step) <= max) return power * step;
}

export function unitText(unit) {
    return unit === 100 ? 'Cada píxel es 1 €' : `Cada píxel son ${unit < 100 ? `${unit} céntimos` : money(unit)}`;
}
