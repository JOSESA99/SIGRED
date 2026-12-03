# Guia compartida para el frontend de SIGRED

Esta guia mantiene coherente el frontend compartido. El alcance de Santiago en esta entrega comprende inventario y respaldos/configuraciones; monitoreo e incidentes corresponden a Kevin y no son tareas de Santiago.

## Regla principal

Habra un solo frontend de SIGRED. Inventario, respaldos/configuraciones y las capacidades compartidas de usuarios/permisos se mantienen dentro de la misma aplicacion. No agregar pantallas de monitoreo o incidentes al alcance de Santiago.

## Orden de trabajo

1. Confirmar el modelo y los flujos del modulo en el backend.
2. Exponer esos flujos mediante una API comun.
3. Documentar estados, permisos, errores y datos esperados.
4. Reutilizar la identidad visual y componentes existentes del frontend React/TypeScript.
5. Trasladar a pantallas React las funciones de inventario y respaldos que hoy solo se operan desde Django Admin.
6. Completar las API protegidas necesarias sin duplicar reglas de negocio ni exponer secretos.

## Estructura visual que debe compartir todo SIGRED

- Barra lateral unica para Inventario, Respaldos y Administracion.
- Cabecera comun con usuario, notificaciones y entorno.
- Tablas con el mismo buscador, filtros, paginacion y estados vacios.
- Etiquetas de estado con colores consistentes.
- Formularios, confirmaciones y mensajes de error reutilizables.
- Pantalla de detalle de dispositivo como punto de union entre inventario y respaldos.
- Control de acceso por permisos recibidos desde el backend.

## Responsabilidades

- Santiago mantiene los flujos y pantallas de respaldos y configuraciones.
- Kevin mantiene los flujos y pantallas de monitoreo e incidentes.
- Ambos acuerdan y reutilizan navegacion, componentes, tipos, permisos e inventario compartido.
- Ningun modulo debe crear una segunda estructura de navegacion o un sistema visual independiente.

## Criterios de interfaz

- Mantener React, TypeScript y la estructura visual que ya existen; no iniciar otra plantilla o frontend.
- Mantener una secuencia simple de inventario: catálogo editable de unidades superiores/sedes, unidades institucionales que seleccionan una sede, ubicaciones concretas asociadas a una unidad y dispositivos asignados a esas ubicaciones.
- No confundir la sede/unidad superior con la ubicación física del dispositivo ni con una unidad institucional padre.
- Usar controles accesibles y adaptables a pantallas pequenas.
- Reutilizar tablas, formularios, filtros, paginacion, estados vacios y mensajes de error.
- Respetar la identidad visual de la UNSM sin selectores fragiles ni estilos duplicados.
- Mantener Django como fuente de autenticacion, permisos y reglas de negocio.
- No guardar ni mostrar secretos de integraciones o credenciales de dispositivos.

## Pendientes de interfaz

- Completar la paridad de inventario y respaldos entre Django Admin y React, priorizando los flujos que el usuario necesita operar.
- Revisar el contrato de API, errores, filtros y permisos para cada pantalla que se traslade.
- Mantener autenticacion y permisos respaldados por Django; no confiar solo en ocultar botones en el navegador.

El panel administrativo de Django permite operar modelos, pero no sustituye las pantallas React esperadas por el usuario. Que una opcion exista en Admin no significa que ya este implementada en React.
