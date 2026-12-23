// Worker de CobrAF: sirve la app en /proyecto/cobraf y su API en /proyecto/cobraf/api.
// Cuentas y sesiones en D1; los clientes, trabajos y pagos de cada cuenta, en su Durable Object.

export { Cartera } from './cartera.js';
import {
    API, BASE, HttpError, addDays, adminRemove, adminSignup, adminView, changePassword, cleanText, clearCookie, json, localDate, login, publicUser,
    readJson, recover, renewRecovery, sessionAuth, signup, signupClosed, verifyPassword, withCookie, withHeaders
} from './cuentas.js';

const KINDS = ['web', 'music', 'course', 'other'];
const STAGES = ['idea', 'proposal', 'active', 'delivered', 'closed', 'lost'];
const MAX_CENTS = 100_000_000; // un millón de euros por línea o pago
const LIBRETAF = 'https://www.pedrogomez.dev/proyecto/libretaf/api';

export default {
    // Cada hora: los límites caducados llevan la IP en la clave, y el aviso promete no guardarla más de un día.
    async scheduled(_event, env) {
        await env.DB.prepare('DELETE FROM throttle WHERE reset < ?').bind(Date.now()).run();
    },

    async fetch(request, env, ctx) {
        const url = new URL(request.url);
        // La web principal vive en www: así la cookie de sesión es siempre la misma.
        if (url.hostname === 'pedrogomez.dev') {
            url.hostname = 'www.pedrogomez.dev';
            return Response.redirect(url.toString(), 308);
        }
        if (url.pathname === BASE) return Response.redirect(`${url.origin}${BASE}/`, 308);
        if (!url.pathname.startsWith(`${API}/`)) return env.ASSETS.fetch(request);

        try {
            return withHeaders(await route(request, env, ctx, url.pathname.slice(API.length)));
        } catch (error) {
            if (error instanceof HttpError) return withHeaders(json({ error: error.message }, error.status));
            const known = String(error?.message || '').match(/^(?:Error: )?(4\d\d):(.+)$/s);
            if (known) return withHeaders(json({ error: known[2] }, Number(known[1])));
            console.error(JSON.stringify({ msg: 'error', path: url.pathname, error: String(error?.stack || error) }));
            return withHeaders(json({ error: 'Algo ha fallado en el servidor. Prueba otra vez.' }, 500));
        }
    }
};

