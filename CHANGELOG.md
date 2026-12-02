# Changelog

## [v0.19.0] - 2026-12-02

### Funcionalidades

- Optimizar nuevos adjuntos JPEG, PNG y WebP estáticos del Kanban en el navegador, sin enviar imágenes a servicios externos.
- Mostrar el ahorro estimado y permitir conservar el original sin cambios. Si no se puede optimizar o el ahorro es menor al 5 %, se conserva el original.
- Mantener intactos los adjuntos históricos. Esta publicación no requiere migraciones ni cambios de backend.

## [v0.18.0] - 2026-12-02

### Funcionalidades

- Mostrar miniaturas privadas en las tarjetas del Kanban y cargar el archivo original únicamente al seleccionar «Ver imagen completa». Los adjuntos sin miniatura conservan la apertura bajo demanda.
- Generar en el navegador una miniatura WebP para nuevos adjuntos JPEG, PNG y WebP compatibles, sin modificar el original. Si no se puede generar, el adjunto sigue disponible.

### Rendimiento

- Cargar miniaturas cerca del área visible y eliminar la renovación masiva de firmas cada 45 segundos. El detalle firma únicamente el archivo que se solicita abrir.
- Las 51 imágenes históricas verificadas en Dashboard ya disponen de miniatura. Esta publicación de la SPA no requiere reaplicar SQL ni reprocesar imágenes.

## [v0.17.0] - 2026-11-24

### Funcionalidades

- Añadir «Vaciar Finalizadas» junto al contador para administradores de tableros activos. La acción exige confirmar el borrado permanente de todas las tareas finalizadas del tablero, incluso las ocultas por filtros.
- Mantener intactos los demás tableros y columnas. El borrado usa los permisos existentes y no elimina los archivos adjuntos de Storage.

### Documentación

- Documentar la confirmación y el contrato de borrado en la spec Kanban y en los catálogos de datos y componentes.

## [v0.16.0] - 2026-11-06

### Funcionalidades

- Dejar los tableros desactivados en **solo lectura para todos los roles**, incluido el administrador activo. La migración `202611060001_inactive_board_readonly.sql` añade policies restrictivas de escritura sobre `tasks`, `task_assignees`, `comments`, `task_attachments` y `storage.objects`, y guardas `lock_writable_*` en las RPCs de escritura; el rechazo del servidor es `55000`.
- Reflejar la regla en la interfaz: `BoardRoute` propaga `readOnly` y el tablero muestra el aviso «Tablero desactivado: solo lectura. Actívalo para realizar cambios.»; «Gestionar miembros» y «Cambiar nombre» solo se ofrecen en tableros activos.
- Ejecutar el borrado permanente **solo en servidor** mediante la nueva Edge Function `board-delete`: valida el bearer, rechaza sesiones OAuth, exige administrador activo y coordina la limpieza de Storage con el borrado relacional mediante `prepare_board_deletion` y `finish_board_deletion`, con manifiesto en `board_deletion_jobs`.
- Revocar `delete_inactive_board` y sus grants: el cliente deja de enumerar rutas y borrar objetos de Storage, y no conserva una vía alternativa de borrado. Un fallo deja el tablero inactivo, bloquea la reactivación y permite reintentar.
- Proteger el arranque local: `npm run dev` ejecuta `scripts/dev.mjs`, que elimina `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` del entorno heredado antes de cargar Vite, sin registrar valores ni alterar el shell padre.

### Documentación

- ADR 0007 (`borrado-tablero-solo-servidor`) y guía `docs/tableros-solo-lectura.md` con el orden de despliegue, el checklist manual y los límites.
- Sincronización de `.architecture/`, `.data/`, `.design/`, `.navigator/`, `README.md`, `AGENTS.md` y `supabase/README.md`.

### Otros

- Sincronizar `package-lock.json`, que permanecía en `0.14.0` pese a la publicación de `v0.15.0`.

### Verificación y límites

