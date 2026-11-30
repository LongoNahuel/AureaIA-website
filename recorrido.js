/* ==========================================================================
   Recorrido: desplazamiento orgánico en 3D (vertical, horizontal y profundidad)
   - Scroll suave con inercia (Lenis).
   - Casos de Éxito: en computadoras la sección se fija y el scroll vertical
     mueve una pista horizontal; cada tarjeta gira y se aleja según su lugar,
     como un carrusel en 3D. En celulares y tablets la pista se desliza con el
     dedo (scroll horizontal nativo con imán).
   - Cada elemento (títulos, servicios, bloques, pasos, formulario, pie) se
     mueve por su cuenta en X, Y y Z: llega desde el fondo, queda plano para
     leerse y pasa al lado de la cámara hacia su costado.
   - Respeta "reducir movimiento": sin inercia ni giros.
   Usa las propiedades translate / rotate / scale (no transform), así no choca
   con las animaciones de aparición de script.js.
   ========================================================================== */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const suave = t => t * t * (3 - 2 * t);
  const estado = { horizontal: 0, modo: 'vertical' };
  window.AureaRecorrido = estado;

  // ---------- Scroll suave ----------
  let lenis = null;
  if (!reduce && typeof window.Lenis === 'function') {
    lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: true, gestureOrientation: 'both' });
    window.AureaLenis = lenis;
  }
  const irA = (y) => (lenis ? lenis.scrollTo(y, { duration: 1.2 }) : window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' }));
  window.AureaIrA = (destino) => {
    const el = typeof destino === 'string' ? document.querySelector(destino) : destino;
    if (el) irA(el.getBoundingClientRect().top + window.scrollY);
  };

  // ---------- Casos de Éxito: pista horizontal ----------
  const sec = document.getElementById('historias');
  const cont = sec && sec.querySelector(':scope > .container');
  const cabecera = cont && cont.querySelector('.section-header');
  const grid = cont && cont.querySelector('.portfolio-grid');
  let modo = 'vertical';
  let pin = null, vista = null, intro = null, pista = null;
  let slides = [], centros = [], dist = 0;

  const elegirModo = () => {
    if (!grid) return 'vertical';
    if (!reduce && !coarse && window.innerWidth >= 1100 && window.innerHeight >= 640) return 'h3d';
    if (reduce && !coarse) return 'vertical';   // con "reducir movimiento" y mouse: la grilla de siempre
    return 'deslizar';
  };

  function armar(m) {
    modo = m;
    estado.modo = m;
    if (m === 'vertical') return;
    if (m === 'h3d') {
      sec.classList.add('h3d');
      pin = document.createElement('div');
      pin.className = 'h3d-pin';
      vista = document.createElement('div');
      vista.className = 'h3d-vista';
      intro = document.createElement('div');
      intro.className = 'h3d-intro';
      intro.append(cabecera);
      intro.insertAdjacentHTML('beforeend', '<p class="h3d-pista" aria-hidden="true">Seguí bajando para recorrer los casos <span>→</span></p>');
      grid.prepend(intro);
      vista.append(grid);
      pin.append(vista);
      sec.append(pin);
      medir();
    } else if (m === 'deslizar') {
      sec.classList.add('h-deslizar');
      pista = document.createElement('p');
      pista.className = 'h-deslizar-pista';
      pista.setAttribute('aria-hidden', 'true');
      pista.innerHTML = 'Deslizá para ver más casos <span>→</span>';
      cabecera.after(pista);
      grid.setAttribute('data-lenis-prevent-wheel', '');
      grid.addEventListener('scroll', inclinarDeslizar, { passive: true });
      inclinarDeslizar();
    }
  }

  function desarmar() {
    if (modo === 'h3d') {
      cont.prepend(cabecera);
      cont.append(grid);
      vista.style.transform = vista.style.opacity = '';
      intro.remove(); pin.remove();
      sec.classList.remove('h3d');
      sec.style.height = '';
      grid.style.translate = '';
    } else if (modo === 'deslizar') {
      pista.remove();
      sec.classList.remove('h-deslizar');
      grid.removeAttribute('data-lenis-prevent-wheel');
      grid.removeEventListener('scroll', inclinarDeslizar);
    }
    grid.querySelectorAll('.portfolio-card').forEach(c => { c.style.translate = c.style.rotate = c.style.scale = c.style.opacity = ''; });
    modo = 'vertical';
  }

  function medir() {
    if (modo !== 'h3d') return;
    const c = cont.getBoundingClientRect();
    const margen = Math.max(24, c.left + parseFloat(getComputedStyle(cont).paddingLeft || 0));
    grid.style.setProperty('--h3d-margen', `${margen}px`);
    slides = [...grid.children];
    dist = Math.max(0, grid.offsetWidth - window.innerWidth);
    sec.style.height = `${window.innerHeight + dist}px`;
    centros = slides.map(s => s.offsetLeft + s.offsetWidth / 2);
  }

  let ultimo = '';
  function moverPista(vel) {
    const r = sec.getBoundingClientRect();
    const total = sec.offsetHeight - window.innerHeight;
    const p = total > 0 ? clamp(-r.top / total, 0, 1) : 0;
    estado.horizontal = p;
    const x = -p * dist;
    const clave = `${x.toFixed(1)}|${vel.toFixed(1)}`;
    if (clave === ultimo) return;
    ultimo = clave;
    grid.style.translate = `${x.toFixed(1)}px 0 0`;
    const vw = window.innerWidth;
    const inercia = clamp(vel * 0.35, -6, 6);          // las tarjetas se inclinan hacia donde vas
    slides.forEach((s, i) => {
      const d = (centros[i] + x - vw / 2) / (vw * 0.7);  // -1 a la izquierda, 0 al centro, 1 a la derecha
      const ad = Math.min(Math.abs(d), 1.6);
      s.style.translate = `0 ${(ad * ad * 22).toFixed(1)}px ${(-ad * 190).toFixed(1)}px`;
      s.style.rotate = `y ${(-clamp(d, -1.4, 1.4) * 15 - inercia).toFixed(2)}deg`;
      s.style.opacity = (1 - clamp(ad - 0.95, 0, 0.55)).toFixed(3);
    });
  }

  // en el modo táctil la pista es un scroll horizontal nativo; solo se escala la tarjeta de los costados
  function inclinarDeslizar() {
    if (reduce) return;
    const vw = grid.clientWidth, sl = grid.scrollLeft;
    grid.querySelectorAll('.portfolio-card').forEach(c => {
      const d = clamp((c.offsetLeft + c.offsetWidth / 2 - sl - vw / 2) / vw, -1, 1);
      c.style.scale = (1 - Math.abs(d) * 0.07).toFixed(3);
      c.style.opacity = (1 - Math.abs(d) * 0.35).toFixed(3);
      c.style.translate = `0 ${(Math.abs(d) * 14).toFixed(1)}px`;
    });
  }

  // con el teclado (Tab) se lleva el scroll hasta la tarjeta enfocada
  grid && grid.addEventListener('focusin', (e) => {
    if (modo !== 'h3d') return;
    const s = e.target.closest('.portfolio-card, .h3d-intro');
    const i = slides.indexOf(s);
    if (i < 0 || dist <= 0) return;
    const p = clamp((centros[i] - window.innerWidth / 2) / dist, 0, 1);
    const top = sec.getBoundingClientRect().top + window.scrollY;
    irA(top + p * (sec.offsetHeight - window.innerHeight));
  });

  // ---------- Cada elemento navega en X, Y y Z según el scroll ----------
  // Llega desde el fondo y desde su costado, queda plano mientras se lee, y al
  // seguir bajando pasa al lado de la cámara hacia afuera (izquierda o derecha
  // según de qué lado de la pantalla está). Todo depende de la posición del
  // scroll, no del tiempo: si te quedás quieto, la escena se queda quieta.
  const SELECTORES = [
    '.hero-text h1', '.hero-text .hero-sub', '.hero-text .hero-actions', '.hero-stats .stat', '.hero-foot .code-window',
    '#servicios .section-header > *', '#servicios .service-card',
    '#historias .section-header > *', '.portfolio-cta',
    '#a-medida .section-header > *', '#a-medida .cfg-block', '#a-medida .custom-steps li', '#a-medida .custom-params',
    '#contacto .contact-info > *', '#contacto .contact-form',
    '.footer-brand', '.footer-col', '.footer-bottom',
  ];
  const AMPLITUD = window.innerWidth < 768 ? 0.55 : 1;
  const PERSPECTIVA = window.innerWidth < 768 ? 800 : 1100;
  let elems = [];
  let maxScroll = 0;

  function medirElementos() {
    if (reduce) return;
    elems.forEach(o => { o.el.style.transform = ''; o.el.style.opacity = ''; });
    const sy = window.scrollY, vw = window.innerWidth;
    maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const lista = [...new Set(SELECTORES.flatMap(sel => [...document.querySelectorAll(sel)]))]
      // lo que está en la pista horizontal o en el panel fijo de "A medida" ya tiene su propio movimiento
      .filter(el => !el.closest('.h3d-pin, .h-deslizar .portfolio-grid, .custom-spec') && el.getClientRects().length);
    elems = lista.map((el, i) => {
      el.classList.add('r3d');
      const r = el.getBoundingClientRect();
      const dx = (r.left + r.width / 2 - vw / 2) / vw;          // -0,5 izquierda … 0,5 derecha
      return {
        el, top: r.top + sy, alto: r.height, dx,
        dir: Math.abs(dx) > 0.06 ? Math.sign(dx) : (i % 2 ? 1 : -1),
        entra: !el.closest('.hero'),                              // lo del inicio ya está a la vista al cargar
        ultimo: '',
      };
    });
  }

  function moverElementos() {
    const sy = window.scrollY, vh = window.innerHeight, k = AMPLITUD;
    for (const o of elems) {
      const top = o.top - sy, bottom = top + o.alto;
      if (bottom < -vh || top > vh * 2) continue;                 // lejos: no se toca
      // al final de la página lo último tiene que poder quedar plano
      const umbral = Math.max(vh * 0.66, o.top - maxScroll + 2);
      const e = o.entra ? suave(clamp((top - umbral) / (vh * 0.42), 0, 1)) : 0;
      const sa = suave(clamp((vh * 0.2 - bottom) / (vh * 0.42), 0, 1));
      let t = '', op = '';
      if (e > 0.001 || sa > 0.001) {
        const lat = (0.7 + Math.abs(o.dx) * 1.4) * k;
        const x = o.dir * (e * 130 + sa * 280) * lat;
        const y = (e * 80 - sa * 60) * k;
        const z = (-e * 680 + sa * 340) * k;
        const ry = o.dir * (-e * 26 + sa * 32) * k;               // al llegar mira al centro, al irse gira hacia afuera
        const rx = (e * 16 - sa * 12) * k;
        t = `perspective(${PERSPECTIVA}px) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
        op = Math.max(0, 1 - e * 0.85 - sa * 0.95).toFixed(3);
      }
      const clave = t + op;
      if (clave === o.ultimo) continue;
      o.ultimo = clave;
      o.el.style.transform = t;
      o.el.style.opacity = op;
    }
  }

  // la pista de casos también se "mete": llega desde el fondo y al terminar pasa de largo
  function sumergirPista() {
    const vh = window.innerHeight, r = sec.getBoundingClientRect();
    const e = suave(clamp(r.top / vh, 0, 1));
    const sa = suave(clamp((vh - r.bottom) / vh, 0, 1));
    if (e < 0.001 && sa < 0.001) { if (vista.style.transform) { vista.style.transform = ''; vista.style.opacity = ''; } return; }
    vista.style.transform = `perspective(1300px) translate3d(${(-e * 160 + sa * 220).toFixed(1)}px, ${(e * 60 - sa * 40).toFixed(1)}px, ${(-e * 720 + sa * 320).toFixed(1)}px) rotateY(${(e * 16 - sa * 20).toFixed(2)}deg) rotateX(${(e * 8 - sa * 6).toFixed(2)}deg)`;
    vista.style.opacity = Math.max(0, 1 - e * 0.7 - sa * 0.9).toFixed(3);
  }

  // ---------- Arranque ----------
  function aplicarModo() {
    const m = elegirModo();
    if (m !== modo) { desarmar(); armar(m); }
    else medir();
    ultimo = '';
    medirElementos();
  }
  if (!reduce) document.documentElement.classList.add('recorrido-3d');
  aplicarModo();
  const remedir = () => { medir(); ultimo = ''; medirElementos(); };
  window.addEventListener('load', remedir);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remedir);
  // si cambia el alto de la página (demos que crecen, imágenes que cargan) se vuelve a medir
  if ('ResizeObserver' in window) {
    let altoPrevio = 0, tr = 0;
    new ResizeObserver(() => {
      const alto = document.documentElement.scrollHeight;
      if (Math.abs(alto - altoPrevio) < 2) return;
      altoPrevio = alto;
      clearTimeout(tr); tr = setTimeout(remedir, 120);
    }).observe(document.body);
  }
  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(aplicarModo, 150); }, { passive: true });

  function cuadro(ahora) {
    if (lenis) lenis.raf(ahora);
    if (modo === 'h3d') { moverPista(lenis ? lenis.velocity : 0); sumergirPista(); }
    if (!reduce) moverElementos();
    requestAnimationFrame(cuadro);
  }
  requestAnimationFrame(cuadro);
})();
