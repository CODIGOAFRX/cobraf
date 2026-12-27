import {
    KINDS, STAGES, TEMPLATES, addDays, amountOf, atStake, balance, editable, isOpen, kindName, longDate, message, money,
    monthName, nextMove, overview, parseMoney, pickTemplate, queue, shortDate, stageName, sum, totals, unitText,
    wantsMessage, whatsappNumber
} from './logica.js';
import { Campo } from './campo.js';
import { agitar, cambiarTexto, mirar, repintarFilas, salir } from './transiciones.js';

const API = '/proyecto/cobraf/api';
const $ = (selector, root = document) => root.querySelector(selector);
const main = $('#main'), bar = $('#bar'), dlg = $('#dlg'), toast = $('#toast');

let S = null;            // todo lo de la cuenta, tal como lo manda el servidor
let current = '';        // la ruta pintada
let campo = null;        // { route, wrap, field }: el campo vivo de la pantalla
let gateMode = 'login'; // login, signup o recover
let invited = false;     // si el registro pide invitación
let closed = false;      // si el registro está cerrado
let admin = null;        // cuentas y registro, sólo para quien administra
const drafts = new Map(); // mensajes a medio escribir, por trabajo
const filters = { state: 'open', kind: '' };

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const options = (list, chosen) => list.map(([id, name]) => `<option value="${id}"${id === chosen ? ' selected' : ''}>${name}</option>`).join('');
const jobOf = id => S.jobs.find(job => job.id === Number(id));
const clientOf = id => S.clients.find(client => client.id === Number(id));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const lower = text => text.charAt(0).toLowerCase() + text.slice(1);

// ---------- servidor ----------

