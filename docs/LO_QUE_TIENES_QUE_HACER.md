# SIGRED: estado actual y trabajo pendiente

**Corte:** 3 de diciembre de 2026  
**Rama publicada:** `master`  
**Último commit comprobado en GitHub:** `c3ac3f6` (`feat: organize inventory catalog views`)

El árbol local contiene cambios adicionales aún no publicados: edición de dispositivos, edición/activación de catálogos y nuevas APIs protegidas. La VM no podrá mostrarlos hasta publicar y desplegar esos cambios.

## Resumen ejecutivo

SIGRED ya cuenta con un backend Django, una base SQL Server restaurada en la VM, un frontend React funcional para los flujos iniciales y Oxidized instalado en el entorno de pruebas. El inventario y los modelos de respaldos existen; el frontend se está construyendo por partes y todavía no cubre toda la administración ni el flujo completo de respaldo.

**Todavía no hay evidencia de una captura de configuración de un equipo real iniciada y completada desde SIGRED.** Oxidized está desactivado para las solicitudes reales y contiene un nodo de demostración. NetBox tampoco está integrado; por ahora el inventario se gestiona directamente en SIGRED.

La administración de Django contiene herramientas para gestionar modelos existentes, pero eso no significa que todas las funciones estén disponibles en el frontend React. Llevar a React las funciones útiles de inventario y respaldos que hoy solo se operan desde Django Admin es trabajo pendiente, no trabajo ya completado.

## Alcance vigente y responsabilidades

- **Alcance de Santiago:** inventario compartido y módulo de respaldos/configuraciones, incluida su experiencia React y la integración con Oxidized.
- **Monitoreo e incidentes:** fuera del alcance de trabajo de Santiago; no son tareas pendientes en este documento y no se deben implementar como parte de esta entrega. Si continúan en otra línea del proyecto, corresponden a su responsable aparte.
- **Usuarios y permisos:** capacidad transversal que se debe mantener coherente con los módulos de inventario y respaldos. Actualmente se administran principalmente desde Django Admin.
- **NetBox:** integración aplazada. No se debe bloquear el inventario propio de SIGRED por no tener acceso a la instancia de otra persona.

## Qué existe

### Entorno y despliegue

- VM Ubuntu de pruebas para SIGRED y Oxidized.
- SQL Server 2025 Developer instalado en la VM; la base `SIGRED` fue restaurada y una comprobación DBCC reportó cero errores.
- Django utiliza una cuenta de aplicación para conectarse a SQL Server. La base original y sus respaldos deben conservarse; no reiniciar ni borrar datos para resolver problemas.
- El servicio `sigred.service` ejecuta Gunicorn en loopback (`127.0.0.1:8000`). El acceso de desarrollo se realizó mediante un túnel SSH.
- El frontend de desarrollo usa Vite en `127.0.0.1:5173` y enruta `/api` al puerto local 8000.
- GitHub `master` contiene el commit `c3ac3f6`. **Falta confirmar en la VM que ese commit ya fue descargado y que el servicio fue reiniciado después de actualizarlo.**
- La edición SQL Server Developer es para desarrollo/pruebas, no una licencia de producción.

### Backend Django

Aplicaciones existentes: `accounts`, `inventory` y `backups`.

**Usuarios y permisos**

- Usuario personalizado de Django, autenticación por sesión y permisos/grupos.
- Django Admin permite administrar usuarios, grupos y modelos según los permisos asignados.
- No existe todavía una pantalla React para crear usuarios, asignar grupos o administrar roles.

**Inventario**

Modelos existentes:

- Unidades institucionales y ubicaciones jerárquicas.
- Fabricantes y modelos de dispositivos.
- Dispositivos con hostname, IP de administración, serie, código patrimonial, unidad, ubicación, fabricante, modelo, tipo, estado, criticidad y marca de demostración.
- Capacidades confirmadas por equipo, identificadores externos y referencias seguras a perfiles de credenciales.
- Validaciones para que ubicación, unidad, fabricante, modelo y tipo del dispositivo sean coherentes.

El frontend publicado puede listar y agregar dispositivos, y agregar unidades, ubicaciones, fabricantes y modelos. El trabajo local añade edición de dispositivos y edición/activación/desactivación de catálogos. El flujo de inventario conserva unidades institucionales, ubicaciones concretas asociadas a cada unidad y dispositivos asignados a una ubicación; fabricantes y modelos siguen como catálogos independientes. Django Admin sigue siendo necesario para gestionar capacidades, identificadores externos y perfiles de credenciales.

**Respaldos**

El backend contiene modelos y administración Django para:

- Políticas y dispositivos asignados a cada política.
- Programaciones.
- Ejecuciones, intentos por dispositivo, estados y errores.
- Referencias a versiones de configuración, comparaciones y planes de recuperación supervisada.