- 215 pruebas Vitest superadas (23 archivos), 18 pruebas Deno de Edge (6 de `board-delete` y 12 de `admin-users`), 19 pruebas Deno MCP y 2 comprobaciones de paridad de bootstrap.
- Suites SQL en PostgreSQL 16 desechable con Auth y Storage simulados, en modos incremental y bootstrap, incluida la concurrencia de creación y desactivación; `npm run test:dev-env` 4/4, lint, build y `git diff --check` correctos.
- **La migración `202611060001` no está aplicada en el proyecto remoto y `board-delete` no está desplegada.** El push a `main` publica la SPA en GitHub Pages, pero Pages no despliega SQL ni Edge Functions: hasta aplicar la migración y desplegar la función, el entorno desplegado conserva el comportamiento anterior. La migración no es idempotente: no debe reaplicarse.
- No hay E2E automatizado con cuentas reales, ni verificación en navegador autenticado, ni Storage real; los mocks de Edge no acreditan Auth, OAuth ni Storage reales.

## [v0.15.0] - 2026-11-04

### Funcionalidades

- Soporte de temas duales: **Oscuro · Noche** (por defecto) y **Claro · Estudio**, con paletas de tokens CSS refinadas.
- Selector accesible de tema de apariencia en la pantalla de Perfil (`ProfilePage.tsx`).
- Persistencia de la preferencia de tema en la cuenta de usuario mediante `public.profiles.theme_preference` y sincronización en tiempo real vía `AuthContext`.
- Migración Postgres `202611040001_profile_theme.sql` y actualización del esquema base `supabase-schema.sql`.

### Verificación

- 211 pruebas Vitest superadas (23 suites de pruebas).
- Linter sin errores ni advertencias y build validado.

## [v0.14.1] - 2026-11-04

### Correcciones

- Eliminar el rebote y parpadeo visual al mover tarjetas en el tablero (tanto mediante controles de flecha como arrastrando con drag and drop). Se preserva el estado optimista hasta recibir los datos actualizados del servidor y se sincroniza inmediatamente la caché de React Query.

### Verificación

- 211 pruebas Vitest superadas (23 archivos de prueba).
- Verificación estática con ESLint (0 errores) y compilación de producción con Vite (`npm run build`).

## [v0.14.0] - 2026-11-02

### Funcionalidades

- Unificar el consentimiento MCP de lectura, adjuntos y workflow con avance automático; la revocación retira la conexión completa y el modo automático no declara aprobación humana.
- Permitir iniciar tareas asignadas, registrar resultados y enviar a revisión en modo automático, manteniendo controles de acceso, versión e idempotencia.

### Correcciones

- Conservar la última extensión al renombrar adjuntos en la interfaz y cubrir archivos con y sin extensión.
- Aclarar el error `PGRST202` al borrar tableros y documentar la corrección focalizada de la RPC aplicada anteriormente.

### Verificación y límites

- Aprobar build, lint y 205 pruebas Vitest; 12 pruebas Deno de administración, 14 del servidor MCP y la comprobación de equivalencia del bootstrap.
- Aprobar pruebas SQL en PostgreSQL desechable con Auth y Storage simulados, en modos incremental y bootstrap, incluidas concurrencia, idempotencia y revocación.
- El push a Pages no despliega migraciones ni funciones Supabase. No se acredita la versión remota exacta de MCP ni el E2E completo de consentimiento, navegador y Storage real; persisten discrepancias históricas del ledger y el riesgo de falta de atomicidad entre Storage y SQL.

## [v0.13.0] - 2026-10-29

### Funcionalidades

