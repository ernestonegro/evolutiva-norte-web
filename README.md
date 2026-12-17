# Evolutiva Norte — sitio web

Sitio corporativo de una sola página para la constructora Evolutiva Norte (Tucumán).
HTML, CSS y JavaScript sin dependencias ni paso de compilación.

## Estructura

```
index.html        Contenido y secciones
css/styles.css    Estilos (mobile-first, variables de color en :root)
js/main.js        Menú, medición (trackEvent), formulario en 2 pasos, galería
assets/           Favicon e imágenes
```

## Verlo en local

Abrí `index.html` en el navegador, o levantá un servidor estático:

```bash
python3 -m http.server 8000
```

## Publicarlo

Es un sitio estático, sin paso de compilación. Está publicado en **Cloudflare** como el Worker
`evolutivanorte`, conectado a este repositorio con compilaciones automáticas (Workers Builds).

- **Se publica solo lo que llega a `main`.** Cada push a `main` ejecuta `npx wrangler deploy`
  y actualiza evolutivanorte.com en uno o dos minutos.
- Las demás ramas sirven de borrador: subirlas **no** cambia la web publicada.
- La configuración está en Cloudflare: **Workers & Pages** → `evolutivanorte` → **Settings** → **Build**
  (rama de producción `main`, comando de deploy `npx wrangler deploy`, directorio `/`).

`_headers` agrega cabeceras de seguridad y caché en Cloudflare. El archivo `CNAME` solo lo usa GitHub Pages; en Cloudflare se ignora.

## Qué personalizar

| Qué | Dónde |
| --- | --- |
| Foto o render del inicio | `index.html`, comentario `IMAGEN DEL HERO` |
| Redes sociales | No hay enlaces por ahora; se agregan en el pie de `index.html` |
| Fotos de trabajos | `index.html`, sección `TRABAJOS`; las fotos están en `assets/img/pinar-2/` |
| Número de WhatsApp | `CONFIG.whatsapp` en `js/main.js` y los enlaces `wa.me` de `index.html` |
| Colores y tipografías | Variables de `:root` en `css/styles.css` |

## Formulario en 2 pasos

Paso 1: qué necesita (casa, refacción/ampliación, presupuesto, otra) y zona. Paso 2: nombre y teléfono.
Valida cada paso con mensajes de error por campo.

- **Por defecto** abre WhatsApp en una pestaña nueva con la consulta ya redactada, así funciona sin backend.
- **Con backend:** completá `CONFIG.formEndpoint` en `js/main.js` con una URL que acepte `POST` en JSON
  (Formspree, un webhook o una API propia). Los campos enviados son
  `necesidad`, `zona`, `nombre` y `telefono`.

## Medición

- **Cloudflare Web Analytics:** en el `<head>` de `index.html` hay un bloque comentado. Pegá tu token
  en lugar de `PEGAR_TOKEN_AQUI` y descomentá el `<script>`. Si en cambio activás Web Analytics desde
  el proyecto de Cloudflare Pages, Cloudflare lo inyecta solo y esa línea debe quedar comentada.
- **Eventos:** `trackEvent(nombre, datos)` en `js/main.js` registra clics en WhatsApp (con la sección),
  en teléfono, en "Ver casas terminadas", el paso 1 del formulario y el envío (`generate_lead`).
  Los deja en `window.dataLayer`, los manda a Cloudflare Zaraz o `gtag` si están activos y, en
  desarrollo (`localhost` o `?debug=1`), los muestra en la consola.
  Web Analytics no recibe eventos personalizados: para verlos en Cloudflare hay que activar Zaraz.

## Textos `[PENDIENTE DE CONFIRMAR]`

Las secciones "Cómo trabajamos" y "Preguntas frecuentes" tienen textos marcados en amarillo con
`[PENDIENTE DE CONFIRMAR]`. Al confirmarlos, reemplazá el `<span class="pendiente">` por el texto
final y actualizá también el JSON-LD `FAQPage` del `<head>`.
