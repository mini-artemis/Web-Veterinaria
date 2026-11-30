import { texto } from './forms';

export const CATEGORIAS_SERVICIO = [
  'Consultas y Prevención',
  'Especialidades y Urgencias',
  'Cirugía y Hospitalización',
  'Diagnóstico y Laboratorio',
  'Estética e Higiene',
  'Otro',
] as const;

export const ICONOS_SERVICIO = [
  '🩺', '💉', '🐱', '🐶', '🛡️', '🚨', '👨‍⚕️', '🔬', '🧪', '🩻', '🖥️', '❤️', '🛏️', '🛁', '✂️', '🦷', '📋',
] as const;

export interface Servicio {
  id: number;
  codigo: string;
  nombre: string;
  categoria: string;
  icono: string;
  descripcion: string;
  especies: string;
  duracion_min: number;
  precio: number;
  activo: boolean;
  creado_en: Date;
  actualizado_en: Date;
}

export function formatearDuracion(minutos: number) {
  if (minutos >= 1440 && minutos % 1440 === 0) {
    const dias = minutos / 1440;
    return `${dias} ${dias === 1 ? 'día (24 h)' : 'días'}`;
  }
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

export function leerServicio(datos: FormData) {
  const codigo = texto(datos, 'codigo').toUpperCase();
  const nombre = texto(datos, 'nombre');
  const categoria = texto(datos, 'categoria');
  const icono = texto(datos, 'icono') || '🩺';
  const descripcion = texto(datos, 'descripcion');
  const especies = texto(datos, 'especies') || 'Perros y gatos';
  const precio = Number(texto(datos, 'precio'));
  const duracion_min = Number(texto(datos, 'duracion_min'));

  if (!codigo) return { error: 'El código del servicio es obligatorio (ej. SRV-025).' };
  if (!nombre) return { error: 'El nombre del servicio es obligatorio.' };
  if (!categoria) return { error: 'Selecciona una categoría.' };
  if (!descripcion) return { error: 'La descripción del servicio es obligatoria.' };
  if (!Number.isFinite(precio) || precio < 0) return { error: 'El precio debe ser un número mayor o igual a 0.' };
  if (!Number.isInteger(duracion_min) || duracion_min <= 0) {
    return { error: 'La duración debe ser un número entero de minutos mayor a 0.' };
  }

  return {
    servicio: { codigo, nombre, categoria, icono, descripcion, especies, precio, duracion_min },
  };
}