- Autorizar identidad y cinco permisos MCP en una sola aceptación al conectar; mostrar y permitir retirar permisos individualmente, todos los de tareas o la conexión completa desde Perfil.
- Exigir asignación en la tarea para todos los roles, incluido admin, y limitar la lectura a Backlog, Por hacer y Haciendo, conservando las comprobaciones de acceso al tablero.
- Añadir `read_task_attachment` para estudiar texto/código UTF-8 por fragmentos e imágenes PNG/JPEG/GIF/WebP como contenido MCP, con límite de 5 MiB. Otros formatos conservan un enlace temporal y una advertencia de que no se extrajeron.
- Incorporar `start_task`, `record_task_result` y `submit_task_for_review`: iniciar en Haciendo, comentar el trabajo/las aclaraciones/validaciones y enviar a En revisión tras aceptación declarada del usuario. Finalizadas, asignación y reapertura permanecen manuales.
- Evitar comentarios duplicados al reintentar solicitudes y rechazar mutaciones con una versión de tarea obsoleta. Conexiones antiguas no reciben escritura silenciosamente.

### Activación y verificación del backend

- Aplicar exclusivamente `202610290001_mcp_workflow.sql` en Supabase, con preflight, historial remoto aislado y dry-run que seleccionó solo esa migración; no alterar Vault, roles, seeds ni el ledger histórico.
- Desplegar `mcp` como Edge v4 ACTIVE con `verify_jwt=false`; aplicación MCP `0.3.0`. Los hashes de los cuatro archivos descargados (`index.ts`, `task.ts`, `workflow.ts`, `deno.json`) coinciden con el código local.
- Aprobar las pruebas SQL remotas de identidad, lectura y workflow con fixtures revertidos; comprobar grants/RLS, ausencia de datos de prueba residuales y preservación de datos del producto. `whoami` real funciona y la solicitud anónima conserva HTTP 401 con desafío OAuth.

### Documentación y verificaciones locales

- Actualizar contratos MCP en `.data/`, consentimiento/conexiones en `.design/` y guías de clientes/prueba/operación. Las marcas de «local sin deploy» son previas a esta activación; este changelog registra la evidencia operativa nueva, sin sincronizar automáticamente esos índices.
- Repetir en un worktree aislado `npm ci`, 203 pruebas Vitest, lint y build; npm no reportó vulnerabilidades conocidas. Aprobar 19 Deno MCP, 12 Deno de administración y seis suites SQL locales en incremental/bootstrap, además de concurrencia e idempotencia.

### Límites y pendientes

- Publicar Git/Pages no sustituye el E2E de consentimiento/revocación en navegador, el catálogo autenticado renovado ni el estudio de tareas y adjuntos reales desde el cliente LLM; estas comprobaciones continúan pendientes.
- Los flags `user_approved` y `user_validated` son declaraciones del cliente; el servidor no puede acreditar el contenido de la conversación ni que el LLM haya entendido los archivos. Una URL no equivale a archivo estudiado.
- Enlaces emitidos y archivos ya descargados no se revocan retroactivamente. El recibo idempotente conserva payload/resultado; su retención sigue pendiente de definición. Persisten avisos de bundle >500 kB y `__dirname` de Vite.

## [v0.12.1] - 2026-10-29

### Correcciones

- Actualizar React Router DOM a 7.18.5, Zod a 4.6.7 y Vite a 8.3.5, junto con las dependencias transitivas afectadas del lock npm, sin aplicar `npm audit fix` global.
- Fijar Zod 4.6.7 también en MCP; conservar SDK MCP 1.32.2 y Supabase JS 2.105.1. Las auditorías npm completa/de producción y Deno no reportan vulnerabilidades conocidas en las dependencias locales comprobadas.
- Ampliar las pruebas SQL con lectura de invitados miembros, independencia de offsets y resultados explícitos visibles desde la CLI.

### Activación y verificación operativa

