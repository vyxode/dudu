// Ejecutar con: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseJSON, normalizarGuia, normalizarModelo, totalEscenario, md, dinero } from '../js/core.js';
import { preguntar, textoManual } from '../js/ai.js';
import { promptGuia, promptChat } from '../js/prompts.js';

test('parseJSON acepta bloques ```json, texto alrededor y comas finales', () => {
  assert.deepEqual(parseJSON('Aquí tienes:\n```json\n{"a": [1, 2,],}\n```\nSuerte'), { a: [1, 2] });
  assert.deepEqual(parseJSON('{"b":"x"}'), { b: 'x' });
  assert.throws(() => parseJSON('sin json'), /no contiene/);
  assert.throws(() => parseJSON('{"a": '), /no contiene|incompleta/);
});

test('el total del presupuesto se suma desde el desglose, no se confía en la IA', () => {
  const g = normalizarGuia({ presupuesto: { escenarios: [{ nivel: 'barato', total: 999, desglose: [{ concepto: 'a', importe: 10.5 }, { concepto: 'b', importe: '4' }, { concepto: 'c', importe: -3 }] }] } });
  assert.equal(totalEscenario(g.presupuesto.escenarios[0]), 14.5);
});

test('normalizarGuia rellena secciones ausentes y filtra URLs peligrosas', () => {
  const g = normalizarGuia({ titulo: 'X', proveedores: [{ nombre: 'Malo', url: 'javascript:alert(1)' }, { nombre: 'Bueno', url: 'https://tienda.es' }] });
  assert.deepEqual(g.pasos, []);
  assert.equal(g.proveedores[0].url, '');
  assert.equal(g.proveedores[1].url, 'https://tienda.es/');
  assert.equal(g.moneda, 'EUR');
  assert.deepEqual(normalizarGuia({ error: 'no' }), { error: 'no' });
});

test('normalizarModelo corrige formas, medidas, pasos y referencias', () => {
  const m = normalizarModelo({
    piezas: [{ id: 'a', forma: 'pirámide', medidas: [0, 'x'], paso: 9 }, { id: 'a' }, { id: 'b', forma: 'cilindro', medidas: [5, 10, 2], color: 'rojo', material: 'agua' }],
    movimientos: [{ piezas: ['a', 'zzz'], tipo: 'girar', eje: [0, 0, 0] }, { piezas: ['b'], tipo: 'raro' }],
    flujos: [{ tipo: 'agua', ruta: [[0, 0, 0]] }, { tipo: 'agua', ruta: [[0, 0, 0], [1, 2, 3]] }],
    fallos: [{ nombre: 'F', piezas: ['zzz'] }, { nombre: 'G', piezas: ['b'], efecto: 'explotar' }],
  }, 3);
  assert.equal(m.piezas.length, 2, 'ids repetidos fuera');
  assert.equal(m.piezas[0].forma, 'caja');
  assert.deepEqual(m.piezas[0].medidas, [10, 10, 10]);
  assert.equal(m.piezas[0].paso, 3, 'paso limitado al número de pasos');
  assert.deepEqual(m.piezas[1].medidas, [5, 10, 2]);
  assert.equal(m.piezas[1].opacidad, 1, 'sin opacidad explícita, opaca');
  assert.match(m.piezas[1].color, /^#/);
  assert.equal(m.movimientos.length, 1, 'eje nulo fuera');
  assert.equal(m.movimientos[0].tipo, 'girar');
  assert.equal(m.flujos.length, 1);
  assert.equal(m.fallos.length, 1);
  assert.equal(m.fallos[0].efecto, 'vibrar');
});

test('md escapa HTML y solo deja enlaces http(s)', () => {
  const html = md('**hola** <img src=x onerror=alert(1)> [x](javascript:alert(1)) [ok](https://a.es)\n- uno\n- dos\n| a | b |\n|---|---|\n| 1 | 2 |');
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes('href="javascript'));
  assert.ok(html.includes('<a href="https://a.es"'));
  assert.ok(html.includes('<strong>hola</strong>'));
  assert.ok(html.includes('<ul><li>uno</li><li>dos</li></ul>'));
  assert.ok(html.includes('<td>1</td>'));
});

test('dinero formatea y no rompe con monedas inválidas', () => {
  assert.match(dinero(12.5, 'EUR'), /12,50/);
  assert.equal(dinero(5, 'XXXX'), '5 XXXX');
});

