// Dudu, la mascota: un robot manitas en SVG con poses animadas por CSS (clases en css/dudu.css)
const BASE = { sombra: '', raiz: 'r-respira', cabeza: '', bd: '', bi: '', md: '', eq: '', pantalla: '#1f1f1f', lente: '#555', luz: false, mejillas: false, ojosLed: true, ojosFelices: false, ojos: '' };
const POSES = {
  saludar: { raiz: 'r-hop', cabeza: 'c-ladea', bd: 'bd-saludo', md: 'md-saludo', mejillas: true, ojosLed: false, ojosFelices: true },
  hablar: { cabeza: 'c-asiente', bd: 'bd-explica', bi: 'bi-explica', eq: 'eq', mejillas: true },
  pensar: { cabeza: 'c-piensa', bd: 'bd-barbilla', bi: 'bi-cintura', ojos: 'ojos-arriba' },
  contento: { raiz: 'r-salto', sombra: 's-salto', bd: 'bd-arriba', bi: 'bi-arriba', mejillas: true, ojosLed: false },
  enfadado: { raiz: 'r-pisoton', sombra: 's-pisoton', cabeza: 'c-tiembla', bd: 'bd-cadera', bi: 'bi-cadera', pantalla: '#3a0d0a', ojosLed: false },
  preocupado: { raiz: 'r-tirita', bd: 'bd-manos', bi: 'bi-manos', ojos: 'mira' },
  dormir: { raiz: 'r-mece', cabeza: 'c-cabezada', pantalla: '#141414', ojosLed: false },
  trabajar: { cabeza: 'c-concentra', bd: 'bd-suelda', bi: 'bi-sujeta', lente: '#fff6c8', luz: true, ojosLed: false },
  quieto: { raiz: '' },
};