- Aplicar únicamente `202610280003_mcp_task_read.sql` en el proyecto Supabase de Dashboard Furthurr mediante un directorio temporal con el historial remoto descargado y dry-run previo. Comprobar su registro, RLS, definiciones y grants; no reconciliar ni reaplicar migraciones históricas ausentes del ledger.
- Desplegar `mcp` como Edge v3 ACTIVE con `verify_jwt=false`; el código descargado coincide con `index.ts`, `task.ts` y `deno.json` locales. La versión de aplicación MCP sigue siendo 0.2.0.
- Ejecutar las suites remotas `mcp_task_read.sql` y `mcp_identity.sql`: PASS, con fixtures revertidos y ausencia de cuentas, clientes y tableros de prueba residuales. Validan SQL y roles, no OAuth E2E ni Storage real.
- Verificar 200 pruebas Vitest, 11 Deno MCP, 12 Deno de administración, lint/build y cuatro suites SQL locales en bootstrap e incremental; respuesta HTTP del frontend Vite y de Pages. Una llamada MCP real a `whoami` funciona después del despliegue.

### Límites y pendientes

- No se acredita todavía el catálogo autenticado renovado con ambas herramientas, el consentimiento OAuth desde navegador, una consulta MCP satisfactoria de tarea ni la descarga real/caducidad/renovación de un adjunto nuevo.
- OpenCode CLI 1.18.34 informa conexión OAuth activa, pero la ejecución mediante su modelo falla con HTTP 401 del proveedor; la API local también exige autenticación. No se extraen credenciales ni se desactivan controles. El controlador de navegador `orca` no está disponible.
- El origen de Pages supera el preflight MCP; localhost no está en la allowlist de Edge. El portal gestiona consentimiento mediante RPC Supabase, no mediante llamadas de navegador a Edge; el cliente MCP nativo no necesita Origin. No ampliar CORS como sustituto de una prueba E2E.
- Se conservan los avisos de bundle >500 kB y `__dirname` ante el futuro config loader nativo de Vite. No se certifica compatibilidad universal de clientes ni se declara el MCP completamente verificado.

## [v0.12.0] - 2026-10-28

### Funcionalidades

- Incorporar el servidor MCP remoto con OAuth/PKCE, identidad `whoami`, consentimiento y presets de instalación por cliente.
- Añadir `get_task` para consultar por UUID título, descripción, estado, prioridad, notas, tablero, responsables, comentarios y adjuntos, con paginación independiente para comentarios y archivos.
- Exigir autorización adicional de lectura por sesión desde Conexiones; nuevas sesiones no heredan permisos y retirar lectura conserva el acceso a identidad.
- Permitir copiar el UUID completo desde la tarjeta y el detalle de tarea, con confirmación y fallback manual si el portapapeles falla.
- Agrupar a la derecha los iconos de copiar ID y comentarios con el mismo estilo de botón.

### Correcciones

- Priorizar los tableros con tareas pendientes propias, según el cambio de tableros ya incorporado tras v0.11.0.
- Validar el piloto OAuth remoto y aclarar autenticación e instalación en OpenCode y otros clientes.

### Backend y permisos

- Agregar `202610280003_mcp_task_read.sql` y su equivalente en el bootstrap para consentimiento por sesión y RPC de lectura, sin grants directos de tablas/Storage ni herramientas MCP de escritura.
- Exigir membresía explícita en un tablero activo para cuentas no administradoras; la asignación sola, admitida por el portal, no concede lectura MCP. Administradores activos conservan acceso a tableros desactivados.
- Generar enlaces de adjuntos de 60 segundos exclusivamente en servidor tras autorizar la tarea y validar origen, bucket y path. Las rutas legacy no validables conservan metadata con `download_error`.
- Mantener aislados los tokens OAuth y la credencial privilegiada de firma; no exponerla en frontend, presets ni clientes MCP.

### Documentación y verificación

- Actualizar contratos, arquitectura, diseño y guía gestionada de documentación; añadir `docs/prueba-mcp.md` con secuencia de activación, matriz de permisos y registro de resultados.
- Verificar `npm ci`, build, lint y 200 pruebas Vitest en el árbol de trabajo, además de 11 pruebas Deno MCP y 12 de administración.
- Ejecutar cuatro suites SQL locales en bootstrap e incremental sobre PostgreSQL 16 desechable con Auth/Storage simulados y fixtures revertidos. No equivale a E2E OAuth ni firma real en Supabase.

### Instalaciones existentes y límites