test('el ejemplo incluido es coherente: nada se pierde al sanearlo', async () => {
  const bruto = JSON.parse(await readFile(new URL('../ejemplos/lampara-esp32.json', import.meta.url)));
  const g = normalizarGuia(bruto), m = g.modelo3d;
  assert.equal(g.pasos.length, bruto.pasos.length);
  assert.equal(m.piezas.length, bruto.modelo3d.piezas.length);
  assert.equal(m.fallos.length, bruto.modelo3d.fallos.length);
  assert.equal(m.flujos.length, bruto.modelo3d.flujos.length);
  assert.equal(m.verificacion.pasos.length, bruto.modelo3d.verificacion.pasos.length);
  assert.equal(g.presupuesto.escenarios.length, 3);
  for (const x of [...g.herramientas, ...g.materiales]) assert.deepEqual(Object.keys(x.opciones), ['barato', 'equilibrado', 'calidad'], x.nombre);
  const tiendas = new Set(g.proveedores.map((p) => p.nombre));
  for (const e of g.presupuesto.escenarios) for (const d of e.desglose) assert.ok(tiendas.has(d.concepto), `${d.concepto} está en las tiendas`);
  for (const p of m.piezas) assert.ok(p.paso >= 1 && p.paso <= g.pasos.length);
  for (const p of m.piezas.filter((x) => x.forma === 'tubo')) assert.ok(p.ruta.length >= 2, `${p.id} tiene ruta`);
});

// fetch simulado: responde en orden y apunta cada llamada (url, cabeceras y cuerpo)
const paquete = promptGuia('una mesa', { prioridad: 'equilibrado', nivel: 'principiante', pais: 'España' });
function simular(respuestas) {
  const llamadas = [];
  globalThis.fetch = async (url, o = {}) => {
    llamadas.push({ url: String(url), headers: o.headers ?? {}, cuerpo: o.body ? JSON.parse(o.body) : null });
    const r = respuestas[Math.min(llamadas.length, respuestas.length) - 1];
    return { ok: r.ok ?? true, status: r.status ?? 200, json: async () => r.json };
  };
  return llamadas;
}

test('Claude: cabeceras de navegador, búsqueda web y continuación tras pause_turn', async () => {
  const llamadas = simular([
    { json: { stop_reason: 'pause_turn', content: [{ type: 'text', text: '{"titulo":' }, { type: 'web_search_tool_result', content: [{ url: 'https://a.es', title: 'A' }] }] } },
    { json: { stop_reason: 'end_turn', content: [{ type: 'text', text: '"Mesa"}' }] } },
  ]);
  const r = await preguntar({ proveedor: 'claude', claves: { claude: 'k' }, modelos: {}, buscar: true }, paquete);
  assert.equal(r.texto, '{"titulo":"Mesa"}');
  assert.deepEqual(r.fuentes, [{ titulo: 'A', url: 'https://a.es' }]);
  assert.equal(llamadas.length, 2);
  assert.equal(llamadas[0].headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(llamadas[0].headers['x-api-key'], 'k');
  assert.equal(llamadas[0].cuerpo.model, 'claude-haiku-5-5');
  assert.equal(llamadas[0].cuerpo.tools[0].type, 'web_search_20250305');
  assert.equal(llamadas[1].cuerpo.messages.at(-1).role, 'assistant');
});

test('Gemini: clave en cabecera (no en la URL), JSON sin búsqueda y fuentes con búsqueda', async () => {
  let llamadas = simular([{ json: { candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] } }]);
  const base = { proveedor: 'gemini', claves: { gemini: 'g' }, modelos: {}, buscar: false };
  await preguntar(base, paquete);
  assert.ok(!llamadas[0].url.includes('key='));
  assert.equal(llamadas[0].headers['x-goog-api-key'], 'g');
  assert.equal(llamadas[0].cuerpo.generationConfig.responseMimeType, 'application/json');
  assert.equal(llamadas[0].cuerpo.contents[0].role, 'user');
  llamadas = simular([{ json: { candidates: [{ content: { parts: [{ text: '{}' }] }, groundingMetadata: { groundingChunks: [{ web: { uri: 'https://b.es', title: 'B' } }] } }] } }]);
  const r = await preguntar({ ...base, buscar: true }, paquete);
  assert.deepEqual(llamadas[0].cuerpo.tools, [{ google_search: {} }, { url_context: {} }]);
  assert.equal(llamadas[0].cuerpo.generationConfig.responseMimeType, undefined);
  assert.deepEqual(r.fuentes, [{ titulo: 'B', url: 'https://b.es' }]);
});

