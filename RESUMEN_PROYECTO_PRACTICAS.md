# Resumen del proyecto de Prácticas Preprofesionales I

**Proyecto:** SIGRED - módulo de respaldos de configuraciones integrado con Oxidized
**Institución:** Oficina de Tecnología de Información (OTI), Universidad Nacional de San Martín
**Periodo indicado por el estudiante:** 13/09/2026 al 04/12/2026
**Dedicación indicada por el estudiante:** 12 semanas, 18 horas por semana, 216 horas
**Fecha de corte de este informe:** 30/11/2026
**Estado:** borrador factual basado en el repositorio, historial Git y transcripciones de trabajo disponibles

> **Criterio de evidencia y fechas.** El periodo, cronograma, dedicación semanal y alcance de las prácticas se proporcionaron en la solicitud del estudiante; no se encontró un documento institucional adjunto que los confirme. Las fechas Git corresponden a commits y prueban cuándo se publicó una versión de archivos, no necesariamente cuándo se realizó todo el trabajo. Las fechas de la VM y de las pruebas operativas proceden de salidas de terminal copiadas en la conversación, no de logs recuperados directamente del servidor. No se hallaron partes horarios. Las horas indicadas por actividad son rangos estimados de esfuerzo técnico para los artefactos observados, no horas trabajadas ni horas aprobadas; no se suman como dedicación real.
>
> No se incluyeron contraseñas, tokens, claves ni direcciones IP concretas. Cuando una IP o valor sensible resulta necesario para describir la configuración, se sustituye por `[OCULTO]`. No se leyó ni reprodujo el contenido de `backend/.env`.

## Alcance de las fuentes revisadas

- Código, modelos, servicios, vistas, administración, pruebas y migraciones bajo `backend/`.
- Documentación en `docs/`, instrucciones de trabajo de `AGENTS.md` y reglas de exclusión de `.gitignore`.
- Historial Git de la rama principal y archivos publicados hasta el commit de integración de noviembre.
- Repositorio GitHub `JOSESA99/SIGRED`: commits, issues y pull requests.
- Transcripciones disponibles de la instalación de Oxidized y las pruebas de conectividad entre VM y SQL Server.
- No se encontraron README, frontend React/TypeScript, templates propios, Dockerfile, Docker Compose, manifiestos de Kubernetes ni scripts versionados para desplegar la VM.
- GitHub no muestra issues en el repositorio. Se encontraron dos pull requests fusionados: el PR #1 de avance de backend (15/10/2026) y el PR #2 de integración con Oxidized (19/11/2026). Los títulos y fusiones no demuestran por sí solos una integración real extremo a extremo.

# PARTE A. Visión general

## Arquitectura actual y comunicación

SIGRED es un backend Django con aplicaciones de usuarios, inventario y respaldos. La base configurada para el backend es Microsoft SQL Server. Oxidized es un proceso separado que consulta nodos de red y conserva sus configuraciones en un repositorio Git. SIGRED guarda políticas, ejecuciones, intentos, metadatos y referencias; Oxidized conserva el historial técnico de configuración.

```text
Desarrollo local (Windows)
  └── Backend Django SIGRED ── ODBC ── SQL Server local de desarrollo

VM de pruebas (Ubuntu 24.04.1 LTS, VMware; según transcripción del 13/11)
  └── Oxidized 0.37.0 + oxidized-web 0.18.1
        ├── API local: 127.0.0.1:8888 (según salida de ss/curl del 13/11)
        ├── inventario CSV inicial con un nodo ficticio
        └── repositorio Git local para versiones

Estado pendiente:
  Backend SIGRED en VM ──X── SQL Server de la laptop
  Oxidized ──X── equipos reales de piloto
```

La API local de Oxidized respondió `HTTP 200` en `/nodes.json` y `/nodes` durante la sesión del 13/11. La respuesta JSON contenía el nodo ficticio `sigred-demo`; no era un dispositivo real y su dirección se omite. La API estaba enlazada a loopback, por lo que no era accesible directamente desde otro equipo. Correr SIGRED en la misma VM permite que Django use la dirección local de Oxidized sin exponerla a la red.

No hay evidencia de que el backend SIGRED haya sido instalado o ejecutado en la VM. La prueba de conexión a SQL Server desde la VM tampoco tuvo éxito: desde Windows la instancia respondía localmente en TCP 1433, mientras que la prueba desde la VM hacia la laptop reportó el puerto inaccesible. La causa final no quedó confirmada por una captura de ACL/ruta o de firewall. La integración con los dispositivos piloto no se probó.

## Tecnologías y versiones observadas

| Componente | Tecnología / versión | Evidencia y limitación |
|---|---|---|
| Backend | Python / Django 5.2.17 | Versión del entorno virtual local consultada el 30/11. No se registró la versión exacta de Python en el informe. |
| Persistencia Django | `mssql-django` 2.0.0 y `pyodbc` 5.3.0 | Versiones del entorno local consultadas el 30/11. |
| Configuración de entorno | `python-dotenv` 1.2.3 | Versión instalada local; los valores del archivo de entorno se excluyeron del informe. |
| Base de datos | Microsoft SQL Server | La configuración local declara el motor `mssql`; la instancia de desarrollo identificada en la transcripción se redacta como `[OCULTO]`. La versión exacta de SQL Server: **SIN EVIDENCIA EN EL PROYECTO**. |
| Driver ODBC | ODBC Driver 18 for SQL Server | Nombre de driver configurado localmente; su instalación y conectividad en Ubuntu no están verificadas. |
| Sistema operativo VM | Ubuntu Server 24.04.1 LTS, kernel Linux 6.8.0-41, x86-64 | Salida de `hostnamectl` copiada el 13/11. |
| Virtualización VM | VMware | Salida de `hostnamectl` copiada el 13/11. |
| Recursos VM | 2 vCPU, aproximadamente 3.8 GiB RAM, 3.8 GiB swap y disco raíz de aproximadamente 38 GB | Salidas de `nproc`, `free -h` y `df -h /` copiadas el 13/11. No se dispone de una ficha formal de asignación. |
| Oxidized | 0.37.0 | Versión mostrada por el pie de página de la API el 13/11. |
| Oxidized Web/API | 0.18.1 | Versión mostrada por el pie de página de la API el 13/11. |
| Ruby | RubyGems 3.4.20; el servicio invocó `/usr/bin/ruby3.2` | `gem --version` y `systemctl status oxidized` copiados el 13/11. |
| Control de versiones | Git, GitHub | Historial publicado revisado hasta el 19/11/2026. |
| Despliegue de Oxidized | systemd, `apt`, RubyGems y SSH/PuTTY | Procedimiento realizado manualmente en la VM según transcripción. No hay unidad systemd ni configuración Oxidized versionada en el repositorio. |

No se encontró un `requirements.txt`, `pyproject.toml` u otro manifiesto Python versionado que fije todas las dependencias del backend. La versión anterior corresponde al entorno instalado local que se consultó durante la elaboración, no a una especificación reproducible del repositorio.

## Estructura relevante del repositorio