async function route(request, env, ctx, path) {
    const method = request.method;
    const writes = method !== 'GET' && method !== 'HEAD';
    // Todo lo que escribe exige una cabecera propia: un formulario de otra web no puede ponerla.
    if (writes && request.headers.get('X-CobrAF') !== '1') throw new HttpError(403, 'Petición rechazada');

    if (path === '/signup' && method === 'POST') return signup(request, env);
    if (path === '/login' && method === 'POST') return login(request, env);
    if (path === '/recover' && method === 'POST') return recover(request, env);
    if (path === '/gate' && method === 'GET') return json({ invite: Boolean(env.INVITE), closed: await signupClosed(env) });

    const auth = await sessionAuth(request, env, ctx);
    const { user } = auth;
    const store = env.CARTERA.getByName(user.id, { locationHint: 'weur' });
    const today = localDate(user.tz);
    const state = async (extra = {}, status = 200) => json({ user: publicUser(user), today, ...(await store.state()), ...extra }, status);
    const at = (pattern, verb) => { const found = method === verb && path.match(pattern); return found ? Number(found[1]) : 0; };
    let id;

    if (path === '/state' && method === 'GET') return state();

    // ---- administración ----
    if (path === '/admin' || path.startsWith('/admin/')) {
        if (!user.admin) throw new HttpError(404, 'No existe');
        if (path === '/admin' && method === 'GET') return adminView(env);
        if (path === '/admin/signup' && method === 'PUT') return adminSignup(request, env);
        const found = path.match(/^\/admin\/users\/([a-f0-9-]{36})$/);
        if (found && method === 'DELETE') return adminRemove(env, found[1]);
        throw new HttpError(404, 'No existe');
    }

    // ---- cuenta ----
    if (path === '/me' && method === 'PATCH') {
        const body = await readJson(request, 8192);
        if (body.name !== undefined) user.name = cleanText(body.name, 60);
        if (body.biz !== undefined) user.biz = cleanText(body.biz, 400, true);
        await env.DB.prepare('UPDATE users SET name = ?, biz = ? WHERE id = ?').bind(user.name, user.biz, user.id).run();
        return state();
    }
    if (path === '/password' && method === 'PUT') { await changePassword(request, env, auth); return state(); }
    if (path === '/recovery' && method === 'POST') {
        const recovery = await renewRecovery(request, env, auth);
        user.recovery_hash = 'nuevo';
        return state({ recovery });
    }
    if (path === '/logout' && method === 'POST') {
        await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(auth.sessionId).run();
        return withCookie(json({ ok: true }), clearCookie());
    }
    if (path === '/account' && method === 'DELETE') {
        const body = await readJson(request, 2048);
        if (!(await verifyPassword(String(body.password || ''), user))) throw new HttpError(403, 'La contraseña no es correcta');
        await store.wipe();
        await env.DB.batch([
            env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
            env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id)
        ]);
        return withCookie(json({ ok: true }), clearCookie());
    }
    if (path === '/export' && method === 'GET') {
        const response = json({ app: 'CobrAF', exported: new Date().toISOString(), amounts: 'céntimos', user: publicUser(user), ...(await store.exportAll()) });
        response.headers.set('Content-Disposition', `attachment; filename="cobraf-${today}.json"`);
        return response;
    }
    if (path === '/sample' && method === 'POST') { await store.loadSample(sampleJobs(today)); return state({}, 201); }
    if (path === '/sample' && method === 'DELETE') { await store.removeSample(); return state(); }

    // ---- LibretAF ----
    if (path === '/libretaf' && method === 'PUT') {
        const { key } = await readJson(request, 1024);
        const clean = cleanText(key, 80);
        if (clean && !/^laf_[a-f0-9]{48}$/.test(clean)) throw new HttpError(400, 'Esa clave no es de LibretAF. Empieza por laf_ y se crea en sus ajustes.');
        if (clean) await libretaf(env, clean, 'GET', '/today');
        await store.setLibretaf(clean);
        return state();
    }
    if ((id = at(/^\/jobs\/(\d+)\/libretaf$/, 'POST'))) {
        const task = await store.libretafTask(id);
        if (!task.key) throw new HttpError(409, 'Conecta LibretAF en Cuenta para mandar tareas');
        if (!task.title) throw new HttpError(409, 'Pon antes un próximo paso');
        const body = { title: task.title, due: task.due, detail: task.detail };
        const saved = (task.taskId && await libretaf(env, task.key, 'PATCH', `/tasks/${task.taskId}`, body, true)) || await libretaf(env, task.key, 'POST', '/tasks', body);
        await store.updateJob(id, { task_id: saved.task.id });
        return state();
    }

    // ---- clientes ----
    if (path === '/clients' && method === 'POST') {
        const made = await store.addClient(clientInput(await readJson(request, 16384), true));
        return state({ id: made }, 201);
    }
    if ((id = at(/^\/clients\/(\d+)$/, 'PATCH'))) { await store.updateClient(id, clientInput(await readJson(request, 16384), false)); return state(); }
    if ((id = at(/^\/clients\/(\d+)$/, 'DELETE'))) { await store.removeClient(id); return state(); }

    // ---- trabajos y pagos ----
    if (path === '/jobs' && method === 'POST') {
        const made = await store.addJob(jobInput(await readJson(request, 65536), true));
        return state({ id: made }, 201);
    }
    if ((id = at(/^\/jobs\/(\d+)$/, 'PATCH'))) { await store.updateJob(id, jobInput(await readJson(request, 65536), false)); return state(); }
    if ((id = at(/^\/jobs\/(\d+)$/, 'DELETE'))) { await store.removeJob(id); return state(); }
    if ((id = at(/^\/jobs\/(\d+)\/events$/, 'GET'))) return json({ events: await store.events(id) });
    if ((id = at(/^\/jobs\/(\d+)\/payments$/, 'POST'))) { await store.addPayment(id, paymentInput(await readJson(request, 4096), true)); return state({}, 201); }
    if ((id = at(/^\/payments\/(\d+)$/, 'PATCH'))) return state(await store.updatePayment(id, paymentInput(await readJson(request, 4096), false)));
    if ((id = at(/^\/payments\/(\d+)$/, 'DELETE'))) { await store.removePayment(id); return state(); }

    throw new HttpError(404, 'No existe');
}