test('OpenAI compatible: URL base propia y sin clave (Ollama)', async () => {
  const llamadas = simular([{ json: { choices: [{ message: { content: '{"x":1}' } }] } }]);
  const r = await preguntar({ proveedor: 'openai', claves: {}, modelos: { openai: 'llama3' }, base: 'http://localhost:11434/v1/' }, paquete);
  assert.equal(llamadas[0].url, 'http://localhost:11434/v1/chat/completions');
  assert.equal(llamadas[0].headers.authorization, undefined);
  assert.equal(llamadas[0].cuerpo.messages[0].role, 'system');
  assert.equal(r.texto, '{"x":1}');
});

test('errores de la API se explican en español', async () => {
  simular([{ ok: false, status: 401, json: { error: { message: 'invalid x-api-key' } } }]);
  await assert.rejects(preguntar({ proveedor: 'claude', claves: { claude: 'mala' }, modelos: {} }, paquete), /La clave no es válida/);
  await assert.rejects(preguntar({ proveedor: 'gemini', claves: {}, modelos: {} }, paquete), /Falta tu clave/);
});

test('modo manual: un único texto con instrucciones y conversación', async () => {
  const r = await preguntar({ proveedor: 'manual' }, { ...paquete, partes: undefined }, { manual: async (t) => `eco:${t.length}` }); // el chat va en una sola petición
  assert.match(r.texto, /^eco:\d+/);
  const t = textoManual(paquete);
  assert.ok(t.includes('Eres Dudu') && t.includes('Quiero crear: una mesa') && t.includes('solo con el objeto JSON'));
});

test('el chat no repite la pregunta actual ni manda mensajes fallidos', () => {
  const p = { consulta: 'mesa', prefs: {}, guia: { titulo: 'Mesa' }, chat: [{ rol: 'usuario', texto: 'hola' }, { rol: 'dudu', texto: 'qué tal' }, { rol: 'usuario', texto: 'falla', fallida: true }, { rol: 'error', texto: 'x' }] };
  const { messages } = promptChat(p, 'nueva');
  assert.equal(messages.at(-1).content, 'nueva');
  assert.ok(!messages.some((m) => m.content === 'falla' || m.content === 'x'));
  assert.equal(messages.filter((m) => m.content === 'nueva').length, 1);
});

test('las opciones por nivel se sanean y el presupuesto sale de ellas', () => {
  const g = normalizarGuia({
    pasos: [{ titulo: 'a' }],
    materiales: [
      { nombre: 'Placa', precio: 9, opciones: { barato: { producto: 'Clon', proveedor: 'AliExpress', precio: 4 }, equilibrado: { producto: 'Marca', proveedor: 'Amazon', precio: '8.5' }, calidad: { producto: 'Original', proveedor: 'Mouser', precio: 11 }, raro: { producto: 'x' } } },
      { nombre: 'Tabla', precio: 3, opciones: { barato: { producto: 'La que tengas', proveedor: '', precio: 0 }, equilibrado: { producto: 'Pino', proveedor: 'Amazon', precio: 3 } } },
    ],
    presupuesto: { escenarios: [{ nivel: 'calidad', notas: 'Original', desglose: [{ concepto: 'inventado', importe: 999 }] }] },
  });
  assert.deepEqual(Object.keys(g.materiales[0].opciones), ['barato', 'equilibrado', 'calidad']);
  assert.equal(g.materiales[0].opciones.equilibrado.precio, 8.5);
  const [barato, eq, cal] = g.presupuesto.escenarios;
  assert.deepEqual(barato.desglose, [{ concepto: 'AliExpress', importe: 4 }], 'lo gratis no suma');
  assert.deepEqual(eq.desglose, [{ concepto: 'Amazon', importe: 11.5 }]);
  assert.equal(totalEscenario(cal), 14, 'sin nivel calidad, la tabla usa el equilibrado');
  assert.equal(cal.notas, 'Original');
});