```text
AGENTS.md
backend/
  manage.py
  config/                 # configuración Django, URLs, WSGI y ASGI
  accounts/               # usuario personalizado y administración
  inventory/              # unidades, ubicaciones, fabricantes, modelos y equipos
    migrations/
    management/commands/setup_sigred_demo.py
  backups/                # políticas, ejecuciones, versiones y recuperaciones
    integrations/oxidized.py
    integrations/tests.py
    management/commands/simulate_demo_backup.py
    migrations/
docs/
  CONTEXTO_PROYECTO.md
  ESTADO_ACTUAL.md
  MODELO_DATOS.md
  DICCIONARIO_BASE_DATOS.md
  FLUJO_INVENTARIO_RESPALDOS.md
  REQUISITOS_MODULO_RESPALDOS.md
  INTEGRACION_OXIDIZED.md
  GUIA_TRABAJO_FRONTEND.md
  DIAGRAMAS_MODELO_RESPALDOS.md
  diagrama-modelo-respaldos.svg
  diagrama-trazabilidad-respaldos.svg
```

No hay una aplicación frontend en el inventario de archivos revisado; las pantallas disponibles son las del Django Admin. `inventory/views.py` y `accounts/views.py` son archivos base sin vistas de negocio; `config/urls.py` solo registra la administración en `/admin/`.

## Estado funcional del software

- **Inventario:** modelos, validaciones, administración y migración inicial implementados.
- **Respaldos:** modelos de políticas, asignaciones, programaciones, ejecuciones, intentos, versiones, comparaciones y planes de recuperación; servicio de aplicación, administración y simulación demo implementados.
- **Cliente Oxidized:** cliente HTTP que lista nodos, recarga la fuente, encola nodo y consulta configuración; pruebas con respuestas simuladas.
- **Base de datos:** desarrollo configurado para SQL Server; migraciones iniciales descritas como aplicadas en la documentación de estado, pero no se verificó la base desde la VM.
- **Frontend/API SIGRED:** frontend React no existe en el repositorio; no se observaron endpoints propios de SIGRED para gestionar el flujo.
- **Integración real con Oxidized:** no finalizada. El cliente está en código y probado con mocks; no se demostró que una ejecución Django complete un respaldo real.
- **Oxidized en VM:** servicio de sistema instalado y reportado activo el 13/11; solo contiene un nodo de demostración.
- **Equipos piloto:** no conectados; acceso, credenciales, IP de gestión y compatibilidad no están comprobados en este proyecto.
- **Zabbix/monitoreo:** previsto en el contexto, no implementado como aplicación.

## Historial Git consultado

Los commits principales de la rama publicada que sustentan las fechas de las actividades son:

| Fecha local | Commit | Evidencia publicada |
|---|---|---|
| 29/09/2026 | `c1f11b1` | Configuración inicial de SIGRED y app de usuarios. |
| 29/09/2026 | `a949708` | Inventario compartido, modelos, migración y administración inicial. |
| 15/10/2026 | `d8492bb` | Módulo de respaldos, servicios, migración, cliente Oxidized, pruebas y datos demo. |
| 15/10/2026 | `4187ad9` | Diccionario de datos, flujo de inventario/respaldos, guía de frontend y documento inicial de integración. |
| 19/11/2026 | `2c30743` | Ajuste opcional de `DB_PORT` y adición de requisitos/diagramas. El título del commit alude a integración, pero no añadió la conexión real de SIGRED en la VM. |
| 19/11/2026 | `0e5d147` | Fusión del PR #2. |

No hay commits publicados después del 19/11 en el historial consultado. GitHub no contiene issues. Las fechas de los commits no prueban horas de trabajo, pruebas de OTI ni despliegue remoto.

# PARTE B. Detalle por actividad

## 1. Diagnosticar el procedimiento actual de respaldo

- **Estado:** Sin evidencia.
- **Fecha de inicio:** SIN EVIDENCIA EN EL PROYECTO.
- **Fecha de término:** SIN EVIDENCIA EN EL PROYECTO.
- **Fuente de fechas:** No se encontró diagnóstico, acta, entrevista, observación registrada o commit dedicado a describir el procedimiento preexistente de la OTI.
- **Horas estimadas:** SIN EVIDENCIA EN EL PROYECTO. No hay base verificable para estimar la dedicación a esta actividad.
- **Descripción detallada:**
  1. Los documentos explican la necesidad institucional de respaldos, pero no describen el procedimiento que la OTI aplicaba antes de SIGRED.
  2. No constan responsables operativos entrevistados, comandos/protocolos de captura, frecuencia vigente, ubicación previa de configuraciones ni incidentes observados.
  3. No se debe presentar la descripción general de la necesidad como un diagnóstico del proceso actual.
- **Técnicas y métodos utilizados:** SIN EVIDENCIA EN EL PROYECTO. No hay registros de entrevista, observación directa, revisión de bitácoras o análisis de respaldos existentes.
- **Herramientas y tecnologías empleadas:** SIN EVIDENCIA EN EL PROYECTO para esta actividad.
- **Resultados o productos obtenidos:** Ningún producto verificable.
- **Problemas encontrados y resolución:** El vacío de evidencia permanece pendiente; no se puede inferir cómo respalda actualmente la OTI.
- **Evidencias disponibles para anexos:** Ninguna. Como evidencia futura se necesitaría un procedimiento aprobado, minuta de entrevista u observación autorizada, sin incluir configuraciones o secretos.

## 2. Evaluar la viabilidad técnica del respaldo de los equipos piloto

- **Estado:** En curso.
- **Fecha de inicio:** 13/11/2026, primera evidencia de instalación de Oxidized en la VM en la transcripción.
- **Fecha de término:** SIN EVIDENCIA EN EL PROYECTO; no se han probado los dispositivos piloto.
- **Fuente de fechas:** Chat con salidas de instalación, servicio y API del 13/11; pruebas de conexión a SQL Server desde la VM el 16/11.
- **Horas estimadas:** 4–8 horas de esfuerzo de evaluación observada, estimación reconstructiva no registrada; no incluye horas reales de OTI.
- **Descripción detallada:**
  1. Se inventarió la VM Ubuntu para conocer CPU, memoria, disco e interfaz.
  2. Se instalaron Oxidized y Oxidized Web, y se verificó la versión reportada por la API.
  3. Se probó la API local con `curl`, incluyendo `/nodes.json`, y se observó un nodo ficticio.
  4. Se probaron rutas/puertos para SQL Server desde la VM y se detectó que TCP 1433 no conectaba con la laptop.
  5. No se ejecutó prueba de SSH, autenticación ni extracción contra el ISR4321 o el controlador inalámbrico.
