# Diseño de la base de datos — Sistema Puppy and Kitty

Sistema interno con login para el personal de la clínica. El primer módulo es el **inventario**
(medicamentos, vacunas, alimento, material de curación…) y el acceso se controla con **roles**.

- **Motor:** Postgres en [Neon](https://neon.tech) (conectado a Vercel)
- **Scripts SQL:** [`migrations/0001_esquema_inicial.sql`](../migrations/0001_esquema_inicial.sql) (tablas y datos iniciales)
  y [`migrations/0002_datos_proveedor.sql`](../migrations/0002_datos_proveedor.sql) (datos completos del proveedor)
- **Login:** [Better Auth](https://www.better-auth.com) con correo y contraseña. Usa las tablas `usuarios`,
  `cuentas`, `sesiones` y `verificaciones`; sus columnas en español se mapean en [`src/lib/auth.ts`](../src/lib/auth.ts)

## Diagrama entidad-relación

```mermaid
erDiagram
    ROLES ||--o{ USUARIOS : "tiene"
    ROLES ||--o{ ROL_PERMISOS : ""
    PERMISOS ||--o{ ROL_PERMISOS : ""
    USUARIOS ||--o{ SESIONES : "abre"
    USUARIOS ||--o{ CUENTAS : "entra con"
    USUARIOS ||--o{ MOVIMIENTOS : "registra"
    CATEGORIAS ||--o{ PRODUCTOS : "clasifica"
    PROVEEDORES |o--o{ PRODUCTOS : "surte"
    PRODUCTOS ||--o{ MOVIMIENTOS : "tiene"

    ROLES {
        int id PK
        text nombre UK
        text descripcion
    }
    PERMISOS {
        int id PK
        text clave UK
        text descripcion
    }
    ROL_PERMISOS {
        int rol_id PK,FK
        int permiso_id PK,FK
    }
    USUARIOS {
        int id PK
        text nombre
        text correo UK
        bool correo_verificado
        text imagen
        int rol_id FK
        bool activo
        timestamptz ultimo_acceso
        timestamptz creado_en
        timestamptz actualizado_en
    }
    CUENTAS {
        int id PK
        text cuenta_id
        text proveedor "credential"
        int usuario_id FK
        text password_hash
        timestamptz creado_en
        timestamptz actualizado_en
    }
    SESIONES {
        int id PK
        text token UK
        int usuario_id FK
        timestamptz expira_en
        text ip
        text navegador
        timestamptz creado_en
        timestamptz actualizado_en
    }
    VERIFICACIONES {
        int id PK
        text identificador
        text valor
        timestamptz expira_en
        timestamptz creado_en
        timestamptz actualizado_en
    }
    CATEGORIAS {
        int id PK
        text nombre UK
    }
    PROVEEDORES {
        int id PK
        text nombre UK
        text razon_social
        text rfc
        text contacto
        text telefono
        text correo
        text direccion
        text ciudad
        text estado
        text codigo_postal
    }
    PRODUCTOS {
        int id PK
        text codigo UK
        text nombre
        text descripcion
        int categoria_id FK
        int proveedor_id FK
        text unidad
        numeric precio_compra
        numeric precio_venta
        int stock
        int stock_minimo
        text lote
        date fecha_caducidad
        bool activo
        timestamptz creado_en
        timestamptz actualizado_en
    }
    MOVIMIENTOS {
        int id PK
        int producto_id FK
        int usuario_id FK
        text tipo "entrada | salida"
        int cantidad
        text motivo
        timestamptz fecha
    }
```

## Diccionario de datos

### Seguridad y acceso

**`roles`**: tipos de usuario.

| Campo | Tipo | Reglas | Descripción |
|---|---|---|---|
| id | INTEGER | PK | Identificador |
| nombre | TEXT | obligatorio, único | Administrador, Veterinario, Recepción, Usuario |
| descripcion | TEXT | | Qué hace el rol |

**`permisos`**: acciones que el sistema puede permitir o negar.

| Campo | Tipo | Reglas | Descripción |
|---|---|---|---|
| id | INTEGER | PK | Identificador |
| clave | TEXT | obligatorio, único | Nombre que revisa el código (`inventario.editar`) |
| descripcion | TEXT | obligatorio | Texto para mostrar al usuario |

**`rol_permisos`**: une roles y permisos (relación muchos a muchos). La llave primaria es `(rol_id, permiso_id)`.

**`usuarios`**: personal con acceso al sistema.

| Campo | Tipo | Reglas | Descripción |
|---|---|---|---|
| id | INTEGER | PK | Identificador |
| nombre | TEXT | obligatorio | Nombre completo |
| correo | TEXT | obligatorio, único, siempre en minúsculas | Se usa para iniciar sesión |
| correo_verificado | BOOLEAN | por defecto falso | Lo pide Better Auth; por ahora no se verifica el correo |
| imagen | TEXT | | Foto de perfil (lo pide Better Auth; sin uso) |
| rol_id | INTEGER | FK → roles | Rol del usuario |
| activo | BOOLEAN | por defecto verdadero | Un usuario desactivado no puede entrar |
| ultimo_acceso | TIMESTAMPTZ | | Fecha y hora del último login |
| creado_en | TIMESTAMPTZ | por defecto ahora | Fecha de alta |
| actualizado_en | TIMESTAMPTZ | | Último cambio |

**`cuentas`**: formas de iniciar sesión de cada usuario (tabla de Better Auth). Solo se usa correo y
contraseña, así que hay una por usuario. La llave única `(usuario_id, proveedor)` evita duplicados.

| Campo | Tipo | Reglas | Descripción |
|---|---|---|---|
| id | INTEGER | PK | Identificador |
| cuenta_id | TEXT | obligatorio | Con correo y contraseña es el id del usuario |
| proveedor | TEXT | obligatorio | `credential` = correo y contraseña |
| usuario_id | INTEGER | FK → usuarios, se borra en cascada | Dueño de la cuenta |
| password_hash | TEXT | | Contraseña cifrada con PBKDF2-SHA256 y sal; **nunca** en texto plano |
| token_*, alcance | TEXT | | Solo los usaría un login con Google u otro proveedor (sin uso) |
| creado_en, actualizado_en | TIMESTAMPTZ | | |

**`sesiones`**: sesiones abiertas (tabla de Better Auth).

| Campo | Tipo | Reglas | Descripción |
|---|---|---|---|
| id | INTEGER | PK | Identificador |
| token | TEXT | obligatorio, único | Lo lleva la cookie, firmado con `BETTER_AUTH_SECRET` |
| usuario_id | INTEGER | FK → usuarios, se borra en cascada | Dueño de la sesión |
| expira_en | TIMESTAMPTZ | obligatorio | La sesión dura 8 horas (un turno) y no se alarga |
| ip, navegador | TEXT | | Desde dónde se inició la sesión |
| creado_en, actualizado_en | TIMESTAMPTZ | | |

**`verificaciones`**: códigos temporales de Better Auth (p. ej. recuperar la contraseña por correo).
Por ahora no se usa, pero Better Auth la requiere.

### Inventario

**`categorias`**: Medicamentos, Vacunas, Alimento, Material de curación, Higiene y estética, Accesorios.

**`proveedores`**: empresas que surten productos a la clínica. Tiene 10 campos de datos y en el
inventario cada producto enlaza a la ficha de su proveedor.

| Campo | Tipo | Reglas | Descripción |
|---|---|---|---|
| id | INTEGER | PK | Identificador |
| nombre | TEXT | obligatorio, único | Nombre comercial |
| razon_social | TEXT | | Nombre legal (para facturas) |
| rfc | TEXT | 12 o 13 caracteres | Registro Federal de Contribuyentes |
| contacto | TEXT | | Persona con quien se hacen los pedidos |
| telefono | TEXT | | |
| correo | TEXT | | |
| direccion | TEXT | | Calle, número y colonia |
| ciudad | TEXT | | |
| estado | TEXT | | |
| codigo_postal | TEXT | 5 dígitos | Se guarda como texto para no perder ceros (`03230`) |

**`productos`**

| Campo | Tipo | Reglas | Descripción |
|---|---|---|---|
| id | INTEGER | PK | Identificador |
| codigo | TEXT | obligatorio, único | SKU o código de barras (ej. `MED-001`) |
| nombre | TEXT | obligatorio | Nombre comercial |
| descripcion | TEXT | | Notas |
| categoria_id | INTEGER | FK → categorias | |
| proveedor_id | INTEGER | FK → proveedores, opcional | Si se borra el proveedor queda en NULL |
| unidad | TEXT | por defecto `pieza` | pieza, caja, frasco, dosis, bolsa… |
| precio_compra | NUMERIC(10,2) | ≥ 0 | Lo que le cuesta a la clínica |
| precio_venta | NUMERIC(10,2) | ≥ 0 | Precio al cliente |
| stock | INTEGER | ≥ 0 | Existencias actuales |
| stock_minimo | INTEGER | ≥ 0 | Si `stock ≤ stock_minimo` el sistema avisa |
| lote | TEXT | | Lote del fabricante |
| fecha_caducidad | DATE | | El sistema avisa 60 días antes |
| activo | BOOLEAN | por defecto verdadero | "Dar de baja" en vez de borrar, para conservar el historial |
| creado_en / actualizado_en | TIMESTAMPTZ | | Fechas de control |

**`movimientos`**: historial de entradas y salidas.

| Campo | Tipo | Reglas | Descripción |
|---|---|---|---|
| id | INTEGER | PK | Identificador |
| producto_id | INTEGER | FK → productos | Producto afectado |
| usuario_id | INTEGER | FK → usuarios | Quién lo registró |
| tipo | TEXT | `entrada` o `salida` | |
| cantidad | INTEGER | > 0 | |
| motivo | TEXT | | Compra, consulta, venta, caducado… |
| fecha | TIMESTAMPTZ | por defecto ahora | |

### Reglas de negocio

1. **El stock solo cambia con movimientos.** Al registrar una entrada o salida, en una sola transacción
   se actualiza `productos.stock` y se inserta la fila en `movimientos`. Si una salida dejaría el stock
   en negativo, la restricción `CHECK (stock >= 0)` la rechaza y no se guarda nada.
2. Al crear un producto con stock inicial se registra una entrada con motivo "Inventario inicial".
3. Los productos y los usuarios no se borran, se **desactivan**.
4. Un administrador no puede quitarse su propio rol ni desactivarse (para no quedarse sin acceso).

## Roles y permisos

| Permiso | Administrador | Veterinario | Recepción | Empleado | Usuario |
|---|:-:|:-:|:-:|:-:|:-:|
| Ver productos y existencias (`inventario.ver`) | ✅ | ✅ | ✅ | ✅ | ❌ |
| Registrar entradas y salidas (`inventario.movimiento`) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Crear, editar y dar de baja productos (`inventario.editar`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Crear usuarios y asignar roles (`usuarios.administrar`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Ver todas las citas y agendar (`citas.administrar`) | ✅ | ❌ | ❌ | ✅ | ❌ |
| Registrar visitas, sellar tarjetones y entregar recompensas (`visitas.gestionar`) | ✅ | ✅ | ✅ | ✅ | ❌ |
| Ver el directorio y fichas de trabajadores (`empleados.ver`) | ✅ | ✅ | ✅ | ✅ | ❌ |
| Registrar, editar y dar de baja trabajadores (`empleados.administrar`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Consultar el catálogo de servicios (`servicios.ver`) | ✅ | ✅ | ✅ | ✅ | ❌ |
| Crear, editar y desactivar servicios (`servicios.administrar`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Gestionar y rastrear trazabilidad completa de lotes e insumos (`trazabilidad.administrar`) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Consultar respaldo de trazabilidad de sus propios servicios (`trazabilidad.cliente`) | ❌ | ❌ | ❌ | ❌ | ✅ |

### Trazabilidad de Lotes e Insumos (`migrations/0011_trazabilidad_lotes.sql`)

- **`lotes_insumo`**: recepciones y entregas de proveedores (`codigo_seguimiento`, `producto_id`, `proveedor_id`, `numero_lote`, `folio_entrega`, `fecha_recepcion`, `fecha_caducidad`, `cantidad_inicial`, `cantidad_disponible`, `empleado_receptor_id`, `estado`: `activo | cuarentena | agotado | anulado`, `motivo_estado`).
- **`trazabilidad_movimientos`**: ciclo completo de movimientos (`folio`, `lote_id`, `producto_id`, `tipo`: `entrada | dispensacion | merma | ajuste | anulacion`, `cantidad`, `cliente_id`, `visita_id`, `cita_id`, `servicio_id`, `mascota`, `servicio_nombre`, `empleado_id`, `motivo`, `estado`: `vigente | corregido | anulado`, `movimiento_referencia_id`, `motivo_anulacion`, `ultima_correccion_motivo`). Indexado por `(lote_id, cliente_id)` y `(cliente_id, fecha)` para responder en milisegundos clientes afectados por lote y proveedor/entrega de origen por cliente.
- **`trazabilidad_bitacora`**: bitácora inmutable de auditoría (`entidad`, `entidad_id`, `accion`, `motivo`, `usuario_id`, `empleado_id`, `datos_anteriores` JSONB, `datos_nuevos` JSONB).
- **Inmutabilidad en base de datos**: triggers `BEFORE DELETE` en las tres tablas (y `BEFORE UPDATE` en `trazabilidad_bitacora`) bloquean físicamente cualquier borrado para garantizar que nunca se pierda historial.

### Servicios (`migrations/0010_tabla_servicios.sql`)

- **`servicios`**: catálogo de servicios veterinarios de la clínica (`codigo`, `nombre`, `categoria`, `icono`, `descripcion`, `especies`, `duracion_min`, `precio`, `activo`).

### Trabajadores (`migrations/0008_tabla_empleados.sql`)

- **`empleados`**: directorio y expediente laboral de los trabajadores de la clínica (código `EMP-001`, nombre, puesto, área, turno, horario, teléfono, correo, fecha de ingreso, salario mensual, RFC, NSS, cédula profesional, domicilio, contacto de emergencia, clave de foto y estado activo/baja).

### Visitas y tarjetón de huellitas (`migrations/0007_empleado_visitas_tarjeton.sql`)

- **`visitas`**: historial de visitas completadas por cada cliente. Cada fila equivale a **1 sello de huellita** en su tarjetón. Guarda cliente (`usuario_id`), empleado que atendió (`empleado_id`), cita opcional (`cita_id`, único para evitar duplicados), mascota, especie, servicio, notas y fecha.
- **`recompensas_canjeadas`**: registro de premios entregados por tarjetón (`tarjeton_num`) y meta de huellitas (`hito`: `3` = 15% de descuento, `6` = bolsa de croquetas gratis, `10` = baño y estética gratis). La llave única `(usuario_id, tarjeton_num, hito)` evita canjear dos veces la misma recompensa.

Para agregar un rol o un permiso nuevo basta con insertar filas en `roles`, `permisos` y `rol_permisos`.
El código revisa los permisos, no los nombres de los roles.
