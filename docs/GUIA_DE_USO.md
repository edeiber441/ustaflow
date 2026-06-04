# UstaFlow — Guía de uso

> Manual operativo para que un cliente (Owner) saque el máximo provecho de la plataforma y pueda capacitar a su equipo o a nuevos clientes.

## 1. Qué es UstaFlow

UstaFlow es un **centro de mando** para negocios de servicios (salones, barberías, spas, consultorios, estudios). Centraliza:

- **Clientes** y su historial.
- **Agenda** (citas) con colaboradores asignados.
- **Servicios** y su catálogo de precios.
- **Inventario** de productos con descuento automático al facturar.
- **Finanzas** (ingresos / gastos) por periodo.
- **Facturación** con líneas de producto / servicio / comisión.
- **Comisiones** por colaborador y por periodo.
- **Reservas online** vía link público (sin que el cliente necesite cuenta).

Todo en una sola pantalla, en blanco y negro, sin distracciones.

---

## 2. Roles

| Rol | Puede | No puede |
|---|---|---|
| **Owner** | Todo: ver, crear, editar, borrar, facturar, ver comisiones de todos, gestionar equipo, configurar el negocio. | Crear negocios nuevos en la plataforma (eso es del superadmin). |
| **Worker** (colaborador) | Ver agenda, ver sus clientes, facturar servicios, ver **solo sus propias comisiones** (configurable por el owner). | Borrar clientes, ver finanzas globales, editar el catálogo de servicios, ver comisiones de otros. |
| **Superadmin** | Gestionar la plataforma: tenants, planes, superadmins. | Usar la app como Owner — el superadmin es staff, no cliente. |

---

## 3. Primer día: checklist de configuración

1. **Crear cuenta** en `/register` con tu email.
2. **Confirmar membresía**: el alta se hace desde el panel de plataforma; tu cuenta queda con un `tenant` (tu negocio) y un rol asignado.
3. **Configurar el negocio** en `Configuración`:
   - Nombre comercial.
   - Logo (opcional).
   - **Link público de reservas**: cópialo y compártelo en tu bio de Instagram, WhatsApp Business, Google My Business, etc.
4. **Cargar catálogo base**:
   - En `Servicios`: crea los servicios que ofreces (nombre, precio, duración estimada en minutos). La duración es opcional: si la dejas vacía, la cita será puntual y tú confirmas el tiempo al atender.
   - En `Inventario`: crea los productos que usas (nombre, stock actual, stock mínimo, costo, precio). Esto habilita el descuento automático al facturar.
   - En `Colaboradores`: crea los miembros de tu equipo (nombre, email, comisión %). El email debe existir en la plataforma; cuando acepten, ya tienen acceso.
5. **Invitar a tu equipo** (si tienes colaboradores): desde `Colaboradores` → botón `Agregar`. Les llega un email de invitación.

---

## 4. Módulos, módulo a módulo

### 4.1 Inicio
KPIs B/N de un vistazo: citas del día, ingresos de hoy, productos por debajo de stock mínimo, comisiones pendientes. Diseñado para abrir la app y saber cómo vas **sin hacer clic**.

### 4.2 Clientes
- **Crear cliente**: nombre, email, teléfono, notas. El email es la llave única: si un cliente agenda online con un email que ya existe, se le asocia al cliente existente (no se duplica).
- **Ficha del cliente**: muestra su historial (citas pasadas y próximas, facturas, total gastado).
- **Búsqueda**: por nombre, email o teléfono. Tip: si el cliente agenda online, **ya queda en tu lista** sin que tengas que hacer nada.