/** SVG de Dudu en una pose; "nombre" es el texto alternativo (vacío: decorativo). */
export function dudu(pose = 'saludar', nombre = '') {
  const p = { ...BASE, ...POSES[pose] }, es = Object.fromEntries(Object.keys(POSES).map((k) => [k, k === pose]));
  return `<svg class="dudu" ${nombre ? 'role="img"' : 'aria-hidden="true"'} viewBox="0 0 300 340" aria-label="${nombre}">
<ellipse class="sb ${p.sombra}" cx="150" cy="322" rx="66" ry="9" fill="#000" opacity=".25"/>
<g class="rz ${p.raiz}">
<rect x="122" y="270" width="20" height="36" rx="8" fill="#1d1d1d" stroke="#000" stroke-width="5"/><rect x="158" y="270" width="20" height="36" rx="8" fill="#1d1d1d" stroke="#000" stroke-width="5"/>
<rect x="112" y="300" width="36" height="18" rx="9" fill="#000"/><rect x="152" y="300" width="36" height="18" rx="9" fill="#000"/><rect x="118" y="303" width="10" height="4" rx="2" fill="#ffc400"/><rect x="172" y="303" width="10" height="4" rx="2" fill="#ffc400"/>
<g class="bi ${p.bi}"><rect x="86" y="210" width="20" height="54" rx="10" fill="#d92a1c" stroke="#000" stroke-width="5"/><circle cx="96" cy="266" r="13" fill="#ffc400" stroke="#000" stroke-width="5"/></g>
<rect x="138" y="184" width="24" height="22" fill="#2a2a2a" stroke="#000" stroke-width="4"/>
<rect x="104" y="200" width="92" height="78" rx="24" fill="#d92a1c" stroke="#000" stroke-width="6"/>
<rect x="124" y="213" width="52" height="30" rx="7" fill="#141414" stroke="#000" stroke-width="3"/>
<g fill="#ffc400"><rect class="eqb ${p.eq}" x="130" y="222" width="5" height="16" rx="2"/><rect class="eqb ${p.eq}" style="animation-delay:.12s;animation-duration:.35s" x="138" y="222" width="5" height="16" rx="2"/><rect class="eqb ${p.eq}" style="animation-delay:.05s;animation-duration:.5s" x="146" y="222" width="5" height="16" rx="2"/><rect class="eqb ${p.eq}" style="animation-delay:.2s;animation-duration:.3s" x="154" y="222" width="5" height="16" rx="2"/><rect class="eqb ${p.eq}" style="animation-delay:.09s;animation-duration:.44s" x="162" y="222" width="5" height="16" rx="2"/></g>
<rect x="104" y="254" width="92" height="12" fill="#141414" stroke="#000" stroke-width="3"/><rect x="142" y="252" width="16" height="16" rx="3" fill="#ffc400" stroke="#000" stroke-width="3"/>
<rect x="179" y="240" width="8" height="15" rx="2" fill="#ffc400" stroke="#000" stroke-width="2.5"/><rect x="181.5" y="255" width="3" height="11" fill="#c8ccd0"/>
<path d="M112 244 l6 0 l0 8 l-3 3 l-3 -3 z" fill="#c8ccd0" stroke="#000" stroke-width="2"/>
<g class="cz ${p.cabeza}">
<circle cx="76" cy="146" r="11" fill="#d92a1c" stroke="#000" stroke-width="5"/><circle cx="224" cy="146" r="11" fill="#d92a1c" stroke="#000" stroke-width="5"/>
<rect x="80" y="86" width="140" height="110" rx="30" fill="#141414" stroke="#000" stroke-width="6"/>
<rect x="94" y="112" width="112" height="72" rx="18" fill="${p.pantalla}"/>
<path d="M102 122 q4 -6 14 -6 h20" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".12"/>
${es.enfadado ? `<rect class="flash" x="94" y="112" width="112" height="72" rx="18" fill="#ff3b2f"/>` : ''}
${p.mejillas ? `<rect x="102" y="160" width="12" height="6" rx="3" fill="#ff6a5c" opacity=".85"/><rect x="186" y="160" width="12" height="6" rx="3" fill="#ff6a5c" opacity=".85"/>` : ''}
${p.ojosLed ? `<g class="${p.ojos}"><g class="o parpadeo"><rect x="116" y="126" width="18" height="28" rx="9" fill="#ffc400"/><rect x="166" y="126" width="18" height="28" rx="9" fill="#ffc400"/></g></g>` : ''}
${p.ojosFelices ? `<path d="M114 146 Q125 128 136 146 M164 146 Q175 128 186 146" fill="none" stroke="#ffc400" stroke-width="6" stroke-linecap="round"/>` : ''}
${es.contento ? `<path class="o brilla" d="M125 126 l4 9 10 1 -8 6 3 10 -9 -6 -9 6 3 -10 -8 -6 10 -1z M175 126 l4 9 10 1 -8 6 3 10 -9 -6 -9 6 3 -10 -8 -6 10 -1z" fill="#ffc400"/><path d="M132 160 Q150 182 168 160 Z" fill="#ffc400"/><path d="M142 168 Q150 176 158 168 Z" fill="#ff6a5c"/>` : ''}
${es.saludar ? `<path d="M134 162 Q150 176 166 162" fill="none" stroke="#ffc400" stroke-width="5" stroke-linecap="round"/>` : ''}
${es.hablar ? `<ellipse class="o labios" cx="150" cy="167" rx="12" ry="8" fill="#ffc400"/>` : ''}
${es.pensar ? `<rect x="112" y="114" width="26" height="5" rx="2.5" fill="#ffc400" transform="translate(0 -4)"/><rect x="162" y="117" width="26" height="5" rx="2.5" fill="#ffc400"/><circle cx="160" cy="168" r="4.5" fill="#ffc400"/>` : ''}
${es.enfadado ? `<path d="M112 124 L138 136 L136 152 L114 146 Z M188 124 L162 136 L164 152 L186 146 Z" fill="#ff3b2f"/><rect x="134" y="160" width="32" height="13" rx="4" fill="#ff3b2f"/><path d="M142 160 v13 M150 160 v13 M158 160 v13" stroke="#3a0d0a" stroke-width="2"/>` : ''}
${es.preocupado ? `<rect x="112" y="118" width="26" height="5" rx="2.5" fill="#ffc400" transform="rotate(-14 125 120)"/><rect x="162" y="118" width="26" height="5" rx="2.5" fill="#ffc400" transform="rotate(14 175 120)"/><path d="M132 170 q6 -6 12 0 t12 0 t12 0" fill="none" stroke="#ffc400" stroke-width="4" stroke-linecap="round"/>` : ''}
${es.dormir ? `<path d="M114 142 Q125 152 136 142 M164 142 Q175 152 186 142" fill="none" stroke="#8a7a3a" stroke-width="5" stroke-linecap="round"/><circle class="o burbujeo" cx="150" cy="168" r="5" fill="#8a7a3a"/>` : ''}
${es.trabajar ? `<rect x="116" y="136" width="18" height="10" rx="5" fill="#ffc400"/><rect x="166" y="132" width="18" height="16" rx="8" fill="#ffc400"/><path d="M136 166 H160" stroke="#ffc400" stroke-width="4" stroke-linecap="round"/><ellipse cx="163" cy="170" rx="5" ry="6" fill="#ff6a5c"/>` : ''}
<path d="M70 100 Q70 28 150 28 Q230 28 230 100 Z" fill="#ffc400" stroke="#000" stroke-width="6"/>
<path d="M139 31 Q150 22 161 31 V94 H139 Z" fill="#e8ad00" stroke="#000" stroke-width="4"/>
<rect x="56" y="92" width="188" height="18" rx="9" fill="#ffc400" stroke="#000" stroke-width="6"/>
${p.luz ? `<circle class="o brilla" cx="150" cy="62" r="30" fill="#fff6c8"/>` : ''}
${es.pensar ? `<circle class="o idea" cx="150" cy="62" r="34" fill="#fffbe0"/>` : ''}
<circle cx="150" cy="62" r="15" fill="#2a2a2a" stroke="#000" stroke-width="4"/><circle cx="150" cy="62" r="9" fill="${p.lente}"/>
${es.enfadado ? `<circle class="o vapor" cx="62" cy="82" r="11" fill="#f4efe4"/><circle class="o vapor" style="animation-delay:.33s" cx="238" cy="82" r="11" fill="#f4efe4"/><circle class="o vapor" style="animation-delay:.66s" cx="58" cy="70" r="8" fill="#f4efe4"/><circle class="o vapor" style="animation-delay:.5s" cx="242" cy="70" r="8" fill="#f4efe4"/>` : ''}
${es.preocupado ? `<path class="gota" d="M214 110 Q223 126 214 133 Q205 126 214 110 Z" fill="#3ba3ff" stroke="#000" stroke-width="3"/>` : ''}
</g>
<g class="bd ${p.bd}">
<rect x="194" y="210" width="20" height="54" rx="10" fill="#d92a1c" stroke="#000" stroke-width="5"/>
${es.trabajar ? `<rect x="199" y="262" width="10" height="32" rx="4" fill="#ffc400" stroke="#000" stroke-width="3"/><rect x="199" y="270" width="10" height="6" fill="#141414"/><rect x="202" y="294" width="4" height="15" fill="#c8ccd0" stroke="#000" stroke-width="1.5"/><g fill="#fff3b0"><circle class="chispa" style="--x:14px;--y:6px" cx="204" cy="310" r="2.2"/><circle class="chispa" style="--x:-10px;--y:10px;animation-delay:.15s" cx="204" cy="310" r="2"/><circle class="chispa" style="--x:6px;--y:16px;animation-delay:.3s" cx="204" cy="310" r="1.8"/><circle class="chispa" style="--x:16px;--y:-4px;animation-delay:.22s" cx="204" cy="310" r="1.6"/></g><circle class="o humo" cx="204" cy="300" r="5" fill="#d8d2c5" opacity=".6"/>` : ''}
<g class="md ${p.md}"><circle cx="204" cy="266" r="13" fill="#ffc400" stroke="#000" stroke-width="5"/></g>
</g>
</g>
${es.saludar ? `<path class="ondas" d="M262 60 q10 10 0 22 M272 52 q16 18 0 38" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round"/>` : ''}
${es.hablar ? `<path class="ondas" d="M244 148 q8 8 0 18 M254 140 q14 16 0 34" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round"/>` : ''}
${es.pensar ? `<circle class="o burbuja" cx="232" cy="74" r="6" fill="#000"/><circle class="o burbuja" style="animation-delay:.3s" cx="248" cy="52" r="9" fill="#000"/><circle class="o burbuja" style="animation-delay:.6s" cx="270" cy="24" r="14" fill="#000"/><text x="270" y="30" text-anchor="middle" font-family="Archivo" font-weight="800" font-size="18" fill="#ffc400">?</text>` : ''}
${es.dormir ? `<text class="zeta" x="226" y="84" font-family="Archivo" font-weight="800" font-size="34" fill="#000">Z</text><text class="zeta" style="animation-delay:1.3s" x="212" y="100" font-family="Archivo" font-weight="800" font-size="24" fill="#000">Z</text>` : ''}
${es.contento ? `<g><rect class="o confeti" x="40" y="20" width="9" height="5" fill="#d92a1c"/><rect class="o confeti" style="animation-delay:.3s" x="80" y="0" width="7" height="7" fill="#fff"/><rect class="o confeti" style="animation-delay:.7s" x="120" y="10" width="9" height="5" fill="#000"/><rect class="o confeti" style="animation-delay:.15s" x="190" y="0" width="9" height="5" fill="#d92a1c"/><rect class="o confeti" style="animation-delay:.5s" x="236" y="16" width="7" height="7" fill="#fff"/><rect class="o confeti" style="animation-delay:.9s" x="266" y="4" width="9" height="5" fill="#000"/><rect class="o confeti" style="animation-delay:1.1s" x="20" y="6" width="7" height="7" fill="#000"/><rect class="o confeti" style="animation-delay:1.3s" x="160" y="0" width="7" height="7" fill="#fff"/></g>` : ''}
</svg>`;
}
