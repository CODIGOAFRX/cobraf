// Prueba la API contra el servidor local: node test/api.mjs [url]. Crea cuentas de prueba y las borra.
import assert from 'node:assert/strict';
const base = `${process.argv[2] || 'http://localhost:8791'}/proyecto/cobraf/api`;
const person = () => {
    let cookie = '';
    return async (method, path, body, headers = { 'X-CobrAF': '1' }) => {
        const response = await fetch(base + path, { method, headers: { ...headers, cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
        const set = response.headers.get('set-cookie');
        if (set) cookie = set.split(';')[0];
        return { status: response.status, ...(await response.json()) };
    };
};
const password = `prueba-${crypto.randomUUID()}`, mail = () => `prueba-${crypto.randomUUID().slice(0, 8)}@ejemplo.es`;
const ana = person(), leo = person();
const ok = (name, value) => { assert.ok(value, name); console.log('bien:', name); };

ok('sin sesión no se ve nada', (await ana('GET', '/state')).status === 401);
ok('sin la cabecera propia se rechaza', (await ana('POST', '/signup', {}, {})).status === 403);
const signup = await ana('POST', '/signup', { username: mail(), password, name: 'Ana' });
if (signup.status === 429) { console.log('Límite de altas por día alcanzado en local: borra .wrangler/state o espera.'); process.exit(1); }
ok('alta, con código de recuperación', signup.status === 201 && /^(\w{5}-){4}\w{5}$/.test(signup.recovery));
ok('alta de otra persona', (await leo('POST', '/signup', { username: mail(), password })).status === 201);
try {
    let s = await ana('GET', '/state');
    ok('cuenta vacía', s.jobs.length === 0 && s.clients.length === 0);
    s = await ana('POST', '/sample');
    ok('ejemplo: 6 trabajos', s.status === 201 && s.jobs.length === 6);
    ok('el ejemplo no se carga dos veces', (await ana('POST', '/sample')).status === 409);
    s = await ana('POST', '/jobs', { client: { name: 'Bar Nilo' }, title: 'Carta digital', kind: 'web', stage: 'delivered', next_step: 'Cobrar', next_date: s.today, lines: [{ text: 'Carta', amount: 30050 }], payments: [{ label: 'Único', amount: 30050 }] });
    const id = s.id, job = () => s.jobs.find(item => item.id === id);
    ok('trabajo nuevo con cliente nuevo', s.status === 201 && job().payments[0].amount === 30050);
    s = await ana('PATCH', `/payments/${job().payments[0].id}`, { paid_on: s.today });
    ok('entregado y cobrado: se cierra y se queda sin próximo paso', s.closed && job().stage === 'closed' && job().next_step === '');
    s = await ana('PATCH', `/payments/${job().payments[0].id}`, { paid_on: null });
    ok('deshacer el cobro lo reabre', job().stage === 'delivered');
    s = await ana('PATCH', `/jobs/${id}`, { next_step: 'Llamar', next_date: '2027-01-08' });
    s = await ana('PATCH', `/jobs/${id}`, { done: true, next_step: 'Volver a llamar', next_date: '2027-01-15' });
    const { events } = await ana('GET', `/jobs/${id}/events`);
    ok('el historial apunta lo hecho', events[0].text === 'Hecho: Llamar');
    ok('importe con decimales de más, rechazado', (await ana('POST', `/jobs/${id}/payments`, { amount: 10.5 })).status === 400);
    ok('fecha imposible, rechazada', (await ana('PATCH', `/jobs/${id}`, { next_date: '2027-02-30' })).status === 400);
    ok('cliente inexistente, rechazado', (await ana('PATCH', `/jobs/${id}`, { client_id: 99999 })).status === 404);
    ok('cliente repetido, rechazado', (await ana('POST', '/clients', { name: 'bar nilo' })).status === 409);
    ok('no se borra un cliente con trabajos', (await ana('DELETE', `/clients/${job().client_id}`)).status === 409);
    ok('otra cuenta no ve ni toca este trabajo', (await leo('GET', '/state')).jobs.length === 0 && (await leo('PATCH', `/jobs/${id}`, { title: 'Mío' })).status === 404);
    ok('LibretAF sin clave avisa', (await ana('POST', `/jobs/${id}/libretaf`)).status === 409);
    ok('clave de LibretAF con otra forma, rechazada', (await ana('PUT', '/libretaf', { key: 'hola' })).status === 400);
    s = await ana('DELETE', '/sample');
    ok('quien no administra no llega a la administración', (await ana('GET', '/admin')).status === 404 && (await ana('PUT', '/admin/signup', { closed: true })).status === 404 && (await ana('PATCH', '/me', { name: 'Ana', admin: 1 })).user.admin === false);
    ok('quitar el ejemplo respeta lo tuyo', s.jobs.length === 1 && s.clients.length === 1);
    ok('la exportación lleva todo', (await ana('GET', '/export')).events.length > 0);
    s = await ana('DELETE', `/jobs/${id}`);
    ok('borrar el trabajo', s.jobs.length === 0);
    // Contraseña y recuperación, con otro dispositivo abierto a la vez.
    const other = person(), name = s.user.username, second = `otra-${crypto.randomUUID()}`;
    await other('POST', '/login', { username: name, password });
    ok('cambiar la contraseña pide la actual', (await ana('PUT', '/password', { current: 'no-es-esta', password: second })).status === 403);
    ok('y la nueva necesita 8 caracteres', (await ana('PUT', '/password', { current: password, password: 'corta' })).status === 400);
    ok('contraseña cambiada, sigo dentro', (await ana('PUT', '/password', { current: password, password: second })).status === 200);
    ok('el otro dispositivo queda fuera', (await other('GET', '/state')).status === 401);
    ok('la contraseña vieja ya no vale', (await other('POST', '/login', { username: name, password })).status === 401);
    ok('un código falso no recupera', (await other('POST', '/recover', { username: name, code: 'AAAAA-AAAAA-AAAAA-AAAAA-AAAAA', password })).status === 403);
    ok('el código de otra persona tampoco', (await other('POST', '/recover', { username: mail(), code: signup.recovery, password })).status === 403);
    const back = await other('POST', '/recover', { username: name.toUpperCase(), code: signup.recovery.toLowerCase().replaceAll('-', ' '), password });
    ok('recuperar con el código, en minúsculas y sin guiones', back.status === 201 && back.recovery !== signup.recovery);
    ok('recuperar cierra las sesiones abiertas', (await ana('GET', '/state')).status === 401);
    ok('el código usado no sirve dos veces', (await ana('POST', '/recover', { username: name, code: signup.recovery, password })).status === 403);
    ok('entrar con la contraseña recuperada', (await ana('POST', '/login', { username: name, password })).status === 201);
    ok('un código nuevo pide la contraseña', (await ana('POST', '/recovery', { password: 'no-es-esta' })).status === 403 && Boolean((await ana('POST', '/recovery', { password })).recovery));
    ok('la cuenta no se borra sin contraseña', (await ana('DELETE', '/account', { password: 'otra' })).status === 403);
} finally {
    for (const who of [ana, leo]) ok('cuenta de prueba borrada', (await who('DELETE', '/account', { password })).ok);
}
ok('tras borrarla no hay sesión', (await ana('GET', '/state')).status === 401);
