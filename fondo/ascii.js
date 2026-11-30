/* ==========================================================================
   Fondo en ASCII
   La escena 3D se dibuja a baja resolución (unos pocos píxeles por carácter)
   y dos pasadas de shader la convierten en caracteres:
     A. una por celda: color promedio, luminancia, borde y qué carácter va
     B. a resolución de pantalla: dibuja el carácter desde un atlas, con el
        color de la celda, una imagen suave de la escena debajo (relleno) y un
        halo barato tomado de los mipmaps (glow, en lugar del bloom)
   Dibujar ~40 veces menos píxeles de escena es lo que ahorra GPU; las dos
   pasadas finales leen apenas 2–3 texturas por píxel.

   Todos los parámetros están en ASCII_POR_DEFECTO y se pueden cambiar desde
   index.html (<script type="application/json" id="config-ascii">) o en vivo
   con el panel de ajustes (abrir la página con ?ajustes).
   ========================================================================== */
import * as THREE from 'three';

export const ASCII_POR_DEFECTO = {
  celda: 8,             // alto de cada carácter, en px CSS (más chico = más fiel a la escena)
  proporcion: 0.6,      // ancho / alto del carácter
  submuestreo: 2,       // píxeles de escena por carácter en horizontal (en vertical se ajusta solo)
  niveles: 20,          // cuántos caracteres de la rampa se usan, de vacío a lleno
  caracteres: " .'`,:;-~_^\"=+*<>!?/|()[]{}icoxzsnuvrjltfaeACJLOQUXYZ0mwqpdbkhgyMNW&8%B#@",
  brillo: 1.45,         // multiplica la luminancia antes de elegir el carácter
  contraste: 1.15,      // estira los tonos medios
  gamma: 0.75,          // < 1 levanta las zonas oscuras (los puntos finos no se pierden)
  umbral: 0.03,         // debajo de esta luminancia la celda queda vacía
  picos: 0.55,          // 0 = promedio de la celda, 1 = su punto más brillante (rescata puntos finos)
  bordes: 0.9,          // sensibilidad para usar | / - \ siguiendo las líneas de la escena
  color: 1.0,           // 0 = monocromo con el tinte, 1 = color real de la escena
  tinte: '#00ccff',     // color del modo monocromo
  saturacion: 1.15,
  intensidad: 1.2,      // brillo de los caracteres
  relleno: 0.2,         // imagen suave de la escena debajo de los caracteres (fidelidad)
  glow: 0.55,           // halo alrededor de lo brillante (reemplaza al bloom)
  difusion: 2.5,        // qué tan amplio es el halo (nivel de mipmap)
  variacion: 0.0,       // 0–1: algunos caracteres cambian con el tiempo (efecto "vivo")
  fuente: '"IBM Plex Mono", "SFMono-Regular", Consolas, "DejaVu Sans Mono", monospace',
  peso: 600,
};

const BORDES = ['|', '\\', '-', '/'];
const TW = 24, TH = 40, COLS_ATLAS = 16; // tesela del atlas (proporción 0,6) y columnas

