# CobrAF

Clientes, trabajos y cobros, con el siguiente paso siempre a la vista. Está en pedrogomez.dev/proyecto/cobraf. Todo va en español de España.

- Producto: [PRODUCT.md](PRODUCT.md). Sistema visual: [DESIGN.md](DESIGN.md): negro, grises sin ningún color, Host Grotesk y el campo de píxeles.
- Contrato de dirección: `.impeccable/surfaces/public-proyecto-cobraf-index-html.md`. Léelo antes de tocar la interfaz.
- Stack: HTML, CSS y JS sin frameworks en `public/proyecto/cobraf/`. `logica.js` son las cuentas puras (importes, urgencias, mensajes), `campo.js` el lienzo de píxeles y `app.js` las pantallas.
- Servidor: `src/index.js` (rutas y validación), `src/cuentas.js` (altas y sesiones en D1, sacado de LibretAF) y `src/cartera.js` (un Durable Object por cuenta).
- Los importes van siempre en céntimos enteros. Cada cambio devuelve el estado completo y la pantalla se repinta.
- La CSP es estricta: nada en línea, tampoco atributos `style` en las plantillas. Lo que se posiciona, desde JS con `el.style`.
- En local: `npm.cmd run db:migrate:local` y `npm.cmd run dev` (puerto 8791).
- Pruebas: `npm.cmd run check` (sintaxis y lógica), `npm.cmd run test:api` y `npm.cmd run test:flujo` (Chrome, con capturas en `.impeccable/review`). En local hay un límite de 5 altas al día: `npm.cmd run limpia` lo pone a cero.
- Cada cambio en `app.css` o `app.js` sube su `?v=` en `index.html`.
- Despliegue: `npm.cmd run db:migrate` si hay migraciones nuevas y `npm.cmd run deploy`. Publicada el 2026-12-22. Sólo cuando Pedro lo pida.
- Registro abierto. Si hay abusos, `wrangler secret put INVITE` lo cierra y pide ese código al crear cuenta. El aviso está en `privacidad/index.html`: si cambia lo que se guarda, cambia el aviso.
- Administrador: columna `admin` de `users`, que sólo se pone a mano con `wrangler d1 execute`. Panel en `#/admin`: cuentas y registro abierto o cerrado, nunca los datos de los clientes.
- Contraseña olvidada: código de recuperación que se enseña una vez. No se manda ningún correo.
