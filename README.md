# AnimationEngine

Editor experimental de animación 3D que funciona en el navegador y procesa tus archivos localmente. Permite importar personajes, adaptar movimientos y corregir poses sin subir modelos a un servidor.

## Empezar

Requiere Node.js 22.12 o posterior y npm. Probado durante el desarrollo con Node.js 24 en Windows.

```sh
npm ci
npm run build
npm run preview -- --port 4173 --strictPort
```

Abrí http://127.0.0.1:4173/. En Windows, después de instalar y compilar, también podés usar `ABRIR.cmd`.

Para desarrollar: `npm run dev`. Para ejecutar las pruebas: `npm test`.

## Funciones

- Importación local de personajes y animaciones GLB / FBX; exportación GLB.
- Adaptación entre esqueletos mediante correspondencias humanoides y rotaciones relativas al reposo.
- Recorte, velocidad, inversión, composición por regiones, secuencias y edición en timeline.
- Claves de pose, objetivos IK y aros de rotación interactivos sobre huesos.
- Separación aproximada de brazos/manos respecto del torso y corrección independiente entre brazos.
- Rig humanoide, pesos y física de muñeco de trapo experimentales.
- Proyectos portables `.aflocal`, biblioteca en el navegador y deshacer/rehacer de ediciones.

## Guardado y privacidad

Los archivos elegidos se procesan en el equipo. La biblioteca utiliza IndexedDB: depende del navegador, dominio y puerto. Guardá explícitamente y descargá un proyecto como respaldo antes de borrar datos del navegador. No hay autosave ni almacenamiento en GitHub de tus proyectos.

Se conservan identificadores internos y formatos históricos de ActionForge Local para poder recuperar los guardados anteriores. AnimationEngine es un proyecto independiente; no está afiliado a ActionForge.

## Captura facial con webcam (experimental)

Preparación opcional, una vez después de instalar dependencias:

```sh
npm run setup-face
npm run build
```

La preparación descarga el modelo oficial MediaPipe Face Landmarker (versión float16/1), verifica su SHA-256 y copia el motor WASM instalado. Estos archivos permanecen en `public/face`, excluido de Git. Después, la captura funciona localmente sin descargar imágenes ni enviar video. Al actualizar la dependencia, repetí la preparación y compilación.

1. Abrí **Captura facial**. Guardá tu proyecto antes de **Cargar rostro de prueba**.
2. **Cargar toma de ejemplo** permite comprobar las expresiones sin webcam.
3. Pulsá **Iniciar cámara** y concedé acceso en el navegador; no se solicita audio.
4. Mirá de frente y calibrá la expresión neutra. **Grabar expresiones** / **Terminar grabación** guarda hasta 60 segundos a un máximo de 30 muestras por segundo.
5. **Apagar cámara** permite reproducir la toma, recorrerla y descargarla como JSON. Se conserva también al guardar el proyecto `.aflocal`.
6. **Seguir el tiempo de la animación corporal** usa el cursor principal desde cero y mantiene la última expresión al finalizar la toma; **Reproducir solo rostro** usa un reloj independiente. La grabación no inicia ni sincroniza una captura corporal en RGB MoCap.
7. Exportación **Clip activo** combina cuerpo y cara en GLB; **Todas** añade la cara como clip separado. **Reposo** y la exportación de física no incluyen la toma facial. Se admite reabrir GLB con una sola toma facial de hasta 60 segundos y nombres compatibles.

Los personajes necesitan morph targets con los nombres exactos de MediaPipe (por ejemplo `jawOpen`, `eyeBlinkLeft`, `mouthSmileRight`). La demo humana estilizada propia tiene 44 controles faciales; un Mixamo sin rig facial no se vuelve expresivo automáticamente. Se registran 51 coeficientes expresivos (se excluye `_neutral`). No incluye giro de cabeza, lengua, retarget facial por huesos ni creación automática de morphs. Una toma por proyecto; no tiene deshacer facial ni recorte/desplazamiento de la toma al editar el cuerpo. La malla, calidad de iluminación y webcam condicionan el resultado. La cámara se apaga al cambiar de personaje, ocultar la aplicación o cerrar la página.

## Exportación facial para Unreal / MetaHuman

En **Captura facial**, exportá un **CSV para Unreal / MetaHuman** o descargá el **importador Unreal con la toma incluida**. El plugin LiveLinkFaceImporter de Epic crea una Level Sequence; después se conecta su sujeto a la entrada ARKit del MetaHuman. El script alternativo crea un asset nuevo y conserva el CSV en el proyecto, sin modificar personajes existentes.

Importación comprobada en Unreal Engine **5.7.4** con 61 canales y una toma de cuatro segundos. Pendiente validar la deformación visual sobre un MetaHuman del usuario. La salida interpola a 60 fps, conserva los lados y deja en cero lengua y giros de cabeza/ojos que no capturamos. No contiene movimiento corporal ni transmisión en vivo.

Ver [pasos, requisitos y límites de la integración](unreal/README.md).

## RGB MoCap (opcional)

No se incluyen el programa, sus modelos ni capturas personales. Con una instalación propia y capturas ExMR ya corregidas:

```sh
node sync-rgb.mjs "RUTA_A_RGBMoCap"
```

Cerrá RGB MoCap antes de exportar. El script usa su CLI para convertir resultados `corrected_initial` a copias FBX locales. Después pulsá **Consultar biblioteca** en el editor. `ACTUALIZAR-RGB.cmd` conserva una ruta de ejemplo que podés ajustar a tu instalación. Las copias generadas están excluidas de Git.

## Limitaciones

Es una versión experimental, no una réplica completa ni una herramienta terminada de producción. La compatibilidad de esqueletos depende de nombres, jerarquías, escalas y poses de reposo. No hay exportación FBX ni compatibilidad universal garantizada con Unity, Unreal o MetaHuman.

Las correcciones de separación usan volúmenes aproximados, no colisiones exactas con la ropa o la malla. La separación entre brazos puede producir giros poco naturales de codos. Revisá los resultados antes de exportar. La edición de huesos en el visor requiere desactivar IK activo.

Los modelos y proyectos grandes pueden consumir mucha memoria. La animación editada suele muestrearse a 30 fps.

## Créditos y derechos

Ver [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Este repositorio no incluye personajes Mixamo, videos, capturas personales ni recursos propietarios de ActionForge. Publicar el código no implica que se haya concedido una licencia general de reutilización: todavía no se ha seleccionado una para el código propio.

### Rostro Face Cap opcional (prueba local)
En Captura facial, «Cargar rostro humano · Face Cap» abre una cabeza con 51 expresiones compatibles. Mantiene el rostro procedural como alternativa. Conserva la toma facial y apaga la cámara al cambiar de modelo. Probar primero con «Cargar toma de ejemplo», después iniciar la cámara. Los recursos no están incluidos en Git; consultar THIRD_PARTY_NOTICES.md antes de redistribuirlos. En una copia sin el recurso el botón informa que no está instalado. La captura usa morph targets, no un rig de huesos ni giro de cabeza. La apariencia es anatómica de acabado sencillo.
