# Guía de Diseño y Desarrollo Frontend de SIGRED (React + TailAdmin)

Esta guía define la arquitectura visual, la estructura de pantallas y las reglas de integración del frontend único de **SIGRED** (Sistema de Gestión de Red - OTI UNSM), utilizando **React + TypeScript + Tailwind CSS** con la plantilla gratuita de **TailAdmin**.

> [!IMPORTANT]
> El frontend es únicamente la capa de presentación. **No modifica ni reemplaza** la lógica de negocio, modelos, migraciones ni permisos del backend en Django. Toda integración interna (como la recolección real de configuraciones mediante **Oxidized**) vive en el backend y se expone al frontend mediante la API de Django.

---

## 1. Principios generales

1. **Un solo frontend:** Inventario, Respaldos/Configuraciones y Administración de usuarios/permisos conviven en una sola aplicación React.
2. **Backend como fuente de verdad:** Django controla la autenticación, los permisos por rol/grupo y las reglas de negocio. Ocultar botones en React es solo visual; la seguridad real se valida en la API de Django.
3. **Sin secretos en el cliente:** Nunca almacenar ni mostrar credenciales de dispositivos, tokens de Oxidized ni variables de `backend/.env` en el navegador.
4. **Datos de demostración claros:** Mientras no haya conexión con equipos reales o con Oxidized activo, los registros de prueba (`is_demo=True`) deben mostrarse claramente identificados como `DEMO` en la interfaz.

---

## 2. Plantilla visual: TailAdmin (Free / MIT)

Se adopta la estructura y componentes de **TailAdmin React + TypeScript + Tailwind CSS** (versión gratuita/open-source) para lograr una interfaz limpia, moderna y responsiva:

* **Layout principal:**
  * **Sidebar (Barra lateral única):** Navegación agrupada por módulos (`Dashboard`, `Inventario`, `Respaldos`, `Administración`); `Configuración` queda en el pie, justo encima de `Cerrar sesión`.
  * **Header (Cabecera común):** Buscador rápido, indicador de entorno (`DEMO` / `PRODUCCIÓN`), notificaciones de ejecuciones recientes y menú del usuario autenticado. La opción `Mi perfil / Cambiar contraseña` abre el formulario personal de contraseña.
* **Componentes reutilizables de TailAdmin:**
  * **Cards de resumen:** KPIs en el panel principal (total de dispositivos, respaldos exitosos, fallidos, cobertura).
  * **Tablas:** Con buscador, filtros por unidad/estado, paginación y estado vacío (*empty state*).
  * **Badges de estado:** Colores consistentes (`success` verde, `warning` ámbar, `danger` rojo, `info` azul, `demo` gris/violeta).
  * **Modales y formularios:** Para crear/editar registros, confirmar ejecuciones manuales de respaldo y aprobar recuperaciones.

### Identidad visual (UNSM)
* Mantener la sobriedad institucional de la **Universidad Nacional de San Martín (UNSM)** sobre la base de TailAdmin (modo claro por defecto, con soporte opcional de modo oscuro de TailAdmin).
* Usar colores semánticos consistentes para estados operativos (activo, inactivo, en cola, exitoso, error).

---

## 3. Pantallas principales (Alcance Inventario y Respaldos)

### A. Panel General (Dashboard)
* Resumen de dispositivos registrados vs. dispositivos con respaldo reciente.
* Últimas ejecuciones de respaldo (manuales y programadas) con su estado.
* Accesos rápidos a dispositivos con fallos recientes.

### B. Módulo de Inventario
Secuencia jerárquica clara y editable:
1. **Unidades superiores / Sedes** (catálogo editable).
2. **Unidades institucionales / Facultades** (asociadas a una sede).
3. **Ubicaciones físicas** (asociadas a una unidad).
4. **Dispositivos de red** (fabricante, modelo, IP de administración, tipo, estado, capacidades e identificadores externos como Oxidized).
5. **Detalle de dispositivo:** Vista central que une los datos del equipo con su historial de respaldos, versiones de configuración y acciones disponibles.

### C. Módulo de Respaldos y Configuraciones
1. **Políticas y programaciones:** Listado, creación, edición, asignación de dispositivos y activación/desactivación de políticas de respaldo.
2. **Ejecuciones e intentos:** Historial con detalle por dispositivo (estado, errores, reintentos); las políticas exclusivamente DEMO se pueden ejecutar en modo simulado sin conectar con Oxidized.
3. **Historial de versiones:** Lista las versiones por dispositivo y permite consultar su contenido en modo de solo lectura. Las versiones DEMO deben identificarse y usar contenido ficticio.
4. **Comparación (Diff):** Permite elegir dos versiones del mismo dispositivo y consultar el diff sin modificar las configuraciones.
5. **Planes de recuperación supervisada:** Flujo para solicitar, aprobar y registrar recuperaciones, respetando permisos diferenciados. Registrar la ejecución no envía comandos de restauración al equipo.

El contenido y diff de versiones Oxidized se leen desde el repositorio Git configurado en `OXIDIZED_GIT_REPO_PATH`; SIGRED no duplica el historial de configuraciones en SQL Server. La referencia de cada versión debe ser un hash de commit Git y el identificador Oxidized del dispositivo debe corresponder a su ruta relativa en ese repositorio.

> Las programaciones se guardan en SIGRED. Su ejecución automática requiere un planificador que todavía no está implementado.

### D. Configuración
* Mostrar el estado y parámetros no secretos de Oxidized, con una prueba de conexión ejecutada desde el backend.
* Administrar perfiles de credenciales mediante referencias seguras; nunca mostrar ni almacenar contraseñas en texto plano.
* Mantener parámetros globales de retención y respaldo y mostrar el entorno de ejecución. El cambio de contraseña se ofrece desde el menú `Mi perfil` del usuario autenticado.

### E. Administración y Auditoría
* Gestión básica de usuarios, grupos funcionales y permisos recibidos desde Django.
* Los cinco roles iniciales de SIGRED son protegidos; solo se pueden eliminar roles personalizados sin usuarios asignados. La API debe hacer cumplir esta restricción, además de reflejarla en la interfaz.
* Registro de auditoría de acciones relevantes (quién ejecutó un respaldo, quién aprobó una recuperación).

---

## 4. Flujo de trabajo para conectar con Django

1. **Verificar el endpoint en Django:** Confirmar que la vista/API existe y devuelve los campos y códigos de error esperados.
2. **Definir tipos en TypeScript:** Crear las interfaces en `frontend/src/types/` según el contrato de la API.
3. **Consumir desde el servicio HTTP:** Centralizar las llamadas en `frontend/src/services/` respetando autenticación (sesión/CSRF o JWT según configuración de Django).
4. **Construir la vista con TailAdmin:** Usar los componentes de tabla, formulario y modal de TailAdmin sin duplicar lógica de negocio.
