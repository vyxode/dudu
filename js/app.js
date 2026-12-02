// Interfaz de Dudu: inicio y las 4 fases de cada proyecto (reúne, prepara, monta con el 3D y pruébalo), chat y ajustes. Todo se guarda en el navegador.
import { parseJSON, normalizarGuia, totalEscenario, opcion, fichaProducto, enlacesBuenos, dinero, md, esc } from './core.js';
import { PROVEEDORES, preguntar, listarModelos, puedeAbrirWeb } from './ai.js';
import { promptGuia, promptChat, promptEnlaces } from './prompts.js';
import { dudu } from './mascota.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// ---------- Datos guardados ----------
const leer = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const escribir = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { aviso('No se pudo guardar en este navegador: el almacenamiento está lleno o bloqueado.'); } };
let ajustes = { proveedor: 'manual', claves: {}, modelos: {}, buscar: false, base: '', ...leer('dudu.ajustes', {}) };
let proyectos = leer('dudu.proyectos', []);
let actual = null;
const guardar = () => escribir('dudu.proyectos', proyectos);

const NIVELES = { barato: 'Lo más barato', equilibrado: 'Equilibrado', calidad: 'La mejor calidad' };
const ENFOQUE = { precio: 'Lo más barato', equilibrio: 'Equilibrio', calidad: 'Calidad y consejo' };
const SECCIONES = { preparacion: 'preparación', pruebas: 'pruebas', pasos: 'pasos', materiales: 'materiales', herramientas: 'herramientas', proveedores: 'tiendas', presupuesto: 'presupuesto', modelo3d: 'modelo 3D', inconvenientes: 'problemas', seguridad: 'seguridad', mantenimiento: 'mantenimiento', titulo: 'título', resumen: 'resumen', preguntas: 'preguntas', tiempo: 'tiempo', dificultad: 'dificultad', moneda: 'moneda' };
const ICONO = {
  carro: '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h2.5l2 10h9l1.8-7H5.4"/><circle cx="8" cy="16.5" r="1.3"/><circle cx="14.5" cy="16.5" r="1.3"/></svg>',
  menu: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 5h14M3 10h14M3 15h14"/></svg>',
  atras: '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l-6 6 6 6"/></svg>',
  delante: '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4l6 6-6 6"/></svg>',
  otra: '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 10a6 6 0 1 0 2-4.5M4 3v3.5h3.5"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5l4 4 8-9"/></svg>',
  flecha: '<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8l5 5 5-5"/></svg>',
};
const enLista = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] ?? '');
const eur = (n) => dinero(n, actual?.guia.moneda);

// ---------- Mascota ----------
const pintarDudus = (raiz = document) => $$('[data-dudu]', raiz).forEach((el) => { el.innerHTML = dudu(el.dataset.dudu, el.dataset.nombre ?? ''); });
const poseDudu = (el, pose) => { if (el && el.dataset.dudu !== pose) { el.dataset.dudu = pose; el.innerHTML = dudu(pose, el.dataset.nombre ?? ''); } };

// ---------- Avisos ----------
let tAviso;
function aviso(texto) {
  const el = $('#aviso');
  el.textContent = texto;
  el.classList.add('visible');
  clearTimeout(tAviso);
  tAviso = setTimeout(() => el.classList.remove('visible'), 7000);
}

// ---------- Diálogos ----------
if (!('closedBy' in HTMLDialogElement.prototype)) { // cerrar al pulsar fuera donde no existe closedby="any"
  const fuera = (e, d) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  for (const d of $$('dialog[closedby="any"]')) {
    let pulsoFuera = false;
    d.addEventListener('pointerdown', (e) => { pulsoFuera = fuera(e, d); });
    d.addEventListener('pointerup', (e) => { if (pulsoFuera && fuera(e, d)) d.close(); });
  }
}

// ---------- Copiar al portapapeles ----------
const tiempos = new WeakMap();
async function copiar(boton, texto) {
  let ok = true;
  try { await navigator.clipboard.writeText(texto); } catch { ok = false; }
  const tip = boton.nextElementSibling?.classList.contains('tip') ? boton.nextElementSibling : null;
  const antes = boton.dataset.texto ??= boton.textContent;
  clearTimeout(tiempos.get(boton));
  if (tip) tip.textContent = ok ? 'Copiado' : 'No se pudo copiar: cópialo a mano';
  else boton.textContent = ok ? 'Copiado' : 'No se pudo copiar';
  tiempos.set(boton, setTimeout(() => { if (tip) tip.textContent = ''; else boton.textContent = antes; }, 2500));
  return ok;
}

// ---------- Llamadas a la IA ----------
const CONSEJOS = ['Midiendo dos veces para cortar una…', 'Buscando las herramientas adecuadas…', 'Comparando tiendas y precios…', 'Eligiendo lo más barato, lo equilibrado y lo mejor…', 'Montando el modelo 3D pieza a pieza…', 'Comprobando que va a funcionar…', 'Pensando en qué puede fallar…'];

let comprobarManual = null, avisado = null; // avisado: respuesta cortada ya avisada (si se insiste, se usa tal cual)
function pedirManual(texto, { parte, de, comprobar, nota } = {}) {
  const dlg = $('#dlg-manual');
  $('#manual-peticion').value = texto;
  $('#manual-respuesta').value = '';
  $('#manual-ver').open = false;
  $('#manual-error').hidden = true;
  $('#manual-parte').hidden = !de && !nota;
  if (nota) $('#manual-parte').textContent = nota;
  else if (de) $('#manual-parte').textContent = `Parte ${parte} de ${de}: la guía es larga y los chats gratuitos cortan las respuestas, así que va por partes.`;
  $('#manual-donde').textContent = parte > 1 ? 'Pégala en el MISMO chat de antes, debajo de su última respuesta, y espera a que termine.' : 'Pégala en un chat nuevo y espera a que termine de responder.';
  comprobarManual = comprobar ?? null;
  avisado = null;
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise((ok, mal) => dlg.addEventListener('close', () => {
    const v = dlg.returnValue;
    dlg.returnValue = '';
    if (v === 'ok') ok($('#manual-respuesta').value);
    else mal(Object.assign(new Error('Cancelado'), { name: 'AbortError' }));
  }, { once: true }));
}
$('#dlg-manual form').addEventListener('submit', (e) => { // si lo pegado no sirve, se explica sin cerrar el diálogo
  if (e.submitter?.value !== 'ok' || !comprobarManual) return;
  const r = $('#manual-respuesta').value, msg = comprobarManual(r);
  const aviso = msg.startsWith('aviso:');
  if (!msg || (aviso && avisado === r)) return;
  e.preventDefault();
  $('#manual-error').textContent = aviso ? msg.slice(6) : msg;
  $('#manual-error').hidden = false;
  if (aviso) avisado = r;
});
$('#manual-copiar').addEventListener('click', async (e) => {
  if (!(await copiar(e.currentTarget, $('#manual-peticion').value))) { $('#manual-ver').open = true; $('#manual-peticion').select(); }
});

async function llamarIA(paquete, titulo, { conCarga = true } = {}) {
  if (ajustes.proveedor === 'manual') return preguntar(ajustes, paquete, { manual: pedirManual });
  const control = new AbortController();
  const dlg = $('#dlg-cargando');
  let i = 0, rotar;
  if (conCarga) {
    $('#cargando-titulo').textContent = titulo;
    $('#cargando-tip').textContent = CONSEJOS[0];
    rotar = setInterval(() => { $('#cargando-tip').textContent = CONSEJOS[++i % CONSEJOS.length]; }, 3500);
    dlg.addEventListener('close', () => control.abort(), { once: true }); // Cancelar o Esc
    dlg.showModal();
  }
  try { return await preguntar(ajustes, paquete, { signal: control.signal }); }
  finally { clearInterval(rotar); if (dlg.open) dlg.close(); }
}

/** Comprueba los enlaces de compra nuevos y quita los que no llevan directo al producto.
 * 1.ª: la IA abre la ficha al crear la guía. 2.ª: Dudu mira que sea una ficha de esa tienda. 3.ª: la IA vuelve a abrir cada enlace. */
async function comprobarEnlaces(guia, previa, conCarga = true) {
  const ya = new Set(previa ? [...previa.herramientas, ...previa.materiales].flatMap((x) => Object.values(x.opciones).map((o) => o.url)) : []); // ya comprobados antes
  const ops = [...guia.herramientas, ...guia.materiales].flatMap((x) => Object.values(x.opciones));
  for (const o of ops) if (o.url && !ya.has(o.url) && !fichaProducto(o.url, guia.proveedores.find((p) => p.nombre === o.proveedor)?.url)) o.url = '';
  const nuevas = ops.filter((o) => o.url && !ya.has(o.url));
  if (!nuevas.length) return;
  let buenas = new Set();
  if (puedeAbrirWeb(ajustes)) {
    const pedidos = [...new Map(nuevas.map((o) => [o.url, { url: o.url, producto: o.producto, tienda: o.proveedor }])).values()];
    try { buenas = enlacesBuenos(await llamarIA(promptEnlaces(pedidos), 'Dudu está comprobando los enlaces de compra', { conCarga }), pedidos); }
    catch { /* cancelado o sin respuesta: sin comprobar no se enseña ningún enlace */ }
  }
  for (const o of nuevas) if (!buenas.has(o.url)) o.url = '';
}

