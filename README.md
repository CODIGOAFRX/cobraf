# CobrAF

**[Abrir CobrAF](https://www.pedrogomez.dev/proyecto/cobraf/)**

Una app para quien trabaja por su cuenta: qué te deben, qué está vencido y qué te toca mover hoy.

El dinero se ve como un campo de píxeles en el que cada uno vale lo mismo. Lo cobrado es sólido, lo pendiente son puntos y lo vencido se deshace en fragmentos.

- **Hoy:** el total por cobrar y los próximos pasos, con lo vencido primero.
- **Ficha de trabajo:** fase, pagos, presupuesto en PDF, historial y el mensaje para el cliente ya escrito. La app no envía nada: abre tu correo o WhatsApp.
- **Cobros:** lo que falta por cobrar por fechas y lo cobrado por meses.
- **LibretAF:** si pones una clave, manda allí los próximos pasos como tareas.

No emite facturas.

## Stack

- Un Worker de Cloudflare (`src/index.js`) con D1 para las cuentas y las sesiones. De la contraseña, la sesión y el código de recuperación sólo se guarda una huella.
- Un Durable Object por cuenta (`src/cartera.js`) con SQLite para los clientes, los trabajos y los pagos. Los importes van en céntimos enteros.
- El front es HTML, CSS y JS sin frameworks, con una CSP estricta. `logica.js` hace las cuentas y `campo.js` dibuja el campo de píxeles en un canvas.

## Desarrollo

```sh
npm install
npm run db:migrate:local
npm run dev        # http://localhost:8791/proyecto/cobraf/
npm run check      # sintaxis y pruebas de lógica
npm run test:api   # la API, contra el servidor local
npm run test:flujo # la app entera en Chrome (Windows, con playwright-cli instalado)
```

La fuente es Host Grotesk, con licencia SIL Open Font License (`public/proyecto/cobraf/fonts/OFL.txt`).

© 2027 Pedro Gómez