- Esta publicación de Git no aplica SQL ni despliega Edge Functions. Revisar ledger y objetos reales, aplicar únicamente la migración pendiente y desplegar `mcp` por separado; no ejecutar `db push` a ciegas ni reejecutar el bootstrap.
- Pages publica únicamente la SPA. El MCP remoto de fase 2, la descarga real de archivos y la autorización con clientes reales siguen pendientes de verificación según `docs/prueba-mcp.md`.
- La versión de aplicación del servidor MCP es `0.2.0`; no confundirla con la versión del proyecto `0.12.0` ni con la versión numérica de despliegue Edge.
- Advertencias de dependencias: `npm ci` reportó 12 vulnerabilidades (1 baja, 1 moderada y 10 altas); `npm audit --omit=dev` reportó 4 altas en React Router, ws y Zod. El MCP fija Zod `4.3.6`, dentro del rango afectado señalado por npm; requiere revisión y remediación de dependencias. No se ejecutó `npm audit fix` ni se certifica la seguridad de esta versión.
- Persiste el aviso de bundle principal superior a 500 kB. Retirar permisos no invalida retroactivamente enlaces emitidos ni datos descargados; no se interpreta el contenido de archivos.

## [v0.11.0] - 2026-10-28

### Funcionalidades

- Añadir «Tableros con mis tareas pendientes» sin repetir sus tarjetas en «Tableros activos».
- Mostrar el conteo «Mis tareas pendientes» además del total del tablero.
- Mostrar avatar y primer nombre de miembros y responsables en las tarjetas, sin duplicados.
- Refrescar el listado tras cambios en tareas, responsables, miembros y traslados.

### Backend y permisos

- Conceder acceso a tableros activos mientras la cuenta conserve alguna tarea asignada, manteniendo la membresía explícita como vía adicional.
- Ampliar la RPC del catálogo con conteos personales y personas del tablero.
- Aplicar `202610280001_board_assignment_access.sql` por separado de Pages; aplicada y verificada en Supabase remoto el 2026-10-28 con pruebas transaccionales de acceso, conteos, deduplicación, desactivación y revocación.
- Esta migración no aplica las migraciones anteriores de adjuntos, borrado de tableros o avatares; su despliegue no queda acreditado por esta release.

## [v0.10.0] - 2026-10-27

### Funcionalidades

- Permitir renombrar y eliminar adjuntos desde el detalle de tarea, con confirmación y permisos por uploader, creador de la tarea o administrador activo.
- Permitir eliminar permanentemente tableros desactivados; se eliminan tareas y relaciones asociadas.
- Añadir avatares de perfil propios y edición administrativa, con imágenes JPG/PNG/WebP de hasta 2 MiB.

### Backend y permisos

- Añadir migraciones para gestión de adjuntos, borrado de tableros inactivos y políticas de avatares; actualizar el bootstrap SQL.
- Limitar el cambio de metadata de adjuntos a `file_name`; asegurar las operaciones de eliminación de tableros mediante RPC y limpieza de Storage.

### Documentación y verificación

- Actualizar specs, guías operativas, contratos de datos y documentación de arquitectura, diseño y navegación.
- Verificar TypeScript, ESLint, 174 pruebas Vitest, 11 pruebas Deno y build de Vite correctos. El build mantiene el aviso de chunk principal superior a 500 kB.
- La aplicación remota de las migraciones `202610260001`–`202610260003` y sus pruebas SQL no se verificaron en este release.

### Instalaciones existentes

- Aplicar las migraciones pendientes `202610260001_task_attachment_management.sql`, `202610260002_delete_inactive_boards.sql` y `202610260003_profile_avatars.sql`, en ese orden y después de las migraciones de tableros. El build de GitHub Pages no aplica SQL.

## [v0.9.0] - 2026-10-23

### Funcionalidades

- Abrir directamente «Comentarios» desde una tarjeta Kanban y mostrar el badge solo cuando hay comentarios.
- Ampliar imágenes mostrando el título de la tarea, el nombre del archivo y la descripción, con navegación entre las imágenes de esa tarea.

