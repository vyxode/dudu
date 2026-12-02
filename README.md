# Dudu

Dudu te enseña a crear cualquier cosa (sobre todo electrónica). Le dices qué quieres hacer y te acompaña en 4 fases:

1. **Reúne lo que necesitas**: marcas las herramientas y materiales que ya tienes y Dudu suma lo que falta, tienda por tienda. Tú eliges entre lo más barato, lo equilibrado o la mejor calidad. Cada producto lleva su enlace directo a la tienda solo si pasa dos comprobaciones (la IA abre la ficha al crear la guía y la vuelve a abrir después, y Dudu mira que sea una ficha de esa tienda); si no, sale «Sin enlace».
2. **Prepara las piezas**: lo que se deja listo antes de montar (cortar, medir, soldar, programar…), tarea a tarea.
3. **Monta**: el paso a paso en 3D, una pieza cada vez, con tres cámaras fijas para cada modelo (sin tener que girar nada).
4. **Pruébalo**: pruebas del resultado; si una falla, Dudu te da las causas de más a menos probable y cómo arreglarlas.

Además: **¿Funcionará?** (comprobación con números reales), **Algo no va bien** (fallos simulados en el 3D), **chat con Dudu** y Dudu, la mascota, que reacciona a lo que pasa.

Funciona en ordenador (no en móvil). Todo se guarda en tu navegador: proyectos, progreso y claves de API.

## Cómo se usa

1. Abre la web y pulsa **Ver un ejemplo: lámpara con sensor** para verlo sin configurar nada.
2. Para crear tus propias guías, elige la IA en **Ajustes de IA**:
   - **Manual con tu chat**: gratis. Copias la petición en Claude, ChatGPT o Gemini y pegas la respuesta.
   - **Mi mini PC**: la IA de tu casa con Ollama, sin clave. Abre Dudu desde el propio mini PC o tu red (una web https no puede llamar a una dirección http de tu casa).
   - **Claude**, **Gemini** u **OpenAI compatible**: pones tu clave y Dudu lo hace solo.
3. Completa la frase «Quiero crear…», elige cuánto quieres gastar y pulsa **Enséñame cómo**.

Dudu se puede **instalar como app** desde Chrome o Edge (botón Instalar de la barra de direcciones): queda con su icono, en su ventana y funciona sin conexión.

## Probarlo en tu ordenador

Es una web estática: sirve la carpeta con cualquier servidor, por ejemplo `python3 -m http.server`, y abre `http://localhost:8000`.

Pruebas de la lógica (Node 22 o superior):

```sh
node --test tests/core.test.mjs
```

## Estructura

| Archivo | Qué hace |
| --- | --- |
| `index.html`, `css/dudu.css` | Pantallas y estilos |
| `js/app.js` | Interfaz: las 4 fases, ¿funcionará?, fallos, compra, chat y ajustes |
| `js/core.js` | Lógica pura: lee y sanea la guía de la IA, niveles de compra y presupuesto |
| `js/visor.js` | Simulador 3D (Three.js): componentes reales, cables, circuitos, fallos, efectos y las tres cámaras |
| `js/piezas.js` | Piezas genéricas dibujadas con sus medidas: tornillos, tacos, bisagras, escuadras, ruedas, motores, LEDs, pulsadores… |
| `js/prompts.js` | Instrucciones que Dudu manda a la IA |
| `js/ai.js` | Conexión con Claude, Gemini, OpenAI compatible, tu mini PC y modo manual |
| `js/mascota.js` | Dudu, la mascota, con sus poses animadas |
| `modelos/` | Componentes 3D reales (`.glb`) y sus puntos de anclaje (`catalogo.json`) |
| `ejemplos/` | Guía de ejemplo: lámpara LED con sensor de movimiento |
| `sw.js`, `manifest.webmanifest` | App instalable y sin conexión |

## Modelos 3D

Los componentes de `modelos/` usan modelos de la librería 3D de KiCad (KiCad Library Team, CC BY-SA 4.0). Ver `modelos/LICENCIA.md`.
