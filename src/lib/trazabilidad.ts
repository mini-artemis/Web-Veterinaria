import type pg from 'pg';
import { consulta, fila, transaccion } from './db';
import { entero, texto, textoONulo } from './forms';
import { asegurarTablaServicios } from './servicios';

export const ESTADOS_LOTE = ['activo', 'cuarentena', 'agotado', 'anulado'] as const;
export type EstadoLote = (typeof ESTADOS_LOTE)[number];

export const TIPOS_MOVIMIENTO_TRZ = ['entrada', 'dispensacion', 'merma', 'ajuste', 'anulacion'] as const;
export type TipoMovimientoTrz = (typeof TIPOS_MOVIMIENTO_TRZ)[number];

export const ESTADOS_MOVIMIENTO_TRZ = ['vigente', 'corregido', 'anulado'] as const;
export type EstadoMovimientoTrz = (typeof ESTADOS_MOVIMIENTO_TRZ)[number];

export interface LoteDetallado {
  id: number;
  codigo_seguimiento: string;
  producto_id: number;
  producto_codigo: string;
  producto_nombre: string;
  producto_unidad: string;
  categoria_nombre: string;
  proveedor_id: number;
  proveedor_nombre: string;
  proveedor_razon_social: string | null;
  proveedor_rfc: string | null;
  proveedor_contacto: string | null;
  proveedor_telefono: string | null;
  numero_lote: string;
  folio_entrega: string;
  fecha_recepcion: string;
  fecha_caducidad: string | null;
  cantidad_inicial: number;
  cantidad_disponible: number;
  empleado_receptor_id: number;
  empleado_receptor_codigo: string;
  empleado_receptor_nombre: string;
  empleado_receptor_puesto: string;
  registrado_por_nombre: string | null;
  estado: EstadoLote;
  notas: string | null;
  motivo_estado: string | null;
  caduca_pronto: boolean;
  caducado: boolean;
  clientes_afectados: number;
  creado_en: Date;
  actualizado_en: Date;
}

export interface MovimientoTrazabilidad {
  id: number;
  folio: string;
  lote_id: number;
  codigo_seguimiento: string;
  numero_lote: string;
  folio_entrega: string;
  fecha_recepcion: string;
  fecha_caducidad: string | null;
  lote_estado: EstadoLote;
  producto_id: number;
  producto_codigo: string;
  producto_nombre: string;
  producto_unidad: string;
  proveedor_id: number;
  proveedor_nombre: string;
  proveedor_razon_social: string | null;
  proveedor_rfc: string | null;
  proveedor_contacto: string | null;
  proveedor_telefono: string | null;
  empleado_receptor_nombre: string;
  empleado_receptor_codigo: string;
  tipo: TipoMovimientoTrz;
  cantidad: number;
  cliente_id: number | null;
  cliente_nombre: string | null;
  cliente_correo: string | null;
  visita_id: number | null;
  cita_id: number | null;
  servicio_id: number | null;
  mascota: string | null;
  servicio_nombre: string | null;
  empleado_id: number;
  empleado_codigo: string;
  empleado_nombre: string;
  empleado_puesto: string;
  empleado_cedula: string | null;
  registrado_por_nombre: string | null;
  motivo: string;
  notas: string | null;
  estado: EstadoMovimientoTrz;
  movimiento_referencia_id: number | null;
  movimiento_referencia_folio: string | null;
  anulado_por_nombre: string | null;
  anulado_en: Date | null;
  motivo_anulacion: string | null;
  ultima_correccion_motivo: string | null;
  fecha: Date;
  actualizado_en: Date;
}

export interface EntradaBitacora {
  id: number;
  entidad: 'lote' | 'movimiento';
  entidad_id: number;
  accion: 'creacion' | 'correccion' | 'anulacion' | 'cambio_estado';
  motivo: string;
  usuario_nombre: string | null;
  empleado_nombre: string | null;
  empleado_codigo: string | null;
  datos_anteriores: Record<string, unknown> | null;
  datos_nuevos: Record<string, unknown> | null;
  creado_en: Date;
}

export const ETIQUETA_ESTADO_LOTE: Record<EstadoLote, string> = {
  activo: 'Activo',
  cuarentena: 'En cuarentena',
  agotado: 'Agotado',
  anulado: 'Anulado',
};

export const ETIQUETA_TIPO_MOV: Record<TipoMovimientoTrz, string> = {
  entrada: 'Recepción',
  dispensacion: 'Dispensación a cliente',
  merma: 'Merma / baja',
  ajuste: 'Ajuste',
  anulacion: 'Reverso por anulación',
};

export const ETIQUETA_ESTADO_MOV: Record<EstadoMovimientoTrz, string> = {
  vigente: 'Vigente',
  corregido: 'Corregido',
  anulado: 'Anulado',
};

export const ETIQUETA_ACCION_BITACORA: Record<EntradaBitacora['accion'], string> = {
  creacion: 'Registro inicial',
  correccion: 'Corrección',
  anulacion: 'Anulación',
  cambio_estado: 'Cambio de estado',
};

let esquemaListo = false;

/**
 * Garantiza que las tablas, índices, triggers de inmutabilidad y permisos del módulo
 * de Trazabilidad existan incluso si aún no se ha corrido `pnpm db:migrar`.
 */
