import { resolveSeason } from '../../src/utils/season.js';
import { col, db } from './firebase.js';
import { readHistory, toSeasonPlayers } from './data.js';
import { balancedDraft, randomDraft } from './draft.js';
import { ACTIVE_RULE, average, ruleById, winChance } from './scoring.js';

/** Nome gravado em `history.createdBy` (o site grava o login de quem registrou). */
export const HISTORY_AUTHOR = 'bot-discord';

export const majority = (playerCount) => Math.floor(playerCount / 2) + 1;

export function countVotes(match) {
    const votes = { red: 0, blue: 0, cancel: 0 };
    for (const v of Object.values(match.votes || {})) votes[v]++;
    return votes;
}

const matchRef = (id) => col.botMatches.doc(String(id));

/** Próximo número de partida (#1, #2, ...), via contador em transação. */
async function nextMatchId() {
    const ref = col.botConfig.doc('counters');
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const next = (snap.data()?.lastMatchId ?? 0) + 1;
        tx.set(ref, { lastMatchId: next }, { merge: true });
        return next;
    });
}

const isRealDiscordId = (id) => id && !id.startsWith('unlinked_');

/**
 * Sorteia os times com o PDL da temporada, grava a partida e devolve ela.
 * entries: [{ player: jogadorDaTemporada, discordId }]
 */
export async function createMatch(guildId, mode, season, entries, createdBy) {
    const pool = entries.map((e) => ({ id: e.player.id, mmr: e.player.rating, entry: e }));
    const { red, blue } = mode === 'balanced' ? balancedDraft(pool) : randomDraft(pool);
    const redChance = winChance(average(red.map((p) => p.mmr)), average(blue.map((p) => p.mmr)));

    const toPlayer = (p, team) => ({
        playerId: p.id,
        name: p.entry.player.name,
        discordId: p.entry.discordId,
        team,
        ratingBefore: p.mmr,
        change: null,
    });

    const participantIds = entries.map(e => e.discordId).filter(isRealDiscordId);
    const voters = new Set([...participantIds, createdBy].filter(isRealDiscordId));
    const preview = voters.size < majority(entries.length);
    const id = preview ? null : await nextMatchId();
    const match = {
        id,
        guildId,
        mode,
        season,
        rule: ACTIVE_RULE.id,
        teamRedChance: redChance,
        status: preview ? 'preview' : 'pending',
        winner: null,
        points: null,
        players: [...red.map((p) => toPlayer(p, 'red')), ...blue.map((p) => toPlayer(p, 'blue'))],
        // Só IDs reais do Discord (jogadores sem vínculo não votam).
        participantIds,
        votes: {},
        channelId: null,
        messageId: null,
        createdBy,
        createdAt: Date.now(),
        finishedAt: null,
    };
    if (!preview) await matchRef(id).set(match);
    return match;
}

export async function setMatchMessage(matchId, channelId, messageId) {
    await matchRef(matchId).update({ channelId, messageId });
}

export async function getMatch(matchId) {
    const snap = await matchRef(matchId).get();
    return snap.exists ? snap.data() : null;
}

/** Última partida pendente do servidor (opcionalmente, uma em que o usuário joga). */
export async function findLatestPendingMatch(guildId, discordId) {
    const snap = await col.botMatches.where('status', '==', 'pending').get();
    const ids = snap.docs
        .map((d) => d.data())
        .filter((m) => m.guildId === guildId && (!discordId || m.participantIds.includes(discordId)))
        .map((m) => m.id)
        .sort((a, b) => b - a);
    return ids[0] ?? null;
}

function brDate(now) {
    const opts = { timeZone: 'America/Sao_Paulo' };
    return `${now.toLocaleDateString('pt-BR', opts)} ${now.toLocaleTimeString('pt-BR', opts)}`;
}

/**
 * Aplica o resultado do mesmo jeito que o site (handleMatchResult): vencedores
 * +P, perdedores −P (piso 0), total/vitórias/derrotas/streak e uma entrada em
 * `history` com a variação real de cada jogador (usada para desfazer).
 * Chamada dentro da transação, depois de todas as leituras.
 */
