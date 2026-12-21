/* ==========================================================================
   Evolutiva Norte — interacciones
   Sin dependencias. Cada bloque es independiente del resto.
   ========================================================================== */

const CONFIG = {
  // Número de WhatsApp en formato internacional, solo dígitos.
  whatsapp: '5493816487967',

  // Opcional: URL que recibe cada consulta del formulario por POST (JSON).
  // Sirve con Formspree, un webhook o una API propia. Si queda vacío,
  // la consulta se envía únicamente por WhatsApp.
  formEndpoint: '',
};

const NECESIDADES = {
  casa: 'Construcción de casa desde cero',
  refaccion: 'Refacción / Ampliación',
  presupuesto: 'Presupuesto de obra',
  otra: 'Otra consulta',
};

document.documentElement.classList.add('js');

/* ---------- Medición: función central de eventos ----------
   Uso: trackEvent('nombre_evento', { dato: 'valor' })
   - Siempre deja el evento en window.dataLayer (sirve para Google Tag
     Manager si algún día se agrega).
   - Si está activo Cloudflare Zaraz (zaraz.track) o gtag, también lo envía ahí.
   - Cloudflare Web Analytics (el beacon del <head>) mide visitas y
     rendimiento pero no recibe eventos personalizados: para ver estos
     clics en Cloudflare hay que activar Zaraz.
   - En desarrollo (localhost, archivo local o ?debug=1) los muestra en consola.
   Nunca rompe la página: si no hay ningún servicio activo, no pasa nada. */
const MODO_DEBUG = /^(localhost|127\.0\.0\.1|)$/.test(location.hostname)
  || location.protocol === 'file:'
  || new URLSearchParams(location.search).has('debug');

function trackEvent(eventName, payload = {}) {
  const datos = { ...payload, pagina: location.pathname };
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: eventName, ...datos });
  } catch (e) { /* sin dataLayer */ }
  try {
    if (window.zaraz && typeof window.zaraz.track === 'function') window.zaraz.track(eventName, datos);
  } catch (e) { /* Zaraz no disponible */ }
  try {
    if (typeof window.gtag === 'function') window.gtag('event', eventName, datos);
  } catch (e) { /* gtag no disponible */ }
  if (MODO_DEBUG) console.info('[trackEvent]', eventName, datos);
}
window.trackEvent = trackEvent;

document.addEventListener('DOMContentLoaded', () => {
  initHeader();
  initMedicion();
  initAtajosDeNecesidad();
  initFormulario();
  initGaleria();
  initObras();
  initReveal();
  document.getElementById('year').textContent = new Date().getFullYear();
});

/* ---------- Encabezado y menú móvil ---------- */
function initHeader() {
  const header = document.getElementById('header');
  const toggle = document.getElementById('nav-toggle');
  const nav = document.getElementById('nav');

  const cerrar = () => {
    nav.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Abrir menú');
  };

  toggle.addEventListener('click', () => {
    const abierto = nav.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(abierto));
    toggle.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
  });

  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) cerrar();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) {
      cerrar();
      toggle.focus();
    }
  });

  const alScrollear = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
  alScrollear();
  window.addEventListener('scroll', alScrollear, { passive: true });
}

/* ---------- Clics que se miden ----------
   - Cualquier enlace a WhatsApp  → click_whatsapp (con la sección)
   - Cualquier enlace tel:        → click_telefono (con la sección)
   - Elementos con data-track     → el nombre de evento indicado */
function seccionDe(el) {
  const marcada = el.closest('[data-track-seccion]');
  if (marcada) return marcada.dataset.trackSeccion;
  if (el.closest('footer')) return 'pie';
  if (el.closest('header')) return 'encabezado';
  const seccion = el.closest('section[id]');
  return seccion ? seccion.id : 'otra';
}

function initMedicion() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('a, button');
    if (!el) return;
    const href = el.getAttribute('href') || '';
    const seccion = seccionDe(el);

    if (/wa\.me|api\.whatsapp\.com/.test(href)) trackEvent('click_whatsapp', { seccion });
    else if (href.startsWith('tel:')) trackEvent('click_telefono', { seccion });
    else if (el.dataset.track) trackEvent(el.dataset.track, { seccion });
  });
}