// ---------- validación ----------

function clientInput(body, creating) {
    const out = {};
    if (creating || body.name !== undefined) {
        out.name = cleanText(body.name, 120);
        if (!out.name) throw new HttpError(400, 'Escribe el nombre del cliente');
    }
    if (body.contact !== undefined) out.contact = cleanText(body.contact, 120);
    if (body.email !== undefined) {
        out.email = cleanText(body.email, 160);
        if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(out.email)) throw new HttpError(400, 'Ese correo no parece válido. Revisa que lleve @ y dominio.');
    }
    if (body.phone !== undefined) out.phone = cleanText(body.phone, 40);
    if (body.notes !== undefined) out.notes = cleanText(body.notes, 5000, true);
    return out;
}

function jobInput(body, creating) {
    const out = {};
    if (body.client_id) out.client_id = Number(body.client_id) || 0;
    else if (body.client) out.client = clientInput(body.client, true);
    else if (creating) throw new HttpError(400, 'Elige un cliente o escribe uno nuevo');
    if (creating || body.title !== undefined) {
        out.title = cleanText(body.title, 160);
        if (!out.title) throw new HttpError(400, 'Ponle un nombre al trabajo');
    }
    if (creating || body.kind !== undefined) out.kind = oneOf(body.kind, KINDS, 'Elige un tipo de trabajo');
    if (creating || body.stage !== undefined) out.stage = oneOf(body.stage, STAGES, 'Esa fase no existe');
    if (body.next_step !== undefined) out.next_step = cleanText(body.next_step, 200);
    if (body.next_date !== undefined) out.next_date = date(body.next_date);
    if (body.notes !== undefined) out.notes = cleanText(body.notes, 5000, true);
    if (body.vat !== undefined) {
        out.vat = Number(body.vat);
        if (!Number.isInteger(out.vat) || out.vat < 0 || out.vat > 30) throw new HttpError(400, 'El IVA tiene que estar entre 0 y 30');
    }
    if (body.lines !== undefined) {
        if (!Array.isArray(body.lines) || body.lines.length > 40) throw new HttpError(400, 'Como mucho, 40 líneas por presupuesto');
        out.lines = body.lines.map(line => ({ text: cleanText(line?.text, 300), amount: cents(line?.amount) }));
    }
    if (creating && Array.isArray(body.payments)) out.payments = body.payments.slice(0, 12).map(item => paymentInput(item, true));
    if (!creating && body.done) out.done = true;
    if (!creating && body.log) out.log = cleanText(body.log, 300);
    return out;
}

function paymentInput(body, creating) {
    const out = {};
    if (creating || body.label !== undefined) out.label = cleanText(body.label, 80) || 'Pago';
    if (creating || body.amount !== undefined) {
        out.amount = cents(body.amount);
        if (!out.amount) throw new HttpError(400, 'El importe del pago tiene que ser mayor que cero');
    }
    if (body.due !== undefined) out.due = date(body.due);
    if (body.paid_on !== undefined) out.paid_on = date(body.paid_on);
    return out;
}

function oneOf(value, options, message) {
    if (!options.includes(value)) throw new HttpError(400, message);
    return value;
}