// ---------- Inicio ----------
const formInicio = $('#form-consulta');
const prefsGuardadas = leer('dudu.prefs', null);
if (prefsGuardadas) {
  formInicio.prioridad.value = prefsGuardadas.prioridad ?? 'equilibrado';
  $('#nivel').value = prefsGuardadas.nivel ?? 'principiante';
  $('#maximo').value = prefsGuardadas.maximo ?? '';
  $('#pais').value = prefsGuardadas.pais || 'España';
  $('#tengo').value = prefsGuardadas.tengo ?? '';
}
$('#ideas').addEventListener('click', (e) => {
  const c = e.target.closest('.chip');
  if (!c) return;
  $('#consulta').value = [...c.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
  $('#consulta').focus();
});
let tSueño; // si nadie toca nada en un rato, Dudu se echa una siesta
const despertar = () => {
  clearTimeout(tSueño);
  const d = $('#dudu-inicio');
  if (d.dataset.dudu === 'dormir') { poseDudu(d, 'saludar'); $('#bocadillo').textContent = '¡Hola de nuevo! ¿Qué creamos?'; }
  tSueño = setTimeout(() => { if (!$('#inicio').hidden) { poseDudu(d, 'dormir'); $('#bocadillo').textContent = 'Zzz… avísame cuando vuelvas.'; } }, 90000);
};
['pointermove', 'keydown'].forEach((t) => addEventListener(t, despertar, { passive: true }));

formInicio.addEventListener('submit', async (e) => {
  e.preventDefault();
  const consulta = $('#consulta').value.trim();
  if (!consulta) return;
  const prefs = { prioridad: formInicio.prioridad.value, nivel: $('#nivel').value, pais: $('#pais').value.trim() || 'España', maximo: $('#maximo').value, tengo: $('#tengo').value.trim() };
  escribir('dudu.prefs', prefs);
  try {
    const { texto, fuentes } = await llamarIA(promptGuia(consulta, prefs), 'Dudu está preparando tu guía');
    const guia = normalizarGuia(parseJSON(texto));
    if (guia.error) { poseDudu($('#dudu-inicio'), 'enfadado'); $('#bocadillo').textContent = guia.error; return; }
    if (!guia.pasos.length) return aviso('La respuesta no trae pasos. Vuelve a intentarlo o prueba con otro modelo.');
    await comprobarEnlaces(guia);
    const p = { id: Date.now().toString(36), fecha: Date.now(), consulta, prefs, guia, fuentes, chat: [], hechos: [], tengo: [], pos: { paso: 1, accion: 0 } };
    proyectos.unshift(p);
    guardar();
    location.hash = `#/p/${p.id}`;
  } catch (err) {
    if (err.name !== 'AbortError') aviso(err.message);
  }
});

$('#btn-ejemplo').addEventListener('click', async () => {
  try {
    const r = await fetch('ejemplos/lampara-esp32.json');
    if (!r.ok) throw new Error();
    const guia = normalizarGuia(await r.json());
    const viejo = proyectos.find((p) => p.id === 'ejemplo');
    proyectos = proyectos.filter((p) => p.id !== 'ejemplo');
    proyectos.unshift({ chat: [], hechos: [], tengo: [], pos: { paso: 1, accion: 0 }, ...viejo, id: 'ejemplo', fecha: Date.now(), consulta: 'Una lámpara LED que se encienda sola al entrar', prefs: { prioridad: 'equilibrado', nivel: 'principiante', pais: 'España', ...viejo?.prefs }, guia, fuentes: [] });
    guardar();
    location.hash = '#/p/ejemplo';
  } catch { aviso('No se pudo cargar el ejemplo. Recarga la página.'); }
});

// ---------- Rutas: #/  ·  #/p/<id>[/reune|prepara|guia|prueba|compra|funciona|fallos] ----------
const FASES = [['reune', 'Reúne lo que necesitas'], ['prepara', 'Prepara las piezas'], ['guia', 'Monta'], ['prueba', 'Pruébalo']];
const PANTALLAS = ['reune', 'prepara', 'guia', 'prueba', 'compra', 'funciona', 'fallos'];
let pantalla = 'reune', pestana = 'materiales';
function ruta() {
  const m = location.hash.match(/^#\/p\/([^/]+)(?:\/(\w+))?$/);
  const p = m && proyectos.find((x) => x.id === decodeURIComponent(m[1]));
  if (p) return abrirProyecto(p, m[2]);
  if (m) history.replaceState(null, '', '#/');
  destruirVisor();
  actual = null;
  $('#inicio').hidden = false;
  $('#proyecto').hidden = true;
  $('#barra-titulo').textContent = '';
  document.title = 'Dudu, te enseña a crear cualquier cosa';
  pintarIA();
  pintarSeguir();
  despertar();
  scrollTo({ top: 0 });
}
function pintarSeguir() { // el último proyecto, para seguir donde se dejó
  const p = proyectos[0], el = $('#seguir');
  el.hidden = !p;
  if (!p) return;
  const N = p.guia.pasos.length, hechos = (p.hechos ?? []).length, fase = FASES.find(([k]) => k === (p.fase ?? 'reune'))?.[1] ?? 'Monta';
  el.innerHTML = `<h2 id="titulo-seguir">Sigue donde lo dejaste</h2>
    <a class="tarjeta-seguir" href="#/p/${encodeURIComponent(p.id)}"><span class="txt"><b>${esc(p.guia.titulo)}</b>
      <span class="avance"><span class="barra-avance"><span style="width:${N ? (100 * hechos) / N : 0}%"></span></span>${esc(fase)}, ${hechos} de ${N} pasos</span></span>
      <span class="ir">Seguir</span></a>`;
}
addEventListener('hashchange', ruta);
const ir = (p, extra = '') => { location.hash = `#/p/${encodeURIComponent(actual.id)}/${p}${extra}`; };

function abrirProyecto(p, destino) {
  const nuevo = p !== actual;
  actual = p;
  p.tengo ??= []; p.hechos ??= []; p.pos ??= { paso: 1, accion: 0 }; p.prep ??= { sel: 0, hechas: [] }; p.prueba ??= { sel: 0, res: {} }; p.listas ??= [];
  if (!p.guia.pruebas) p.guia = normalizarGuia(p.guia); // guías guardadas antes de las fases
  pantalla = PANTALLAS.includes(destino) ? destino : p.fase ?? (p.hechos.length ? 'guia' : 'reune');
  if (FASES.some(([k]) => k === pantalla)) p.fase = pantalla;
  $('#inicio').hidden = true;
  $('#proyecto').hidden = false;
  $('#barra-titulo').textContent = p.guia.titulo;
  document.title = `${p.guia.titulo} | Dudu`;
  clearTimeout(tSueño);
  if (nuevo) { falloActivo = null; verifActiva = 0; funcionando = false; abiertos.clear(); montarVisor(); }
  pintarPantalla();
}

// ---------- Nivel de compra (lo elige el usuario) ----------
const nivel = () => actual.prefs.prioridad in NIVELES ? actual.prefs.prioridad : 'equilibrado';
const tengo = (x) => actual.tengo.includes(x.nombre);
const totalNivel = (lista, n) => lista.filter((x) => !tengo(x)).reduce((s, x) => s + opcion(x, n).precio, 0);
function selectorNivel(lugar, totales) {
  return `<fieldset class="niveles"><legend class="sr">Qué quieres que te recomiende Dudu</legend>
    ${Object.entries(NIVELES).map(([n, t]) => `<label><input type="radio" name="nivel-${lugar}" value="${n}"${n === nivel() ? ' checked' : ''}><span>${t}</span>${totales ? `<b>${eur(totales(n))}</b>` : ''}</label>`).join('')}
  </fieldset>`;
}
function setNivel(n) {
  actual.prefs.prioridad = n;
  guardar();
  pintarPantalla();
}

// ---------- Pantallas ----------
function pintarPantalla() {
  const sinVisor = ['compra', 'reune', 'prepara'].includes(pantalla);
  $('#trabajo').hidden = sinVisor;
  $('#pestanas').hidden = $('#lista-compra').hidden = pantalla !== 'compra';
  $('#fase').hidden = !['reune', 'prepara'].includes(pantalla);
  visor?.setActivo(!sinVisor);
  pintarFases();
  pintarSubbarra();
  if (pantalla === 'compra') return pintarCompra();
  if (pantalla === 'reune') return pintarReune();
  if (pantalla === 'prepara') return pintarPrepara();
  if (pantalla === 'prueba') visor?.setModo('funcionamiento');
  if (pantalla === 'guia') prepararGuia();
  if (pantalla === 'funciona') prepararFunciona();
  if (pantalla === 'fallos') prepararFallos();
  pintarPanel();
  pintarVisorUI();
}

const btnDudas = () => `<button type="button" class="btn-dudas" data-dudas><span data-dudu="quieto"></span>¿Dudas? Pregúntale a Dudu</button>`;
const btnVolverA = (a, t) => `<button type="button" class="volver" data-ir="${a}">${ICONO.atras}${t}</button>`;
const btnVolver = btnVolverA('guia', 'Volver al montaje');
function pintarSubbarra() {
  const g = actual.guia, N = g.pasos.length, { paso } = actual.pos, el = $('#subbarra');
  if (pantalla === 'guia') {
    el.innerHTML = `<button type="button" class="secundario" data-todo>${ICONO.menu}Todo el proyecto</button>
      <div class="progreso"><b>${paso > N ? '¡Montado!' : `Paso ${paso} de ${N}`}</b>
        <div class="segmentos" role="group" aria-label="Pasos del montaje">${g.pasos.map((p, i) => `<button type="button" data-ir-paso="${i + 1}" class="${actual.hechos.includes(i) ? 'hecho' : ''}"${i + 1 === paso ? ' aria-current="step"' : ''} aria-label="Paso ${i + 1}: ${esc(p.titulo)}${actual.hechos.includes(i) ? ' (hecho)' : ''}"></button>`).join('')}</div>
      </div>
      <div class="derecha">${btnDudas()}</div>`;
  } else if (pantalla === 'prueba') {
    const pr = actual.guia.pruebas, { sel, res } = actual.prueba;
    el.innerHTML = `<button type="button" class="secundario" data-todo>${ICONO.menu}Todo el proyecto</button>
      <ol class="testigos" aria-label="Pruebas">${pr.map((x, i) => `<li><button type="button" data-testigo="${i}"${i === sel && !pruebasOk() ? ' aria-current="step"' : ''}><span class="foco ${res[i] ?? ''}" aria-hidden="true"></span>${esc(x.corto)}<span class="sr">: ${res[i] === 'bien' ? 'funciona' : res[i] === 'mal' ? 'falla' : 'sin probar'}</span></button></li>`).join('')}</ol>
      <div class="derecha">${btnDudas()}</div>`;
  } else {
    const titulo = { funciona: '¿Funcionará?', fallos: 'Algo no va bien', compra: 'Dónde comprarlo' }[pantalla];
    const extra = pantalla === 'fallos' && falloActivo ? '<button type="button" class="enlace" data-fallo="-1">Ver otros fallos posibles</button>' : '';
    el.innerHTML = ['reune', 'prepara'].includes(pantalla) ? `<button type="button" class="secundario" data-todo>${ICONO.menu}Todo el proyecto</button><div class="derecha">${btnDudas()}</div>`
      : `${pantalla === 'compra' ? btnVolverA('reune', 'Volver a la lista') : btnVolver}<span class="titulo">${titulo}</span><div class="derecha">${extra}${btnDudas()}</div>`;
  }
  pintarDudus(el);
}

let vistaPanel = '';
function pintarPanel() { // si solo cambia un detalle de la misma vista, se conservan el scroll y lo desplegado
  const el = $('#panel'), clave = `${pantalla}:${actual.pos.paso}:${actual.pos.accion}:${verifActiva}:${falloActivo?.nombre}:${actual.prueba.sel}`;
  const misma = clave === vistaPanel, abiertas = misma ? $$('details[open] > summary', el).map((x) => x.textContent) : [], y = el.scrollTop;
  el.innerHTML = { guia: panelGuia, funciona: panelFunciona, fallos: panelFallos, prueba: panelPrueba }[pantalla]();
  pintarDudus(el);
  $$('details > summary', el).forEach((x) => { if (abiertas.includes(x.textContent)) x.parentElement.open = true; });
  el.scrollTop = misma ? y : 0;
  vistaPanel = clave;
}

// ---------- Guía: un paso, una pieza cada vez ----------
const accionesDe = (n) => visor?.acciones(n) ?? [];
function prepararGuia() {
  if (!visor) return;
  const { paso, accion } = actual.pos, N = actual.guia.pasos.length;
  visor.setModo(funcionando ? 'funcionamiento' : 'montaje');
  if (!funcionando) visor.setPaso(paso > N ? Infinity : paso, accionesDe(paso).length ? accion : Infinity);
}
function moverGuia(paso, accion = 0) {
  const N = actual.guia.pasos.length;
  actual.pos = { paso: Math.max(1, Math.min(paso, N + 1)), accion: Math.max(0, accion) };
  funcionando = false;
  guardar();
  pintarPantalla();
}
function siguiente() {
  const { paso, accion } = actual.pos, k = accionesDe(paso).length;
  if (accion < k - 1) return moverGuia(paso, accion + 1);
  actual.hechos = [...new Set([...actual.hechos, paso - 1])];
  moverGuia(paso + 1, 0);
}
function anterior() {
  const { paso, accion } = actual.pos;
  if (paso > actual.guia.pasos.length) return moverGuia(paso - 1, Math.max(0, accionesDe(paso - 1).length - 1));
  if (accion > 0) return moverGuia(paso, accion - 1);
  if (paso > 1) moverGuia(paso - 1, Math.max(0, accionesDe(paso - 1).length - 1));
}

function textoAccion(a) { // "MOSFET: G en d38…" → nombre en negrita y los agujeros resaltados
  const i = a.texto.indexOf(': ');
  let resto = esc(i < 0 ? '' : a.texto.slice(i + 2));
  for (const h of [...new Set(a.agujeros)].sort((x, y) => y.length - x.length)) resto = resto.replace(new RegExp(`(^|[^\\w>])(${h.replace(/[+-]/g, '\\$&')})(?![\\w<])`, 'g'), '$1<span class="hueco">$2</span>');
  return { nombre: esc(i < 0 ? a.texto : a.texto.slice(0, i)), resto };
}
function necesitasEnPaso(n) {
  const g = actual.guia, cosas = [...g.materiales, ...g.herramientas].filter((x) => x.pasos.includes(n));
  if (!cosas.length) {
    const p = g.pasos[n - 1];
    return p?.herramientas.length ? `<p>${esc(enLista(p.herramientas))}.</p>` : '';
  }
  return `${selectorNivel('paso')}<ul class="lista-necesitas">${cosas.map((x) => {
    const o = opcion(x, nivel());
    return `<li><span><b>${esc(x.nombre)}</b><small>${tengo(x) ? 'Ya lo tienes' : `${esc(o.producto)}${o.proveedor ? ` · ${esc(o.proveedor)}` : ''}`}</small></span><span class="precio">${tengo(x) || !o.precio ? '' : eur(o.precio)}</span></li>`;
  }).join('')}</ul><button type="button" class="enlace" data-ir="compra">Ver toda la compra</button>`;
}
function panelGuia() {
  const g = actual.guia, N = g.pasos.length, { paso, accion } = actual.pos;
  if (paso > N) return `<div class="cab-dudu"><span data-dudu="contento" data-nombre="Dudu celebra que has terminado"></span><h1 class="enorme">¡Montado!</h1></div>
    <p class="intro">Has terminado los ${N} pasos. Ahora pruébalo de verdad: Dudu te dice qué hacer y qué tiene que pasar.</p>
    <div class="pie-panel">
      <button type="button" class="primario" data-ir="prueba">A probarlo</button>
      <button type="button" class="secundario" data-funcionando>Verlo funcionando en el 3D</button>
      <button type="button" class="volver-paso" data-anterior>Volver al último paso</button>
    </div>`;
  const p = g.pasos[paso - 1], acc = accionesDe(paso), k = acc.length;
  const [primero, ...resto] = md(p.detalle).split(/(?=<(?:p|ul|ol|h4|table)>)/);
  const ultima = paso === N && accion >= k - 1;
  return `<h1>${esc(p.titulo)}</h1>
    ${primero ? `<div class="intro md">${primero}</div>` : ''}
    ${resto.length ? `<details><summary>Explicación completa${p.tiempo ? ` · ${esc(p.tiempo)}` : ''}</summary><div class="desplegado md">${resto.join('')}</div></details>` : ''}
    ${k ? `<h2 class="seccion">Hazlo así<span>Pieza ${Math.min(accion + 1, k)} de ${k}</span></h2>
    <ol class="acciones">${acc.map((a, i) => { const t = textoAccion(a); return `<li class="${i < accion ? 'hecha' : ''}"${i === accion ? ' aria-current="step"' : ''}><button type="button" data-accion="${i}">
      <span class="num" aria-hidden="true">${i < accion ? ICONO.check : i + 1}</span><span class="accion-txt"><b>${t.nombre}</b>${t.resto ? `<span>${t.resto}</span>` : ''}</span></button></li>`; }).join('')}</ol>` : ''}
    ${(() => { const n = necesitasEnPaso(paso); return n ? `<details><summary>Lo que necesitas en este paso</summary><div class="desplegado">${n}</div></details>` : ''; })()}
    ${p.errores.length || p.consejos.length ? `<details><summary>Ojo con este error</summary><div class="desplegado">${p.errores.map((x) => `<p>${esc(x)}</p>`).join('')}${p.consejos.map((x) => `<p><b>Consejo:</b> ${esc(x)}</p>`).join('')}</div></details>` : ''}
    ${p.comprobacion ? `<details><summary>Cómo saber que está bien</summary><div class="desplegado"><p>${esc(p.comprobacion)}</p></div></details>` : ''}
    <div class="pie-panel">
      <button type="button" class="primario" data-siguiente>${ultima ? 'Terminar el montaje' : accion < k - 1 ? 'Hecho, siguiente pieza' : 'Hecho, siguiente paso'}</button>
      ${paso > 1 || accion > 0 ? `<button type="button" class="volver-paso" data-anterior>${accion > 0 ? 'Volver a la pieza anterior' : 'Volver al paso anterior'}</button>` : ''}
    </div>`;
}

// ---------- ¿Funcionará? ----------
let verifActiva = 0;
const verif = () => actual.guia.modelo3d.verificacion;
function prepararFunciona() {
  if (!visor) return;
  const v = verif();
  if (v.pasos.length) { visor.setModo('verificacion'); visor.setVerificacion(v.pasos[verifActiva] ?? null); } else visor.setModo('funcionamiento');
}
function panelFunciona() {
  const v = verif(), m = actual.guia.modelo3d, avisos = v.pasos.map((p, i) => ({ ...p, i })).filter((p) => p.estado !== 'ok');
  const titulo = { funciona: 'Sí, va a funcionar', condiciones: 'Sí, si cuidas esto', no_funciona: 'Así no va a funcionar' }[v.veredicto];
  const actualP = v.pasos[verifActiva];
  if (!v.pasos.length) return `<h1>Cómo funciona</h1>${m.funcionamiento ? `<div class="intro md">${md(m.funcionamiento)}</div>` : '<p class="intro">Esta guía no trae la comprobación. Pídesela a Dudu.</p>'}
    <div class="pie-panel"><button type="button" class="secundario" data-enviar="Comprueba con números reales que el proyecto va a funcionar (modelo3d.verificacion), de la fuente de energía al resultado.">Pedir la comprobación a Dudu</button><button type="button" class="primario" data-ir="guia">Entendido, a montar</button></div>`;
  return `<div class="cab-dudu"><span data-dudu="${v.veredicto === 'funciona' ? 'contento' : 'preocupado'}"></span><h1 class="enorme">${titulo}</h1></div>
    ${v.resumen ? `<p class="intro">${esc(v.resumen)}</p>` : ''}
    ${avisos.length ? `<ul class="avisos">${avisos.map((a) => `<li><span class="circulo ${a.estado}" aria-hidden="true">!</span><div>
      <h3>${esc(a.titulo)}</h3><p>${esc(a.explicacion)}</p><button type="button" class="enlace" data-verif="${a.i}">Verlo en el 3D</button></div></li>`).join('')}</ul>` : ''}
    <details${avisos.length ? '' : ' open'}><summary>Ver las ${v.pasos.length} comprobaciones</summary><div class="desplegado">
      <ol class="comprobaciones">${v.pasos.map((p, i) => `<li><button type="button" data-verif="${i}" aria-pressed="${i === verifActiva}"><span class="punto ${p.estado}" aria-hidden="true">${p.estado === 'ok' ? '✓' : '!'}</span>${esc(p.titulo)}</button></li>`).join('')}</ol>
      ${actualP ? `<div class="ficha-comprobacion"><b>${esc(actualP.titulo)}</b><span>${esc(actualP.explicacion)}</span>${actualP.dato ? `<span><b>Dato:</b> ${esc(actualP.dato)}</span>` : ''}${actualP.comprobacion ? `<span><b>Compruébalo tú:</b> ${esc(actualP.comprobacion)}</span>` : ''}</div>` : ''}
    </div></details>
    ${m.funcionamiento ? `<details><summary>Cómo funciona por dentro</summary><div class="desplegado md">${md(m.funcionamiento)}</div></details>` : ''}
    <div class="pie-panel"><button type="button" class="primario" data-ir="guia">Entendido, a montar</button></div>`;
}

// ---------- Algo no va bien ----------
let falloActivo = null;
function prepararFallos() {
  if (!visor) return;
  visor.setModo('fallos');
  visor.setFallo(falloActivo);
}
const pasosArreglo = (t) => t.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/).filter(Boolean);
function panelFallos() {
  const fs = actual.guia.modelo3d.fallos, f = falloActivo;
  const cuenta = `<form class="cuenta" id="form-cuenta"><label for="cuenta" class="sr">Cuéntale a Dudu qué pasa</label><textarea id="cuenta" required placeholder="Cuéntale a Dudu qué pasa"></textarea><button type="submit" class="primario">Enviar</button></form>`;
  if (!f) return `<div class="cab-dudu"><span data-dudu="preocupado"></span><div><h1>¿Qué te pasa?</h1><p class="intro">Elige lo que notas y Dudu te enseña en el 3D por qué pasa y cómo arreglarlo.</p></div></div>
    ${fs.length ? `<ul class="lista-fallos">${fs.map((x, i) => `<li><button type="button" data-fallo="${i}"><span class="circulo ${x.probabilidad === 'alta' ? 'fallo' : ''}" aria-hidden="true">!</span><span><b>${esc(x.sintoma || x.nombre)}</b><small>${esc(x.nombre)} · probabilidad ${x.probabilidad}</small></span></button></li>`).join('')}</ul>` : '<p class="intro">Esta guía no trae fallos simulados.</p>'}
    ${cuenta}`;
  return `<ol class="conversacion">
      <li class="burbuja-yo">${esc(f.sintoma || f.nombre)}</li>
      <li class="dice-dudu"><span data-dudu="hablar"></span><div><p><b>${esc(f.nombre)}.</b> ${esc(f.causa)}</p></div></li>
    </ol>
    ${f.solucion ? `<section class="arreglo" aria-labelledby="t-arreglo"><h2 id="t-arreglo">Cómo arreglarlo</h2>
      <ol class="pasos-arreglo">${pasosArreglo(f.solucion).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      <div class="fila"><button type="button" class="amarillo" data-enviar="Guíame paso a paso para arreglar el fallo «${esc(f.nombre)}»: qué miro primero, qué herramienta uso y cómo sé que está arreglado.">Guíame paso a paso</button><button type="button" class="secundario" data-reparar>Ya está arreglado</button></div>
    </section>` : ''}
    ${f.prevencion ? `<details><summary>Cómo evitar que vuelva a pasar</summary><div class="desplegado"><p>${esc(f.prevencion)}</p></div></details>` : ''}
    ${cuenta}`;
}

// ---------- Interfaz sobre el 3D ----------
let funcionando = false, vista = 'lado';
function pintarVisorUI() {
  const el = $('#visor-ui');
  if (!visor) { el.innerHTML = ''; return; }
  if (pantalla === 'guia') {
    el.innerHTML = `${funcionando || !visor.vistas.some(([k]) => k === 'arriba') ? '' : '<span class="pista">Los anillos amarillos son los agujeros donde va cada pata</span>'}
      <div class="visor-abajo">
        ${funcionando ? '' : `<div class="caja-negra conmutador" role="group" aria-label="Cámaras">${visor.vistas.map(([k, t]) => `<button type="button" data-vista="${k}" aria-pressed="${vista === k}">${t}</button>`).join('')}</div>
        <button type="button" class="boton-negro empuja" data-otra-vez>${ICONO.otra}Otra vez</button>`}
        <button type="button" class="boton-negro${funcionando ? ' empuja' : ''}" data-funcionando aria-pressed="${funcionando}">${funcionando ? 'Volver al montaje' : 'Verlo funcionando'}</button>
      </div>`;
  } else if (pantalla === 'prueba') {
    el.innerHTML = '<span class="pista">Así debe quedar cuando funcione</span>';
  } else if (pantalla === 'funciona') {
    const n = verif().pasos.length;
    el.innerHTML = n ? `<div class="visor-abajo"><div class="caja-negra" style="flex:1"><span style="flex:1">Dudu sigue la corriente tramo a tramo: ${verifActiva + 1} de ${n}</span>
      <button type="button" class="secundario icono" data-verif-mov="-1" aria-label="Tramo anterior"${verifActiva ? '' : ' disabled'}>${ICONO.atras}</button>
      <button type="button" class="secundario icono" data-verif-mov="1" aria-label="Tramo siguiente"${verifActiva < n - 1 ? '' : ' disabled'}>${ICONO.delante}</button></div></div>` : '';
  } else {
    el.innerHTML = falloActivo ? `<div class="visor-abajo"><div class="caja-negra"><span>Así se ve: ${esc(falloActivo.nombre.toLowerCase())}</span></div><button type="button" class="boton-negro empuja" data-otra-vez>${ICONO.otra}Otra vez</button></div>`
      : '<span class="pista">Elige un fallo y míralo aquí</span>';
  }
}

// ---------- Simulador 3D ----------
let visor = null, tokenVisor = 0;
function destruirVisor() { visor?.destruir(); visor = null; }
async function montarVisor() {
  destruirVisor();
  const token = ++tokenVisor, m = actual.guia.modelo3d, cont = $('#lienzo');
  cont.textContent = '';
  if (!m.piezas.length) {
    cont.innerHTML = '<div class="sin3d"><span data-dudu="pensar"></span><p>Esta guía aún no tiene modelo 3D.</p><button type="button" class="primario" data-enviar="Crea el modelo 3D completo del proyecto (modelo3d) con sus piezas por pasos, componentes reales del catálogo si los hay, cables, flujos, verificación y fallos.">Pedir el modelo 3D a Dudu</button></div>';
    pintarDudus(cont);
    return;
  }
  cont.innerHTML = '<div class="sin3d"><span data-dudu="trabajar"></span><p>Dudu está montando tu proyecto pieza a pieza…</p></div>';
  pintarDudus(cont);
  try {
    const { crearVisor } = await import('./visor.js');
    const v = await crearVisor(cont, m, { alPulsarPieza: piezaPulsada });
    if (token !== tokenVisor) return v.destruir();
    $('.sin3d', cont)?.remove();
    visor = v;
    if (!visor.vistas.some(([k]) => k === vista)) vista = 'lado'; // cada modelo trae sus tres cámaras
    visor.setVista(vista);
    pintarPantalla(); // ahora ya se conocen las acciones de cada paso
  } catch (e) {
    if (token === tokenVisor) { cont.innerHTML = `<div class="sin3d"><span data-dudu="preocupado"></span><p>No se pudo abrir el simulador 3D (${esc(e.message || 'sin WebGL')}). Prueba a recargar o con otro navegador.</p></div>`; pintarDudus(cont); }
  }
}
function piezaPulsada(p) { // en la guía, pulsar una pieza del paso lleva a su acción
  if (!p || pantalla !== 'guia') return;
  if (p.paso !== actual.pos.paso) return aviso(`«${p.nombre}» se coloca en el paso ${p.paso}.`);
  const i = accionesDe(p.paso).findIndex((a) => a.id === p.id);
  if (i >= 0 && i !== actual.pos.accion) moverGuia(p.paso, i);
}

// ---------- Las 4 fases: reúne, prepara, monta y pruébalo ----------
const prepOk = () => actual.guia.preparacion.length ? actual.prep.hechas.length >= actual.guia.preparacion.length : actual.listas.includes('prepara');
const pruebasOk = () => actual.guia.pruebas.length > 0 && actual.guia.pruebas.every((x, i) => actual.prueba.res[i] === 'bien');
const faseHecha = { reune: () => actual.listas.includes('reune'), prepara: prepOk, guia: () => actual.pos.paso > actual.guia.pasos.length, prueba: pruebasOk };
function pintarFases() {
  const aqui = { compra: 'reune', funciona: 'guia', fallos: 'prueba' }[pantalla] ?? pantalla;
  $('#fases').innerHTML = FASES.map(([k, t], i) => { const hecha = faseHecha[k](); return `${i ? `<span class="union${hecha || faseHecha[FASES[i - 1][0]]() ? ' llena' : ''}" aria-hidden="true"></span>` : ''}<a href="#/p/${encodeURIComponent(actual.id)}/${k}" class="fase${hecha ? ' hecha' : ''}"${k === aqui ? ' aria-current="step"' : ''}>
    <span class="num" aria-hidden="true">${hecha && k !== aqui ? ICONO.check : i + 1}</span>${t}${hecha ? '<span class="sr"> (hecho)</span>' : ''}</a>`; }).join('');
}
function completar(fase, destino) {
  actual.listas = [...new Set([...actual.listas, fase])];
  guardar();
  ir(destino);
}

// Fase 1: junta en la mesa todo lo que hace falta; lo que falte se suma por tiendas
function marcaCosa(x, tipo) {
  const t = tengo(x), o = opcion(x, nivel());
  return `<li><button type="button" class="cosa-marca" data-marca="${esc(x.nombre)}" aria-pressed="${t}">
    <span class="caja" aria-hidden="true">${ICONO.check}</span>
    <span class="cosa-marca-txt"><span class="nom">${esc(x.nombre)}</span><small>${esc(tipo === 'm' ? x.cantidad || x.para_que : x.imprescindible ? x.uso : `Opcional: ${x.uso}`)}</small></span>
    <span class="cosa-marca-precio">${t ? (tipo === 'h' ? 'La tienes' : 'Lo tienes') : o.precio ? eur(o.precio) : 'Gratis'}</span></button>
     ${t || !o.precio ? '' : !comprar(o) ? '<span class="sin-enlace">Sin enlace</span>' : `<a class="ir-comprar" href="${esc(comprar(o))}" target="_blank" rel="noopener noreferrer" aria-label="Comprar ${esc(o.producto)}${o.proveedor ? ` en ${esc(o.proveedor)}` : ''}" title="Comprar${o.proveedor ? ` en ${esc(o.proveedor)}` : ''}">${ICONO.carro}</a>`}</li>`;
}
function pintarReune() {
  const g = actual.guia, todo = [...g.herramientas, ...g.materiales], listas = todo.filter(tengo).length;
  const faltan = porTienda([...g.herramientas.filter((h) => h.imprescindible), ...g.materiales]), total = faltan.reduce((a, t) => a + t.total, 0);
  const cuenta = (l) => `${l.filter(tengo).length} de ${l.length}`, pct = todo.length ? (100 * listas) / todo.length : 100;
  $('#fase').innerHTML = `<div class="reune">
    <div class="reune-main">
      <header class="cab-fase"><span data-dudu="${listas === todo.length ? 'contento' : 'saludar'}"></span><div><h1>Junta todo en la mesa</h1><p>Marca lo que ya tienes. Lo que falte te lo sumo a la derecha, tienda por tienda.</p></div></header>
      <div class="dos-col">
        <section aria-labelledby="t-herr"><h2 id="t-herr">Herramientas <span>${cuenta(g.herramientas)}</span></h2><ul class="marcas">${g.herramientas.map((h) => marcaCosa(h, 'h')).join('')}</ul></section>
        <section aria-labelledby="t-mat"><h2 id="t-mat">Materiales <span>${cuenta(g.materiales)}</span></h2><ul class="marcas">${g.materiales.map((m) => marcaCosa(m, 'm')).join('')}</ul></section>
      </div>
    </div>
    <aside class="resumen" aria-label="Lo que te falta">
      <div class="anillo"><svg width="92" height="92" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9" class="pista-anillo"/><circle cx="18" cy="18" r="15.9" class="valor-anillo" stroke-dasharray="${pct.toFixed(1)} 100" transform="rotate(-90 18 18)"/></svg>
        <div><b>${listas} de ${todo.length}</b><span>cosas listas</span></div></div>
      ${selectorNivel('reune')}
      <div class="faltan"><p><span>Te falta comprar</span><b>${eur(total)}</b></p>
        <ul>${faltan.map((t) => `<li><span>${esc(t.nombre)}</span><span>${eur(t.total)}</span></li>`).join('') || '<li><span>Nada: lo tienes todo</span></li>'}</ul></div>
      <div class="fila"><button type="button" class="contorno" data-ir="compra" data-tab="materiales">Ver dónde comprarlo</button><span class="copia"><button type="button" class="secundario" data-copiar-lista>Copiar la lista</button><span class="tip" role="status"></span></span></div>
      <button type="button" class="primario grande" data-completa="reune" data-destino="prepara">${listas === todo.length ? 'Lo tengo todo: a preparar' : 'Seguir: a preparar'}</button>
      <p class="nota centro">Puedes seguir aunque te falte algo: te aviso en el paso que lo necesites.</p>
    </aside></div>`;
  pintarDudus($('#fase'));
}

// Fase 2: lo que se deja listo antes de montar (cortar, medir, soldar, programar…)
function pintarPrepara() {
  const T = actual.guia.preparacion, { sel, hechas } = actual.prep, el = $('#fase');
  if (!T.length) {
    el.innerHTML = `<div class="prepara vacia"><span data-dudu="pensar"></span><h1>Esta guía no trae tareas de preparación</h1><p class="intro">Dudu puede prepararlas: qué cortar, medir o ajustar antes de montar.</p>
      <div class="fila"><button type="button" class="amarillo" data-enviar="Añade a la guía la sección preparacion: las tareas que hay que dejar listas antes de montar (cortar, medir, pelar, soldar, programar o ajustar), cada una con lo que usa, sus pasos y un truco.">Pedírselas a Dudu</button>
      <button type="button" class="primario" data-completa="prepara" data-destino="guia">Ir a montar</button></div></div>`;
    return pintarDudus(el);
  }
  const i = Math.min(sel, T.length - 1), t = T[i], quedan = T.length - hechas.length, cierra = !quedan || (quedan === 1 && !hechas.includes(i)); // esta tarea es la última que falta
  el.innerHTML = `<div class="prepara">
    <div class="tareas-col">
      <h1>Prepara las piezas</h1>
      <p class="intro">${quedan ? `Te ${quedan === 1 ? 'queda 1 tarea' : `quedan ${quedan} tareas`} antes de montar. Hazlas en el orden que quieras.` : 'Todo listo: ya puedes montar.'}</p>
      <ol class="tareas">${T.map((x, j) => `<li class="${hechas.includes(j) ? 'hecha' : ''}"><button type="button" data-tarea="${j}"${j === i ? ' aria-current="true"' : ''}><span class="num" aria-hidden="true">${hechas.includes(j) ? ICONO.check : j + 1}</span><span class="ttl">${esc(x.titulo)}</span><small>${esc(x.tiempo)}</small></button></li>`).join('')}</ol>
      <button type="button" class="secundario" data-completa="prepara" data-destino="guia">${quedan ? 'Saltar e ir a montar' : 'A montar'}</button>
    </div>
    <section class="tarea" aria-live="polite">
      <p class="nota">${i + 1} de ${T.length}${t.tiempo ? `, unos ${esc(t.tiempo)}` : ''}</p>
      <h2>${esc(t.titulo)}</h2>
      ${t.usa.length ? `<div class="usa"><span>Usas</span>${t.usa.map((u) => `<span class="chip-usa">${esc(u)}</span>`).join('')}</div>` : ''}
      <ol class="pasos-tarea">${t.pasos.map((x) => `<li>${md(x).replace(/^<p>|<\/p>$/g, '')}</li>`).join('')}</ol>
      ${t.truco ? `<div class="truco"><span data-dudu="hablar"></span><p><b>Truco:</b> ${esc(t.truco)}</p></div>` : ''}
      <div class="fila pie">
        ${i > 0 ? '<button type="button" class="secundario grande" data-tarea-mov="-1">Anterior</button>' : ''}
        <button type="button" class="primario grande" data-tarea-hecha>${cierra ? 'Hecho: a montar' : 'Hecho, siguiente'}</button>
      </div>
    </section></div>`;
  pintarDudus(el);
}
function tareaHecha() {
  const T = actual.guia.preparacion, pr = actual.prep;
  const i = Math.min(pr.sel, T.length - 1);
  pr.hechas = [...new Set([...pr.hechas, i])];
  if (pr.hechas.length >= T.length) return completar('prepara', 'guia');
  pr.sel = [...T.keys()].find((j) => j > i && !pr.hechas.includes(j)) ?? [...T.keys()].find((j) => !pr.hechas.includes(j));
  guardar();
  pintarPantalla();
}

// Fase 4: pruebas del resultado; si una falla, Dudu da las causas de más a menos probable
function panelPrueba() {
  const P = actual.guia.pruebas, { sel, res } = actual.prueba;
  if (!P.length) return `<div class="cab-dudu"><span data-dudu="pensar"></span><h1>Esta guía no trae pruebas</h1></div><p class="intro">Dudu puede prepararte las pruebas para comprobar que todo funciona.</p>
    <div class="pie-panel"><button type="button" class="amarillo" data-enviar="Añade a la guía la sección pruebas: pruebas del resultado terminado, cada una con qué hacer, qué debe pasar y sus causas si falla.">Pedírselas a Dudu</button></div>`;
  if (pruebasOk()) return `<div class="fin-pruebas"><span data-dudu="contento" data-nombre="Dudu celebra que funciona"></span><h1>¡Funciona!</h1>
    <p>Has pasado las ${P.length} pruebas: tu proyecto está terminado y funciona.</p>
    <div class="fila"><a class="primario grande" href="#/">Crear otra cosa</a><button type="button" class="secundario grande" data-repetir>Repetir las pruebas</button></div></div>`;
  const t = P[sel];
  if (res[sel] === 'mal') return `<div class="cab-dudu"><span data-dudu="preocupado"></span><div><p class="nota">${esc(t.titulo)}</p><h1>Lo arreglamos juntos</h1></div></div>
    <p class="intro">Mira estas causas en orden, de la más probable a la menos.</p>
    <ol class="causas">${t.causas.map((c, i) => `<li><b>${i + 1}. ${esc(c.causa)}</b>${c.mira ? `<span><b>Mira:</b> ${esc(c.mira)}</span>` : ''}${c.arregla ? `<span><b>Arréglalo:</b> ${esc(c.arregla)}</span>` : ''}</li>`).join('')}</ol>
    <div class="pie-panel"><button type="button" class="amarillo grande" data-reintentar>Ya está, probar otra vez</button>
    <button type="button" class="secundario" data-enviar="La prueba «${esc(t.titulo)}» no me sale: ${esc(t.debe.toLowerCase())} no pasa. Ayúdame a encontrar la causa.">Preguntar a Dudu</button></div>`;
  return `<p class="nota">Prueba ${sel + 1} de ${P.length}</p><h1>${esc(t.titulo)}</h1>
    ${t.haz ? `<div class="bloque-prueba"><b>Haz esto</b><p>${esc(t.haz)}</p></div>` : ''}
    <div class="bloque-prueba debe"><b>Debe pasar esto</b><p>${esc(t.debe)}</p></div>
    <div class="pie-panel"><p class="pregunta">¿Ha pasado eso?</p><div class="si-no"><button type="button" class="si" data-prueba="bien">Sí</button><button type="button" class="no" data-prueba="mal">No</button></div></div>`;
}
function resultadoPrueba(r) {
  const P = actual.guia.pruebas, pr = actual.prueba;
  pr.res = { ...pr.res, [pr.sel]: r };
  if (r === 'bien') pr.sel = P.findIndex((x, i) => pr.res[i] !== 'bien') < 0 ? pr.sel : P.findIndex((x, i) => pr.res[i] !== 'bien');
  if (pruebasOk()) actual.listas = [...new Set([...actual.listas, 'prueba'])];
  guardar();
  pintarPantalla();
}

// ---------- Lo que necesitas ----------
const abiertos = new Set();
const pasosTxt = (ps) => (ps.length ? `${ps.length > 1 ? 'Pasos' : 'Paso'} ${enLista(ps.map(String))}` : '');
const tienda = (n) => actual.guia.proveedores.find((p) => p.nombre === n);
const comprar = (o) => o.url ?? '';
function porTienda(lista) { // lo que se compra en cada tienda en el nivel elegido
  const m = new Map();
  for (const x of lista.filter((y) => !tengo(y))) {
    const o = opcion(x, nivel());
    if (!o.precio && !o.proveedor) continue;
    const k = o.proveedor || 'Otras tiendas', t = m.get(k) ?? { nombre: k, cosas: [], total: 0 };
    t.cosas.push({ x, o }); t.total += o.precio; m.set(k, t);
  }
  return [...m.values()];
}
const dato = (titulo, cuerpo, clase = '') => (cuerpo ? `<div class="ficha-dato ${clase}"><b>${titulo}</b><div>${cuerpo}</div></div>` : '');
function tarjetasOpciones(x) {
  if (!Object.keys(x.opciones).length) return '';
  return `<div class="recomendado">${Object.entries(NIVELES).filter(([n]) => x.opciones[n]).map(([n, t]) => {
    const o = x.opciones[n];
    return `<div class="opcion${n === nivel() ? ' elegida' : ''}"><span>${t}${n === nivel() ? ' · te lo recomiendo' : ''}</span><b>${esc(o.producto)}</b><span>${o.proveedor ? `${esc(o.proveedor)} · ` : ''}<span class="precio">${o.precio ? eur(o.precio) : 'Gratis'}</span></span>${o.por_que ? `<span>${esc(o.por_que)}</span>` : ''}${comprar(o) ? `<a class="comprar" href="${esc(comprar(o))}" target="_blank" rel="noopener noreferrer">${ICONO.carro}Comprar${o.proveedor ? ` en ${esc(o.proveedor)}` : ''}</a>` : o.precio ? '<span class="sin-enlace">Sin enlace</span>' : ''}</div>`;
  }).join('')}</div>`;
}
const linksPasos = (ps) => ps.map((n) => `<button type="button" class="enlace" data-ir-paso="${n}">Paso ${n}: ${esc(actual.guia.pasos[n - 1].titulo.toLowerCase())}</button>`).join('');
function filaCosa(x, tipo) {
  const clave = `${tipo}:${x.nombre}`, abierta = abiertos.has(clave), o = opcion(x, nivel()), id = `d-${tipo}-${actual.guia[tipo === 'm' ? 'materiales' : 'herramientas'].indexOf(x)}`;
  const precio = tengo(x) ? (tipo === 'h' ? 'La tienes' : eur(o.precio)) : o.precio ? eur(o.precio) : 'Gratis';
  const cab = `<div class="cosa-cab">
    <label class="tengo"><input type="checkbox" data-tengo="${esc(x.nombre)}"${tengo(x) ? ' checked' : ''} aria-label="${tipo === 'h' ? 'Ya la tengo' : 'Ya lo tengo'}: ${esc(x.nombre)}"></label>
    <button type="button" class="abrir" data-abrir="${esc(clave)}" aria-expanded="${abierta}" aria-controls="${id}">
      <span class="cosa-nombre"><b>${esc(x.nombre)}${x.referencia ? ` <small>${esc(x.referencia)}</small>` : ''}</b><span>${esc(tipo === 'm' ? x.para_que || x.especificacion : x.uso)}</span></span>
      ${tipo === 'h' ? `<span class="insignia${x.imprescindible ? ' si' : ''}">${x.imprescindible ? 'Imprescindible' : 'Opcional'}</span><span class="cosa-pasos">${pasosTxt(x.pasos)}</span>` : `<span class="cosa-cant">${esc(x.cantidad)}</span>`}
      <span class="cosa-precio">${precio}</span><span class="flecha">${ICONO.flecha}</span>
    </button></div>`;
  if (!abierta) return `<li class="cosa${tengo(x) ? ' tenida' : ''}">${cab}</li>`;
  const ofertas = tipo === 'm' && x.ofertas.length ? `<table class="tabla-ofertas"><thead><tr><th>Tienda</th><th>Precio</th><th>Llega en</th><th>Nota</th></tr></thead><tbody>${x.ofertas.map((of) => `<tr><td>${esc(of.proveedor)}${of.proveedor === o.proveedor ? '<span class="tuya">Tu elección</span>' : ''}</td><td class="euros">${eur(of.precio)}</td><td>${esc(of.plazo || tienda(of.proveedor)?.plazo || '')}</td><td>${esc(of.nota)}</td></tr>`).join('')}</tbody></table>` : '';
  return `<li class="cosa abierta${tengo(x) ? ' tenida' : ''}">${cab}<div class="cosa-detalle" id="${id}">
    ${tarjetasOpciones(x)}
    ${dato('Pide exactamente', esc(x.especificacion))}
    ${dato('Se usa en', linksPasos(x.pasos))}
    ${tipo === 'h' ? dato('Cómo usarla bien', esc(x.consejo)) + dato('Con seguridad', esc(x.seguridad)) : ''}
    ${dato('Dónde comprarlo', ofertas, 'ancho')}
    ${x.alternativa ? `<div class="alternativa">${dato(tipo === 'h' ? '¿No la tienes?' : 'Si no lo encuentras', esc(x.alternativa))}</div>` : ''}
  </div></li>`;
}
function pintarCompra() {
  const g = actual.guia, el = $('#lista-compra');
  const cuentas = { materiales: g.materiales.length, herramientas: g.herramientas.length, tiendas: g.proveedores.length };
  for (const b of $$('#pestanas [role="tab"]')) {
    const k = b.id.replace('tab-', '');
    b.setAttribute('aria-selected', String(k === pestana));
    b.tabIndex = k === pestana ? 0 : -1;
    $('span', b).textContent = cuentas[k];
  }
  el.setAttribute('aria-labelledby', `tab-${pestana}`);
  const y = el.dataset.pestana === pestana ? $('.lista, .tiendas', el)?.scrollTop ?? 0 : 0;
  if (pestana === 'tiendas') el.innerHTML = vistaTiendas();
  else el.innerHTML = `<div class="compra">${pestana === 'materiales' ? vistaMateriales() : vistaHerramientas()}</div>`;
  el.dataset.pestana = pestana;
  const lista = $('.lista, .tiendas', el);
  if (lista) lista.scrollTop = y;
  pintarDudus(el);
}
function vistaMateriales() {
  const g = actual.guia, grupos = [...new Set(g.materiales.map((m) => m.grupo))], tiendas = porTienda(g.materiales), total = tiendas.reduce((s, t) => s + t.total, 0);
  const tenidos = g.materiales.filter(tengo), ahorro = tenidos.reduce((s, m) => s + opcion(m, nivel()).precio, 0);
  const dias = (p) => Math.max(...(p.match(/\d+/g) ?? [0]).map(Number)) * (/semana/i.test(p) ? 7 : 1);
  const lento = tiendas.map((t) => tienda(t.nombre)?.plazo).filter(Boolean).sort((a, b) => dias(b) - dias(a))[0];
  const notas = g.presupuesto.escenarios.find((e) => e.nivel === nivel())?.notas, max = Number(actual.prefs.maximo) || 0;
  return `<div class="lista">${grupos.map((gr) => { const ms = g.materiales.filter((m) => m.grupo === gr); return `<section aria-label="${esc(gr)}"><h2 class="grupo">${esc(gr)} <span>${ms.length}</span></h2><ul class="cosas">${ms.map((m) => filaCosa(m, 'm')).join('')}</ul></section>`; }).join('')}</div>
    <aside aria-labelledby="t-compra">
      <h2 id="t-compra">Tu compra</h2>
      ${selectorNivel('compra', (n) => totalNivel(g.materiales, n))}
      <div class="total"><b>${eur(total)}</b>${lento ? `<span>lo último llega en ${esc(lento.toLowerCase())}</span>` : ''}</div>
      ${tenidos.length ? `<p class="nota">Ya tienes ${tenidos.length === 1 ? '1 cosa' : `${tenidos.length} cosas`}: te ahorras ${eur(ahorro)}.</p>` : ''}
      ${max && total > max ? `<p class="nota" style="color:var(--naranja)">Te pasas de tu máximo de ${eur(max)}. Prueba otro nivel o marca lo que ya tienes.</p>` : ''}
      <ul class="por-tienda">${tiendas.map((t) => `<li><span><b>${esc(t.nombre)}</b><small>${t.cosas.length === 1 ? '1 cosa' : `${t.cosas.length} cosas`}${tienda(t.nombre)?.plazo ? `, ${esc(tienda(t.nombre).plazo.toLowerCase())}` : ''}</small></span><span class="euros">${eur(t.total)}</span></li>`).join('')}</ul>
      ${notas ? `<p class="nota">${esc(notas)}</p>` : ''}
      <span class="copia"><button type="button" class="amarillo" data-copiar-lista>Copiar la lista de la compra</button><span class="tip" role="status"></span></span>
      <p class="nota">Precios orientativos encontrados al crear la guía. Revísalos antes de pagar.</p>
    </aside>`;
}
function vistaHerramientas() {
  const g = actual.guia, faltan = g.herramientas.filter((h) => h.imprescindible && !tengo(h)), tenidas = g.herramientas.filter(tengo);
  return `<ul class="cosas herr lista">${g.herramientas.map((h) => filaCosa(h, 'h')).join('')}</ul>
    <aside aria-labelledby="t-cero">
      <h2 id="t-cero">Si empiezas de cero</h2>
      ${selectorNivel('herr', (n) => totalNivel(g.herramientas.filter((h) => h.imprescindible), n))}
      <div class="total"><b>${eur(totalNivel(faltan, nivel()))}</b><span>${faltan.length ? `te ${faltan.length === 1 ? 'falta 1 herramienta' : `faltan ${faltan.length} herramientas`}` : 'tienes todo lo imprescindible'}</span></div>
      ${tenidas.length ? `<p class="nota">Ya tienes: ${esc(enLista(tenidas.map((h) => h.nombre.toLowerCase())))}.</p>` : '<p class="nota">Marca las que ya tienes y Dudu las descuenta.</p>'}
      <div class="tarjeta"><b>¿Solo para este proyecto?</b><p>En un makerspace o fablab te prestan las herramientas y te ayudan la primera vez.</p></div>
      <div class="tarjeta"><b>¿Cuál elijo?</b><p>Lo más barato cumple para un proyecto. Si vas a seguir creando cosas, lo equilibrado dura años; lo de mejor calidad es lo que usan los profesionales.</p></div>
    </aside>`;
}
function vistaTiendas() {
  const g = actual.guia, tiendas = porTienda(g.materiales), total = tiendas.reduce((s, t) => s + t.total, 0), usadas = new Map(tiendas.map((t) => [t.nombre, t]));
  const fuentes = [...new Map((actual.fuentes ?? []).filter((f) => /^https?:/.test(f.url)).map((f) => [f.url, f])).values()].slice(0, 12);
  return `<div class="tiendas">
    <div class="banda"><span data-dudu="hablar"></span><div><b>Para tu compra «${NIVELES[nivel()].toLowerCase()}»: ${esc(enLista(tiendas.map((t) => t.nombre)))}</b><p>${eur(total)} en materiales. Cambia el nivel y Dudu te recomienda otras tiendas.</p></div>
      <div style="margin-left:auto;min-width:420px">${selectorNivel('tiendas')}</div></div>
    <table class="tabla-tiendas"><thead><tr><th scope="col">Tienda</th><th scope="col">Buena para</th><th scope="col">En tu compra</th><th scope="col">Llega en</th><th scope="col">A favor</th><th scope="col">En contra</th><th scope="col"><span class="sr">Enlace</span></th></tr></thead>
    <tbody>${g.proveedores.map((p) => { const u = usadas.get(p.nombre); return `<tr class="${u ? 'usada' : ''}">
      <td><b>${esc(p.nombre)}</b><small>${ENFOQUE[p.enfoque]}</small></td><td>${esc(p.que_comprar)}</td>
      <td class="${u ? 'en-compra' : 'nota'}">${u ? `${u.cosas.length === 1 ? '1 cosa' : `${u.cosas.length} cosas`}, ${eur(u.total)}` : 'Nada en este nivel'}</td>
      <td>${esc(p.plazo)}${p.envio ? `<small>${esc(p.envio)}</small>` : ''}</td><td>${esc(p.por_que)}</td><td class="nota">${esc(p.contras)}</td>
      <td>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Ir a la tienda</a>` : ''}</td></tr>`; }).join('')}</tbody></table>
    <p class="nota">¿Tienes una tienda de electrónica o ferretería cerca? Llévate la lista de la compra: te lo dan en el momento y te aconsejan.</p>
    ${fuentes.length ? `<section><h2 class="grupo">Fuentes consultadas</h2><ul class="lista-simple">${fuentes.map((f) => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.titulo || f.url)}</a></li>`).join('')}</ul></section>` : ''}
  </div>`;
}
function textoListaCompra() {
  const g = actual.guia, n = nivel(), lineas = [`Lista de la compra: ${g.titulo} (${NIVELES[n].toLowerCase()})`];
  for (const t of porTienda(g.materiales)) lineas.push('', `${t.nombre}:`, ...t.cosas.map(({ x, o }) => `- ${o.producto} (${x.nombre}, ${x.cantidad})${o.precio ? `: ${eur(o.precio)}` : ''}\n  ${comprar(o) || 'Sin enlace'}`));
  const herr = g.herramientas.filter((h) => h.imprescindible && !tengo(h));
  if (herr.length) lineas.push('', 'Herramientas que te faltan:', ...herr.map((h) => { const o = opcion(h, n); return `- ${o.producto}${o.proveedor ? ` en ${o.proveedor}` : ''}${o.precio ? `: ${eur(o.precio)}` : ''}${o.precio ? `\n  ${comprar(o) || 'Sin enlace'}` : ''}`; }));
  lineas.push('', `Total en materiales: ${eur(totalNivel(g.materiales, n))}`);
  return lineas.join('\n');
}
$('#pestanas').addEventListener('click', (e) => { const t = e.target.closest('[role="tab"]'); if (t) { pestana = t.id.replace('tab-', ''); pintarCompra(); } });
$('#pestanas').addEventListener('keydown', (e) => { // flechas entre pestañas
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const tabs = $$('[role="tab"]', e.currentTarget), i = tabs.findIndex((t) => t.id === `tab-${pestana}`), j = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  pestana = tabs[j].id.replace('tab-', ''); pintarCompra(); tabs[j].focus();
});

