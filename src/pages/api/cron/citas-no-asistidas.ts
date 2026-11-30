import type { APIRoute } from 'astro';
import { CRON_SECRET } from 'astro:env/server';
import { puede, usuarioDeSesion } from '../../../lib/auth';
import { ahoraEnMexico, marcarCitasNoAsistidas } from '../../../lib/citas';

export const prerender = false;

async function autorizarCron(request: Request) {
  // 1. Vercel Cron envía Authorization: Bearer <CRON_SECRET> cuando CRON_SECRET está configurado
  if (CRON_SECRET) {
    const authHeader = request.headers.get('authorization');
    if (authHeader === `Bearer ${CRON_SECRET}`) return true;
  } else if (request.headers.get('x-vercel-cron') === '1' || import.meta.env.DEV) {
    return true;
  }

  // 2. También permite que un administrador con sesión activa lo ejecute manualmente
  const usuario = await usuarioDeSesion(request.headers);
  return puede(usuario, 'citas.administrar') || puede(usuario, 'visitas.gestionar');
}

async function ejecutar(request: Request) {
  if (!(await autorizarCron(request))) {
    return new Response(JSON.stringify({ ok: false, error: 'No autorizado.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  const { fecha, hora } = ahoraEnMexico();
  const actualizadas = await marcarCitasNoAsistidas(fecha);

  return new Response(
    JSON.stringify({
      ok: true,
      ejecutadoEnMexico: `${fecha} ${hora}`,
      fechaCorte: fecha,
      totalMarcadas: actualizadas.length,
      citas: actualizadas,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    },
  );
}

export const GET: APIRoute = ({ request }) => ejecutar(request);
export const POST: APIRoute = ({ request }) => ejecutar(request);
