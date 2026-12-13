# Tomas faciales de AnimationEngine en Unreal / MetaHuman

La app exporta curvas de expresión en CSV con el formato de Live Link Face. El importador oficial de Epic crea una **Level Sequence con una pista Live Link**, que se conecta a la entrada facial ARKit del MetaHuman. No se genera un personaje MetaHuman, un archivo DNA ni una captura de profundidad de MetaHuman Animator.

## Preparar la toma

1. En AnimationEngine, abrí **Captura facial** y grabá o cargá una toma. **Cargar toma de ejemplo** permite probar sin cámara.
2. Apagá la cámara si está activa.
3. Bajá **Exportar CSV para Unreal / MetaHuman** o **Descargar importador Unreal con esta toma**. Son dos alternativas para el mismo resultado; no necesitás ejecutar ambas.

El personaje cargado en el navegador no necesita tener controles faciales para exportar la toma. No se incluyen su malla ni su esqueleto. Cada descarga contiene la toma completa, desde cero; no aplica los recortes, velocidad, loop ni tiempo del cursor corporal.

## Opción A: importar el CSV

1. En Unreal, **Edit > Plugins**, activá **Live Link**, **LiveLinkFaceImporter** y **Apple ARKit Face Support** (aceptá las dependencias necesarias de ARKit). Reiniciá el editor si lo solicita.
2. Desde el **Content Browser**, importá `AnimationEngine_Face.csv` en una carpeta de tu elección. Debe crearse una **Level Sequence**, no una Data Table. Si aparece una selección de estructura de tabla, cancelá y comprobá que LiveLinkFaceImporter esté activado.
3. Abrí la secuencia. La pista Live Link contiene las curvas y su nombre de sujeto.
4. Seleccioná el actor MetaHuman en el nivel. En su configuración de Live Link/ARKit, habilitá la entrada facial y elegí el sujeto de esta secuencia. En los Blueprints con controles clásicos se llaman **Use ARKit Face** y **ARKit Face Subj**. Los nombres pueden variar entre versiones/ensamblados; una entrada de MetaHuman Animator no equivale necesariamente a la de ARKit.
5. Reproducí o recorré la secuencia. Comprobá apertura de boca, parpadeo izquierdo/derecho y sonrisa. Conservá el Animation Blueprint facial y el rig del MetaHuman.

## Opción B: script con la toma incluida

1. Además de los plugins anteriores, activá **Python Editor Script Plugin** y reiniciá si es necesario.
2. En **Tools > Execute Python Script**, elegí el `.py` descargado desde AnimationEngine.
3. El script guarda el CSV en `Saved/AnimationEngine/Facial` del proyecto e importa un recurso nuevo en `/Game/AnimationEngine/Facial`. Usa nombres únicos y no reemplaza assets existentes. Abre la secuencia al terminar.
4. Conectá el sujeto al MetaHuman como se indica en los pasos 4 y 5 de la opción A.

El archivo `import_face_take.py` del repositorio es la plantilla. Descargá la versión con datos desde la app; ejecutar la plantilla sola da un error de toma ausente. Los scripts generados y CSV contienen tus expresiones: guardalos como datos personales del proyecto, no como código a publicar.

## Correspondencias y límites

- Los 51 coeficientes expresivos de MediaPipe se asignan a los nombres equivalentes ARKit, conservando los lados de la persona. La imagen espejada de webcam no invierte las curvas.
- `TongueOut` y los nueve giros de cabeza/ojos quedan en cero, porque esta versión no los captura. Las expresiones `EyeLook*` sí se transmiten si están presentes.
- Canales ausentes en una toma parcial también quedan en cero. No se inventa movimiento.
- La salida tiene 61 canales, `BlendShapeCount=61`, timecode desde cero y 60 fps. Se interpola la toma de hasta 30 muestras/s: no aumenta la precisión de captura. El extremo se redondea hacia arriba hasta un máximo de 1/60 s, manteniendo el último valor.
- Los nombres compatibles no garantizan intensidades visuales idénticas: MediaPipe y ARKit estiman expresiones de forma distinta. Revisá el resultado y calibrá según el personaje. No hay conversión directa a controles `CTRL_expressions_*`.
- No incluye cuerpo, audio, video, giro de cabeza ni transmisión en vivo. El cuerpo de RGB MoCap requiere su propia animación y adaptación en Unreal.
- La secuencia es una fuente de curvas; no es una `AnimSequence` facial horneada. Para entregar una animación independiente del sujeto Live Link, usá el flujo de grabación/horneado del personaje en Unreal después de comprobarlo.

## Validación realizada

Importación real en **Unreal Engine 5.7.4**, en un proyecto de prueba aislado: toma sintética de cuatro segundos, 241 muestras a 60 fps, `MovieSceneLiveLinkTrack` con 61 canales. Se verificaron cantidad de claves, duración y coeficientes asimétricos de mandíbula/parpadeo/sonrisa. Una segunda importación creó un asset nuevo sin reemplazar el primero. No se ha verificado todavía la deformación visual de un MetaHuman del usuario ni otras versiones de Unreal.

Pruebas del exportador: `node --test face-unreal.test.js`. Validación del script sin Unreal: `python -m unittest discover -s unreal -p "test_*.py"`.

## Referencias de formato e integración

- [Epic: importar CSV y aplicarlo a MetaHuman](https://dev.epicgames.com/documentation/en-us/unreal-engine/recording-face-animation-on-ios-device-in-unreal-engine), secciones “Using .CSV Facial Recordings” y “Applying the .CSV to a MetaHuman Character”.
- [Epic: LiveLinkFaceImporter](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/PluginIndex/LiveLinkFaceImporter).
- [Epic: AssetImportTask](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AssetImportTask?application_version=5.7).

El exportador y el script son implementación propia. No se distribuyen código, rigs, mallas ni recursos de MetaHuman/Unreal.
