// Marca como 'no_asistio' las citas programadas hasta hoy (hora de México) que no fueron confirmadas.
// Uso manual o desde crontab local (ej. `0 19 * * *` hora de México):
//   pnpm cron:citas   (o: node --env-file-if-exists=.env scripts/cron-citas-no-asistidas.mjs)
import pg from 'pg';

if (!process.env.DATABASE_URL) {
  console.error('Falta DATABASE_URL (cópiala en .env, ver .env.example).');
  process.exit(1);
}

const fechaHoyMexico = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
await cliente.connect();

try {
  const { rows } = await cliente.query(
    `UPDATE citas
        SET estado = 'no_asistio'
      WHERE estado = 'programada'
        AND fecha <= $1
    RETURNING id, mascota, fecha, hora`,
    [fechaHoyMexico],
  );
  console.log(`[cron 19:00 MX] Corte ${fechaHoyMexico}: ${rows.length} cita(s) marcadas como "no_asistio".`);
  for (const r of rows) {
    console.log(`  - PK-${String(r.id).padStart(4, '0')} · ${r.mascota} (${r.fecha} ${r.hora})`);
  }
} finally {
  await cliente.end();
}