// ---------- Todo el proyecto ----------
function abrirTodo() {
  const g = actual.guia, v = g.modelo3d.verificacion, total = totalNivel(g.materiales, nivel());
  $('#todo-titulo').textContent = g.titulo;
  $('#todo-cuerpo').innerHTML = `
    ${g.resumen ? `<p>${esc(g.resumen)}</p>` : ''}
    <div class="datos">${g.dificultad ? `<div><span>Dificultad</span><b>${esc(g.dificultad)}</b></div>` : ''}${g.tiempo ? `<div><span>Tiempo</span><b>${esc(g.tiempo)}</b></div>` : ''}<div><span>${esc(NIVELES[nivel()])}</span><b>${eur(total)}</b></div></div>
    <ul class="menu-proyecto">
      <li><button type="button" data-ir="funciona"><b>¿Funcionará?</b><small>${v.pasos.length ? `${v.pasos.length} comprobaciones` : 'Cómo funciona'}</small></button></li>
      <li><button type="button" data-ir="reune"><b>Lo que necesitas</b><small>${g.materiales.length} materiales y ${g.herramientas.length} herramientas</small></button></li>
      <li><button type="button" data-ir="compra" data-tab="tiendas"><b>Dónde comprarlo</b><small>${g.proveedores.length} tiendas</small></button></li>
      <li><button type="button" data-ir="fallos"><b>Algo no va bien</b><small>${g.modelo3d.fallos.length} fallos posibles</small></button></li>
    </ul>
    <h3>Pasos</h3>
    <ol class="lista-pasos">${g.pasos.map((p, i) => `<li class="${actual.hechos.includes(i) ? 'hecho' : ''}"${i + 1 === actual.pos.paso ? ' aria-current="step"' : ''}><button type="button" data-ir-paso="${i + 1}"><span class="num">${actual.hechos.includes(i) ? ICONO.check : i + 1}</span>${esc(p.titulo)}</button></li>`).join('')}</ol>
    ${g.preguntas.length ? `<h3>Para afinar tu guía, cuéntale a Dudu</h3><div class="chips">${g.preguntas.map((q) => `<button type="button" class="chip" data-escribir="${esc(q)} Respuesta: ">${esc(q)}</button>`).join('')}</div>` : ''}
    ${g.inconvenientes.length ? `<h3>Posibles problemas</h3>${g.inconvenientes.map((x) => `<div class="problema"><b>${esc(x.problema)}</b>${x.prevencion ? `<span>Cómo evitarlo: ${esc(x.prevencion)}</span>` : ''}${x.solucion ? `<span>Si te pasa: ${esc(x.solucion)}</span>` : ''}</div>`).join('')}` : ''}
    ${g.seguridad.length ? `<h3>Seguridad</h3><ul class="lista-simple">${g.seguridad.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    ${g.mantenimiento.length ? `<h3>Mantenimiento</h3><ul class="lista-simple">${g.mantenimiento.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    <p class="nota">Las guías las escribe una IA: revisa siempre las medidas de seguridad y, si hay riesgo, consulta a un profesional.</p>`;
  $('#dlg-todo').showModal();
}

// ---------- Acciones (delegadas) ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest('button, [data-ir]');
  if (!b || !actual) return;
  const d = b.dataset;
  if ('cerrar' in d) return b.closest('dialog').close();
  if (b.closest('dialog') && (d.ir || d.irPaso)) b.closest('dialog').close();
  if (d.ir) { if (d.tab) pestana = d.tab; return d.ir === pantalla ? pintarPantalla() : ir(d.ir); }
  if (d.irPaso) { if (pantalla !== 'guia') ir('guia'); return moverGuia(Number(d.irPaso), 0); }
  if (d.accion) return moverGuia(actual.pos.paso, Number(d.accion));
  if ('siguiente' in d) return siguiente();
  if ('anterior' in d) return anterior();
  if ('todo' in d) return abrirTodo();
  if ('dudas' in d) return abrirChat();
  if (d.vista) { vista = d.vista; visor?.setVista(vista); return pintarVisorUI(); }
  if ('otraVez' in d) return pantalla === 'fallos' ? visor?.setFallo(falloActivo) : prepararGuia();
  if ('funcionando' in d) { funcionando = !funcionando; if (pantalla !== 'guia') return ir('guia'); prepararGuia(); return pintarVisorUI(); }
  if (d.verif) { verifActiva = Number(d.verif); return pintarPantalla(); }
  if (d.verifMov) { verifActiva = Math.max(0, Math.min(verifActiva + Number(d.verifMov), verif().pasos.length - 1)); return pintarPantalla(); }
  if (d.fallo) { falloActivo = actual.guia.modelo3d.fallos[d.fallo] ?? null; return pintarPantalla(); }
  if ('reparar' in d) { falloActivo = null; aviso('¡Bien! Si vuelve a pasar, cuéntaselo a Dudu.'); return pintarPantalla(); }
  if (d.abrir) { abiertos.has(d.abrir) ? abiertos.delete(d.abrir) : abiertos.add(d.abrir); pintarCompra(); return $(`[data-abrir="${CSS.escape(d.abrir)}"]`)?.focus(); }
  if ('copiarLista' in d) return copiar(b, textoListaCompra());
  if (d.marca != null) { actual.tengo = tengo({ nombre: d.marca }) ? actual.tengo.filter((n) => n !== d.marca) : [...actual.tengo, d.marca]; guardar(); pintarReune(); pintarFases(); return $(`[data-marca="${CSS.escape(d.marca)}"]`)?.focus(); }
  if (d.completa) return completar(d.completa, d.destino);
  if (d.tarea) { actual.prep.sel = Number(d.tarea); guardar(); return pintarPrepara(); }
  if (d.tareaMov) { actual.prep.sel = Math.max(0, actual.prep.sel + Number(d.tareaMov)); return pintarPrepara(); }
  if ('tareaHecha' in d) return tareaHecha();
  if (d.testigo) { actual.prueba.sel = Number(d.testigo); return pintarPantalla(); }
  if (d.prueba) return resultadoPrueba(d.prueba);
  if ('reintentar' in d) { delete actual.prueba.res[actual.prueba.sel]; guardar(); return pintarPantalla(); }
  if ('repetir' in d) { actual.prueba = { sel: 0, res: {} }; actual.listas = actual.listas.filter((x) => x !== 'prueba'); guardar(); return pintarPantalla(); }
  if (d.enviar) { abrirChat(); return enviarChat(d.enviar); }
  if (d.escribir) { abrirChat(); return escribirEnChat(d.escribir); }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!actual) return;
  if (t.name?.startsWith('nivel-')) return setNivel(t.value);
  if (t.dataset.tengo != null) {
    actual.tengo = t.checked ? [...new Set([...actual.tengo, t.dataset.tengo])] : actual.tengo.filter((n) => n !== t.dataset.tengo);
    guardar();
    pintarCompra();
  }
});
document.addEventListener('submit', (e) => {
  if (e.target.id !== 'form-cuenta') return;
  e.preventDefault();
  const t = $('#cuenta').value.trim();
  if (!t) return;
  abrirChat();
  enviarChat(`Algo no va bien en mi proyecto: ${t}`);
});

