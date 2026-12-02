# Plan de rendimiento y control de cuotas de Supabase Free

- **Estado:** P1-A1 publicada en `v0.18.0`. P1-A2 implementada y verificada localmente, pendiente de commit y publicación. El resto del plan sigue pendiente.
- **Fecha de referencia:** 30 de noviembre de 2026.
- **Actualización de la propuesta de imágenes:** 1 de diciembre de 2026.
- **Verificación local de P1-A2:** 2 de diciembre de 2026.
- **Ámbito:** organización `furthurr's Org` (`blcshatxgccxbiuolkjy`) y aplicación `dashboardFurthurr`.

## 1. Resumen ejecutivo

El aviso reportó **14,92 GB de Egress frente a 5,5 GB** y **840.308 invocaciones de Edge Functions frente a 550.000**. La renovación indicada en el aviso es el **2 de diciembre de 2026**. No se verificaron en el Dashboard la hora exacta del corte, la categoría de Egress del aviso ni la atribución por proyecto.

El plan tiene dos frentes que pueden avanzar en paralelo:

1. **Egress:** dejar de descargar imágenes completas automáticamente en el Kanban. Usar miniaturas para las tarjetas y cargar la versión completa solo al solicitarla. Evaluar también comprimir las imágenes nuevas en el navegador antes de subirlas, sin enviar el archivo a un servicio externo ni invocar una Edge Function.
2. **Invocaciones:** identificar qué función y qué cliente generan la mayor parte del tráfico antes de cambiar lógica. El polling conocido de la SPA consume REST, RPC y Storage, **no** invocaciones de Edge Functions.

La primera acción es **guardar la evidencia del ciclo del aviso antes de que cambie el selector por defecto o caduquen los logs**. No es necesario desplegar antes de la renovación. Queremos cerrar cada ciclo con margen, no solo reducir el consumo respecto al anterior.

**Fuera de alcance:** subir de plan, modificar Auth/RLS para ahorrar peticiones, detener servicios indiscriminadamente, purgar contenido, hacer backfills masivos o generar tráfico sintético contra producción. Este documento no autoriza cambios remotos ni despliegues.

## 2. Presupuesto y objetivos

Los valores del aviso son la referencia inicial, **no una afirmación de las cuotas universales del plan Free**. Antes de operar con ellos, registrar los límites y categorías vigentes en la pantalla de uso para esta organización.

| Métrica | Uso del aviso | Límite del aviso | Exceso | Objetivo: 80 % del límite | Margen reservado |
| --- | ---: | ---: | ---: | ---: | ---: |
| Egress, en la categoría que confirme el aviso | 14,92 GB | 5,5 GB | 9,42 GB | **≤ 4,4 GB** | 1,1 GB |
| Edge Function Invocations | 840.308 | 550.000 | 290.308 | **≤ 440.000** | 110.000 |

Si el volumen original se repitiera, llegar a la meta requeriría reducir el consumo agregado histórico en **10,52 GB (~70,5 %)** y **400.308 invocaciones (~47,6 %)**. Son brechas respecto al aviso, no ahorros garantizados por las medidas de este repositorio.

### Reparto de la cuota

