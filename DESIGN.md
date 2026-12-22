---
name: CobrAF
description: Clientes, trabajos y cobros en negro y grises, con el dinero dibujado píxel a píxel.
colors:
  bg: "#090909"
  raise: "#232325"
  raise-2: "#303033"
  line: "#262628"
  edge: "#7a7a7f"
  ink: "#f1f1f2"
  mut: "#a6a6aa"
  light: "#ececee"
  white: "#ffffff"
  paper: "#dcdcde"
  paper-2: "#c6c6c9"
  paper-3: "#b6b6ba"
  paper-ink: "#0a0a0a"
  paper-mut: "#48484c"
  paper-edge: "#77777c"
  sheet: "#f4f4f5"
  tone-1: "#c4c4c8"
  tone-2: "#a9a9ad"
  tone-3: "#939397"
  tone-4: "#838388"
  tone-5: "#77777c"
typography:
  display:
    fontFamily: "Host Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "5.75rem"
    fontWeight: 400
    lineHeight: 0.86
    letterSpacing: "-0.04em"
    fontFeature: "tnum"
  headline:
    fontFamily: "Host Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "4.25rem"
    fontWeight: 400
    lineHeight: 0.98
    letterSpacing: "-0.04em"
  name:
    fontFamily: "Host Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3.875rem"
    fontWeight: 400
    lineHeight: 1.02
    letterSpacing: "-0.04em"
  page:
    fontFamily: "Host Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 400
    lineHeight: 1.1
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Host Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 400
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Host Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "tnum"
  label:
    fontFamily: "Host Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  tag: "2px"
  control: "3px"
  float: "4px"
spacing:
  seg: "4px"
  acts: "8px"
  field: "18px"
  panel: "28px"
  gutter: "48px"
  gutter-md: "28px"
  gutter-sm: "18px"
components:
  button:
    backgroundColor: "{colors.raise}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-hover:
    backgroundColor: "{colors.raise-2}"
  button-primary:
    backgroundColor: "{colors.light}"
    textColor: "{colors.paper-ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.white}"
  button-paper:
    backgroundColor: "{colors.paper-2}"
    textColor: "{colors.paper-ink}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-paper-hover:
    backgroundColor: "{colors.paper-3}"
  button-paper-primary:
    backgroundColor: "{colors.paper-ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  tag-overdue:
    backgroundColor: "{colors.light}"
    textColor: "{colors.paper-ink}"
    rounded: "{rounded.tag}"
    padding: "3px 8px"
  chip:
    textColor: "{colors.mut}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "44px"
  chip-selected:
    backgroundColor: "{colors.raise}"
    textColor: "{colors.white}"
  stage:
    backgroundColor: "{colors.raise}"
    textColor: "{colors.mut}"
    rounded: "{rounded.control}"
    padding: "0 13px"
    height: "44px"
  stage-selected:
    backgroundColor: "{colors.light}"
    textColor: "{colors.paper-ink}"
  input-paper:
    backgroundColor: "{colors.light}"
    textColor: "{colors.paper-ink}"
    rounded: "{rounded.control}"
    padding: "11px 13px"
    height: "48px"
  input-dark:
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "11px 13px"
    height: "48px"
  panel-paper:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.paper-ink}"
    padding: "28px"
  quote-sheet:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.paper-ink}"
    padding: "64px"
    width: "820px"
---

# Design System: CobrAF

## Overview

**Creative North Star: "El dinero, píxel a píxel"**

CobrAF es una pantalla negra donde lo único que brilla es lo que importa: cuánto te deben, quién y qué toca hacer. El dinero no se resume en tarjetas ni en gráficas de adorno. Es un campo de píxeles en el que cada uno vale una cantidad fija, y su forma dice si está cobrado, pendiente o vencido.

No hay ningún color. La jerarquía sale del tamaño de la letra, del peso y del tono de gris. Los nombres de los clientes y los importes son enormes, en una grotesca ligera y apretada; lo demás es pequeño, tranquilo y va separado por filetes de un píxel. La densidad es de herramienta: filas compactas, un botón por fila y ningún contenedor de más.

El segundo material es el «papel», un gris claro y plano. Lo que se lee va sobre negro. Los formularios de trabajo y de cliente, los mensajes, los diálogos y el acceso van sobre papel, así que el cambio de fondo ya avisa de que ahí se escribe.

**Key Characteristics:**
- Negro y grises casi neutros, sin acento de color.
- Un campo de píxeles que son datos, no decoración.
- Nombres e importes muy grandes, en peso 400 y con interletrado negativo.
- Papel gris claro para escribir; negro para leer.
- Filetes de 1px y esquinas casi rectas (2 a 4px), sin tarjetas.
- El vencimiento se marca con una sola pieza: la etiqueta clara.

