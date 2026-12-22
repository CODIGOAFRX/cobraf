# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Inferido de sus otras apps (LibretAF, Consigna): un Worker de Cloudflare con D1 para las cuentas y un Durable Object por cuenta para los datos. El front es HTML, CSS y JS sin frameworks. Se sirve con una ruta del Worker en la zona pedrogomez.dev (`/proyecto/cobraf*`).

## Users

- **Pedro**, el usuario principal. Hace webs y software, mezclas y música, y cursos y contenidos. La abre en escritorio y en el móvil para saber a quién tiene que escribir, qué le deben y qué tiene que entregar.
- **Cualquiera que trabaje por su cuenta.** El registro es abierto, y cada cuenta tiene sus clientes y no ve los de nadie más.

## Product Purpose

Que no se pierda ningún trabajo ni ningún cobro por falta de seguimiento. Funciona si, al abrirla, la persona sabe en unos segundos qué le toca mover hoy y lo deja movido desde ahí.

## Positioning

No es un CRM de ventas ni un programa de facturación. Cada trabajo abierto tiene siempre un próximo paso con fecha; si no lo tiene, la app lo señala.

## Operating Context

- Un **cliente** tiene uno o varios **trabajos**. Un trabajo pasa por: Idea, Propuesta enviada, En marcha, Entregado y Cerrado. También puede quedar Perdido.
- Cada trabajo tiene un tipo (web, música o curso), un importe, un próximo paso con fecha y un historial.
- El importe se reparte en **pagos** con fecha prevista: por ejemplo, la mitad al empezar y la otra mitad al entregar.
- El **presupuesto** sale de las líneas del trabajo y se imprime o se guarda en PDF desde el navegador.
- El seguimiento se escribe con un texto preparado que la persona revisa y envía desde su correo o WhatsApp. La app no envía nada sola.

## Capabilities and Constraints

- Los importes van sin impuestos por defecto. El IVA se puede activar en cada presupuesto.
- La app no emite facturas. Emite presupuestos y registra cobros.
- Los próximos pasos se pueden mandar a LibretAF con una clave de su API. Es opcional.
- Cuentas con correo y contraseña, y un código de recuperación. Registro abierto, con aviso de privacidad.
- Guarda datos personales de terceros (nombre, correo, teléfono): se puede exportar todo y borrar la cuenta con sus datos.
- Todo va en español de España. CSP estricta, sin nada en línea en el HTML.

## Brand Commitments

- Se llama **CobrAF** de la familia de LibretAF, MealsAF y SagaAF.
- Preferencia ya expresada por el usuario para sus apps de producto: moderna y limpia, con el pulido de las webs de empresas tecnológicas y un gesto propio. Nada de mundos retro o artesanales.

## Evidence on Hand

No hay clientes ni importes reales. Los ejemplos de las pantallas son inventados y se marcan como tales. No se inventan testimonios ni cifras de uso.

## Product Principles

1. Primero, lo que toca mover hoy.
2. Ningún trabajo abierto se queda sin próximo paso.
3. Apuntar un cobro o un seguimiento cuesta un gesto.
4. La app prepara y la persona envía.

## Accessibility & Inclusion

WCAG 2.2 AA. Todo se puede hacer con teclado, los estados no dependen solo del color y se respeta `prefers-reduced-motion`.