- **Técnicas y métodos utilizados:** pruebas exploratorias de conectividad TCP, verificación HTTP de API, análisis de configuración local y prueba en entorno aislado con nodo ficticio. No son pruebas de viabilidad completadas para los equipos reales.
- **Herramientas y tecnologías empleadas:** Ubuntu, PuTTY/SSH, Oxidized/Oxidized Web, `curl`, `ss`, `ip route`, `ping`, `timeout`/Bash, PowerShell y pruebas TCP.
- **Resultados o productos obtenidos:** Oxidized activo en la VM según evidencia del 13/11; API local responde JSON. La conectividad a SQL Server desde VM no quedó resuelta; compatibilidad del equipo y extracción real sin evidencia.
- **Problemas encontrados y resolución:** repositorios inicialmente inaccesibles por red; posteriormente la descarga funcionó. `apt` rechazó metadatos por reloj desfasado; NTP contactó un servidor y corrigió la hora. La conectividad TCP a SQL Server siguió fallando pese a que SQL escucha localmente en Windows. No se atribuye causa definitiva a la ACL sin evidencia del ingeniero.
- **Evidencias disponibles para anexos:** salidas de terminal compartidas en el chat del 13/11 y 16/11; `backend/backups/integrations/tests.py` prueba solo respuestas HTTP simuladas.

## 3. Especificar requisitos funcionales, de seguridad y operación

- **Estado:** Completada como borrador técnico; aprobación institucional pendiente.
- **Fecha de inicio:** 19/11/2026, primer commit publicado del documento de requisitos.
- **Fecha de término:** 19/11/2026, fecha del commit `2c30743` que lo añadió.
- **Fuente de fechas:** Historial Git del archivo `docs/REQUISITOS_MODULO_RESPALDOS.md`; la fecha de aprobación de OTI no aparece.
- **Horas estimadas:** 6–10 horas de esfuerzo estimado sobre el documento disponible; no son horas registradas.
- **Descripción detallada:**
  1. Se especificaron políticas, asignación a dispositivos, ejecuciones, resultados por equipo y referencias de versiones.
  2. Se propusieron frecuencias, retención, copia secundaria, supervisión y recuperación.
  3. Se documentaron roles, mínimo privilegio, protección de secretos y criterios de aceptación.
  4. El documento declara que frecuencia y conservación son propuestas, no una política ya aprobada por la OTI.
- **Técnicas y métodos utilizados:** análisis y especificación de requisitos; clasificación de requisitos funcionales, seguridad, operación y criterios de aceptación.
- **Herramientas y tecnologías empleadas:** Markdown, Git, Django, SQL Server y Oxidized como contexto del diseño.
- **Resultados o productos obtenidos:** `docs/REQUISITOS_MODULO_RESPALDOS.md`.
- **Problemas encontrados y resolución:** permanecen pendientes la aprobación de frecuencias, retención, roles y almacenamiento secundario por la OTI; el texto evita presentarlas como decisiones aprobadas.
- **Evidencias disponibles para anexos:** documento de requisitos, commit `2c30743`, historial del repositorio y PR #2.

## 4. Validar el alcance con el responsable de la OTI

- **Estado:** En curso.
- **Fecha de inicio:** 13/11/2026, fecha en que el estudiante informó que recibió la VM.
- **Fecha de término:** SIN EVIDENCIA EN EL PROYECTO.
- **Fuente de fechas:** Chat del 13/11 y fechas del periodo declaradas por el estudiante; no hay acta o correo incorporado al repositorio.
- **Horas estimadas:** SIN EVIDENCIA EN EL PROYECTO. No se cuenta con minuta, registro de reunión ni tiempos.
- **Descripción detallada:**
  1. El estudiante reportó que la OTI entregó acceso administrativo a una VM Ubuntu en blanco.
  2. El estudiante informó dos equipos candidatos: un router Cisco ISR4321 fuera de servicio y sin IP registrada, y un controlador Cisco 5520/AireOS cuya IP/máscara se encontraba pendiente de confirmación.
  3. No hay evidencia escrita de aprobación formal del alcance, responsables, ventanas de prueba, métodos de acceso o condiciones de seguridad para esos dispositivos.
- **Técnicas y métodos utilizados:** SIN EVIDENCIA de validación formal; la transcripción es una fuente secundaria, no un acta de OTI.
- **Herramientas y tecnologías empleadas:** SSH/PuTTY y VM para la preparación de entorno, según reporte del estudiante.
- **Resultados o productos obtenidos:** VM de pruebas reportada como entregada; alcance de los dos dispositivos no validado documentalmente.
- **Problemas encontrados y resolución:** equipo router inicialmente figura fuera de servicio y sin dirección registrada; controlador requiere confirmar IP de gestión y autorizar explícitamente su uso, dado que controla AP institucionales.
- **Evidencias disponibles para anexos:** transcripción de la conversación del 13/11; acta de reunión o correo de aprobación: **SIN EVIDENCIA EN EL PROYECTO**.

## 5. Diseñar la arquitectura de integración entre SIGRED y Oxidized

- **Estado:** Completada como diseño inicial; puesta en marcha extremo a extremo pendiente.
- **Fecha de inicio:** 15/10/2026, primer commit que contiene el documento de integración y el flujo funcional.
- **Fecha de término:** 15/10/2026 para el documento de arquitectura publicado. Los requisitos y diagramas relacionados se publicaron el 19/11/2026.
- **Fuente de fechas:** commits `4187ad9` (`docs/INTEGRACION_OXIDIZED.md`, `docs/FLUJO_INVENTARIO_RESPALDOS.md`) y `2c30743` (requisitos/diagramas).
- **Horas estimadas:** 5–9 horas de esfuerzo estimado para el diseño documentado; no son horas registradas.
- **Descripción detallada:**
  1. Se asignó a SIGRED la gestión de políticas, permisos, ejecución, estados, trazabilidad y metadatos.
  2. Se asignó a Oxidized la conexión técnica a dispositivos y conservación del historial de configuraciones.
  3. Se especificaron operaciones del cliente: listar nodos, recargar fuente, encolar nodo y consultar configuración.
  4. Se definió una integración desactivada por defecto mediante variables de entorno.
  5. En la VM se dejó la API escuchando en loopback, de modo que no se expone directamente a la red.
- **Técnicas y métodos utilizados:** diseño de arquitectura de integración, separación de responsabilidades y modelado de flujo entre inventario, SIGRED y sistema externo.
- **Herramientas y tecnologías empleadas:** Django, HTTP/JSON, Oxidized Web API, SQL Server, Git y diagramas Mermaid/SVG.
- **Resultados o productos obtenidos:** `docs/INTEGRACION_OXIDIZED.md`, `docs/FLUJO_INVENTARIO_RESPALDOS.md`, `docs/DIAGRAMAS_MODELO_RESPALDOS.md` y diagramas SVG.
- **Problemas encontrados y resolución:** la API local requiere que SIGRED se ejecute en la VM o que se diseñe acceso de red seguro; se eligió como intención correr ambos juntos, pero el despliegue de SIGRED no se evidencia. No hay autenticación/TLS adicional configurada en la API local.
- **Evidencias disponibles para anexos:** documentos anteriores, `backend/backups/integrations/oxidized.py`, configuración de entorno en `settings.py`, transcripción de `curl` y estado de systemd.

## 6. Diseñar el modelo de datos de políticas, ejecuciones y referencias a versiones

