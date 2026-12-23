// Cuentas, sesiones y utilidades HTTP. Sale de LibretAF, sin las claves de API.

export const BASE = '/proyecto/cobraf';
export const API = `${BASE}/api`;
const COOKIE = 'cobraf';
const YEAR = 365 * 24 * 60 * 60;
const PBKDF2_ITERATIONS = 100000; // el máximo que admite Workers

export function addDays(isoDate, days) {
    const date = new Date(`${isoDate}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}

export function localDate(tz) {
    try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    } catch {
        return new Date().toISOString().slice(0, 10);
    }
}

export function cleanTz(value) {
    const tz = String(value || '').slice(0, 64);
    try {
        new Intl.DateTimeFormat('en', { timeZone: tz });
        return tz;
    } catch {
        throw new HttpError(400, 'Zona horaria desconocida');
    }
}

export function cleanText(value, max, multiline = false) {
    if (value === undefined || value === null) return '';
    let text = String(value).replace(/\r\n/g, '\n');
    text = multiline ? text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '') : text.replace(/[\u0000-\u001f\u007f]/g, ' ');
    text = text.trim();
    if (text.length > max) throw new HttpError(413, `Pasa de ${max} caracteres`);
    return text;
}

export async function signup(request, env) {
    await throttle(env, `signup:${clientIp(request)}`, 5, 24 * 60 * 60, 'Ya se han creado 5 cuentas desde esta red hoy. Prueba mañana.');
    const body = await readJson(request, 2048);
    if (await signupClosed(env)) throw new HttpError(403, 'El registro está cerrado');
    // Con INVITE puesto, el registro está cerrado: hace falta el código. Sin él, está abierto.
    if (env.INVITE && (await sha256(normalCode(body.invite))) !== (await sha256(normalCode(env.INVITE)))) throw new HttpError(403, 'Ese código de invitación no es válido');
    const username = cleanUsername(body.username);
    const password = newPassword(body.password);
    const name = cleanText(body.name, 60);
    const tz = body.tz ? safeTz(body.tz) : 'Europe/Madrid';

    const exists = await env.DB.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first();
    if (exists) throw new HttpError(409, 'Ya hay una cuenta con ese correo. Entra con tu contraseña.');

    const salt = randomHex(16);
    const user = { id: crypto.randomUUID(), username, name, tz, salt, pass_hash: await hashPassword(password, salt) };
    await env.DB.prepare('INSERT INTO users (id, username, name, pass_hash, salt, tz, created) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(user.id, user.username, user.name, user.pass_hash, user.salt, user.tz, Date.now()).run();
    return createSession(env, request, user, await issueRecovery(env, user.id));
}

export async function login(request, env) {
    const body = await readJson(request, 2048);
    const username = String(body.username || '').trim().toLowerCase();
    const user = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
    const ok = user && await verifyPassword(String(body.password || ''), user);
    if (!ok) {
        await throttle(env, `login:${clientIp(request)}`, 10, 15 * 60, 'Demasiados intentos. Espera 15 minutos.');
        throw new HttpError(401, 'El correo o la contraseña no son correctos');
    }
    // El navegador manda su zona horaria al entrar: así «hoy» es su hoy.
    if (body.tz && safeTz(body.tz) !== user.tz) {
        user.tz = safeTz(body.tz);
        await env.DB.prepare('UPDATE users SET tz = ? WHERE id = ?').bind(user.tz, user.id).run();
    }
    return createSession(env, request, user);
}

// ---------- administración ----------

export async function signupClosed(env) {
    return Boolean(await env.DB.prepare("SELECT 1 FROM config WHERE key = 'signup' AND value = 'closed'").first());
}

// Quien administra ve cuentas y fechas. Los clientes y trabajos están en otro sitio y no se tocan aquí.
export async function adminView(env) {
    const rows = await env.DB.prepare(
        'SELECT u.id, u.username, u.name, u.admin, u.created, MAX(s.last_seen) AS seen FROM users u LEFT JOIN sessions s ON s.user_id = u.id GROUP BY u.id ORDER BY u.created DESC LIMIT 1000'
    ).all();
    return json({ closed: await signupClosed(env), users: rows.results.map(row => ({ ...row, admin: Boolean(row.admin) })) });
}

export async function adminSignup(request, env) {
    const { closed } = await readJson(request, 256);
    await env.DB.prepare("INSERT INTO config (key, value) VALUES ('signup', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1").bind(closed ? 'closed' : 'open').run();
    return adminView(env);
}

export async function adminRemove(env, id) {
    const user = await env.DB.prepare('SELECT id, admin FROM users WHERE id = ?').bind(id).first();
    if (!user) throw new HttpError(404, 'Esa cuenta ya no existe');
    if (user.admin) throw new HttpError(409, 'Una cuenta de administrador no se borra desde aquí');
    await env.CARTERA.getByName(id, { locationHint: 'weur' }).wipe();
    await env.DB.batch([
        env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
        env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id)
    ]);
    return adminView(env);
}

// ---------- contraseña y recuperación ----------

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const normalCode = value => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function newPassword(value) {
    const password = String(value || '');
    if (password.length < 8) throw new HttpError(400, 'La contraseña necesita al menos 8 caracteres');
    if (password.length > 200) throw new HttpError(400, 'La contraseña es demasiado larga');
    return password;
}

// Cinco grupos de cinco. En la base sólo queda su huella, así que no se puede volver a enseñar.
async function issueRecovery(env, userId) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(25)), byte => CODE_CHARS[byte % CODE_CHARS.length]).join('').match(/.{5}/g).join('-');
    await env.DB.prepare('UPDATE users SET recovery_hash = ? WHERE id = ?').bind(await sha256(normalCode(code)), userId).run();
    return code;
}

async function savePassword(env, userId, password, keepSession = '') {
    const salt = randomHex(16);
    await env.DB.batch([
        env.DB.prepare('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?').bind(await hashPassword(password, salt), salt, userId),
        env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').bind(userId, keepSession)
    ]);
}

async function confirmPassword(env, user, value) {
    if (await verifyPassword(String(value || ''), user)) return;
    await throttle(env, `clave:${user.id}`, 10, 15 * 60, 'Demasiados intentos. Espera 15 minutos.');
    throw new HttpError(403, 'La contraseña actual no es correcta');
}

// Cambiarla cierra las demás sesiones; la de ahora sigue abierta.
export async function changePassword(request, env, auth) {
    const body = await readJson(request, 2048);
    await confirmPassword(env, auth.user, body.current);
    await savePassword(env, auth.user.id, newPassword(body.password), auth.sessionId);
}

export async function renewRecovery(request, env, auth) {
    const body = await readJson(request, 2048);
    await confirmPassword(env, auth.user, body.password);
    return issueRecovery(env, auth.user.id);
}

// Correo más código: pone la contraseña nueva, cierra todas las sesiones y gasta el código.
export async function recover(request, env) {
    await throttle(env, `recuperar:${clientIp(request)}`, 10, 15 * 60, 'Demasiados intentos. Espera 15 minutos.');
    const body = await readJson(request, 2048);
    const password = newPassword(body.password), hash = await sha256(normalCode(body.code));
    const user = await env.DB.prepare('SELECT * FROM users WHERE username = ? AND recovery_hash = ?').bind(String(body.username || '').trim().toLowerCase(), hash).first();
    if (!user) throw new HttpError(403, 'El correo o el código no son correctos');
    await savePassword(env, user.id, password);
    return createSession(env, request, user, await issueRecovery(env, user.id));
}

export function safeTz(value) {
    try { return cleanTz(value); } catch { return 'Europe/Madrid'; }
}

export async function createSession(env, request, user, recovery) {
    const token = randomHex(32);
    const now = Date.now();
    await env.DB.prepare('INSERT INTO sessions (id, user_id, created, last_seen, agent) VALUES (?, ?, ?, ?, ?)')
        .bind(await sha256(token), user.id, now, now, (request.headers.get('User-Agent') || '').slice(0, 300)).run();
    return withCookie(json({ ok: true, user: publicUser(user), recovery }, 201), sessionCookie(token));
}

export async function sessionAuth(request, env, ctx) {
    const token = readCookie(request, COOKIE);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new HttpError(401, 'Entra para ver tus trabajos');
    const id = await sha256(token);
    const row = await env.DB.prepare(
        'SELECT s.id AS session_id, s.last_seen, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?'
    ).bind(id).first();
    if (!row) throw new HttpError(401, 'Tu sesión se ha cerrado. Vuelve a entrar.');
    if (Date.now() - row.last_seen > 60 * 60 * 1000) {
        ctx.waitUntil(env.DB.prepare('UPDATE sessions SET last_seen = ? WHERE id = ?').bind(Date.now(), id).run());
    }
    return { user: row, sessionId: row.session_id };
}

export function publicUser(user) {
    return { username: user.username, name: user.name || '', tz: user.tz, biz: user.biz || '', recovery: Boolean(user.recovery_hash), admin: Boolean(user.admin) };
}

export class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export async function throttle(env, key, max, windowSeconds, message) {
    const now = Date.now();
    const row = await env.DB.prepare(
        `INSERT INTO throttle (key, count, reset) VALUES (?1, 1, ?2)
         ON CONFLICT(key) DO UPDATE SET
            count = CASE WHEN throttle.reset < ?3 THEN 1 ELSE throttle.count + 1 END,
            reset = CASE WHEN throttle.reset < ?3 THEN ?2 ELSE throttle.reset END
         RETURNING count`
    ).bind(key, now + windowSeconds * 1000, now).first();
    if (row.count > max) throw new HttpError(429, message);
}

export async function hashPassword(password, saltHex) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(saltHex), iterations: PBKDF2_ITERATIONS }, key, 256
    );
    return bytesToHex(new Uint8Array(bits));
}

export async function verifyPassword(password, user) {
    const candidate = hexToBytes(await hashPassword(password, user.salt));
    const stored = hexToBytes(user.pass_hash);
    if (candidate.byteLength !== stored.byteLength) return false;
    return crypto.subtle.timingSafeEqual(candidate, stored);
}

export async function sha256(text) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return bytesToHex(new Uint8Array(digest));
}

export function cleanUsername(value) {
    const email = String(value || '').trim().toLowerCase();
    if (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new HttpError(400, 'Escribe un correo válido');
    return email;
}

export async function readJson(request, maxBytes) {
    const length = Number(request.headers.get('Content-Length') || 0);
    if (length > maxBytes) throw new HttpError(413, 'Demasiado grande');
    const text = await request.text();
    if (text.length > maxBytes) throw new HttpError(413, 'Demasiado grande');
    try {
        const value = JSON.parse(text || '{}');
        return value && typeof value === 'object' ? value : {};
    } catch {
        throw new HttpError(400, 'El cuerpo no es JSON válido');
    }
}

export function readCookie(request, name) {
    for (const part of (request.headers.get('Cookie') || '').split(';')) {
        const [key, ...rest] = part.trim().split('=');
        if (key === name) return rest.join('=');
    }
    return '';
}

export function sessionCookie(token) {
    return `${COOKIE}=${token}; Path=${BASE}; Max-Age=${YEAR}; HttpOnly; Secure; SameSite=Lax`;
}

export function clearCookie() {
    return `${COOKIE}=; Path=${BASE}; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
}

export function withCookie(response, cookie) {
    response.headers.append('Set-Cookie', cookie);
    return response;
}

export function clientIp(request) {
    return request.headers.get('CF-Connecting-IP') || '0.0.0.0';
}

export function randomHex(bytes) {
    return bytesToHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function bytesToHex(bytes) {
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex) {
    const bytes = new Uint8Array(hex.length / 2);
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
    return bytes;
}

export function json(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    });
}

export function withHeaders(response) {
    if (response.status === 101) return response;
    const copy = new Response(response.body, response);
    copy.headers.set('X-Content-Type-Options', 'nosniff');
    copy.headers.set('Referrer-Policy', 'same-origin');
    if (!copy.headers.has('Cache-Control')) copy.headers.set('Cache-Control', 'no-store');
    return copy;
}