// ---------- Chat ----------
const formChat = $('#form-chat'), texto = $('#chat-texto');
let ocupado = false;
function abrirChat() { if (!$('#dlg-chat').open) { pintarChat(); $('#dlg-chat').showModal(); } }
function escribirEnChat(t) { texto.value = t; texto.focus(); texto.setSelectionRange(t.length, t.length); }
function pintarChat(pensando = false) {
  const items = actual.chat.map((m) => m.rol === 'usuario' ? `<li class="msg-yo">${esc(m.texto)}</li>`
    : m.rol === 'dudu' ? `<li class="msg-dudu"><span data-dudu="quieto"></span><div class="md">${md(m.texto)}${m.cambios?.length ? `<p class="cambios">Guía actualizada: ${m.cambios.map((k) => SECCIONES[k] ?? k).join(', ')}.</p>` : ''}</div></li>`
      : `<li class="msg-error">${esc(m.texto)}</li>`);
  if (pensando) items.push('<li class="msg-dudu"><span data-dudu="pensar"></span><div><p>Dudu está pensando…</p></div></li>');
  $('#chat-mensajes').innerHTML = items.join('') || '<li class="msg-dudu"><span data-dudu="saludar"></span><div><p>Pregúntame lo que quieras: cómo hacer un paso, qué hacer si algo sale mal, cómo abaratarlo o qué herramienta usar.</p></div></li>';
  pintarDudus($('#chat-mensajes'));
  poseDudu($('#chat-dudu'), pensando ? 'pensar' : 'quieto');
  const hoja = $('#chat-hoja');
  hoja.scrollTop = hoja.scrollHeight;
}
async function enviarChat(t) {
  t = t.trim();
  if (ocupado || !t || !actual) return;
  const proyecto = actual;
  const paquete = promptChat(proyecto, t); // antes de añadir la pregunta al historial
  const msg = { rol: 'usuario', texto: t };
  proyecto.chat.push(msg);
  texto.value = '';
  ocupado = true;
  $('#chat-enviar').textContent = 'Pensando…';
  pintarChat(true);
  try {
    const r = await llamarIA(paquete, '', { conCarga: false });
    let d;
    try { d = parseJSON(r.texto); } catch { d = { respuesta: r.texto }; }
    const cambios = d.cambios && typeof d.cambios === 'object' && !Array.isArray(d.cambios) ? Object.keys(d.cambios).filter((k) => k in SECCIONES) : [];
    if (cambios.length) {
      const previa = proyecto.guia;
      proyecto.guia = normalizarGuia({ ...previa, ...Object.fromEntries(cambios.map((k) => [k, d.cambios[k]])) });
      await comprobarEnlaces(proyecto.guia, previa, false);
    }
    if (r.fuentes?.length) proyecto.fuentes = [...(proyecto.fuentes ?? []), ...r.fuentes];
    proyecto.chat.push({ rol: 'dudu', texto: String(d.respuesta || 'Hecho.'), cambios });
    if (cambios.length && proyecto === actual) {
      proyecto.pos.paso = Math.min(proyecto.pos.paso, proyecto.guia.pasos.length + 1);
      if (cambios.includes('modelo3d') || cambios.includes('pasos')) { proyecto.pos.accion = 0; montarVisor(); }
      pintarPantalla();
    }
  } catch (e) {
    msg.fallida = true;
    if (e.name !== 'AbortError') proyecto.chat.push({ rol: 'error', texto: e.message });
    else { proyecto.chat.pop(); texto.value = t; }
  } finally {
    ocupado = false;
    $('#chat-enviar').textContent = 'Preguntar';
    guardar();
    if (proyecto === actual) pintarChat();
  }
}
formChat.addEventListener('submit', (e) => { e.preventDefault(); enviarChat(texto.value); });
texto.addEventListener('keydown', (e) => { // Enter envía, Mayús+Enter salta de línea; sin cortar a quien escribe con IME
  if (e.key !== 'Enter' || e.shiftKey) return;
  e.preventDefault();
  if (e.isComposing || e.keyCode === 229) return;
  formChat.requestSubmit();
});
$('#chat-rapidas').addEventListener('click', (e) => { const c = e.target.closest('.chip'); if (c) enviarChat(c.textContent); });