async function api(method, path, body) {
    let response;
    try {
        response = await fetch(API + path, { method, headers: { 'X-CobrAF': '1', ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    } catch {
        throw new Error('No hay conexión. Lo que ves puede estar atrasado; prueba otra vez en un momento.');
    }
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && S) { S = null; render(); }
    if (!response.ok) throw Object.assign(new Error(data.error || 'Algo ha fallado. Prueba otra vez.'), { status: response.status });
    if (data.jobs) S = data;
    return data;
}

async function administer(method, path, body) { admin = await api(method, path, body); if (current === '#/admin') render(); }

// Ejecuta un cambio, repinta y, si falla, lo cuenta.
async function change(method, path, body) {
    const data = await api(method, path, body);
    render();
    return data;
}

let toastTimer;
function say(text, undo) {
    clearTimeout(toastTimer);
    toast.innerHTML = `<span>${esc(text)}</span>${undo ? '<button class="btn" type="button">Deshacer</button>' : ''}`;
    if (undo) $('button', toast).onclick = () => { toast.classList.remove('on'); attempt(undo); };
    toast.classList.add('on');
    toastTimer = setTimeout(() => toast.classList.remove('on'), undo ? 8000 : 4500);
}

async function attempt(work, button) {
    if (button?.getAttribute('aria-busy') === 'true') return;
    button?.setAttribute('aria-busy', 'true');
    try { await work(); } catch (error) { say(error.message); } finally { button?.removeAttribute('aria-busy'); }
}

// ---------- pantallas ----------

const views = {
    hoy() {
        const all = queue(S.jobs, S.today);
        if (!S.jobs.length) return empty();
        const now = all.filter(({ move }) => move.rank < 4), soon = all.filter(({ move }) => move.rank === 4 && (move.late || move.sort <= addDays(S.today, 7)));
        const rest = all.length - now.length - soon.length, o = overview(S.jobs, S.today), owed = o.open + o.late;
        return `<section class="top">
            <div class="sum"><h1 tabindex="-1"><span class="vh">Por cobrar: </span><span data-cifra="debe">${money(owed)}</span></h1><p>por cobrar${o.owing ? ` en ${plural(o.owing, 'trabajo', 'trabajos')}` : ''}.<br><span id="unit"></span></p></div>
            ${field(o)}
        </section>
        <section class="wrap"><h2 class="vh">Qué te toca mover</h2>
            ${now.length + soon.length ? `<ul class="moves">${[...now, ...soon].map(moveRow).join('')}</ul>` : '<p class="note">Nada que mover esta semana. Buen momento para buscar el siguiente trabajo.</p>'}
            ${rest ? `<p class="note"><a href="#/trabajos">Ver ${plural(rest, 'trabajo', 'trabajos')} con fecha más adelante</a></p>` : ''}
        </section>`;
    },

    trabajos() {
        if (!S.jobs.length) return empty();
        const order = queue(S.jobs, S.today).map(({ job }) => job.id);
        const list = S.jobs.filter(job => (filters.state === 'open') === (isOpen(job) || order.includes(job.id)) && (!filters.kind || job.kind === filters.kind));
        list.sort((a, b) => filters.state === 'open' ? order.indexOf(a.id) - order.indexOf(b.id) : b.updated - a.updated);
        const chip = (key, value, name) => `<button type="button" class="chip" data-act="filter" data-key="${key}" data-id="${value}" aria-pressed="${filters[key] === value}">${name}</button>`;
        return `<section class="wrap"><h1 class="page" tabindex="-1">Trabajos</h1>
            <div class="chips"><div role="group" aria-label="Estado" data-barra="estado">${chip('state', 'open', 'Abiertos')}${chip('state', 'done', 'Terminados')}</div>
            <div role="group" aria-label="Tipo" data-barra="tipo">${chip('kind', '', 'Todos')}${KINDS.map(([id, name]) => chip('kind', id, name)).join('')}</div></div>
            ${list.length ? `<ul class="names">${list.map((job, i) => jobName(job, i)).join('')}</ul>` : `<p class="note">${filters.state === 'open' ? 'No hay trabajos abiertos de este tipo.' : 'Todavía no hay trabajos terminados de este tipo.'}</p>`}
        </section>`;
    },

    trabajo(id) {
        const job = jobOf(id);
        if (!job) return missing('Ese trabajo ya no existe', '#/trabajos', 'Ver los trabajos');
        const client = clientOf(job.client_id), b = balance(job, S.today), move = nextMove(job, S.today), t = totals(job);
        const planned = sum(job.payments, pay => pay.amount), gap = t.total - planned;
        const agreed = b.paid + b.open + b.late, shown = agreed ? b : { paid: 0, open: amountOf(job), late: 0 };
        const after = queue(S.jobs, S.today).filter(item => item.job.id !== job.id && item.move.rank < 4).slice(0, 4);
        return `<div class="job">
        <section class="left lead">
            <h1 class="big" tabindex="-1">${esc(client.name)}</h1>
            <p class="under">${esc(job.title)}. ${kindName(job.kind)}. <a href="#/trabajo/${job.id}/editar">Editar</a></p>

            ${isOpen(job) || move ? `<div class="step${move?.late ? ' late' : ''}"><div><h2>${esc(move.step)}</h2><p>${tag(move)}</p></div>
                <div class="acts"><button class="btn${move.missing ? ' pri' : ''}" data-act="done" data-id="${job.id}">${move.missing || move.undated ? 'Planificar' : 'Hecho'}</button>
                ${job.next_step ? `<button class="btn" data-act="step" data-id="${job.id}">Cambiar</button>` : ''}
                ${S.libretaf && job.next_step ? `<button class="btn" data-act="libretaf" data-id="${job.id}">${job.task_id ? 'Actualizar en LibretAF' : 'Mandar a LibretAF'}</button>` : ''}</div></div>` : ''}

        </section>
        <aside class="right">
            ${agreed || shown.open ? `<div class="money">${field(shown, true)}<div class="caps">${agreed
                ? `<p>Cobrado<b data-cifra="cobrado-${job.id}">${money(b.paid)}</b></p>${b.open ? `<p>Pendiente<b data-cifra="pendiente-${job.id}">${money(b.open)}</b></p>` : ''}${b.late ? `<p>Vencido<b data-cifra="vencido-${job.id}">${money(b.late)}</b></p>` : ''}`
                : `<p>${job.stage === 'proposal' ? 'En propuesta' : job.stage === 'lost' ? 'No salió' : 'Sin acordar'}<b>${money(shown.open)}</b></p>`}</div></div>` : ''}
            ${writer(job, client)}
        </aside>
        <section class="left rest">
            <div class="stages" role="group" aria-labelledby="stage-name"><p id="stage-name">Fase</p>${STAGES.map(([key, name]) => `<button class="btn" data-act="stage" data-id="${job.id}:${key}" aria-pressed="${key === job.stage}">${name}</button>`).join('')}</div>

            <div class="head"><h2>Pagos</h2><button class="btn" data-act="pay-new" data-id="${job.id}">Añadir pago</button></div>
            ${job.payments.length ? `<ul class="pays">${job.payments.map(pay => payRow(pay, job)).join('')}</ul>` : '<p class="note">Aún no has repartido el importe en pagos.</p>'}
            ${gap && job.payments.length && t.total ? `<p class="note">${gap > 0 ? `Quedan ${money(gap)} del presupuesto sin repartir en pagos.` : `Los pagos suman ${money(-gap)} más que el presupuesto.`}</p>` : ''}

            <div class="head"><h2>Presupuesto</h2>${job.lines.length ? `<a class="btn" href="#/trabajo/${job.id}/presupuesto">Ver y guardar en PDF</a>` : ''}</div>
            ${job.lines.length ? `<dl class="lines">${job.lines.map(line => `<div><dt>${esc(line.text || job.title)}</dt><dd>${money(line.amount)}</dd></div>`).join('')}${job.vat ? `<div><dt>IVA, ${job.vat} %</dt><dd>${money(t.vat)}</dd></div>` : ''}<div class="total"><dt>Total</dt><dd>${money(t.total)}</dd></div></dl>` : `<p class="note">Sin importe todavía. <a href="#/trabajo/${job.id}/editar">Añádelo</a></p>`}

            ${job.notes ? `<div class="head"><h2>Notas</h2></div><p class="prose">${esc(job.notes)}</p>` : ''}

            <div class="head"><h2>Historial</h2></div>
            <form class="log" data-form="log" data-id="${job.id}"><label class="vh" for="log">Apuntar algo en el historial</label><input id="log" name="log" maxlength="300" placeholder="Apunta una llamada, un cambio…" autocomplete="off"><button class="btn">Apuntar</button></form>
            <ol class="events" id="events" aria-busy="true"></ol>
            <p class="end"><button class="btn quiet" data-act="job-delete" data-id="${job.id}">Borrar este trabajo</button></p>
            ${after.length ? `<div class="head"><h2>Después te toca</h2></div><ul class="names small">${after.map(({ job: other }, i) => jobName(other, i + 1)).join('')}</ul>` : ''}
        </section></div>`;
    },

    presupuesto(id) {
        const job = jobOf(id);
        if (!job) return missing('Ese trabajo ya no existe', '#/trabajos', 'Ver los trabajos');
        const client = clientOf(job.client_id), t = totals(job), made = new Date(job.created).toISOString().slice(0, 10);
        return `<div class="quote-bar wrap"><a class="btn" href="#/trabajo/${job.id}">Volver al trabajo</a><button class="btn pri" data-act="print">Imprimir o guardar en PDF</button></div>
        <article class="quote">
            <header><h1 tabindex="-1">Presupuesto</h1><p>Número ${made.slice(0, 4)}-${String(job.id).padStart(3, '0')}<br>${longDate(S.today)}</p></header>
            <div class="parties"><div><h2>De</h2><p>${esc(S.user.name || S.user.username)}${S.user.biz ? `\n${esc(S.user.biz)}` : ''}</p></div>
            <div><h2>Para</h2><p>${esc([client.name, client.contact, client.email].filter(Boolean).join('\n'))}</p></div></div>
            <h2 class="subject">${esc(job.title)}</h2>
            <table><thead><tr><th scope="col">Concepto</th><th scope="col">Importe</th></tr></thead>
            <tbody>${job.lines.map(line => `<tr><td>${esc(line.text || job.title)}</td><td>${money(line.amount)}</td></tr>`).join('')}</tbody>
            <tfoot>${job.vat ? `<tr><th scope="row">Base</th><td>${money(t.base)}</td></tr><tr><th scope="row">IVA, ${job.vat} %</th><td>${money(t.vat)}</td></tr>` : ''}<tr class="total"><th scope="row">Total</th><td>${money(t.total)}</td></tr></tfoot></table>
            ${job.payments.length ? `<h2>Forma de pago</h2><ul>${job.payments.map(pay => `<li><span>${esc(pay.label)}${pay.due ? `, ${longDate(pay.due, S.today)}` : ''}</span><span>${money(pay.amount)}</span></li>`).join('')}</ul>` : ''}
            <p class="legal">Este documento es un presupuesto, no una factura.${job.vat ? '' : ' Importes sin IVA.'}</p>
        </article>`;
    },

    nuevo: () => jobForm(),
    editar(id) {
        const job = jobOf(id);
        return job ? jobForm(job) : missing('Ese trabajo ya no existe', '#/trabajos', 'Ver los trabajos');
    },

    clientes() {
        if (!S.clients.length) return empty();
        const rows = S.clients.map(client => {
            const jobs = S.jobs.filter(job => job.client_id === client.id), o = overview(jobs, S.today);
            return { client, jobs, owed: o.open + o.late, late: o.late };
        }).sort((a, b) => b.late - a.late || b.owed - a.owed || a.client.name.localeCompare(b.client.name, 'es'));
        return `<section class="wrap"><div class="head first"><h1 class="page" tabindex="-1">Clientes</h1><button class="btn" data-act="client-new">Añadir cliente</button></div>
            <ul class="names">${rows.map(({ client, jobs, owed, late }, i) => `<li class="t${Math.min(i, 5)}"><a href="#/cliente/${client.id}">${esc(client.name)}</a>
            <div><b>${owed ? `Te debe ${money(owed)}` : 'Al día'}</b><span>${late ? `<i class="tag">Vencido, ${money(late)}</i>` : plural(jobs.length, 'trabajo', 'trabajos')}</span></div></li>`).join('')}</ul></section>`;
    },

    cliente(id) {
        const client = clientOf(id);
        if (!client) return missing('Ese cliente ya no existe', '#/clientes', 'Ver los clientes');
        const jobs = S.jobs.filter(job => job.client_id === client.id);
        return `<div class="job"><section class="left"><h1 class="big" tabindex="-1">${esc(client.name)}</h1>
            <p class="under">${jobs.length ? plural(jobs.length, 'trabajo', 'trabajos') : 'Sin trabajos todavía'}. <a href="#/nuevo/${client.id}">Nuevo trabajo para este cliente</a></p>
            <ul class="pays">${jobs.map(job => `<li><div><a href="#/trabajo/${job.id}">${esc(job.title)}</a><span>${stageName(job.stage)}</span></div><b>${money(amountOf(job))}</b></li>`).join('')}</ul></section>
        <aside class="right"><form class="paper" data-form="client" data-id="${client.id}" novalidate><h2>Datos de contacto</h2>${clientFields(client)}
            ${area('notes', 'Notas', client.notes)}<p class="form-error" role="alert"></p>
            <div class="foot"><button class="btn ink">Guardar</button>${jobs.length ? '' : `<button type="button" class="btn" data-act="client-delete" data-id="${client.id}">Borrar cliente</button>`}</div></form></aside></div>`;
    },

    cobros() {
        const rows = S.jobs.flatMap(job => job.payments.map(pay => ({ pay, job })));
        if (!rows.length) return S.jobs.length ? `<section class="wrap"><h1 class="page" tabindex="-1">Cobros</h1><p class="note">Todavía no hay pagos. Añádelos desde la ficha de cada trabajo.</p></section>` : empty();
        const due = rows.filter(({ pay, job }) => !pay.paid_on && ['active', 'delivered', 'closed'].includes(job.stage));
        const end = `${S.today.slice(0, 7)}-31`, by = pick => due.filter(({ pay }) => pick(pay)).sort((a, b) => (a.pay.due || '').localeCompare(b.pay.due || ''));
        const groups = [['Vencido', by(p => p.due && p.due < S.today)], ['Este mes', by(p => p.due >= S.today && p.due <= end)], ['Más adelante', by(p => p.due > end)], ['Sin fecha', by(p => !p.due)]];
        const paid = Object.entries(Object.groupBy(rows.filter(({ pay }) => pay.paid_on), ({ pay }) => pay.paid_on.slice(0, 7))).sort((a, b) => b[0].localeCompare(a[0]));
        const block = (name, list) => list.length ? `<div class="head"><h2>${name}</h2><b>${money(sum(list, ({ pay }) => pay.amount))}</b></div><ul class="pays wide">${list.map(({ pay, job }) => payRow(pay, job, true)).join('')}</ul>` : '';
        return `<section class="wrap takings"><h1 class="page" tabindex="-1">Cobros</h1>
            ${field(overview(S.jobs, S.today))}<p class="hint" id="unit"></p>
            ${due.length ? groups.map(group => block(...group)).join('') : '<p class="note">Nadie te debe nada ahora mismo.</p>'}
            ${paid.map(([key, list]) => block(`Cobrado en ${monthName(`${key}-01`)}`, list.sort((a, b) => b.pay.paid_on.localeCompare(a.pay.paid_on)))).join('')}</section>`;
    },

    admin() {
        if (!S.user.admin) return missing('Esta página no existe', '#/hoy', 'Ir a Hoy');
        if (!admin) return '<section class="wrap"><h1 class="page" tabindex="-1">Administrar</h1><p class="note" role="status">Cargando las cuentas…</p></section>';
        const day = time => shortDate(new Intl.DateTimeFormat('en-CA', { timeZone: S.user.tz }).format(time));
        return `<section class="wrap"><h1 class="page" tabindex="-1">Administrar</h1>
            <div class="step"><div><h2>${admin.closed ? 'El registro está cerrado' : 'El registro está abierto'}</h2><p>${admin.closed ? 'Nadie puede crear cuentas nuevas. Las que hay siguen funcionando.' : 'Cualquiera puede crear su cuenta.'}</p></div>
            <button class="btn" data-act="admin-signup">${admin.closed ? 'Abrir el registro' : 'Cerrar el registro'}</button></div>
            <div class="head"><h2>${plural(admin.users.length, 'cuenta', 'cuentas')}</h2></div>
            <ul class="pays">${admin.users.map(user => `<li><div><b>${esc(user.username)}</b><span>${user.name ? `${esc(user.name)}. ` : ''}Creada el ${day(user.created)}. ${user.seen ? `Último acceso, ${day(user.seen)}` : 'Sin sesiones abiertas'}</span></div>
            ${user.admin ? '<span>Administrador</span><span></span>' : `<span></span><button class="btn" data-act="admin-remove" data-id="${user.id}" aria-label="Borrar la cuenta ${esc(user.username)}">Borrar</button>`}</li>`).join('')}</ul>
            <p class="note">Aquí sólo se ven las cuentas. Los clientes y trabajos de cada una no se pueden consultar.</p></section>`;
    },

    cuenta() {
        const sample = S.clients.some(client => client.sample);
        return `<section class="wrap account-page"><h1 class="page" tabindex="-1">Cuenta</h1>
            ${S.user.admin ? '<div class="block"><h2>Administrador</h2><p>Puedes ver las cuentas, borrarlas y abrir o cerrar el registro.</p><a class="btn pri" href="#/admin">Administrar CobrAF</a></div>' : ''}
            <form data-form="me" class="block"><h2>Tus datos</h2><p>Salen en los mensajes y en los presupuestos.</p>
                ${input('name', 'Nombre', S.user.name, 'autocomplete="name" maxlength="60"')}${area('biz', 'Datos para los presupuestos', S.user.biz, 'Dirección, NIF, teléfono o lo que quieras que aparezca.')}
                <p class="form-error" role="alert"></p><button class="btn pri">Guardar</button></form>
            <form data-form="libretaf" class="block"><h2>LibretAF</h2>
                ${S.libretaf ? `<p>Conectada con la clave que acaba en ${esc(S.libretaf)}. En cada trabajo tienes un botón para mandar el próximo paso como tarea.</p><button class="btn" name="off" value="1">Desconectar</button>`
                : `<p>Pega una clave de API de <a href="/proyecto/libretaf/" target="_blank" rel="noopener">LibretAF</a> y podrás mandar allí los próximos pasos como tareas.</p>${input('key', 'Clave de API', '', 'autocomplete="off" spellcheck="false" maxlength="80" placeholder="laf_…"')}<p class="form-error" role="alert"></p><button class="btn pri">Conectar</button>`}</form>
            <div class="block"><h2>Copia de tus datos</h2><p>Un archivo JSON con tus clientes, trabajos, pagos e historial.</p><div class="acts"><a class="btn" href="${API}/export" download>Descargar</a>${sample ? '<button class="btn" data-act="sample-off">Quitar los datos de ejemplo</button>' : ''}</div></div>
            <form data-form="password" class="block"><h2>Contraseña</h2><p>Al cambiarla se cierran las sesiones de tus otros dispositivos.</p><input type="hidden" name="username" autocomplete="username" value="${esc(S.user.username)}">
                ${input('current', 'Contraseña actual', '', 'type="password" autocomplete="current-password" required data-msg="Escribe tu contraseña actual"')}${input('password', 'Contraseña nueva', '', 'type="password" autocomplete="new-password" minlength="8" required data-msg="La contraseña tiene al menos 8 caracteres"', 'Al menos 8 caracteres.')}<p class="form-error" role="alert"></p><button class="btn pri">Cambiar la contraseña</button></form>
            <form data-form="recovery" class="block"><h2>Código de recuperación</h2><p>${S.user.recovery ? 'Ya tienes uno. Si lo has perdido, crea otro y el anterior dejará de valer.' : 'Todavía no tienes ninguno. Sin él no podrás volver a entrar si olvidas la contraseña.'}</p>
                ${input('password', 'Tu contraseña', '', 'type="password" autocomplete="current-password" required data-msg="Escribe tu contraseña"')}<p class="form-error" role="alert"></p><button class="btn">Crear un código nuevo</button></form>
            <div class="block"><h2>Sesión</h2><p>Has entrado como ${esc(S.user.username)}. <a href="privacidad/">Privacidad</a></p><button class="btn" data-act="logout">Salir</button></div>
            <form data-form="account-delete" class="block"><h2>Borrar la cuenta</h2><p>Se borran la cuenta y todos sus datos. No se puede deshacer.</p>${input('password', 'Tu contraseña', '', 'type="password" autocomplete="current-password" required')}<p class="form-error" role="alert"></p><button class="btn">Borrar la cuenta y sus datos</button></form>
        </section>`;
    }
};

// ---------- piezas ----------

const empty = () => `<section class="wrap start"><h1 class="big" tabindex="-1">Empieza por un trabajo</h1>
    <p class="under">Apunta para quién es, cuánto vas a cobrar y qué toca hacer. Cuando llegue el día, lo verás en Hoy.</p>
    <div class="acts"><a class="btn pri" href="#/nuevo">Nuevo trabajo</a>${S.clients.length ? '' : '<button class="btn" data-act="sample">Probar con datos de ejemplo</button>'}</div>${field({ paid: 0, open: 0, late: 0 })}</section>`;

const missing = (title, href, label) => `<section class="wrap start"><h1 class="big" tabindex="-1">${title}</h1><div class="acts"><a class="btn pri" href="${href}">${label}</a></div></section>`;

const tag = move => move.planned ? `<i class="tag">Vencido</i> ${esc(move.when)}` : move.late ? `<i class="tag">${esc(move.when)}</i>` : esc(move.when);
// Lo que aún no está aceptado no es dinero que te deban: se dice y se apaga.
const stakeText = (job, link = ', ') => { const cents = atStake(job, S.today), early = { idea: 'Idea', proposal: 'Propuesta' }[job.stage]; return cents ? `${early ? early + link : ''}${money(cents)}` : ''; };

function field(data, small = false) {
    const name = (key, text) => data[key] ? `<span data-leg="${key}">${text} <b>${money(data[key])}</b></span>` : '';
    return `<div class="campo${small ? ' small' : ''}" data-campo='${JSON.stringify({ paid: data.paid, open: data.open, late: data.late })}'><canvas role="img"></canvas></div>
        ${small ? '' : `<div class="leg">${name('paid', 'Cobrado')}${name('open', 'Pendiente')}${name('late', 'Vencido')}</div>`}`;
}

function moveRow({ job, move }) {
    const client = clientOf(job.client_id), write = !move.missing && move.rank < 4 && wantsMessage(job, S.today);
    const button = move.missing || move.undated ? ['done', 'Planificar'] : write ? ['write', 'Escribir'] : ['done', 'Hecho'];
    return `<li data-fila="${job.id}" class="${move.rank === 0 ? 'late' : move.rank > 2 && !move.late ? 'dim' : ''}"><span class="when">${tag(move)}</span><a class="what" href="#/trabajo/${job.id}">${esc(move.step)}</a>
        <span class="who">${esc(client.name)}, ${esc(lower(job.title))}</span><span class="amount${['idea', 'proposal'].includes(job.stage) ? ' early' : ''}">${stakeText(job)}</span>
        <button class="btn" data-act="${button[0]}" data-id="${job.id}" aria-label="${button[1]}: ${esc(move.step)}, ${esc(client.name)}">${button[1]}</button></li>`;
}

function jobName(job, i) {
    const client = clientOf(job.client_id), move = nextMove(job, S.today), early = ['idea', 'proposal'].includes(job.stage), amount = move ? stakeText(job, ' de ') : amountOf(job) ? money(amountOf(job)) : '';
    return `<li data-fila="${job.id}" class="t${move?.late ? 0 : Math.min(i, 5)}"><a href="#/trabajo/${job.id}">${esc(client.name)}<span class="vh">, ${esc(job.title)}</span></a>
        <div><b>${esc(move ? move.step : job.title)}</b><span>${move ? tag(move) : stageName(job.stage)}${amount ? `${move?.late && !move.planned ? '&ensp;' : early ? '. ' : ', '}${amount}` : ''}</span></div></li>`;
}

function payRow(pay, job, wide = false) {
    const late = !pay.paid_on && pay.due && pay.due < S.today && ['active', 'delivered', 'closed'].includes(job.stage);
    const when = pay.paid_on ? `Cobrado el ${shortDate(pay.paid_on)}` : pay.due ? (late ? `<i class="tag">Venció el ${shortDate(pay.due)}</i>` : `Para el ${shortDate(pay.due)}`) : 'Sin fecha';
    const who = clientOf(job.client_id).name;
    return `<li data-fila="${pay.id}" class="${pay.paid_on ? 'paid' : ''}"><div>${wide ? `<a href="#/trabajo/${job.id}">${esc(who)}</a><span>${esc(pay.label)}, ${esc(lower(job.title))}</span>` : `<button class="link" data-act="pay-edit" data-id="${pay.id}" aria-label="Editar ${esc(pay.label)}">${esc(pay.label)}</button>`}<span>${when}</span></div>
        <b>${money(pay.amount)}</b><button class="btn" data-act="pay" data-id="${pay.id}" aria-label="${pay.paid_on ? 'Deshacer el cobro de' : 'Marcar como cobrado'} ${esc(pay.label)}, ${esc(who)}">${pay.paid_on ? 'Deshacer' : 'Ya cobrado'}</button></li>`;
}

function writer(job, client) {
    const draft = drafts.get(job.id), kind = draft?.kind || pickTemplate(job, S.today);
    const made = message(kind, { job, client, user: S.user, today: S.today });
    return `<form class="paper writer" data-job="${job.id}"><div class="field inline"><label for="w-kind">Mensaje</label><select id="w-kind">${options(TEMPLATES, kind)}</select></div>
        <label class="vh" for="w-text">Texto del mensaje</label><textarea id="w-text" rows="11">${esc(draft?.text ?? made.text)}</textarea>
        <div class="foot"><a class="btn ink" id="w-mail">Abrir en el correo</a><a class="btn" id="w-wa" target="_blank" rel="noopener">WhatsApp</a><button type="button" class="btn" data-act="copy"><span>Copiar</span></button><button type="button" class="btn end" data-act="sent" data-id="${job.id}">Ya lo he enviado</button></div>
        <p class="hint" id="w-hint"></p></form>`;
}

// Los enlaces de correo y WhatsApp siguen al texto que se está escribiendo.
function syncWriter() {
    const form = $('.writer');
    if (!form) return;
    const job = jobOf(form.dataset.job), client = clientOf(job.client_id), text = $('#w-text').value;
    const { subject } = message($('#w-kind').value, { job, client, user: S.user, today: S.today }), phone = whatsappNumber(client.phone);
    $('#w-mail').href = `mailto:${encodeURIComponent(client.email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`;
    $('#w-wa').href = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
    const lacks = [!client.email && 'correo', !phone && 'teléfono'].filter(Boolean);
    $('#w-hint').innerHTML = lacks.length ? `Falta el ${lacks.join(' y el ')} de ${esc(client.name)}. <a href="#/cliente/${client.id}">Añadir</a>` : '';
}

let uid = 0;
function input(name, label, value = '', attrs = '', hint = '') {
    const id = `f${++uid}`;
    return `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${name}" value="${esc(value)}" ${attrs} aria-invalid="false" data-error="${id}e"${hint ? ` aria-describedby="${id}h"` : ''}>${hint ? `<p class="hint" id="${id}h">${hint}</p>` : ''}<p class="error" id="${id}e"></p></div>`;
}
function area(name, label, value = '', hint = '') {
    const id = `f${++uid}`;
    return `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" name="${name}" rows="4"${hint ? ` aria-describedby="${id}h"` : ''}>${esc(value)}</textarea>${hint ? `<p class="hint" id="${id}h">${hint}</p>` : ''}</div>`;
}
const clientFields = (client = {}) => `${input('name', 'Nombre', client.name, 'required maxlength="120" autocomplete="off" data-msg="Escribe el nombre del cliente"')}
    ${input('contact', 'Persona de contacto', client.contact, 'maxlength="120" autocomplete="off"')}
    <div class="pair">${input('email', 'Correo', client.email, 'type="email" maxlength="160" autocomplete="off" data-msg="Revisa el correo: tiene que llevar @ y dominio"')}${input('phone', 'Teléfono', client.phone, 'type="tel" maxlength="40" autocomplete="off"')}</div>`;
const moneyInput = (name, label, value, attrs = '') => input(name, label, value, `inputmode="decimal" autocomplete="off" data-money ${attrs} data-msg="Escribe una cantidad, por ejemplo 1.200 o 85,50"`);

function lineRow(line = { text: '' }) {
    return `<div class="line">${input('line_text', 'Concepto', line.text, 'maxlength="300" autocomplete="off"')}${moneyInput('line_amount', 'Importe en euros', line.amount ? editable(line.amount) : '')}<button type="button" class="btn icon" data-act="line-off" aria-label="Quitar esta línea"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
}

function jobForm(job) {
    const preset = !job && current.match(/^#\/nuevo\/(\d+)$/), client = job ? clientOf(job.client_id) : preset && clientOf(preset[1]);
    return `<div class="job form-page"><section class="left"><h1 class="big" tabindex="-1">${job ? 'Editar trabajo' : 'Nuevo trabajo'}</h1>
        <p class="under">${job ? `${esc(client.name)}. ${esc(job.title)}` : 'Con el cliente, el nombre y el importe basta para empezar. Lo demás lo puedes completar luego.'}</p>
        <p class="form-total"><span id="f-total"></span></p>${field({ paid: 0, open: 0, late: 0 }, true)}</section>
    <aside class="right"><form class="paper" data-form="job" data-id="${job?.id || ''}" novalidate>
        ${input('client', 'Cliente', client?.name || '', `list="clients" required maxlength="120" autocomplete="off" data-msg="Elige un cliente o escribe uno nuevo"`, 'Si no está en la lista, se crea al guardar.')}
        <datalist id="clients">${S.clients.map(item => `<option value="${esc(item.name)}"></option>`).join('')}</datalist>
        ${input('title', 'Trabajo', job?.title, 'required maxlength="160" autocomplete="off" data-msg="Ponle un nombre al trabajo"')}
        <fieldset class="seg"><legend>Tipo</legend>${KINDS.map(([id, name]) => `<label><input type="radio" name="kind" value="${id}"${id === (job?.kind || 'web') ? ' checked' : ''}><span>${name}</span></label>`).join('')}</fieldset>
        <fieldset class="group"><legend>Presupuesto</legend><div id="lines">${(job?.lines.length ? job.lines : [{ text: '' }]).map(lineRow).join('')}</div><button type="button" class="btn" data-act="line-new">Añadir línea</button>
            <label class="check"><input type="checkbox" name="vat"${job?.vat ? ' checked' : ''}><span>Añadir IVA del ${job?.vat || 21} %</span></label></fieldset>
        ${job ? '' : `<fieldset class="seg"><legend>Cómo se paga</legend>${[['one', 'Todo al entregar'], ['half', 'Mitad y mitad'], ['none', 'Lo reparto luego']].map(([id, name], i) => `<label><input type="radio" name="split" value="${id}"${i ? '' : ' checked'}><span>${name}</span></label>`).join('')}</fieldset>
        <div class="field"><label for="f-stage">Fase</label><select id="f-stage" name="stage">${options(STAGES.slice(0, 4), 'idea')}</select></div>
        <div class="pair">${input('next_step', 'Próximo paso', '', 'maxlength="200" autocomplete="off" placeholder="Enviar la propuesta"')}${input('next_date', 'Fecha', S.today, 'type="date"')}</div>`}
        ${area('notes', 'Notas', job?.notes)}
        <p class="form-error" role="alert"></p>
        <div class="foot"><button class="btn ink">${job ? 'Guardar cambios' : 'Crear trabajo'}</button><a class="btn" href="${job ? `#/trabajo/${job.id}` : '#/hoy'}">Cancelar</a></div></form></aside></div>`;
}

function gate() {
    const up = gateMode === 'signup', back = gateMode === 'recover', title = up ? 'Crear cuenta' : back ? 'Recuperar la cuenta' : 'Entrar';
    const mode = (id, label) => `<button type="button" class="btn" data-act="gate-mode" data-id="${id}">${label}</button>`;
    return `<div class="job gate"><section class="left"><p class="brand">CobrAF</p><h1 class="big" tabindex="-1">Que no se te pase ningún cobro</h1>
        <p class="under">Tus clientes, tus trabajos y lo que te deben, con el siguiente paso siempre a la vista.</p>
        <div class="campo" data-campo='{"paid":160000,"open":125000,"late":90000}' data-demo><canvas role="img"></canvas></div><p class="hint">Ejemplo: cobrado, pendiente y vencido.</p></section>
    <aside class="right"><form class="paper" data-form="gate" novalidate><h2>${title}</h2>
        ${back ? '<p class="hint">Escribe el código que guardaste al crear la cuenta y elige una contraseña nueva.</p>' : ''}
        ${up && invited ? input('invite', 'Código de invitación', '', 'autocomplete="off" spellcheck="false" required data-msg="Escribe el código que te han dado"', 'De momento sólo se entra con invitación.') : ''}
        ${up ? input('name', 'Nombre', '', 'autocomplete="name" maxlength="60"') : ''}
        ${input('username', 'Correo', '', 'type="email" autocomplete="username" spellcheck="false" required data-msg="Escribe tu correo, con @ y dominio"')}
        ${back ? input('code', 'Código de recuperación', '', 'autocomplete="off" autocapitalize="characters" spellcheck="false" required data-msg="Escribe el código de recuperación"') : ''}
        ${input('password', back ? 'Contraseña nueva' : 'Contraseña', '', `type="password" autocomplete="${up || back ? 'new-password' : 'current-password'}" minlength="8" required data-msg="La contraseña tiene al menos 8 caracteres"`, up || back ? 'Al menos 8 caracteres.' : '')}
        <p class="form-error" role="alert"></p><div class="foot"><button class="btn ink">${back ? 'Cambiar y entrar' : title}</button>${gateMode === 'login' ? (closed ? '' : mode('signup', 'Crear una cuenta')) + mode('recover', 'He olvidado la contraseña') : mode('login', back ? 'Volver' : 'Ya tengo cuenta')}</div>
        <p class="hint">${up ? 'Al crear la cuenta aceptas cómo se tratan tus datos. ' : ''}<a href="privacidad/">Privacidad</a></p></form></aside></div>`;
}

// ---------- pintar ----------

function render() {
    $('#sample').hidden = !S?.clients.some(client => client.sample);
    if (!S) { bar.hidden = true; paint('gate', gate()); return; }
    bar.hidden = false;
    const [, view = 'hoy', id, sub] = (location.hash || '#/hoy').split('/');
    current = location.hash || '#/hoy';
    const name = sub && views[sub] ? sub : views[view] ? view : 'hoy';
    paint(current, views[name](id));
    const section = { trabajo: 'trabajos', cliente: 'clientes', nuevo: '', admin: 'cuenta' }[view] ?? view;
    for (const link of document.querySelectorAll('[data-nav]')) {
        if (link.dataset.nav === section) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    }
    if (name === 'trabajo' && jobOf(id)) { syncWriter(); loadEvents(id); }
    if (name === 'nuevo' || name === 'editar') syncTotal();
    if (name === 'admin' && S.user.admin && !admin) attempt(() => administer('GET', '/admin'));
    if (name !== 'admin') admin = null;
}

// Cómo volver a encontrar un botón después de repintar.
const handle = el => el?.dataset?.act && `[data-act="${el.dataset.act}"]${el.dataset.id ? `[data-id="${el.dataset.id}"]` : ''}`;

let painted = '';
const ORDER = ['hoy', 'trabajos', 'clientes', 'cobros', 'cuenta', 'admin', 'trabajo', 'cliente', 'nuevo'];
const depth = route => ORDER.indexOf(route.split('/')[1]) + route.split('/').length / 10;
function paint(route, html) {
    const same = painted === route, active = document.activeElement, keep = same && handle(active);
    const lost = same && main.contains(active);
    const draw = () => { main.innerHTML = html; };
    if (same) repintarFilas(main, draw); else draw();
    // Entre secciones, la pantalla nueva entra desde el lado al que vas en el menú.
    const going = same || !painted || route === 'gate' || painted === 'gate' ? '' : depth(route) >= depth(painted) ? 'pasa-adelante' : 'pasa-atras';
    main.className = route === 'gate' ? 'is-gate' : going;
    const first = !painted;
    painted = route;
    document.title = route === 'gate' || route === '#/hoy' ? 'CobrAF' : `${$('h1', main)?.textContent || ''} · CobrAF`;
    mountField(route, same);
    if (!same) { scrollTo(0, 0); if (route !== 'gate' && !first) $('h1', main)?.focus({ preventScroll: true }); }
    else if (lost) ((keep && $(keep, main)) || $('h1', main))?.focus({ preventScroll: true });
}

// El lienzo se conserva entre repintados de la misma pantalla: así los píxeles viajan en vez de saltar.
function mountField(route, same) {
    const place = $('[data-campo]', main);
    if (campo && !(same && place)) { campo.field.destroy(); campo = null; }
    if (!place) return;
    const data = JSON.parse(place.dataset.campo);
    if (campo) place.replaceWith(campo.wrap);
    else campo = { wrap: place, field: new Campo($('canvas', place), { max: place.matches('.small') ? 2400 : 4200, onLayout: layoutLegend }) };
    campo.field.set(data, same);
}

// Cada texto de la leyenda nace donde empieza su tramo, sin pisar a los demás ni salirse.
function layoutLegend({ unit, openAt, lateAt, width }) {
    const note = $('#unit'), items = [...main.querySelectorAll('[data-leg]')];
    if (note) note.textContent = unit ? `${unitText(unit)}.` : '';
    const wants = { paid: 0, open: openAt, late: lateAt }, sizes = items.map(item => item.offsetWidth), at = [];
    items.forEach((item, i) => { at[i] = Math.max(wants[item.dataset.leg], i ? at[i - 1] + sizes[i - 1] + 14 : 0); });
    for (let i = items.length - 1, limit = width; i >= 0; i--) { at[i] = Math.max(0, Math.min(at[i], limit - sizes[i])); limit = at[i] - 14; }
    items.forEach((item, i) => { item.style.left = `${at[i]}px`; });
}

async function loadEvents(id) {
    try {
        const { events } = await api('GET', `/jobs/${id}/events`), list = $('#events');
        if (!list || !current.startsWith(`#/trabajo/${id}`)) return;
        list.innerHTML = events.map(event => {
            const day = new Intl.DateTimeFormat('en-CA', { timeZone: S.user.tz }).format(event.created);
            return `<li><time datetime="${day}">${shortDate(day)}</time><span>${esc(event.text)}</span></li>`;
        }).join('');
        list.removeAttribute('aria-busy');
    } catch (error) { const list = $('#events'); if (list) { list.removeAttribute('aria-busy'); list.innerHTML = `<li>${esc(error.message)}</li>`; } }
}

// ---------- diálogos ----------

function openDialog(title, body, submit, { action = 'Guardar', extra = '', cancel = true } = {}) {
    dlg.innerHTML = `<form class="paper" novalidate><h2 id="dlg-title">${title}</h2>${body}<p class="form-error" role="alert"></p><div class="foot"><button class="btn ink">${action}</button>${cancel ? '<button type="button" class="btn" data-close>Cancelar</button>' : ''}${extra}</div></form>`;
    const form = $('form', dlg);
    if (cancel) $('[data-close]', dlg).onclick = () => dlg.close();
    dlg.oncancel = event => { if (!cancel) event.preventDefault(); };
    form.onsubmit = event => { event.preventDefault(); send(form, async () => { await submit(form); dlg.close(); }); };
    const opener = handle(document.activeElement);
    // El repintado se lleva por delante el botón que abrió el diálogo: se busca el nuevo.
    dlg.onclose = () => { if (!main.contains(document.activeElement) || document.activeElement === main) ((opener && $(opener, main)) || $('h1', main))?.focus({ preventScroll: true }); };
    dlg.showModal();
    ($('input:not([type=date]), textarea', form) || $('.btn', form)).focus();
}

function stepDialog(job, done) {
    const suggest = done && job.next_step ? { idea: 'Enviar la propuesta', proposal: 'Preguntar por la propuesta', active: '', delivered: 'Comprobar el pago' }[job.stage] ?? '' : job.next_step;
    const date = done ? addDays(S.today, job.stage === 'proposal' ? 7 : 3) : job.next_date || S.today;
    openDialog(done && job.next_step ? '¿Qué toca después?' : 'Próximo paso',
        `${done && job.next_step ? `<p class="hint">«${esc(job.next_step)}» queda apuntado como hecho.</p>` : ''}
        ${input('next_step', 'Paso', suggest, 'required maxlength="200" autocomplete="off" data-msg="Escribe qué toca hacer"')}${input('next_date', 'Fecha', date, 'type="date" required data-msg="Pon una fecha"')}
        <div class="quick" role="group" aria-label="Fechas rápidas">${[[0, 'Hoy'], [1, 'Mañana'], [3, 'En 3 días'], [7, 'En una semana']].map(([n, name]) => `<button type="button" class="btn" data-act="quick" data-id="${addDays(S.today, n)}">${name}</button>`).join('')}</div>`,
        form => change('PATCH', `/jobs/${job.id}`, { next_step: form.next_step.value, next_date: form.next_date.value, done }));
}

function payDialog(job, pay) {
    const left = Math.max(0, totals(job).total - sum(job.payments, item => item.amount));
    openDialog(pay ? 'Editar pago' : 'Añadir pago',
        `${input('label', 'Concepto', pay?.label || (job.payments.length ? 'Siguiente pago' : 'Pago único'), 'maxlength="80" autocomplete="off"')}<div class="pair">${moneyInput('amount', 'Importe en euros', pay ? editable(pay.amount) : left ? editable(left) : '', 'required')}${input('due', 'Vence el', pay?.due || '', 'type="date"')}</div>`,
        form => {
            const body = { label: form.label.value, amount: parseMoney(form.amount.value), due: form.due.value || null };
            return pay ? change('PATCH', `/payments/${pay.id}`, body) : change('POST', `/jobs/${job.id}/payments`, body);
        }, { extra: pay ? `<button type="button" class="btn end" data-act="pay-delete" data-id="${pay.id}">Borrar pago</button>` : '' });
}

// El código sólo se ve aquí: en el servidor queda su huella.
function recoveryDialog(code) {
    openDialog('Guarda tu código de recuperación', `<p>Es la única forma de volver a entrar si olvidas la contraseña. No se vuelve a enseñar.</p><p class="code">${esc(code)}</p>`,
        async () => {}, { action: 'Ya lo he guardado', extra: `<button type="button" class="btn" data-act="copy-code" data-id="${esc(code)}">Copiar</button>`, cancel: false });
}

function confirmDialog(title, text, action, work) {
    openDialog(title, `<p>${text}</p>`, work, { action });
}

// ---------- formularios ----------

const announcer = $('#announcer');
let announceTimer;

// El error se enseña al salir del campo o al enviar, nunca mientras se escribe por primera vez.
function check(el, announce) {
    if (!el.dataset?.error) return true;
    const bad = !el.validity.valid || (el.dataset.money !== undefined && el.value.trim() && !parseMoney(el.value) && parseMoney(el.value) !== 0), box = document.getElementById(el.dataset.error);
    const ids = (el.getAttribute('aria-describedby') || '').split(' ').filter(id => id && id !== el.dataset.error);
    if (bad) ids.push(el.dataset.error);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' ')); else el.removeAttribute('aria-describedby');
    el.setAttribute('aria-invalid', String(bad));
    box.textContent = bad ? el.dataset.msg || 'Revisa este campo' : '';
    clearTimeout(announceTimer);
    if (announce) announceTimer = setTimeout(() => { announcer.textContent = bad ? `${el.labels[0].textContent}: ${box.textContent}` : ''; }, 500);
    return !bad;
}

