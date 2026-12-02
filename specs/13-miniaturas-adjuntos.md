# 13 — Miniaturas privadas de adjuntos

Estado: backend aplicado en Dashboard; SPA implementada, pendiente de publicación en GitHub Pages. Alcance aprobado: P1-A1 del [plan de rendimiento](../docs/plan-rendimiento-supabase-free.md).

## Comportamiento

- El Kanban muestra miniaturas solo para imágenes próximas al área visible. No firma ni descarga versiones completas al montar, hacer scroll, filtrar ni esperar. Tampoco renueva enlaces o miniaturas por temporizador.
- «Ver imagen completa» firma y solicita solo la imagen elegida al abrir el visor o navegar dentro de él. Si no hay miniatura (por ejemplo, en adjuntos antiguos), muestra un marcador con la misma acción. Si falla la apertura, se comunica el error y se ofrece reintentar sin usar un enlace público.
- El detalle lista metadatos; «Ver» firma el archivo específico en ese momento y conserva la apertura en otra pestaña. No se firman todos los archivos para mantener la lista.
- Al adjuntar JPEG, PNG o WebP, se intenta generar localmente una miniatura WebP de hasta 320 px en su lado largo y hasta 60 KiB. El archivo original siempre se sube intacto. Si el navegador no puede generar una miniatura dentro del límite o falla el guardado de la derivada, la subida normal no falla; queda el marcador.

## Persistencia y acceso

- Guardar la derivada acotada en una tabla separada de la metadata (`task_attachment_thumbnails`, una fila por adjunto); el original permanece en Storage. Así no se transfieren miniaturas al listar adjuntos ni se agregan objetos huérfanos a los borrados de tareas que actualmente no limpian Storage. La derivada cuenta para el tamaño de la BD: vigilar el crecimiento y no configurar reprocesamiento periódico.
- La lectura sigue el RLS del adjunto; solo su uploader activo con permiso de subir puede añadir la derivada en un tablero editable. Sin acceso directo para `anon` ni `mcp_identity`, sin update/delete directo del cliente. Al borrar la metadata del adjunto (incluso en cascada desde tarea o tablero) se borra la miniatura; no se cambia el contrato de borrado de originales.
- Mantener el nombre, bytes, MIME y tamaño del original, así como el contrato de lectura MCP. No incorporar compresión de originales, cambios de límites de entrada, tareas programadas ni dependencias de servicios externos.

## Aceptación

1. En una prueba local, esperar más de tres intervalos anteriores de 45 s no cambia las solicitudes realizadas por las previsualizaciones. Antes de la interacción no hay firmas/descargas de originales; un clic o navegación firma solo el archivo seleccionado.
2. Una miniatura no visible aún no se consulta. Al aparecer se consulta una vez y, si no está disponible, no se carga el original automáticamente. La lista del detalle no firma ningún archivo hasta «Ver».
3. Los adjuntos nuevos compatibles conservan intactos los originales. Un fallo de generación o escritura opcional no hace fallar un adjunto guardado. Los perfiles no autorizados no pueden leer ni escribir derivadas; borrar metadata elimina su derivada sin cambiar Storage.
4. Implementación y pruebas locales; aplicar migraciones y publicar requieren una operación posterior. La compresión de originales queda fuera.

## Evidencia y publicación

- El 2 de diciembre de 2026 se verificaron 51 imágenes históricas y 51 derivadas en Dashboard (278.630 bytes WebP en total). No reaplicar la migración ni repetir el procesamiento de esos originales al publicar la SPA.

- Vitest con SDK simulado cubre espera de 180 segundos sin polling, consulta según visibilidad, apertura/navegación, error y reintento, compatibilidad sin migración y conservación del original. Prueba aislada en Chrome sin red: PNG sintético de 1600×800 (30.830 bytes) → WebP de 320×160 (4.032 bytes), con transparencia conservada; no es una estimación de ahorro real.
- La [prueba SQL](../supabase/tests/task_attachment_thumbnails.sql) valida límite de bytes, formato básico, roles, lectura por membresía, tablero de solo lectura y borrado en cascada. Pasó en base local desechable con bootstrap e incremental y Auth/Storage simulados.
- La [migración `202612010001`](../supabase/migrations/202612010001_task_attachment_thumbnails.sql) se aplicó en Dashboard de forma independiente: su comprobación de acceso no requiere `202611060001` y no cambia el borrado de tableros. La SPA que usa las miniaturas todavía no se ha publicado en esta operación. Sin migración, la versión nueva de la SPA mantiene la apertura bajo demanda mediante marcadores.
