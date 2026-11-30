import { ahoraEnMexico, especiesCita, serviciosCita } from './citas';
import { texto, textoONulo } from './forms';

export const SELLOS_POR_TARJETON = 10;

export type CategoriaRecompensa = 'descuento' | 'croquetas' | 'bano';

export interface RecompensaDefinicion {
  readonly hito: 3 | 6 | 10;
  readonly titulo: string;
  readonly corto: string;
  readonly descripcion: string;
  readonly categoria: CategoriaRecompensa;
}

/** Recompensas que se desbloquean al acumular sellos de huellita en cada tarjetón de 10 visitas. */
export const RECOMPENSAS_TARJETON: readonly RecompensaDefinicion[] = [
  {
    hito: 3,
    titulo: '15% de descuento',
    corto: '15% desc.',
    descripcion: '15% de descuento en tu próxima consulta médica o servicio de estética.',
    categoria: 'descuento',
  },
  {
    hito: 6,
    titulo: 'Bolsa de croquetas gratis',
    corto: 'Croquetas',
    descripcion: 'Bolsa de croquetas de 1 kg o paquete de premios saludables para tu mascota.',
    categoria: 'croquetas',
  },
  {
    hito: 10,
    titulo: '¡Baño y estética gratis!',
    corto: 'Baño gratis',
    descripcion: 'Baño completo con corte de uñas y limpieza de oídos sin costo al llenar el tarjetón.',
    categoria: 'bano',
  },
] as const;

export const HITOS_RECOMPENSA = RECOMPENSAS_TARJETON.map((r) => r.hito);

/** Inclinaciones sutiles (en grados) para que cada huella parezca estampada con sello real. */
const ANGULOS_SELLO = [-9, 6, -5, 8, -7, 5, -8, 7, -4, 6] as const;

export interface VisitaDetallada {
  id: number;
  usuario_id: number;
  cliente_nombre: string;
  cliente_correo: string;
  empleado_id: number;
  empleado_nombre: string;
  cita_id: number | null;
  mascota: string;
  especie: string;
  servicio: string;
  notas: string | null;
  fecha: string;
  creado_en: Date;
}

export interface RecompensaCanjeada {
  id: number;
  usuario_id: number;
  empleado_id: number;
  empleado_nombre: string;
  tarjeton_num: number;
  hito: number;
  recompensa: string;
  notas: string | null;
  canjeado_en: Date;
}

export type EstadoRecompensa = 'bloqueada' | 'disponible' | 'canjeada';

export interface RecompensaConEstado {
  tarjetonNum: number;
  definicion: RecompensaDefinicion;
  estado: EstadoRecompensa;
  faltan: number;
  canje?: RecompensaCanjeada;
}

export interface CasillaSello {
  numero: number;
  sellada: boolean;
  visita?: VisitaDetallada;
  recompensa?: RecompensaDefinicion;
  estadoRecompensa?: EstadoRecompensa;
  angulo: number;
}

export interface ResumenTarjeton {
  totalVisitas: number;
  tarjetonActual: number;
  sellosActuales: number;
  tarjetonesCompletos: number;
  porcentaje: number;
  casillas: CasillaSello[];
  recompensasActuales: RecompensaConEstado[];
  recompensasDisponibles: RecompensaConEstado[];
  recompensasPreviasDisponibles: RecompensaConEstado[];
  siguienteMetaTexto: string;
}

export function buscarRecompensaPorHito(hito: number) {
  return RECOMPENSAS_TARJETON.find((r) => r.hito === hito);
}

/** Formatea una fecha 'AAAA-MM-DD' corta para mostrar debajo de cada huellita sellada (ej. '18 nov'). */
export function fechaCortaSello(fecha: string) {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  if (!anio || !mes || !dia) return fecha;
  const d = new Date(Date.UTC(anio, mes - 1, dia, 12, 0, 0));
  return d.toLocaleDateString('es-MX', { timeZone: 'UTC', day: '2-digit', month: 'short' }).replace('.', '');
}

/**
 * Calcula el estado completo del tarjetón de huellitas de un cliente a partir de su
 * historial de visitas y recompensas ya canjeadas.
 */