/* ---------- Enlaces de servicios que preseleccionan la necesidad ---------- */
function initAtajosDeNecesidad() {
  document.querySelectorAll('[data-necesidad]').forEach((link) => {
    link.addEventListener('click', () => {
      const form = document.getElementById('form-turno');
      const opcion = form && form.querySelector(`input[name="necesidad"][value="${link.dataset.necesidad}"]`);
      if (!opcion) return;
      opcion.checked = true;
      opcion.dispatchEvent(new Event('change', { bubbles: true }));
      form.dispatchEvent(new CustomEvent('ir-a-paso', { detail: 1 }));
    });
  });
}

/* ---------- Formulario en 2 pasos ---------- */
function initFormulario() {
  const form = document.getElementById('form-turno');
  const exito = document.getElementById('form-success');
  if (!form) return;

  const pasos = Array.from(form.querySelectorAll('.wizard__step'));
  const barras = Array.from(form.querySelectorAll('.wizard__bar'));

  // Cada regla devuelve un mensaje de error, o '' si el dato es válido.
  const reglas = {
    necesidad: (v) => (v ? '' : 'Elegí qué necesitás.'),
    zona: (v) => (v ? '' : 'Elegí la zona de la obra.'),
    nombre: (v) => (v.trim().length >= 2 ? '' : 'Ingresá tu nombre.'),
    telefono: (v) => {
      const digitos = v.replace(/\D/g, '');
      if (!digitos) return 'Ingresá un teléfono para poder contactarte.';
      if (/[^\d\s()+-]/.test(v)) return 'Usá solo números, espacios o guiones.';
      return digitos.length >= 8 && digitos.length <= 15
        ? ''
        : 'Revisá el número: incluí la característica (ej.: 381 555 1234).';
    },
  };
  const camposPorPaso = { 1: ['necesidad', 'zona'], 2: ['nombre', 'telefono'] };

  const valorDe = (nombre) => new FormData(form).get(nombre) || '';
  const nodoDe = (nombre) => {
    const control = form.elements[nombre];
    return control instanceof RadioNodeList ? control[0] : control;
  };

  const validar = (nombre) => {
    const control = form.elements[nombre];
    const campo = nodoDe(nombre).closest('.field');
    const mensaje = reglas[nombre](valorDe(nombre));

    campo.classList.toggle('is-invalid', Boolean(mensaje));
    campo.classList.toggle('is-valid', !mensaje);
    campo.querySelector('.field__error').textContent = mensaje;
    if (!(control instanceof RadioNodeList)) {
      control.setAttribute('aria-invalid', String(Boolean(mensaje)));
    }
    return !mensaje;
  };

  const validarPaso = (n) => {
    const invalidos = camposPorPaso[n].filter((nombre) => !validar(nombre));
    if (invalidos.length) {
      nodoDe(invalidos[0]).focus();
      trackEvent('form_error_validacion', { paso: n, campos: invalidos.join(',') });
    }
    return !invalidos.length;
  };

  const irAPaso = (n, enfocar = true) => {
    pasos.forEach((paso) => { paso.hidden = Number(paso.dataset.step) !== n; });
    barras.forEach((barra) => barra.classList.toggle('is-active', Number(barra.dataset.bar) <= n));
    if (n === 2) {
      document.getElementById('wizard-resumen').textContent =
        `${NECESIDADES[valorDe('necesidad')]} · ${valorDe('zona')}`;
    }
    if (enfocar) {
      const destino = n === 2 ? document.getElementById('paso2-titulo') : nodoDe('necesidad');
      destino.focus({ preventScroll: true });
      form.closest('.booking__card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Validación en vivo: al salir del campo, y mientras se corrige un error.
  Object.keys(reglas).forEach((nombre) => {
    const control = form.elements[nombre];
    const nodos = control instanceof RadioNodeList ? Array.from(control) : [control];
    nodos.forEach((nodo) => {
      nodo.addEventListener('change', () => validar(nombre));
      if (nodo.type === 'text' || nodo.type === 'tel') {
        nodo.addEventListener('blur', () => { if (nodo.value) validar(nombre); });
        nodo.addEventListener('input', () => {
          if (nodo.closest('.field').classList.contains('is-invalid')) validar(nombre);
        });
      }
    });
  });

  form.querySelector('[data-paso-siguiente]').addEventListener('click', () => {
    if (!validarPaso(1)) return;
    trackEvent('form_paso_1_completo', { necesidad: valorDe('necesidad'), zona: valorDe('zona') });
    irAPaso(2);
  });

  form.querySelector('[data-paso-anterior]').addEventListener('click', () => {
    trackEvent('form_volver_paso_1');
    irAPaso(1);
  });

  // Desde los enlaces de servicios: volver al paso 1 sin robar el foco.
  form.addEventListener('ir-a-paso', (e) => {
    if (!form.hidden) irAPaso(e.detail, false);
  });

  // Enter en el paso 1 avanza en lugar de enviar.
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !pasos[0].hidden && e.target.tagName === 'INPUT') {
      e.preventDefault();
      form.querySelector('[data-paso-siguiente]').click();
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validarPaso(1)) { irAPaso(1); return; }
    if (!validarPaso(2)) return;

    const datos = Object.fromEntries(new FormData(form));
    if (datos.empresa) return; // campo trampa completado: es un bot
    delete datos.empresa;
    datos.necesidad = NECESIDADES[datos.necesidad];

    const urlWhatsApp = armarLinkWhatsApp(datos);

    // Abrir WhatsApp en el mismo clic: si se espera al servidor, el
    // navegador bloquea la pestaña nueva.
    window.open(urlWhatsApp, '_blank', 'noopener');
    trackEvent('form_envio_whatsapp', { necesidad: datos.necesidad, zona: datos.zona });
    trackEvent('generate_lead', { canal: 'whatsapp', origen: 'formulario', necesidad: datos.necesidad, zona: datos.zona });

    if (CONFIG.formEndpoint) {
      fetch(CONFIG.formEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(datos),
      }).catch(() => { /* sin conexión: la consulta igual salió por WhatsApp */ });
    }

    document.getElementById('success-nombre').textContent = datos.nombre.trim().split(' ')[0];
    document.getElementById('success-wa').href = urlWhatsApp;

    form.hidden = true;
    exito.hidden = false;
    exito.focus();
  });

  document.getElementById('success-reset').addEventListener('click', () => {
    form.reset();
    form.querySelectorAll('.field').forEach((c) => c.classList.remove('is-valid', 'is-invalid'));
    exito.hidden = true;
    form.hidden = false;
    irAPaso(1);
  });
}

