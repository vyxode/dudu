// Conexión con la IA. Cada proveedor traduce el paquete { system, messages, json } a su API y devuelve { texto, fuentes }.
// Las peticiones salen directamente del navegador del usuario con SU clave: Dudu no tiene servidor.
import { leerJSON } from './core.js';

export const PROVEEDORES = {
  claude: { nombre: 'Claude (API de Anthropic)', modelo: 'claude-haiku-5-5', clave: 'https://platform.claude.com/settings/keys', busqueda: true },
  gemini: { nombre: 'Gemini (gratis)', modelo: 'gemini-3.8-flash', clave: 'https://aistudio.google.com/apikey', busqueda: true },
  openai: { nombre: 'OpenAI o compatible', modelo: 'gpt-5.4-mini', clave: 'https://platform.openai.com/api-keys', busqueda: false, base: 'https://api.openai.com/v1' },
  minipc: { nombre: 'Mi mini PC', modelo: 'qwen3:8b', clave: '', busqueda: false, base: 'http://minipc.local:11434/v1' }, // Ollama en casa, sin clave
  manual: { nombre: 'Manual con tu chat', modelo: '', busqueda: false },
};

/** URL del servidor compatible con OpenAI: la que se puso en Ajustes o, para el mini PC, su dirección en casa. */
const baseDe = (a) => (a.proveedor === 'minipc' ? a.baseMini || PROVEEDORES.minipc.base : a.base);

async function pedir(url, opciones) {
  let r;
  try { r = await fetch(url, opciones); } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('No se pudo conectar con la IA. Revisa tu conexión (o la URL base, si usas un servidor propio).');
  }
  const datos = await r.json().catch(() => ({}));
  if (r.ok) return datos;
  const detalle = datos.error?.message || datos.message || r.statusText;
  const motivo = { 400: 'Petición rechazada', 401: 'La clave no es válida', 403: 'La clave no tiene permiso para este modelo', 404: 'Ese modelo no existe', 429: 'Has llegado al límite de uso de tu clave; espera un poco o revisa tu plan' }[r.status] || `Error ${r.status} de la IA`;
  throw new Error(`${motivo}. ${detalle}`.trim());
}

async function claude(cfg, { system, messages }, signal) {
  const cabeceras = {
    'content-type': 'application/json', 'x-api-key': cfg.clave, 'anthropic-version': '2026-10-21',
    'anthropic-dangerous-direct-browser-access': 'true', // la clave es del propio usuario y se queda en su navegador
  };
  const cuerpo = { model: cfg.modelo, max_tokens: 24000, system, messages: [...messages] };
  const abrir = { type: 'web_fetch_20250910', name: 'web_fetch', max_uses: 20 }; // abre las fichas de producto para comprobarlas
  if (cfg.buscar || cfg.abrir) cuerpo.tools = [...(cfg.buscar ? [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }] : []), abrir];
  let texto = '';
  const fuentes = [], abiertas = [];
  for (let vuelta = 0; vuelta < 4; vuelta++) { // la búsqueda web puede pausar el turno (pause_turn): se continúa
    const d = await pedir('https://api.anthropic.com/v1/messages', { method: 'POST', headers: cabeceras, body: JSON.stringify(cuerpo), signal });
    for (const b of d.content ?? []) {
      if (b.type === 'text') texto += b.text;
      if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) fuentes.push(...b.content.map((r) => ({ titulo: r.title, url: r.url })));
      if (b.type === 'web_fetch_tool_result' && b.content?.type === 'web_fetch_result') abiertas.push(b.content.url);
    }
    if (d.stop_reason !== 'pause_turn') break;
    cuerpo.messages.push({ role: 'assistant', content: d.content });
  }
  return { texto, fuentes, abiertas };
}

async function gemini(cfg, { system, messages, json }, signal) {
  const cuerpo = {
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
    generationConfig: json && !cfg.buscar && !cfg.abrir ? { responseMimeType: 'application/json' } : {}, // con herramientas se pide JSON solo por instrucciones
  };
  if (cfg.buscar || cfg.abrir) cuerpo.tools = [...(cfg.buscar ? [{ google_search: {} }] : []), { url_context: {} }]; // url_context abre las páginas
  const d = await pedir(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.modelo)}:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.clave }, body: JSON.stringify(cuerpo), signal,
  });
  const c = d.candidates?.[0];
  if (!c?.content) throw new Error(`Gemini no devolvió respuesta${c?.finishReason ? ` (${c.finishReason})` : ''}.`);
  return {
    texto: c.content.parts.map((p) => p.text ?? '').join(''),
    fuentes: (c.groundingMetadata?.groundingChunks ?? []).map((g) => g.web).filter(Boolean).map((w) => ({ titulo: w.title, url: w.uri })),
    abiertas: (c.urlContextMetadata?.urlMetadata ?? []).filter((u) => u.urlRetrievalStatus === 'URL_RETRIEVAL_STATUS_SUCCESS').map((u) => u.retrievedUrl),
  };
}

async function openai(cfg, { system, messages, json }, signal) {
  const base = (cfg.base || PROVEEDORES.openai.base).replace(/\/+$/, '');
  const cuerpo = { model: cfg.modelo, messages: [{ role: 'system', content: system }, ...messages] };
  if (json) cuerpo.response_format = { type: 'json_object' };
  const d = await pedir(`${base}/chat/completions`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(cfg.clave && { authorization: `Bearer ${cfg.clave}` }) }, body: JSON.stringify(cuerpo), signal,
  });
  return { texto: d.choices?.[0]?.message?.content ?? '', fuentes: [] };
}