// ---------- Ajustes ----------
let borrador;
const formAj = $('#form-ajustes');
function pintarIA() { $$('[data-ia-nombre]').forEach((b) => { b.textContent = PROVEEDORES[ajustes.proveedor]?.nombre ?? 'Manual'; }); }
function pintarCamposAjustes() {
  const id = borrador.proveedor, prov = PROVEEDORES[id];
  const mini = id === 'minipc';
  $('#campos-api').hidden = id === 'manual';
  if (id === 'manual') return;
  $('#aj-clave').closest('label').hidden = $('#aj-donde').hidden = mini;
  $('#aj-mini-nota').hidden = !mini;
  $('#aj-base-txt').textContent = mini ? 'Dirección del mini PC' : 'URL base';
  $('#aj-clave').value = borrador.claves[id] ?? '';
  $('#aj-clave').placeholder = id === 'openai' ? 'Vacía si usas Ollama en tu ordenador' : '';
  $('#aj-modelo').value = borrador.modelos[id] || prov.modelo;
  $('#aj-donde').href = prov.clave;
  $('#campo-base').hidden = id !== 'openai' && !mini;
  $('#aj-base').value = mini ? borrador.baseMini || PROVEEDORES.minipc.base : borrador.base;
  $('#aj-buscar').checked = borrador.buscar;
  $('#aj-buscar').disabled = !prov.busqueda;
  $('#aj-buscar-nota').textContent = { claude: 'Cuesta unos céntimos más por guía, pero los precios y tiendas son reales y salen sus fuentes.', gemini: 'Necesita una cuenta de pago en Gemini: con la clave gratuita déjalo desactivado.' }[id] ?? 'No disponible con este proveedor.';
  $('#aj-modelos').innerHTML = '';
  $('#aj-estado').textContent = '';
}
$$('[data-ajustes]').forEach((b) => b.addEventListener('click', () => {
  borrador = structuredClone(ajustes);
  formAj.proveedor.value = borrador.proveedor;
  pintarCamposAjustes();
  $('#dlg-ajustes').returnValue = '';
  $('#dlg-ajustes').showModal();
}));
formAj.addEventListener('change', (e) => { if (e.target.name === 'proveedor') { borrador.proveedor = e.target.value; pintarCamposAjustes(); } });
formAj.addEventListener('input', (e) => {
  const id = borrador.proveedor;
  if (e.target.id === 'aj-clave') borrador.claves[id] = e.target.value.trim();
  if (e.target.id === 'aj-modelo') borrador.modelos[id] = e.target.value.trim();
  if (e.target.id === 'aj-base') borrador[id === 'minipc' ? 'baseMini' : 'base'] = e.target.value.trim();
  if (e.target.id === 'aj-buscar') borrador.buscar = e.target.checked;
});
$('#aj-cargar').addEventListener('click', async () => {
  const estado = $('#aj-estado');
  estado.textContent = 'Consultando…';
  try {
    const modelos = await listarModelos(borrador);
    $('#aj-modelos').innerHTML = modelos.map((m) => `<option value="${esc(m)}">`).join('');
    estado.textContent = modelos.length ? `${modelos.length} modelos: escribe en el campo Modelo para elegir.` : 'No hay modelos disponibles para esta clave.';
  } catch (e) { estado.textContent = e.message; }
});
$('#dlg-ajustes').addEventListener('close', (e) => {
  const d = e.currentTarget;
  if (d.returnValue === 'guardar') { ajustes = borrador; escribir('dudu.ajustes', ajustes); pintarIA(); aviso(`Listo: Dudu usará ${PROVEEDORES[ajustes.proveedor].nombre}.`); }
  d.returnValue = '';
});

