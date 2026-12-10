# Modelo de datos inicial propuesto

Este documento conserva el diseño inicial de SIGRED. El alcance actual de Santiago es el inventario compartido y el módulo de respaldos/configuraciones. Monitoreo e incidentes son una línea separada y no son tareas pendientes de Santiago; las secciones correspondientes se mantienen únicamente como referencia histórica de diseño y no deben ampliarse como parte de su entrega.

La prioridad de implementación es exponer en React las funciones de inventario y respaldos que ya existen en los modelos, servicios y Django Admin, completando la API protegida donde sea necesario. La presencia de un modelo propuesto o administrable en Django Admin no significa que exista una pantalla React o un flujo operativo completo.

## Principios

- El inventario común es la base para los módulos de Santiago y Kevin.
- SIGRED guarda datos operativos propios, trazabilidad, permisos, estados resumidos y referencias externas.
- Oxidized debe conservar la recolección e historial técnico de configuraciones mientras no se decida otra arquitectura.
- Las credenciales y secretos no deben almacenarse en texto plano.
- Los equipos reales, restauraciones y cambios de configuración requieren autorización de la OTI.
- Las capacidades por dispositivo deben modelarse de forma explícita; no se debe asumir que todos los equipos soportan lo mismo.
- Para SQL Server conviene priorizar campos normalizados, longitudes definidas e índices claros. Usar campos JSON o texto libre solo después de validar soporte y necesidad.

## Módulo compartido: inventario

Responsabilidad: Santiago y Kevin.

### `SuperiorUnit`

Catálogo editable de sedes o campus que sirven como unidad superior para
facultades y oficinas. Ejemplos: “Ciudad Universitaria” (Tarapoto) y “Sede
Moyobamba”.

Campos principales:

- `id`
- `name`
- `city`
- `description`
- `is_active`
- `created_at`
- `updated_at`

### `InstitutionalUnit`

Representa facultades, OTI u otras unidades institucionales.

Campos principales:

- `id`
- `name`
- `code`
- `unit_type`: OTI, facultad, oficina, laboratorio, otro.
- `superior_unit`: relación opcional a una sede/unidad superior del catálogo.
- `parent`: relación heredada entre unidades, conservada para los datos
  existentes; los formularios nuevos usan `superior_unit`.
- `is_active`
- `created_at`
- `updated_at`

Restricciones sugeridas:

- `code` único cuando exista.
- `name` obligatorio.

### `Location`

Representa el lugar concreto donde se encuentra un dispositivo: edificios,
pisos, salas, racks u otros espacios. Las sedes/campus se administran por
separado en `SuperiorUnit`.

Campos principales:

- `id`
- `unit`: unidad institucional a la que pertenece la ubicación.
- `name`
- `location_type`: edificio, piso, ambiente, rack, otro.
- `parent`: relación opcional a otra ubicación.
- `description`
- `is_active`
- `created_at`
- `updated_at`

Relaciones:

- Pertenece a una unidad institucional.
- `parent` organiza ubicaciones físicas dentro de la misma unidad.

Secuencia de alta: se crea primero “Ciudad Universitaria” en `SuperiorUnit`
con ciudad “Tarapoto”; luego se crea FISI en `InstitutionalUnit` y se elige
esa unidad superior; finalmente, se registra en `Location` el edificio o
ambiente de FISI y se asigna allí el dispositivo. “Sede Moyobamba” se agrega
como otra unidad superior. Fabricante y modelo se mantienen como catálogos
independientes.

### `Vendor`

Fabricante del equipo.

Campos principales:

- `id`
- `name`: Cisco, Check Point, otro.
- `website`
- `is_active`

Restricciones sugeridas:

- `name` único.

### `DeviceModel`

Modelo comercial o técnico del equipo.

Campos principales:

- `id`
- `vendor`
- `name`
- `device_family`
- `device_type`: switch, router, firewall, access_point, servidor_red, otro.
- `notes`
- `is_active`

Restricciones sugeridas:

- Único por `vendor` y `name`.

### `Device`

Equipo administrado o inventariado.

Campos principales:

- `id`
- `name`
- `hostname`
- `management_ip`
- `serial_number`
- `asset_code`
- `unit`
- `location`
- `vendor`
- `model`
- `device_type`
- `status`: planned, active, maintenance, retired, unknown.
- `criticality`: low, medium, high, critical.
- `description`
- `is_demo`
- `created_at`
- `updated_at`

Restricciones sugeridas:

- `management_ip` único cuando no sea nulo.
- `serial_number` único cuando no sea nulo.
- `asset_code` único cuando no sea nulo.
- Índices por `unit`, `location`, `status`, `device_type` y `management_ip`.

Notas:

- `is_demo` permite diferenciar datos de desarrollo de inventario real.
- `vendor` y `model` pueden quedar nulos inicialmente si el inventario todavía no está confirmado.
- La unidad del dispositivo debe coincidir con la unidad de su ubicación.

### `DeviceCapability`

Registra capacidades confirmadas por dispositivo o modelo.

Campos principales:

- `id`
- `device`
- `capability`: ssh, telnet, snmp, api, oxidized_backup, config_restore, interface_metrics, otro.
- `status`: unknown, supported, unsupported, pending_test.
- `source`: manual, detected, imported.
- `notes`
- `verified_at`

Restricciones sugeridas:

- Único por `device` y `capability`.

### `ExternalIdentifier`

Vincula dispositivos SIGRED con sistemas externos.

Campos principales:

- `id`
- `device`
- `system`: oxidized, inventario_institucional, otro.
- `external_id`
- `external_name`
- `url`
- `is_active`
- `last_verified_at`

Restricciones sugeridas:

- Único por `system` y `external_id`.
- Único por `device`, `system` y `external_id`.

### `CredentialProfile`

Perfil de credenciales o referencia a un mecanismo seguro.

Campos principales:

- `id`
- `name`
- `purpose`: backup, monitoring, admin, api.
- `auth_type`: ssh_password, ssh_key, snmp_v2, snmp_v3, api_token, otro.
- `storage_reference`
- `is_active`
- `notes`

Notas:

- No guardar contraseñas en texto plano.
- `storage_reference` debe apuntar a una solución segura definida posteriormente.
- La relación con dispositivos puede ser muchos a muchos mediante `DeviceCredentialProfile`.

## Módulo de respaldos y configuraciones

Responsable principal: Santiago.

### `BackupSettings`

Configuración global singleton para la operación de respaldos.

Campos:

- `key`: clave única fija `global`.
- `retention_max_versions`: cantidad máxima de referencias de versión conservadas por dispositivo en SIGRED.
- `retention_days`: antigüedad máxima en días para esas referencias.
- `max_retries`: máximo configurable reservado para el ejecutor de reintentos.
- `failure_notification_email`: destinatario de alertas; no almacena credenciales de correo.
- `updated_at`
- `updated_by`

Reglas:

- Ambos límites de retención se aplican conjuntamente a los registros `ConfigVersion` de SIGRED.
- La limpieza solo elimina referencias locales; no borra el historial técnico de Oxidized.
- La retención se aplica al guardar la política y al registrar versiones nuevas.
- El valor de reintentos se persiste, pero el ejecutor actual aún no procesa reintentos.
- Las alertas de fallos se envían al destinatario configurado mediante SMTP definido en `backend/.env`; si falta `EMAIL_HOST`, los envíos quedan desactivados de forma segura.

### `BackupPolicy`

Define reglas de respaldo para un conjunto de dispositivos.

Campos principales:

- `id`
- `name`
- `description`
- `is_active`
- `default_retry_count`
- `default_timeout_seconds`
- `created_by`
- `created_at`
- `updated_at`

### `BackupPolicyDevice`

Asocia políticas con dispositivos.

Campos principales:

- `id`
- `policy`
- `device`
- `enabled`
- `notes`

Restricciones sugeridas:

- Único por `policy` y `device`.