test('opcion() cae al nivel equilibrado o al dato general', async () => {
  const { opcion } = await import('../js/core.js');
  assert.equal(opcion({ opciones: { equilibrado: { producto: 'E' } } }, 'calidad').producto, 'E');
  assert.deepEqual(opcion({ nombre: 'N', precio: 2, opciones: {} }, 'barato'), { producto: 'N', proveedor: '', precio: 2, por_que: '' });
});

test('las fases: preparación y pruebas se sanean y las guías antiguas sacan pruebas de la comprobación', () => {
  const g = normalizarGuia({
    pasos: [{ titulo: 'a' }],
    preparacion: [{ titulo: 'Corta', tiempo: '5 min', usa: ['Sierra'], pasos: ['Mide', ''], truco: 't' }, { titulo: 'Sin pasos' }],
    pruebas: [{ titulo: 'Enciende', haz: 'Enchufa', debe: 'Luz', causas: [{ causa: 'Cable', mira: 'm', arregla: 'a' }, { mira: 'sin causa' }] }, { titulo: 'Sin debe' }],
  });
  assert.deepEqual(g.preparacion, [{ titulo: 'Corta', tiempo: '5 min', usa: ['Sierra'], pasos: ['Mide'], truco: 't' }]);
  assert.equal(g.pruebas.length, 1);
  assert.equal(g.pruebas[0].corto, 'Enciende');
  assert.equal(g.pruebas[0].causas.length, 1);
  const vieja = normalizarGuia({ pasos: [{ titulo: 'a' }], modelo3d: { piezas: [{ id: 'x', forma: 'caja' }], verificacion: { pasos: [{ titulo: 'La fuente da energía', dato: '5 V', comprobacion: 'Mide con el multímetro', piezas: ['x'] }] }, fallos: [{ nombre: 'Fuente débil', causa: 'c', solucion: 's', piezas: ['x'] }] } });
  assert.deepEqual(vieja.pruebas, [{ titulo: 'La fuente da energía', corto: 'La fuente', haz: 'Mide con el multímetro', debe: '5 V', causas: [{ causa: 'Fuente débil', mira: 'c', arregla: 's' }] }]);
});

