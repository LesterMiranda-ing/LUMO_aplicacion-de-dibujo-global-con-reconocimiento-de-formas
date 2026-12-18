# LUMO_aplicacion-de-dibujo-global-con-reconocimiento-de-formas

> Nombre interno del proyecto en el código y en el instalador: **InkOverlay**.

Dibuja sobre cualquier parte de la pantalla en Windows con un atajo global y reconocimiento de formas (líneas, flechas, rectángulos, elipses, triángulos). Mantén el lápiz/ratón quieto ~400 ms al terminar un trazo para convertirlo en forma perfecta.

## Uso
- **Ctrl+Shift** (pulsar y soltar, sin otra tecla): activa/desactiva el modo dibujo. Configurable en ajustes; si el gancho de teclado no carga, se usa Ctrl+Shift+D.
- **Botón 🖱 (atravesar)**: el mouse pasa a las ventanas de abajo sin salir del modo dibujo.
- **Botón 🔍 (lupa en vivo)**: círculo con zoom sobre la pantalla en vivo y el resto desenfocado. Rueda = tamaño del círculo, Ctrl/Shift + rueda (o teclas + / −) = zoom (de ×0,5 a ×40), tus dibujos también se ven ampliados dentro del círculo, arrastrar = mover, doble clic = restablecer. Mientras está abierta, el overlay de ese monitor no sale en pantallas compartidas (Teams/Zoom). Si la captura en vivo falla, usa una foto congelada.
- **Clic derecho**: menú radial rápido (herramientas, acciones y colores).
- **Personalización** (bandeja → Ajustes…): colores de la paleta (añadir, quitar, cambiar) y qué botones aparecen en la barra y en el menú radial, con su orden.
- Dibuja con lápiz, resaltador o formas; el borrador elimina trazos.
- Modo `snapMode`: `hold` (mantener quieto), `auto` u `off`.
- **Captura**: guarda la pantalla con tu dibujo en `Imágenes\InkOverlay\InkOverlay_AAAA-MM-DD_HH-MM-SS.png` y la copia al portapapeles.
- Autoarranque con Windows: opción de ajustes (`setAutostart(true)`).

## Atajos
| Atajo | Acción |
|---|---|
| Ctrl+Shift (tocar) | Alternar dibujo / pasivo |
| Ctrl+Z / Ctrl+Y | Deshacer / rehacer |
| (botón) Limpiar | Borrar todo |

(Los atajos de deshacer/rehacer/limpiar dependen de la UI del renderer.)

## Desarrollo
```
npm install
npm run build     # compila TypeScript
npm start         # compila y lanza Electron
npm test          # pruebas vitest
```
El icono placeholder se regenera con `node dist/capture/make-icon.js`.

## Compilar instalador (Windows)
```
npm install
npm run dist
```
Genera el instalador NSIS en `release/`.


## Varias pantallas y diagnóstico
Cada monitor tiene su propia capa y su propia lupa. Si la lupa no abre en algún monitor, usa en la bandeja **Copiar diagnóstico de pantallas** y pega el texto. El menú de la bandeja también muestra la versión instalada.
**Esc** cierra primero el menú radial o la lupa; si no hay nada abierto, sale del modo dibujo. El botón ⚙ de la barra abre los ajustes.

## Varias pantallas (v0.4)
- **Dibujar entre pantallas**: un trazo que empieza en un monitor sigue dibujándose en los otros. Deshacer, rehacer y borrar valen para todos. Se puede desactivar en Ajustes.
- **Lupa entre pantallas**: arrastra la lupa de un monitor a otro y se pasa sola. También se puede desactivar en Ajustes.
- **Ajustes abiertos**: mientras la ventana de Ajustes está abierta, la capa pasa a "atravesar" y la barra de dibujo queda bloqueada; al cerrarla todo vuelve.
- **Dentro de la lupa** se ven tus dibujos ampliados (resaltados, figuras, trazos).

**Nitidez de la lupa**: el círculo se ajusta a píxeles físicos enteros y usa interpolación bilineal. En Ajustes hay "Lupa con píxeles nítidos" para bordes duros sin suavizado.

**Método de dibujo de la lupa** (Ajustes): "Directo" (por defecto) amplía el video en una sola etapa; "Compuesto" lo dibuja en un canvas. Si la lupa se ve borrosa en algún tamaño, prueba el otro.

## Publicar una versión nueva
Cada versión se publica sola como *Release* con su instalador de Windows:
1. Cambia `version` en `package.json` (por ejemplo `0.5.1`) y haz commit.
2. Crea y sube la etiqueta con el mismo número:
   ```bash
   git tag v0.5.1
   git push origin v0.5.1
   ```
3. GitHub compila el instalador en Windows y lo publica en la pestaña **Releases** (puede tardar unos minutos).

La app consulta ese Release al arrancar (y cada 6 horas) y avisa cuando hay una versión más nueva que la instalada, con un enlace de descarga. También hay **Buscar actualizaciones** en el menú de la bandeja, y se puede desactivar en Ajustes. El instalador no está firmado digitalmente, así que Windows puede mostrar el aviso de SmartScreen ("Más información" → "Ejecutar de todas formas").