### Documentación y verificación

- Actualizar el catálogo visual y la guía del proyecto; la ampliación detallada de la spec UX permanece pendiente por el límite efectivo de escritura del host.
- Verificar 140 pruebas Vitest, TypeScript, lint y build correctos; el build conserva el aviso de chunk principal superior a 500 kB.

## [v0.8.1] - 2026-10-23

### Correcciones

- Evitar que el fallo de `tasks_with_stats` impida cargar el tablero: consultar por IDs de tareas y contar desde `comments` como fallback paginado.
- No añadir ni solicitar `board_id` a la vista, que puede proceder de una instalación donde la columna se añadió después de crearla.

### Verificación

- Verificar 138 pruebas Vitest, `tsc -b`, `npm run lint` y build de Vite correctos.

## [v0.8.0] - 2026-10-23

### Funcionalidades

- Mostrar el total de comentarios de cada tarea mediante un indicador accesible en su tarjeta.
- Permitir pegar imágenes del portapapeles al crear una tarea y en la pestaña «Adjuntos» del detalle.

### Documentación y verificación

- Alinear la documentación de datos, diseño, arquitectura, navegación y guía del proyecto con los cambios incluidos.
- Verificar 135 pruebas Vitest, TypeScript, lint y build.

## [v0.7.0] - 2026-10-22

### Funcionalidades

- Mantener accesible «Nueva tarea» con un botón flotante fijo al desplazarse por el tablero.

## [v0.6.0] - 2026-10-22

### Funcionalidades

- Separar el selector de tableros en «Tableros activos» y «Tableros desactivados»; la sección de desactivados solo se muestra al administrador activo.
- Mostrar el badge «Tareas pendientes» con la suma de tareas en `backlog`, `por_hacer` y `haciendo` de cada tablero.
- Añadir las acciones «Cambiar nombre» y «Desactivar|Activar» en el selector, con diálogo de renombrado y de confirmación que explica el efecto sobre los miembros.
- Traducir los errores de Supabase (permisos, sesión caducada, nombre duplicado o inválido) a mensajes accionables y conservar el borrador tras un fallo.
- Limitar los destinos de traslado de una tarea a tableros activos.

### Permisos y backend

- Añadir `boards.is_active` y las RPCs `rename_board`, `set_board_active` y `list_boards_with_pending_counts`. El catálogo de tableros pasa a obtenerse por RPC, que replica la visibilidad de RLS.
- Reservar el renombrado y la activación/desactivación al administrador activo en el servidor (`42501`); desactivar un tablero conserva tareas, comentarios, adjuntos y membresías, y sus miembros pierden el acceso, también por URL directa, mientras el administrador activo lo mantiene y puede reactivarlo.
- Corregir la recursión RLS de `INSERT ... RETURNING` con `202610220001_board_access_returning.sql` y reescribir la policy «Accessible boards» sin invocar funciones que lean `boards`; los miembros leen su propia fila de `board_members` con la policy «Members read own memberships».

### Documentación y verificación

- Verificar 128 pruebas Vitest en 15 archivos, `npm run lint` y `npm run build` correctos; el build mantiene la advertencia de chunk principal superior a 500 kB.
- Validar el SQL contra PostgreSQL 16 local con Auth/Storage simulados por dos rutas: bootstrap nuevo y base existente con las dos migraciones del 2026-10-22. Los probes de `supabase/tests/boards.sql` pasan en ambas.
- Comprobar en Chrome headless con CDP contra `npm run dev`, con llamadas a Supabase simuladas: las dos secciones, el badge, el renombrado, el ciclo desactivar/reactivar y la vista sin acciones para cuentas no administradoras.
- Actualizar especificaciones, contratos, documentación de diseño, arquitectura, índices del proyecto y guía operativa de Supabase.
- Límites de la evidencia: no hay pruebas E2E con cuentas reales ni auditoría de accesibilidad; la verificación local usa Auth/Storage simulados y no reproduce el entorno Supabase.

