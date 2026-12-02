// Simulador 3D de Dudu: render realista (oclusión ambiental, bloom, sombras suaves), cables con sus conectores que no atraviesan piezas,
// circuitos visibles, cámara guiada, comprobación "¿Funcionará?" y fallos con humo, chispas y luz.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { generica } from './piezas.js';
import { GENERICAS } from './core.js';

const cargador = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), modelos = {};
const cargarModelo = (n) => (modelos[n] ??= cargador.loadAsync(`modelos/${n}.glb`).then((g) => g.scene).catch(() => null));
let catalogo;
const leerCatalogo = () => (catalogo ??= fetch('modelos/catalogo.json').then((r) => r.json()).catch(() => ({})));

const V3 = THREE.Vector3;
export const COLOR_FLUJO = { agua: '#3ba3ff', aire: '#d8f1ff', electricidad: '#ffc400', calor: '#ff6a1a', datos: '#b38bff' };
const C = { rojo: new THREE.Color('#ff3b2f'), amarillo: new THREE.Color('#ffc400'), naranja: new THREE.Color('#ff8a00'), blanco: new THREE.Color('#ffffff'), negro: new THREE.Color(0), agua: new THREE.Color('#3ba3ff'), chispa: new THREE.Color('#fff1c4').multiplyScalar(8), humo: new THREE.Color('#7a746c'), brasa: new THREE.Color('#5a0d00'), calor: new THREE.Color('#ff7a2a') };
const ESTADO = { ok: C.amarillo, aviso: C.naranja, fallo: C.rojo };
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = () => Math.random() * 2 - 1;
const azar = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 2 ** 32; }; // siempre el mismo para el mismo texto
const COLOR_BANDA = ['#151515', '#7a4a1c', '#c81e1e', '#f07a12', '#f2c418', '#1f9a3a', '#1f5fd1', '#7a3fb8', '#8a8a8a', '#f2f2f2'];
function bandas(nombre) { // código de colores de una resistencia a partir de su valor ("220 Ω", "4,7 kΩ")
  const m = /(\d+(?:[.,]\d+)?)\s*([kKM])?\s*Ω/.exec(nombre ?? '');
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.')) * ({ k: 1e3, K: 1e3, M: 1e6 }[m[2]] ?? 1), e = Math.floor(Math.log10(v)) - 1, d = Math.round(v / 10 ** e);
  return [COLOR_BANDA[Math.floor(d / 10)], COLOR_BANDA[d % 10], COLOR_BANDA[e] ?? '#c9a24a', '#c9a24a'];
}
const enLista = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] ?? '');
const lim = (x) => Math.min(1, Math.max(0, x));
const salida3 = (t) => 1 - (1 - t) ** 3;
const entraSale = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

