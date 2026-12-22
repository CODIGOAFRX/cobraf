import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../public/proyecto/cobraf/logica.js';

const today = '2026-12-22';
const pay = (amount, due, paid_on = null) => ({ label: 'Pago', amount, due, paid_on });
const job = (over = {}) => ({ id: 1, title: 'Web', kind: 'web', stage: 'active', next_step: '', next_date: null, lines: [], vat: 0, payments: [], ...over });

test('entiende los importes como se escriben en España', () => {
    for (const [text, cents] of [['1800', 180000], ['1.800', 180000], ['1.800,50', 180050], ['1800,5', 180050], ['1800.50', 180050], [' 12 € ', 1200], ['0,1', 10]]) assert.equal(L.parseMoney(text), cents, text);
    for (const bad of ['', 'mil', '-5', '1,234,5', '1.80.0', '12,345']) assert.equal(L.parseMoney(bad), null, bad);
    assert.equal(L.parseMoney(L.editable(180050)), 180050);
});

test('un pago vence al día siguiente de su fecha, no el mismo día', () => {
    assert.equal(L.balance(job({ payments: [pay(100, today)] }), today).late, 0);
    assert.equal(L.balance(job({ payments: [pay(100, '2026-12-21')] }), today).late, 100);
});

test('una propuesta sin aceptar no cuenta como dinero por cobrar', () => {
    const jobs = [job({ stage: 'proposal', payments: [pay(420000, '2026-01-01')] }), job({ payments: [pay(100, null), pay(50, null, today)] })];
    assert.deepEqual(L.overview(jobs, today), { paid: 50, open: 100, late: 0, owing: 1 });
});

test('un trabajo cerrado que aún debe sigue saliendo', () => {
    const closed = job({ stage: 'closed', payments: [pay(100, '2026-12-01')] });
    assert.equal(L.nextMove(closed, today).rank, 0);
    assert.equal(L.nextMove(job({ stage: 'closed' }), today), null);
    assert.equal(L.overview([closed], today).late, 100);
});

test('ordena: vencido, atrasado, hoy, sin paso y lo demás', () => {
    const list = [
        job({ id: 1, next_step: 'a', next_date: '2026-12-30' }), job({ id: 2 }), job({ id: 3, next_step: 'b', next_date: today }),
        job({ id: 4, next_step: 'c', next_date: '2026-12-20' }), job({ id: 5, payments: [pay(1, '2026-12-18')] }), job({ id: 6, stage: 'lost' })
    ];
    assert.deepEqual(L.queue(list, today).map(item => item.job.id), [5, 4, 3, 2, 1]);
});

test('si ya has reclamado un pago y tienes fecha para volver, deja de estar arriba', () => {
    const waiting = job({ payments: [pay(1, '2026-12-18')], next_step: 'Volver a escribir', next_date: '2026-12-27' });
    assert.equal(L.nextMove(waiting, today).rank, 4);
    assert.ok(L.nextMove(waiting, today).late, 'pero sigue avisando de que está vencido');
});

test('en juego: lo que falta por cobrar, o la propuesta entera', () => {
    const payments = [pay(100, null, today), pay(300, null)], lines = [{ amount: 400 }];
    assert.equal(L.atStake(job({ payments, lines }), today), 300);
    assert.equal(L.atStake(job({ payments, lines, stage: 'proposal' }), today), 400);
});

test('el IVA se suma sobre la base', () => {
    assert.deepEqual(L.totals(job({ vat: 21, lines: [{ amount: 33333 }, { amount: 66667 }] })), { base: 100000, vat: 21000, total: 121000 });
});

test('el mensaje de pago vencido lleva importe y fecha', () => {
    const late = job({ title: 'Web del estudio', payments: [pay(90000, '2026-12-18')] });
    assert.equal(L.pickTemplate(late, today), 'late');
    const { text } = L.message('late', { job: late, client: { contact: 'Marta' }, user: { name: 'Pedro' }, today });
    assert.match(text, /^Hola, Marta:/); assert.match(text, /900\u00a0€/); assert.match(text, /18 de diciembre/); assert.match(text, /Pedro$/);
});

test('teléfonos para WhatsApp', () => {
    assert.equal(L.whatsappNumber('600 000 001'), '34600000001');
    assert.equal(L.whatsappNumber('+44 7700 900123'), '447700900123');
    assert.equal(L.whatsappNumber('123'), '');
});

test('el valor del píxel crece con la cartera', () => {
    assert.equal(L.pixelUnit(375000, 4200), 100);
    assert.equal(L.pixelUnit(15000, 4200), 10);
    assert.ok(1e9 / L.pixelUnit(1e9, 4200) <= 4200);
});