### Notas de despliegue

- `202610220001_board_access_returning.sql` y `202610220002_board_lifecycle.sql` ya están aplicadas en el proyecto Supabase remoto, en ese orden, el 2026-10-22. Tras aplicarlas pasan las tres suites remotas (`boards.sql`, `task_assignments.sql` y `user_access.sql`) y revierten sus fixtures con `ROLLBACK`; el proyecto conserva sus 4 tableros y sus 32 tareas.
- En una instalación existente que no las tenga, aplicarlas en ese orden antes de publicar la SPA compatible. El bootstrap `supabase-schema.sql` ya incluye los mismos objetos.
- La publicación de la SPA en GitHub Pages ocurre con este push a `main`; el workflow de Pages no aplica SQL ni Edge Functions.

## [v0.5.0] - 2026-10-22

### Funcionalidades

- Permitir que un administrador activo promueva cuentas `usuario` o `invitado` a `admin` desde «Usuarios», sin alterar el estado de la cuenta.

### Permisos y backend

- Añadir una acción específica en `admin-users`, protegida por autorización del administrador activo y sin permitir degradar administradores.

### Documentación y verificación

- Actualizar especificaciones, contratos y guías operativas sobre la promoción administrativa.
- Verificar 115 pruebas Vitest, 11 pruebas Deno, lint, build y diff-check. El build mantiene la advertencia de chunk superior a 500 kB.

### Notas de despliegue

- Re-desplegar la Edge Function `admin-users` para habilitar la acción. No se ha hecho deploy del backend.

## [v0.4.0] - 2026-10-21

### Funcionalidades

- Seleccionar un tablero después del inicio de sesión y volver al selector desde el Kanban.
- Crear tableros como administrador y asignar o retirar miembros por tablero.
- Trasladar tareas a otro tablero accesible conservando la tarea y sus relaciones.

### Permisos y backend

- Añadir las tablas `boards` y `board_members`, exigir `board_id` en cada tarea y restringir tareas y recursos asociados por RLS.
- Crear `Offline` y `General`; las tareas existentes y cuentas activas existentes se asignan a `Offline`, mientras `General` empieza vacío.
- Hacer que los traslados y la gestión de miembros se validen en RPCs; las asignaciones de tareas no conceden acceso a un tablero.
- Usar Storage privado y enlaces firmados breves para adjuntos, incluyendo compatibilidad de lectura para paths anteriores.

### Documentación y verificación

- Actualizar modelos, contratos, permisos, flujo visual, arquitectura, índices y guía operativa de Supabase.
- Verificar con `npm ci`, build, lint y 111 pruebas Vitest. Los probes SQL pasaron contra bootstrap y migración incremental en PostgreSQL local embebido con Auth/Storage simulados; Chromium verificó el flujo a 360/768/1440 px con backend simulado.

### Notas de despliegue

- En instalaciones existentes, aplicar `supabase/migrations/202610210001_boards.sql` después de las migraciones previas y antes de publicar esta SPA. El build de GitHub Pages no aplica SQL.
- La secuencia de migraciones se aplicó y los probes SQL pasaron en el proyecto Supabase seleccionado el 2026-10-21. El push a `main` y la publicación en Pages siguen pendientes.
- El build informa que el chunk JavaScript principal supera 500 kB. `npm ci` informa 11 vulnerabilidades en dependencias (1 baja, 1 moderada y 9 altas).

## [v0.3.0] - 2026-10-20

### Funcionalidades

- Editar cualquier tarea desde su detalle, propia o ajena, con cualquier cuenta activa: título, descripción, estado y prioridad quedan guardables para `admin`, `usuario` e `invitado`.
- Mover y reordenar cualquier card del tablero, con independencia de quién la creó.
- Mantener «Eliminar tarea» reservado a quien creó la tarea o a un administrador.

### Permisos y backend