- **Estado:** Completada para el modelo inicial implementado.
- **Fecha de inicio:** 15/10/2026 para el modelo de respaldos publicado; 29/09/2026 para entidades base del inventario.
- **Fecha de término:** 19/11/2026 para la adición de diagramas específicos de respaldos.
- **Fuente de fechas:** commits `a949708`, `d8492bb` y `2c30743`.
- **Horas estimadas:** 10–16 horas de esfuerzo estimado de modelado, validación y documentación; no son horas registradas.
- **Descripción detallada:**
  1. Se modelaron `BackupPolicy`, `BackupPolicyDevice`, `BackupSchedule`, `BackupRun` y `BackupAttempt`.
  2. Se modelaron `ConfigVersion`, `ConfigComparison` y `RestorePlan`.
  3. Se establecieron claves foráneas, restricciones únicas, índices y reglas de validación en modelos.
  4. Se definió que SIGRED guarda metadatos/referencias y Oxidized conserva contenido y versiones.
  5. Se documentaron límites importantes: `BackupRun` no tiene FK a `BackupSchedule`; `oxidized_version_ref` es texto, no FK a `ConfigVersion`.
- **Técnicas y métodos utilizados:** modelado relacional, modelo entidad-relación, revisión de claves, restricciones, nulabilidad, `on_delete`, pruebas de validación y revisión de compatibilidad SQL Server reportada en la documentación.
- **Herramientas y tecnologías empleadas:** Django ORM, migraciones Django, SQL Server, Mermaid y SVG.
- **Resultados o productos obtenidos:** `backend/backups/models.py`, migración `backups/migrations/0001_initial.py`, `docs/MODELO_DATOS.md`, `docs/DICCIONARIO_BASE_DATOS.md` y diagramas de respaldo.
- **Problemas encontrados y resolución:** el seguimiento de programación y la vinculación entre intento y versión externa no tienen integridad referencial directa. Se documentó la limitación; no se añadió migración para cambiar el esquema.
- **Evidencias disponibles para anexos:** modelos, migraciones, diccionario, diagramas, commit `d8492bb` y commit `2c30743`.

## 7. Elaborar prototipos navegables de políticas, ejecuciones e historial

- **Estado:** Pendiente.
- **Fecha de inicio:** SIN EVIDENCIA EN EL PROYECTO.
- **Fecha de término:** SIN EVIDENCIA EN EL PROYECTO.
- **Fuente de fechas:** No hay frontend ni prototipos navegables versionados.
- **Horas estimadas:** SIN EVIDENCIA EN EL PROYECTO.
- **Descripción detallada:**
  1. Se definió una guía compartida para un solo frontend de SIGRED.
  2. La guía describe navegación y componentes previstos, pero no constituye un prototipo navegable.
  3. No hay archivos React/TypeScript, diseños Figma, capturas de prototipo ni rutas de pantallas.
- **Técnicas y métodos utilizados:** SIN EVIDENCIA de prototipado o pruebas de usabilidad.
- **Herramientas y tecnologías empleadas:** La guía propone React y TypeScript, pero no hay evidencia de que se hayan usado en este proyecto.
- **Resultados o productos obtenidos:** `docs/GUIA_TRABAJO_FRONTEND.md` como lineamiento; prototipo navegable: SIN EVIDENCIA.
- **Problemas encontrados y resolución:** plantilla, biblioteca visual, API y autenticación frontend siguen pendientes según la guía.
- **Evidencias disponibles para anexos:** guía de frontend. No hay capturas de prototipo.

## 8. Revisar el diseño con el personal de la OTI

- **Estado:** Sin evidencia.
- **Fecha de inicio:** SIN EVIDENCIA EN EL PROYECTO.
- **Fecha de término:** SIN EVIDENCIA EN EL PROYECTO.
- **Fuente de fechas:** No se encontró acta, comentarios aprobatorios, correo, lista de observaciones ni pull request revisado por personal de OTI.
- **Horas estimadas:** SIN EVIDENCIA EN EL PROYECTO.
- **Descripción detallada:**
  1. Existen documentos de diseño y requisitos.
  2. El repositorio no identifica revisores OTI ni incorpora sus observaciones.
  3. La entrega de una VM, reportada en conversación, no prueba que el diseño funcional haya sido revisado o aprobado.
- **Técnicas y métodos utilizados:** SIN EVIDENCIA de revisión formal, recorrido de prototipo o validación con usuarios.
- **Herramientas y tecnologías empleadas:** SIN EVIDENCIA.
- **Resultados o productos obtenidos:** Diseño documentado, sin evidencia de revisión institucional.
- **Problemas encontrados y resolución:** falta registrar decisiones y aprobación de OTI antes de pruebas reales.
- **Evidencias disponibles para anexos:** solo documentos del proyecto; actas/comentarios OTI: SIN EVIDENCIA.

## 9. Desplegar y configurar Oxidized en el entorno de pruebas con los equipos piloto

- **Estado:** En curso; Oxidized desplegado, equipos piloto no conectados.
- **Fecha de inicio:** 13/11/2026, según salida de terminal compartida.
- **Fecha de término:** SIN EVIDENCIA EN EL PROYECTO para el despliegue con equipos piloto.
- **Fuente de fechas:** Transcripción de terminal del 13/11: Ubuntu, instalación RubyGems, Oxidized, configuración y unidad systemd.
- **Horas estimadas:** 4–8 horas de esfuerzo estimado para instalar y validar el servicio; no son horas registradas y no incluyen configuración de equipos reales.
- **Descripción detallada:**
  1. Se instaló Ruby/RubyGems, Oxidized 0.37.0 y oxidized-web 0.18.1.
  2. Se creó una cuenta de sistema `oxidized` y un directorio dedicado de configuración.
  3. Se configuró una fuente CSV y un repositorio local Git; se añadió un nodo ficticio para impedir que Oxidized inicie sin nodos utilizables.
  4. Se activó oxidized-web en loopback y se comprobó `/nodes.json`.
  5. Se creó una unidad systemd; `systemctl status oxidized` mostró servicio activo y habilitado.
  6. El nodo `sigred-demo` permanece como dato ficticio. La IP devuelta se redacta como `[OCULTO]`.
- **Técnicas y métodos utilizados:** instalación de dependencias, configuración de servicio, pruebas de humo HTTP, ejecución inicial en primer plano y verificación de persistencia con systemd.
- **Herramientas y tecnologías empleadas:** Ubuntu Server, `apt`, RubyGems, Oxidized, oxidized-web, systemd, SSH/PuTTY, `nano`, `curl` y `ss`.
- **Resultados o productos obtenidos:** Oxidized instalado y reportado activo en VM; API local responde JSON con un nodo demo.
- **Problemas encontrados y resolución:** salida de paquetes inicialmente bloqueada por checkpoint/red; `apt` detectó reloj fuera de sincronización hasta que NTP contactó servidor. La primera ejecución terminó por fuente CSV vacía; se agregó un nodo demo. No se probaron conexiones SSH a los pilotos ni se recuperó configuración real.
- **Evidencias disponibles para anexos:** transcripción de instalación, `systemctl status`, `systemctl is-active`, `ss -ltn` y `curl /nodes.json`; configuración y unidad no están versionadas.

