// Lógica pura de Dudu (sin DOM): leer la respuesta de la IA, sanear la guía y el modelo 3D, dinero y Markdown seguro.

const FORMAS = { caja: [10, 10, 10], cilindro: [5, 10], cono: [5, 10], esfera: [5], toro: [10, 2], capsula: [3, 12], tubo: [0.5] };
const MATERIALES = ['madera', 'metal', 'plastico', 'vidrio', 'goma', 'tela', 'piedra', 'agua', 'electronica'];
const COLOR_MATERIAL = { madera: '#b98a5a', metal: '#9aa3a8', plastico: '#d9dde0', vidrio: '#cfe8ef', goma: '#2b2b2b', tela: '#8a7f9e', piedra: '#9e968a', agua: '#4aa8d8', electronica: '#2f5d50' };
const MOVIMIENTOS = ['girar', 'oscilar', 'deslizar', 'pulso'];
const EFECTOS = ['vibrar', 'soltarse', 'romperse', 'atascarse', 'sobrecalentar', 'fuga', 'cortocircuito'];
const FLUJOS = ['agua', 'aire', 'electricidad', 'calor', 'datos'];
const NIVELES = ['barato', 'equilibrado', 'calidad'];
const EXTREMOS = ['ninguno', 'dupont', 'pata', 'microusb', 'usbc', 'soldadura', 'borne'];
/** Piezas genéricas que dibuja js/piezas.js y qué significan sus medidas en cm (lo lee también el prompt de la IA). */
export const GENERICAS = {
  tornillo: '[diámetro, largo] p. ej. [0.4, 3]', taco: '[diámetro, largo] p. ej. [0.8, 4]', tuerca: '[métrica] p. ej. [0.6] para M6', arandela: '[métrica]',
  bisagra: '[alto, ancho abierto] bisagra de libro', bisagra_cazoleta: '[diámetro de la cazoleta] de mueble, p. ej. [3.5]', escuadra: '[lado, ancho]',
  tirador: '[distancia entre tornillos] p. ej. [12.8]', pomo: '[radio]', rueda: '[radio, ancho]',
  motor_dc: '[radio, largo] motor de continua', servo: 'microservo SG90 (sin medidas)', pila: '[radio, largo] 18650 = [0.9, 6.5], AA = [0.7, 5]',
  led: '[radio] LED de 5 mm = [0.25]; su color es el de la luz', pulsador: '[lado] 6 mm = [0.6]', potenciometro: '[radio]', interruptor: '[ancho, largo] de balancín',
  ventilador: '[lado, grosor]', zumbador: '[radio]',
};

const ANCLA = /^[a-z0-9_]{1,40}:[\w+-]{1,20}$/i; // "pieza:ancla", p. ej. "protoboard:a14" o "esp32:usb"

/** Arregla lo que los chats (ChatGPT, Gemini…) suelen romper: comentarios, saltos de línea y comillas sin escapar dentro de los textos y comillas tipográficas. */
function limpiar(s) {
  let out = '', enTexto = false, tipografico = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (enTexto) {
      if (c === '\\') { out += c + (s[i + 1] ?? ''); i++; continue; }
      if (c === '"' || (tipografico && (c === '”' || c === '“'))) { // ¿cierra el texto? solo si detrás viene , : } ] o el final; si no, es una comilla dentro del texto
        const sig = s.slice(i + 1).match(/\S/)?.[0];
        if (!sig || ',:}]'.includes(sig)) { enTexto = false; out += '"'; } else out += '\\"';
        continue;
      }
      out += c === '\n' ? '\\n' : c === '\t' ? '\\t' : c === '\r' ? '' : c;
      continue;
    }
    if (c === '"' || c === '“' || c === '”') { enTexto = true; tipografico = c !== '"'; out += '"'; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { const k = s.indexOf('*/', i + 2); i = k < 0 ? s.length : k + 1; continue; }
    out += c;
  }
  return out.replace(/,(\s*[}\]])/g, '$1');
}
/** Cierra un JSON cortado a medias: termina el texto abierto, quita la última clave sin valor y cierra llaves y corchetes. */
function recorrer(t) { // pila de llaves abiertas y si acaba dentro de un texto; fin: dónde se cierra el primer objeto
  const pila = [];
  let enTexto = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (enTexto) { if (c === '\\') i++; else if (c === '"') enTexto = false; continue; }
    if (c === '"') enTexto = true;
    else if (c === '{' || c === '[') pila.push(c === '{' ? '}' : ']');
    else if ((c === '}' || c === ']') && pila.pop() && !pila.length) return { pila, enTexto, fin: i };
  }
  return { pila, enTexto, fin: -1 };
}
function cerrar(t) {
  const { pila, enTexto } = recorrer(t);
  let r = enTexto ? `${t}"` : t;
  r = r.replace(/\s+$/, '').replace(/,?\s*"[^"]*"\s*:\s*$/, '').replace(/[,:]\s*$/, '');
  return r + pila.reverse().join('');
}