### 4.3 Calendario
- Vista de citas por día/semana.
- Cada cita muestra: hora, cliente, servicio, colaborador.
- **Crear cita manual**: nueva cita, asigna cliente + servicio + colaborador + horario. El sistema **bloquea solapamientos** automáticamente (no se puede agendar dos citas del mismo colaborador a la misma hora).
- **Mover cita**: arrastrar y soltar. Si el colaborador está libre en el nuevo horario, se mueve; si no, te avisa.
- **Cambiar estado**: `agendada` → `confirmada` → `completada` → `cancelada` / `no_show`. Las completadas se vuelven facturables.
- **Cola de la próxima cita**: arriba a la derecha ves a quién sigue; úsalo para preparar el puesto.

### 4.4 Servicios
- Catálogo simple: nombre, precio, duración (opcional), descripción.
- `Activo / inactivo`: si lo desactivas, desaparece de la reserva online y del formulario de facturación, pero las facturas históricas lo siguen mostrando.

### 4.5 Inventario
- **Productos** con stock, costo, precio de venta, stock mínimo.
- **Alerta visual** cuando un producto cae bajo el mínimo.
- **Descuento automático**: cuando creas una factura con un producto, el stock se descuenta al guardar. Si no hay stock, la factura falla con un error claro antes de generar líneas.
- **Movimientos manuales** (entradas, mermas, ajustes) vía `Finanzas > Movimientos` con tipo `inventario`.

### 4.6 Colaboradores
- Lista de tu equipo con su % de comisión por defecto.
- **Activar / desactivar** a un colaborador: si lo desactivas, no puede recibir nuevas citas, pero su historial se conserva.
- **Permisos granulares**: desde `Configuración > Equipo` puedes marcar qué módulos ve cada uno (ej. la manicurista no necesita ver `Finanzas`).

### 4.7 Finanzas
- **Ingresos / gastos** por periodo (mes por defecto, con toolbar de navegación).
- **Resumen**: total ingresos, total gastos, neto.
- **Movimientos manuales**: registra pagos que no pasan por factura (efectivo del día, compras de insumos, etc.).
- **Exportar** el periodo a CSV (botón en la cabecera de la página).

### 4.8 Facturas
- **Crear factura** (`Facturas > Nueva`):
  1. Elige cliente.
  2. Agrega líneas. Cada línea puede ser de tres tipos:
     - **Producto** (se descuenta del inventario al guardar).
     - **Servicio** (con colaborador asociado, que es sobre el que se calcula comisión).
     - **Trabajador** (línea de mano de obra / extra: asienta el trabajo sin atarlo a un servicio del catálogo; por ejemplo, "Servicio express 15 min" sin tenerlo en el catálogo).
  3. El total se calcula en vivo.
  4. **Guardar** = borrar borrador + reinsertar (regla del sistema, evita líneas huérfanas). El número de factura es **atómico por tenant** (no se repite aunque dos personas facturen a la vez).
- **Editar factura**: abre la existente, cambia lo que sea, guarda → se regenera.
- **Estados**: `borrador` (no se imprime) → `emitida` (oficial, con número) → `pagada` (cobrada) → `anulada` (cancelada; no borra historial).
- **PDF / imprimir**: usa el botón `Imprimir` del navegador (la vista está optimizada).

### 4.9 Comisiones
- **Vista por colaborador y mes**: cuánto ha generado cada uno y cuánto le corresponde según su % configurado.
- **Detalle por factura**: haz clic en un colaborador para ver factura por factura qué líneas le pagaron comisión (servicios + extras de trabajador).
- **Toolbar de mes**: navega entre meses; usa el botón "Mes actual" para volver.
- **Exportar** el periodo a CSV.
- **Caso de prueba rápido**: crea un servicio, asígnalo a un colaborador con 30% de comisión, créale una factura completada → ve a Comisiones y verás el 30% del precio del servicio como comisión generada.

### 4.10 Configuración
- Datos del negocio (nombre, logo, contacto).
- **Link público de reservas**: regenera el link si lo necesitas (anula el anterior).
- **Equipo y permisos**: matrix de módulos por colaborador.
- **Membresía**: estado de tu plan, fecha de renovación.

---