## Colors

Una escala de grises casi neutros: los tonos se enfrían unas pocas unidades en el canal azul, tan poco que no se lee como color.

### Primary
- **Blanco de señal** (`light`): el fondo de la acción principal sobre negro, de la fase elegida, de la etiqueta de vencido, de la selección de texto y del anillo de foco. Es también el relleno de los campos sobre papel.
- **Blanco puro** (`white`): el estado encendido. Botón principal al pasar el ratón, sección actual, el paso de cada fila, totales y el primer nombre de una lista.

### Neutral
- **Negro de pantalla** (`bg`): fondo de todo lo que se lee.
- **Grafito** (`raise`) y **Grafito encendido** (`raise-2`): botones secundarios y opciones sobre negro, y su estado al pasar el ratón.
- **Filete** (`line`): separadores de 1px. Sólo separa, nunca delimita un control.
- **Borde de control** (`edge`): contorno de los campos sobre negro y subrayado de los enlaces de acción (4,66:1 sobre el fondo).
- **Tinta** (`ink`) y **Tinta apagada** (`mut`): texto principal (17,6:1) y texto secundario (8,2:1) sobre negro.
- **Papel** (`paper`), **Papel de botón** (`paper-2`) y **Papel pulsable** (`paper-3`): el plano donde se escribe, sus botones secundarios y el hover de éstos.
- **Tinta de papel** (`paper-ink`), **Tinta de papel apagada** (`paper-mut`) y **Borde de papel** (`paper-edge`): texto (14,5:1), rótulos y ayudas (6,7:1) y contorno de los campos (3,25:1) sobre papel.
- **Hoja de presupuesto** (`sheet`): el documento que ve el cliente. Al imprimir pasa a blanco.
- **Tonos de nombre** (`white` y de `tone-1` a `tone-5`): la escalera con la que se apagan los nombres grandes.

### Named Rules
**La regla de ningún color.** No hay matices en ninguna parte: ni acento, ni rojo de error, ni verde de cobrado. Un estado se distingue por el texto que lo nombra, por el peso, por la forma y por la inversión de claro y oscuro.

**La regla de la etiqueta única.** La etiqueta clara rellena significa «dinero vencido» y nada más. Un paso atrasado sin pago vencido va en texto normal. En «Hoy», el botón de la fila con un pago vencido por reclamar sube a la vez a acción principal.

**La regla del suelo de los nombres.** Los nombres se apagan uno a uno, de blanco a `tone-5`, y ahí se paran, sea cual sea el largo de la lista. Ese último tono da 4,47:1 sobre negro: pasa el mínimo de 3:1 para texto grande, pero no el de 4,5:1. Por eso `tone-5` nunca se usa en texto pequeño sobre negro.

## Typography

**Display Font:** Host Grotesk (con ui-sans-serif, system-ui, sans-serif)
**Body Font:** Host Grotesk (con ui-sans-serif, system-ui, sans-serif)

**Character:** una sola familia variable, servida desde el propio dominio. En grande va ligera y apretada, casi rotulada; en pequeño es una letra de herramienta, clara y sin gestos. Los números son siempre tabulares.

### Hierarchy
- **Display** (400, 5.75rem, 0.86): el total por cobrar de «Hoy». En móvil, `clamp(2.75rem, 18vw, 4.25rem)`.
- **Headline** (400, 4.25rem, 0.98): el cliente en la ficha, el título de formularios y acceso, y el total del formulario. Baja a 3.25rem hasta 1180px y a 2.75rem hasta 860px.
- **Name** (400, 3.875rem, 1.02): los nombres de las listas de trabajos y clientes. Baja a 3rem y a 2.625rem. La variante pequeña mide 2.25rem, y 2rem en móvil.
- **Page** (400, 2.5rem, 1.1): título de las pantallas de lista. En móvil, 2.25rem.
- **Title** (400, 1.375rem): apartados de la ficha y de la cuenta. El próximo paso sube a 1.625rem y el título de un papel, a 1.6875rem.
- **Body** (400, 1rem, 1.45): texto corrido, con un máximo de 58 a 65ch. El mensaje al cliente va a 1.0625rem con interlínea 1.6.
- **Label** (400, 0.9375rem): rótulos, fechas, ayudas y navegación; en peso 500 para botones y valores. La etiqueta de vencido, a 0.875rem, es el tamaño más pequeño del sistema.

### Named Rules
**La regla de grande y ligero.** El tamaño da la importancia, no el peso. Los títulos van en 400; el 500 es para botones, valores y lo elegido, y el 600 sólo para la marca y los errores.