/** Lee el primer objeto JSON de un texto (admite ```json, texto alrededor, errores típicos de los chats y respuestas cortadas). */
export function leerJSON(texto) {
  const s = String(texto ?? '');
  const cerco = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const cuerpo = cerco ? cerco[1] : s;
  const a = cuerpo.indexOf('{'), b = cuerpo.lastIndexOf('}');
  if (a < 0) throw new Error('La respuesta no contiene una guía en formato JSON.');
  const prueba = (t) => { try { return JSON.parse(t); } catch { return undefined; } };
  const bien = b > a && prueba(cuerpo.slice(a, b + 1));
  if (bien !== undefined && bien !== false) return { datos: bien, cortada: false };
  let t = limpiar(cuerpo.slice(a));
  const { fin } = recorrer(t);
  if (fin > 0) { const d = prueba(t.slice(0, fin + 1)); if (d !== undefined) return { datos: d, cortada: false }; } // sin lo que el chat escribe detrás
  // cortada: se queda con todo lo que se pueda leer, retrocediendo de coma en coma si el final está a medias
  for (let k = 0; k < 400 && t.length > 1; k++) {
    const d = prueba(cerrar(t));
    if (d !== undefined && Object.keys(d).length) return { datos: d, cortada: true };
    t = t.slice(0, Math.max(1, t.lastIndexOf(',')));
  }
  throw new Error('La respuesta llegó incompleta o mal formada. Vuelve a intentarlo.');
}
export const parseJSON = (texto) => leerJSON(texto).datos;

const lista = (v) => (Array.isArray(v) ? v : []);
const texto = (v) => (v == null ? '' : String(v));
const num = (v, def = 0) => (Number.isFinite(Number(v)) ? Number(v) : def);
const vec3 = (v, def = [0, 0, 0]) => (Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((x) => Number.isFinite(Number(x))) ? v.slice(0, 3).map(Number) : def);
const color = (v, def) => (/^#[0-9a-f]{6}$/i.test(v) ? v : def);
const enum_ = (v, opciones, def) => (opciones.includes(v) ? v : def);
const opciones = (o) => Object.fromEntries(NIVELES.filter((n) => texto(o?.[n]?.producto)).map((n) => [n, { // qué comprar en cada nivel: lo más barato, equilibrado o la mejor calidad
  producto: texto(o[n].producto), proveedor: texto(o[n].proveedor), precio: Math.max(0, num(o[n].precio)), por_que: texto(o[n].por_que), url: urlSegura(o[n].url),
}]));
const numPasos = (v, total) => [...new Set(lista(v).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= total))]; // pasos de la guía donde se usa algo