## 5. Flujos típicos

### 5.1 Cliente llega al local (walk-in)
1. Lo agregas en `Clientes` (o lo buscas si ya está).
2. Creas la cita en `Calendario` con servicio + colaborador.
3. Al terminar, marcas la cita como `completada` y le generas la factura (`Facturas > Nueva`).
4. Le cobras: cambias la factura a `pagada`.

### 5.2 Cliente agenda online
1. Le compartes tu link público (`Configuración`).
2. Él elige día, hora, servicio y **quién lo atenderá**.
3. Aparece en `Calendario` como `agendada`. Tú la confirmas (cambias estado a `confirmada`).
4. Cuando viene, mismo flujo de factura que walk-in.

### 5.3 Cerrar el día
1. `Inicio` → ves KPIs del día.
2. `Calendario` → marcas pendientes como `completada` / `no_show`.
3. Generas las facturas del día.
4. Cobras y pasas a `pagada`.
5. `Finanzas` → registras movimientos manuales del día (efectivo, gastos del día).
6. Miras `Comisiones` para saber qué pagar a tu equipo.

### 5.4 Fin de mes
1. `Finanzas` → revisa el mes, exporta CSV para tu contador.
2. `Comisiones` → revisa el mes, exporta CSV, paga a tu equipo.
3. `Inventario` → revisa stock, haz pedidos.
4. `Configuración` → renueva membresía si toca.

---

## 6. Membresía vencida: qué pasa

Cuando tu membresía vence, el sistema entra en **modo solo-lectura** automáticamente:

- **Sí puedes**: ver todo (clientes, agenda, facturas, finanzas, comisiones), exportar a CSV, leer datos.
- **No puedes**: crear, editar ni borrar nada. El sistema rechaza la mutación con un mensaje claro.
- **Aparece un banner negro** arriba recordándote que el negocio está en solo-lectura hasta renovar.

> Para tus clientes esto significa: si un visitante intenta usar tu link de reservas y tu membresía está vencida, ve un mensaje "El servicio de reservas no está disponible temporalmente." En cuanto renueves, vuelve a la normalidad.

---

## 7. Buenas prácticas

1. **Usa el link público** en lugar de agendar manualmente: ahorra tiempo, evita errores, y los clientes ya quedan en tu base sin que hagas nada.
2. **Fija una rutina de cierre del día** (5 min): completa citas, cobra, registra movimientos. Te evita sorpresas a fin de mes.
3. **Revisa Comisiones semanalmente**, no a fin de mes: detectas errores de asignación de servicio o de % a tiempo.
4. **Configura stock mínimo** en cada producto: la alerta visual en `Inicio` te avisa antes de que te quedes sin stock en plena cita.
5. **No borres clientes**: márcalos como inactivos (en su ficha) para conservar su historial.
6. **Una factura por visita**: agrupa servicios y productos en una sola factura. Editarla es seguro: se regenera sin duplicar líneas.

---

## 8. Glosario

- **Tenant**: tu negocio. Cada tenant es independiente; los datos no se mezclan entre negocios.
- **Cita**: bloque de tiempo reservado en la agenda para un cliente + servicio + colaborador.
- **Línea de factura**: una fila de la factura. Puede ser producto, servicio o mano de obra.
- **Comisión generada**: monto que se le debe al colaborador, calculado como % sobre el precio de cada servicio / línea de trabajador que se le asignó en una factura `emitida` o `pagada`.
- **Servicio sin duración**: el cliente solo elige hora de llegada; tú confirmas el tiempo real al atenderlo. Útil para consultas o valoraciones.

---

## 9. Soporte

- **Email**: el que te dio acceso a la plataforma.
- **Dentro de la app**: el botón de ayuda en la cabecera te lleva a esta guía.
- **Reportar un bug**: incluye captura + URL + qué esperabas que pasara. Tu feedback hace que el producto sea mejor para todos.