- Ampliar la policy de `UPDATE` sobre `tasks` a toda cuenta autenticada y activa, y sustituir el permiso de tabla completa por permisos por columna sobre `title`, `description`, `status`, `priority` y `position`.
- Impedir que el cliente escriba `created_by`, de modo que nadie puede reclamar una tarea ajena para después eliminarla.
- Añadir la migración `supabase/migrations/202610200002_shared_task_editing.sql` para instalaciones existentes y actualizar el bootstrap `supabase-schema.sql`.
- Actualizar las pruebas transaccionales de permisos y asignaciones con las nuevas reglas de edición, propiedad y borrado.

### Documentación y verificación

- Actualizar las especificaciones de requisitos, permisos, UI/UX, Kanban y progreso, además de la guía operativa de Supabase y la documentación del proyecto.
- Verificar con `npm ci`, build, lint, 89 pruebas de frontend, 9 pruebas de la Edge Function y las dos suites SQL transaccionales con `ROLLBACK`.

### Notas de despliegue

- La migración de edición compartida ya está aplicada en la instalación vinculada; GitHub Pages publica la SPA con este release.
- La Edge Function `admin-users` no cambia en esta versión y no requiere redespliegue.

## [v0.2.0] - 2026-10-20

### Funcionalidades

- Administrar cuentas desde «Usuarios»: listado paginado, alta confirmada, edición de nombre, contraseña y activación/desactivación.
- Agrupar las opciones de cuenta en un menú lateral según el rol y permitir editar el nombre y la contraseña del perfil propio.
- Filtrar el tablero por una o varias personas, con «Todos» por defecto y recuperación automática al quitar la última selección.
- Precargar los responsables seleccionados en el filtro al crear tareas; con «Todos» iniciar sin asignados.
- Asignar responsables desde un desplegable en creación y detalle: ocultar los ya elegidos, devolverlos al retirarlos y añadir todos los activos mediante «Todos».
- Crear tareas con sus responsables en una transacción y guardar asignaciones por separado desde cualquier cuenta activa.

### Permisos y backend

- Incorporar el estado activo de cuenta y comprobarlo en las rutas protegidas, las policies RLS y las operaciones administrativas.
- Restringir los cambios administrativos a la Edge Function `admin-users`, sin claves privilegiadas en el frontend.
- Incluir migraciones incrementales, configuración de registro público deshabilitado y pruebas transaccionales de permisos/asignaciones.

### Documentación y verificación

- Actualizar especificaciones, documentación del proyecto y guías de despliegue; registrar el proceso de release y excluir temporales de Supabase.
- Verificar instalación con `npm ci`, build, lint, 86 pruebas de frontend, 9 pruebas de la Edge Function y dos suites SQL con `ROLLBACK`.

### Notas de despliegue

- GitHub Pages publica la SPA; las migraciones y `admin-users` se despliegan por separado siguiendo `supabase/README.md`.
- La instalación vinculada ya dispone de los cambios SQL; las pruebas remotas de permisos y asignaciones se verificaron antes de publicar y la función administrativa se redesplegó con esta versión.
- Pendiente de mantenimiento: npm informa 11 vulnerabilidades en las dependencias actuales (1 baja, 1 moderada y 9 altas).

## [v0.1.0] - 2026-10-19

### Funcionalidades

- Crear la aplicación web con autenticación Supabase y un tablero Kanban para gestionar tareas.
- Definir el esquema inicial de datos para tareas, comentarios y adjuntos.
- Añadir controles accesibles para mover y reordenar tareas entre columnas.
- Mejorar las interacciones del tablero e incorporar notificaciones temporales.
- Permitir adjuntar varios archivos al crear una tarea y mostrar previsualizaciones de imágenes en las tarjetas.

### Correcciones

- Corregir la configuración del bucket de adjuntos y errores de compilación.
- Corregir los controles de movimiento del tablero y conservar nombres accesibles en autenticación.

### Documentación y mantenimiento

- Añadir especificaciones del producto y documentación operativa del proyecto.
- Unificar la licencia del proyecto bajo MIT.