test('las piezas genéricas guardan sus propias medidas y el prompt las enseña', () => {
  const m = normalizarModelo({ piezas: [{ id: 't', forma: 'caja', modelo: 'tornillo', medidas: [0.4, 3] }, { id: 's', modelo: 'servo' }] }, 1);
  assert.deepEqual(m.piezas[0].medidas, [0.4, 3]);
  assert.deepEqual(m.piezas[1].medidas, [], 'sin medidas: la pieza pone las suyas, no 10 cm');
  const s = promptGuia('x', {}).system;
  assert.match(s, /bisagra_cazoleta: \[diámetro/);
  assert.match(s, /"preparacion"/);
  assert.match(s, /"pruebas"/);
});

test('el mini PC no pide clave y usa su dirección', async () => {
  let url;
  globalThis.fetch = async (u) => { url = u; return { ok: true, json: async () => ({ choices: [{ message: { content: '{}' } }] }) }; };
  await preguntar({ proveedor: 'minipc', claves: {}, modelos: {}, baseMini: 'http://192.168.1.50:11434/v1' }, { system: 's', messages: [], json: true });
  assert.equal(url, 'http://192.168.1.50:11434/v1/chat/completions');
  await preguntar({ proveedor: 'minipc', claves: {}, modelos: {} }, { system: 's', messages: [], json: true });
  assert.equal(url, 'http://minipc.local:11434/v1/chat/completions');
});

test('lee lo que rompen ChatGPT y Gemini: saltos de línea, comillas, comentarios, texto detrás y respuestas cortadas', async () => {
  const { leerJSON } = await import('../js/core.js');
  assert.deepEqual(leerJSON('{"a":"línea 1\nlínea 2"}').datos, { a: 'línea 1\nlínea 2' });
  assert.deepEqual(leerJSON('{"a":"pulsa "Instalar" ya","b":1}').datos, { a: 'pulsa "Instalar" ya', b: 1 });
  assert.deepEqual(leerJSON('```json\n{ // guía\n"a": 1, /* x */ "b": "http://x.es" }\n```').datos, { a: 1, b: 'http://x.es' });
  assert.deepEqual(leerJSON('{“a”: “hola”}').datos, { a: 'hola' });
  assert.deepEqual(leerJSON('{"a":1}\n\n¿Quieres algo más? {no}').datos, { a: 1 });
  const c = leerJSON('Aquí va:\n```json\n{"titulo":"Reloj","pasos":[{"titulo":"Uno"},{"titulo":"Do');
  assert.equal(c.cortada, true);
  assert.deepEqual(c.datos, { titulo: 'Reloj', pasos: [{ titulo: 'Uno' }, { titulo: 'Do' }] });
});

test('modo manual por partes: tres peticiones en el mismo chat y una guía junta', async () => {
  const pedidas = [];
  const respuestas = ['```json\n{"titulo":"Reloj","materiales":[]}\n```', '{"pasos":[{"titulo":"Uno"}],"pruebas":[]}', '{"modelo3d":{"piezas":[]}}'];
  const manual = async (texto, info) => { pedidas.push([texto, info]); return respuestas[info.parte - 1]; };
  const r = await preguntar({ proveedor: 'manual' }, promptGuia('un reloj', {}), { manual });
  assert.equal(pedidas.length, 3);
  assert.match(pedidas[0][0], /PARTE 1 DE 3/);
  assert.match(pedidas[0][0], /Quiero crear: un reloj/);
  assert.match(pedidas[1][0], /^PARTE 2 DE 3/);
  assert.ok(!pedidas[1][0].includes('Quiero crear'), 'las siguientes partes no repiten todo');
  assert.deepEqual(JSON.parse(r.texto), { titulo: 'Reloj', materiales: [], pasos: [{ titulo: 'Uno' }], pruebas: [], modelo3d: { piezas: [] } });
  const { comprobar } = pedidas[1][1];
  assert.match(comprobar('{"titulo":"otra cosa"}'), /no es la parte 2/);
  assert.match(comprobar('{"pasos":[{"titulo":"Un'), /^aviso:.*cortada/);
  assert.match(comprobar(respuestas[1]), /^aviso:.*falta: preparacion/, 'si faltan claves, avisa pero deja seguir');
  assert.equal(comprobar('{"pasos":[],"preparacion":[],"pruebas":[],"inconvenientes":[],"seguridad":[],"mantenimiento":[]}'), '');
});

test('enlaces de compra: solo fichas de producto de su tienda y comprobadas otra vez', async () => {
  const { fichaProducto, enlacesBuenos, normalizarGuia } = await import('../js/core.js');
  assert.ok(fichaProducto('https://www.amazon.es/Bosch-EasyImpact/dp/B07CRK8Z3S?th=1', 'https://www.amazon.es'));
  assert.ok(!fichaProducto('https://www.amazon.es/s?k=taladro'));
  assert.ok(!fichaProducto('https://www.amazon.es/'));
  assert.ok(!fichaProducto('https://www.amazon.com/dp/B07CRK8Z3S', 'https://www.amazon.es'), 'otra tienda');
  assert.ok(fichaProducto('https://es.aliexpress.com/item/1005006123456789.html'));
  assert.ok(!fichaProducto('https://es.aliexpress.com/wholesale?SearchText=reloj'));
  assert.ok(!fichaProducto('https://www.google.com/search?q=x'));
  assert.ok(fichaProducto('https://www.totenart.com/es/pan-de-plata-imitacion-25-hojas', 'https://www.totenart.com'));
  const pedidos = [{ url: 'https://a.es/p/1' }, { url: 'https://a.es/p/2' }, { url: 'https://a.es/p/3' }];
  const texto = '```json\n{"enlaces":[{"url":"https://a.es/p/1","ok":true},{"url":"https://a.es/p/2","ok":false},{"url":"https://a.es/p/3","ok":true},{"url":"https://inventado.es","ok":true}]}\n```';
  assert.deepEqual([...enlacesBuenos({ texto }, pedidos)], ['https://a.es/p/1', 'https://a.es/p/3']);
  assert.deepEqual([...enlacesBuenos({ texto, abiertas: ['https://www.a.es/p/3/'] }, pedidos)], ['https://a.es/p/3'], 'por API tiene que haberla abierto');
  assert.equal(enlacesBuenos({ texto: 'no lo sé' }, pedidos).size, 0);
  const g = normalizarGuia({ materiales: [{ nombre: 'a', opciones: { barato: { producto: 'p', url: 'javascript:alert(1)' } } }] });
  assert.equal(g.materiales[0].opciones.barato.url, '');
});
