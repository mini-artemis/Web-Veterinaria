-- Agrega el estado 'no_asistio' a citas para marcar automáticamente a las 7:00 p. m. las citas sin asistencia.

ALTER TABLE citas DROP CONSTRAINT IF EXISTS citas_estado_check;
ALTER TABLE citas
  ADD CONSTRAINT citas_estado_check CHECK (estado IN ('programada', 'completada', 'no_asistio', 'cancelada'));