/** Garantiza que la guía tiene todas las secciones con el tipo correcto, para pintar sin comprobaciones. */
export function normalizarGuia(g = {}) {
  if (g.error) return { error: texto(g.error) };
  const pasos = lista(g.pasos).map((p) => ({
    titulo: texto(p.titulo), detalle: texto(p.detalle), tiempo: texto(p.tiempo),
    herramientas: lista(p.herramientas).map(texto), consejos: lista(p.consejos).map(texto),
    errores: lista(p.errores).map(texto), comprobacion: texto(p.comprobacion),
  }));
  const escenarios = lista(g.presupuesto?.escenarios).map((e) => ({
    nivel: enum_(e.nivel, NIVELES, 'equilibrado'), notas: texto(e.notas),
    desglose: lista(e.desglose).map((d) => ({ concepto: texto(d.concepto), importe: Math.max(0, num(d.importe)) })),
  }));
  const guia = {
    titulo: texto(g.titulo) || 'Proyecto sin título', resumen: texto(g.resumen),
    dificultad: texto(g.dificultad), tiempo: texto(g.tiempo), moneda: /^[A-Z]{3}$/.test(g.moneda) ? g.moneda : 'EUR',
    preguntas: lista(g.preguntas).map(texto).slice(0, 6),
    herramientas: lista(g.herramientas).map((h) => ({
      nombre: texto(h.nombre), uso: texto(h.uso), especificacion: texto(h.especificacion), pasos: numPasos(h.pasos, pasos.length), imprescindible: h.imprescindible !== false,
      precio: Math.max(0, num(h.precio)), alternativa: texto(h.alternativa), consejo: texto(h.consejo), seguridad: texto(h.seguridad), opciones: opciones(h.opciones),
    })),
    materiales: lista(g.materiales).map((m) => ({
      nombre: texto(m.nombre), referencia: texto(m.referencia), grupo: texto(m.grupo) || 'Materiales', cantidad: texto(m.cantidad), para_que: texto(m.para_que),
      especificacion: texto(m.especificacion), pasos: numPasos(m.pasos, pasos.length), precio: Math.max(0, num(m.precio)), alternativa: texto(m.alternativa),
      ofertas: lista(m.ofertas).map((o) => ({ proveedor: texto(o.proveedor), precio: Math.max(0, num(o.precio)), plazo: texto(o.plazo), nota: texto(o.nota) })).filter((o) => o.proveedor),
      opciones: opciones(m.opciones),
    })),
    proveedores: lista(g.proveedores).map((p) => ({
      nombre: texto(p.nombre), enfoque: enum_(p.enfoque, ['calidad', 'precio', 'equilibrio'], 'equilibrio'), que_comprar: texto(p.que_comprar),
      por_que: texto(p.por_que), contras: texto(p.contras), plazo: texto(p.plazo), envio: texto(p.envio), url: urlSegura(p.url),
    })),
    presupuesto: { escenarios },
    pasos,
    inconvenientes: lista(g.inconvenientes).map((i) => ({ problema: texto(i.problema), probabilidad: enum_(i.probabilidad, ['baja', 'media', 'alta'], 'media'), prevencion: texto(i.prevencion), solucion: texto(i.solucion) })),
    seguridad: lista(g.seguridad).map(texto), mantenimiento: lista(g.mantenimiento).map(texto),
    preparacion: lista(g.preparacion).map((t) => ({ // fase 2: lo que se deja listo antes de montar
      titulo: texto(t.titulo), tiempo: texto(t.tiempo), usa: lista(t.usa).map(texto), pasos: lista(t.pasos).map(texto).filter(Boolean), truco: texto(t.truco),
    })).filter((t) => t.titulo && t.pasos.length),
    modelo3d: normalizarModelo(g.modelo3d, pasos.length),
  };
  guia.pruebas = lista(g.pruebas).map((t) => ({ // fase 4: pruebas del resultado; cada causa dice qué mirar y cómo arreglarlo
    titulo: texto(t.titulo), corto: texto(t.corto) || texto(t.titulo).split(' ').slice(0, 2).join(' '), haz: texto(t.haz), debe: texto(t.debe),
    causas: lista(t.causas).map((c) => ({ causa: texto(c.causa), mira: texto(c.mira), arregla: texto(c.arregla) })).filter((c) => c.causa),
  })).filter((t) => t.titulo && t.debe);
  if (!guia.pruebas.length) { // guías antiguas: las pruebas salen de la comprobación y los fallos
    const fs = guia.modelo3d.fallos.map((f) => ({ causa: f.nombre, mira: f.causa, arregla: f.solucion }));
    guia.pruebas = guia.modelo3d.verificacion.pasos.filter((p) => p.comprobacion).map((p) => ({ titulo: p.titulo, corto: p.titulo.split(' ').slice(0, 2).join(' '), haz: p.comprobacion, debe: p.dato || p.explicacion, causas: fs }));
  }
  if (guia.materiales.some((m) => Object.keys(m.opciones).length)) { // con opciones por nivel, el presupuesto sale de ellas: siempre cuadra con lo que se recomienda
    guia.presupuesto.escenarios = NIVELES.map((nivel) => {
      const porTienda = new Map();
      for (const m of guia.materiales) { const o = opcion(m, nivel); if (o.precio) porTienda.set(o.proveedor || 'Otros', (porTienda.get(o.proveedor || 'Otros') ?? 0) + o.precio); }
      return { nivel, notas: escenarios.find((e) => e.nivel === nivel)?.notas ?? '', desglose: [...porTienda].map(([concepto, importe]) => ({ concepto, importe: Math.round(importe * 100) / 100 })) };
    });
  }
  return guia;
}