## 10. Implementar la gestión de políticas de respaldo y su asignación a dispositivos

- **Estado:** Completada en backend y Django Admin; no hay frontend.
- **Fecha de inicio:** 15/10/2026, primer commit público que añade el módulo de respaldos.
- **Fecha de término:** 15/10/2026 para la implementación registrada; sin commits posteriores que cambien estos modelos en el historial revisado.
- **Fuente de fechas:** commit `d8492bb`.
- **Horas estimadas:** 12–20 horas de esfuerzo técnico estimado; no son horas registradas.
- **Descripción detallada:**
  1. Se implementó `BackupPolicy` con activación, reintentos, timeout y creador.
  2. Se implementó `BackupPolicyDevice` con habilitación, notas y unicidad de la relación.
  3. Se implementó `BackupSchedule` con frecuencia, zona horaria, expresión cron y próxima ejecución.
  4. Se añadieron validaciones de capacidad de respaldo y configuración de cron/manual.
  5. Se registraron modelos en Django Admin con filtros, búsquedas, autocompletado e inlines.
- **Técnicas y métodos utilizados:** modelado ORM, restricciones de unicidad, validación de formularios/modelos, administración CRUD y pruebas unitarias.
- **Herramientas y tecnologías empleadas:** Django ORM/Admin, SQL Server backend y migraciones Django.
- **Resultados o productos obtenidos:** modelos y admin de `backups`; migración inicial de respaldos.
- **Problemas encontrados y resolución:** asignación real no es válida hasta que la capacidad Oxidized esté marcada como soportada; la política demo permanece inactiva y sin asignación habilitada.
- **Evidencias disponibles para anexos:** `backend/backups/models.py`, `backend/backups/admin.py`, `backend/backups/migrations/0001_initial.py`, `backend/backups/tests.py`.

## 11. Implementar la integración de respaldos manuales y programados

- **Estado:** En curso.
- **Fecha de inicio:** 15/10/2026, commit que publica cliente y servicio de aplicación.
- **Fecha de término:** SIN EVIDENCIA EN EL PROYECTO de integración funcional completa.
- **Fuente de fechas:** commit `d8492bb`; prueba de API de Oxidized en VM el 13/11.
- **Horas estimadas:** 8–14 horas de esfuerzo estimado en la implementación observada; esfuerzo real no registrado.
- **Descripción detallada:**
  1. Se creó `OxidizedClient` para listar, recargar, encolar y consultar nodos/configuraciones.
  2. Se implementó `create_backup_run` para registrar una ejecución e intentos por dispositivo.
  3. Se validan capacidad e identificador externo antes de ejecución real.
  4. `queue_backup_run` envía el nodo a la cola y marca errores HTTP; no se demuestra seguimiento hasta completar la recolección de Oxidized.
  5. Existe un comando de simulación, limitado a dispositivos `is_demo=True`.
  6. No se encontró un programador periódico activo ni un proceso que reconcilie resultados reales de Oxidized con los intentos.
- **Técnicas y métodos utilizados:** capa de servicio transaccional, cliente HTTP, pruebas con mocks y simulación aislada.
- **Herramientas y tecnologías empleadas:** Django, `urllib`, Oxidized REST API, variables de entorno y management commands.
- **Resultados o productos obtenidos:** `backups/services.py`, `backups/integrations/oxidized.py`, `simulate_demo_backup.py` y tests.
- **Problemas encontrados y resolución:** operaciones de cliente están probadas con respuestas simuladas; el callback/sondeo de resultado real y ejecución periódica no existen o no tienen evidencia.
- **Evidencias disponibles para anexos:** archivos anteriores, `backend/config/settings.py`, salida API del 13/11 y prueba simulada documentada en `docs/ESTADO_ACTUAL.md`.

## 12. Implementar consulta del historial por dispositivo y descarga de configuraciones

- **Estado:** En curso, con cliente parcial; consulta de historial integrada en SIGRED pendiente.
- **Fecha de inicio:** 15/10/2026, fecha del commit del cliente Oxidized.
- **Fecha de término:** SIN EVIDENCIA EN EL PROYECTO de una vista, endpoint o pantalla que entregue historial/descargas desde SIGRED.
- **Fuente de fechas:** commit `d8492bb`; no hay commit de UI o endpoints relacionados.
- **Horas estimadas:** 4–8 horas de esfuerzo estimado del cliente implementado; la funcionalidad completa no puede estimarse con precisión desde la evidencia.
- **Descripción detallada:**
  1. El cliente implementa `fetch_config` y forma la ruta de consulta a Oxidized.
  2. La prueba mock verifica la solicitud de configuración de un nodo con grupo.
  3. El modelo `ConfigVersion` contiene metadatos y referencia externa.
  4. No se encontró vista de historial, API propia de SIGRED, permisos de descarga ni interfaz que consuma estos elementos.
- **Técnicas y métodos utilizados:** encapsulación HTTP y pruebas unitarias de URL/respuesta simulada; no hay evidencia de pruebas de usuario.
- **Herramientas y tecnologías empleadas:** Python, `urllib`, Django y Oxidized API.
- **Resultados o productos obtenidos:** método de cliente para obtener configuración y modelo de metadatos de versión.
- **Problemas encontrados y resolución:** `config.urls.py` expone solo Django Admin; falta conectar la operación con un flujo visible y controlar acceso/descarga.
- **Evidencias disponibles para anexos:** `backend/backups/integrations/oxidized.py`, `backend/backups/integrations/tests.py`, `backend/config/urls.py` y `backups/models.py`.

## 13. Diseñar y ejecutar pruebas de integración del flujo de respaldo

- **Estado:** En curso; pruebas unitarias y de cliente completadas, integración con dispositivos pendiente.
- **Fecha de inicio:** 15/10/2026, commit que añade las pruebas del módulo.
- **Fecha de término:** 30/11/2026 para la última ejecución automatizada observada durante este informe.
- **Fuente de fechas:** commit `d8492bb` y ejecución de `manage.py test inventory backups.integrations backups` del 30/11.
- **Horas estimadas:** 5–9 horas de esfuerzo estimado de pruebas observadas; no son horas registradas.
- **Descripción detallada:**
  1. Se escribieron tests de consistencia del inventario.
  2. Se escribieron tests de reglas de modelo, resultados agregados y respuestas HTTP de Oxidized simuladas.
  3. Se ejecutó el conjunto focalizado en local el 30/11: 17 pruebas, todas aprobadas.
  4. Se probó manualmente el endpoint `/nodes.json` en Oxidized VM con un nodo demo.
  5. No se ejecutó una prueba de integración Django→Oxidized desde la VM ni recolección desde los dos equipos.