export function construirResumenTarjeton(
  visitas: VisitaDetallada[],
  canjes: RecompensaCanjeada[],
): ResumenTarjeton {
  // Orden cronológico ascendente para asignar cada visita a su casilla exacta (1..10)
  const cronologicas = [...visitas].sort((a, b) => {
    if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
    return a.id - b.id;
  });

  const totalVisitas = cronologicas.length;
  const tarjetonActual = totalVisitas === 0 ? 1 : Math.ceil(totalVisitas / SELLOS_POR_TARJETON);
  const sellosActuales = totalVisitas === 0 ? 0 : ((totalVisitas - 1) % SELLOS_POR_TARJETON) + 1;
  const tarjetonesCompletos = Math.floor(totalVisitas / SELLOS_POR_TARJETON);
  const porcentaje = Math.round((sellosActuales / SELLOS_POR_TARJETON) * 100);

  const mapaCanjes = new Map<string, RecompensaCanjeada>();
  for (const c of canjes) {
    mapaCanjes.set(`${c.tarjeton_num}-${c.hito}`, c);
  }

  // Evaluamos todos los premios desbloqueados en el tarjetón actual y en tarjetones anteriores
  const recompensasDisponibles: RecompensaConEstado[] = [];
  const recompensasPreviasDisponibles: RecompensaConEstado[] = [];

  for (let t = 1; t <= tarjetonActual; t++) {
    const sellosEnTarjeton = t < tarjetonActual ? SELLOS_POR_TARJETON : sellosActuales;
    for (const def of RECOMPENSAS_TARJETON) {
      if (sellosEnTarjeton >= def.hito) {
        const canje = mapaCanjes.get(`${t}-${def.hito}`);
        if (!canje) {
          const item: RecompensaConEstado = {
            tarjetonNum: t,
            definicion: def,
            estado: 'disponible',
            faltan: 0,
          };
          recompensasDisponibles.push(item);
          if (t < tarjetonActual) recompensasPreviasDisponibles.push(item);
        }
      }
    }
  }

  const recompensasActuales: RecompensaConEstado[] = RECOMPENSAS_TARJETON.map((def) => {
    const canje = mapaCanjes.get(`${tarjetonActual}-${def.hito}`);
    const alcanzada = sellosActuales >= def.hito;
    const estado: EstadoRecompensa = canje ? 'canjeada' : alcanzada ? 'disponible' : 'bloqueada';
    return {
      tarjetonNum: tarjetonActual,
      definicion: def,
      estado,
      faltan: Math.max(0, def.hito - sellosActuales),
      canje,
    };
  });

  const inicioTarjeton = (tarjetonActual - 1) * SELLOS_POR_TARJETON;
  const casillas: CasillaSello[] = Array.from({ length: SELLOS_POR_TARJETON }, (_, i) => {
    const numero = i + 1;
    const visita = cronologicas[inicioTarjeton + i];
    const premio = recompensasActuales.find((r) => r.definicion.hito === numero);
    return {
      numero,
      sellada: Boolean(visita),
      visita,
      recompensa: premio?.definicion,
      estadoRecompensa: premio?.estado,
      angulo: ANGULOS_SELLO[i],
    };
  });

  const proximaBloqueada = recompensasActuales.find((r) => r.estado === 'bloqueada');
  let siguienteMetaTexto: string;
  if (proximaBloqueada) {
    const plural = proximaBloqueada.faltan === 1 ? 'visita' : 'visitas';
    siguienteMetaTexto = `Te faltan ${proximaBloqueada.faltan} ${plural} para desbloquear: ${proximaBloqueada.definicion.titulo}.`;
  } else {
    siguienteMetaTexto = `¡Tarjetón #${tarjetonActual} completado! Tu próxima visita iniciará el Tarjetón #${tarjetonActual + 1}.`;
  }

  return {
    totalVisitas,
    tarjetonActual,
    sellosActuales,
    tarjetonesCompletos,
    porcentaje,
    casillas,
    recompensasActuales,
    recompensasDisponibles,
    recompensasPreviasDisponibles,
    siguienteMetaTexto,
  };
}

/** Calcula cuántas recompensas disponibles (desbloqueadas y sin canjear) tiene un cliente. */
export function contarRecompensasDisponibles(totalVisitas: number, totalCanjeadas: number) {
  if (totalVisitas <= 0) return 0;
  const ciclos = Math.ceil(totalVisitas / SELLOS_POR_TARJETON);
  let desbloqueadas = 0;
  for (let t = 1; t <= ciclos; t++) {
    const sellos = t < ciclos ? SELLOS_POR_TARJETON : ((totalVisitas - 1) % SELLOS_POR_TARJETON) + 1;
    for (const def of RECOMPENSAS_TARJETON) {
      if (sellos >= def.hito) desbloqueadas++;
    }
  }
  return Math.max(0, desbloqueadas - totalCanjeadas);
}

/** Valida los campos de un formulario de nueva visita registrada por un empleado. */
export function leerVisita(datos: FormData) {
  const mascota = texto(datos, 'mascota');
  const especie = texto(datos, 'especie');
  const servicio = texto(datos, 'servicio');
  const notas = textoONulo(datos, 'notas');
  const fecha = texto(datos, 'fecha') || ahoraEnMexico().fecha;

  if (!mascota) return { error: 'El nombre de la mascota es obligatorio.' };
  if (!especiesCita.includes(especie as (typeof especiesCita)[number])) {
    return { error: 'Selecciona una especie válida.' };
  }
  if (!serviciosCita.includes(servicio as (typeof serviciosCita)[number]) && !servicio) {
    return { error: 'Selecciona el servicio realizado.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return { error: 'Selecciona una fecha válida para la visita.' };
  }

  return {
    visita: { mascota, especie, servicio, notas, fecha },
  };
}