function cents(value) {
    if (!Number.isInteger(value) || value < 0 || value > MAX_CENTS) throw new HttpError(400, 'Revisa el importe: tiene que ser una cantidad en euros');
    return value;
}

function date(value) {
    if (value === null || value === '') return null;
    const text = String(value);
    const parsed = new Date(`${text}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) throw new HttpError(400, 'Esa fecha no es válida');
    return text;
}

// ---------- LibretAF ----------

async function libretaf(env, key, method, path, body, missingIsNull = false) {
    let response;
    try {
        response = await env.LIBRETAF.fetch(`${LIBRETAF}${path}`, {
            method, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined
        });
    } catch {
        throw new HttpError(503, 'LibretAF no responde ahora mismo. Prueba en un rato.');
    }
    if (missingIsNull && response.status === 404) return null;
    if (response.status === 401) throw new HttpError(409, 'LibretAF no acepta la clave. Crea una nueva y ponla en Cuenta.');
    if (!response.ok) throw new HttpError(503, 'LibretAF no ha podido guardar la tarea. Prueba en un rato.');
    return response.json();
}

// ---------- ejemplo ----------

// Clientes inventados, con fechas relativas a hoy para que el ejemplo siempre tenga algo que mover.
function sampleJobs(today) {
    const day = n => addDays(today, n), e = n => n * 100;
    const pay = (label, amount, due, paid) => ({ label, amount: e(amount), due: day(due), paid_on: paid === undefined ? null : day(paid) });
    return [
        { client: { name: 'Estudio Albor', contact: 'Marta', email: 'marta@ejemplo.es', phone: '600 000 001' }, title: 'Web del estudio', kind: 'web', stage: 'delivered', next_step: 'Recordar el segundo pago', next_date: today, lines: [{ text: 'Diseño de la web', amount: e(700) }, { text: 'Desarrollo y publicación', amount: e(1100) }], payments: [pay('Primer pago', 900, -48, -47), pay('Segundo pago', 900, -4)] },
        { client: { name: 'Museo del Agua', contact: 'Julián', email: 'julian@ejemplo.es' }, title: 'Recorrido interactivo', kind: 'web', stage: 'proposal', next_step: 'Preguntar por la propuesta', next_date: today, lines: [{ text: 'Guion y diseño del recorrido', amount: e(1400) }, { text: 'Desarrollo interactivo', amount: e(2800) }], payments: [pay('Al empezar', 2100, 14), pay('Al entregar', 2100, 75)] },
        { client: { name: 'Nara Vidal', contact: 'Nara', phone: '600 000 003' }, title: 'Mezcla del EP, 5 canciones', kind: 'music', stage: 'active', next_step: 'Enviar la revisión 2', next_date: today, lines: [{ text: 'Mezcla de 5 canciones', amount: e(600) }], payments: [pay('Al empezar', 300, -12, -12), pay('Al entregar', 300, 7)] },
        { client: { name: 'Luna Baja', contact: 'Iván', phone: '600 000 004' }, title: 'Mezcla del single', kind: 'music', stage: 'delivered', next_step: 'Pedir el pago', next_date: today, lines: [{ text: 'Mezcla y dos revisiones', amount: e(150) }], payments: [pay('Pago único', 150, 0)] },
        { client: { name: 'Academia Telar', contact: 'Rosa', email: 'rosa@ejemplo.es' }, title: 'Curso de historia textil', kind: 'course', stage: 'active', next_step: 'Entregar el módulo 2', next_date: day(1), lines: [{ text: 'Módulo 1', amount: e(400) }, { text: 'Módulo 2', amount: e(400) }, { text: 'Módulo 3', amount: e(400) }], payments: [pay('Módulo 1', 400, -20, -18), pay('Módulo 2', 400, 24), pay('Módulo 3', 400, 52)] },
        { client: { name: 'Clínica Soler', contact: 'Andrés', email: 'andres@ejemplo.es' }, title: 'Renovación de la web', kind: 'web', stage: 'idea', lines: [{ text: 'Renovación de la web', amount: e(950) }] }
    ];
}