### `BackupSchedule`

Programación de respaldos.

Campos principales:

- `id`
- `policy`
- `frequency`: manual, daily, weekly, monthly, cron.
- `cron_expression`
- `timezone`
- `next_run_at`
- `is_active`

### `BackupRun`

Ejecución manual o programada.

Campos principales:

- `id`
- `policy`
- `triggered_by`
- `trigger_type`: manual, scheduled, retry, external.
- `status`: pending, running, success, partial, failed, canceled.
- `started_at`
- `finished_at`
- `summary`

### `BackupAttempt`

Resultado por dispositivo dentro de una ejecución.

Campos principales:

- `id`
- `run`
- `device`
- `status`: pending, running, success, failed, skipped.
- `attempt_number`
- `started_at`
- `finished_at`
- `error_code`
- `error_message`
- `oxidized_node_ref`
- `oxidized_version_ref`

Notas:

- SIGRED conserva estado, trazabilidad y referencias.
- Oxidized conserva la recolección técnica y el historial de configuración, salvo decisión posterior.

### `ConfigVersion`

Registro SIGRED de una versión conocida de configuración.

Campos principales:

- `id`
- `device`
- `source`: oxidized, manual_import, demo.
- `external_ref`
- `collected_at`
- `checksum`
- `size_bytes`
- `created_by`
- `notes`

Notas:

- No almacenar automáticamente toda la configuración como texto en SQL Server.
- Si luego se requiere guardar contenido, debe justificarse por recuperación, auditoría o disponibilidad local.

### `ConfigComparison`

Comparación entre dos versiones.

Campos principales:

- `id`
- `device`
- `from_version`
- `to_version`
- `change_summary`
- `diff_external_ref`
- `created_by`
- `created_at`

### `RestorePlan`

Preparación de recuperación supervisada.

Campos principales:

- `id`
- `device`
- `config_version`
- `requested_by`
- `approved_by`
- `status`: draft, pending_approval, approved, executed, canceled, rejected.
- `reason`
- `created_at`
- `approved_at`
- `executed_at`

Notas:

- La restauración real requiere coordinación y autorización de la OTI.
- Este modelo prepara y audita el flujo; no implica ejecución automática inicial.

## Módulo de monitoreo e incidentes

Responsable principal: Kevin.

### `MonitoringProfile`

Define cómo se monitorea un dispositivo o grupo.

Campos principales:

- `id`
- `name`
- `description`
- `is_active`
- `created_at`
- `updated_at`

### `DeviceMonitoring`

Asocia un dispositivo de SIGRED con monitoreo externo.

Campos principales:

- `id`
- `device`
- `profile`
- `enabled`
- `last_sync_at`
- `last_known_availability`

Restricciones sugeridas:

- Único por `device`.

### `AlertRule`

Regla operativa de alerta visible en SIGRED.

Campos principales:

- `id`
- `name`
- `scope`: device, unit, location, global.
- `severity`: info, warning, average, high, disaster.
- `condition_summary`
- `is_active`

Notas:

- SIGRED conserva la regla de negocio, alcance y trazabilidad local.

### `MonitoringEvent`

Evento relevante recibido o registrado.

Campos principales:

- `id`
- `device`
- `source`: manual, system.
- `external_ref`
- `severity`
- `status`: open, acknowledged, resolved, ignored.
- `title`
- `occurred_at`
- `resolved_at`

Notas:

- Guardar solo eventos necesarios para flujos de incidentes e indicadores.

### `Incident`

Caso gestionado por SIGRED.

Campos principales:

- `id`
- `code`
- `device`
- `unit`
- `event`
- `title`
- `description`
- `severity`
- `status`: open, acknowledged, assigned, in_progress, resolved, closed, canceled.
- `assigned_to`
- `opened_by`
- `opened_at`
- `acknowledged_at`
- `resolved_at`
- `closed_at`

Restricciones sugeridas:

- `code` único.
- Índices por `status`, `severity`, `assigned_to`, `device` y fechas.

