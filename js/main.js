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

// Con ?revisar en la dirección se muestran los textos [PENDIENTE DE CONFIRMAR].
if (new URLSearchParams(location.search).has('revisar')) {
  document.documentElement.classList.add('ver-pendientes');
}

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
  const galerias = Array.from(document.querySelectorAll('.gallery'));
  if (!visor || !galerias.length) return;
  const puedeAbrir = typeof visor.showModal === 'function';

  const imagen = document.getElementById('lightbox-img');
  const pie = document.getElementById('lightbox-caption');
  const VISIBLES_ESCRITORIO = 5;
  const iconoZoom = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.200-4.200M11 8.500v5M8.500 11h5"/></svg>';
  const iconoFotos = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.500"/><circle cx="9" cy="10" r="1.700"/><path d="m21 16-5-5-8 8"/></svg>';

  let fotos = [];   // fotos de la galería abierta: el visor recorre solo esa obra
  let actual = 0;

  const mostrar = (i) => {
    actual = (i + fotos.length) % fotos.length;
    const alt = fotos[actual].querySelector('img').alt;
    imagen.src = fotos[actual].href;
    imagen.alt = alt;
    pie.textContent = `${alt} (${actual + 1} de ${fotos.length})`;
  };

  const abrir = (grupo, i) => {
    fotos = grupo;
    mostrar(i);
    visor.showModal();
  };

  galerias.forEach((galeria) => {
    const grupo = Array.from(galeria.querySelectorAll('[data-lightbox]'));
    if (!grupo.length) return;

    grupo.forEach((foto, i) => {
      foto.insertAdjacentHTML('beforeend', `<span class="gallery__zoom" aria-hidden="true">${iconoZoom}</span>`);
      if (puedeAbrir) {
        foto.addEventListener('click', (e) => {
          e.preventDefault();
          abrir(grupo, i);
        });
      }
    });

    // En escritorio se ven 5 fotos; la quinta avisa cuántas quedan
    const restantes = grupo.length - VISIBLES_ESCRITORIO;
    if (restantes > 0) {
      grupo[VISIBLES_ESCRITORIO - 1].insertAdjacentHTML('beforeend',
        `<span class="gallery__more" aria-hidden="true"><strong>+${restantes}</strong><span>fotos más</span></span>`);
    }

    // Barra con puntos (carrusel) y botón para ver todas
    const barra = document.createElement('div');
    barra.className = 'gallery-bar';
    barra.innerHTML = `<div class="gallery-bar__dots" aria-hidden="true">${grupo.map(() => '<i></i>').join('')}</div>` +
      `<button class="gallery-bar__btn" type="button">${iconoFotos}Ver las ${grupo.length} fotos</button>`;
    galeria.after(barra);
    const puntos = Array.from(barra.querySelectorAll('.gallery-bar__dots i'));
    barra.querySelector('button').addEventListener('click', () => {
      if (puedeAbrir) abrir(grupo, 0);
      else window.location.href = grupo[0].href;
    });

    const marcarPunto = () => {
      const paso = grupo[1] ? grupo[1].offsetLeft - grupo[0].offsetLeft : 1;
      const i = Math.min(grupo.length - 1, Math.round(galeria.scrollLeft / (paso || 1)));
      puntos.forEach((p, n) => p.classList.toggle('is-active', n === i));
    };
    marcarPunto();
    galeria.addEventListener('scroll', marcarPunto, { passive: true });
  });

  if (!puedeAbrir) return;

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