/** Lo que se recomienda comprar de una herramienta o material en un nivel; si la guía no trae ese nivel, el más cercano o el dato general. */
export const opcion = (x, nivel) => x.opciones?.[nivel] ?? x.opciones?.equilibrado ?? Object.values(x.opciones ?? {})[0] ?? { producto: x.nombre, proveedor: x.ofertas?.[0]?.proveedor ?? '', precio: x.precio, por_que: '' };

/** Sanea el modelo 3D: formas y medidas válidas, piezas existentes en movimientos y fallos, pasos dentro de rango. */
export function normalizarModelo(m = {}, numPasos = 0) {
  const ids = new Set();
  const piezas = lista(m?.piezas).filter((p) => p && p.id != null && !ids.has(String(p.id)) && ids.add(String(p.id))).slice(0, 80).map((p) => {
    const forma = enum_(p.forma, Object.keys(FORMAS), 'caja');
    const material = enum_(p.material, MATERIALES, 'plastico');
    const def = FORMAS[forma];
    const medidas = def.map((d, i) => { const v = num(lista(p.medidas)[i], d); return v > 0 ? Math.min(v, 1e5) : d; });
    if (forma === 'cilindro' && num(lista(p.medidas)[2], -1) >= 0) medidas.push(Math.min(num(p.medidas[2]), 1e5)); // radio inferior opcional (cuencos, patas cónicas)
    const opacidad = Math.min(1, Math.max(0.15, num(p.opacidad, 1)));
    const pieza = {
      id: String(p.id), nombre: texto(p.nombre) || String(p.id), forma, medidas, material, opacidad,
      pos: vec3(p.pos), rot: vec3(p.rot), color: color(p.color, COLOR_MATERIAL[material]),
      paso: Math.max(1, Math.min(Math.round(num(p.paso, 1)), numPasos || Infinity)),
    };
    if (/^[a-z0-9_]{2,40}$/.test(p.modelo)) pieza.modelo = p.modelo; // componente real del catálogo (modelos/<nombre>.glb) o pieza genérica
    if (GENERICAS[pieza.modelo]) pieza.medidas = lista(p.medidas).map(Number).filter((x) => x > 0 && x < 1e4).slice(0, 3); // cada pieza genérica pone sus propias medidas por defecto
    // anclar: [ancla propia, "pieza:ancla"]: coloca la pieza para que esos dos puntos coincidan (p. ej. un pin en su agujero)
    if (pieza.modelo && /^[\w+-]{1,20}$/.test(lista(p.anclar)[0]) && ANCLA.test(lista(p.anclar)[1])) pieza.anclar = p.anclar.slice(0, 2);
    if (forma === 'tubo') { // cables y tuberías: siguen una ruta de puntos [x, y, z] o anclas "pieza:ancla"; su "pos" es el centro de la ruta
      pieza.ruta = lista(p.ruta).map((v) => (ANCLA.test(v) ? v : vec3(v, null))).filter(Boolean);
      pieza.extremos = [0, 1].map((i) => enum_(lista(p.extremos)[i], EXTREMOS, 'ninguno'));
      const nums = pieza.ruta.filter(Array.isArray);
      if (pieza.ruta.length < 2) Object.assign(pieza, { forma: 'cilindro', medidas: [...FORMAS.cilindro] });
      else { if (nums.length) pieza.pos = [0, 1, 2].map((i) => nums.reduce((t, v) => t + v[i], 0) / nums.length); pieza.rot = [0, 0, 0]; }
    }
    return pieza;
  });
  const existe = (id) => ids.has(String(id));
  const movimientos = lista(m?.movimientos).map((v) => ({
    piezas: lista(v.piezas).map(String).filter(existe), tipo: enum_(v.tipo, MOVIMIENTOS, 'girar'),
    eje: vec3(v.eje, [0, 1, 0]), centro: vec3(v.centro), velocidad: Math.min(Math.abs(num(v.velocidad, 1)), 20), amplitud: num(v.amplitud, 20),
  })).filter((v) => v.piezas.length && v.eje.some((x) => x !== 0));
  const cables = new Set(piezas.filter((p) => p.forma === 'tubo').map((p) => p.id));
  const flujos = lista(m?.flujos).map((f) => ({ // un flujo recorre su ruta o, con "sigue", los cables indicados uno tras otro
    tipo: enum_(f.tipo, FLUJOS, 'agua'), nombre: texto(f.nombre), valor: texto(f.valor),
    ruta: lista(f.ruta).map((p) => vec3(p, null)).filter(Boolean), sigue: lista(f.sigue).map(String).filter((id) => cables.has(id)),
  })).filter((f) => f.ruta.length >= 2 || f.sigue.length);
  const fallos = lista(m?.fallos).map((f) => ({
    nombre: texto(f.nombre), causa: texto(f.causa), sintoma: texto(f.sintoma), solucion: texto(f.solucion), prevencion: texto(f.prevencion),
    efecto: enum_(f.efecto, EFECTOS, 'vibrar'), probabilidad: enum_(f.probabilidad, ['baja', 'media', 'alta'], 'media'), piezas: lista(f.piezas).map(String).filter(existe),
  })).filter((f) => f.nombre && f.piezas.length);
  const v = m?.verificacion ?? {};
  const verificacion = {
    veredicto: enum_(v.veredicto, ['funciona', 'condiciones', 'no_funciona'], 'condiciones'), resumen: texto(v.resumen),
    pasos: lista(v.pasos).map((p) => ({
      titulo: texto(p.titulo), explicacion: texto(p.explicacion), dato: texto(p.dato), comprobacion: texto(p.comprobacion),
      estado: enum_(p.estado, ['ok', 'aviso', 'fallo'], 'ok'), piezas: lista(p.piezas).map(String).filter(existe),
      flujos: lista(p.flujos).map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < flujos.length),
    })).filter((p) => p.titulo),
  };
  return { piezas, funcionamiento: texto(m?.funcionamiento), movimientos, flujos, fallos, verificacion };
}

