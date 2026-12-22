// Recorre la app en un navegador real y deja capturas en .impeccable/review.
// En local hay un límite de 5 altas al día: npm run limpia lo pone a cero.
// Usa el Playwright global de playwright-cli y el Chrome instalado: node test/flujo.mjs [url]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(`${process.env.APPDATA}/npm/node_modules/@playwright/cli/node_modules/playwright-core`);
const url = `${process.argv[2] || 'http://localhost:8791'}/proyecto/cobraf/`, shots = '.impeccable/review';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-ES', timezoneId: 'Europe/Madrid' })).newPage();
page.setDefaultTimeout(6000);
const problems = [];
page.on('console', m => m.type() === 'error' && !/401/.test(m.text()) && problems.push(m.text()));
page.on('pageerror', e => problems.push(String(e)));
const password = `prueba-${crypto.randomUUID()}`;
const ok = (name, value = true) => { assert.ok(value, name); console.log('bien:', name); };
const both = async name => {
    for (const [tag, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(120);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        if (over > 0) problems.push(`${name} ${tag}: se sale ${over}px a lo ancho`);
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: `${shots}/${tag}${name ? `-${name}` : ''}.png`, fullPage: name !== '' && name !== 'pasos' });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
};
const go = async hash => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(150); };
try {
    await page.goto(url); await page.waitForSelector('.gate');
    await both('acceso'); await page.goto(`${url}privacidad/`); await both('privacidad'); await page.goto(url); await page.waitForSelector('.gate');
    await page.click('[data-act=gate-mode][data-id=recover]'); await both('recuperar'); await page.click('[data-act=gate-mode]');
    await page.click('[data-act=gate-mode][data-id=signup]');
    await page.click('.paper .ink');
    ok('el alta vacía marca el correo', await page.getAttribute('[name=username]', 'aria-invalid') === 'true');
    await page.fill('[name=name]', 'Pedro'); await page.fill('[name=username]', `flujo-${Date.now()}@ejemplo.es`); await page.fill('[name=password]', password);
    await page.click('.paper .ink'); await page.waitForSelector('.code'); await page.waitForTimeout(300);
    await page.keyboard.press('Escape'); ok('el código no se cierra sin querer', await page.isVisible('.code'));
    await both('codigo'); await page.click('dialog .ink'); await page.waitForSelector('.start');
    await both('vacio');
    await page.click('[data-act=sample]'); await page.waitForSelector('.moves');
    ok('la portada suma lo que se debe', /2\.150/.test(await page.textContent('h1')));
    ok('lo vencido va primero', /Vencido hace 4 días/.test(await page.textContent('.moves li')));
    await page.waitForTimeout(5000); await both('');

    await page.click('.moves li:first-child [data-act=write]'); await page.waitForSelector('.writer');
    ok('escribir lleva al mensaje', await page.evaluate(() => document.activeElement.id === 'w-text'));
    ok('el correo lleva destinatario y texto', /^mailto:marta@ejemplo\.es\?subject=.+900/.test(await page.getAttribute('#w-mail', 'href')));
    await page.setViewportSize({ width: 390, height: 844 });
    ok('en móvil, el mensaje va antes que los pagos', await page.evaluate(() => document.querySelector('.writer').getBoundingClientRect().top < document.querySelector('.rest').getBoundingClientRect().top));
    await page.setViewportSize({ width: 1440, height: 900 });
    await both('trabajo');
    await page.click('[data-act=sent]'); await page.waitForSelector('dialog[open]'); await page.waitForTimeout(300); await both('pasos');
    await page.click('dialog .ink'); await page.waitForSelector('dialog:not([open])', { state: 'attached' });
    await page.waitForFunction(() => /Mensaje enviado/.test(document.querySelector('#events')?.textContent)); ok('enviado: queda en el historial');
    ok('al cerrar el diálogo el foco vuelve a la página', await page.evaluate(() => document.querySelector('main').contains(document.activeElement) && document.activeElement.id !== 'main'));
    await page.click('[data-act=pay] >> text=Ya cobrado'); await page.waitForTimeout(300);
    await page.screenshot({ path: `${shots}/transicion.png` });
    await page.waitForSelector('.toast.on');
    ok('cobrar cierra el trabajo entregado', await page.getAttribute('.stages [data-id$=closed]', 'aria-pressed') === 'true');
    await page.click('.toast button'); await page.waitForFunction(() => document.querySelector('.stages [data-id$=delivered]')?.getAttribute('aria-pressed') === 'true' && /Comprobar el pago/.test(document.querySelector('.step')?.textContent)); ok('deshacer lo devuelve, con su próximo paso');

    await go('#/hoy'); ok('con el paso planificado, sigue marcado como vencido', /Vencido En 3 días/.test((await page.locator('.moves li', { hasText: 'Estudio Albor' }).textContent()).replace(/\s+/g, ' ')));
    ok('se avisa de que son datos de ejemplo', await page.isVisible('#sample'));
    await go('#/trabajos'); await both('trabajos'); await go('#/clientes'); await both('clientes'); await go('#/cobros'); await both('cobros');
    // En móvil, el campo tiene que verse mientras se marca un pago, en Cobros y en la ficha.
    const marked = async (name, button) => {
        await button.scrollIntoViewIfNeeded(); await button.click(); await page.waitForSelector('.toast.on'); await page.waitForTimeout(180);
        await page.screenshot({ path: `${shots}/mobile-cobrando-${name}.png` });
        ok(`en móvil se ve el campo al cobrar (${name})`, await page.evaluate(() => { const box = document.querySelector('.campo').getBoundingClientRect(); return box.top >= 0 && box.bottom < innerHeight; }));
        await page.click('.toast button'); await page.waitForTimeout(900);
    };
    await page.setViewportSize({ width: 390, height: 844 });
    await marked('cobros', page.locator('li', { hasText: 'Para el 12 feb' }).locator('.btn').or(page.locator('.pays li:has-text("Módulo 3") .btn')).first());
    await go('#/trabajo/3'); await marked('trabajo', page.locator('.pays [data-act=pay]').last());
    await page.setViewportSize({ width: 1440, height: 900 }); await go('#/cuenta'); await both('cuenta');
    await go('#/nuevo'); await page.click('.paper .ink');
    ok('el formulario vacío lleva al primer fallo', await page.evaluate(() => document.activeElement.name === 'client'));
    await both('nuevo');
    await page.fill('[name=client]', 'Asociación de Vecinos y Comerciantes del Barrio de la Magdalena'); await page.fill('[name=title]', '<b>Cartel</b> & programa de fiestas');
    await page.fill('[name=line_text]', 'Diseño'); await page.fill('[name=line_amount]', '1.250,50'); await page.check('[name=split][value=half]'); await page.check('[name=vat]');
    ok('el total suma el IVA', (await page.textContent('#f-total')).startsWith('1.513,11'));
    await page.selectOption('[name=stage]', 'active'); await page.fill('[name=next_step]', 'Enviar el boceto'); await page.click('.paper .ink');
    await page.waitForSelector('.pays'); ok('el HTML escrito no se ejecuta', /<b>Cartel<\/b>/.test(await page.textContent('.under')));
    ok('los dos pagos suman el total', (await page.locator('.left .pays b').allTextContents()).join('|').replace(/\u00a0/g, ' ') === '756,56 €|756,55 €');
    await both('trabajo-largo');
    await page.click('text=Ver y guardar en PDF'); await page.waitForSelector('.quote'); await both('presupuesto');
    await page.pdf({ path: `${shots}/presupuesto.pdf`, preferCSSPageSize: true });
    await go('#/hoy'); await both('hoy-largo');
    await page.setViewportSize({ width: 320, height: 700 });
    for (const hash of ['#/hoy', '#/trabajos', '#/cobros', '#/cuenta', '#/nuevo']) { await go(hash); if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) problems.push(`${hash} se sale a 320 px`); }
    await page.setViewportSize({ width: 1440, height: 900 }); await go('#/hoy');
    // Sólo teclado: del primer trabajo a cambiarle el paso y volver.
    await page.focus('.moves li:nth-child(2) .btn'); await page.keyboard.press('Enter'); await page.waitForSelector('dialog[open]');
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    ok('Escape cierra el diálogo y devuelve el foco al botón', await page.evaluate(() => document.activeElement.dataset.act === 'done'));
} catch (error) { problems.push(String(error).slice(0, 700)); await page.screenshot({ path: `${shots}/fallo.png` }); } finally {
    await page.evaluate(p => fetch('/proyecto/cobraf/api/account', { method: 'DELETE', headers: { 'X-CobrAF': '1' }, body: JSON.stringify({ password: p }) }), password).catch(() => {});
    await browser.close();
}
console.log(problems.length ? `PROBLEMAS:\n${problems.join('\n')}` : 'Sin errores de consola ni desbordes.');
process.exit(problems.length ? 1 : 0);
