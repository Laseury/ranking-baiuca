import { resolveSeason } from '../../src/utils/season.js';
import { col } from './firebase.js';
// Mesma lógica de temporada do site, para bot e site mostrarem os mesmos números.
import { getPlayersForSeason } from '../../src/utils/season.js';

export const OFFICIAL_MIN_GAMES = 10;
export const STARTING_RATING = 1000;

/** Partidas de uma temporada (sem campo `season` = Season 1). */
export function matchesOfSeason(history, season) {
    return history.filter((m) => m.season === season || (!m.season && season === 'Season 1'));
}

/** Ordenação do ranking do site: PDL, depois taxa de vitória. */
export function sortRanking(list) {
    return [...list].sort((a, b) => (b.pontos !== a.pontos ? b.pontos - a.pontos : b.winrate - a.winrate));
}

export async function readPlayers() {
    const snap = await col.players.get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function readHistory(tx) {
    const snap = tx ? await tx.get(col.history) : await col.history.get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.timestamp - a.timestamp);
}

export async function readCurrentSeason() {
    const snap = await col.config.doc('season_settings').get();
    return resolveSeason(snap.data()?.currentSeason);
}

/** Mesma conversão do site para jogadores com os números da temporada. */
export function toSeasonPlayers(players, history, season) {
    return getPlayersForSeason(players, history, season, season).map((p) => ({
        ...p,
        total: p.total || 0,
        vitorias: p.vitorias || 0,
        derrotas: p.derrotas || 0,
        streak: p.streak || [],
    }));
}

// Na Vercel cada requisição pode cair numa instância nova; dentro da mesma
// instância, guarda o estado por alguns segundos (usado pelo autocomplete).
let cache = null;
const CACHE_MS = 15_000;

/** Lê jogadores, histórico e temporada atual do Firestore. */
export async function loadState({ fresh = true } = {}) {
    if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.state;
    const [players, history, currentSeason] = await Promise.all([readPlayers(), readHistory(), readCurrentSeason()]);
    const state = {
        players,
        history,
        currentSeason,
        seasonPlayers: () => toSeasonPlayers(players, history, currentSeason),
        findByDiscordId: (id) => players.find((p) => p.discordId === id),
        findByName: (name) => {
            const key = name.trim().toLowerCase();
            return players.find((p) => p.name.trim().toLowerCase() === key);
        },
    };
    cache = { at: Date.now(), state };
    return state;
}