/** Convierte el paquete en un único texto para pegarlo en cualquier chat (Claude, ChatGPT, Gemini...). */
export function textoManual({ system, messages }) {
  const conversacion = messages.map((m) => `${m.role === 'user' ? 'USUARIO' : 'DUDU'}:\n${m.content}`).join('\n\n');
  return `${system}\n\n--- CONVERSACIÓN ---\n\n${conversacion}\n\n--- FIN ---\nResponde ahora como DUDU, solo con el objeto JSON pedido (si es largo, entero y sin cortar).\n${FORMA_CHAT}`;
}
const FORMA_CHAT = 'Escríbelo en un único bloque de código ```json, sin texto antes ni después, sin comentarios, con comillas dobles rectas y los saltos de línea de los textos escritos como \\n. No uses lienzos, canvas ni documentos aparte: responde en el propio chat.';

/** Petición de cada trozo de la guía en modo manual: el primero lleva todas las instrucciones; los demás siguen en el mismo chat. */
function textoParte(paquete, i) {
  const claves = paquete.partes[i].map((k) => `"${k}"`).join(', '), n = paquete.partes.length;
  const pide = `Devuelve SOLO un objeto JSON con estas claves: ${claves}, con el formato y las reglas de arriba, completo y sin cortar.`;
  return i ? `PARTE ${i + 1} DE ${n} de la misma guía. ${pide} Coherente con lo que ya has respondido (mismos nombres de herramientas, materiales, tiendas y pasos).\n${FORMA_CHAT}`
    : `${textoManual(paquete)}\n\nLa guía es muy larga, así que la haremos en ${n} partes en este mismo chat. PARTE 1 DE ${n}: ${pide}`;
}

/** Modo manual por partes: pide cada trozo, comprueba que trae sus claves y junta la guía. */
async function manualPorPartes(paquete, manual) {
  let guia = {};
  for (let i = 0; i < paquete.partes.length; i++) {
    const claves = paquete.partes[i];
    const comprobar = (r) => { // lo que no sirve se avisa en el diálogo, sin perder lo ya pegado
      let d;
      try { d = leerJSON(r); } catch (e) { return `${e.message} Copia la respuesta entera del chat, con su bloque de código.`; }
      if (d.datos.error) return '';
      const faltan = claves.filter((k) => !(k in d.datos));
      if (faltan.length === claves.length) return `Esa respuesta no es la parte ${i + 1}: le faltan ${faltan.join(', ')}. Copia la petición de esta parte y pégala en el mismo chat.`;
      if (d.cortada || faltan.length) return `aviso:La respuesta llegó cortada${faltan.length ? ` (falta: ${faltan.join(', ')})` : ''}. Pídele en el chat «Repite esta parte entera, más resumida si no te cabe» y pega la nueva, o pulsa otra vez «Usar respuesta» para seguir con lo que ha llegado.`;
      return '';
    };
    const r = await manual(textoParte(paquete, i), { parte: i + 1, de: paquete.partes.length, comprobar });
    const { datos } = leerJSON(r);
    if (datos.error) return { texto: JSON.stringify(datos), fuentes: [] };
    guia = { ...guia, ...Object.fromEntries(claves.filter((k) => k in datos).map((k) => [k, datos[k]])) };
  }
  return { texto: JSON.stringify(guia), fuentes: [] };
}

/** Punto único de entrada. `manual` es la función de la interfaz que muestra el texto y devuelve lo que pega el usuario. */
export async function preguntar(ajustes, paquete, { signal, manual } = {}) {
  const id = ajustes.proveedor;
  if (id === 'manual') return paquete.partes ? manualPorPartes(paquete, manual) : { texto: await manual(textoManual(paquete), paquete.manual ?? {}), fuentes: [] };
  const cfg = { clave: ajustes.claves?.[id] ?? '', modelo: ajustes.modelos?.[id] || PROVEEDORES[id].modelo, buscar: ajustes.buscar && PROVEEDORES[id].busqueda, abrir: paquete.abrir && PROVEEDORES[id].busqueda, base: baseDe(ajustes) };
  if (!cfg.clave && !['openai', 'minipc'].includes(id)) throw new Error('Falta tu clave de IA. Ábrela en Ajustes o usa el modo manual con tu chat.');
  const fn = { claude, gemini, openai, minipc: openai }[id];
  if (!fn) throw new Error('Proveedor de IA desconocido. Revisa los Ajustes.');
  return fn(cfg, paquete, signal);
}

/** Si la IA puede abrir páginas web para comprobar enlaces: tu chat en modo manual, o Claude y Gemini por API. Las demás no ven internet. */
export const puedeAbrirWeb = (a) => a.proveedor === 'manual' || ['claude', 'gemini'].includes(a.proveedor);

/** Lista los modelos disponibles para la clave, para no depender de nombres que caducan. */
export async function listarModelos(ajustes) {
  const id = ajustes.proveedor, clave = ajustes.claves?.[id] ?? '';
  if (id === 'claude') {
    const d = await pedir('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': clave, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' } });
    return d.data.map((m) => m.id);
  }
  if (id === 'gemini') {
    const d = await pedir('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': clave } });
    return d.models.filter((m) => m.supportedGenerationMethods?.includes('generateContent')).map((m) => m.name.replace(/^models\//, ''));
  }
  if (id === 'openai' || id === 'minipc') {
    const base = (baseDe(ajustes) || PROVEEDORES.openai.base).replace(/\/+$/, '');
    const d = await pedir(`${base}/models`, { headers: clave ? { authorization: `Bearer ${clave}` } : {} });
    return d.data.map((m) => m.id).sort();
  }
  return [];
}