async function send(form, work) {
    const wrong = [...form.elements].filter(el => el.dataset?.error && !check(el));
    if (wrong.length) { wrong[0].focus(); agitar(wrong[0]); return; }
    const button = $('.foot .btn, .btn:not([type=button])', form), error = $('.form-error', form);
    if (button.getAttribute('aria-busy') === 'true') return;
    button.setAttribute('aria-busy', 'true');
    if (error) error.textContent = '';
    try { await work(); } catch (problem) { if (error?.isConnected) error.textContent = problem.message; else say(problem.message); }
    button.removeAttribute('aria-busy');
}

function readLines(form) {
    const texts = [...form.querySelectorAll('[name=line_text]')], amounts = [...form.querySelectorAll('[name=line_amount]')];
    return texts.map((el, i) => ({ text: el.value.trim(), amount: parseMoney(amounts[i].value) || 0 })).filter(line => line.text || line.amount);
}
const vatOf = form => form.vat.checked ? jobOf(form.dataset.id)?.vat || 21 : 0;

function syncTotal() {
    const form = $('[data-form=job]');
    if (!form) return;
    const { total } = totals({ lines: readLines(form), vat: vatOf(form) });
    $('#f-total').textContent = money(total);
    campo?.field.set({ paid: 0, open: total, late: 0 });
}

