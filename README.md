# AureaIA · Sitio web

Sitio de [AureaIA](https://longonahuel.github.io/AureaIA-website/), consultora de inteligencia artificial y visión por computadora. Presenta los servicios y siete casos de analítica de video, más un chatbot de soporte técnico.

**[Ver el sitio](https://longonahuel.github.io/AureaIA-website/)**

## Qué tiene

- **Red neuronal en el fondo:** una red convolucional escrita en JavaScript que se entrena en el navegador con dígitos generados. El scroll recorre sus etapas en 3D.
- **Render ASCII:** un shader convierte en caracteres la escena de fondo, y otro redibuja en vivo los videos de los casos.
- **Recorrido 3D:** scroll con inercia y carrusel horizontal de casos.
- **Alternativas:** sin WebGL usa un fondo de partículas, y respeta la opción "reducir movimiento" del sistema.

## Tecnologías

HTML, CSS y JavaScript, sin proceso de compilación. Three.js, Lenis y particles.js se cargan desde un CDN.

## Uso local

Requiere Python 3 y conexión a internet para las librerías.

```bash
git clone https://github.com/LongoNahuel/AureaIA-website.git
cd AureaIA-website
python server.py
```

Abre el sitio en `http://localhost:8000`.

## Estructura

```
├── index.html         # Contenido de la página
├── styles.css         # Estilos
├── script.js          # Interacciones y formulario
├── immersive.js       # Escena 3D de fondo
├── recorrido.js       # Scroll y movimiento 3D
├── ascii-video.js     # Render ASCII de los videos
├── fondo/
│   ├── red.js         # Red neuronal y entrenamiento
│   └── ascii.js       # Render ASCII del fondo
├── images/
└── videos/
```

## Créditos

Las demos de aforo, zona restringida y conteo de accesos usan videos de [Intel IoT DevKit](https://github.com/intel-iot-devkit/sample-videos), con licencia CC BY 4.0.
