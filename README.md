# Dudu

Dudu te enseña a crear cualquier cosa (sobre todo electrónica). Le dices qué quieres hacer y te da:

- **Guía paso a paso** con el montaje en 3D, una pieza cada vez y agujero a agujero.
- **¿Funcionará?**: comprueba con números reales que el proyecto va a funcionar y te enseña la corriente tramo a tramo.
- **Algo no va bien**: los fallos posibles simulados en el 3D, por qué pasan y cómo arreglarlos.
- **Lo que necesitas**: materiales, herramientas y tiendas, con tres recomendaciones para cada cosa. Tú eliges entre lo más barato, lo equilibrado o la mejor calidad, y el presupuesto se calcula solo.
- **Chat con Dudu** para cualquier duda, y Dudu, la mascota, que reacciona a lo que pasa.

Funciona en ordenador (no en móvil). Todo se guarda en tu navegador: proyectos, progreso y claves de API.

## Cómo se usa

1. Abre la web y pulsa **Ver un ejemplo: lámpara con sensor** para verlo sin configurar nada.
2. Para crear tus propias guías, elige la IA en **Ajustes de IA**:
   - **Manual con tu chat**: gratis. Copias la petición en Claude, ChatGPT o Gemini y pegas la respuesta.
   - **Claude**, **Gemini** u **OpenAI compatible** (también Ollama en tu ordenador): pones tu clave y Dudu lo hace solo.
3. Escribe qué quieres crear, elige qué te importa más y pulsa **Crear mi guía**.

## Probarlo en tu ordenador

Es una web estática: sirve la carpeta con cualquier servidor, por ejemplo `python3 -m http.server`, y abre `http://localhost:8000`.

Pruebas de la lógica (Node 22 o superior):

```sh
node --test tests/
```

## Estructura

| Archivo | Qué hace |
| --- | --- |
| `index.html`, `css/dudu.css` | Pantallas y estilos |
| `js/app.js` | Interfaz: guía, ¿funcionará?, fallos, compra, chat y ajustes |
| `js/core.js` | Lógica pura: lee y sanea la guía de la IA, niveles de compra y presupuesto |
| `js/visor.js` | Simulador 3D (Three.js): componentes reales, cables, circuitos, fallos y efectos |
| `js/prompts.js` | Instrucciones que Dudu manda a la IA |
| `js/ai.js` | Conexión con Claude, Gemini, OpenAI compatible y modo manual |
| `js/mascota.js` | Dudu, la mascota, con sus poses animadas |
| `modelos/` | Componentes 3D reales (`.glb`) y sus puntos de anclaje (`catalogo.json`) |
| `ejemplos/` | Guía de ejemplo: lámpara LED con sensor de movimiento |

## Modelos 3D

Los componentes de `modelos/` usan modelos de la librería 3D de KiCad (KiCad Library Team, CC BY-SA 4.0). Ver `modelos/LICENCIA.md`.