const submits = {
    async gate(form) {
        const path = { login: '/login', signup: '/signup', recover: '/recover' }[gateMode];
        const { recovery } = await api('POST', path, { ...Object.fromEntries(new FormData(form)), tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
        gateMode = 'login';
        await api('GET', '/state');
        render();
        if (recovery) recoveryDialog(recovery);
    },
    async job(form) {
        const id = Number(form.dataset.id), name = form.client.value.trim(), known = S.clients.find(client => client.name.toLowerCase() === name.toLowerCase());
        const body = { ...(known ? { client_id: known.id } : { client: { name } }), title: form.title.value, kind: form.kind.value, lines: readLines(form), vat: vatOf(form), notes: form.notes.value };
        if (id) await api('PATCH', `/jobs/${id}`, body);
        else {
            const { total } = totals(body), half = Math.round(total / 2), split = form.split.value;
            Object.assign(body, { stage: form.stage.value, next_step: form.next_step.value, next_date: form.next_step.value.trim() ? form.next_date.value || null : null });
            body.payments = !total || split === 'none' ? [] : split === 'half' ? [{ label: 'Al empezar', amount: half }, { label: 'Al entregar', amount: total - half }] : [{ label: 'Al entregar', amount: total }];
            body.payments = body.payments.filter(pay => pay.amount);
        }
        const made = id || (await api('POST', '/jobs', body)).id;
        location.hash = `#/trabajo/${made}`;
        say(id ? 'Cambios guardados' : 'Trabajo creado');
    },
    async client(form) {
        await change('PATCH', `/clients/${form.dataset.id}`, Object.fromEntries(new FormData(form)));
        say('Datos guardados');
    },
    async log(form) {
        const text = form.log.value.trim();
        if (text) await change('PATCH', `/jobs/${form.dataset.id}`, { log: text });
        $('#log')?.focus();
    },
    async me(form) { await change('PATCH', '/me', { name: form.name.value, biz: form.biz.value }); say('Datos guardados'); },
    async password(form) {
        await change('PUT', '/password', { current: form.current.value, password: form.password.value });
        say('Contraseña cambiada. Se han cerrado las demás sesiones.');
    },
    async recovery(form) { const { recovery } = await change('POST', '/recovery', { password: form.password.value }); recoveryDialog(recovery); },
    async libretaf(form) {
        const key = form.key?.value.trim() || '';
        if (form.key && !key) throw new Error('Pega la clave que has creado en LibretAF');
        await change('PUT', '/libretaf', { key });
        say(key ? 'LibretAF conectada' : 'LibretAF desconectada');
    },
    async 'account-delete'(form) {
        await api('DELETE', '/account', { password: form.password.value });
        S = null; location.hash = ''; render(); say('Cuenta borrada');
    }
};

// ---------- acciones ----------

const acts = {
    filter(el) { filters[el.dataset.key] = el.dataset.id; render(); $(`[data-key="${el.dataset.key}"][data-id="${el.dataset.id}"]`)?.focus(); },
    write(el) { location.hash = `#/trabajo/${el.dataset.id}`; addEventListener('hashchange', () => { const box = $('#w-text'); box?.focus({ preventScroll: true }); box?.scrollIntoView({ block: 'nearest' }); }, { once: true }); },
    done: el => stepDialog(jobOf(el.dataset.id), true),
    step: el => stepDialog(jobOf(el.dataset.id), false),
    async stage(el) {
        const [id, stage] = el.dataset.id.split(':'), job = jobOf(id);
        if (stage === job.stage) return;
        await change('PATCH', `/jobs/${id}`, { stage });
        say(`Pasa a ${lower(stageName(stage))}`, () => change('PATCH', `/jobs/${id}`, { stage: job.stage, next_step: job.next_step, next_date: job.next_date }));
    },
    quick(el) { const date = el.form.next_date; date.value = el.dataset.id; check(date); },
    async pay(el) {
        const id = Number(el.dataset.id), job = S.jobs.find(item => item.payments.some(pay => pay.id === id)), pay = job.payments.find(item => item.id === id);
        const flip = paid_on => change('PATCH', `/payments/${id}`, { paid_on });
        // En el móvil el campo queda más arriba: se trae a la vista para ver el cobro.
        if (current.startsWith('#/trabajo/') && campo && campo.wrap.getBoundingClientRect().bottom < 60) campo.wrap.scrollIntoView({ block: 'center' });
        const { closed } = await flip(pay.paid_on ? null : S.today);
        if (pay.paid_on) say('Cobro deshecho');
        else say(`${money(pay.amount)} cobrados de ${clientOf(job.client_id).name}${closed ? '. Trabajo cerrado' : ''}`, async () => {
            await flip(null);
            if (closed && job.next_step) await change('PATCH', `/jobs/${job.id}`, { next_step: job.next_step, next_date: job.next_date });
        });
    },
    'pay-new': el => payDialog(jobOf(el.dataset.id)),
    'pay-edit'(el) { const id = Number(el.dataset.id), job = S.jobs.find(item => item.payments.some(pay => pay.id === id)); payDialog(job, job.payments.find(pay => pay.id === id)); },
    async 'pay-delete'(el) { await salir($(`.pays [data-fila="${el.dataset.id}"]`)); await change('DELETE', `/payments/${el.dataset.id}`); dlg.close(); say('Pago borrado'); },
    async libretaf(el) { await change('POST', `/jobs/${el.dataset.id}/libretaf`); say('Tarea guardada en LibretAF'); },
    async copy(el) { await navigator.clipboard.writeText($('#w-text').value); cambiarTexto($('span', el), 'Copiado', 1500); say('Mensaje copiado'); },
    async sent(el) {
        const job = jobOf(el.dataset.id), kind = TEMPLATES.find(item => item[0] === $('#w-kind').value)[1];
        await api('PATCH', `/jobs/${job.id}`, { log: `Mensaje enviado: ${lower(kind)}` });
        drafts.delete(job.id); render(); stepDialog(jobOf(job.id), true);
    },
    'job-delete'(el) {
        const job = jobOf(el.dataset.id);
        confirmDialog('Borrar el trabajo', `Se borran «${esc(job.title)}», sus pagos y su historial. No se puede deshacer. Si no salió, puedes ponerlo en la fase «Perdido» y conservarlo.`, 'Borrar trabajo', async () => { await api('DELETE', `/jobs/${job.id}`); location.hash = '#/trabajos'; say('Trabajo borrado'); });
    },
    'client-new': () => openDialog('Añadir cliente', clientFields(), async form => { const { id } = await api('POST', '/clients', Object.fromEntries(new FormData(form))); location.hash = `#/cliente/${id}`; }),
    'client-delete'(el) { const client = clientOf(el.dataset.id); confirmDialog('Borrar el cliente', `Se borran los datos de ${esc(client.name)}. No se puede deshacer.`, 'Borrar cliente', async () => { await api('DELETE', `/clients/${client.id}`); location.hash = '#/clientes'; say('Cliente borrado'); }); },
    'line-new'() { $('#lines').insertAdjacentHTML('beforeend', lineRow()); $('#lines .line:last-child input').focus(); },
    'line-off'(el) { const row = el.closest('.line'); if ($('#lines').children.length > 1) row.remove(); else row.querySelectorAll('input').forEach(box => { box.value = ''; }); syncTotal(); $('[data-act=line-new]').focus(); },
    async sample() { await change('POST', '/sample'); say('Ejemplo cargado. Puedes quitarlo en Cuenta.'); },
    'sample-off': () => confirmDialog('Quitar los datos de ejemplo', 'Se borran los clientes de ejemplo y todos sus trabajos, también los que hayas añadido a esos clientes.', 'Quitar el ejemplo', async () => { await change('DELETE', '/sample'); say('Ejemplo quitado'); }),
    async 'admin-signup'() { await administer('PUT', '/admin/signup', { closed: !admin.closed }); say(admin.closed ? 'Registro cerrado' : 'Registro abierto'); },
    'admin-remove'(el) {
        const user = admin.users.find(item => item.id === el.dataset.id);
        confirmDialog('Borrar la cuenta', `Se borran la cuenta ${esc(user.username)} y todos sus clientes, trabajos y pagos. No se puede deshacer.`, 'Borrar la cuenta', async () => { await administer('DELETE', `/admin/users/${user.id}`); say('Cuenta borrada'); });
    },
    async logout() { await api('POST', '/logout'); S = null; drafts.clear(); location.hash = ''; render(); },
    async 'copy-code'(el) { await navigator.clipboard.writeText(el.dataset.id); say('Código copiado'); },
    'gate-mode'(el) { gateMode = el.dataset.id; const mail = $('[name=username]').value; render(); $('[name=username]').value = mail; $('.paper input').focus(); },
    print: () => print()
};

mirar(main);

document.addEventListener('click', event => {
    const el = event.target.closest('[data-act]');
    if (el) attempt(() => acts[el.dataset.act](el), el);
});
document.addEventListener('submit', event => {
    const form = event.target, name = form.dataset.form;
    if (form.closest('dialog')) return;
    event.preventDefault();
    if (name) send(form, () => submits[name](form));
});
document.addEventListener('change', event => {
    const el = event.target;
    if (el.id === 'w-kind') { const id = Number(el.closest('form').dataset.job), job = jobOf(id); drafts.set(id, { kind: el.value }); $('#w-text').value = message(el.value, { job, client: clientOf(job.client_id), user: S.user, today: S.today }).text; syncWriter(); }
    if (el.name === 'vat') syncTotal();
});
document.addEventListener('input', event => {
    const el = event.target;
    if (el.id === 'w-text') { drafts.set(Number(el.closest('form').dataset.job), { kind: $('#w-kind').value, text: el.value }); syncWriter(); }
    if (el.getAttribute('aria-invalid') === 'true') check(el);
    if (el.name === 'line_amount') syncTotal();
});
document.addEventListener('focusout', event => { if (event.target.dataset?.error && event.target.value) check(event.target, true); });
addEventListener('hashchange', render);
// Al volver a la pestaña se refresca: puede haber cambios de otro dispositivo o ser otro día.
document.addEventListener('visibilitychange', () => {
    const writing = document.activeElement?.matches?.('input, textarea, select') || dlg.open || $('[data-form=job]');
    if (!document.hidden && S && !writing) api('GET', '/state').then(render).catch(() => {});
});

// ---------- arranque ----------

try { await api('GET', '/state'); render(); } catch (error) {
    if (error.status === 401) { ({ invite: invited, closed } = await api('GET', '/gate').catch(() => ({}))); render(); }
    else { main.innerHTML = `<section class="wrap start"><h1 class="big">No se ha podido abrir</h1><p class="under">${esc(error.message)}</p><div class="acts"><a class="btn pri" href="">Probar otra vez</a></div></section>`; }
}
