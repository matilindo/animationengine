# Créditos de terceros

- Three.js: MIT; https://github.com/mrdoob/three.js
- Vite: MIT; https://github.com/vitejs/vite
- cannon-es: MIT; https://github.com/pmndrs/cannon-es

Las dependencias se instalan con npm y conservan sus respectivas licencias. No se incluyen copias de node_modules en el repositorio.

## Archivos de prueba

Los tres FBX pequeños de public son fixtures sintéticos creados para probar el importador. La malla del humanoide de demostración se generó para este proyecto. Su animación de demostración deriva de clips de Quaternius (Universal Animation Library, CC0): https://quaternius.com/packs/universalanimationlibrary.html

El modelo de demostración no es un personaje descargado de Mixamo. No se distribuyen modelos, texturas o código propietario de ActionForge ni capturas del usuario.

## Captura facial opcional

- MediaPipe Tasks Vision 1.3.0: Apache-2.0; https://github.com/google-ai-edge/mediapipe . La dependencia conserva LICENSE y NOTICE en node_modules/@mediapipe/tasks-vision.
- Modelo Face Landmarker float16/1: distribución oficial de MediaPipe; https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task . Ficha y licencia Apache-2.0: https://huggingface.co/litert-community/MediaPipe-FaceLandmarker . SHA-256: 64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff.
- El rostro geométrico y la toma de ejemplo facial son originales de este proyecto.

El script setup-face.mjs prepara los recursos localmente. No se publican videos ni tomas personales en el repositorio.

## Face Cap: ejemplo opcional instalado solo en esta copia local

Autor: Face Cap / Bannaflak. Procedencia primaria: https://github.com/mrdoob/three.js/pull/22514 (el autor de Face Cap proporcionó el modelo para ese ejemplo).
Archivo original: https://raw.githubusercontent.com/mrdoob/three.js/f475b6cef93228b20425fb961ad8e720524efe94/examples/models/gltf/facecap.glb
SHA-256 original: c127047c09c3a70f27384aa1f23630d556ae6e77a0e636ca51e480b707e5ed45.

No se ha establecido una licencia específica de redistribución del modelo: no se atribuye automáticamente la licencia MIT del código Three.js al recurso artístico. Los archivos en public/face-model están ignorados por Git y NO se incluyen en el repositorio público. La integración es para evaluación local del ejemplo descargable. Antes de distribuir el modelo o un proyecto que lo contenga, obtener autorización o sustituirlo por un recurso con licencia explícita.

Adaptación local mediante prepare-facecap-local.mjs: se quita la actuación de ejemplo, se neutralizan pesos y giro de cabeza, se renombran sufijos _L/_R a Left/Right y se añade un tinte de piel al material. Geometría y textura originales conservadas. 52 morph targets; 51 canales controlados, sin lengua ni giro de cabeza. Acabado sencillo, no fotorealismo cinematográfico.