/** Total de un escenario sumando su desglose (no se confía en el total que diga la IA). */
export const totalEscenario = (e) => e.desglose.reduce((s, d) => s + d.importe, 0);

export function dinero(n, moneda = 'EUR') {
  try { return new Intl.NumberFormat('es-ES', { style: 'currency', currency: moneda, maximumFractionDigits: n >= 100 ? 0 : 2 }).format(n); }
  catch { return `${Math.round(n * 100) / 100} ${moneda}`; }
}

export function urlSegura(u) {
  try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; }
}

// Enlaces de compra: solo fichas de producto; búsquedas, categorías y portadas no valen
const NO_FICHA = /[?&](k|q|query|search|searchtext|_nkw|keywords|search_key|search_query)=|\/(s|search|buscar|busqueda|wholesale|sch|c|b|categor[ií]as?|category)(\/|$)/i;
const dominio = (h) => h.replace(/^www\./, '').split('.').slice(-2).join('.'); // shortcut: falla con dominios tipo .co.uk; ampliar si hay tiendas así
/** Comprobación local: que la URL sea una ficha de producto y de la tienda que dice la guía. */
export function fichaProducto(u, urlTienda = '') {
  let x; try { x = new URL(u); } catch { return false; }
  if (!/^https?:$/.test(x.protocol) || x.pathname.length < 2 || /(^|\.)(google|bing|duckduckgo)\./.test(x.hostname) || NO_FICHA.test(x.pathname + x.search)) return false;
  try { if (urlTienda && dominio(new URL(urlTienda).hostname) !== dominio(x.hostname)) return false; } catch { /* tienda sin URL válida: no se compara */ }
  if (/amazon\./.test(x.hostname)) return /\/(dp|gp\/product)\/[A-Z0-9]{10}/i.test(x.pathname);
  if (/aliexpress\./.test(x.hostname)) return /\/item\/\d+/.test(x.pathname);
  if (/ebay\./.test(x.hostname)) return /\/itm\/\d+/.test(x.pathname);
  return true;
}
/** Enlaces que la IA ha vuelto a abrir y da por buenos. Si la IA dice qué páginas abrió de verdad (API), además tienen que estar entre ellas. */
export function enlacesBuenos({ texto, abiertas }, pedidos) {
  const clave = (u) => { try { const x = new URL(u); return dominio(x.hostname) + x.pathname.replace(/\/+$/, ''); } catch { return ''; } };
  const vistas = abiertas && new Set(abiertas.map(clave)), pedidas = new Set(pedidos.map((e) => e.url));
  let d; try { d = leerJSON(texto).datos; } catch { return new Set(); }
  return new Set(lista(d.enlaces).filter((e) => e?.ok === true && pedidas.has(e.url) && (!vistas || vistas.has(clave(e.url)))).map((e) => e.url));
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Markdown mínimo y seguro: escapa todo el HTML y solo añade negrita, cursiva, código, enlaces http(s), títulos, listas y tablas sencillas. */
export function md(fuente) {
  const linea = (t) => esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, txt, url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${txt}</a>`);
  const out = [];
  let lista_ = null, tabla = null;
  const cerrar = () => {
    if (lista_) { out.push(`<${lista_.tag}>${lista_.items.map((i) => `<li>${i}</li>`).join('')}</${lista_.tag}>`); lista_ = null; }
    if (tabla) { const [cab, ...filas] = tabla; out.push(`<table><thead><tr>${cab.map((c) => `<th>${linea(c)}</th>`).join('')}</tr></thead><tbody>${filas.map((f) => `<tr>${f.map((c) => `<td>${linea(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`); tabla = null; }
  };
  for (const raw of String(fuente ?? '').split(/\r?\n/)) {
    const l = raw.trim();
    let m;
    if (/^\|.*\|$/.test(l)) {
      if (lista_) cerrar();
      if (/^\|[\s:|-]+\|$/.test(l)) continue; // separador de cabecera
      (tabla ??= []).push(l.slice(1, -1).split('|').map((c) => c.trim()));
      continue;
    }
    if ((m = l.match(/^([-*•]|\d+[.)])\s+(.*)/))) {
      if (tabla) cerrar();
      const tag = /\d/.test(m[1]) ? 'ol' : 'ul';
      if (lista_?.tag !== tag) { cerrar(); lista_ = { tag, items: [] }; }
      lista_.items.push(linea(m[2]));
      continue;
    }
    cerrar();
    if (!l) continue;
    if ((m = l.match(/^(#{1,4})\s+(.*)/))) out.push(`<h4>${linea(m[2])}</h4>`);
    else out.push(`<p>${linea(l)}</p>`);
  }
  cerrar();
  return out.join('');
}
