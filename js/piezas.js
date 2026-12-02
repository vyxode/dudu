// Piezas genéricas de ferretería y electrónica, generadas con sus medidas reales (en cm) en vez de cajas y cilindros.
// Cada una devuelve un grupo centrado en el origen: "pos" de la pieza es su centro, como en el resto del modelo.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const fis = (o) => new THREE.MeshPhysicalMaterial(o);
const M = { // materiales compartidos (se clonan al montar cada pieza)
  zinc: () => fis({ color: '#c3c7cb', metalness: 1, roughness: 0.32 }),
  acero: () => fis({ color: '#9aa1a6', metalness: 1, roughness: 0.4 }),
  laton: () => fis({ color: '#c9a45a', metalness: 1, roughness: 0.3 }),
  niquel: () => fis({ color: '#d3d5d8', metalness: 1, roughness: 0.22 }),
  oscuro: () => fis({ color: '#141414', roughness: 0.5 }),
  negro: () => fis({ color: '#1b1b1b', roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.4 }),
  nylon: () => fis({ color: '#d9d6cf', roughness: 0.55, sheen: 0.3 }),
  goma: () => fis({ color: '#1e1e1e', roughness: 0.85, sheen: 0.25 }),
  blanco: () => fis({ color: '#f1efe9', roughness: 0.35, clearcoat: 0.4 }),
};
const pon = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
const forma = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return s; };
const agujero = (s, x, y, r) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); };
const chapa = (s, grosor) => new THREE.ExtrudeGeometry(s, { depth: grosor, bevelEnabled: true, bevelThickness: grosor * 0.15, bevelSize: grosor * 0.15, bevelSegments: 2, curveSegments: 24 }).translate(0, 0, -grosor / 2);
const torno = (perfil, n = 48) => new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), n); // perfil [radio, altura] de abajo arriba
const centrar = (g) => { const c = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()); g.children.forEach((o) => o.position.sub(c)); return g; };
const patas = (g, xs, z, largo, r = 0.025, mat = M.niquel()) => xs.forEach((x) => pon(g, new THREE.CylinderGeometry(r, r, largo, 8), mat, x, -largo / 2, z));
const tinte = (p, def) => (p.color && p.color !== '#9aa3a8' && p.color !== '#d9dde0' ? p.color : def); // color propio o el de serie