function armarLinkWhatsApp(datos) {
  const lineas = [
    'Hola Evolutiva Norte, quiero hacer una consulta.',
    '',
    `Necesito: ${datos.necesidad}`,
    `Zona: ${datos.zona}`,
    `Nombre: ${datos.nombre.trim()}`,
    `Teléfono: ${datos.telefono.trim()}`,
  ];
  return `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(lineas.join('\n'))}`;
}

/* ---------- Galería: visor de fotos a pantalla completa ---------- */
function initGaleria() {
  const visor = document.getElementById('lightbox');
  if (!visor || typeof visor.showModal !== 'function') return;

  const imagen = document.getElementById('lightbox-img');
  const fuenteWebp = document.getElementById('lightbox-webp');
  const pie = document.getElementById('lightbox-caption');
  let fotos = [];   // fotos de la obra abierta: el visor recorre solo esa obra
  let actual = 0;

  const mostrar = (i) => {
    actual = (i + fotos.length) % fotos.length;
    const alt = fotos[actual].querySelector('img').alt;
    // Cada foto tiene su versión WebP al lado del JPG; el JPG queda de respaldo
    if (fuenteWebp) fuenteWebp.srcset = fotos[actual].href.replace(/\.jpg$/, '.webp');
    imagen.src = fotos[actual].href;
    imagen.alt = alt;
    pie.textContent = `${alt} (${actual + 1} de ${fotos.length})`;
  };

  document.querySelectorAll('[data-obra]').forEach((obra) => {
    const grupo = Array.from(obra.querySelectorAll('[data-lightbox]'));
    const abrir = obra.querySelector('[data-abrir-galeria]');
    if (!grupo.length || !abrir) return;
    abrir.addEventListener('click', () => {
      fotos = grupo;
      mostrar(Number(obra.dataset.fotoActual) || 0);
      visor.showModal();
      trackEvent('ver_fotos_obra', { obra: obra.querySelector('h3').textContent });
    });
  });

  visor.addEventListener('click', (e) => {
    const accion = e.target.closest('[data-accion]')?.dataset.accion;
    if (accion === 'anterior') mostrar(actual - 1);
    else if (accion === 'siguiente') mostrar(actual + 1);
    else if (accion === 'cerrar' || e.target === visor) visor.close();
  });

  visor.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') mostrar(actual - 1);
    if (e.key === 'ArrowRight') mostrar(actual + 1);
  });

  // Deslizar con el dedo para cambiar de foto
  let inicioX = null;
  visor.addEventListener('touchstart', (e) => { inicioX = e.touches[0].clientX; }, { passive: true });
  visor.addEventListener('touchend', (e) => {
    if (inicioX === null) return;
    const dx = e.changedTouches[0].clientX - inicioX;
    if (Math.abs(dx) > 50) mostrar(actual + (dx < 0 ? 1 : -1));
    inicioX = null;
  });
}