- **Técnicas y métodos utilizados:** pruebas unitarias `SimpleTestCase`, mocks de HTTP, pruebas de estado y prueba de humo manual HTTP.
- **Herramientas y tecnologías empleadas:** Django test runner, Python, mocks, `curl`, Git y Oxidized.
- **Resultados o productos obtenidos:** 17 pruebas focalizadas pasan; `manage.py check` no informa problemas y `makemigrations --check --dry-run` reporta que no hay cambios de esquema.
- **Problemas encontrados y resolución:** cobertura actual no prueba red real, credenciales inválidas de dispositivos, permisos de API ni resultados asíncronos. Se reportan como pendientes, no como verificaciones satisfactorias.
- **Evidencias disponibles para anexos:** `backend/inventory/tests.py`, `backend/backups/tests.py`, `backend/backups/integrations/tests.py`, salida de pruebas del 30/11 y transcripción de `curl`.

## 14. Evaluar el comportamiento ante fallos

- **Estado:** En curso; manejo de errores de cliente simulado, fallos operativos reales no probados completamente.
- **Fecha de inicio:** 15/10/2026, commit de servicios y tests.
- **Fecha de término:** 30/11/2026, fecha de última ejecución focalizada de las pruebas.
- **Fuente de fechas:** commit `d8492bb` y runner de pruebas del 30/11.
- **Horas estimadas:** 3–6 horas de esfuerzo estimado de casos de fallo observados; no son horas registradas.
- **Descripción detallada:**
  1. El cliente transforma HTTP errors, errores URL, timeout y respuestas JSON inválidas a `OxidizedError`.
  2. Los servicios almacenan código y mensaje cuando falla el envío a la cola.
  3. Los modelos validan marcas de tiempo, número de intento y mensaje requerido ante intento fallido.
  4. No se probaron credenciales incorrectas contra equipos, acceso no autorizado, pérdida de red durante una captura, API protegida ni recuperación de la operación.
- **Técnicas y métodos utilizados:** casos negativos unitarios, simulación de `URLError` y validación de invariantes; no se evidencia caja negra contra infraestructura real.
- **Herramientas y tecnologías empleadas:** Django tests, `unittest.mock`, `urllib`, Oxidized.
- **Resultados o productos obtenidos:** pruebas automatizadas focalizadas pasan; matriz de fallos real pendiente.
- **Problemas encontrados y resolución:** sin credenciales/equipos de prueba habilitados no se pueden afirmar los resultados de autenticación o extracción; se mantuvieron pruebas demo.
- **Evidencias disponibles para anexos:** `backups/integrations/tests.py`, `backups/tests.py`, `backups/models.py` y resultado de 17 pruebas.

## 15. Corregir errores y recoger observaciones del responsable de la OTI

- **Estado:** En curso; incidencias de entorno atendidas, observaciones formales de OTI sin evidencia.
- **Fecha de inicio:** 13/11/2026, instalación y diagnóstico de incidencias reportados.
- **Fecha de término:** 19/11/2026 para el último cambio de configuración de backend publicado; cierre de actividad: SIN EVIDENCIA.
- **Fuente de fechas:** transcripciones del 13/11 y 16/11; commit `2c30743` del 19/11. No se hallaron actas de observaciones OTI.
- **Horas estimadas:** 2–5 horas de esfuerzo estimado de análisis/corrección observados; sin registro horario.
- **Descripción detallada:**
  1. Se diagnosticaron errores de acceso a paquetes por salida de red y reloj NTP.
  2. Se corrigió el uso del puerto para la configuración DB mediante `DB_PORT` opcional en `settings.py`.
  3. Se comprobó que la instancia SQL escucha localmente, pero la VM no pudo establecer TCP hacia la laptop.
  4. Se revisó que el Wi-Fi cambiaba de red/IP y que la regla de firewall local estaba limitada al perfil Private mientras el perfil observado era Public; el estado del firewall de Windows también mostró Private/Public deshabilitados y Domain habilitado.
  5. No hay confirmación de una regla de red aplicada por OTI ni acta de observaciones del responsable.
- **Técnicas y métodos utilizados:** diagnóstico incremental, pruebas de ruta/puerto, inspección de listener SQL y comparación de perfiles/reglas de firewall.
- **Herramientas y tecnologías empleadas:** PowerShell, SQL Server Configuration Manager, `Test-NetConnection`, `Get-NetTCPConnection`, Ubuntu Bash, `timeout`, Git.
- **Resultados o productos obtenidos:** lectura opcional de `DB_PORT` en `backend/config/settings.py`; pruebas de Django pasan. La conexión VM↔SQL continúa sin confirmar/funcionar según los resultados compartidos.
- **Problemas encontrados y resolución:** el problema de TCP no tiene causa raíz demostrada; se pidió a OTI revisar origen/destino/ruta/ACL. No se recomienda abrir puertos indiscriminadamente.
- **Evidencias disponibles para anexos:** commit `2c30743`, salidas PowerShell/Linux del chat del 16/11; respuesta del ingeniero y regla de ACL: SIN EVIDENCIA.

## 16. Elaborar documentación técnica y operativa del piloto

- **Estado:** En curso.
- **Fecha de inicio:** 15/10/2026, primer conjunto de documentos publicado.
- **Fecha de término:** 30/11/2026 para este borrador de informe; documentación operativa final del piloto pendiente.
- **Fuente de fechas:** commits `4187ad9`, `2c30743` y fecha de elaboración de este informe (30/11/2026; aún sin commit).
- **Horas estimadas:** 8–14 horas de esfuerzo estimado en documentación observada; no son horas registradas.
- **Descripción detallada:**
  1. Se documentaron contexto, estado técnico, modelo de datos, diccionario, flujo inventario/respaldos y guía frontend.
  2. Se añadió documento de integración Oxidized y requisitos del módulo.
  3. Se crearon diagramas entidad-relación y trazabilidad en Mermaid/SVG.
  4. Se consolida en este archivo el estado de las 16 actividades, instalación de Oxidized y bloqueo de SQL Server.
  5. Falta un runbook validado por OTI con operación real, restauración probada y criterios de cierre del piloto.
- **Técnicas y métodos utilizados:** documentación de arquitectura, diccionario de datos, requisitos, inventario de evidencia, revisión de Git y separación de hechos frente a pendientes.
- **Herramientas y tecnologías empleadas:** Markdown, Mermaid, SVG, Git y terminales Windows/Linux.
- **Resultados o productos obtenidos:** archivos en `docs/` y este `RESUMEN_PROYECTO_PRACTICAS.md`.
- **Problemas encontrados y resolución:** documentos anteriores reflejaban que Oxidized no estaba instalado; se contrastaron con la transcripción de instalación del 13/11 y se describen las fuentes/fechas para evitar confundir documentación histórica con estado observado posteriormente.
- **Evidencias disponibles para anexos:** documentos de `docs/`, historial de commits y transcripciones sanitizadas de terminal.

# PARTE C. Estado actual de la integración SIGRED en la VM

## Qué está funcionando

1. Oxidized 0.37.0 y oxidized-web 0.18.1 fueron instalados en la VM Ubuntu según la transcripción del 13/11.
2. Se creó un usuario de sistema `oxidized` y el servicio `oxidized.service`.
3. El 13/11 `systemctl is-active oxidized` respondió `active`; el servicio aparecía habilitado.
4. La API respondió `HTTP 200` en `/nodes.json` y mostró un nodo demo. Se informó que escucha solo en loopback (`127.0.0.1:8888`).
5. El cliente Django implementa operaciones HTTP para nodos y configuración; 17 pruebas focalizadas pasan en el entorno local el 30/11.
6. El setting del backend permite opcionalmente leer `DB_PORT`; `manage.py check` y `makemigrations --check --dry-run` pasaron el 30/11.