Hay servicios para crear ejecuciones y enviar nodos a Oxidized. La simulación genera datos ficticios únicamente para dispositivos marcados como demo y no contacta a Oxidized ni a equipos.

### Integración con Oxidized

- Oxidized y su servicio web/API están instalados en la VM; su API local respondió correctamente en comprobaciones previas.
- El cliente Django implementa listado de nodos, recarga de la fuente, encolado de un nodo y consulta de configuración.
- La integración está desactivada por configuración (`OXIDIZED_ENABLED=false`).
- El nodo existente es de demostración. No representa un equipo de la universidad.

### Frontend React

El frontend incluye:

- Inicio/cierre de sesión.
- Resumen básico de inventario y respaldos.
- Lista de dispositivos y formularios de alta.
- Submódulos de inventario para dispositivos y catálogos.
- Vista de políticas de respaldo e historial disponible.
- Controles de permisos y avisos para no solicitar capturas reales mientras Oxidized está desactivado.

No es todavía el sistema completo que se había esperado: varias funciones de inventario y respaldos existen en el backend o en Django Admin, pero no en pantallas React.

### Diferencia entre Django Admin y React

Django Admin es una interfaz administrativa genérica para los modelos; no sustituye las pantallas de operación que el usuario espera usar en SIGRED. La existencia de un modelo o de una pantalla en Admin tampoco demuestra que haya un flujo de negocio completo.

- En inventario, Admin incluye capacidades, identificadores externos y perfiles de credenciales asociados a dispositivos, además de filtros y edición. React todavía no ofrece toda esa gestión.
- En respaldos, Admin incluye políticas con asignaciones y programaciones, ejecuciones con intentos, versiones, comparaciones y planes de recuperación. React aún muestra principalmente políticas, ejecuciones e inicia solicitudes manuales bajo controles.
- Prioridad de interfaz: trasladar a React, por etapas, las funciones existentes de inventario y respaldos que sean necesarias para el uso operativo, aprovechando los modelos y servicios existentes y añadiendo API protegida donde falte.
- No crear módulos nuevos de monitoreo o incidentes dentro de esta tarea.

### Verificaciones realizadas para los cambios locales

- `manage.py check`: sin problemas.
- Pruebas Django: 29 aprobadas.
- Build de React/TypeScript: aprobado.
- Lint del frontend: aprobado.

## Inicio del entorno el día de la presentación

Una caída de internet o el cierre de VS Code normalmente corta la conexión SSH, pero no apaga la VM ni detiene servicios `systemd`. Primero vuelve a conectarte a la red institucional o VPN. Si la VM sigue encendida, no reinstales ni vuelvas a configurar nada.

### 1. Comprobar e iniciar servicios en la VM

Desde PowerShell en tu computadora, conecta por SSH:

```powershell
ssh santiago@192.168.50.157
```

`192.168.50.157` es la última IP conocida de la VM; si OTI le asignó otra, usa la IP vigente en ambos comandos `ssh`.

En la terminal de Ubuntu de la VM:

```bash
sudo systemctl status mssql-server sigred oxidized --no-pager -l
```

Si SQL Server o SIGRED aparecen como `inactive`, inícialos en este orden:

```bash
sudo systemctl start mssql-server
sudo systemctl start sigred
```

No uses `restart` si no hace falta. Para comprobar que la API de SIGRED responde desde la VM:

```bash
curl -sS -o /dev/null -w "API CSRF: HTTP %{http_code}\n" http://127.0.0.1:8000/api/csrf/
```

El resultado esperado es `API CSRF: HTTP 200`. Inicia Oxidized únicamente si necesitas mostrarlo y verificaste que sus nodos están autorizados y limitados al entorno demo:

```bash
sudo systemctl start oxidized
```

No habilites capturas reales sin autorización de OTI.

### 2. Reconectar el túnel SSH en Windows

Deja abierta una nueva terminal de PowerShell y ejecuta:

```powershell
ssh -N -L 8000:127.0.0.1:8000 santiago@192.168.50.157
```

Esta terminal queda ocupada mientras el túnel está activo; no cierres esa ventana durante la presentación. En otra PowerShell, comprueba el túnel:

```powershell
curl.exe -sS -o NUL -w "API CSRF: HTTP %{http_code}\n" http://127.0.0.1:8000/api/csrf/
```

También debe responder `HTTP 200`.

### 3. Iniciar React en Windows

En otra terminal de PowerShell, desde el repositorio local:

```powershell
Set-Location C:\Users\Santi\Proyectos\SIGRED\frontend
npm run dev
```

Mantén abierta esa terminal y abre `http://127.0.0.1:5173/` en el navegador. Vite corre en Windows y envía `/api` por el túnel al servicio Django de la VM.

Si una comprobación falla, revisa el estado y los últimos registros del servicio correspondiente antes de reiniciarlo:

```bash
sudo journalctl -u sigred -n 50 --no-pager
sudo journalctl -u mssql-server -n 50 --no-pager
sudo journalctl -u oxidized -n 50 --no-pager
```

**Nota sobre la versión:** estos pasos solo levantan servicios; no publican ni despliegan el trabajo local pendiente. La VM debe actualizarse con el commit que incluya esos cambios antes de presentar las nuevas pantallas o APIs.

## Qué falta

### Prioridad inmediata: confirmar la versión desplegada

1. Publicar los cambios locales pendientes; después, en la VM comprobar que el clon esté en el commit correspondiente, que `sigred.service` esté activo y que el frontend esté consultando el API esperado.
2. Abrir la sección Inventario y comprobar los cinco submódulos. La rama de GitHub ya contiene el rediseño, pero el despliegue en la VM debe verificarse por separado.
3. Confirmar la creación de registros de prueba claramente marcados como demo; no registrar equipos reales ni ejecutar conexiones como parte de esta comprobación.

### Inventario

- Agregar detalle de dispositivos y acciones seguras sobre sus estados.
- Exponer en React la gestión existente en Admin de capacidades, identificadores externos y perfiles de credenciales por referencia. No guardar secretos en SIGRED.
- Definir reglas de duplicados y búsqueda antes de cargar un inventario institucional grande.

### Acceso y configuración de inventario/respaldos

- Hacer que la administración de usuarios/grupos y permisos necesaria para inventario y respaldos sea clara desde React; hoy se gestiona principalmente en Django Admin.
- Definir y probar los permisos de administrador, escritura de inventario, operación de respaldos y consulta con cuentas no administradoras.
- La sección Configuración del frontend está deshabilitada. Falta exponer estado y configuración no secreta relacionada con respaldos/Oxidized.
- No poner contraseñas, tokens ni claves en el repositorio, documentos o comandos visibles.

### Respaldos y configuraciones

- Completar el ciclo de ejecución real: resultado final de Oxidized, estados por dispositivo, errores, reintentos e idempotencia. Encolar un nodo no equivale a demostrar que una captura terminó correctamente.
- Implementar un worker o planificador para `BackupSchedule`; tener el modelo de programación no significa que haya una tarea periódica ejecutándose.
- Llevar a React la gestión de políticas y sus asignaciones y programaciones que hoy se realiza en Admin.
- Añadir pantallas de ejecución e intentos con resultados detallados, además de consulta autorizada de versiones, diferencias y descarga de configuraciones.
- Implementar el flujo de recuperación supervisado que aproveche `RestorePlan`; la presencia del modelo en Admin no significa que exista una recuperación operativa.
- Implementar auditoría útil para acciones del módulo de respaldos.
- Probar errores controlados: nodo inaccesible, credenciales incorrectas, timeout, Oxidized fuera de servicio y falta de permisos.

### Integración y piloto real

- Mantener Oxidized desactivado hasta que la OTI autorice el dispositivo y se valide su modelo, disponibilidad, protocolo y cuenta de mínimo privilegio.
- Verificar primero la comunicación SIGRED → Oxidized en la VM con datos demo; luego coordinar una prueba real controlada.
- No incluir contraseñas de dispositivos en SIGRED ni reutilizar credenciales administrativas.
- No presentar la simulación como respaldo real ni activar una restauración automática.

### Operación, seguridad y documentación

- Verificar configuración de producción/desarrollo, variables de entorno, permisos de archivos, `DEBUG`, hosts permitidos y exposición de red antes de ampliar el acceso.
- Mantener SQL Server, Gunicorn y Oxidized limitados a las redes e interfaces necesarias; no abrir puertos a toda la red como atajo.
- Documentar el procedimiento reproducible de instalación, actualización, pruebas, respaldo y recuperación.
- Actualizar `ESTADO_ACTUAL.md` y el informe de prácticas: contienen afirmaciones anteriores a la creación del frontend y al despliegue posterior, por lo que algunas secciones ya no reflejan el estado al 3 de diciembre.

## Decisiones y límites que se mantienen

- Continuar por ahora con un inventario propio de SIGRED; no depender de NetBox sin acceso y aprobación de su administrador.
- Oxidized conserva el trabajo técnico de recolección e historial de configuraciones; SIGRED conserva políticas, permisos, estados, trazabilidad y referencias.
- El alcance actual de Santiago es inventario y respaldos/configuraciones. Monitoreo e incidentes no forman parte de su lista de trabajo.
- Preservar SQL Server, sus datos y las migraciones existentes. Cualquier cambio de esquema requiere revisar primero el modelo y verificar compatibilidad con SQL Server.
- Los equipos reales, sus credenciales y las pruebas de respaldo/restauración requieren autorización explícita de la OTI.