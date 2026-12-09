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
