import type { ImageMetadata } from 'astro';
import fotoAngelG from '../assets/img/img/AngelG.webp';
import fotoAngelIsmael from '../assets/img/img/AngelIsmael.webp';
import fotoAzenet from '../assets/img/img/Azenet.webp';
import fotoEder from '../assets/img/img/Eder.webp';
import fotoEduardo from '../assets/img/img/Eduardo.webp';
import fotoEnrique from '../assets/img/img/Enrique.webp';
import fotoEros from '../assets/img/img/Eros.webp';
import fotoJuan from '../assets/img/img/Juan.webp';
import fotoLuis from '../assets/img/img/Luis.webp';
import fotoMarcus from '../assets/img/img/Marcus.webp';
import fotoMariaF from '../assets/img/img/MariaF.webp';
import fotoNico from '../assets/img/img/Nico.webp';
import fotoRoman from '../assets/img/img/Roman.webp';
import { texto, textoONulo } from './forms';

export const AREAS_EMPLEADO = [
  'Dirección',
  'Administración',
  'Cirugía',
  'Medicina general',
  'Estética',
  'Recepción',
] as const;

export const TURNOS_EMPLEADO = ['Completo', 'Matutino', 'Vespertino', 'Mixto', 'Nocturno'] as const;

/** Relación entre la clave guardada en la BD (`foto_clave`) y la foto optimizada del equipo. */
export const FOTOS_EMPLEADOS: Record<string, ImageMetadata> = {
  MariaF: fotoMariaF,
  AngelG: fotoAngelG,
  AngelIsmael: fotoAngelIsmael,
  Juan: fotoJuan,
  Marcus: fotoMarcus,
  Luis: fotoLuis,
  Azenet: fotoAzenet,
  Eros: fotoEros,
  Eder: fotoEder,
  Roman: fotoRoman,
  Eduardo: fotoEduardo,
  Enrique: fotoEnrique,
  Nico: fotoNico,
};

export interface Empleado {
  id: number;
  codigo: string;
  nombre: string;
  puesto: string;
  area: string;
  telefono: string | null;
  correo: string | null;
  turno: string;
  horario: string | null;
  fecha_ingreso: string | null;
  salario: number | null;
  rfc: string | null;
  nss: string | null;
  cedula_profesional: string | null;
  direccion: string | null;
  contacto_emergencia: string | null;
  foto_clave: string | null;
  notas: string | null;
  activo: boolean;
  creado_en: Date;
  actualizado_en: Date;
}

export function fotoEmpleado(clave: string | null | undefined): ImageMetadata | undefined {
  if (!clave) return undefined;
  return FOTOS_EMPLEADOS[clave];
}

export function inicialesEmpleado(nombre: string) {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return 'PK';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

export function calcularAntiguedad(fechaIngreso: string | null) {
  if (!fechaIngreso) return '—';
  const [anio, mes, dia] = fechaIngreso.split('-').map(Number);
  if (!anio || !mes || !dia) return '—';
  const inicio = new Date(Date.UTC(anio, mes - 1, dia));
  const hoy = new Date();
  let meses = (hoy.getUTCFullYear() - inicio.getUTCFullYear()) * 12 + (hoy.getUTCMonth() - inicio.getUTCMonth());
  if (hoy.getUTCDate() < inicio.getUTCDate()) meses--;
  if (meses < 0) return 'Próximo ingreso';
  const anios = Math.floor(meses / 12);
  const restoMeses = meses % 12;
  if (anios === 0 && restoMeses === 0) return 'Menos de 1 mes';
  if (anios === 0) return `${restoMeses} ${restoMeses === 1 ? 'mes' : 'meses'}`;
  if (restoMeses === 0) return `${anios} ${anios === 1 ? 'año' : 'años'}`;
  return `${anios} ${anios === 1 ? 'año' : 'años'} y ${restoMeses} ${restoMeses === 1 ? 'mes' : 'meses'}`;
}

export function leerEmpleado(datos: FormData) {
  const codigo = texto(datos, 'codigo').toUpperCase();
  const nombre = texto(datos, 'nombre');
  const puesto = texto(datos, 'puesto');
  const area = texto(datos, 'area');
  const telefono = textoONulo(datos, 'telefono');
  const correo = textoONulo(datos, 'correo')?.toLowerCase() ?? null;
  const turno = texto(datos, 'turno') || 'Completo';
  const horario = textoONulo(datos, 'horario');
  const fecha_ingreso = textoONulo(datos, 'fecha_ingreso');
  const salarioTexto = texto(datos, 'salario');
  const salario = salarioTexto === '' ? null : Number(salarioTexto);
  const rfc = textoONulo(datos, 'rfc')?.toUpperCase() ?? null;
  const nss = textoONulo(datos, 'nss');
  const cedula_profesional = textoONulo(datos, 'cedula_profesional');
  const direccion = textoONulo(datos, 'direccion');
  const contacto_emergencia = textoONulo(datos, 'contacto_emergencia');
  const notas = textoONulo(datos, 'notas');

  if (!codigo) return { error: 'El número o código de empleado es obligatorio (ej. EMP-015).' };
  if (!nombre) return { error: 'El nombre completo del trabajador es obligatorio.' };
  if (!puesto) return { error: 'El puesto del trabajador es obligatorio.' };
  if (!area) return { error: 'Selecciona el área o departamento.' };
  if (fecha_ingreso && !/^\d{4}-\d{2}-\d{2}$/.test(fecha_ingreso)) {
    return { error: 'La fecha de ingreso no tiene un formato válido.' };
  }
  if (salario !== null && (!Number.isFinite(salario) || salario < 0)) {
    return { error: 'El salario debe ser un número mayor o igual a 0.' };
  }

  return {
    empleado: {
      codigo,
      nombre,
      puesto,
      area,
      telefono,
      correo,
      turno,
      horario,
      fecha_ingreso,
      salario,
      rfc,
      nss,
      cedula_profesional,
      direccion,
      contacto_emergencia,
      notas,
    },
  };
}