// ---------- Mis proyectos ----------
$('#btn-proyectos').addEventListener('click', () => { pintarListaProyectos(); $('#dlg-proyectos').showModal(); });
function pintarListaProyectos() {
  const fecha = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' });
  $('#lista-proyectos').innerHTML = proyectos.length ? proyectos.map((p) => `<li>
    <a href="#/p/${encodeURIComponent(p.id)}">${esc(p.guia.titulo)}<small>${fecha.format(p.fecha)}, ${(p.hechos ?? []).length} de ${p.guia.pasos.length} pasos hechos</small></a>
    <button type="button" class="secundario peque" data-borrar="${esc(p.id)}">Borrar</button></li>`).join('') : '<li>Aún no tienes proyectos. Crea uno desde el inicio o abre el ejemplo.</li>';
}
$('#lista-proyectos').addEventListener('click', (e) => {
  if (e.target.closest('a')) return $('#dlg-proyectos').close();
  const b = e.target.closest('[data-borrar]');
  if (!b) return;
  if (b.dataset.seguro !== 'si') { b.dataset.seguro = 'si'; b.textContent = 'Pulsa otra vez para borrar'; return; }
  proyectos = proyectos.filter((p) => p.id !== b.dataset.borrar);
  guardar();
  if (actual && !proyectos.includes(actual)) location.hash = '#/';
  pintarListaProyectos();
});

pintarDudus();
ruta();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {}); // instalable y sin conexión