function applyResult(tx, match, winner, seasonPlayers) {
    const rule = ruleById(match.rule);
    const winnerChance = winner === 'red' ? match.teamRedChance : 1 - match.teamRedChance;
    const P = rule.points(winnerChance);
    const now = new Date();
    const winners = [];
    const losers = [];
    const changes = {};

    const players = match.players.map((mp) => {
        const sp = seasonPlayers.get(mp.playerId);
        const won = mp.team === winner;
        const streak = [...sp.streak, won ? 'W' : 'L'].slice(-5);
        const ref = col.players.doc(mp.playerId);
        let change;
        if (won) {
            change = P;
            winners.push(sp.name);
            tx.update(ref, { total: sp.total + 1, vitorias: sp.vitorias + 1, derrotas: sp.derrotas, rating: sp.rating + P, streak });
        } else {
            const newRating = Math.max(0, sp.rating - P);
            change = newRating - sp.rating;
            losers.push(sp.name);
            tx.update(ref, { total: sp.total + 1, vitorias: sp.vitorias, derrotas: sp.derrotas + 1, rating: newRating, streak });
        }
        changes[sp.name] = change;
        return { ...mp, name: sp.name, change };
    });

    tx.create(col.history.doc(), {
        date: brDate(now),
        timestamp: now.getTime(),
        winners,
        losers,
        pontosGanhos: P,
        pontosPerdidos: P,
        season: match.season,
        createdBy: HISTORY_AUTHOR,
        botMatchId: match.id,
        changes,
    });

    tx.update(matchRef(match.id), {
        status: 'finished',
        winner,
        points: P,
        players,
        votes: match.votes,
        season: match.season,
        finishedAt: now.getTime(),
    });
}

/**
 * Registra (ou troca) o voto. Se algum lado atingir a maioria, fecha a partida
 * na mesma transação.
 */
export async function castVote(matchId, discordId, vote) {
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(matchRef(matchId));
        if (!snap.exists) return { kind: 'not_found' };
        const match = snap.data();
        // Partida fechada não aceita votos. Sem isso, numa 5v5 (maioria 6) os votos
        // 7 a 10 também atingiam a maioria e aplicavam o resultado de novo.
        if (match.status !== 'pending') return { kind: 'closed', status: match.status };
        if (!match.participantIds.includes(discordId) && match.createdBy !== discordId) {
            return { kind: 'not_player' };
        }

        const updated = { ...match, votes: { ...match.votes, [discordId]: vote } };
        const counts = countVotes(updated);
        const needed = majority(match.players.length);
        const winner = counts.red >= needed ? 'red' : counts.blue >= needed ? 'blue' : null;

        if (winner) {
            const configSnap = await tx.get(col.config.doc('season_settings'));
            const currentSeason = resolveSeason(configSnap.data()?.currentSeason);
            if (match.season && match.season !== currentSeason) return { kind: 'old_season' };
            const playerSnaps = await tx.getAll(...match.players.map((p) => col.players.doc(p.playerId)));
            const players = playerSnaps.filter((s) => s.exists).map((s) => ({ id: s.id, ...s.data() }));
            if (players.length !== match.players.length ||
                new Set(players.map(p => p.name)).size !== players.length) {
                return { kind: 'invalid_roster' };
            }
            const history = await readHistory(tx);
            const season = toSeasonPlayers(players, history, currentSeason);

            applyResult(tx, { ...updated, season: currentSeason }, winner, new Map(season.map((p) => [p.id, p])));
            return { kind: 'recorded', closedAs: 'finished' };
        }

        if (counts.cancel >= needed) {
            tx.update(matchRef(matchId), { votes: updated.votes, status: 'cancelled', finishedAt: Date.now() });
            return { kind: 'recorded', closedAs: 'cancelled' };
        }

        tx.update(matchRef(matchId), { [`votes.${discordId}`]: vote });
        return { kind: 'recorded', closedAs: 'pending' };
    });
}

/** Cancelamento direto (administradores). Não altera PDL. */
export async function forceCancel(matchId) {
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(matchRef(matchId));
        if (!snap.exists || snap.data().status !== 'pending') return false;
        tx.update(matchRef(matchId), { status: 'cancelled', finishedAt: Date.now() });
        return true;
    });
}

/** Mensagem privada para cada resultado de voto. */
export function describeOutcome(outcome, vote) {
    switch (outcome.kind) {
        case 'invalid_roster':
            return 'Há jogadores ausentes ou duplicados. Cancele e refaça o sorteio. Nenhum ponto foi aplicado.';
        case 'old_season':
            return 'Partida de outra temporada. Cancele e crie uma nova partida.';
        case 'not_found':
            return 'Partida não encontrada.';
        case 'closed':
            return outcome.status === 'cancelled' ? 'Essa partida já foi cancelada.' : 'Essa partida já foi finalizada.';
        case 'not_player':
            return 'Só os jogadores desta partida podem votar.';
        default:
            if (outcome.closedAs === 'finished') return 'Voto registrado. Partida finalizada e enviada ao ranking!';
            if (outcome.closedAs === 'cancelled') return 'Voto registrado. Partida cancelada.';
            return vote === 'cancel'
                ? 'Voto para cancelar registrado.'
                : `Voto registrado: **${vote === 'red' ? 'Vermelho' : 'Azul'}** venceu.`;
    }
}