**La regla del apretado.** Cuanto mayor la letra, más cerrado el interletrado: de -0.02em en los apartados a -0.04em en los nombres. Por debajo de 1rem no se toca.

## Layout

La pantalla se usa a todo el ancho, con un margen lateral único: 48px, 28px hasta 1180px y 18px hasta 860px. No hay contenedor central salvo en el presupuesto (820px) y la columna de la cuenta (760px).

- **Portada:** total, campo a todo el ancho con su leyenda y lista de pasos. Cada fila es una rejilla de cinco columnas: cuándo, paso, quién, importe y un botón.
- **Listas de nombres:** el nombre a la izquierda y el paso, la fecha y el importe alineados a la derecha, al pie del nombre.
- **Ficha, formularios y acceso:** dos columnas a toda la altura. A la izquierda se lee; a la derecha, hasta 580px (440px en pantallas medianas), se escribe sobre papel. En la ficha, el campo del trabajo va encima del papel.

En móvil (hasta 860px) las dos columnas se apilan y la navegación baja a una barra fija inferior de 60px que respeta el área segura. El botón «Nuevo trabajo» se queda arriba. Las filas pasan a dos columnas, con el importe arriba a la derecha y el botón debajo. En los formularios de trabajo desaparece el campo.

El ritmo es corto dentro de un grupo y largo entre grupos: 4px entre opciones, 8px entre botones, 18px entre campos, 28px de aire en el papel y 40px antes de cada apartado. Las zonas pulsables miden al menos 44px de alto, y los campos de formulario 48px. La excepción son los enlaces de acción dentro de una fila, con 28px.

## Elevation & Depth

El sistema es plano. La profundidad se cuenta con el cambio de material, de negro a papel, y con el paso de `bg` a `raise` en los botones. Los filetes separan sin levantar nada. El diálogo es papel sobre un velo negro al 68 %, sin sombra.

### Shadow Vocabulary
- **Aviso flotante** (`box-shadow: 0 12px 32px rgb(0 0 0 / .5)`): sólo en el aviso inferior, la única pieza que flota sobre el contenido sin velo. Lleva además un filete claro para recortarse del negro.

### Named Rules
**La regla de los dos materiales.** Sólo hay negro para leer y papel para escribir. Quedan sobre negro dos casos de escritura breve: la nota rápida del historial y los ajustes de la cuenta, con campos transparentes y borde. No hay un tercer plano ni tarjetas dentro de ninguno de los dos.

## Shapes

Todo es rectangular y casi recto: 2px en la etiqueta, 3px en controles y 4px en lo que flota. Los planos de papel, la hoja del presupuesto y las filas no se redondean. El cuadrado del píxel es la geometría de la casa y se repite en el icono de la app, que muestra los tres estados.

Los iconos son mínimos: un aspa y una flecha de desplegable, dibujadas a trazo de 1,75 sobre 24, con remates redondos. Lo demás se dice con palabras.

## Components

### Buttons
Rectos, compactos y con el verbo escrito.
- **Shape:** esquinas casi rectas (3px), 44px de alto, 16px a los lados, peso 500.
- **Primary:** `light` con tinta negra; sobre papel se invierte a `paper-ink` con texto blanco.
- **Secondary:** `raise` sobre negro y `paper-2` sobre papel, sin borde.
- **Quiet:** texto apagado y subrayado, para acciones menores o de borrado.
- **Hover / Focus:** el fondo cambia un paso en 150ms, sólo con ratón. Al pulsar encoge a 0.97 en 160ms. El foco es un anillo de 2px separado 3px, claro sobre negro y negro sobre papel. Ocupado: opacidad 0.55 y `aria-busy`.

### Tags
- **Vencido:** `light` con tinta negra, 2px de radio y peso 500. Siempre lleva el texto («Vencido hace 4 días», «Venció el 18 dic»). Si ya hay un paso futuro, dice «Vencido» y la fecha del paso va fuera.

### Chips y selectores
- **Filtros:** sin fondo y en gris apagado; el elegido toma `raise`, blanco y peso 500.
- **Fases:** opciones `raise` en fila; la elegida se invierte a `light` con tinta negra.
- **Opciones sobre papel:** `paper-2`; la elegida se invierte a `paper-ink` con blanco.

### Lists
No hay tarjetas. Las filas se separan con un filete superior de 1px y crecen con el contenido (61px como mínimo en los pasos, 64px en los pagos). Lo cobrado baja su importe a gris apagado. Lo que es sólo idea o propuesta se nombra y se apaga, porque todavía no se debe.

