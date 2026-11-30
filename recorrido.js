/* ==========================================================================
   Recorrido: desplazamiento orgánico en 3D (vertical, horizontal y profundidad)
   - Scroll suave con inercia (Lenis).
   - Casos de Éxito: en computadoras la sección se fija y el scroll vertical
     mueve una pista horizontal; cada tarjeta gira y se aleja según su lugar,
     como un carrusel en 3D. En celulares y tablets la pista se desliza con el
     dedo (scroll horizontal nativo con imán).
   - Las demás secciones entran y salen con profundidad y un leve corrimiento
     lateral, alternando el lado.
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

  // ---------- Secciones: entran y salen con profundidad ----------
  // dir: 1 llega desde la derecha, -1 desde la izquierda
  const MOVILES = [
    { sel: '.hero > .container', dir: -1, entra: false, sale: true },
    { sel: '#servicios > .container', dir: 1, entra: true, sale: true },
    { sel: '#a-medida > .container', dir: -1, entra: true, sale: true },
    { sel: '#contacto .contact-wrapper', dir: 1, entra: true, sale: false },
  ].map(m => ({ ...m, el: document.querySelector(m.sel), quieto: true })).filter(m => m.el);
  const AMPLITUD = window.innerWidth < 768 ? 0.5 : 1;

  function moverSecciones() {
    const vh = window.innerHeight;
    for (const m of MOVILES) {
      const r = m.el.getBoundingClientRect();
      const e = m.entra ? suave(clamp((r.top - vh * 0.3) / (vh * 0.7), 0, 1)) : 0;
      const s = m.sale ? suave(clamp((vh * 0.3 - r.bottom) / (vh * 0.7), 0, 1)) : 0;
      if (e === 0 && s === 0) {
        if (!m.quieto) { m.el.style.translate = m.el.style.rotate = m.el.style.opacity = ''; m.quieto = true; }
        continue;
      }
      m.quieto = false;
      const k = AMPLITUD;
      const x = m.dir * (e * 150 - s * 120) * k;
      const y = (e * 50 - s * 40) * k;
      const z = -(e * 280 + s * 240) * k;
      const rx = (e * 8 - s * 6) * k;                 // se inclina hacia atrás al entrar, hacia adelante al salir
      const ry = m.dir * (-e * 14 + s * 10) * k;      // y gira hacia el lado del que viene
      const ang = Math.hypot(rx, ry);
      m.el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px ${z.toFixed(1)}px`;
      m.el.style.rotate = ang > 0.01 ? `${(rx / ang).toFixed(3)} ${(ry / ang).toFixed(3)} 0 ${ang.toFixed(2)}deg` : '';
      m.el.style.opacity = (1 - e * 0.6 - s * 0.65).toFixed(3);
    }
  }

  // ---------- Arranque ----------
  function aplicarModo() {
    const m = elegirModo();
    if (m !== modo) { desarmar(); armar(m); }
    else medir();
    ultimo = '';
  }
  if (!reduce) document.documentElement.classList.add('recorrido-3d');
  aplicarModo();
  window.addEventListener('load', () => { medir(); ultimo = ''; });
  let t = 0;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(aplicarModo, 150); }, { passive: true });

  function cuadro(ahora) {
    if (lenis) lenis.raf(ahora);
    if (modo === 'h3d') moverPista(lenis ? lenis.velocity : 0);
    if (!reduce) moverSecciones();
    requestAnimationFrame(cuadro);
  }
  requestAnimationFrame(cuadro);
})();