/* ---------- Carrusel de obras ----------
   Muestra una obra por vez y, dentro de cada obra, va pasando sus fotos
   (una cada 2,5 s). Al terminar las fotos de una obra pasa a la siguiente. */
function initObras() {
  const carrusel = document.querySelector('[data-obras]');
  if (!carrusel) return;
  const obras = Array.from(carrusel.querySelectorAll('[data-obra]'));
  const barras = Array.from(carrusel.querySelectorAll('.obras__barras i'));
  const numero = carrusel.querySelector('[data-obras-actual]');
  const botonPausa = carrusel.querySelector('[data-obras-accion="pausa"]');
  const visor = document.getElementById('lightbox');
  const FOTO_MS = 2500;
  const sinMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Fotos de cada obra: la portada y después el resto (se cargan cuando hacen falta)
  const datos = obras.map((obra) => {
    const portada = obra.querySelector('.obra__foto');
    // La fuente JPG para celular (la WebP equivalente muestra la misma foto)
    const fuenteMovil = obra.querySelector('picture source[media]:not([type])');
    // En celular la portada de algunas obras es otra foto (<picture>): esa es la que no se repite
    const repetidas = (fuenteMovil && window.matchMedia(fuenteMovil.media).matches)
      ? [fuenteMovil.srcset.split(' ')[0]]
      : [portada.getAttribute('src')];
    const enlaces = Array.from(obra.querySelectorAll('[data-lightbox]'));
    const fotos = [{ img: portada, indice: Math.max(0, enlaces.findIndex((a) => repetidas.includes(a.querySelector('img').getAttribute('src')))) }];
    enlaces.forEach((a, indice) => {
      const origen = a.querySelector('img');
      if (repetidas.includes(origen.getAttribute('src'))) return;
      fotos.push({ origen, indice, img: null });
    });
    portada.classList.add('is-shown');
    return { obra, fotos, actual: 0 };
  });

  const crearFoto = (dato, f) => {
    if (f.img) return f.img;
    const picture = document.createElement('picture');
    const webp = f.origen.parentElement.querySelector('source[type="image/webp"]');
    if (webp) {
      const fuente = document.createElement('source');
      fuente.type = 'image/webp';
      fuente.sizes = '(min-width: 1200px) 1140px, 100vw';
      fuente.srcset = webp.getAttribute('srcset');
      picture.append(fuente);
    }
    const img = document.createElement('img');
    img.className = 'obra__foto';
    img.alt = f.origen.alt;
    img.decoding = 'async';
    img.sizes = '(min-width: 1200px) 1140px, 100vw';
    img.srcset = f.origen.getAttribute('srcset');
    img.src = f.origen.getAttribute('src');
    picture.append(img);
    dato.obra.querySelector('.obra__info').before(picture);
    f.img = img;
    return img;
  };

  let actual = 0;
  let pausadoPorUsuario = sinMovimiento;
  let visible = false;
  let temporizador = null;
  let restante = FOTO_MS;
  let inicio = 0;

  const corriendo = () => !pausadoPorUsuario && visible && !(visor && visor.open);

  const programar = () => {
    clearTimeout(temporizador);
    carrusel.classList.toggle('is-paused', !corriendo());
    if (!corriendo()) return;
    inicio = Date.now();
    temporizador = setTimeout(siguienteFoto, restante);
  };

  const detener = () => {
    if (temporizador && corriendo()) restante -= Date.now() - inicio;
    clearTimeout(temporizador);
    temporizador = null;
  };

  const mostrarFoto = (dato, i) => {
    dato.actual = i;
    dato.fotos.forEach((f, n) => { if (f.img) f.img.classList.toggle('is-shown', n === i); });
    crearFoto(dato, dato.fotos[i]).classList.add('is-shown');
    dato.obra.dataset.fotoActual = String(dato.fotos[i].indice);
    const proxima = dato.fotos[i + 1];
    if (proxima) crearFoto(dato, proxima);   // precarga la que sigue
  };

  const siguienteFoto = () => {
    const dato = datos[actual];
    restante = FOTO_MS;
    if (dato.actual + 1 < dato.fotos.length) {
      mostrarFoto(dato, dato.actual + 1);
      programar();
    } else {
      ir(actual + 1);
    }
  };

  const ir = (i) => {
    actual = (i + obras.length) % obras.length;
    datos.forEach((dato, n) => {
      const activa = n === actual;
      dato.obra.classList.toggle('is-active', activa);
      dato.obra.setAttribute('aria-hidden', String(!activa));
      dato.obra.querySelectorAll('button').forEach((b) => { b.tabIndex = activa ? 0 : -1; });
      if (activa) {
        dato.fotos[0].img.loading = 'eager';
        mostrarFoto(dato, 0);
      }
    });
    carrusel.style.setProperty('--obras-tiempo', `${datos[actual].fotos.length * FOTO_MS}ms`);
    barras.forEach((barra, n) => {
      barra.classList.remove('is-active');
      barra.classList.toggle('is-done', n < actual);
    });
    void carrusel.offsetWidth;            // reinicia la animación de la barra
    barras[actual]?.classList.add('is-active');
    numero.textContent = String(actual + 1).padStart(2, '0');
    restante = FOTO_MS;
    programar();
  };

  carrusel.addEventListener('click', (e) => {
    const accion = e.target.closest('[data-obras-accion]')?.dataset.obrasAccion;
    if (accion === 'anterior') ir(actual - 1);
    else if (accion === 'siguiente') ir(actual + 1);
    else if (accion === 'pausa') {
      if (pausadoPorUsuario) { pausadoPorUsuario = false; programar(); }
      else { detener(); pausadoPorUsuario = true; programar(); }
      botonPausa.setAttribute('aria-label', pausadoPorUsuario ? 'Reanudar el pase automático' : 'Pausar el pase automático');
    }
  });

  // Deslizar con el dedo
  let inicioX = null;
  carrusel.addEventListener('touchstart', (e) => { inicioX = e.touches[0].clientX; }, { passive: true });
  carrusel.addEventListener('touchend', (e) => {
    if (inicioX === null) return;
    const dx = e.changedTouches[0].clientX - inicioX;
    if (Math.abs(dx) > 50) ir(actual + (dx < 0 ? 1 : -1));
    inicioX = null;
  });

  // Solo pasa solo cuando está a la vista y con el visor cerrado
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entrada]) => {
      if (entrada.isIntersecting === visible) return;
      if (!entrada.isIntersecting) detener();
      visible = entrada.isIntersecting;
      programar();
    }, { threshold: 0.4 }).observe(carrusel);
  } else {
    visible = true;
  }
  if (visor) {
    visor.addEventListener('close', programar);
    new MutationObserver(() => { if (visor.open) { detener(); programar(); } })
      .observe(visor, { attributes: true, attributeFilter: ['open'] });
  }

  ir(0);
}

/* ---------- Aparición suave al hacer scroll ---------- */
function initReveal() {
  const elementos = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    elementos.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const observador = new IntersectionObserver(
    (entradas) => {
      entradas.forEach((entrada) => {
        if (entrada.isIntersecting) {
          entrada.target.classList.add('is-visible');
          observador.unobserve(entrada.target);
        }
      });
    },
    { rootMargin: '0px 0px -8% 0px' }
  );
  elementos.forEach((el) => observador.observe(el));
}