// ---------- Texturas procedurales (se dibujan una vez en el navegador) ----------
const lienzo = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const texturas = {};
function aTextura(cv, color = true, repetir = true) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function normales(alturas, w, h, fuerza) { // alturas (0..1) a mapa de normales en espacio tangente
  const cv = lienzo(w, h), g = cv.getContext('2d'), img = g.createImageData(w, h), o = img.data;
  const a = (x, y) => alturas[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = -(a(x + 1, y) - a(x - 1, y)) * fuerza, ny = (a(x, y + 1) - a(x, y - 1)) * fuerza, l = Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
    o[i] = (nx / l * 0.5 + 0.5) * 255; o[i + 1] = (ny / l * 0.5 + 0.5) * 255; o[i + 2] = (0.5 / l + 0.5) * 255; o[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return aTextura(cv, false);
}
function madera() { // veta de haya: anillos ondulados que encajan al repetirse, poros y rugosidad
  if (texturas.madera) return texturas.madera;
  const N = 1024, cv = lienzo(N), g = cv.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  const rug = lienzo(N), gr = rug.getContext('2d'), imgR = gr.createImageData(N, N), dr = imgR.data, alt = new Float32Array(N * N);
  const claro = [228, 200, 158], oscuro = [196, 156, 108], fases = Array.from({ length: 6 }, () => Math.random() * 6.28);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * Math.PI * 2, yy = y + 22 * Math.sin(u + fases[0]) + 9 * Math.sin(2 * u + fases[1]) + 3 * Math.sin(5 * u + fases[2]);
    const v = (yy / N) * Math.PI * 2, anillo = 0.5 + 0.5 * Math.sin(v * 21 + 2.2 * Math.sin(v * 3 + fases[3]) + 0.6 * Math.sin(v * 7 + fases[4]));
    const tardia = anillo ** 7, fina = 0.5 + 0.5 * Math.sin(v * 160 + 3 * Math.sin(v * 11 + fases[5]));
    const k = Math.min(1, tardia * 0.5 + fina * 0.1 + Math.random() * 0.04), i = (y * N + x) * 4;
    for (let c = 0; c < 3; c++) d[i + c] = claro[c] + (oscuro[c] - claro[c]) * k;
    d[i + 3] = 255;
    dr[i] = 0; dr[i + 1] = 140 + k * 55; dr[i + 2] = 0; dr[i + 3] = 255;
    alt[y * N + x] = 1 - tardia * 0.6 - fina * 0.08;
  }
  g.putImageData(img, 0, 0); gr.putImageData(imgR, 0, 0);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(90,55,25,${Math.random() * 0.12})`; g.fillRect(Math.random() * N, Math.random() * N, 2 + Math.random() * 6, 1); } // poros
  return (texturas.madera = { map: aTextura(cv), roughnessMap: aTextura(rug, false), normalMap: normales(alt, N, N, 1.2) });
}
function contrachapado() { // canto de tablero: capas de chapa y cola
  if (texturas.canto) return texturas.canto;
  const cv = lienzo(256, 1024), g = cv.getContext('2d');
  for (let y = 0; y < 1024; y += 7.2) {
    g.fillStyle = Math.round(y / 7.2) % 2 ? '#d7ae78' : '#c79a62'; g.fillRect(0, y, 256, 7.2);
    g.fillStyle = 'rgba(70,45,20,.35)'; g.fillRect(0, y, 256, 0.8);
  }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(80,50,20,${Math.random() * 0.15})`; g.fillRect(Math.random() * 256, Math.random() * 1024, 1, 1 + Math.random() * 3); }
  return (texturas.canto = { map: aTextura(cv) });
}
function cepillado(aLoLargo) { // rayas de aluminio cepillado como mapa de rugosidad: a lo largo de u o de v
  const k = aLoLargo ? 'u' : 'v';
  if (texturas[k]) return texturas[k];
  const cv = lienzo(512, 512), g = cv.getContext('2d');
  g.fillStyle = 'rgb(0,100,0)'; g.fillRect(0, 0, 512, 512); // rugosidad entre 0,27 y 0,6: sin brillos puntuales
  for (let i = 0; i < 700; i++) {
    g.fillStyle = `rgba(0,${Math.random() < 0.5 ? 70 : 150},0,${Math.random() * 0.5})`;
    if (aLoLargo) g.fillRect(0, Math.random() * 512, 512, 1); else g.fillRect(Math.random() * 512, 0, 1, 512);
  }
  return (texturas[k] = aTextura(cv, false));
}
function moteado() {
  if (texturas.moteado) return texturas.moteado;
  const cv = lienzo(512), g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 2.5, 1 + Math.random() * 2.5); }
  return (texturas.moteado = aTextura(cv));
}
function sprite(tipo) { // punto de luz suave o bocanada de humo
  if (texturas[tipo]) return texturas[tipo];
  const cv = lienzo(128), g = cv.getContext('2d');
  if (tipo === 'humo') for (let i = 0; i < 14; i++) {
    const x = 64 + rnd() * 22, y = 64 + rnd() * 22, r = 20 + Math.random() * 26, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  } else {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  return (texturas[tipo] = aTextura(cv, true, false));
}
function texturaTapete(w, d) { // tapete de corte gris oscuro con cuadrícula amarilla de 1 cm, como los de verdad
  const k = 2048 / w, cv = lienzo(2048, Math.round(d * k)), g = cv.getContext('2d'), X = (cm) => cm * k;
  g.fillStyle = '#1c1d1f'; g.fillRect(0, 0, cv.width, cv.height);
  for (let i = 0; i < 30000; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`; g.fillRect(Math.random() * cv.width, Math.random() * cv.height, 2, 2); }
  for (let x = 2; x <= w - 2; x++) { g.fillStyle = x % 5 ? 'rgba(255,196,0,.12)' : 'rgba(255,196,0,.34)'; g.fillRect(X(x), X(2), x % 5 ? 1.5 : 2.5, X(d - 4)); }
  for (let y = 2; y <= d - 2; y++) { g.fillStyle = y % 5 ? 'rgba(255,196,0,.12)' : 'rgba(255,196,0,.34)'; g.fillRect(X(2), X(y), X(w - 4), y % 5 ? 1.5 : 2.5); }
  g.fillStyle = 'rgba(255,196,0,.6)'; g.font = `600 ${X(0.9)}px Arial`; g.textAlign = 'center';
  for (let x = 5; x < w - 2; x += 5) g.fillText(x - 2, X(x), X(1.4));
  g.strokeStyle = 'rgba(255,196,0,.14)'; g.lineWidth = 2;
  for (let x = -d; x < w; x += 10) { g.beginPath(); g.moveTo(X(x), X(d)); g.lineTo(X(x + d), 0); g.stroke(); } // líneas de corte a 45°
  return aTextura(cv, true, false);
}
function fondo() { // degradado de estudio detrás de la mesa
  const cv = lienzo(4, 256), g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#080707'); gr.addColorStop(0.55, '#16120f'); gr.addColorStop(1, '#16120f');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  return aTextura(cv, true, false);
}

// ---------- Materiales y formas de las piezas sencillas ----------
function uvCaja(geo, escala) { // proyección en caja: la textura tiene el mismo tamaño real en todas las caras
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [p.getX(i), p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv.setXY(i, u / escala, v / escala);
  }
  return geo;
}
const fisico = (o) => new THREE.MeshPhysicalMaterial(o);
const ESPECIES = [[/nogal/i, [150, 104, 72]], [/roble/i, [205, 165, 115]], [/cerezo|caoba/i, [190, 120, 85]], [/teca|iroko/i, [190, 140, 90]], [/pino|palet/i, [238, 208, 152]], [/haya|contrachapado|abedul/i, [228, 200, 158]]]; // tono claro de cada madera (RGB)
function material(p) {
  const base = { color: p.color }, [a, b, c] = p.medidas;
  switch (p.material) {
    case 'metal': return fisico({ ...base, metalness: 1, roughness: 1, roughnessMap: cepillado(p.forma !== 'cilindro'), envMapIntensity: 0.8 });
    case 'madera': {
      if (/mdf|aglomerado|dm\b/i.test(p.nombre)) return fisico({ ...base, color: '#b8946a', roughness: 0.85, map: moteado() });
      if (/melamina|lacad/i.test(p.nombre)) return fisico({ ...base, roughness: 0.35, clearcoat: 0.3, clearcoatRoughness: 0.4 });
      const cara = fisico({ ...base, color: '#ffffff', ...madera(), roughness: 1, sheen: 0.2, sheenRoughness: 0.8, sheenColor: '#ffe3bf', clearcoat: 0.22, clearcoatRoughness: 0.5 }); // barniz satinado
      const especie = ESPECIES.find(([re]) => re.test(p.nombre))?.[1];
      if (especie) cara.color.setRGB(...especie.map((v, i) => Math.min(1, v / [228, 200, 158][i])), THREE.SRGBColorSpace); // tono de la especie sobre la veta
      else cara.color.set(p.color).lerp(C.blanco, 0.85); // sin especie, el color de la IA solo tiñe un poco la veta real
      if (p.forma !== 'caja' || b > 0.25 * Math.min(a, c)) return cara;
      const canto = fisico({ ...base, color: '#ffffff', ...contrachapado(), roughness: 0.8 });
      return [canto, canto, cara, cara, canto, canto]; // tablero: cantos con sus capas
    }
    case 'piedra': return fisico({ ...base, roughness: 0.92, map: moteado() });
    case 'vidrio': return fisico({ ...base, roughness: 0.04, transmission: 0.95, thickness: 0.6, ior: 1.5 });
    case 'agua': return fisico({ ...base, roughness: 0.06, transmission: 0.75, thickness: 2, ior: 1.33 });
    case 'goma': return fisico({ ...base, roughness: 0.75, sheen: 0.3, sheenRoughness: 0.6 });
    case 'tela': return fisico({ ...base, roughness: 1, sheen: 0.8, sheenRoughness: 0.5, sheenColor: base.color });
    case 'electronica': return fisico({ ...base, roughness: 0.35, metalness: 0.1, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    default: return fisico({ ...base, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  }
}
function geometria(p) {
  const [a, b, c] = p.medidas;
  switch (p.forma) {
    case 'cilindro': return new THREE.CylinderGeometry(a, c ?? a, b, 64);
    case 'cono': return new THREE.ConeGeometry(a, b, 64);
    case 'esfera': return new THREE.SphereGeometry(a, 48, 32);
    case 'toro': return new THREE.TorusGeometry(a, b, 24, 80).rotateX(Math.PI / 2);
    case 'capsula': return new THREE.CapsuleGeometry(a, Math.max(0, b - 2 * a), 12, 32);
    default: return uvCaja(new RoundedBoxGeometry(a, b, c, 4, Math.min(a, b, c, 4) * 0.08), 20);
  }
}

// ---------- Cables: extremos, conectores y recorrido ----------
// largo: lo que ocupa el conector detrás de la punta; salida: tramo recto del cable al salir; abajo: entra en vertical si el punto no dice dirección
const EXTREMO = {
  ninguno: { largo: 0, salida: 0 }, dupont: { largo: 1.46, salida: 0.6, abajo: true }, pata: { largo: 0.1, salida: 0.14, abajo: true },
  microusb: { largo: 2.3, salida: 1.1 }, usbc: { largo: 2.4, salida: 1.1 }, soldadura: { largo: 0.25, salida: 0.15 }, borne: { largo: 0.05, salida: 0.5 },
};
const cilZ = (r1, r2, l, n = 16) => new THREE.CylinderGeometry(r1, r2, l, n).rotateX(-Math.PI / 2); // eje en z; r1 hacia -z
function conector(tipo, m) { // punta en el origen; lo que entra en el enchufe va hacia +z y el cable sale hacia -z
  const g = new THREE.Group(), pon = (geo, mat, z) => { const o = new THREE.Mesh(geo, mat); o.position.z = z; o.castShadow = o.receiveShadow = true; g.add(o); };
  if (tipo === 'dupont') { pon(new RoundedBoxGeometry(0.254, 0.254, 1.4, 2, 0.03), m.carcasa, -0.76); pon(new THREE.BoxGeometry(0.064, 0.064, 0.7), m.oro, 0.29); }
  if (tipo === 'pata') pon(cilZ(0.032, 0.032, 0.45, 10), m.estano, 0.125);
  if (tipo === 'borne') pon(cilZ(0.04, 0.04, 0.7, 10), m.estano, 0.3);
  if (tipo === 'soldadura') { pon(new THREE.SphereGeometry(0.13, 20, 12).scale(1.2, 0.55, 1.5), m.estano, -0.02); pon(cilZ(0.035, 0.035, 0.25, 10), m.cobre, -0.12); }
  if (tipo === 'microusb') { pon(new THREE.BoxGeometry(0.69, 0.18, 0.62), m.niquel, 0.3); pon(new RoundedBoxGeometry(1.05, 0.62, 1.5, 3, 0.14), m.bota, -0.76); pon(cilZ(0.17, 0.24, 0.8, 24), m.bota, -1.9); }
  if (tipo === 'usbc') {
    const s = new THREE.Shape(), w = 0.415 - 0.125;
    s.moveTo(-w, -0.125); s.lineTo(w, -0.125); s.absarc(w, 0, 0.125, -Math.PI / 2, Math.PI / 2); s.lineTo(-w, 0.125); s.absarc(-w, 0, 0.125, Math.PI / 2, Math.PI * 1.5);
    pon(new THREE.ExtrudeGeometry(s, { depth: 0.66, bevelEnabled: false, curveSegments: 12 }), m.niquel, 0);
    pon(new RoundedBoxGeometry(1.2, 0.66, 1.6, 3, 0.18), m.bota, -0.82); pon(cilZ(0.17, 0.25, 0.8, 24), m.bota, -2);
  }
  return g;
}
function levantar(tramo, cajas, r, libres) { // sube el cable por encima de las piezas que cruza, con rampas suaves
  const guia = new THREE.CatmullRomCurve3(tramo, false, 'centripetal'); // el cable es flexible: curva suave entre sus puntos
  const pts = guia.getSpacedPoints(Math.max(2, Math.ceil(guia.getLength() / 0.35)));
  const s = pts.map((p, i) => (i ? p.distanceTo(pts[i - 1]) : 0));
  s.forEach((v, i) => { if (i) s[i] += s[i - 1]; });
  const req = pts.map((p) => {
    let h = -Infinity;
    for (const { caja: b, pz } of cajas) {
      if (p.x < b.min.x - r || p.x > b.max.x + r || p.z < b.min.z - r || p.z > b.max.z + r || p.y < b.min.y - r || p.y > b.max.y + r + 0.04) continue;
      if (b.max.y - p.y > 2.5 || libres(pz, p)) continue; // las piezas altas se rodean, no se saltan; junto a sus extremos el cable puede entrar
      h = Math.max(h, b.max.y + r + 0.05);
    }
    return h;
  });
  if (!req.some(Number.isFinite)) return pts;
  const minimo = pts.map((p, i) => Math.max(0, req[i] - p.y));
  let dy = s.map((si, i) => Math.max(0, Math.max(...req.map((h, j) => h - 1.1 * Math.abs(si - s[j]))) - pts[i].y));
  for (let k = 0; k < 14; k++) dy = dy.map((v, i) => (i === 0 || i === dy.length - 1 ? 0 : Math.max(minimo[i], (dy[i - 1] + 2 * v + dy[i + 1]) / 4)));
  pts.forEach((p, i) => { p.y += dy[i]; });
  return pts;
}

// Asentado físico del cable (Verlet con restricciones de posición, la técnica de los cables de los motores de juego):
// longitud fija, rigidez a la flexión, gravedad, choques con las piezas y con los cables ya colocados, y rozamiento al apoyarse.
// peso: gravedad relativa a su rigidez; rigidez: cuánto se resiste a doblarse (a estas escalas un cable aguanta su forma mucho más que su peso)
const CABLE = { dupont: { peso: 0.012, rigidez: 0.8 }, usb: { peso: 0.3, rigidez: 0.5 }, hilo: { peso: 0.05, rigidez: 0.7 } };
function asentar(nodos, cajas, r, libres, suelo, otros, { peso, rigidez }) {
  const n = nodos.length, P = nodos.map((x) => x.p), prev = P.map((p) => p.clone()), fijo = nodos.map((x) => x.fijo);
  const largo = P.map((p, i) => (i ? p.distanceTo(P[i - 1]) : 0)), m = new V3();
  const zona = new THREE.Box3().setFromPoints(P).expandByScalar(4), cerca = cajas.filter(({ caja }) => caja.intersectsBox(zona));
  const g = (peso * 981) / 3600, d = new V3();
  const separar = (i, j, L, k) => {
    d.subVectors(P[j], P[i]); const l = d.length() || 1e-6, w = (fijo[i] ? 0 : 1) + (fijo[j] ? 0 : 1);
    if (!w) return;
    d.multiplyScalar(((l - L) / l / w) * k);
    if (!fijo[i]) P[i].add(d); if (!fijo[j]) P[j].sub(d);
  };
  for (let paso = 0; paso < 220; paso++) {
    for (let i = 0; i < n; i++) if (!fijo[i]) { d.subVectors(P[i], prev[i]).multiplyScalar(0.94); prev[i].copy(P[i]); P[i].add(d); P[i].y -= g; }
    for (let it = 0; it < 22; it++) {
      for (let i = 1; i < n; i++) separar(i - 1, i, largo[i], 1);
      for (let i = 1; i < n - 1; i++) if (!fijo[i]) P[i].lerp(m.addVectors(P[i - 1], P[i + 1]).multiplyScalar(0.5), rigidez); // rigidez a la flexión: curvas amplias, sin pliegues
    }
    for (let i = 0; i < n; i++) {
      if (fijo[i]) continue;
      const p = P[i];
      let apoya = p.y < suelo + r && ((p.y = suelo + r), true);
      for (const { caja: b, pz } of cerca) {
        if (p.x < b.min.x - r || p.x > b.max.x + r || p.y < b.min.y - r || p.y > b.max.y + r || p.z < b.min.z - r || p.z > b.max.z + r || libres(pz, p)) continue;
        const salidas = [[b.max.y + r - p.y, 'y', b.max.y + r], [p.x - b.min.x + r, 'x', b.min.x - r], [b.max.x + r - p.x, 'x', b.max.x + r], [p.z - b.min.z + r, 'z', b.min.z - r], [b.max.z + r - p.z, 'z', b.max.z + r]];
        const [, eje, valor] = salidas.reduce((a, c) => (c[0] < a[0] ? c : a));
        p[eje] = valor; apoya = true;
      }
      for (const q of otros(p)) { // no atraviesa los cables que ya están
        d.subVectors(p, q.p); const l = d.length(), min = r + q.r;
        if (l < min && l > 1e-6) { p.addScaledVector(d, (min - l) / l); apoya = true; }
      }
      if (apoya) prev[i].lerp(p, 0.8); // rozamiento: lo que se apoya apenas resbala
    }
  }
}

// ---------- Partículas (chispas y calor con brillo, humo y gotas opacos) ----------
function sistemaParticulas(n, mapa, aditivo) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3).fill(-1e6), tinte = new Float32Array(n * 3), tam = new Float32Array(n), alfa = new Float32Array(n);
  for (const [k, v, d] of [['position', pos, 3], ['tinte', tinte, 3], ['tam', tam, 1], ['alfa', alfa, 1]]) geo.setAttribute(k, new THREE.BufferAttribute(v, d));
  const mat = new THREE.ShaderMaterial({
    uniforms: { mapa: { value: mapa }, escala: { value: 500 } }, transparent: true, depthWrite: false, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: 'attribute vec3 tinte; attribute float tam, alfa; uniform float escala; varying vec3 vT; varying float vA; void main(){ vT = tinte; vA = alfa; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = tam * escala / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D mapa; varying vec3 vT; varying float vA; void main(){ float a = texture2D(mapa, gl_PointCoord).a * vA; if (a < 0.004) discard; gl_FragColor = vec4(vT, a); }',
  });
  const puntos = new THREE.Points(geo, mat);
  puntos.frustumCulled = false;
  const vel = new Float32Array(n * 3), vida = new Float32Array(n), total = new Float32Array(n), grav = new Float32Array(n), t0 = new Float32Array(n), crece = new Float32Array(n), a0 = new Float32Array(n);
  let cursor = 0;
  return {
    puntos, mat,
    emitir(p, v, c, seg, { g = 0, tam: t = 0.3, crece: cr = 0, alfa: a = 1 } = {}) {
      const i = cursor++ % n;
      pos.set([p.x, p.y, p.z], i * 3); vel.set([v.x, v.y, v.z], i * 3); tinte.set([c.r, c.g, c.b], i * 3);
      vida[i] = total[i] = seg; grav[i] = g; t0[i] = t; crece[i] = cr; a0[i] = a;
    },
    paso(dt, suelo) {
      for (let i = 0; i < n; i++) {
        if (vida[i] <= 0) continue;
        vida[i] -= dt;
        vel[i * 3 + 1] -= 981 * grav[i] * dt;
        if (!grav[i]) { vel[i * 3] += rnd() * 3 * dt; vel[i * 3 + 2] += rnd() * 3 * dt; } // el humo se ondula
        for (let a = 0; a < 3; a++) pos[i * 3 + a] += vel[i * 3 + a] * dt;
        const k = vida[i] / total[i];
        tam[i] = t0[i] * (1 + crece[i] * (1 - k)); alfa[i] = a0[i] * Math.min(1, k * 1.6) * Math.min(1, (1 - k) * 8);
        if (vida[i] <= 0 || pos[i * 3 + 1] < suelo) { vida[i] = 0; pos[i * 3 + 1] = -1e6; }
      }
      for (const k of ['position', 'tam', 'alfa', 'tinte']) geo.attributes[k].needsUpdate = true;
    },
    limpiar() { vida.fill(0); for (let i = 0; i < n; i++) pos[i * 3 + 1] = -1e6; geo.attributes.position.needsUpdate = true; },
  };
}

function etiqueta(clase) {
  const el = document.createElement('div');
  el.className = `etq ${clase}`;
  const o = new CSS2DObject(el);
  o.visible = false;
  return o;
}
const rotular = (o, titulo, dato = '') => {
  o.element.replaceChildren(Object.assign(document.createElement('b'), { textContent: titulo }), ...(dato ? [Object.assign(document.createElement('span'), { textContent: dato })] : []));
};

/** Crea el simulador dentro de `contenedor`. Lanza un error si el navegador no tiene WebGL 2. */
export async function crearVisor(contenedor, modelo, { alPulsarPieza } = {}) {
  const [cat, reales] = await Promise.all([
    leerCatalogo(),
    Promise.all([...new Set(modelo.piezas.map((p) => p.modelo).filter((n) => n && !GENERICAS[n]))].map(async (n) => [n, await cargarModelo(n)])).then(Object.fromEntries),
  ]);
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // con shadow.radius da sombras suaves
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  contenedor.append(renderer.domElement);
  const capa = new CSS2DRenderer();
  capa.domElement.className = 'capa-etiquetas';
  contenedor.append(capa.domElement);
  RectAreaLightUniformsLib.init();

  const escena = new THREE.Scene();
  escena.background = fondo();
  escena.fog = new THREE.Fog('#16120f', 1, 2); // la mesa se pierde en la penumbra del estudio; la distancia sigue a la cámara
  const pmrem = new THREE.PMREMGenerator(renderer);
  escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  escena.environmentIntensity = 0.6;
  const raiz = new THREE.Group();
  escena.add(raiz);

  // Piezas sólidas: primero, en su orden, para que las que se anclan encuentren a la otra ya colocada
  const piezas = modelo.piezas.map((p) => ({ p, pulsos: [], anim: undefined }));
  const porId = new Map(piezas.map((pz) => [pz.p.id, pz]));
  const anclaDe = (ref) => { // "pieza:ancla" -> punto y dirección en el mundo
    const [id, n] = ref.split(':'), pz = porId.get(id), a = pz?.mesh && cat[pz.p.modelo]?.anclas?.[n];
    if (!a) return null;
    pz.mesh.updateMatrixWorld(true);
    return { pos: new V3(a[0], a[1], a[2]).applyMatrix4(pz.mesh.matrixWorld), dir: new V3(a[3], a[4], a[5]).transformDirection(pz.mesh.matrixWorld), pz };
  };
  for (const pz of piezas) {
    const { p } = pz;
    if (p.forma === 'tubo') continue;
    const real = p.modelo && (reales[p.modelo] ?? generica(p));
    let mesh, mats;
    if (real) { // componente real: materiales propios para poder resaltarlo o hacerlo transparente
      mesh = real.clone(true); mats = [];
      const colores = bandas(p.nombre);
      mesh.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); const b = colores && /^banda(\d)$/.exec(o.material.name); if (b) o.material.color.set(colores[b[1] - 1]); o.material.envMapIntensity = o.material.metalness > 0.5 ? 1 : 0.6; if (o.material.metalness > 0.5) o.material.roughness = Math.max(o.material.roughness, 0.42); mats.push(o.material); o.castShadow = o.receiveShadow = true; } });
    } else {
      const m = material(p);
      mats = [...new Set([m].flat())];
      mesh = new THREE.Mesh(geometria(p), m);
      mesh.castShadow = mesh.receiveShadow = true;
    }
    mesh.rotation.set(...p.rot.map(THREE.MathUtils.degToRad));
    mesh.position.fromArray(p.pos);
    const propia = p.anclar && cat[p.modelo]?.anclas?.[p.anclar[0]], destino = propia && anclaDe(p.anclar[1]);
    if (destino) mesh.position.copy(destino.pos).sub(new V3(...propia.slice(0, 3)).applyQuaternion(mesh.quaternion));
    raiz.add(mesh);
    Object.assign(pz, { mesh, mats, compuesto: !!real });
  }
  raiz.updateMatrixWorld(true);
  const cajas = piezas.filter((pz) => pz.mesh).map((pz) => ({ pz, caja: new THREE.Box3().setFromObject(pz.mesh) }));
  const suelo = Math.min(0, ...cajas.map(({ caja }) => caja.min.y)), cablesPuestos = [];

  // Cables: resuelven sus anclas, ponen sus conectores, rodean o saltan las piezas y quedan listos para "tenderse"
  for (const pz of piezas) {
    const { p } = pz;
    if (p.forma !== 'tubo') continue;
    const r = p.medidas[0], puntos = p.ruta.map((v) => (Array.isArray(v) ? { pos: new V3(...v) } : anclaDe(v))).filter(Boolean);
    if (puntos.length < 2) { p.forma = 'cilindro'; continue; }
    const extremo = (k) => {
      const yo = k ? puntos.at(-1) : puntos[0], vecino = k ? puntos.at(-2) : puntos[1], e = EXTREMO[p.extremos?.[k] ?? 'ninguno'];
      const d = yo.dir?.clone() ?? (e.abajo ? new V3(0, -1, 0) : yo.pos.clone().sub(vecino.pos).normalize());
      const B = yo.pos.clone().addScaledVector(d, -e.largo);
      return { T: yo.pos, d, B, S: B.clone().addScaledVector(d, -e.salida), tipo: p.extremos?.[k] ?? 'ninguno' };
    };
    const a = extremo(0), b = extremo(1);
    let medio = puntos.slice(1, -1).map((x) => x.pos.clone());
    if (!medio.length && a.tipo === 'dupont' && b.tipo === 'dupont') { // puente sin ruta: arco de un cable de kit (10, 15 o 20 cm)
      const recto = a.S.distanceTo(b.S), salidas = a.B.distanceTo(a.S) + b.B.distanceTo(b.S);
      const largo = [7, 12, 17, 27].find((l) => l >= recto * 1.25 + salidas) ?? recto * 1.25 + salidas; // cm de cable entre las dos carcasas
      const arco = (h) => { // Bézier que sale en vertical de las dos carcasas: arco redondo, sin codos
        const lado = new V3(b.S.z - a.S.z, 0, a.S.x - b.S.x).normalize().multiplyScalar(h * (azar(p.id) - 0.5) * 0.6); // ningún cable real queda perfecto: se ladea un poco
        const c = new THREE.CubicBezierCurve3(a.S, a.S.clone().setY(a.S.y + h).add(lado), b.S.clone().setY(b.S.y + h).add(lado), b.S);
        return [0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88].map((t) => c.getPoint(t));
      };
      let lo = 0, hi = largo;
      for (let k = 0; k < 24; k++) { const h = (lo + hi) / 2; (new THREE.CatmullRomCurve3([a.S, ...arco(h), b.S], false, 'centripetal').getLength() + salidas < largo ? (lo = h) : (hi = h)); }
      medio = arco(lo);
    }
    const dueños = new Set(puntos.map((x) => x.pz).filter(Boolean));
    cajas.forEach(({ pz: o, caja }) => { if (caja.containsPoint(a.T) || caja.containsPoint(b.T)) dueños.add(o); });
    const libres = (o, q) => dueños.has(o) && Math.min(q.distanceTo(a.T), q.distanceTo(b.T)) < 0.8;
    const tramo = levantar([a.S, ...medio, b.S], cajas, r, libres);
    const nodos = [{ p: a.B, fijo: true }, ...tramo.map((q, i) => ({ p: q, fijo: !i || i === tramo.length - 1 })), { p: b.B, fijo: true }].filter((x, i, l) => !i || x.p.distanceTo(l[i - 1].p) > 1e-3);
    const rigido = (a.tipo === 'pata' && b.tipo === 'pata') || medio.length > 3; // puentes de hilo rígido y cables guiados con bridas mantienen su forma
    const clase = a.tipo === 'dupont' || b.tipo === 'dupont' ? 'dupont' : r >= 0.15 || /usb/.test(a.tipo + b.tipo) ? 'usb' : 'hilo';
    if (!rigido) asentar(nodos, cajas, r, libres, suelo, (q) => cablesPuestos.filter((o) => Math.abs(o.p.x - q.x) < 0.4 && Math.abs(o.p.z - q.z) < 0.4 && Math.abs(o.p.y - q.y) < 0.4 && q.distanceTo(a.T) > 0.8 && q.distanceTo(b.T) > 0.8), CABLE[clase]);
    const camino = nodos.map((x) => x.p);
    camino.forEach((q) => cablesPuestos.push({ p: q, r }));
    const curva = new THREE.CatmullRomCurve3(camino, false, 'centripetal');
    const centro = new THREE.Box3().setFromPoints(camino).getCenter(new V3());
    const aislante = ['goma', 'plastico', 'tela'].includes(p.material)
      ? fisico({ color: p.color, roughness: r >= 0.15 ? 0.58 : 0.42, clearcoat: r >= 0.15 ? 0.05 : 0.3, clearcoatRoughness: 0.35 })
      : material(p);
    const tubo = new THREE.Mesh(new THREE.TubeGeometry(curva, Math.min(900, Math.ceil(curva.getLength() / 0.05)), r, 12, false).translate(-centro.x, -centro.y, -centro.z), aislante);
    tubo.castShadow = tubo.receiveShadow = true;
    const m = {
      carcasa: fisico({ color: '#151515', roughness: 0.45 }), oro: fisico({ color: '#d8b25e', metalness: 1, roughness: 0.25 }), estano: fisico({ color: '#d4d6d8', metalness: 1, roughness: 0.22 }),
      cobre: fisico({ color: '#c8794a', metalness: 1, roughness: 0.3 }), niquel: fisico({ color: '#c9cbcd', metalness: 1, roughness: 0.28 }), bota: fisico({ color: '#141414', roughness: 0.62, sheen: 0.3 }),
    };
    const grupo = new THREE.Group();
    grupo.position.copy(centro);
    const conectores = [a, b].map((e) => {
      const c = conector(e.tipo, m);
      c.position.copy(e.T).sub(centro);
      grupo.add(c); // lookAt necesita la posición en el mundo: primero dentro del grupo
      if (Math.abs(e.d.y) > 0.99) c.up.set(0, 0, 1);
      c.lookAt(e.T.clone().add(e.d));
      Object.assign(c.userData, { p0: c.position.clone(), q0: c.quaternion.clone(), d: e.d, largo: EXTREMO[e.tipo].largo });
      return c;
    });
    grupo.add(tubo);
    raiz.add(grupo);
    const usados = new Set(); conectores.forEach((c) => c.traverse((o) => o.isMesh && usados.add(o.material)));
    Object.assign(pz, { mesh: grupo, mats: [aislante, ...usados], compuesto: true, cable: { tubo, conectores, total: tubo.geometry.index.count, curva, centro }, camino: [a.T, ...curva.getSpacedPoints(Math.ceil(curva.getLength() / 0.2)), b.T], r });
  }

  // Etiquetas, emisores (LED que dan la luz) y pilotos (LED de "encendido")
  const vivas = piezas.filter((pz) => pz.mesh);
  for (const pz of vivas) {
    const caja = new THREE.Box3().setFromObject(pz.mesh);
    pz.etq = etiqueta('pieza');
    rotular(pz.etq, pz.p.nombre);
    pz.etq.position.set(0, caja.max.y - pz.mesh.position.y, 0);
    pz.mesh.add(pz.etq);
    const emisores = pz.mats.filter((m) => m.name === 'emisor');
    pz.emisores = emisores.length ? emisores : pz.mats;
    pz.pilotos = pz.mats.filter((m) => m.name === 'piloto');
    pz.mesh.userData.pz = pz;
  }
  const opacidad = (pz, o) => {
    if (pz.o === o) return;
    for (const m of pz.mats) Object.assign(m, { opacity: o, transparent: o < 1, depthWrite: o >= 1, needsUpdate: true });
    pz.o = o;
  };
  vivas.forEach((pz) => opacidad(pz, pz.p.opacidad));
  const atenuar = (pz, si) => { // lo que no importa ahora se queda en penumbra (opaco: sin transparencias que lo enturbien)
    if (pz.at === si) return;
    for (const m of pz.mats) { m.userData.c0 ??= m.color.clone(); m.color.copy(m.userData.c0); if (si) m.color.multiplyScalar(0.2); }
    pz.at = si;
  };

  raiz.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(raiz);
  const centro = caja.getCenter(new V3()), tam = caja.getSize(new V3());
  const radio = Math.max(tam.length() / 2, 2);
  const distExpl = radio * 0.6;
  for (const pz of vivas) {
    const d = pz.mesh.position.clone().sub(centro);
    if (d.lengthSq() < 1e-6) d.set(0, 1, 0);
    d.normalize(); d.y = Math.max(d.y, 0) + 0.25;
    pz.dirExpl = d.normalize();
  }

  // Movimientos; los "pulso" son luces: además de brillar, iluminan de verdad lo que tienen delante
  const movs = modelo.movimientos.map((datos) => {
    const pivote = new THREE.Group();
    pivote.position.fromArray(datos.centro);
    raiz.add(pivote);
    const pzs = datos.piezas.map((id) => porId.get(id)).filter((pz) => pz?.mesh);
    const m = { ...datos, pivote, pzs, ejeV: new V3(...datos.eje).normalize(), centroV: new V3(...datos.centro), fase: 0, factor: 1, brillo: 0 };
    for (const pz of pzs) {
      if (m.tipo === 'pulso') pz.pulsos.push(m); // el mismo objeto que se anima: su brillo llega a la pieza
      else if (pz.mesh.parent === raiz) pivote.attach(pz.mesh);
    }
    let luz = null;
    if (m.tipo === 'pulso' && pzs.length) {
      const b = new THREE.Box3(); pzs.forEach((pz) => b.expandByObject(pz.mesh));
      const s = b.getSize(new V3()), c = b.getCenter(new V3()), color = pzs[0].emisores[0]?.color ?? C.blanco, abajo = c.y > centro.y;
      luz = new THREE.RectAreaLight(color, 0, Math.max(s.x, 0.5), Math.max(s.z, 0.5));
      luz.position.set(c.x, abajo ? b.min.y - 0.05 : b.max.y + 0.05, c.z);
      luz.lookAt(c.x, abajo ? -1e3 : 1e3, c.z);
      escena.add(luz);
    }
    return Object.assign(m, { luz });
  });
  for (const pz of vivas) { pz.padre = pz.mesh.parent; pz.base = pz.mesh.position.clone(); pz.qBase = pz.mesh.quaternion.clone(); }

  // Acciones: cada pieza de un paso es una acción ("pincha esto aquí"), con los agujeros exactos donde entra
  const esRejilla = (pz) => Object.keys(cat[pz?.p.modelo]?.anclas ?? {}).length > 100; // protoboard o similar: sus anclas son agujeros
  const nombreAgujero = (n) => { const m = /^(sup|inf)([+-])(\d+)$/.exec(n); return m ? `el raíl ${m[2] === '+' ? '+' : '−'} de ${m[1] === 'sup' ? 'atrás' : 'delante'} (${m[3]})` : n; };
  const huecos = (pz) => Object.entries(cat[pz.p.modelo].anclas).map(([n, a]) => ({ n, pos: new V3(a[0], a[1], a[2]).applyMatrix4(pz.mesh.matrixWorld) }));
  raiz.updateMatrixWorld(true);
  for (const pz of vivas) {
    pz.agujeros = [];
    if (pz.cable) { // extremos que entran en una rejilla
      for (const ref of [pz.p.ruta[0], pz.p.ruta.at(-1)]) {
        const [id, n] = typeof ref === 'string' ? ref.split(':') : [];
        const o = porId.get(id);
        const ancla = n?.replace(/_\d+$/, ''), cual = ancla === 'usb' ? 'el conector USB' : /^(VBUS|GND)$/.test(ancla) ? `el borne ${ancla}` : /^[+-]$/.test(ancla) ? `la almohadilla ${ancla === '-' ? '−' : '+'}` : `el pin ${ancla}`;
        pz.agujeros.push(esRejilla(o) ? { agujero: n, pos: huecos(o).find((h) => h.n === n)?.pos } : { lugar: o ? `${cual} (${o.p.nombre})` : null });
      }
      continue;
    }
    const destino = porId.get(pz.p.anclar?.[1].split(':')[0]);
    if (!esRejilla(destino)) continue;
    const hs = huecos(destino), vistos = new Map();
    for (const [pin, a] of Object.entries(cat[pz.p.modelo].anclas)) {
      const w = new V3(a[0], a[1], a[2]).applyMatrix4(pz.mesh.matrixWorld), h = hs.find((x) => x.pos.distanceTo(w) < 0.06);
      if (h && !vistos.has(h.n)) vistos.set(h.n, { pin, agujero: h.n, pos: h.pos });
    }
    pz.agujeros = [...vistos.values()];
  }
  const textoAccion = (pz) => {
    const { p } = pz, ag = pz.agujeros;
    if (pz.cable) {
      const [a, b] = ag.map((x) => (x.agujero ? nombreAgujero(x.agujero) : x.lugar));
      return a && b ? `${p.nombre}: de ${a} a ${b}`.replace(/\bde el\b/g, 'del').replace(/\ba el\b/g, 'al') : `${p.nombre}: como en el 3D`;
    }
    if (!ag.length) return p.nombre;
    if (ag.length === 2 && ag.every((x) => /^\d$/.test(x.pin))) return `${p.nombre}: de ${ag[0].agujero} a ${ag[1].agujero}`;
    if (ag.length <= 4) return `${p.nombre}: ${enLista(ag.map((x) => `${x.pin} en ${x.agujero}`))}`;
    const filas = [...new Set(ag.map((x) => x.agujero.replace(/\d+$/, '')))], cols = ag.map((x) => +x.agujero.replace(/^\D+/, ''));
    return `${p.nombre}: el pin ${p.anclar[0]} en ${p.anclar[1].split(':')[1]}; ocupa las filas ${enLista(filas)}, columnas ${Math.min(...cols)} a ${Math.max(...cols)}`;
  };
  const secuencia = (n) => vivas.filter((pz) => pz.p.paso === n).sort((a, b) => !!a.cable - !!b.cable);

  // Mesa de trabajo: tablero de madera oscura y, bajo el proyecto, un tapete de corte de verdad
  const ladoMesa = radio * 16, veta = Object.fromEntries(Object.entries(madera()).map(([k, t]) => { const c = t.clone(); c.repeat.setScalar(ladoMesa / 45); c.needsUpdate = true; return [k, c]; }));
  const mesa = new THREE.Mesh(new THREE.PlaneGeometry(ladoMesa, ladoMesa).rotateX(-Math.PI / 2), fisico({ ...veta, color: '#7a5a40', roughness: 1, envMapIntensity: 0.35 }));
  mesa.position.set(centro.x, suelo - 0.16, centro.z);
  const anchoT = Math.max(60, Math.ceil(tam.x * 1.35)), fondoT = Math.max(45, Math.ceil(tam.z * 1.6));
  const tapete = new THREE.Mesh(new RoundedBoxGeometry(anchoT, 0.15, fondoT, 2, 0.06), fisico({ color: '#ffffff', map: texturaTapete(anchoT, fondoT), roughness: 0.82, envMapIntensity: 0.3 }));
  tapete.position.set(centro.x, suelo - 0.085, centro.z);
  mesa.receiveShadow = tapete.receiveShadow = true;
  escena.add(mesa, tapete);

  // Luz de estudio: principal con sombras suaves y contraluz cálido
  const sol = new THREE.DirectionalLight('#fff4e6', 2.3);
  sol.position.copy(centro).add(new V3(0.6, 1.6, 0.9).multiplyScalar(radio * 2));
  sol.target.position.copy(centro);
  sol.castShadow = true;
  sol.shadow.mapSize.set(4096, 4096);
  Object.assign(sol.shadow.camera, { left: -radio * 1.15, right: radio * 1.15, top: radio * 1.15, bottom: -radio * 1.15, near: radio * 0.5, far: radio * 6 });
  sol.shadow.bias = -0.0002; sol.shadow.normalBias = radio * 0.0015; sol.shadow.radius = 5; sol.shadow.blurSamples = 16;
  escena.add(new THREE.HemisphereLight('#dfe7ff', '#3b2a1c', 0.35)); // relleno: cielo frío, rebote cálido de la mesa
  const contra = new THREE.DirectionalLight('#ffd98a', 0.8);
  contra.position.copy(centro).add(new V3(-1, 0.8, -1.2).multiplyScalar(radio * 2));
  const destello = new THREE.PointLight('#d6e6ff', 0, radio * 0.9, 1.6); // chispazo de un cortocircuito
  escena.add(sol, sol.target, contra, destello);

  const camara = new THREE.PerspectiveCamera(36, 1, radio / 100, radio * 100);
  const controles = new OrbitControls(camara, renderer.domElement);
  // Sin mover la cámara a mano: tres cámaras fijas que siguen lo que toca hacer (más claro para quien empieza)
  Object.assign(controles, { enableDamping: true, enableRotate: false, enableZoom: false, enablePan: false, autoRotate: false });
  const DIRS = { lado: new V3(0.28, 0.95, 1).normalize(), arriba: new V3(0, 1, 0.02).normalize(), cerca: new V3(0.45, 0.75, 1).normalize(), todo: new V3(0.9, 0.7, 1.25).normalize() };
  const electronica = modelo.piezas.some((p) => p.modelo && cat[p.modelo]); // con protoboard y pines, mirar desde arriba casa los agujeros
  const VISTAS = electronica ? [['lado', 'Tu lado'], ['arriba', 'Desde arriba'], ['cerca', 'De cerca']] : [['lado', 'Tu lado'], ['todo', 'Entero'], ['cerca', 'De cerca']];
  let vistaNombre = 'lado', foco = null, dirVista = DIRS.lado; // foco: lo que enseña la pieza o el paso actual
  const vista = (c, r) => {
    const dist = (r / Math.sin(THREE.MathUtils.degToRad(camara.fov / 2))) * 0.9;
    const dir = dirVista ?? (camara.position.lengthSq() ? camara.position.clone().sub(controles.target).normalize() : new V3(0.9, 0.7, 1.25).normalize());
    return { p: c.clone().addScaledVector(dir, dist), t: c.clone() };
  };
  let vuelo = null;
  const volar = (c, r) => { // vuela en arco alrededor del objetivo, sin atravesar el modelo
    const v = vista(c, r), s0 = new THREE.Spherical().setFromVector3(camara.position.clone().sub(controles.target)), s1 = new THREE.Spherical().setFromVector3(v.p.clone().sub(v.t));
    vuelo = { s0, s1, giro: Math.atan2(Math.sin(s1.theta - s0.theta), Math.cos(s1.theta - s0.theta)), t0: controles.target.clone(), t1: v.t, k: reducido ? 1 : 0 };
  };
  const encuadrar = () => volar(centro, radio);
  const aplicarVista = () => {
    dirVista = DIRS[vistaNombre];
    if (vistaNombre === 'todo' || !foco) return encuadrar();
    volar(foco.c, vistaNombre === 'cerca' ? Math.max(foco.r * 0.45, radio * 0.05) : foco.r);
  };
  Object.assign(camara.position, vista(centro, radio).p); controles.target.copy(centro); controles.update();

  // Circuitos: brillo alrededor del cable, chispas que circulan (se ven a través de las carcasas) y su etiqueta
  const punto = sprite('punto');
  const flujos = modelo.flujos.map((f, i) => {
    let pts = f.ruta.map((v) => new V3(...v)), grosor = radio * 0.004;
    const tramos = f.sigue.map((id) => porId.get(id)).filter((pz) => pz?.camino);
    if (tramos.length) {
      pts = [];
      tramos.forEach((pz, k) => {
        let q = pz.camino;
        const ref = pts.at(-1) ?? tramos[1]?.camino.reduce((a, b) => (a.distanceTo(q[0]) < b.distanceTo(q[0]) ? a : b)); // el primero se orienta hacia el siguiente
        if (ref && (k ? ref.distanceTo(q.at(-1)) < ref.distanceTo(q[0]) : ref.distanceTo(q[0]) < ref.distanceTo(q.at(-1)))) q = [...q].reverse();
        pts.push(...q);
      });
      grosor = Math.max(...tramos.map((pz) => pz.r)) + 0.035;
    }
    if (pts.length < 2) return null;
    const curva = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const largo = curva.getLength(), color = new THREE.Color(COLOR_FLUJO[f.tipo]);
    const hilo = new THREE.Mesh(new THREE.TubeGeometry(curva, Math.min(1200, Math.max(48, Math.ceil(largo / 0.08))), grosor, 10, false), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.6), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    hilo.renderOrder = 3;
    const k = Math.round(Math.min(160, Math.max(12, largo / 0.6)));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(k * 3), 3));
    const puntos = new THREE.Points(geo, new THREE.PointsMaterial({ color: color.clone().multiplyScalar(5), size: Math.max(0.22, radio * 0.018), map: punto, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    puntos.frustumCulled = false; puntos.renderOrder = 4;
    const etq = etiqueta(`flujo ${f.tipo}`);
    rotular(etq, f.nombre || f.tipo, f.valor);
    etq.position.copy(curva.getPointAt(0.5));
    escena.add(hilo, puntos, etq);
    return { ...f, i, curva, largo, k, geo, hilo, puntos, etq, factor: 1, u: Math.random(), total: hilo.geometry.index.count };
  });
  const dato = etiqueta('dato');
  escena.add(dato);
  const marcas = new THREE.Group(), anillo = new THREE.RingGeometry(0.1, 0.17, 28).rotateX(-Math.PI / 2);
  const matAnillo = new THREE.MeshBasicMaterial({ color: '#ffc400', transparent: true, depthWrite: false });
  escena.add(marcas);
  const marcar = (pz) => { // anillos en los agujeros de la acción actual y su nombre (todos si son pocos)
    marcas.children.forEach((o) => o.children.forEach((e) => e.element?.remove()));
    marcas.clear();
    const ag = (pz?.agujeros ?? []).filter((x) => x.pos);
    const grupos = [];
    ag.forEach((x) => {
      const m = new THREE.Mesh(anillo, matAnillo);
      m.position.copy(x.pos).y += 0.012;
      m.renderOrder = 2;
      marcas.add(m);
      if (ag.length > 4 && x.agujero !== pz.p.anclar?.[1].split(':')[1]) return;
      const g = grupos.find((q) => q.at(-1).x.pos.distanceTo(x.pos) < 0.6); // agujeros contiguos: una sola etiqueta
      g ? g.push({ x, m }) : grupos.push([{ x, m }]);
    });
    for (const g of grupos) {
      const e = etiqueta('agujero');
      rotular(e, enLista(g.map(({ x }) => x.agujero.replace(/^(sup|inf)/, ''))));
      e.position.set(0, 0.25, 0); e.visible = true;
      g[Math.floor(g.length / 2)].m.add(e);
    }
  };

  // Partículas de los fallos
  const brillos = sistemaParticulas(500, punto, true), humo = sistemaParticulas(260, sprite('humo'), false);
  escena.add(brillos.puntos, humo.puntos);

  // Render: MSAA, oclusión ambiental (sombras de contacto), bloom para lo que brilla y tono neutro
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(escena, camara));
  const gtao = new GTAOPass(escena, camara, 1, 1);
  gtao.updateGtaoMaterial({ radius: Math.min(1.2, radio * 0.05), distanceExponent: 2, thickness: 1, scale: 1.1, samples: 16 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
  const ocultarAO = gtao._overrideVisibility.bind(gtao); // shortcut: usa un método interno de GTAOPass (three 0.187); revisar al actualizar three
  gtao._overrideVisibility = () => { // las piezas fantasma y los brillos de los circuitos no hacen sombra de contacto
    ocultarAO();
    escena.traverse((o) => { if (o.visible && o.isMesh && [o.material].flat().some((m) => m.transparent)) { o.visible = false; gtao._visibilityCache.push(o); } });
  };
  composer.addPass(gtao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.45, 0.35, 3.5) // umbral alto: solo brillan LED, chispas y circuitos, no los reflejos;
  composer.addPass(bloom);
  const enfoqueDof = new BokehPass(escena, camara, { focus: radio * 2, aperture: 0.00012, maxblur: 0.004 }); // desenfoque de cámara de fotos: lo lejano se difumina
  composer.addPass(enfoqueDof);
  composer.addPass(new OutputPass());

  // Estado
  let modo = 'montaje', paso = Infinity, accion = Infinity, explosion = 0, explosionObj = 0, pausa = false, seleccion = null, encima = null, fallo = null, tFallo = 0, verif = null, tEnc = 0, proximaChispa = 0;
  const reloj = new THREE.Timer(), tmp = new V3(), mano = new V3(), Z = new V3(0, 0, 1), tmpCaja = new THREE.Box3(), qTmp = new THREE.Quaternion(), colorCalor = new THREE.Color();

  const empezarCaida = (obj, extra = {}) => { raiz.attach(obj.mesh); obj.cayendo = { vy: 0, giro: new V3(rnd(), 0, rnd()).normalize(), vg: 1.8, ...extra }; };
  const caer = (obj, dt) => { // caída con rebote amortiguado
    const c = obj.cayendo;
    if (c.quieto) return;
    c.vy -= 981 * dt;
    obj.mesh.position.y += c.vy * dt;
    if (c.dir) obj.mesh.position.addScaledVector(c.dir, c.vx * dt);
    obj.mesh.rotateOnWorldAxis(c.giro, dt * c.vg);
    tmpCaja.setFromObject(obj.mesh);
    if (tmpCaja.min.y <= suelo) {
      obj.mesh.position.y -= tmpCaja.min.y - suelo;
      if (c.vy < -40) { c.vy *= -0.28; c.vx = (c.vx ?? 0) * 0.5; c.vg *= 0.4; } else c.quieto = true;
    }
  };
  const romper = (pz) => {
    pz.roto = true;
    const g = pz.mesh.geometry, s = g.boundingBox.getSize(new V3()), eje = s.x >= s.y && s.x >= s.z ? 'x' : s.y >= s.z ? 'y' : 'z';
    pz.mitades = [-1, 1].map((ladoMitad) => {
      const mat = pz.mats[0].clone();
      mat.emissive.copy(C.rojo); mat.emissiveIntensity = 0.35;
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = true;
      pz.mesh.parent.add(mesh);
      mesh.position.copy(pz.mesh.position); mesh.quaternion.copy(pz.mesh.quaternion);
      mesh.scale[eje] = 0.48;
      const ejeV = new V3(eje === 'x' ? 1 : 0, eje === 'y' ? 1 : 0, eje === 'z' ? 1 : 0);
      mesh.translateOnAxis(ejeV, (ladoMitad * s[eje]) / 4);
      const obj = { mesh };
      const dir = ejeV.clone().multiplyScalar(ladoMitad).applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));
      dir.y = 0;
      if (dir.lengthSq() < 1e-6) dir.set(ladoMitad, 0, 0);
      empezarCaida(obj, { vy: radio * 0.6, dir: dir.normalize(), vx: radio * 0.5 });
      return obj;
    });
  };
  const reparar = () => {
    for (const pz of vivas) {
      pz.mitades?.forEach((m) => { m.mesh.removeFromParent(); m.mesh.material.dispose(); });
      pz.mitades = null; pz.roto = false;
      if (pz.cayendo) { pz.padre.add(pz.mesh); pz.cayendo = null; }
      pz.mesh.position.copy(pz.base); pz.mesh.quaternion.copy(pz.qBase);
    }
    movs.forEach((m) => { m.factor = 1; });
    flujos.forEach((f) => { if (f) f.factor = 1; });
    brillos.limpiar(); humo.limpiar(); destello.intensity = 0;
  };
  const movParado = (m, afectadas) => {
    if (!fallo) return false;
    const toca = m.pzs.some((pz) => afectadas.has(pz.p.id));
    return { cortocircuito: tFallo > 0.4, atascarse: toca, romperse: toca && tFallo > 0.6, soltarse: toca && tFallo > 0.6, sobrecalentar: toca && tFallo > 3 }[fallo.efecto] ?? false;
  };
  const flujoObjetivo = (f) => {
    if (!fallo) return 1;
    const corte = fallo.efecto === 'cortocircuito' ? (tFallo > 0.4 && Math.random() < 0.85 ? 0 : 1) : fallo.efecto === 'soltarse' ? (tFallo > 0.6 ? 0 : 1) : 1;
    return { atascarse: 0.12, fuga: f.tipo === 'agua' ? Math.max(0.3, 1 - tFallo / 6) : 1, sobrecalentar: Math.max(0, 1 - tFallo / 4) }[fallo.efecto] ?? corte;
  };
  const cajaDe = (ids) => { const b = new THREE.Box3(); ids.forEach((id) => { const pz = porId.get(id); if (pz?.mesh) b.expandByObject(pz.mesh); }); return b.isEmpty() ? caja.clone() : b; };

  reloj.connect(document);
  let lento = 0, ligero = false; // si el equipo no llega a ~22 fps durante 2 s, se quitan los efectos más caros
  const bucle = (ahora) => {
    reloj.update(ahora);
    const dtReal = reloj.getDelta(), dt = Math.min(dtReal, 0.1), t = reloj.getElapsed();
    if (!ligero && dtReal < 1) {
      lento = dtReal > 0.045 ? lento + dtReal : Math.max(0, lento - dtReal);
      if (lento > 2) { ligero = true; gtao.enabled = enfoqueDof.enabled = false; renderer.setPixelRatio(1); sol.shadow.mapSize.set(2048, 2048); sol.shadow.map?.dispose(); sol.shadow.map = null; ajustar(); }
    }
    const enMarcha = modo !== 'montaje' && !pausa;
    const afectadas = new Set(modo === 'fallos' ? fallo?.piezas ?? [] : []);
    const vPaso = modo === 'verificacion' ? verif : null;
    const enfoque = new Set(vPaso?.piezas ?? []);
    if (fallo && enMarcha) tFallo += dt;
    if (enMarcha) tEnc += dt;
    explosion += (explosionObj - explosion) * Math.min(1, dt * 5);
    if (vuelo) {
      vuelo.k = Math.min(1, vuelo.k + dt / 1.1);
      const e = entraSale(vuelo.k), L = THREE.MathUtils.lerp;
      controles.target.lerpVectors(vuelo.t0, vuelo.t1, e);
      camara.position.setFromSpherical(new THREE.Spherical(L(vuelo.s0.radius, vuelo.s1.radius, e), L(vuelo.s0.phi, vuelo.s1.phi, e), vuelo.s0.theta + vuelo.giro * e)).add(controles.target);
      if (vuelo.k >= 1) vuelo = null;
    }

    // Encendido: la corriente recorre los circuitos uno tras otro y después se enciende la luz poco a poco
    const nF = flujos.filter(Boolean).length, sinCorriente = fallo && ['cortocircuito', 'soltarse'].includes(fallo.efecto) && tFallo > 0.6;
    const pilotos = modo !== 'montaje' && tEnc > 0.3 && !(sinCorriente && Math.random() < 0.7);
    const factorLuz = Math.min(1, ...flujos.filter(Boolean).map((f) => f.factor));
    const rampa = modo === 'montaje' ? 0 : entraSale(lim((tEnc - nF * 0.35 - 0.3) / 1.4)) * factorLuz;
    for (const m of movs) {
      const parado = movParado(m, afectadas);
      m.factor += ((parado ? 0 : 1) - m.factor) * Math.min(1, dt * (fallo?.efecto === 'atascarse' ? 1.5 : 3));
      if (modo === 'montaje') m.fase = 0;
      else if (enMarcha) m.fase += dt * m.velocidad * m.factor * (parado && fallo.efecto === 'atascarse' ? 0.3 + Math.random() : 1);
      const a = m.fase * Math.PI * 2;
      m.pivote.quaternion.setFromAxisAngle(m.ejeV, m.tipo === 'girar' ? a : m.tipo === 'oscilar' ? Math.sin(a) * THREE.MathUtils.degToRad(m.amplitud) : 0);
      m.pivote.position.copy(m.centroV).addScaledVector(m.ejeV, m.tipo === 'deslizar' ? Math.sin(a) * m.amplitud : 0);
      m.brillo = m.tipo === 'pulso' ? (m.velocidad ? (Math.sin(a) + 1) / 2 : 1) * m.factor * rampa : 0;
      if (m.luz) m.luz.intensity = m.brillo * 70;
    }
    const encendida = Math.max(0, ...movs.map((m) => (m.luz ? m.brillo : 0))); // con la lámpara encendida baja la luz del estudio y se nota su luz
    sol.intensity = 2.3 * (1 - 0.5 * encendida); contra.intensity = 0.8 * (1 - 0.5 * encendida); escena.environmentIntensity = 0.6 * (1 - 0.45 * encendida);

    for (const f of flujos) {
      if (!f) continue;
      const crecido = modo === 'montaje' ? 0 : reducido ? 1 : lim((tEnc - f.i * 0.35) / 0.7), destacado = !vPaso || vPaso.flujos.includes(f.i);
      f.hilo.visible = f.puntos.visible = crecido > 0;
      f.etq.visible = crecido >= 1 && destacado && modo !== 'fallos';
      f.factor += (flujoObjetivo(f) - f.factor) * Math.min(1, dt * 2.5);
      f.hilo.geometry.setDrawRange(0, Math.floor((f.total * entraSale(crecido)) / 3) * 3);
      if (enMarcha) f.u += (dt * 3.2 * f.factor) / f.largo;
      const at = f.geo.attributes.position, alcance = entraSale(crecido);
      for (let i = 0; i < f.k; i++) { f.curva.getPointAt((((f.u + i / f.k) % 1) * alcance) || 0, tmp); at.setXYZ(i, tmp.x, tmp.y, tmp.z); }
      at.needsUpdate = true;
      f.puntos.material.opacity = (destacado ? 1 : 0.1) * Math.min(1, 0.15 + f.factor);
      f.hilo.material.opacity = (destacado ? 0.38 : 0.05) * Math.min(1, 0.2 + f.factor);
    }

    for (const pz of vivas) {
      const { p, mesh } = pz, delPaso = modo === 'montaje' && p.paso === paso, afectada = afectadas.has(p.id), enfocada = enfoque.has(p.id);
      const nueva = delPaso && (accion === Infinity || pz.orden === accion), pendiente = delPaso && accion !== Infinity && pz.orden > accion;
      const esperando = nueva && pz.anim !== undefined && pz.anim < 0;
      mesh.visible = (modo !== 'montaje' || p.paso <= paso) && !pz.roto && !esperando && !pendiente;
      const fantasma = (modo === 'fallos' && fallo && !afectada) || (vPaso && !enfocada);
      atenuar(pz, fantasma);
      pz.etq.visible = mesh.visible && ((nueva && !(accion !== Infinity && pz.agujeros.some((x) => x.pos))) || afectada || enfocada || pz === encima || pz === seleccion); // en una acción mandan las etiquetas de los agujeros
      pz.etq.element.dataset.estado = afectada ? 'fallo' : enfocada ? vPaso.estado : '';

      // Montaje como se hace a mano: la pieza llega desde tu lado, se alinea sobre sus agujeros y se pincha;
      // el cable se pincha por un extremo, se lleva por el aire y se pincha por el otro
      if (pz.anim !== undefined && nueva) pz.anim += dt; else pz.anim = undefined;
      const k = pz.anim === undefined ? 1 : lim(pz.anim / (pz.cable ? 1.8 : 1.4));
      if (pz.cable) {
        const { tubo, conectores: [ca, cb], total, curva, centro: cc } = pz.cable, entraA = entraSale(lim(k / 0.2)), lleva = entraSale(lim((k - 0.2) / 0.62)), entraB = entraSale(lim((k - 0.82) / 0.18));
        tubo.geometry.setDrawRange(0, Math.floor((total * lleva) / 3) * 3);
        ca.position.copy(ca.userData.p0).addScaledVector(ca.userData.d, -0.7 * (1 - entraA));
        cb.visible = lleva > 0.02;
        if (lleva < 1) { // el extremo B va en la punta del cable, como en la mano
          const punta = curva.getPointAt(lleva, tmp).sub(cc), tg = curva.getTangentAt(lleva);
          cb.position.copy(punta).addScaledVector(tg, cb.userData.largo);
          cb.quaternion.setFromUnitVectors(Z, tg);
        } else { cb.position.copy(cb.userData.p0).addScaledVector(cb.userData.d, -0.35 * (1 - entraB)); cb.quaternion.copy(cb.userData.q0); }
      }
      if (pz.cayendo) { if (enMarcha) caer(pz, dt); } else {
        mesh.position.copy(pz.base); mesh.quaternion.copy(pz.qBase);
        if (modo === 'montaje') {
          mesh.position.addScaledVector(pz.dirExpl, explosion * distExpl);
          if (!pz.cable && k < 1) {
            const ida = salida3(lim(k / 0.6)), alinea = entraSale(lim((k - 0.6) / 0.2)), pincha = entraSale(lim((k - 0.8) / 0.2));
            mano.subVectors(camara.position, controles.target).setY(0).normalize().multiplyScalar(4 + radio * 0.1); // llega desde donde estás tú
            mesh.position.addScaledVector(mano, 1 - ida);
            mesh.position.y += (1 - ida) * (3 + radio * 0.12) + 0.45 * (1 - pincha) - 0.05 * Math.sin(Math.PI * pincha);
            mesh.quaternion.premultiply(qTmp.setFromAxisAngle(tmp.set(-mano.z, 0, mano.x).normalize(), (1 - ida) * 0.35 + (1 - alinea) * 0.05));
          }
        }
        if (afectada && enMarcha) {
          const e = fallo.efecto, cae = e === 'soltarse' || e === 'romperse';
          const vib = e === 'vibrar' ? 1 : cae && tFallo < 0.6 ? 0.6 : e === 'atascarse' ? 0.25 : 0;
          if (vib) mesh.position.add(tmp.set(rnd(), rnd() * 0.4, rnd()).multiplyScalar(radio * 0.008 * vib));
          if (e === 'soltarse' && tFallo >= 0.6) empezarCaida(pz);
          if (e === 'romperse' && tFallo >= 0.6 && !pz.roto) { if (pz.compuesto) empezarCaida(pz); else romper(pz); }
        }
      }
      if (enMarcha) pz.mitades?.forEach((m) => caer(m, dt));

      // Color propio de cada estado: fallo > comprobación > pieza nueva > selección > luz encendida
      const brillo = Math.max(0, ...pz.pulsos.map((m) => m.brillo));
      let c = C.negro, i = 0, solo = null;
      if (afectada) {
        const calor = lim(tFallo / 4);
        if (fallo.efecto === 'sobrecalentar') { c = colorCalor.lerpColors(C.brasa, C.calor, calor); i = 0.25 + calor * 1.6 + 0.12 * Math.sin(t * 9); }
        else { c = C.rojo; i = fallo.efecto === 'cortocircuito' ? (Math.random() < 0.3 ? 0.9 : 0.2) : 0.35; }
      } else if (enfocada) { c = ESTADO[vPaso.estado]; i = 0.22 + 0.1 * Math.sin(t * 4); }
      else if (nueva && !pz.cable) { c = C.amarillo; i = 0.05 + 0.04 * Math.sin(t * 4); } // apenas un brillo: los anillos ya dicen dónde va
      else if (pz === seleccion || pz === encima) { c = C.blanco; i = 0.1; }
      else if (brillo) { solo = pz.emisores; i = brillo * (pz.emisores === pz.mats ? 1.4 : 6); }
      for (const m of pz.mats) {
        const piloto = pilotos && pz.pilotos.includes(m), luz = solo ? solo.includes(m) : true;
        m.emissive.copy(piloto ? m.color : solo ? (luz ? m.color : C.negro) : c);
        m.emissiveIntensity = piloto ? 5 : luz ? i : 0;
      }

      if (afectada && enMarcha) {
        tmpCaja.setFromObject(pz.roto ? pz.mitades[0].mesh : mesh);
        const ladoC = tmpCaja.getSize(new V3()), cuantas = (r) => Math.floor(r * dt + Math.random());
        const enCaja = (yMin, yMax) => new V3(tmpCaja.min.x + Math.random() * ladoC.x, yMin + Math.random() * (yMax - yMin), tmpCaja.min.z + Math.random() * ladoC.z);
        const calor = lim(tFallo / 4);
        if (fallo.efecto === 'sobrecalentar') for (let q = cuantas(4 + calor * 16); q--;) humo.emitir(enCaja(tmpCaja.max.y - 0.2, tmpCaja.max.y), tmp.set(rnd() * 0.3, 1.2 + Math.random() * 0.8, rnd() * 0.3), C.humo, 3, { tam: 0.7, crece: 5, alfa: 0.3 + calor * 0.45 });
        if (fallo.efecto === 'fuga') for (let q = cuantas(30); q--;) humo.emitir(enCaja(tmpCaja.min.y, tmpCaja.min.y + ladoC.y * 0.3), tmp.set(rnd() * 0.06, 0, rnd() * 0.06).multiplyScalar(radio), C.agua, 2.5, { g: 1, tam: 0.18, alfa: 0.9 });
        if (fallo.efecto === 'cortocircuito' && t > proximaChispa) { // chispazo: chispas, destello de luz y una bocanada de humo
          proximaChispa = t + 0.2 + Math.random() * 0.6;
          const o = tmpCaja.getCenter(new V3());
          for (let q = 18; q--;) brillos.emitir(o, tmp.set(rnd(), Math.random() * 1.2, rnd()).normalize().multiplyScalar(radio * (0.6 + Math.random() * 0.8)), C.chispa, 0.35 + Math.random() * 0.3, { g: 0.5, tam: 0.12 + Math.random() * 0.1 });
          for (let q = 3; q--;) humo.emitir(o, tmp.set(rnd() * 0.5, 1.4, rnd() * 0.5), C.humo, 1.8, { tam: 0.4, crece: 5, alfa: 0.3 });
          destello.position.copy(o); destello.intensity = 900;
        }
      }
    }
    destello.intensity *= Math.exp(-dt * 22);
    if (enMarcha) { brillos.paso(dt, suelo); humo.paso(dt, suelo); }

    controles.autoRotate &&= modo === 'montaje' && paso === Infinity;
    controles.update();
    const dCam = camara.position.distanceTo(controles.target);
    enfoqueDof.uniforms.focus.value = dCam;
    escena.fog.near = dCam + radio * 0.25; escena.fog.far = dCam + radio * 2.6;
    marcas.children.forEach((m) => m.scale.setScalar(1 + 0.18 * Math.sin(t * 5)));
    composer.render(dt);
    capa.render(escena, camara);
    despejar();
  };
  renderer.setAnimationLoop(bucle);

  // Etiquetas sin solaparse: se colocan por prioridad y se ocultan las que chocan con una ya puesta
  const despejar = () => {
    const puestas = [];
    for (const o of [dato, ...vivas.map((pz) => pz.etq), ...flujos.filter(Boolean).map((f) => f.etq)]) {
      if (!o.visible) continue;
      const r = o.element.getBoundingClientRect();
      const choca = puestas.some((q) => r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top);
      o.element.style.visibility = choca ? 'hidden' : '';
      if (!choca) puestas.push(r);
    }
  };

  const ajustar = () => {
    const { clientWidth: w, clientHeight: h } = contenedor;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    capa.setSize(w, h);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    const escala = (h * renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(camara.fov / 2)));
    brillos.mat.uniforms.escala.value = humo.mat.uniforms.escala.value = escala;
  };
  const ro = new ResizeObserver(ajustar);
  ro.observe(contenedor);
  ajustar();

  // Pasar el ratón muestra el nombre de la pieza; pulsar la selecciona
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const tocar = (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camara);
    const dueño = (o) => { while (o && !o.userData.pz) o = o.parent; return o?.userData.pz; };
    const golpes = ray.intersectObjects(vivas.filter((pz) => pz.mesh.visible).map((pz) => pz.mesh), true).filter((g) => g.object.isMesh);
    return dueño((golpes.find((g) => dueño(g.object)?.o >= 0.6) ?? golpes[0])?.object) ?? null;
  };
  let abajo = null, pendiente = false;
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (pendiente || e.buttons) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; encima = tocar(e); renderer.domElement.style.cursor = encima ? 'pointer' : 'grab'; });
  });
  renderer.domElement.addEventListener('pointerleave', () => { encima = null; });
  renderer.domElement.addEventListener('pointerdown', (e) => { abajo = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!abajo || Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) > 5) return;
    seleccion = tocar(e);
    alPulsarPieza?.(seleccion?.p ?? null);
  });

  return {
    setModo(m) {
      marcar(null);
      if (m === 'montaje') tEnc = 0; else if (modo === 'montaje') tEnc = reducido ? 99 : 0; // al salir del montaje se enchufa y arranca
      modo = m;
      if (m !== 'fallos') { fallo = null; reparar(); }
      if (m !== 'verificacion') { verif = null; dato.visible = false; }
      encuadrar();
    },
    /** Paso n del montaje. Con `a` (0, 1, 2…) solo hace esa acción: lo anterior queda puesto y lo siguiente aún no aparece. */
    setPaso(n, a = Infinity) {
      paso = n; accion = a;
      const sec = secuencia(n);
      sec.forEach((pz, i) => { pz.orden = i; });
      vivas.forEach((pz) => { pz.anim = undefined; });
      const nuevas = a === Infinity ? sec : sec.filter((pz) => pz.orden === a);
      if (!reducido) nuevas.forEach((pz, i) => { pz.anim = -i * 0.3; });
      marcar(a === Infinity ? null : nuevas[0]);
      foco = null;
      if (nuevas.length) {
        const b = cajaDe(nuevas.map((pz) => pz.p.id));
        nuevas.forEach((pz) => pz.agujeros.forEach((x) => x.pos && b.expandByPoint(x.pos)));
        foco = { c: b.getCenter(new V3()), r: Math.max(b.getSize(new V3()).length() / 2, radio * (a === Infinity ? 0.28 : 0.16)) };
      }
      aplicarVista();
    },
    /** Lo que hay que hacer en el paso n, una acción por pieza: texto con los agujeros exactos. */
    acciones: (n) => secuencia(n).map((pz) => ({ id: pz.p.id, nombre: pz.p.nombre, texto: textoAccion(pz), agujeros: pz.agujeros.map((x) => x.agujero).filter(Boolean) })),
    /** Las tres cámaras de este modelo: [clave, nombre]. */
    vistas: VISTAS,
    /** 'lado' (como lo ves sentado delante), 'arriba' (para casar agujeros), 'cerca' (la pieza de ahora) o 'todo' (el proyecto entero). */
    setVista(v) { vistaNombre = v in DIRS ? v : 'lado'; aplicarVista(); },
    setExplosion(si) { explosionObj = si ? 1 : 0; },
    setPausa(si) { pausa = si; },
    /** Sin dibujar mientras no se ve (otra pantalla): no gasta GPU. */
    setActivo(si) { renderer.setAnimationLoop(si ? bucle : null); if (si) { reloj.reset(); ajustar(); } },
    setFallo(f) { reparar(); fallo = f; tFallo = 0; if (f) { const b = cajaDe(f.piezas); volar(b.getCenter(new V3()), Math.max(b.getSize(new V3()).length() / 2, radio * 0.28)); } },
    setVerificacion(v) { // un paso de la comprobación: enfoca sus piezas y circuitos y muestra el dato clave
      verif = v;
      if (!v) { dato.visible = false; return encuadrar(); }
      const b = v.piezas.length ? cajaDe(v.piezas) : caja.clone();
      const c = b.getCenter(new V3());
      volar(c, Math.max(b.getSize(new V3()).length() / 2, radio * 0.3));
      rotular(dato, v.dato || v.titulo);
      dato.element.dataset.estado = v.estado;
      dato.position.set(c.x, b.max.y + radio * 0.08, c.z);
      dato.visible = !!v.dato;
    },
    encuadrar,
    enfocar(ids) { const b = cajaDe(ids); volar(b.getCenter(new V3()), Math.max(b.getSize(new V3()).length() / 2, radio * 0.12)); controles.autoRotate = false; },
    destruir() {
      renderer.setAnimationLoop(null);
      reloj.dispose();
      ro.disconnect();
      controles.dispose();
      escena.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((m) => m?.dispose()); });
      composer.passes.forEach((p) => p.dispose?.());
      composer.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      capa.domElement.remove();
    },
  };
}