- `coreCheck` (`uwhmdhuiszwbhfoqoyxy`) y `furthurr'sDashboard` (`uujxatuuktccwkvavksr`) comparten el presupuesto de organización. **5,5 GB y 550.000 no se asignan a cada proyecto.**
- La SPA crea un solo cliente usando la URL del build ([`src/lib/supabase.ts:3–10`](../src/lib/supabase.ts#L3)); Pages la inyecta al compilar ([`.github/workflows/deploy.yml:36`](../.github/workflows/deploy.yml#L36)). El preset MCP apunta explícitamente a Dashboard ([`opencode.json:6`](../opencode.json#L6)). Si hace falta comprobar el destino de una versión publicada, extraer solo el hostname de un artefacto de CI existente, sin abrir la SPA ni leer secretos.
- `videosFurthurr` pertenece a otra organización. No incluir sus métricas ni confundirlo con la función `manage-video` de Dashboard.
- Asignar el presupuesto de cada métrica después de medir el tráfico esencial por proyecto. La suma de los presupuestos funcionales de ambos proyectos no debe superar el objetivo del 80 %. Mantener el 20 % restante como reserva **común**, no redistribuirlo por defecto. Un valor aún no medido queda como `pendiente`, nunca como cero.
- Si el tráfico esencial proyectado ya consume la reserva, revisar frecuencia y alcance de tareas no críticas con sus responsables. No prometer que el plan Free absorberá cualquier crecimiento de demanda.

| Proyecto | Responsable | Presupuesto Egress/ciclo | Presupuesto invocaciones/ciclo | Flujos esenciales y recortables |
| --- | --- | ---: | ---: | --- |
| `coreCheck` | Por asignar | Pendiente de P0 | Pendiente de P0 | Pendiente de atribución |
| `furthurr'sDashboard` | Por asignar | Pendiente de P0 | Pendiente de P0 | Separar portal, conectores MCP e integraciones ajenas al repo |
| Cuota compartida | Por asignar | ≤ 4,4 GB, provisional | ≤ 440.000, provisional | Resolver alertas cruzadas y autorizar medidas de contención |

## 3. Punto de partida: qué sabemos y qué no

| Evidencia | Implicación | Límite de la evidencia |
| --- | --- | --- |
| El Kanban obtiene imágenes para las tareas recibidas antes de aplicar el filtro visual. Firma URLs durante 60 s, consulta cada 45 s y usa los originales en `<img>` sin carga diferida ([`BoardPage.tsx:40–42`](../src/features/board/BoardPage.tsx#L40), [`attachmentsApi.ts:73–125`](../src/features/board/attachmentsApi.ts#L73), [`TaskCard.tsx:82–96`](../src/features/board/TaskCard.tsx#L82)). | Hasta unas 80 rondas programadas por hora con la vista activa; si cambia la URL y no hay reutilización de caché, pueden repetirse las descargas. | Firmar no equivale a descargar y una ronda no equivale a una descarga por archivo: faltan bytes, caché, imágenes renderizadas y número de sesiones concurrentes. |
| Tareas y tableros repiten consultas cada 30 s. El fetch de tareas trae `*` y perfiles, consulta estadísticas y, si falla la vista, recorre páginas de comentarios para contarlos ([`board/api.ts:5–79`](../src/features/board/api.ts#L5), [`boards/api.ts:9–23`](../src/features/boards/api.ts#L9)). | Tráfico REST/RPC y trabajo en base de datos aunque no cambie el tablero. | No explica directamente una sola invocación de Edge. |
| `read_task_attachment` descarga todo el archivo en cada llamada compatible, aunque solo devuelva un fragmento. Una imagen se devuelve en base64; 5 MiB de imagen pueden convertirse en ~6,67 MiB antes del envoltorio ([`mcp/workflow.ts:46–76`](../supabase/functions/mcp/workflow.ts#L46), [`mcp/workflow.ts:94–130`](../supabase/functions/mcp/workflow.ts#L94)). | Leer el texto completo por fragmentos multiplica las lecturas de Storage y las llamadas MCP. Hay coste potencial tanto en Storage como en la respuesta de la función. | Falta trazar el uso real por herramienta y confirmar qué tramos contabiliza Usage. No sumarlos por inferencia. |
| `mcp` atiende clientes externos, descubrimiento y operaciones de herramientas; `admin-users` se usa en administración, con páginas de 50, sin polling en la UI ([`mcp/index.ts:106–175`](../supabase/functions/mcp/index.ts#L106), [`UsersPage.tsx:18–33`](../src/features/users/UsersPage.tsx#L18), [`admin-users/index.ts:44–51`](../supabase/functions/admin-users/index.ts#L44)). | MCP puede multiplicar llamadas por conexión, páginas, adjuntos y reintentos del cliente. El patrón esperado de administración son ráfagas por uso, no tráfico sostenido. | No hay recuento por función ni por cliente para el ciclo del aviso. |
| El inventario comunicado lista `manage-video`, `admin-users` y `mcp` en Dashboard; no lista funciones actuales en `coreCheck`. No se encontró `manage-video` en el repo ni en su historial Git local consultado. Existe código local para `board-delete`, que no figura en ese inventario ([`docs/tableros-solo-lectura.md:8`](tableros-solo-lectura.md#L8)). | Buscar productores de tráfico y versiones históricas fuera del repo. | El inventario es una foto del presente, no prueba qué ejecutó cada proyecto durante el ciclo. |

## 4. P0 — Capturar y atribuir el consumo

- **Responsable propuesto:** titular de la organización con acceso de solo lectura a Usage y logs.
- **Dependencias:** acceso al Dashboard; no requiere cambios de código.

1. En [Organization → Usage](https://supabase.com/dashboard/org/blcshatxgccxbiuolkjy/usage), seleccionar el ciclo correspondiente al aviso. Guardar inicio, fin, zona horaria, fecha de corte de los datos, límites aplicables y capturas o exportaciones si la UI lo permite. Si el ciclo ya renovó, seleccionar el periodo histórico equivalente. No asumir que un día parcial se puede comparar con uno completo.
2. Repetir la misma ventana para **All projects**, `coreCheck` y `furthurr'sDashboard`. Registrar invocaciones y Egress por servicio y categoría. Según la [guía de Egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress), `Total Egress` incluye el tráfico cacheado. **No sumar Cached Egress por segunda vez** ni comparar el total combinado con un límite que corresponda solo a una categoría.
3. En **cada proyecto → Edge Functions → Invocations** y **Logs Explorer**, agrupar los registros disponibles por función/ruta, versión, hora, método y estado. Incluir funciones históricas si aparecen. Una cadencia regular sugiere un job o polling, pero se confirma cruzándola con el historial de Cron, Webhooks o la integración propietaria. Las ráfagas de errores pueden orientar hacia reintentos o reconexiones. Según la [guía de invocaciones](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations), `OPTIONS` de preflight no se factura; una ejecución sí cuenta independientemente del estado de respuesta. No equiparar todo request del gateway con una función ejecutada.
4. Para Egress, ordenar rutas por **bytes transferidos**, no solo por peticiones. Separar lecturas de objetos y operaciones de firma. Agrupar objetos sin parámetros de URL, observar hit/miss de caché si el dato está disponible y contrastar cadencias de ~45 s (imágenes/adjuntos) y ~30 s (lecturas del tablero). Considerar respuestas parciales si los logs muestran transferencias por rangos. Si no hay tamaños históricos fiables, conservar el desglose por servicio y marcar el ranking de rutas como pendiente.
5. Para `mcp`, la URL de un `POST` no separa `initialize`, `tools/list` y `tools/call`. Usar, si existen, agregados de los clientes por método y herramienta. Para `manage-video`, comprobar si responde con JSON/enlaces o con bytes de vídeo. Los bytes servidos directamente por un proveedor externo no salen de Supabase; los retransmitidos por una función o entregados por Storage sí son candidatos a Egress de Supabase.
6. Registrar la cobertura **efectiva** de cada fuente: primer y último dato, retención, límites de exportación, filtros, retraso y huecos. **Usage es la referencia de cuota; los logs atribuyen una muestra o ventana.** Si el Dashboard pide autenticación o no ofrece el campo, marcarlo como no disponible. No sustituir la evidencia ausente por pruebas en producción.

**Entrega de P0:** tabla por proyecto y métrica, top de funciones por invocaciones y top de servicios/rutas por bytes, responsable del tráfico dominante y lista de causas `confirmadas`, `probables` o `sin medir`. No guardar cuerpos, credenciales, cabeceras de autorización, URLs firmadas completas ni datos de usuarios.

## 5. P1-A — Miniaturas y compresión de imágenes en el Kanban

- **Responsable propuesto:** equipo del portal, con revisión de acceso a Storage.
- **Puede prepararse en paralelo con P0:** se reproduce con navegador local, datos sintéticos y SDK simulado.
- **Especificación de P1-A1:** [Miniaturas privadas de adjuntos](../specs/13-miniaturas-adjuntos.md).

### P1-A1 — Miniaturas y «Ver imagen completa»

1. **Separar miniatura, metadatos y versión completa.** Generar una miniatura local al adjuntar una imagen. Usar un máximo de **320 px en el lado largo** y **60 KiB** para la derivada, manteniendo proporciones y sin agrandar imágenes pequeñas. En el Kanban, pedir solo miniaturas cercanas al área visible y reservar espacio para evitar saltos. Escalar la imagen con CSS no reduce los bytes transferidos.
2. **Abrir la versión completa bajo demanda.** «Ver imagen completa» solicita un enlace firmado al abrir el visor. Al navegar entre imágenes del visor, solicitar solo la seleccionada, sin precargar todas las versiones completas. En la primera entrega, la versión completa sigue siendo el archivo fuente sin cambios. Una miniatura de 60 KB en lugar de un archivo de 3 MB reduce ~98 % de los bytes **de esa previsualización**, no de toda la organización.
3. **Evitar descargas de compatibilidad.** Si el adjunto antiguo no tiene miniatura o falló su generación, mostrar un marcador accesible para abrirlo. No descargar el original como fallback automático ni reprocesar el histórico en lote. Si más adelante se necesita un backfill, presupuestar lecturas, escrituras y almacenamiento antes de autorizarlo.
4. **Eliminar la renovación masiva.** Revalidar metadatos ante cambios relevantes y firmar archivos del detalle cuando se abran, no mientras la tarea siga seleccionada ([`attachmentsApi.ts:12–36`](../src/features/board/attachmentsApi.ts#L12)). Deduplicar solicitudes concurrentes y renovar un enlace expirado solo al necesitarlo, con recuperación acotada. No alargar la vigencia de las firmas para ocultar el problema.
5. **Conservar acceso y limpieza.** El original no cambia y permanece en Storage. La miniatura se guarda en una tabla separada con RLS de adjuntos y se borra en cascada si se elimina la metadata. Así el borrado de tareas, incluido «Vaciar Finalizadas», no deja **nuevos** objetos en Storage; no cambia la limpieza existente de los originales ni el manifiesto de [`board-delete`](tableros-solo-lectura.md). Una revocación debe impedir nuevas lecturas o firmas según los permisos existentes, sin prometer la invalidación retroactiva de una URL aún vigente.

**Aceptación P1-A1:** abrir, recorrer y dejar quieto un tablero durante al menos tres intervalos antiguos de 45 s produce **cero `GET` automáticos de imágenes completas**, cero refirmas masivas y ninguna redescarga periódica de miniaturas ya cargadas. «Ver imagen completa» y la descarga funcionan bajo demanda. Probar además filtros, imágenes antiguas, subida/renombre/borrado, fallos parciales, expiración, cambio de cuenta y acceso denegado. Conservar la comparación local de peticiones y bytes por sesión.

**Publicación de P1-A1:** la [migración de miniaturas](../supabase/migrations/202612010001_task_attachment_thumbnails.sql) se aplicó de forma acotada a Dashboard; no depende de [`202611060001`](../supabase/migrations/202611060001_inactive_board_readonly.sql). La SPA se publicó en `v0.18.0` (commit funcional `ec0049b`; Pages run `46920272924`) y el 2 de diciembre de 2026 se verificaron en Dashboard las 51 miniaturas históricas (278.630 bytes WebP). Medir posteriormente el consumo de Egress **de base de datos** y su espacio, además del ahorro de Storage: una miniatura de 60 KiB ocupa hasta 80 KiB en base64 antes del overhead de PostgreSQL. El procesamiento histórico autorizado se limita a los adjuntos compatibles vinculados a tareas existentes, sin reemplazar originales ni configurar un proceso periódico.

### P1-A2 — Compresión de imágenes antes de subirlas

**Viabilidad: sí.** [Squoosh](https://github.com/GoogleChromeLabs/squoosh#privacy) demuestra el enfoque: procesa las imágenes localmente. No se propone enviar adjuntos a `squoosh.app`, copiar toda su interfaz ni obtener exactamente los mismos resultados. Empezar con codificación nativa del navegador ([`canvas.toBlob`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob)) y evaluar un worker para mantener la interfaz fluida. Solo considerar un códec WebAssembly cargado bajo demanda si las pruebas justifican el ahorro adicional frente al peso de la SPA, el tiempo de proceso y el mantenimiento. La solución no necesita transformaciones de Supabase ni una invocación Edge por imagen.

| Decisión | Propuesta para la primera entrega de compresión |
| --- | --- |
| **Qué se guarda** | Dos variantes como máximo por adjunto: **miniatura + versión completa**. Para JPEG/WebP estáticos aptos, ofrecer **«Optimizar imagen»**: se guarda y se descarga la versión optimizada. Con **«Conservar original»**, se guarda el archivo fuente intacto junto a la miniatura. No guardar tres copias por defecto. Acordar el valor por defecto antes de implementar; nunca reemplazar silenciosamente un archivo si el usuario eligió conservarlo. |
| **Fotos** | Comparar WebP con JPEG a resoluciones y calidades de prueba; validar en dispositivos reales antes de fijar el perfil. Comprobar el MIME real del resultado, porque un navegador puede devolver PNG si no soporta el encoder solicitado. No agrandar, no recomprimir en cadena, ni aceptar una salida mayor que la entrada o un ahorro insignificante. |
| **Capturas y formatos especiales** | Preservar legibilidad y transparencia. Mantener PNG intacto por defecto si es captura, tiene texto o transparencia, salvo que se valide una variante sin pérdida equivalente. No recodificar animaciones, SVG, formatos no reconocidos ni imágenes cuya decodificación falle en la primera versión. Si la miniatura no puede generarse de forma segura, usar el marcador y mantener la subida normal si ya está permitida. |
| **Fidelidad y metadatos** | Probar orientación EXIF, color, transparencia, texto fino y pérdida de metadatos. La recodificación puede eliminar EXIF/GPS o alterar perfiles; explicarlo cuando se elija optimizar y no prometer conservación exacta. La miniatura no debe incluir metadatos de ubicación cuando el encoder lo permita comprobar. |
| **Límites y rendimiento local** | Mantener inicialmente el límite actual de **5 MiB de entrada** en los flujos de [creación](../src/features/board/CreateTaskModal.tsx#L48) y [detalle](../src/features/board/TaskDetailModal.tsx#L125). El peso comprimido no basta para limitar memoria: establecer un máximo de píxeles, limitar la concurrencia, permitir cancelar y liberar recursos. Ante fallos, conservar el flujo normal sin alterar el archivo. Cambiar el límite de entrada queda fuera de esta entrega. |
| **Integración** | Reutilizar el punto común de subida ([`useUploadAttachment`](../src/features/board/attachmentsApi.ts#L129)) para cubrir creación, detalle y pegado cuando apliquen. Mantener coherentes los bytes reales, MIME, extensión y tamaño registrado. No tocar avatares, vídeos, otros adjuntos ni reescribir el histórico. Si cambia la variante completa que ve MCP, confirmar compatibilidad con los formatos y la semántica actuales; no enviarle las miniaturas como adjuntos independientes. |

**Aceptación P1-A2:** comparar las mismas imágenes en local con compresión nativa y, solo si interesa, con un candidato WASM. Registrar bytes de entrada, bytes totales subidos (miniatura + completa), bytes de previsualización y de apertura, tiempo de procesamiento y calidad visual. Usar fotos, capturas, transparencia, archivos pequeños ya optimizados, animaciones y casos de fallo; comprobar al menos escritorio y un móvil representativo. «Conservar original» debe entregar los mismos bytes del archivo fuente. No subir una variante optimizada que incumpla el presupuesto o el criterio de calidad acordado. La compresión reduce lo que se sube y almacena y puede reducir el Egress cuando se abre una versión completa optimizada; **las miniaturas son las que reducen el Egress al navegar y ninguna de las dos medidas elimina por sí sola invocaciones existentes**.

**Implementación local de P1-A2 (2 de diciembre de 2026):** se adoptó el codificador **libwebp compilado a WebAssembly** de [`@jsquash/webp`](https://github.com/jamsinclair/jSquash), el mismo enfoque de Squoosh, servido desde el bundle propio y ejecutado en un Web Worker cargado bajo demanda. No hay envío a `squoosh.app`, CDN ni Edge Function, y no requiere COOP/COEP. Antes de decodificar se valida la firma real, el MIME, que no sea APNG/WebP animado, la profundidad PNG de 8 bits y un máximo de **12,5 Mpx**; se mantiene el límite de entrada de 5 MiB y la miniatura conserva su presupuesto independiente de 24 Mpx. La cola procesa como máximo **2 imágenes a la vez**, con cancelación y **20 s** de presupuesto. PNG, WebP y JPEG con fondo plano intentan **lossless**; el resto de JPEG usa pérdida con calidad 84. Se conserva la resolución y la orientación EXIF visible, y se descarta la variante si supera el 95 % del original o no ahorra al menos un **5 %**. En alta de tarea la optimizada es la opción inicial y, si la tarea se crea antes de terminar, se envían los originales. En el detalle la imagen exige «Adjuntar imagen»; «Conservar original» envía el archivo fuente byte por byte. Los archivos que no son imágenes y los avatares no cambian.

**Evidencia local:** **243 pruebas Vitest** (29 archivos), `npm run lint`, TypeScript y build de producción correctos. Prueba en Chrome headless con el build de producción y el WASM servido localmente: foto JPEG 2400×1600, 917.146 → 651.798 bytes (**−28,9 %**, PSNR 39,0 dB, ~0,7 s); captura PNG 1920×1080, 1.000.814 → 174.564 bytes (**−82,6 %**, píxeles idénticos); PNG transparente 900×700, 48.788 → 15.206 bytes (**−68,8 %**, PSNR 52,8 dB); JPEG con orientación EXIF 6, 14.229 → 9.632 bytes y salida 360×640. APNG y WebP animado real conservaron el original. El build añade un worker de 26,7 KB y un WASM de 281,3 KB (116 KB gzip) que solo se descargan al optimizar la primera imagen. **Límites de la evidencia:** no se probó un móvil real, un conjunto fotográfico natural amplio ni la descarga del WASM bajo la ruta de GitHub Pages; el ahorro real de Egress/Storage aún no se ha medido en Usage.

## 6. P1-B — Reducir invocaciones donde se originan

**Dependencia:** P0 identifica el caller dominante o aporta evidencia suficiente para reproducir el patrón. Si se trata de otro repositorio, la intervención pertenece a su responsable.

| Si domina… | Medida preferida | Guardas y evidencia |
| --- | --- | --- |
| **`manage-video` o una integración externa** | Eliminar polling redundante, solicitudes duplicadas, ejecuciones solapadas y cadenas de reintentos. Si hay un vídeo pesado y autorizado que puede entregarse directamente desde su proveedor, evaluar un enlace de acceso en lugar de pasar el binario por la función. | No asumir que su respuesta transmite vídeo ni que usa `videosFurthurr`. Medir invocaciones y bytes **por operación completada**, verificar autorización y caducidad del enlace, y comprobar que trabajo pendiente no se pierde al espaciar el job. |
| **`mcp` por reconexiones/descubrimiento** | Corregir el ciclo de vida del cliente; evitar reinicializar o pedir el catálogo sin necesidad. Limitar reintentos ante fallos transitorios con backoff, dispersión y presupuesto de intentos. Ante acceso revocado o consentimiento ausente, detener el bucle y solicitar la reconexión apropiada. | Comparar inicializaciones, listados y llamadas útiles por sesión. No almacenar decisiones de autorización en caché entre usuarios, ni desactivar las verificaciones del servidor. |
| **`mcp` por lectura o workflow** | Evitar consultas duplicadas a la misma tarea, páginas ya leídas y adjuntos no pertinentes. Si los bytes de adjuntos dominan, diseñar una lectura paginada que no vuelva a descargar el fichero entero por fragmento. Evaluar compatibilidad de offsets, codificación, límite de tamaño, metadatos y clientes antes de cambiar el contrato. | No sustituir páginas necesarias por un payload ilimitado ni declarar un adjunto leído sin evidencia. Conservar idempotencia y `request_id` en un reintento de la misma mutación; revalidar acceso por solicitud. Comparar invocaciones y bytes por tarea completada, no solo totales. |
| **`admin-users`** | Confirmar primero si la ráfaga viene de montajes, recarga por foco, invalidaciones, errores o un caller no identificado. Si la UI es la responsable, evaluar una frescura acotada y deduplicar invalidaciones redundantes, manteniendo la recarga tras un cambio real. | Probar listado, paginación y cambios administrativos. Mantener la validación de administrador activo; no ocultar errores ni cachear resultados entre usuarios. |
| **Otra función o un productor histórico** | Identificar propietario, versión y disparador antes de modificar nada. Verificar si sigue activo y si su pausa es reversible y segura. | No atribuir invocaciones históricas al inventario actual ni tocar `board-delete` para ahorrar sin evidencia. |

**Aceptación:** usar un cliente simulado para reproducir un flujo exitoso, un fallo transitorio y una pérdida de autorización. Medir menos llamadas evitables por operación, demostrar un máximo finito de reintentos y mantener el resultado funcional. Si no hay acceso al caller, documentar el bloqueo y la métrica que falta. Rechazar dentro del handler no ahorra una invocación que ya se ejecutó; el tráfico evitable debe detenerse antes de enviar la solicitud.

## 7. P2 — Reducir lecturas de base de datos y revalidaciones

- **Responsable propuesto:** equipo de portal y datos.
- **Orden:** medir antes/después en fixtures; separar este cambio del de imágenes para poder atribuir el ahorro.

1. Definir campos necesarios en la tarjeta. Cambiar `select('*')` de tareas por una proyección mínima y cargar la descripción completa u otros campos pesados al abrir el detalle cuando el contrato visual lo permita.
2. Obtener recuentos de comentarios agregados del lado servidor en lugar de recorrer todas las filas en el caso normal. Si hace falta compatibilidad transitoria con versiones anteriores, medir y acotar el fallback de forma explícita: un recuento no disponible no debe mostrarse como cero.
3. Mantener movimientos optimistas con rollback y actualizar tras mutaciones propias. Para cambios de terceros, acordar primero la latencia máxima aceptable: como hipótesis de prueba, probar una ventana visible de 60–120 s, refresco al regresar y ausencia de polling de datos en pestaña oculta. No aplicar esa ventana al perfil/autorización sin comprobar su impacto y conservar la validación en servidor.
4. Aplicar paginación o carga por columna solo si los datos justifican la complejidad. Definir orden estable, semántica de filtros y posibilidad de mover una tarjeta aunque no estén cargadas todas las páginas. No confundir total de una columna con el número cargado.
5. Evaluar Supabase Realtime solo si el objetivo de frescura no se cumple con consultas reducidas. Presupuestar mensajes y conexiones, revalidación tras reconexión y consumo asociado; no sustituir un coste visible por otro no medido.

**Aceptación:** tablero representativo con menos peticiones y bytes que el baseline, filtros y recuentos correctos, actualización propia inmediata y cambios externos dentro de la ventana acordada. Probar teclado y ratón, conflictos de movimiento, fallo de red y sesiones con permisos distintos. Mantener las garantías de [rendimiento](../specs/03-requisitos-no-funcionales.md#rendimiento) y [drag & drop](../specs/07-kanban-drag-drop.md).

## 8. Operación: alertas, responsables y respuesta

Durante la primera semana del nuevo ciclo, revisar **diariamente** los dos presupuestos por organización y por proyecto. Si el consumo ya es estable, revisar **dos veces por semana**; volver a diario si hay cambios de tráfico o si una alerta se dispara. Usar notificaciones nativas si están disponibles para el plan y equipo; si no, comenzar con una revisión manual. No crear una Edge Function de monitoreo que consuma la misma cuota.

Calcular cada proyección por separado, con unidades y fechas consistentes:

```text
proyección de cierre = acumulado medido + promedio diario reciente × días restantes
consumo previsto (%) = 100 × proyección de cierre / límite confirmado
```

Usar hasta siete días completos recientes del mismo ciclo, sin mezclar un día parcial con días completos. Con pocos datos, picos o métricas retrasadas, marcar la proyección como provisional, registrar el último corte efectivo y revisar el mayor incremento diario reciente como escenario de pico. No tratar una proyección como garantía.

| Señal | Respuesta propuesta | Quién |
| --- | --- | --- |
| Proyección ≤ 80 % y tendencia estable | Mantener cadencia normal y revisar si un proyecto consume más de su asignación. | Responsable de cuota. |
| Proyección > 80 % o un pico que pone en riesgo la reserva | Revisar al siguiente día hábil los mayores aumentos por proyecto, servicio y caller. Preparar una medida reversible y estimar el ahorro requerido. | Responsable de cuota + responsable del proyecto afectado. |
| Proyección > 90 %, o acumulado ≥ 80 % con días restantes y consumo sostenido que amenaza el límite | Revisar el mismo día y, con autorización operativa, aplicar la primera medida no esencial respaldada por datos. No esperar a que las dos cuotas alerten. | Responsable de cuota y propietario del flujo. |
| Acumulado ≥ 90 % o proyección ≥ 100 % | Escalar el mismo día. Revisar la diferencia diaria tras el corte de datos; mantener solo flujos esenciales según el acuerdo operativo y no ampliar lotes/automatizaciones. | Responsable de cuota + propietarios de ambos proyectos. |

**Contención reversible, en orden:** (1) apagar únicamente previsualizaciones automáticas si Storage domina, manteniendo adjuntos bajo demanda; (2) pausar o espaciar el job o cliente confirmado como origen de invocaciones no esenciales; (3) espaciar lecturas no críticas del tablero, sin cambiar Auth ni RLS. Preparar estos controles durante la implementación donde hagan falta, no asumir que ya existen. Registrar qué se cambió, quién lo autorizó, la condición de restauración y el impacto observado.

**Plantilla de registro por ciclo:**

| Corte y zona | Proyecto | Métrica/categoría | Acumulado | Δ diario | Proyección | Top servicio/función | Cobertura de logs | Acción y responsable |
| --- | --- | --- | ---: | ---: | ---: | --- | --- | --- |
| AAAA-MM-DD, TZ | `All projects` / proyecto | Egress o invocaciones | — | — | — | — | — | — |

## 9. Verificación, publicación y cierre

| Momento | Evidencia mínima |
| --- | --- |
| **Antes de implementar** | Captura base de Usage, desglose por proyecto, alcance acordado y spec de rendimiento actualizada antes de cambiar funcionalidad, según las reglas del repositorio. Para cada cambio, definir escenario local repetible, unidad de ahorro y comportamiento que debe permanecer intacto. |
| **Antes de publicar** | Instrumentar solo el entorno local o simulado para contar solicitudes y bytes. Comparar tablero inactivo, scroll, interacción con adjuntos y flujos MCP representativos. Ejecutar las pruebas Vitest/Deno que correspondan, además de `npm run lint` y `npm run build` para cambios de SPA; añadir pruebas SQL locales si cambian políticas o contratos SQL. Probar perfiles con y sin acceso, cambio de cuenta, expiración, errores transitorios y flujos accesibles. No usar endpoints productivos. |
| **Publicación autorizada** | Publicar cada optimización de forma independiente. Distinguir publicación SPA de cualquier cambio SQL/Edge. Definir antes una reversión documentada y compatible; si hay contratos de datos nuevos, mantener compatibilidad con la SPA anterior durante la transición. Revertir ante regresiones de permisos, pérdida de operaciones o errores sostenidos; usar el modo manual de bajo consumo si existe y es seguro. |
| **Primera semana posterior** | Comparar ventanas equivalentes de actividad real. Separar bytes por sesión de tablero, invocaciones por workflow completado y tasa de errores. Si no existe el denominador de actividad, reportar la evolución absoluta con esa limitación. No generar tráfico artificial para completar la muestra. |
| **Al cierre de un ciclo completo** | Confirmar que el uso de la organización en cada categoría aplicable cierra en **≤ 80 %** de su límite o documentar la brecha con responsable y acción. No declarar éxito solo por reducción de logs, por una semana de bajo uso o por un proyecto que quedó dentro de objetivo mientras el otro excedió el presupuesto. |

### Decisiones pendientes antes de implementar

- [ ] Confirmar rango, categoría de Egress y límites vigentes del ciclo del aviso.
- [ ] Extraer el desglose por proyecto y atribuir la función o caller dominante; acordar presupuesto y responsables.
- [ ] Medir ahorros de P1-A1 sobre el tráfico real y vigilar el espacio de base de datos tras una publicación autorizada.
- [x] Probar la compresión WASM localmente con un conjunto representativo y fijar el ahorro mínimo, la calidad y el tiempo de procesamiento aceptables: **5 %** de ahorro mínimo, lossless para PNG/WebP/capturas y calidad 84 para fotos, presupuesto de **20 s** por imagen. Evidencia en [spec 14](../specs/14-compresion-adjuntos.md).
- [x] Acordar el modo inicial «Optimizar imagen»/«Conservar original» y la comunicación de pérdida de calidad o metadatos: **optimizada por defecto**, original siempre disponible y sin reemplazo silencioso. El contrato de permisos y borrado no cambia porque solo se sube una de las dos variantes junto a la miniatura.
- [ ] Verificar la compresión en un móvil representativo y medir el ahorro real de Storage/Egress tras publicar.
- [ ] Validar la descarga del WASM y el worker bajo la ruta de GitHub Pages en la publicación autorizada.
- [ ] Acordar la frescura aceptable de cambios de terceros y el flujo no esencial que puede reducirse primero si hay alerta.
- [ ] Aprobar alcance, pruebas, criterios de reversión y publicación de cada entrega por separado.

**Próximo paso:** publicar únicamente la SPA de P1-A2, sin migraciones ni Edge Functions, y verificar en Pages la descarga del worker y del WASM. Antes de publicar, repetir Vitest, lint y build; después, medir el ahorro con tráfico real en Usage. Las 51 miniaturas históricas ya se verificaron y publicaron en `v0.18.0`; no repetir el lote ni aplicar de nuevo la migración. La compresión no reprocesa imágenes históricas. La optimización de invocaciones se prioriza con los datos de P0, no con el inventario de funciones.
