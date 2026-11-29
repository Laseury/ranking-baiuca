import { auth } from '../firebase';

/**
 * Pede para o bot atualizar a mensagem de ranking no Discord depois que o site
 * registra ou exclui uma partida. Falhas não atrapalham o site.
 */
export async function syncDiscordRanking() {
    try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        await fetch('/api/ranking-refresh', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
        });
    } catch (error) {
        console.warn('Não foi possível atualizar o ranking no Discord:', error);
    }
}