### Inputs / Fields
- **Style:** rótulo siempre visible encima, 48px de alto, borde de 1px y 3px de radio. Sobre papel, relleno `light` y borde `paper-edge`; sobre negro, transparente con borde `edge`.
- **Focus:** el anillo común de 2px.
- **Error:** el borde pasa a 2px en tinta y debajo aparece un mensaje en peso 600. El grosor y la frase sustituyen al rojo. Se avisa al salir del campo o al enviar, no mientras se escribe por primera vez.
- **Mensaje al cliente:** se escribe directamente sobre el papel, sin caja, y crece con el texto.

### Navigation
Barra de 68px con la marca, cuatro secciones, la cuenta y la acción principal. Las secciones van en gris apagado; la actual, en blanco y peso 500, sin subrayado ni pastilla. En móvil la barra mide 60px y las secciones bajan al pie, repartidas a partes iguales sobre negro y con un filete encima.

### Dialog and Toast
- **Diálogo:** papel de hasta 520px con 4px de radio. Entra en 220ms subiendo 8px y sale en 160ms.
- **Aviso:** abajo a la izquierda. Dura 4,5 s, u 8 s si ofrece «Deshacer».

### Quote sheet
Una hoja `sheet` de 820px con 64px de margen, centrada sobre el negro, con tabla de filetes y total a 1.625rem. Al imprimir desaparece la interfaz y queda en blanco con márgenes de 18mm.

### Pixel field
Es la firma del sistema y un gráfico, no un fondo.
- **Valor:** cada píxel vale lo mismo en todo el campo. La unidad es el menor valor de la serie 1, 2, 5 × 10ⁿ, desde 10 céntimos, que deja el total por debajo de 4200 píxeles (2400 en el pequeño). La portada la escribe: «Cada píxel es 1 €». Un importe distinto de cero ocupa al menos un píxel.
- **Orden:** se llena por columnas, de izquierda a derecha: cobrado, pendiente y vencido.
- **Cobrado:** cuadrado sólido que llena su celda, en grises de 66 a 244.
- **Pendiente:** punto centrado del 18 al 60 % de la celda, en grises de 118 a 228.
- **Vencido:** fragmento que se estira, se aplana y se desprende, más cuanto más a la derecha; en grises de 150 a 255.
- **Textura:** el tono dentro de cobrado y pendiente sale de un ruido fijo. Da relieve, pero no codifica nada: el dato son la cantidad y la forma.
- **Dormido:** sin dinero que contar quedan los puntos casi apagados (de 38 a 84), sin unidad ni leyenda, y el lienzo se oculta a los lectores de pantalla.
- **Leyenda:** cada rótulo con su importe empieza donde empieza su tramo, sin pisarse. En la ficha, los importes van debajo a 1.875rem. El lienzo lleva `role="img"` y las tres cantidades en su `aria-label`.
- **Al cobrar:** cada píxel viaja de su forma anterior a la nueva en 620ms, con salida suave de cuarto grado y un escalonado de hasta 260ms de izquierda a derecha. Si llega otro cambio, sigue desde donde está. Al entrar en una pantalla no se anima.
- **Movimiento reducido:** el campo salta al estado final. Botones, diálogo y aviso pierden el desplazamiento y conservan el fundido.
- **Altura base:** 280px en la portada, 176px en la ficha y 220px en formularios y acceso; en móvil, 172px y 120px. Los fragmentos pueden rebasarla.

## Do's and Don'ts

### Do:
- **Do:** nombrar cada estado con texto y reforzarlo con peso, forma o inversión de claro y oscuro.
- **Do:** poner sobre papel los formularios, los mensajes y los diálogos nuevos, y dejar en negro lo que se lee.
- **Do:** calcular cada píxel a partir de importes reales y mostrar cerca las cantidades en texto.
- **Do:** marcar como ejemplo cualquier campo que no salga de los datos de la cuenta.
- **Do:** separar con filetes de 1px (`line`) y con espacio.
- **Do:** cumplir la CSP estricta: los estilos van en `app.css` y los tonos en clases. Las posiciones y medidas calculadas se ponen desde JS con `el.style`.
- **Do:** respetar `prefers-reduced-motion` también en el lienzo, que no lo hereda del CSS.

### Don't:
- **Don't:** añadir un matiz para señalar error, éxito, aviso o marca.
- **Don't:** usar la etiqueta clara para otra cosa que no sea un pago vencido.
- **Don't:** usar el campo de píxeles como fondo o textura sin datos; si no hay dinero, va dormido.
- **Don't:** apagar un nombre por debajo de `tone-5`, ni usar ese tono en texto pequeño sobre negro.
- **Don't:** escribir atributos `style`, bloques `<style>` ni scripts en línea en el HTML o en las plantillas: la CSP los bloquea.
- **Don't:** meter filas o cifras en tarjetas con borde o sombra.