// ---------- Atlas: la rampa se ordena midiendo cuánta tinta tiene cada carácter ----------
function crearAtlas(p) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d', { willReadFrequently: true });
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const estado = { tex, niveles: 0, filas: 1 };

  const dibujar = () => {
    const fuente = `${p.peso} ${Math.round(TH * 0.8)}px ${p.fuente}`;
    // tinta de cada candidato
    const prueba = document.createElement('canvas');
    prueba.width = TW; prueba.height = TH;
    const pg = prueba.getContext('2d', { willReadFrequently: true });
    const tinta = ch => {
      pg.clearRect(0, 0, TW, TH);
      pg.fillStyle = '#fff'; pg.font = fuente; pg.textAlign = 'center'; pg.textBaseline = 'middle';
      pg.fillText(ch, TW / 2, TH / 2 + 1);
      const d = pg.getImageData(0, 0, TW, TH).data;
      let s = 0;
      for (let i = 3; i < d.length; i += 4) s += d[i];
      return s / (255 * TW * TH);
    };
    const unicos = [...new Set(Array.from(p.caracteres))].filter(ch => ch !== ' ');
    const medidos = unicos.map(ch => ({ ch, t: tinta(ch) })).filter(m => m.t > 0.004).sort((a, b) => a.t - b.t);
    // se eligen `niveles` caracteres repartidos por tinta (no por posición en la lista)
    const n = Math.max(2, Math.min(p.niveles, medidos.length + 1));
    const rampa = [' '];
    const tMax = medidos.length ? medidos[medidos.length - 1].t : 1;
    for (let k = 1; k < n; k++) {
      const meta = tMax * k / (n - 1);
      let mejor = medidos[0];
      for (const m of medidos) if (Math.abs(m.t - meta) < Math.abs(mejor.t - meta)) mejor = m;
      rampa.push(mejor ? mejor.ch : '#');
    }
    const todos = [...rampa, ...BORDES];
    const filas = Math.ceil(todos.length / COLS_ATLAS);
    c.width = COLS_ATLAS * TW; c.height = filas * TH;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff'; g.font = fuente; g.textAlign = 'center'; g.textBaseline = 'middle';
    todos.forEach((ch, i) => g.fillText(ch, (i % COLS_ATLAS) * TW + TW / 2, Math.floor(i / COLS_ATLAS) * TH + TH / 2 + 1));
    tex.image = c;
    tex.dispose();          // el tamaño puede cambiar: se vuelve a subir entero
    tex.needsUpdate = true;
    estado.niveles = n;
    estado.filas = filas;
    estado.rampa = rampa.join('');
  };
  dibujar();
  // con la fuente del sitio la rampa cambia un poco: se vuelve a medir cuando llega
  if (document.fonts && document.fonts.load) {
    document.fonts.load(`${p.peso} 32px ${p.fuente}`).then(() => { dibujar(); estado.alCambiar && estado.alCambiar(); }).catch(() => {});
  }
  estado.redibujar = dibujar;
  return estado;
}

const quadVS = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Pasada A: una invocación por celda
const celdasFS = (w2) => /* glsl */`
uniform sampler2D tEscena;
uniform vec2 uPantalla, uCelda;
uniform float uNiveles, uBrillo, uContraste, uGamma, uUmbral, uBordes, uColor, uSaturacion, uIntensidad, uVariacion, uTiempo, uPicos;
uniform vec3 uTinte;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 muestra(vec2 uv) { return ${w2 ? 'textureLod(tEscena, uv, 0.0).rgb' : 'texture2D(tEscena, uv).rgb'}; }
void main() {
  vec2 celda = floor(gl_FragCoord.xy);
  vec2 uv = (celda + 0.5) * uCelda / uPantalla;
  vec2 d = 0.25 * uCelda / uPantalla;
  vec3 a = muestra(uv + vec2(-d.x,  d.y));
  vec3 b = muestra(uv + vec2( d.x,  d.y));
  vec3 c = muestra(uv + vec2(-d.x, -d.y));
  vec3 e = muestra(uv + vec2( d.x, -d.y));
  float la = lum(a), lb = lum(b), lc = lum(c), le = lum(e);
  vec3 pico = a;
  if (lb > lum(pico)) pico = b;
  if (lc > lum(pico)) pico = c;
  if (le > lum(pico)) pico = e;
  vec3 col = mix((a + b + c + e) * 0.25, pico, uPicos);
  float l = lum(col);
  float t = clamp(pow(max(l * uBrillo, 0.0), uGamma) * uContraste, 0.0, 1.0);
  float gx = (lb + le) - (la + lc);
  float gy = (la + lb) - (lc + le);
  float borde = length(vec2(gx, gy)) * uBordes / max(l * 2.0, 0.06);
  float idx = 0.0;
  if (t >= uUmbral) {
    if (borde > 0.9 && t > 0.12) {
      float ang = atan(gy, gx);
      if (ang < 0.0) ang += 3.14159265;
      idx = uNiveles + mod(floor(ang / 0.785398 + 0.5), 4.0);      // | \\ - /
    } else {
      float r = t * (uNiveles - 1.0);
      r += (hash(celda + floor(uTiempo * 6.0)) - 0.5) * uVariacion * 2.0;
      idx = clamp(floor(r + 0.5), 1.0, uNiveles - 1.0);
    }
  }
  vec3 tono = col / max(max(col.r, max(col.g, col.b)), 1e-4);
  tono = mix(vec3(lum(tono)), tono, uSaturacion);
  vec3 glifo = mix(uTinte, tono, uColor) * (0.3 + 0.95 * t) * uIntensidad;
  gl_FragColor = vec4(clamp(glifo, 0.0, 1.0), idx / 255.0);
}`;