export async function asegurarEsquemaTrazabilidad() {
  if (esquemaListo) return;
  await asegurarTablaServicios();

  await transaccion(async (db) => {
    await db.query(`
      INSERT INTO permisos (clave, descripcion) VALUES
        ('trazabilidad.administrar', 'Gestionar lotes, recepciones, dispensaciones y auditoría de trazabilidad completa'),
        ('trazabilidad.cliente',     'Consultar el respaldo de trazabilidad de los insumos usados en sus propios servicios')
      ON CONFLICT (clave) DO NOTHING
    `);

    await db.query(`
      INSERT INTO rol_permisos (rol_id, permiso_id)
      SELECT r.id, p.id FROM roles r JOIN permisos p ON p.clave = 'trazabilidad.administrar'
       WHERE r.nombre = 'Administrador'
      ON CONFLICT DO NOTHING
    `);

    await db.query(`
      INSERT INTO rol_permisos (rol_id, permiso_id)
      SELECT r.id, p.id FROM roles r JOIN permisos p ON p.clave = 'trazabilidad.cliente'
       WHERE r.nombre = 'Usuario'
      ON CONFLICT DO NOTHING
    `);

    await db.query(`
      CREATE TABLE IF NOT EXISTS lotes_insumo (
        id                   INTEGER     PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY,
        codigo_seguimiento   TEXT        NOT NULL UNIQUE,
        producto_id          INTEGER     NOT NULL REFERENCES productos(id),
        proveedor_id         INTEGER     NOT NULL REFERENCES proveedores(id),
        numero_lote          TEXT        NOT NULL,
        folio_entrega        TEXT        NOT NULL,
        fecha_recepcion      DATE        NOT NULL DEFAULT current_date,
        fecha_caducidad      DATE,
        cantidad_inicial     INTEGER     NOT NULL CHECK (cantidad_inicial > 0),
        cantidad_disponible  INTEGER     NOT NULL CHECK (cantidad_disponible >= 0),
        empleado_receptor_id INTEGER     NOT NULL REFERENCES empleados(id),
        registrado_por       INTEGER     REFERENCES usuarios(id),
        estado               TEXT        NOT NULL DEFAULT 'activo'
                                         CHECK (estado IN ('activo', 'cuarentena', 'agotado', 'anulado')),
        notas                TEXT,
        motivo_estado        TEXT,
        creado_en            TIMESTAMPTZ NOT NULL DEFAULT now(),
        actualizado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
        CHECK (cantidad_disponible <= cantidad_inicial)
      )
    `);

    await db.query(`CREATE INDEX IF NOT EXISTS idx_lotes_numero_lote ON lotes_insumo (lower(numero_lote))`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_lotes_folio       ON lotes_insumo (lower(folio_entrega))`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_lotes_producto    ON lotes_insumo (producto_id, estado)`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_lotes_proveedor   ON lotes_insumo (proveedor_id, fecha_recepcion DESC)`);

    await db.query(`
      CREATE TABLE IF NOT EXISTS trazabilidad_movimientos (
        id                       INTEGER     PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY,
        folio                    TEXT        NOT NULL UNIQUE,
        lote_id                  INTEGER     NOT NULL REFERENCES lotes_insumo(id),
        producto_id              INTEGER     NOT NULL REFERENCES productos(id),
        tipo                     TEXT        NOT NULL CHECK (tipo IN ('entrada', 'dispensacion', 'merma', 'ajuste', 'anulacion')),
        cantidad                 INTEGER     NOT NULL CHECK (cantidad > 0),
        cliente_id               INTEGER     REFERENCES usuarios(id),
        visita_id                INTEGER     REFERENCES visitas(id) ON DELETE SET NULL,
        cita_id                  INTEGER     REFERENCES citas(id) ON DELETE SET NULL,
        servicio_id              INTEGER     REFERENCES servicios(id) ON DELETE SET NULL,
        mascota                  TEXT,
        servicio_nombre          TEXT,
        empleado_id              INTEGER     NOT NULL REFERENCES empleados(id),
        registrado_por           INTEGER     REFERENCES usuarios(id),
        motivo                   TEXT        NOT NULL CHECK (length(trim(motivo)) >= 3),
        notas                    TEXT,
        estado                   TEXT        NOT NULL DEFAULT 'vigente'
                                             CHECK (estado IN ('vigente', 'corregido', 'anulado')),
        movimiento_referencia_id INTEGER     REFERENCES trazabilidad_movimientos(id),
        anulado_por              INTEGER     REFERENCES usuarios(id),
        anulado_en               TIMESTAMPTZ,
        motivo_anulacion         TEXT,
        ultima_correccion_motivo TEXT,
        fecha                    TIMESTAMPTZ NOT NULL DEFAULT now(),
        actualizado_en           TIMESTAMPTZ NOT NULL DEFAULT now(),
        CHECK (tipo <> 'dispensacion' OR cliente_id IS NOT NULL),
        CHECK (estado <> 'anulado' OR (motivo_anulacion IS NOT NULL AND length(trim(motivo_anulacion)) >= 5))
      )
    `);

    await db.query(`CREATE INDEX IF NOT EXISTS idx_trz_mov_lote_cliente  ON trazabilidad_movimientos (lote_id, cliente_id, fecha DESC)`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_trz_mov_cliente_fecha ON trazabilidad_movimientos (cliente_id, fecha DESC, id DESC)`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_trz_mov_empleado      ON trazabilidad_movimientos (empleado_id, fecha DESC)`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_trz_mov_tipo_estado   ON trazabilidad_movimientos (tipo, estado, fecha DESC)`);

    await db.query(`
      CREATE TABLE IF NOT EXISTS trazabilidad_bitacora (
        id               INTEGER     PRIMARY KEY GENERATED BY DEFAULT AS IDENTITY,
        entidad          TEXT        NOT NULL CHECK (entidad IN ('lote', 'movimiento')),
        entidad_id       INTEGER     NOT NULL,
        accion           TEXT        NOT NULL CHECK (accion IN ('creacion', 'correccion', 'anulacion', 'cambio_estado')),
        motivo           TEXT        NOT NULL CHECK (length(trim(motivo)) >= 5),
        usuario_id       INTEGER     REFERENCES usuarios(id),
        empleado_id      INTEGER     REFERENCES empleados(id),
        datos_anteriores JSONB,
        datos_nuevos     JSONB,
        creado_en        TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    await db.query(`CREATE INDEX IF NOT EXISTS idx_trz_bitacora_entidad ON trazabilidad_bitacora (entidad, entidad_id, creado_en DESC)`);
    await db.query(`CREATE INDEX IF NOT EXISTS idx_trz_bitacora_fecha   ON trazabilidad_bitacora (creado_en DESC)`);

    await db.query(`
      CREATE OR REPLACE FUNCTION impedir_borrado_trazabilidad()
      RETURNS TRIGGER AS $$
      BEGIN
        RAISE EXCEPTION 'Prohibido eliminar registros de trazabilidad (%): utilice anulación con motivo para conservar el historial.', TG_TABLE_NAME;
      END;
      $$ LANGUAGE plpgsql
    `);

    await db.query(`
      CREATE OR REPLACE FUNCTION impedir_modificacion_bitacora()
      RETURNS TRIGGER AS $$
      BEGIN
        RAISE EXCEPTION 'La bitácora de trazabilidad es estrictamente inmutable y no puede modificarse ni eliminarse.';
      END;
      $$ LANGUAGE plpgsql
    `);

    await db.query(`DROP TRIGGER IF EXISTS trg_no_borrar_lotes_insumo ON lotes_insumo`);
    await db.query(`
      CREATE TRIGGER trg_no_borrar_lotes_insumo
        BEFORE DELETE ON lotes_insumo
        FOR EACH ROW EXECUTE FUNCTION impedir_borrado_trazabilidad()
    `);

    await db.query(`DROP TRIGGER IF EXISTS trg_no_borrar_trz_movimientos ON trazabilidad_movimientos`);
    await db.query(`
      CREATE TRIGGER trg_no_borrar_trz_movimientos
        BEFORE DELETE ON trazabilidad_movimientos
        FOR EACH ROW EXECUTE FUNCTION impedir_borrado_trazabilidad()
    `);

    await db.query(`DROP TRIGGER IF EXISTS trg_no_borrar_trz_bitacora ON trazabilidad_bitacora`);
    await db.query(`
      CREATE TRIGGER trg_no_borrar_trz_bitacora
        BEFORE DELETE ON trazabilidad_bitacora
        FOR EACH ROW EXECUTE FUNCTION impedir_borrado_trazabilidad()
    `);

    await db.query(`DROP TRIGGER IF EXISTS trg_no_editar_trz_bitacora ON trazabilidad_bitacora`);
    await db.query(`
      CREATE TRIGGER trg_no_editar_trz_bitacora
        BEFORE UPDATE ON trazabilidad_bitacora
        FOR EACH ROW EXECUTE FUNCTION impedir_modificacion_bitacora()
    `);

    // Sembrado inicial seguro desde inventario existente si aún no hay ningún lote
    const { rows: existeLote } = await db.query('SELECT 1 FROM lotes_insumo LIMIT 1');
    if (existeLote.length === 0) {
      const { rows: empRows } = await db.query<{ id: number }>(
        `SELECT id FROM empleados WHERE activo ORDER BY (codigo = 'EMP-003') DESC, id ASC LIMIT 1`,
      );
      const empReceptor = empRows[0]?.id;
      if (empReceptor) {
        const { rows: adminRows } = await db.query<{ id: number }>(
          `SELECT u.id FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE r.nombre = 'Administrador' ORDER BY u.id ASC LIMIT 1`,
        );
        const adminUsr = adminRows[0]?.id ?? null;
        const { rows: prods } = await db.query<{
          id: number;
          codigo: string;
          proveedor_id: number;
          stock: number;
          lote: string | null;
          fecha_caducidad: string | null;
        }>(
          `SELECT id, codigo, proveedor_id, stock, lote, fecha_caducidad
             FROM productos
            WHERE activo AND stock > 0 AND proveedor_id IS NOT NULL
            ORDER BY id ASC`,
        );

        let seq = 0;
        for (const prod of prods) {
          seq += 1;
          const numLote = prod.lote?.trim() || `INI-${prod.codigo}`;
          const codSeg = `LOT-${String(seq).padStart(4, '0')}`;
          const folioEnt = `ENT-INI-${String(seq).padStart(3, '0')}`;
          const folioMov = `TRZ-${String(seq).padStart(5, '0')}`;

          const { rows: lRow } = await db.query<{ id: number }>(
            `INSERT INTO lotes_insumo (
               codigo_seguimiento, producto_id, proveedor_id, numero_lote, folio_entrega,
               fecha_recepcion, fecha_caducidad, cantidad_inicial, cantidad_disponible,
               empleado_receptor_id, registrado_por, estado, notas
             ) VALUES ($1,$2,$3,$4,$5,current_date,$6,$7,$7,$8,$9,'activo',$10)
             RETURNING id`,
            [
              codSeg,
              prod.id,
              prod.proveedor_id,
              numLote,
              folioEnt,
              prod.fecha_caducidad,
              prod.stock,
              empReceptor,
              adminUsr,
              'Lote inicial generado a partir de las existencias registradas en inventario.',
            ],
          );

          const { rows: mRow } = await db.query<{ id: number }>(
            `INSERT INTO trazabilidad_movimientos (
               folio, lote_id, producto_id, tipo, cantidad, empleado_id, registrado_por, motivo, notas, estado
             ) VALUES ($1,$2,$3,'entrada',$4,$5,$6,'Recepción inicial de inventario',$7,'vigente')
             RETURNING id`,
            [folioMov, lRow[0].id, prod.id, prod.stock, empReceptor, adminUsr, `Alta automática del lote ${numLote}`],
          );

          await db.query(
            `INSERT INTO trazabilidad_bitacora (
               entidad, entidad_id, accion, motivo, usuario_id, empleado_id, datos_nuevos
             ) VALUES ('lote', $1, 'creacion', 'Sincronización inicial desde inventario existente', $2, $3, $4::jsonb)`,
            [
              lRow[0].id,
              adminUsr,
              empReceptor,
              JSON.stringify({ producto_id: prod.id, numero_lote: numLote, cantidad_inicial: prod.stock, movimiento_id: mRow[0].id }),
            ],
          );
        }
      }
    }
  });

  esquemaListo = true;
}

// ===== Generadores de códigos secuenciales seguros dentro de transacción =====

async function siguienteCodigoLote(db: pg.PoolClient) {
  await db.query('SELECT pg_advisory_xact_lock(71001)');
  const { rows } = await db.query<{ ultimo: number }>('SELECT coalesce(max(id), 0)::int AS ultimo FROM lotes_insumo');
  return `LOT-${String((rows[0]?.ultimo ?? 0) + 1).padStart(4, '0')}`;
}

async function siguienteFolioMovimiento(db: pg.PoolClient) {
  await db.query('SELECT pg_advisory_xact_lock(71002)');
  const { rows } = await db.query<{ ultimo: number }>('SELECT coalesce(max(id), 0)::int AS ultimo FROM trazabilidad_movimientos');
  return `TRZ-${String((rows[0]?.ultimo ?? 0) + 1).padStart(5, '0')}`;
}

/**
 * Mantiene sincronizado `productos.stock` y la tabla clásica `movimientos` sin romper
 * el candado CHECK (stock >= 0) si existiera una diferencia histórica previa al módulo.
 */
async function sincronizarInventarioProducto(
  db: pg.PoolClient,
  params: {
    productoId: number;
    usuarioId: number;
    delta: number;
    motivo: string;
    actualizarLoteSiVacio?: { lote: string; caducidad: string | null; proveedorId: number };
  },
) {
  const { rows } = await db.query<{ stock: number; lote: string | null }>(
    'SELECT stock, lote FROM productos WHERE id = $1 FOR UPDATE',
    [params.productoId],
  );
  const actual = rows[0];
  if (!actual || params.delta === 0) return;

  const nuevoStock = Math.max(0, actual.stock + params.delta);
  const diferenciaReal = nuevoStock - actual.stock;

  if (params.actualizarLoteSiVacio) {
    await db.query(
      `UPDATE productos
          SET stock = $1,
              lote = coalesce(nullif(trim(lote), ''), $2),
              fecha_caducidad = coalesce(fecha_caducidad, $3::date),
              proveedor_id = coalesce(proveedor_id, $4),
              actualizado_en = now()
        WHERE id = $5`,
      [
        nuevoStock,
        params.actualizarLoteSiVacio.lote,
        params.actualizarLoteSiVacio.caducidad,
        params.actualizarLoteSiVacio.proveedorId,
        params.productoId,
      ],
    );
  } else {
    await db.query('UPDATE productos SET stock = $1, actualizado_en = now() WHERE id = $2', [
      nuevoStock,
      params.productoId,
    ]);
  }

  if (diferenciaReal !== 0) {
    await db.query(
      'INSERT INTO movimientos (producto_id, usuario_id, tipo, cantidad, motivo) VALUES ($1, $2, $3, $4, $5)',
      [
        params.productoId,
        params.usuarioId,
        diferenciaReal > 0 ? 'entrada' : 'salida',
        Math.abs(diferenciaReal),
        params.motivo.slice(0, 120),
      ],
    );
  }
}

// ===== Validadores de formularios =====

export function leerNuevoLote(datos: FormData) {
  const producto_id = entero(datos, 'producto_id');
  const proveedor_id = entero(datos, 'proveedor_id');
  const numero_lote = texto(datos, 'numero_lote').toUpperCase();
  const folio_entrega = texto(datos, 'folio_entrega').toUpperCase();
  const fecha_recepcion = texto(datos, 'fecha_recepcion');
  const fecha_caducidad = textoONulo(datos, 'fecha_caducidad');
  const cantidad_inicial = entero(datos, 'cantidad_inicial');
  const empleado_receptor_id = entero(datos, 'empleado_receptor_id');
  const notas = textoONulo(datos, 'notas');

  if (!Number.isInteger(producto_id) || producto_id <= 0) return { error: 'Selecciona el producto o insumo recibido.' };
  if (!Number.isInteger(proveedor_id) || proveedor_id <= 0) return { error: 'Selecciona el proveedor de la entrega.' };
  if (!numero_lote) return { error: 'El número de lote del fabricante es obligatorio.' };
  if (!folio_entrega) return { error: 'El folio de entrega, factura o remisión del proveedor es obligatorio.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha_recepcion)) return { error: 'Ingresa una fecha de recepción válida.' };
  if (fecha_caducidad && !/^\d{4}-\d{2}-\d{2}$/.test(fecha_caducidad)) {
    return { error: 'La fecha de caducidad no tiene un formato válido.' };
  }
  if (!Number.isInteger(cantidad_inicial) || cantidad_inicial <= 0) {
    return { error: 'La cantidad recibida debe ser un entero mayor que 0.' };
  }
  if (!Number.isInteger(empleado_receptor_id) || empleado_receptor_id <= 0) {
    return { error: 'Selecciona el empleado responsable que recibió la entrega.' };
  }

  return {
    lote: {
      producto_id,
      proveedor_id,
      numero_lote,
      folio_entrega,
      fecha_recepcion,
      fecha_caducidad,
      cantidad_inicial,
      empleado_receptor_id,
      notas,
    },
  };
}

export function leerEdicionLote(datos: FormData) {
  const id = entero(datos, 'id');
  const proveedor_id = entero(datos, 'proveedor_id');
  const numero_lote = texto(datos, 'numero_lote').toUpperCase();
  const folio_entrega = texto(datos, 'folio_entrega').toUpperCase();
  const fecha_recepcion = texto(datos, 'fecha_recepcion');
  const fecha_caducidad = textoONulo(datos, 'fecha_caducidad');
  const empleado_receptor_id = entero(datos, 'empleado_receptor_id');
  const notas = textoONulo(datos, 'notas');
  const motivo_correccion = texto(datos, 'motivo_correccion');

  if (!Number.isInteger(id) || id <= 0) return { error: 'Lote no válido.' };
  if (!Number.isInteger(proveedor_id) || proveedor_id <= 0) return { error: 'Selecciona un proveedor válido.' };
  if (!numero_lote) return { error: 'El número de lote es obligatorio.' };
  if (!folio_entrega) return { error: 'El folio de entrega es obligatorio.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha_recepcion)) return { error: 'La fecha de recepción no es válida.' };
  if (fecha_caducidad && !/^\d{4}-\d{2}-\d{2}$/.test(fecha_caducidad)) {
    return { error: 'La fecha de caducidad no es válida.' };
  }
  if (!Number.isInteger(empleado_receptor_id) || empleado_receptor_id <= 0) {
    return { error: 'Selecciona el empleado receptor responsable.' };
  }
  if (motivo_correccion.length < 5) {
    return { error: 'Debes indicar un motivo de corrección (mínimo 5 caracteres) para conservar el rastro.' };
  }

  return {
    edicion: {
      id,
      proveedor_id,
      numero_lote,
      folio_entrega,
      fecha_recepcion,
      fecha_caducidad,
      empleado_receptor_id,
      notas,
      motivo_correccion,
    },
  };
}

export function leerNuevoMovimiento(datos: FormData) {
  const tipoRaw = texto(datos, 'tipo');
  const tipo: 'dispensacion' | 'merma' | 'ajuste' =
    tipoRaw === 'merma' ? 'merma' : tipoRaw === 'ajuste' ? 'ajuste' : 'dispensacion';
  const lote_id = entero(datos, 'lote_id');
  const cantidad = entero(datos, 'cantidad');
  const empleado_id = entero(datos, 'empleado_id');
  const cliente_id = texto(datos, 'cliente_id') ? entero(datos, 'cliente_id') : null;
  const visita_id = texto(datos, 'visita_id') ? entero(datos, 'visita_id') : null;
  const cita_id = texto(datos, 'cita_id') ? entero(datos, 'cita_id') : null;
  const servicio_id = texto(datos, 'servicio_id') ? entero(datos, 'servicio_id') : null;
  const mascota = textoONulo(datos, 'mascota');
  const servicio_nombre = textoONulo(datos, 'servicio_nombre');
  const motivo = texto(datos, 'motivo');
  const notas = textoONulo(datos, 'notas');

  if (!Number.isInteger(lote_id) || lote_id <= 0) return { error: 'Selecciona el lote de origen.' };
  if (!Number.isInteger(cantidad) || cantidad <= 0) return { error: 'La cantidad debe ser un entero mayor que 0.' };
  if (!Number.isInteger(empleado_id) || empleado_id <= 0) {
    return { error: 'Selecciona el empleado responsable de este movimiento.' };
  }
  if (tipo === 'dispensacion' && (!cliente_id || !Number.isInteger(cliente_id) || cliente_id <= 0)) {
    return { error: 'Para una dispensación debes seleccionar al cliente que recibe o usa el producto.' };
  }
  if (motivo.length < 3) {
    return { error: 'Indica el motivo o indicación del movimiento (mínimo 3 caracteres).' };
  }

  return {
    movimiento: {
      tipo,
      lote_id,
      cantidad,
      empleado_id,
      cliente_id: tipo === 'dispensacion' ? cliente_id : null,
      visita_id: visita_id && Number.isInteger(visita_id) ? visita_id : null,
      cita_id: cita_id && Number.isInteger(cita_id) ? cita_id : null,
      servicio_id: servicio_id && Number.isInteger(servicio_id) ? servicio_id : null,
      mascota,
      servicio_nombre,
      motivo,
      notas,
    },
  };
}

export function leerEdicionMovimiento(datos: FormData) {
  const id = entero(datos, 'id');
  const cantidad = entero(datos, 'cantidad');
  const empleado_id = entero(datos, 'empleado_id');
  const cliente_id = texto(datos, 'cliente_id') ? entero(datos, 'cliente_id') : null;
  const mascota = textoONulo(datos, 'mascota');
  const servicio_nombre = textoONulo(datos, 'servicio_nombre');
  const motivo = texto(datos, 'motivo');
  const notas = textoONulo(datos, 'notas');
  const motivo_correccion = texto(datos, 'motivo_correccion');

  if (!Number.isInteger(id) || id <= 0) return { error: 'Movimiento no válido.' };
  if (!Number.isInteger(cantidad) || cantidad <= 0) return { error: 'La cantidad debe ser mayor que 0.' };
  if (!Number.isInteger(empleado_id) || empleado_id <= 0) return { error: 'Selecciona el empleado responsable.' };
  if (motivo.length < 3) return { error: 'El motivo del movimiento es obligatorio.' };
  if (motivo_correccion.length < 5) {
    return { error: 'Debes escribir el motivo de la corrección (mínimo 5 caracteres) para auditoría.' };
  }

  return {
    edicion: {
      id,
      cantidad,
      empleado_id,
      cliente_id: cliente_id && Number.isInteger(cliente_id) ? cliente_id : null,
      mascota,
      servicio_nombre,
      motivo,
      notas,
      motivo_correccion,
    },
  };
}

// ===== Operaciones transaccionales CRUD (sin borrado físico) =====

export async function crearRecepcionLote(
  datos: NonNullable<ReturnType<typeof leerNuevoLote>['lote']>,
  usuarioId: number,
) {
  return transaccion(async (db) => {
    const codigo = await siguienteCodigoLote(db);
    const folio = await siguienteFolioMovimiento(db);

    const { rows: loteRows } = await db.query<{ id: number }>(
      `INSERT INTO lotes_insumo (
         codigo_seguimiento, producto_id, proveedor_id, numero_lote, folio_entrega,
         fecha_recepcion, fecha_caducidad, cantidad_inicial, cantidad_disponible,
         empleado_receptor_id, registrado_por, estado, notas
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9,$10,'activo',$11)
       RETURNING id`,
      [
        codigo,
        datos.producto_id,
        datos.proveedor_id,
        datos.numero_lote,
        datos.folio_entrega,
        datos.fecha_recepcion,
        datos.fecha_caducidad,
        datos.cantidad_inicial,
        datos.empleado_receptor_id,
        usuarioId,
        datos.notas,
      ],
    );
    const loteId = loteRows[0].id;

    const { rows: movRows } = await db.query<{ id: number }>(
      `INSERT INTO trazabilidad_movimientos (
         folio, lote_id, producto_id, tipo, cantidad, empleado_id, registrado_por, motivo, notas, estado
       ) VALUES ($1, $2, $3, 'entrada', $4, $5, $6, $7, $8, 'vigente')
       RETURNING id`,
      [
        folio,
        loteId,
        datos.producto_id,
        datos.cantidad_inicial,
        datos.empleado_receptor_id,
        usuarioId,
        `Recepción de entrega ${datos.folio_entrega} (lote ${datos.numero_lote})`,
        datos.notas,
      ],
    );

    await sincronizarInventarioProducto(db, {
      productoId: datos.producto_id,
      usuarioId,
      delta: datos.cantidad_inicial,
      motivo: `Recepción lote ${datos.numero_lote} · Entrega ${datos.folio_entrega}`,
      actualizarLoteSiVacio: {
        lote: datos.numero_lote,
        caducidad: datos.fecha_caducidad,
        proveedorId: datos.proveedor_id,
      },
    });

    await db.query(
      `INSERT INTO trazabilidad_bitacora (
         entidad, entidad_id, accion, motivo, usuario_id, empleado_id, datos_nuevos
       ) VALUES ('lote', $1, 'creacion', $2, $3, $4, $5::jsonb)`,
      [
        loteId,
        `Recepción de entrega ${datos.folio_entrega} con lote ${datos.numero_lote}`,
        usuarioId,
        datos.empleado_receptor_id,
        JSON.stringify({
          codigo_seguimiento: codigo,
          folio_movimiento: folio,
          movimiento_id: movRows[0].id,
          producto_id: datos.producto_id,
          proveedor_id: datos.proveedor_id,
          numero_lote: datos.numero_lote,
          folio_entrega: datos.folio_entrega,
          cantidad_inicial: datos.cantidad_inicial,
          fecha_recepcion: datos.fecha_recepcion,
          fecha_caducidad: datos.fecha_caducidad,
        }),
      ],
    );

    return { loteId, codigo, folio };
  });
}

export async function actualizarLoteConAuditoria(
  datos: NonNullable<ReturnType<typeof leerEdicionLote>['edicion']>,
  usuarioId: number,
) {
  return transaccion(async (db) => {
    const { rows } = await db.query<Record<string, unknown>>(
      `SELECT id, codigo_seguimiento, proveedor_id, numero_lote, folio_entrega,
              fecha_recepcion, fecha_caducidad, empleado_receptor_id, estado, notas
         FROM lotes_insumo
        WHERE id = $1 FOR UPDATE`,
      [datos.id],
    );
    const anterior = rows[0];
    if (!anterior) throw new Error('El lote seleccionado no existe.');
    if (anterior.estado === 'anulado') {
      throw new Error('Un lote anulado no puede editarse; su registro se conserva solo para consulta histórica.');
    }

    await db.query(
      `UPDATE lotes_insumo
          SET proveedor_id = $1,
              numero_lote = $2,
              folio_entrega = $3,
              fecha_recepcion = $4,
              fecha_caducidad = $5,
              empleado_receptor_id = $6,
              notas = $7,
              actualizado_en = now()
        WHERE id = $8`,
      [
        datos.proveedor_id,
        datos.numero_lote,
        datos.folio_entrega,
        datos.fecha_recepcion,
        datos.fecha_caducidad,
        datos.empleado_receptor_id,
        datos.notas,
        datos.id,
      ],
    );

    await db.query(
      `INSERT INTO trazabilidad_bitacora (
         entidad, entidad_id, accion, motivo, usuario_id, empleado_id, datos_anteriores, datos_nuevos
       ) VALUES ('lote', $1, 'correccion', $2, $3, $4, $5::jsonb, $6::jsonb)`,
      [
        datos.id,
        datos.motivo_correccion,
        usuarioId,
        datos.empleado_receptor_id,
        JSON.stringify({
          proveedor_id: anterior.proveedor_id,
          numero_lote: anterior.numero_lote,
          folio_entrega: anterior.folio_entrega,
          fecha_recepcion: anterior.fecha_recepcion,
          fecha_caducidad: anterior.fecha_caducidad,
          empleado_receptor_id: anterior.empleado_receptor_id,
          notas: anterior.notas,
        }),
        JSON.stringify({
          proveedor_id: datos.proveedor_id,
          numero_lote: datos.numero_lote,
          folio_entrega: datos.folio_entrega,
          fecha_recepcion: datos.fecha_recepcion,
          fecha_caducidad: datos.fecha_caducidad,
          empleado_receptor_id: datos.empleado_receptor_id,
          notas: datos.notas,
        }),
      ],
    );

    return String(anterior.codigo_seguimiento);
  });
}

export async function cambiarEstadoLoteConAuditoria(params: {
  id: number;
  nuevoEstado: 'activo' | 'cuarentena' | 'anulado';
  motivo: string;
  empleadoId: number;
  usuarioId: number;
}) {
  if (params.motivo.trim().length < 5) {
    throw new Error('Debes indicar un motivo (mínimo 5 caracteres) para cambiar el estado o anular un lote.');
  }

  return transaccion(async (db) => {
    const { rows } = await db.query<{
      id: number;
      codigo_seguimiento: string;
      producto_id: number;
      numero_lote: string;
      cantidad_inicial: number;
      cantidad_disponible: number;
      estado: EstadoLote;
    }>(
      `SELECT id, codigo_seguimiento, producto_id, numero_lote, cantidad_inicial, cantidad_disponible, estado
         FROM lotes_insumo
        WHERE id = $1 FOR UPDATE`,
      [params.id],
    );
    const actual = rows[0];
    if (!actual) throw new Error('Lote no encontrado.');
    if (actual.estado === 'anulado') {
      throw new Error('Este lote ya fue anulado y se conserva únicamente como registro histórico.');
    }

    let estadoFinal: EstadoLote = params.nuevoEstado;
    let disponibleFinal = actual.cantidad_disponible;

    if (params.nuevoEstado === 'activo' && actual.cantidad_disponible === 0) {
      estadoFinal = 'agotado';
    }

    if (params.nuevoEstado === 'anulado') {
      disponibleFinal = 0;
      if (actual.cantidad_disponible > 0) {
        const folio = await siguienteFolioMovimiento(db);
        await db.query(
          `INSERT INTO trazabilidad_movimientos (
             folio, lote_id, producto_id, tipo, cantidad, empleado_id, registrado_por, motivo, estado
           ) VALUES ($1, $2, $3, 'anulacion', $4, $5, $6, $7, 'vigente')`,
          [
            folio,
            actual.id,
            actual.producto_id,
            actual.cantidad_disponible,
            params.empleadoId,
            params.usuarioId,
            `Anulación de lote ${actual.codigo_seguimiento}: ${params.motivo.trim()}`,
          ],
        );

        await sincronizarInventarioProducto(db, {
          productoId: actual.producto_id,
          usuarioId: params.usuarioId,
          delta: -actual.cantidad_disponible,
          motivo: `Anulación de lote ${actual.numero_lote}: ${params.motivo.trim()}`,
        });
      }
    }

    await db.query(
      `UPDATE lotes_insumo
          SET estado = $1,
              cantidad_disponible = $2,
              motivo_estado = $3,
              actualizado_en = now()
        WHERE id = $4`,
      [estadoFinal, disponibleFinal, params.motivo.trim(), actual.id],
    );

    await db.query(
      `INSERT INTO trazabilidad_bitacora (
         entidad, entidad_id, accion, motivo, usuario_id, empleado_id, datos_anteriores, datos_nuevos
       ) VALUES ('lote', $1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)`,
      [
        actual.id,
        params.nuevoEstado === 'anulado' ? 'anulacion' : 'cambio_estado',
        params.motivo.trim(),
        params.usuarioId,
        params.empleadoId,
        JSON.stringify({
          codigo_seguimiento: actual.codigo_seguimiento,
          estado: actual.estado,
          cantidad_disponible: actual.cantidad_disponible,
        }),
        JSON.stringify({
          codigo_seguimiento: actual.codigo_seguimiento,
          estado: estadoFinal,
          cantidad_disponible: disponibleFinal,
        }),
      ],
    );

    return { codigo: actual.codigo_seguimiento, estado: estadoFinal };
  });
}

export async function registrarMovimientoTrazabilidad(
  datos: NonNullable<ReturnType<typeof leerNuevoMovimiento>['movimiento']>,
  usuarioId: number,
) {
  return transaccion(async (db) => {
    const { rows: loteRows } = await db.query<{
      id: number;
      codigo_seguimiento: string;
      producto_id: number;
      numero_lote: string;
      cantidad_inicial: number;
      cantidad_disponible: number;
      estado: EstadoLote;
    }>(
      `SELECT id, codigo_seguimiento, producto_id, numero_lote, cantidad_inicial, cantidad_disponible, estado
         FROM lotes_insumo
        WHERE id = $1 FOR UPDATE`,
      [datos.lote_id],
    );

    const lote = loteRows[0];
    if (!lote) throw new Error('El lote seleccionado no existe.');
    if (lote.estado !== 'activo') {
      throw new Error(
        `El lote ${lote.numero_lote} está "${ETIQUETA_ESTADO_LOTE[lote.estado]}" y no admite nuevas salidas.`,
      );
    }
    if (lote.cantidad_disponible < datos.cantidad) {
      throw new Error(
        `Stock insuficiente en el lote ${lote.numero_lote}: solo hay ${lote.cantidad_disponible} unidad(es) disponible(s).`,
      );
    }

    // Si eligió un servicio del catálogo, resolvemos su nombre
    let servicioNombre = datos.servicio_nombre;
    if (datos.servicio_id && !servicioNombre) {
      const { rows: srvRows } = await db.query<{ nombre: string }>('SELECT nombre FROM servicios WHERE id = $1', [
        datos.servicio_id,
      ]);
      servicioNombre = srvRows[0]?.nombre ?? null;
    }

    // Si vinculó una visita y faltan mascota/servicio, los tomamos automáticamente de la visita
    let mascotaFinal = datos.mascota;
    let clienteFinal = datos.cliente_id;
    if (datos.visita_id) {
      const { rows: visRows } = await db.query<{ usuario_id: number; mascota: string; servicio: string }>(
        'SELECT usuario_id, mascota, servicio FROM visitas WHERE id = $1',
        [datos.visita_id],
      );
      if (visRows[0]) {
        if (!mascotaFinal) mascotaFinal = visRows[0].mascota;
        if (!servicioNombre) servicioNombre = visRows[0].servicio;
        if (datos.tipo === 'dispensacion' && !clienteFinal) clienteFinal = visRows[0].usuario_id;
      }
    }

    const folio = await siguienteFolioMovimiento(db);
    const { rows: movRows } = await db.query<{ id: number }>(
      `INSERT INTO trazabilidad_movimientos (
         folio, lote_id, producto_id, tipo, cantidad, cliente_id, visita_id, cita_id, servicio_id,
         mascota, servicio_nombre, empleado_id, registrado_por, motivo, notas, estado
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'vigente')
       RETURNING id`,
      [
        folio,
        lote.id,
        lote.producto_id,
        datos.tipo,
        datos.cantidad,
        clienteFinal,
        datos.visita_id,
        datos.cita_id,
        datos.servicio_id,
        mascotaFinal,
        servicioNombre,
        datos.empleado_id,
        usuarioId,
        datos.motivo,
        datos.notas,
      ],
    );

    const nuevaDisp = lote.cantidad_disponible - datos.cantidad;
    const nuevoEstadoLote: EstadoLote = nuevaDisp === 0 ? 'agotado' : 'activo';

    await db.query(
      'UPDATE lotes_insumo SET cantidad_disponible = $1, estado = $2, actualizado_en = now() WHERE id = $3',
      [nuevaDisp, nuevoEstadoLote, lote.id],
    );

    await sincronizarInventarioProducto(db, {
      productoId: lote.producto_id,
      usuarioId,
      delta: -datos.cantidad,
      motivo: `${ETIQUETA_TIPO_MOV[datos.tipo]} ${folio} (lote ${lote.numero_lote})`,
    });

    await db.query(
      `INSERT INTO trazabilidad_bitacora (
         entidad, entidad_id, accion, motivo, usuario_id, empleado_id, datos_nuevos
       ) VALUES ('movimiento', $1, 'creacion', $2, $3, $4, $5::jsonb)`,
      [
        movRows[0].id,
        datos.motivo.length >= 5 ? datos.motivo : `Registro de ${datos.tipo}: ${datos.motivo}`,
        usuarioId,
        datos.empleado_id,
        JSON.stringify({
          folio,
          tipo: datos.tipo,
          lote_id: lote.id,
          numero_lote: lote.numero_lote,
          cantidad: datos.cantidad,
          cliente_id: clienteFinal,
          mascota: mascotaFinal,
          servicio_nombre: servicioNombre,
        }),
      ],
    );

    return { id: movRows[0].id, folio };
  });
}

export async function editarMovimientoConAuditoria(
  datos: NonNullable<ReturnType<typeof leerEdicionMovimiento>['edicion']>,
  usuarioId: number,
) {
  return transaccion(async (db) => {
    const { rows: movRows } = await db.query<{
      id: number;
      folio: string;
      lote_id: number;
      producto_id: number;
      tipo: TipoMovimientoTrz;
      cantidad: number;
      cliente_id: number | null;
      mascota: string | null;
      servicio_nombre: string | null;
      empleado_id: number;
      motivo: string;
      notas: string | null;
      estado: EstadoMovimientoTrz;
    }>(
      `SELECT id, folio, lote_id, producto_id, tipo, cantidad, cliente_id, mascota,
              servicio_nombre, empleado_id, motivo, notas, estado
         FROM trazabilidad_movimientos
        WHERE id = $1 FOR UPDATE`,
      [datos.id],
    );
    const actual = movRows[0];
    if (!actual) throw new Error('Movimiento no encontrado.');
    if (actual.estado === 'anulado') {
      throw new Error('Un movimiento anulado no puede editarse; se mantiene intacto en el historial.');
    }
    if (actual.tipo === 'anulacion' || actual.tipo === 'entrada') {
      throw new Error('Las entradas iniciales y reversos por anulación no se editan directamente; corrige el lote o registra un ajuste.');
    }
    if (actual.tipo === 'dispensacion' && !datos.cliente_id) {
      throw new Error('Una dispensación debe mantener un cliente asociado.');
    }

    const deltaSalida = datos.cantidad - actual.cantidad; // > 0 significa consume más stock
    if (deltaSalida !== 0) {
      const { rows: loteRows } = await db.query<{
        cantidad_inicial: number;
        cantidad_disponible: number;
        estado: EstadoLote;
        numero_lote: string;
      }>(
        'SELECT cantidad_inicial, cantidad_disponible, estado, numero_lote FROM lotes_insumo WHERE id = $1 FOR UPDATE',
        [actual.lote_id],
      );
      const lote = loteRows[0];
      if (!lote || lote.estado === 'anulado') {
        throw new Error('El lote asociado está anulado y no permite ajustar cantidades.');
      }
      const nuevaDisp = lote.cantidad_disponible - deltaSalida;
      if (nuevaDisp < 0) {
        throw new Error(
          `El lote ${lote.numero_lote} solo tiene ${lote.cantidad_disponible} unidad(es) adicional(es) disponible(s).`,
        );
      }
      if (nuevaDisp > lote.cantidad_inicial) {
        throw new Error('La corrección excede la cantidad inicial recibida del lote.');
      }
      const nuevoEstadoLote: EstadoLote =
        lote.estado === 'cuarentena' ? 'cuarentena' : nuevaDisp === 0 ? 'agotado' : 'activo';

      await db.query(
        'UPDATE lotes_insumo SET cantidad_disponible = $1, estado = $2, actualizado_en = now() WHERE id = $3',
        [nuevaDisp, nuevoEstadoLote, actual.lote_id],
      );

      await sincronizarInventarioProducto(db, {
        productoId: actual.producto_id,
        usuarioId,
        delta: -deltaSalida,
        motivo: `Corrección ${actual.folio}: ${datos.motivo_correccion}`,
      });
    }

    const clienteFinal = actual.tipo === 'dispensacion' ? datos.cliente_id : null;

    await db.query(
      `UPDATE trazabilidad_movimientos
          SET cantidad = $1,
              cliente_id = $2,
              mascota = $3,
              servicio_nombre = $4,
              empleado_id = $5,
              motivo = $6,
              notas = $7,
              estado = 'corregido',
              ultima_correccion_motivo = $8,
              actualizado_en = now()
        WHERE id = $9`,
      [
        datos.cantidad,
        clienteFinal,
        datos.mascota,
        datos.servicio_nombre,
        datos.empleado_id,
        datos.motivo,
        datos.notas,
        datos.motivo_correccion,
        actual.id,
      ],
    );

    await db.query(
      `INSERT INTO trazabilidad_bitacora (
         entidad, entidad_id, accion, motivo, usuario_id, empleado_id, datos_anteriores, datos_nuevos
       ) VALUES ('movimiento', $1, 'correccion', $2, $3, $4, $5::jsonb, $6::jsonb)`,
      [
        actual.id,
        datos.motivo_correccion,
        usuarioId,
        datos.empleado_id,
        JSON.stringify({
          folio: actual.folio,
          cantidad: actual.cantidad,
          cliente_id: actual.cliente_id,
          mascota: actual.mascota,
          servicio_nombre: actual.servicio_nombre,
          empleado_id: actual.empleado_id,
          motivo: actual.motivo,
          notas: actual.notas,
        }),
        JSON.stringify({
          folio: actual.folio,
          cantidad: datos.cantidad,
          cliente_id: clienteFinal,
          mascota: datos.mascota,
          servicio_nombre: datos.servicio_nombre,
          empleado_id: datos.empleado_id,
          motivo: datos.motivo,
          notas: datos.notas,
        }),
      ],
    );

    return actual.folio;
  });
}

export async function anularMovimientoConRastro(params: {
  id: number;
  motivoAnulacion: string;
  empleadoId: number;
  usuarioId: number;
}) {
  const motivoLimpio = params.motivoAnulacion.trim();
  if (motivoLimpio.length < 5) {
    throw new Error('Debes indicar el motivo de la anulación (mínimo 5 caracteres).');
  }

  return transaccion(async (db) => {
    const { rows: movRows } = await db.query<{
      id: number;
      folio: string;
      lote_id: number;
      producto_id: number;
      tipo: TipoMovimientoTrz;
      cantidad: number;
      cliente_id: number | null;
      mascota: string | null;
      servicio_nombre: string | null;
      estado: EstadoMovimientoTrz;
    }>(
      `SELECT id, folio, lote_id, producto_id, tipo, cantidad, cliente_id, mascota, servicio_nombre, estado
         FROM trazabilidad_movimientos
        WHERE id = $1 FOR UPDATE`,
      [params.id],
    );
    const actual = movRows[0];
    if (!actual) throw new Error('Movimiento no encontrado.');
    if (actual.estado === 'anulado') throw new Error('Este movimiento ya fue anulado anteriormente.');
    if (actual.tipo === 'anulacion') throw new Error('Un registro de reverso por anulación no puede volver a anularse.');
    if (actual.tipo === 'entrada') {
      throw new Error('Para anular una recepción de entrada, utiliza la acción "Estado / Anular" en la pestaña de Lotes.');
    }

    const { rows: loteRows } = await db.query<{
      cantidad_inicial: number;
      cantidad_disponible: number;
      estado: EstadoLote;
      numero_lote: string;
    }>(
      'SELECT cantidad_inicial, cantidad_disponible, estado, numero_lote FROM lotes_insumo WHERE id = $1 FOR UPDATE',
      [actual.lote_id],
    );
    const lote = loteRows[0];

    // 1. Marcar el registro original como anulado (jamás se elimina)
    await db.query(
      `UPDATE trazabilidad_movimientos
          SET estado = 'anulado',
              anulado_por = $1,
              anulado_en = now(),
              motivo_anulacion = $2,
              actualizado_en = now()
        WHERE id = $3`,
      [params.usuarioId, motivoLimpio, actual.id],
    );

    // 2. Insertar movimiento compensatorio de reverso ligado al original
    const folioReverso = await siguienteFolioMovimiento(db);
    await db.query(
      `INSERT INTO trazabilidad_movimientos (
         folio, lote_id, producto_id, tipo, cantidad, cliente_id, mascota, servicio_nombre,
         empleado_id, registrado_por, motivo, estado, movimiento_referencia_id
       ) VALUES ($1, $2, $3, 'anulacion', $4, $5, $6, $7, $8, $9, $10, 'vigente', $11)`,
      [
        folioReverso,
        actual.lote_id,
        actual.producto_id,
        actual.cantidad,
        actual.cliente_id,
        actual.mascota,
        actual.servicio_nombre,
        params.empleadoId,
        params.usuarioId,
        `Reverso de ${actual.folio}: ${motivoLimpio}`,
        actual.id,
      ],
    );

    // 3. Devolver stock al lote (si no está anulado) y a productos
    if (lote && lote.estado !== 'anulado') {
      const nuevaDisp = Math.min(lote.cantidad_inicial, lote.cantidad_disponible + actual.cantidad);
      const nuevoEstadoLote: EstadoLote = lote.estado === 'agotado' ? 'activo' : lote.estado;
      await db.query(
        'UPDATE lotes_insumo SET cantidad_disponible = $1, estado = $2, actualizado_en = now() WHERE id = $3',
        [nuevaDisp, nuevoEstadoLote, actual.lote_id],
      );

      await sincronizarInventarioProducto(db, {
        productoId: actual.producto_id,
        usuarioId: params.usuarioId,
        delta: actual.cantidad,
        motivo: `Reverso por anulación ${actual.folio} (${folioReverso})`,
      });
    }

    // 4. Registrar en la bitácora inmutable
    await db.query(
      `INSERT INTO trazabilidad_bitacora (
         entidad, entidad_id, accion, motivo, usuario_id, empleado_id, datos_anteriores, datos_nuevos
       ) VALUES ('movimiento', $1, 'anulacion', $2, $3, $4, $5::jsonb, $6::jsonb)`,
      [
        actual.id,
        motivoLimpio,
        params.usuarioId,
        params.empleadoId,
        JSON.stringify({ folio: actual.folio, estado: actual.estado, cantidad: actual.cantidad }),
        JSON.stringify({ folio: actual.folio, estado: 'anulado', folio_reverso: folioReverso }),
      ],
    );

    return { folioAnulado: actual.folio, folioReverso };
  });
}

// ===== Consultas de lectura y las 2 preguntas clave en segundos =====

const SELECT_LOTES_SQL = `
  SELECT l.id, l.codigo_seguimiento, l.producto_id,
         p.codigo AS producto_codigo, p.nombre AS producto_nombre, p.unidad AS producto_unidad,
         c.nombre AS categoria_nombre,
         l.proveedor_id, pr.nombre AS proveedor_nombre, pr.razon_social AS proveedor_razon_social,
         pr.rfc AS proveedor_rfc, pr.contacto AS proveedor_contacto, pr.telefono AS proveedor_telefono,
         l.numero_lote, l.folio_entrega, l.fecha_recepcion, l.fecha_caducidad,
         l.cantidad_inicial, l.cantidad_disponible,
         l.empleado_receptor_id, er.codigo AS empleado_receptor_codigo,
         er.nombre AS empleado_receptor_nombre, er.puesto AS empleado_receptor_puesto,
         u.nombre AS registrado_por_nombre,
         l.estado, l.notas, l.motivo_estado,
         coalesce(l.fecha_caducidad <= current_date + 60 AND l.fecha_caducidad >= current_date, false) AS caduca_pronto,
         coalesce(l.fecha_caducidad < current_date, false) AS caducado,
         (SELECT count(DISTINCT m.cliente_id)::int
            FROM trazabilidad_movimientos m
           WHERE m.lote_id = l.id AND m.tipo = 'dispensacion' AND m.estado <> 'anulado') AS clientes_afectados,
         l.creado_en, l.actualizado_en
    FROM lotes_insumo l
    JOIN productos p    ON p.id = l.producto_id
    JOIN categorias c   ON c.id = p.categoria_id
    JOIN proveedores pr ON pr.id = l.proveedor_id
    JOIN empleados er   ON er.id = l.empleado_receptor_id
    LEFT JOIN usuarios u ON u.id = l.registrado_por
`;

const SELECT_MOVIMIENTOS_SQL = `
  SELECT m.id, m.folio, m.lote_id, l.codigo_seguimiento, l.numero_lote, l.folio_entrega,
         l.fecha_recepcion, l.fecha_caducidad, l.estado AS lote_estado,
         m.producto_id, p.codigo AS producto_codigo, p.nombre AS producto_nombre, p.unidad AS producto_unidad,
         l.proveedor_id, pr.nombre AS proveedor_nombre, pr.razon_social AS proveedor_razon_social,
         pr.rfc AS proveedor_rfc, pr.contacto AS proveedor_contacto, pr.telefono AS proveedor_telefono,
         er.nombre AS empleado_receptor_nombre, er.codigo AS empleado_receptor_codigo,
         m.tipo, m.cantidad,
         m.cliente_id, cl.nombre AS cliente_nombre, cl.correo AS cliente_correo,
         m.visita_id, m.cita_id, m.servicio_id, m.mascota, m.servicio_nombre,
         m.empleado_id, emp.codigo AS empleado_codigo, emp.nombre AS empleado_nombre,
         emp.puesto AS empleado_puesto, emp.cedula_profesional AS empleado_cedula,
         reg.nombre AS registrado_por_nombre,
         m.motivo, m.notas, m.estado,
         m.movimiento_referencia_id, ref.folio AS movimiento_referencia_folio,
         anu.nombre AS anulado_por_nombre, m.anulado_en, m.motivo_anulacion,
         m.ultima_correccion_motivo, m.fecha, m.actualizado_en
    FROM trazabilidad_movimientos m
    JOIN lotes_insumo l  ON l.id = m.lote_id
    JOIN productos p     ON p.id = m.producto_id
    JOIN proveedores pr  ON pr.id = l.proveedor_id
    JOIN empleados er    ON er.id = l.empleado_receptor_id
    JOIN empleados emp   ON emp.id = m.empleado_id
    LEFT JOIN usuarios cl  ON cl.id = m.cliente_id
    LEFT JOIN usuarios reg ON reg.id = m.registrado_por
    LEFT JOIN usuarios anu ON anu.id = m.anulado_por
    LEFT JOIN trazabilidad_movimientos ref ON ref.id = m.movimiento_referencia_id
`;

export async function listarLotes(filtros: { q?: string; estado?: string; proveedorId?: number } = {}) {
  const q = filtros.q?.trim() ?? '';
  const estado = filtros.estado?.trim() ?? '';
  const proveedorId = filtros.proveedorId ?? 0;

  return consulta<LoteDetallado>(
    `${SELECT_LOTES_SQL}
      WHERE ($1 = '' OR l.numero_lote ILIKE '%' || $1 || '%' OR l.folio_entrega ILIKE '%' || $1 || '%'
             OR l.codigo_seguimiento ILIKE '%' || $1 || '%' OR p.nombre ILIKE '%' || $1 || '%'
             OR p.codigo ILIKE '%' || $1 || '%' OR pr.nombre ILIKE '%' || $1 || '%')
        AND ($2 = '' OR l.estado = $2)
        AND ($3 = 0 OR l.proveedor_id = $3)
      ORDER BY (l.estado = 'cuarentena') DESC, (l.estado = 'activo') DESC,
               l.fecha_caducidad ASC NULLS LAST, l.id DESC`,
    [q, estado, proveedorId],
  );
}

export async function listarMovimientos(filtros: { q?: string; tipo?: string; estado?: string; limit?: number } = {}) {
  const q = filtros.q?.trim() ?? '';
  const tipo = filtros.tipo?.trim() ?? '';
  const estado = filtros.estado?.trim() ?? '';
  const limit = filtros.limit ?? 120;

  return consulta<MovimientoTrazabilidad>(
    `${SELECT_MOVIMIENTOS_SQL}
      WHERE ($1 = '' OR m.folio ILIKE '%' || $1 || '%' OR l.numero_lote ILIKE '%' || $1 || '%'
             OR l.folio_entrega ILIKE '%' || $1 || '%' OR p.nombre ILIKE '%' || $1 || '%'
             OR pr.nombre ILIKE '%' || $1 || '%' OR coalesce(cl.nombre, '') ILIKE '%' || $1 || '%'
             OR coalesce(m.mascota, '') ILIKE '%' || $1 || '%' OR emp.nombre ILIKE '%' || $1 || '%')
        AND ($2 = '' OR m.tipo = $2)
        AND ($3 = '' OR m.estado = $3)
      ORDER BY m.fecha DESC, m.id DESC
      LIMIT $4`,
    [q, tipo, estado, limit],
  );
}

/**
 * Pregunta 1 (Trazabilidad descendente / Recall):
 * ¿Qué clientes se vieron afectados por un lote específico?
 */
export async function consultarAfectadosPorLote(loteId: number, textoLote = '') {
  let lotesEncontrados: LoteDetallado[] = [];

  if (loteId > 0) {
    const uno = await fila<LoteDetallado>(`${SELECT_LOTES_SQL} WHERE l.id = $1`, [loteId]);
    if (uno) lotesEncontrados = [uno];
  } else if (textoLote.trim()) {
    lotesEncontrados = await consulta<LoteDetallado>(
      `${SELECT_LOTES_SQL}
        WHERE lower(l.numero_lote) = lower($1)
           OR l.numero_lote ILIKE '%' || $1 || '%'
           OR l.codigo_seguimiento ILIKE '%' || $1 || '%'
           OR l.folio_entrega ILIKE '%' || $1 || '%'
        ORDER BY (lower(l.numero_lote) = lower($1)) DESC, l.id DESC
        LIMIT 10`,
      [textoLote.trim()],
    );
  }

  if (lotesEncontrados.length === 0) {
    return { lotes: [] as LoteDetallado[], dispensaciones: [] as MovimientoTrazabilidad[] };
  }

  const ids = lotesEncontrados.map((l) => l.id);
  const dispensaciones = await consulta<MovimientoTrazabilidad>(
    `${SELECT_MOVIMIENTOS_SQL}
      WHERE m.lote_id = ANY($1::int[])
        AND m.tipo = 'dispensacion'
      ORDER BY (m.estado <> 'anulado') DESC, m.fecha DESC, m.id DESC`,
    [ids],
  );

  return { lotes: lotesEncontrados, dispensaciones };
}

/**
 * Pregunta 2 (Trazabilidad ascendente / Origen por cliente):
 * ¿De qué proveedor y entrega salió lo que se usó con un cliente puntual?
 */
export async function consultarOrigenPorCliente(clienteId: number, textoCliente = '') {
  let clienteObjetivo: { id: number; nombre: string; correo: string } | undefined;

  if (clienteId > 0) {
    clienteObjetivo = await fila<{ id: number; nombre: string; correo: string }>(
      'SELECT id, nombre, correo FROM usuarios WHERE id = $1',
      [clienteId],
    );
  } else if (textoCliente.trim()) {
    clienteObjetivo = await fila<{ id: number; nombre: string; correo: string }>(
      `SELECT u.id, u.nombre, u.correo
         FROM usuarios u
         JOIN roles r ON r.id = u.rol_id
        WHERE u.nombre ILIKE '%' || $1 || '%' OR u.correo ILIKE '%' || $1 || '%'
        ORDER BY (r.nombre = 'Usuario') DESC, u.nombre ASC
        LIMIT 1`,
      [textoCliente.trim()],
    );
  }

  if (!clienteObjetivo) {
    return { cliente: null, registros: [] as MovimientoTrazabilidad[] };
  }

  const registros = await consulta<MovimientoTrazabilidad>(
    `${SELECT_MOVIMIENTOS_SQL}
      WHERE m.cliente_id = $1
        AND m.tipo = 'dispensacion'
      ORDER BY m.fecha DESC, m.id DESC`,
    [clienteObjetivo.id],
  );

  return { cliente: clienteObjetivo, registros };
}

/**
 * Respaldo exclusivo del rol Cliente (Usuario): solo sus propios servicios e insumos aplicados.
 */
export async function consultarRespaldoClientePropio(usuarioId: number, q = '') {
  const filtro = q.trim();
  return consulta<MovimientoTrazabilidad>(
    `${SELECT_MOVIMIENTOS_SQL}
      WHERE m.cliente_id = $1
        AND m.tipo = 'dispensacion'
        AND ($2 = '' OR p.nombre ILIKE '%' || $2 || '%' OR l.numero_lote ILIKE '%' || $2 || '%'
             OR coalesce(m.mascota, '') ILIKE '%' || $2 || '%'
             OR coalesce(m.servicio_nombre, '') ILIKE '%' || $2 || '%'
             OR pr.nombre ILIKE '%' || $2 || '%')
      ORDER BY m.fecha DESC, m.id DESC`,
    [usuarioId, filtro],
  );
}

export async function listarBitacora(limit = 100) {
  return consulta<EntradaBitacora>(
    `SELECT b.id, b.entidad, b.entidad_id, b.accion, b.motivo,
            u.nombre AS usuario_nombre,
            e.nombre AS empleado_nombre, e.codigo AS empleado_codigo,
            b.datos_anteriores, b.datos_nuevos, b.creado_en
       FROM trazabilidad_bitacora b
       LEFT JOIN usuarios u  ON u.id = b.usuario_id
       LEFT JOIN empleados e ON e.id = b.empleado_id
      ORDER BY b.creado_en DESC, b.id DESC
      LIMIT $1`,
    [limit],
  );
}

export async function catalogosTrazabilidad() {
  const [productos, proveedores, empleados, clientes, servicios, visitasRecientes] = await Promise.all([
    consulta<{ id: number; codigo: string; nombre: string; unidad: string; proveedor_id: number | null; stock: number }>(
      'SELECT id, codigo, nombre, unidad, proveedor_id, stock FROM productos WHERE activo ORDER BY nombre',
    ),
    consulta<{ id: number; nombre: string; rfc: string | null }>('SELECT id, nombre, rfc FROM proveedores ORDER BY nombre'),
    consulta<{ id: number; codigo: string; nombre: string; puesto: string; area: string }>(
      'SELECT id, codigo, nombre, puesto, area FROM empleados WHERE activo ORDER BY codigo ASC',
    ),
    consulta<{ id: number; nombre: string; correo: string; rol: string }>(
      `SELECT u.id, u.nombre, u.correo, r.nombre AS rol
         FROM usuarios u
         JOIN roles r ON r.id = u.rol_id
        WHERE u.activo
        ORDER BY (r.nombre = 'Usuario') DESC, u.nombre ASC`,
    ),
    consulta<{ id: number; codigo: string; nombre: string; categoria: string }>(
      'SELECT id, codigo, nombre, categoria FROM servicios WHERE activo ORDER BY nombre ASC',
    ),
    consulta<{ id: number; usuario_id: number; cliente_nombre: string; mascota: string; servicio: string; fecha: string }>(
      `SELECT v.id, v.usuario_id, u.nombre AS cliente_nombre, v.mascota, v.servicio, v.fecha
         FROM visitas v
         JOIN usuarios u ON u.id = v.usuario_id
        ORDER BY v.fecha DESC, v.id DESC
        LIMIT 40`,
    ),
  ]);

  return { productos, proveedores, empleados, clientes, servicios, visitasRecientes };
}