### `IncidentUpdate`

Historial de seguimiento de un incidente.

Campos principales:

- `id`
- `incident`
- `author`
- `update_type`: comment, status_change, assignment, acknowledgement, resolution.
- `message`
- `old_status`
- `new_status`
- `created_at`

### `MaintenanceWindow`

Ventana de mantenimiento para evitar alertas o interpretar eventos.

Campos principales:

- `id`
- `name`
- `scope`: device, unit, location, global.
- `device`
- `unit`
- `location`
- `starts_at`
- `ends_at`
- `reason`
- `created_by`
- `is_active`

### `TopologyLink`

Relación conocida entre equipos o dependencias.

Campos principales:

- `id`
- `source_device`
- `target_device`
- `link_type`: physical, logical, dependency, uplink, unknown.
- `source_interface`
- `target_interface`
- `confidence`: low, medium, high.
- `source`: manual, imported, discovered.
- `is_active`

Notas:

- Crear solo cuando existan datos suficientes.
- Evitar inventar topología antes de confirmar conexiones.

## Módulo compartido: auditoría e integraciones

Responsabilidad: ambos.

### `AuditLog`

Registro de acciones relevantes.

Campos principales:

- `id`
- `actor`
- `action`
- `module`: inventory, backups, monitoring, accounts, integrations.
- `object_type`
- `object_id`
- `summary`
- `created_at`
- `ip_address`

### `IntegrationEndpoint`

Configuración de servicios externos.

Campos principales:

- `id`
- `name`
- `integration_type`: oxidized, institutional_inventory, other.
- `base_url`
- `status`: planned, configured, active, disabled, error.
- `last_checked_at`
- `notes`

Notas:

- No guardar secretos directamente.
- Usar referencias seguras para tokens o credenciales.

### `IntegrationSyncLog`

Historial resumido de sincronizaciones.

Campos principales:

- `id`
- `integration`
- `started_at`
- `finished_at`
- `status`: success, partial, failed.
- `records_seen`
- `records_created`
- `records_updated`
- `error_message`

## Qué guarda SIGRED y qué conservan los motores externos

### SIGRED

- Inventario institucional y técnico validado.
- Relaciones entre unidades, ubicaciones y dispositivos.
- Capacidades confirmadas por dispositivo.
- Usuarios, permisos y auditoría.
- Políticas, programación, ejecuciones y resultados de respaldos.
- Referencias a versiones de configuración recolectadas.
- Preparación y aprobación de recuperaciones.
- Vínculos con hosts, nodos, triggers o versiones externas.
- Incidentes, asignaciones, comentarios, estados y cierre.
- Indicadores resumidos cuando sean necesarios para reportes.

### Oxidized

- Conexión técnica a equipos para respaldo de configuraciones.
- Recolección de configuraciones.
- Historial técnico de configuraciones y diferencias, salvo que se decida almacenar una copia parcial o completa en SIGRED con justificación.

## Orden de implementación sugerido

1. Conservar y administrar el inventario compartido existente con unidades, ubicaciones, fabricantes, modelos, dispositivos, capacidades e identificadores externos.
2. Completar en React la gestión del inventario que actualmente se opera desde Django Admin, incluyendo las relaciones y validaciones existentes.
3. Mantener grupos y permisos para administración, inventario, respaldos y consulta.
4. Usar datos de demostración claramente marcados con `is_demo=True` mientras no haya un piloto autorizado.
5. Completar en React la gestión de políticas, asignaciones y programaciones de respaldo existentes en el backend.
6. Completar el ciclo SIGRED-Oxidized: solicitud, seguimiento del resultado, intentos, errores y consulta autorizada de versiones.
7. Validar la integración con Oxidized primero en el entorno de pruebas y después con un equipo autorizado por la OTI.
8. Documentar y probar el flujo de respaldos, sus permisos, fallos y recuperación supervisada.

Los modelos y secciones de monitoreo/incidentes de este documento son referencias de un diseño anterior y no forman parte del trabajo de Santiago.