// Pasada B: a resolución de pantalla
const pantallaFS = (w2) => /* glsl */`
uniform sampler2D tCeldas, tAtlas, tEscena;
uniform vec2 uPantalla, uCelda, uGrilla, uAtlas;
uniform float uRelleno, uGlow, uDifusion;
uniform vec3 uFondo;
void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 celda = floor(px / uCelda);
  vec2 local = fract(px / uCelda);
  vec4 c = texture2D(tCeldas, (celda + 0.5) / uGrilla);
  float idx = floor(c.a * 255.0 + 0.5);
  vec2 t = vec2(mod(idx, uAtlas.x), floor(idx / uAtlas.x));
  float m = idx > 0.5 ? texture2D(tAtlas, (t + vec2(local.x, 1.0 - local.y)) / uAtlas).r : 0.0;
  vec2 uv = px / uPantalla;
  vec3 escena = ${w2 ? 'textureLod(tEscena, uv, 0.0).rgb' : 'texture2D(tEscena, uv).rgb'};
  vec3 halo = ${w2 ? 'textureLod(tEscena, uv, uDifusion).rgb' : 'vec3(0.0)'};
  gl_FragColor = vec4(uFondo + c.rgb * m + escena * uRelleno + halo * uGlow, 1.0);
}`;

export function crearAscii(renderer, opciones = {}) {
  const p = { ...ASCII_POR_DEFECTO, ...opciones };
  const w2 = renderer.capabilities.isWebGL2;
  const atlas = crearAtlas(p);

  const escenaRT = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.UnsignedByteType,                // RGBA8: el formato que acepta cualquier navegador
    minFilter: w2 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: w2,                         // los mipmaps dan el halo
    depthBuffer: true,
  });
  const celdasRT = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    generateMipmaps: false, depthBuffer: false,
  });

  const comunes = { uPantalla: { value: new THREE.Vector2() }, uCelda: { value: new THREE.Vector2() } };
  const matA = new THREE.ShaderMaterial({
    vertexShader: quadVS, fragmentShader: celdasFS(w2), depthTest: false, depthWrite: false,
    uniforms: {
      ...comunes, tEscena: { value: escenaRT.texture },
      uNiveles: { value: 2 }, uBrillo: { value: 1 }, uContraste: { value: 1 }, uGamma: { value: 1 }, uUmbral: { value: 0 },
      uBordes: { value: 1 }, uColor: { value: 1 }, uSaturacion: { value: 1 }, uIntensidad: { value: 1 },
      uVariacion: { value: 0 }, uTiempo: { value: 0 }, uPicos: { value: 0.5 }, uTinte: { value: new THREE.Color() },
    },
  });
  const matB = new THREE.ShaderMaterial({
    vertexShader: quadVS, fragmentShader: pantallaFS(w2), depthTest: false, depthWrite: false,
    uniforms: {
      ...comunes, tCeldas: { value: celdasRT.texture }, tAtlas: { value: atlas.tex }, tEscena: { value: escenaRT.texture },
      uGrilla: { value: new THREE.Vector2() }, uAtlas: { value: new THREE.Vector2(COLS_ATLAS, 1) },
      uRelleno: { value: 0 }, uGlow: { value: 0 }, uDifusion: { value: 2 }, uFondo: { value: new THREE.Vector3(10 / 255, 10 / 255, 10 / 255) },
    },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matA);
  quad.frustumCulled = false;
  const escenaQuad = new THREE.Scene();
  escenaQuad.add(quad);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let W = 1, H = 1, PR = 1;
  const geo = { cols: 1, filas: 1, sx: 1, sy: 1, escalaPuntos: 0.25, altoRT: 1 };

  function aplicarUniforms() {
    const u = matA.uniforms;
    u.uNiveles.value = atlas.niveles;
    u.uBrillo.value = p.brillo; u.uContraste.value = p.contraste; u.uGamma.value = p.gamma;
    u.uUmbral.value = p.umbral; u.uBordes.value = p.bordes; u.uColor.value = p.color;
    u.uSaturacion.value = p.saturacion; u.uIntensidad.value = p.intensidad; u.uVariacion.value = p.variacion; u.uPicos.value = p.picos;
    u.uTinte.value.set(p.tinte);
    const v = matB.uniforms;
    v.uRelleno.value = p.relleno; v.uGlow.value = w2 ? p.glow : 0; v.uDifusion.value = p.difusion;
    v.uAtlas.value.set(COLS_ATLAS, atlas.filas);
  }

  function redimensionar(w, h, pr) {
    W = w; H = h; PR = pr;
    const cw = p.celda * p.proporcion, ch = p.celda;
    geo.cols = Math.ceil(w / cw);
    geo.filas = Math.ceil(h / ch);
    geo.sx = Math.max(1, Math.round(p.submuestreo));
    geo.sy = Math.max(1, Math.round(p.submuestreo / p.proporcion)); // texeles casi cuadrados
    escenaRT.setSize(geo.cols * geo.sx, geo.filas * geo.sy);
    celdasRT.setSize(geo.cols, geo.filas);
    geo.altoRT = geo.filas * geo.sy;
    geo.escalaPuntos = geo.altoRT / h;               // píxeles de escena por px CSS
    comunes.uPantalla.value.set(w * pr, h * pr);
    comunes.uCelda.value.set(cw * pr, ch * pr);
    matB.uniforms.uGrilla.value.set(geo.cols, geo.filas);
  }

  atlas.alCambiar = aplicarUniforms;
  aplicarUniforms();

  return {
    params: p,
    geo,
    get rampa() { return atlas.rampa; },
    redimensionar,
    // cambia parámetros en vivo (panel de ajustes)
    ajustar(nuevos) {
      const antes = { ...p };
      Object.assign(p, nuevos);
      if (p.caracteres !== antes.caracteres || p.niveles !== antes.niveles || p.fuente !== antes.fuente || p.peso !== antes.peso) atlas.redibujar();
      if (p.celda !== antes.celda || p.proporcion !== antes.proporcion || p.submuestreo !== antes.submuestreo) redimensionar(W, H, PR);
      aplicarUniforms();
    },
    render(scene, camera, tiempo) {
      matA.uniforms.uTiempo.value = tiempo;
      renderer.setRenderTarget(escenaRT);
      renderer.clear();
      renderer.render(scene, camera);
      quad.material = matA;
      renderer.setRenderTarget(celdasRT);
      renderer.render(escenaQuad, ortho);
      quad.material = matB;
      renderer.setRenderTarget(null);
      renderer.render(escenaQuad, ortho);
    },
    completo() {
      const gl = renderer.getContext();
      try {
        for (const rt of [escenaRT, celdasRT]) {
          renderer.setRenderTarget(rt);
          renderer.clear();
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
        }
        return true;
      } catch (_) {
        return false;
      } finally {
        renderer.setRenderTarget(null);
      }
    },
    dispose() {
      escenaRT.dispose(); celdasRT.dispose(); matA.dispose(); matB.dispose(); atlas.tex.dispose(); quad.geometry.dispose();
    },
  };
}