## Qué no está funcionando o no está demostrado

1. No hay evidencia de que SIGRED backend se haya copiado, instalado o ejecutado en la VM.
2. La VM no estableció conexión TCP con el SQL Server de la laptop en las últimas pruebas compartidas.
3. No se confirmó la causa exacta de bloqueo de red ni la regla aplicada por OTI.
4. No se probó que el driver ODBC de SQL Server esté instalado y operativo en Ubuntu.
5. No se han conectado los dos dispositivos piloto ni obtenido configuraciones reales.
6. No hay seguimiento en SIGRED del resultado final asíncrono que Oxidized produce después de encolar un nodo.
7. El endpoint de configuración/historial no se integra aún en vistas/API propias de SIGRED.
8. No existe frontend React/TypeScript, agenda periódica activa, auditoría completa ni monitoreo Zabbix en el repositorio revisado.

## Configuración de conexión VM ↔ base de datos

| Elemento | Estado conocido |
|---|---|
| Motor | Microsoft SQL Server; `ENGINE = "mssql"` en `backend/config/settings.py`. |
| Base | Nombre lógico `SIGRED`; valor sensible de conexión omitido donde corresponda. |
| Host SQL de desarrollo | Laptop del estudiante; host/IP concreta: `[OCULTO]`. La instancia con nombre se redacta como `[OCULTO]`. |
| Puerto | La instancia seleccionada se configuró para escuchar en TCP 1433 según la transcripción de PowerShell. No se probó con éxito desde la VM. |
| Driver | ODBC Driver 18 para SQL Server según la configuración local. Presencia/configuración en Ubuntu: SIN EVIDENCIA. |
| Variables esperadas | `DB_NAME`, `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_DRIVER`; `DB_PORT` opcional. Los valores se omiten. |
| Ajuste de `settings.py` | `PORT` toma `os.getenv("DB_PORT", "")`; commit de integración del 19/11. |
| Transporte | TCP desde VM hacia laptop; ping ICMP y resolución de red no bastan para probar el puerto SQL. |
| Credenciales | No se incluyen. En conversación se expusieron credenciales; el estudiante indicó después que las cambió. La rotación no se verifica independientemente en este informe. |
| Cuenta recomendada | Login propio de aplicación con permisos mínimos sobre la base SIGRED; no usar la cuenta administrativa de SQL Server para la aplicación. |

## Errores/bloqueos y causa probable

- **TCP 1433 inaccesible desde VM:** Windows mostró SQL Server escuchando localmente en 1433 y `Test-NetConnection` local/exacto a la IP del laptop tuvo éxito. Desde la VM, `timeout` informó TCP no accesible. Esto sugiere filtro/ruta/ACL entre redes o regla de firewall/perfil; causa final SIN EVIDENCIA.
- **Cambio de red de laptop:** se reportaron distintas IPs al pasar de Wi-Fi a red administrativa. Las reglas apuntadas a una dirección anterior podrían no coincidir con la nueva. Las IPs se omiten intencionalmente.
- **Firewall del host:** en una revisión, Wi-Fi era perfil Public, Private/Public aparecían desactivados y Domain activado; la regla creada era para Private. No se debe interpretar como prueba suficiente de que el firewall sea la causa única.
- **Puerto 57301:** se informó que alguien lo describió como bloqueado, pero no hay evidencia de que sea el puerto destino de SQL. La aplicación se configuró para destino TCP 1433. No abrir 57301 sin confirmar el flujo exacto con OTI.
- **ODBC en VM:** instalación del driver del sistema operativo no verificada; Django requiere el driver de SQL Server para pyodbc.
- **Seguridad:** SQL Server escuchó en todas las interfaces (`0.0.0.0`/`::`) en salida de PowerShell; el firewall y filtros deben limitar el acceso. No exponer la base a redes públicas.

## Pasos pendientes para resolver VM ↔ base de datos