const PIEZAS = {
  tornillo([d = 0.4, l = 3] = []) { // cabeza avellanada con cruz, rosca en hélice y punta
    const g = new THREE.Group(), z = M.zinc(), r = d / 2, cab = d * 0.95;
    pon(g, torno([[0, l], [r * 0.9, l], [cab, l + d * 0.55], [cab, l + d * 0.62], [0, l + d * 0.62]]), z);
    [0, Math.PI / 2].forEach((a) => pon(g, new THREE.BoxGeometry(cab * 1.1, d * 0.22, d * 0.18), M.oscuro(), 0, l + d * 0.56, 0).rotation.y = a);
    pon(g, torno([[0, 0], [r * 0.55, d * 0.9], [r * 0.62, l]]), z);
    const vueltas = l / (d * 0.45), curva = new THREE.Curve();
    curva.getPoint = (t, v = new THREE.Vector3()) => { const a = t * vueltas * Math.PI * 2, y = t * (l - d * 0.3) + d * 0.15, k = Math.min(1, y / d); return v.set(Math.cos(a) * r * (0.55 + 0.4 * k), y, Math.sin(a) * r * (0.55 + 0.4 * k)); };
    pon(g, new THREE.TubeGeometry(curva, Math.ceil(vueltas * 24), r * 0.14, 6), z);
    return g;
  },
  taco([d = 0.8, l = 4] = []) { // taco de nailon con aletas y ranura de expansión
    const g = new THREE.Group(), n = M.nylon(), r = d / 2;
    pon(g, torno([[r * 0.45, 0], [r * 0.9, 0], [r, l * 0.9], [r * 1.35, l * 0.93], [r * 1.35, l], [r * 0.45, l]]), n);
    for (let y = l * 0.15; y < l * 0.85; y += d * 0.55) pon(g, new THREE.TorusGeometry(r * 0.95, r * 0.12, 6, 24).rotateX(Math.PI / 2), n, 0, y, 0);
    pon(g, new THREE.BoxGeometry(d * 1.05, l * 0.6, d * 0.08), M.oscuro(), 0, l * 0.3, 0);
    return g;
  },
  tuerca([d = 0.6] = []) { // tuerca hexagonal con su agujero
    const g = new THREE.Group(), e = d * 0.9, s = new THREE.Shape();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; i ? s.lineTo(Math.cos(a) * e, Math.sin(a) * e) : s.moveTo(Math.cos(a) * e, Math.sin(a) * e); }
    agujero(s, 0, 0, d / 2);
    pon(g, chapa(s, d * 0.8).rotateX(Math.PI / 2), M.zinc());
    return g;
  },
  arandela([d = 0.6] = []) {
    const g = new THREE.Group(), s = new THREE.Shape();
    s.absarc(0, 0, d * 1.05, 0, Math.PI * 2); agujero(s, 0, 0, d / 2 + 0.02);
    pon(g, chapa(s, Math.max(0.08, d * 0.15)).rotateX(Math.PI / 2), M.zinc());
    return g;
  },
  bisagra([alto = 6, ancho = 5] = [], p) { // bisagra de libro abierta: dos hojas con agujeros avellanados y nudillos
    const g = new THREE.Group(), m = p.material === 'metal' && /lat[oó]n|dorad/i.test(p.nombre) ? M.laton() : M.zinc(), h = ancho / 2, t = 0.15, rk = 0.3;
    for (const lado of [-1, 1]) {
      const s = forma([[0, -alto / 2], [h - rk, -alto / 2], [h - rk, alto / 2], [0, alto / 2]].map(([x, y]) => [x * lado, y]));
      [-0.3, 0, 0.3].forEach((k) => agujero(s, lado * (h - rk) * 0.55, k * alto, 0.22));
      pon(g, chapa(s, t).rotateX(Math.PI / 2), m, lado * rk, 0, 0);
    }
    const n = 5, tramo = alto / n;
    for (let i = 0; i < n; i++) pon(g, new THREE.CylinderGeometry(rk, rk, tramo * 0.96, 24).rotateX(Math.PI / 2), m, 0, rk - t / 2, -alto / 2 + tramo * (i + 0.5));
    pon(g, new THREE.CylinderGeometry(rk * 1.05, rk * 1.05, 0.12, 24).rotateX(Math.PI / 2), m, 0, rk - t / 2, alto / 2 + 0.06);
    return g;
  },
  bisagra_cazoleta([d = 3.5] = []) { // bisagra de cazoleta de mueble: cazoleta, brazo y base
    const g = new THREE.Group(), z = M.niquel(), r = d / 2;
    pon(g, torno([[r * 0.95, 0], [r * 1.25, 0.05], [r * 1.25, 0.12], [r, 0.12], [r, -1.1], [0, -1.1]]), z);
    pon(g, new RoundedBoxGeometry(1.6, 0.55, 5.2, 3, 0.15), z, 0, 0.3, r + 2.2);
    pon(g, new RoundedBoxGeometry(1.2, 0.6, 0.6, 2, 0.1), M.oscuro(), 0, 0.62, r + 3.3);
    pon(g, new RoundedBoxGeometry(3.6, 0.35, 1.8, 2, 0.1), z, 0, 0.05, r + 4.9);
    return g;
  },
  escuadra([lado = 4, ancho = 1.6] = []) { // escuadra en L con agujeros y nervio de refuerzo
    const g = new THREE.Group(), z = M.zinc(), t = 0.2;
    const hoja = () => { const s = forma([[-ancho / 2, 0], [ancho / 2, 0], [ancho / 2, lado], [-ancho / 2, lado]]); agujero(s, 0, lado * 0.4, 0.25); agujero(s, 0, lado * 0.78, 0.25); return chapa(s, t); };
    pon(g, hoja(), z, 0, 0, t / 2);
    pon(g, hoja().rotateX(Math.PI / 2), z, 0, t / 2, 0);
    pon(g, new THREE.BoxGeometry(0.25, lado * 0.32, lado * 0.32).rotateX(Math.PI / 4), z, 0, lado * 0.12, lado * 0.12);
    return g;
  },
  tirador([eje = 12.8] = []) { // tirador de barra con sus dos patas
    const g = new THREE.Group(), m = M.acero(), alto = 3;
    pon(g, new THREE.CapsuleGeometry(0.6, eje + 2, 8, 24).rotateZ(Math.PI / 2), m, 0, alto, 0);
    [-eje / 2, eje / 2].forEach((x) => pon(g, new THREE.CylinderGeometry(0.5, 0.6, alto, 24), m, x, alto / 2, 0));
    return g;
  },
  pomo([r = 1.5] = []) {
    const g = new THREE.Group();
    pon(g, torno([[r * 0.45, 0], [r * 0.4, r * 0.6], [r * 0.9, r * 0.95], [r, r * 1.25], [r * 0.8, r * 1.55], [0, r * 1.62]]), M.acero());
    return g;
  },
  rueda([r = 3, w = 2.5] = [], p) { // rueda con neumático de goma, llanta de radios y buje
    const g = new THREE.Group(), llanta = fis({ color: tinte(p, '#f2c418'), roughness: 0.4, clearcoat: 0.3 });
    pon(g, torno([[r * 0.72, -w / 2], [r * 0.95, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.95, w / 2], [r * 0.72, w / 2]], 64).rotateX(Math.PI / 2), M.goma());
    pon(g, new THREE.CylinderGeometry(r * 0.72, r * 0.72, w * 0.8, 48, 1, true).rotateX(Math.PI / 2), llanta);
    for (let i = 0; i < 6; i++) pon(g, new THREE.BoxGeometry(r * 1.4, r * 0.1, w * 0.3), llanta).rotation.z = (i / 6) * Math.PI;
    pon(g, new THREE.CylinderGeometry(r * 0.18, r * 0.18, w * 0.9, 24).rotateX(Math.PI / 2), llanta);
    return g;
  },
  motor_dc([r = 1, l = 2.5] = []) { // motor de continua tipo 130: lata, tapa de plástico, eje y terminales
    const g = new THREE.Group(), lata = M.niquel();
    pon(g, new THREE.CylinderGeometry(r, r, l * 0.8, 48).rotateZ(Math.PI / 2), lata, l * 0.1, 0, 0);
    pon(g, new THREE.CylinderGeometry(r * 0.95, r * 0.95, l * 0.2, 48).rotateZ(Math.PI / 2), M.blanco(), -l * 0.4, 0, 0);
    pon(g, new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.15, 24).rotateZ(Math.PI / 2), lata, l * 0.55, 0, 0);
    pon(g, new THREE.CylinderGeometry(0.1, 0.1, 1, 12).rotateZ(Math.PI / 2), M.acero(), l * 0.55 + 0.5, 0, 0);
    [-1, 1].forEach((k) => pon(g, new THREE.BoxGeometry(0.06, 0.45, 0.25), M.laton(), -l / 2 - 0.05, k * r * 0.5, 0));
    return g;
  },
  servo(_, p) { // microservo SG90: carcasa azul translúcida, orejas y brazo blanco
    const g = new THREE.Group(), azul = fis({ color: tinte(p, '#2f6fd8'), roughness: 0.3, transmission: 0.35, thickness: 1, clearcoat: 0.5 });
    pon(g, new RoundedBoxGeometry(2.3, 2.27, 1.22, 3, 0.08), azul, 0, 0, 0);
    pon(g, new RoundedBoxGeometry(3.2, 0.25, 1.22, 2, 0.05), azul, 0, 0.55, 0);
    pon(g, new THREE.CylinderGeometry(0.55, 0.55, 0.4, 32), azul, 0.6, 1.33, 0);
    pon(g, new THREE.CylinderGeometry(0.2, 0.2, 0.35, 24), M.blanco(), 0.6, 1.65, 0);
    pon(g, new RoundedBoxGeometry(3.2, 0.15, 0.55, 2, 0.07), M.blanco(), 0.6, 1.85, 0);
    return g;
  },
  pila([r = 0.9, l = 6.5] = [], p) { // pila cilíndrica (18650, AA…): funda de color, polo + y polo −
    const g = new THREE.Group(), funda = fis({ color: tinte(p, '#2f6fd8'), roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    pon(g, new THREE.CylinderGeometry(r, r, l * 0.97, 48), funda, 0, 0, 0);
    pon(g, new THREE.CylinderGeometry(r * 0.9, r * 0.9, l * 0.02, 48), M.niquel(), 0, -l * 0.49, 0);
    pon(g, new THREE.CylinderGeometry(r * 0.35, r * 0.35, l * 0.03, 32), M.niquel(), 0, l * 0.5, 0);
    pon(g, new THREE.TorusGeometry(r * 0.7, 0.03, 6, 32).rotateX(Math.PI / 2), M.niquel(), 0, l * 0.485, 0);
    return g;
  },
  led([r = 0.25] = [], p) { // LED de 5 mm: cápsula de epoxi teñida, pestaña y dos patas (la larga es el +)
    const g = new THREE.Group(), c = tinte(p, '#ff2a1a');
    const epoxi = fis({ color: c, roughness: 0.05, transmission: 0.6, thickness: 0.4, ior: 1.5, emissive: c, emissiveIntensity: 0.15 });
    pon(g, torno([[r * 1.15, 0], [r * 1.15, 0.1], [r, 0.1], [r, r * 2.4], [r * 0.7, r * 3.1], [0, r * 3.4]], 32), epoxi);
    patas(g, [-0.127, 0.127], 0, 2.4, 0.025);
    g.children.at(-2).scale.y = 1.12; // pata + más larga
    return g;
  },
  pulsador([l = 0.6] = [], p) { // pulsador de 6 mm: cuerpo negro, marco metálico, botón y 4 patas
    const g = new THREE.Group();
    pon(g, new RoundedBoxGeometry(l, l * 0.55, l, 2, 0.04), M.negro(), 0, l * 0.27, 0);
    pon(g, new THREE.BoxGeometry(l * 1.02, 0.03, l * 1.02), M.niquel(), 0, l * 0.56, 0);
    pon(g, new THREE.CylinderGeometry(l * 0.29, l * 0.29, l * 0.3, 24), fis({ color: tinte(p, '#2b2b2b'), roughness: 0.5 }), 0, l * 0.72, 0);
    [-1, 1].forEach((x) => [-1, 1].forEach((z) => pon(g, new THREE.BoxGeometry(0.07, 0.35, 0.02), M.niquel(), x * l * 0.33, -0.17, z * l * 0.5)));
    return g;
  },
  potenciometro([r = 0.8] = []) { // potenciómetro de panel: cuerpo, casquillo roscado, eje estriado y 3 terminales
    const g = new THREE.Group();
    pon(g, new THREE.CylinderGeometry(r, r, 0.6, 40), M.niquel(), 0, 0.3, 0);
    pon(g, new THREE.CylinderGeometry(0.35, 0.35, 0.7, 24), M.laton(), 0, 0.95, 0);
    pon(g, new THREE.CylinderGeometry(0.3, 0.3, 1.5, 18), M.niquel(), 0, 2, 0);
    [-0.5, 0, 0.5].forEach((x) => pon(g, new THREE.BoxGeometry(0.15, 0.6, 0.03), M.laton(), x * r, 0, r + 0.1));
    return g;
  },
  interruptor([w = 1.5, h = 2.1] = [], p) { // interruptor de balancín
    const g = new THREE.Group();
    pon(g, new RoundedBoxGeometry(w, 1.6, h, 2, 0.08), M.negro(), 0, -0.6, 0);
    pon(g, new RoundedBoxGeometry(w * 1.1, 0.2, h * 1.1, 2, 0.08), M.negro(), 0, 0.25, 0);
    pon(g, new RoundedBoxGeometry(w * 0.85, 0.35, h * 0.85, 3, 0.1), fis({ color: tinte(p, '#d92a1c'), roughness: 0.35, clearcoat: 0.5 }), 0, 0.45, 0).rotation.x = 0.18;
    return g;
  },
  ventilador([l = 4, t = 1] = []) { // ventilador de caja cuadrada con 7 aspas
    const g = new THREE.Group(), n = M.negro(), s = forma([[-l / 2, -l / 2], [l / 2, -l / 2], [l / 2, l / 2], [-l / 2, l / 2]]);
    agujero(s, 0, 0, l * 0.46);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => agujero(s, x * l * 0.4, y * l * 0.4, l * 0.04));
    pon(g, chapa(s, t).rotateX(Math.PI / 2), n);
    pon(g, new THREE.CylinderGeometry(l * 0.17, l * 0.17, t * 0.9, 32), n);
    for (let i = 0; i < 7; i++) {
      const a = pon(g, new THREE.BoxGeometry(l * 0.28, 0.04, l * 0.15), n);
      const ang = (i / 7) * Math.PI * 2;
      a.position.set(Math.cos(ang) * l * 0.3, 0, Math.sin(ang) * l * 0.3);
      a.rotation.set(0.45, -ang, 0);
    }
    return g;
  },
  zumbador([r = 0.6] = []) {
    const g = new THREE.Group();
    pon(g, torno([[r, 0], [r, 0.9], [r * 0.3, 0.92], [r * 0.15, 0.85], [0, 0.85]], 40), M.negro());
    patas(g, [-0.33, 0.33], 0, 0.8);
    return g;
  },
};

/** Grupo 3D de una pieza genérica, o null si no es de esta lista. */
export function generica(p) {
  const f = PIEZAS[p.modelo];
  return f ? centrar(f(p.medidas, p)) : null;
}
