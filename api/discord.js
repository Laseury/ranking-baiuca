import { waitUntil } from '@vercel/functions';
import { env } from '../server/discord/env.js';
import { route } from '../server/discord/handler.js';
import { isValidSignature } from '../server/discord/verify.js';

// Endpoint de interações do bot do Discord (Developer Portal > General
// Information > Interactions Endpoint URL = https://<site>/api/discord).
// O Discord manda cada comando, botão e autocomplete para cá por HTTP, então o
// bot não precisa de um servidor ligado o tempo todo.

export async function POST(request) {
    const body = await request.text();
    const ok = isValidSignature(
        body,
        request.headers.get('x-signature-ed25519'),
        request.headers.get('x-signature-timestamp'),
        env.publicKey,
    );
    if (!ok) return new Response('assinatura inválida', { status: 401 });

    const { response, work } = await route(JSON.parse(body));
    // Responde na hora e continua o trabalho depois da resposta.
    if (work) waitUntil(work);
    return Response.json(response);
}