1. **Elegir y confirmar ubicación temporal/estable de SQL Server.** Para el piloto puede usarse la laptop solo si se mantiene encendida, en la red autorizada y alcanzable; para uso estable, preferir una instancia institucional disponible desde la VM. Instalar SQL Server en la VM no se ha seleccionado; sus recursos son ajustados para ejecutar además SIGRED y Oxidized.
2. **Confirmar la ruta con OTI.** Solicitar verificación del flujo iniciado desde la VM hacia la IP actual del host SQL: TCP destino 1433 y tráfico de respuesta permitido. Pedir la IP de origen que ve el firewall. No asumir que ping demuestra TCP.
3. **Mantener filtrado de mínimo privilegio.** Restringir origen a la VM y destino al host SQL; revisar perfil efectivo del firewall de Windows y las reglas de seguridad institucional. No abrir el puerto a toda la red ni a Internet.
4. **Configurar SQL de aplicación de forma segura.** Usar login propio y permisos limitados a la base SIGRED. Verificar que las credenciales filtradas durante la conversación se rotaron; no registrar nuevos secretos en Git ni en el informe.
5. **Instalar y verificar driver ODBC en Ubuntu.** Confirmar compatibilidad de ODBC Driver 18, certificados y dependencias con Ubuntu 24.04. No se encontró evidencia de instalación en la VM.
6. **Preparar configuración local de VM.** Crear un archivo de entorno específico en la VM con `DB_NAME`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` y `DB_DRIVER`; permisos restrictivos y fuera del repositorio. No copiar sin revisión el `.env` local de Windows.
7. **Verificar por capas.** Probar TCP desde VM, luego conexión con herramienta SQL/ODBC, después `python manage.py check` y una consulta Django no destructiva. `migrate` solo tras confirmar respaldos y base/destino; no reiniciar ni borrar bases para simplificar.
8. **Desplegar Django en VM.** Copiar/clonar el commit deseado, instalar dependencias reproducibles, crear entorno virtual, configurar valores de entorno, revisar `DEBUG`, `ALLOWED_HOSTS`, secretos y servicio web. El código local tiene `DEBUG=True` y `ALLOWED_HOSTS` limitado a localhost; no usarlo como despliegue público sin endurecer configuración.
9. **Probar cliente SIGRED→Oxidized.** Con ambos procesos en la VM, usar base URL local y habilitar Oxidized solo después de comprobar el servicio. Ejecutar primero una lectura de nodos demo; no exponer la API en loopback a través de red sin autenticación/proxy/controles apropiados.
10. **Validar equipos reales por separado.** Confirmar IP de gestión, disponibilidad, protocolo, modelo Oxidized soportado, credenciales de mínimo privilegio y autorización explícita de OTI para cada dispositivo; registrar resultado/error sin presentar la prueba demo como real.

# PARTE D. Pendientes hasta el 04/12/2026

Prioridades: **P0** bloquea pruebas reales o despliegue seguro; **P1** necesario para completar funciones del piloto; **P2** mejoras de documentación/entrega. La fecha límite es la indicada por el estudiante; las tareas no son compromisos aprobados por OTI.

1. **P0 - Confirmar el camino de base de datos** (actividades 2, 9, 11): acordar SQL Server institucional o conectividad restringida al SQL de laptop; obtener confirmación de ruta/ACL y puerto destino; instalar y verificar driver ODBC en VM.
2. **P0 - Revisar seguridad de credenciales** (actividades 3, 4, 15): confirmar rotación indicada por el estudiante, crear cuenta SQL de aplicación con privilegio mínimo y guardar secretos solo en configuración protegida no versionada.
3. **P0 - Desplegar el backend SIGRED en la VM** (actividades 5, 11): copiar el código correcto, instalar dependencias de forma reproducible, configurar entorno y servicio; resolver `DEBUG=True` y `ALLOWED_HOSTS` antes de exponerlo.
4. **P0 - Obtener validación documentada del alcance con OTI** (actividades 2, 4, 8): confirmar equipos, disponibilidad, IP de gestión, protocolo, cuenta técnica, ventana y límites de prueba.
5. **P0 - Hacer inventario de piloto seguro** (actividades 2, 9): el router figura fuera de servicio y sin IP; para el controlador, confirmar dirección y alcance. No iniciar extracción de configuraciones hasta obtener autorización.
6. **P1 - Mantener API Oxidized interna y protegida** (actividades 5, 9, 11): conservar loopback si SIGRED está co-ubicado; configurar autenticación/proxy/red si el diseño cambia; comprobar que respuesta de API no expone secretos de nodo.
7. **P1 - Integrar una ejecución manual real en entorno controlado** (actividad 11): crear ejecución desde SIGRED, encolar el nodo autorizado, obtener estado real y persistir resultado; distinguir solicitud encolada de captura completada.
8. **P1 - Implementar seguimiento de resultados y programación** (actividad 11): diseñar el sondeo/callback, estados idempotentes, reintentos y programador periódico; las entidades schedule existen, pero no se encontró worker scheduler.
9. **P1 - Exponer consulta de historial y configuración con permisos** (actividad 12): crear vistas/API de SIGRED, controles de acceso, manejo de errores y descarga autorizada; cliente `fetch_config` ya existe pero no basta para una función completa.
10. **P1 - Ejecutar pruebas de integración y fallos reales** (actividades 13, 14): éxito, nodo inaccesible, autenticación fallida, timeout, API indisponible, usuario no autorizado y recuperación controlada solo en laboratorio autorizado.
11. **P1 - Diseñar prototipo navegable** (actividad 7): políticas, ejecuciones e historial; confirmar tecnología visual y contrato API común antes de desarrollar frontend.
12. **P1 - Revisar y recoger observaciones OTI** (actividades 8, 15): guardar fecha, participantes, decisiones y pendientes, evitando incluir credenciales o configuraciones sensibles.
13. **P2 - Completar documentación operativa** (actividad 16): runbook de inicio/parada, instalación, respaldo del repositorio Git, rotación de credenciales, recuperación, diagnósticos y evidencia de aceptación.
14. **P2 - Cerrar y versionar informe/evidencias** (actividad 16): validar datos con tutor/OTI, adjuntar capturas sanitizadas y registrar tiempos reales solo desde una fuente aprobada; este informe es un borrador creado el 30/11, aún no aparece en Git.

# PARTE E. Lecciones aprendidas, limitaciones y mejoras 2027-I

## Lecciones aprendidas y limitaciones

- Git acredita cuándo se publicaron archivos, no cuánto tiempo se trabajó ni si el trabajo se validó con OTI. Es necesario un registro de horas, actas y evidencias operativas.
- Una API local puede funcionar en Oxidized y aun así no existir integración de extremo a extremo con Django. Una respuesta 200 del demo no es prueba de respaldo real.
- La red del servidor, DNS, NTP, ruta, protocolo y puerto deben validarse por capas; ping/ICMP no demuestra una conexión TCP de aplicación.
- El esquema de base de datos y el despliegue deben respetar las migraciones existentes; no recrear bases ni borrar datos como atajo.
- Las credenciales y secretos no deben compartirse en chats, commits o documentación. El estudiante reportó que rotó los valores expuestos; esa acción no se puede verificar desde el repositorio.
- Los equipos de red difieren en sistema operativo, disponibilidad y protocolos. Cada piloto requiere validación específica antes de cargarlo en Oxidized.
- La VM tiene recursos modestos y espacio menor al dimensionamiento inicialmente propuesto; no se midió consumo sostenido del repositorio ni se probó crecimiento del historial.
- Documentación existente mezcla diseño propuesto con estado implementado; la versión final debe mantener esos estados diferenciados.
- El repositorio no ofrece dependencias Python fijadas ni procedimiento automatizado de despliegue; reproducir el entorno requiere trabajo adicional.

## Mejoras propuestas para 2027-I

1. Completar seguimiento de versiones y comparaciones: los modelos `ConfigVersion` y `ConfigComparison` existen, pero falta una integración real y una experiencia de consulta/descarga con permisos.
2. Definir retención aprobada por OTI y automatizarla sin eliminar la única copia recuperable; verificar backups del repositorio Oxidized.
3. Implementar auditoría útil: actor, acción, recurso, fecha, resultado y acceso a exportaciones/restauraciones.
4. Añadir alertas por última captura vencida, fallos repetidos, API inaccesible y copia secundaria fallida.
5. Crear indicadores de cobertura, antigüedad de versión, tasa de éxito y equipos pendientes de validación; separar explícitamente datos demo.
6. Desarrollar un frontend React/TypeScript común a inventario, respaldos, monitoreo y administración, con contrato API y permisos documentados.
7. Endurecer despliegue: configuración por entorno, `DEBUG=False`, `ALLOWED_HOSTS` explícito, TLS, secretos fuera del repositorio, usuario de sistema no privilegiado y acceso de red mínimo.
8. Revisar la integridad del vínculo entre schedule-run y attempt-version según necesidades; cualquier cambio requiere diseño, migración Django y compatibilidad SQL Server revisada.
9. Incorporar automatización de pruebas de despliegue e integración con Oxidized usando entorno controlado, sin asumir que una prueba mock valida protocolos de dispositivos reales.
10. Evaluar la integración con Zabbix como una línea separada; no duplicar métricas históricas sin justificación.

## Resumen breve de las 16 actividades

| Estado | Actividades |
|---|---|
| **Completadas** | 3 (requisitos como borrador), 5 (diseño inicial), 6 (modelo de datos inicial), 10 (gestión backend de políticas/asignaciones). |
| **En curso** | 2, 4, 9, 11, 12, 13, 14, 15 y 16. |
| **Pendientes** | 7. |
| **Sin evidencia** | 1 y 8. |

> La lista refleja evidencia revisada hasta el 30/11/2026. “Completada” describe el alcance documental o de backend indicado y no equivale a aprobación de OTI ni a integración de producción.
