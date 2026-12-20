import { getAuth } from 'firebase-admin/auth';
import { app } from '../server/discord/firebase.js';
import { updateAllRankings } from '../server/discord/ranking.js';

// Chamado pelo site depois de registrar ou excluir uma partida, para a mensagem
// de ranking no Discord acompanhar. Exige o token de login do Firebase do site.

export async function POST(request) {
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    try {
        await getAuth(app).verifyIdToken(token);
    } catch {
        return new Response('não autorizado', { status: 401 });
    }
    await updateAllRankings();
    return Response.json({ ok: true });
}
