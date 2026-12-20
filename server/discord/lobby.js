import { hasPerm, PERMS } from './api.js';
import { col, db } from './firebase.js';
import { loadState } from './data.js';
import { createMatch, setMatchMessage } from './match.js';
import { BUTTON, buildMatchMessage } from './matchMessage.js';

/** Mesmos limites do site: entre 6 e 10 jogadores, número par. */
export const MIN_PLAYERS = 6;
export const MAX_PLAYERS = 10;

const isValidCount = (n) => n >= MIN_PLAYERS && n <= MAX_PLAYERS && n % 2 === 0;

// Na Vercel não existe memória entre requisições: o lobby de cada servidor fica
// em bot_lobbies/{guildId} = { messageId, channelId, hostId, entries: [{ playerId, discordId }] }.
const lobbyRef = (guildId) => col.botLobbies.doc(guildId);

/** Junta os dados da temporada a cada entrada do lobby. */
function withPlayers(lobby, state) {
    const byId = new Map(state.seasonPlayers().map((p) => [p.id, p]));
    return lobby.entries
        .map((e) => ({ player: byId.get(e.playerId), discordId: e.discordId }))
        .filter((e) => e.player);
}

export function buildLobbyMessage(lobby, state) {
    const entries = withPlayers(lobby, state);
    const count = entries.length;
    const ready = isValidCount(count);

    const lines = count
        ? entries.map((e, idx) => {
            const who = !e.discordId.startsWith('unlinked_') ? `<@${e.discordId}>` : `**${e.player.name}**`;
            return `**${idx + 1}.** ${e.player.elo.icon} ${who} (${e.player.name} · **${e.player.rating} PDL**)`;
        })
        : ['*Nenhum jogador na fila ainda.*'];

    const status = ready
        ? `✅ **Pronto para sortear!** (${count} jogadores - número par)`
        : count < MIN_PLAYERS
            ? `⏳ Aguardando mais jogadores (mínimo ${MIN_PLAYERS}, faltam ${MIN_PLAYERS - count})...`
            : count % 2 !== 0
                ? `⚠️ Número ímpar (${count}). É necessário número par (6, 8 ou 10) para sortear.`
                : `⚠️ Limite máximo atingido (${MAX_PLAYERS} jogadores).`;

    const button = (id, label, emoji, style, disabled = false) => ({
        type: 2, custom_id: `lobby:${id}`, label, emoji: { name: emoji }, style, disabled,
    });

    return {
        content: '',
        embeds: [{
            color: ready ? 0x2ecc71 : 0xc89b3c,
            title: '🎮 Lobby de Esquentação',
            description:
                `Fila aberta por <@${lobby.hostId}> para a partida da **${state.currentSeason}**.\n\n` +
                `**Jogadores na Fila (${count}/${MAX_PLAYERS}):**\n${lines.join('\n')}\n\n${status}`,
            footer: { text: 'Clique em "Entrar" ou use o menu abaixo para selecionar jogadores do servidor.' },
        }],
        components: [
            {
                type: 1,
                components: [
                    button('join', 'Entrar', '🟢', BUTTON.Success),
                    button('leave', 'Sair', '🔴', BUTTON.Secondary),
                    button('balanced', 'Equilibrar Times', '⚖️', BUTTON.Primary, !ready),
                    button('random', 'Sorteio Puro', '🎲', BUTTON.Primary, !ready),
                    button('clear', 'Fechar Lobby', '🗑️', BUTTON.Danger),
                ],
            },
            {
                type: 1,
                components: [{
                    type: 5, // seletor de usuários
                    custom_id: 'lobby:select_users',
                    placeholder: 'Ou selecione membros do servidor para a fila...',
                    min_values: 1,
                    max_values: MAX_PLAYERS,
                }],
            },
        ],
        allowed_mentions: { parse: [] },
    };
}

/** /lobby */
export async function openLobby(ctx) {
    const state = await loadState();
    const ref = lobbyRef(ctx.guildId);
    const existing = await ref.get();
    if (existing.exists) {
        await ctx.fail(`Já existe um lobby ativo neste servidor em <#${existing.data().channelId}>. Termine ou feche-o primeiro.`);
        return;
    }

    const lobby = { messageId: null, channelId: ctx.channelId, hostId: ctx.userId, entries: [] };
    const author = state.findByDiscordId(ctx.userId);
    if (author) lobby.entries.push({ playerId: author.id, discordId: ctx.userId });

    try {
        await ref.create(lobby); // falha se outro /lobby tiver sido criado no mesmo instante
    } catch {
        await ctx.fail('Já existe um lobby ativo neste servidor. Termine ou feche-o primeiro.');
        return;
    }
    const message = await ctx.send(buildLobbyMessage(lobby, state));
    await ref.update({ messageId: message.id });
}

/**
 * Altera o lobby numa transação. `change(lobby)` devolve { error } ou o lobby novo
 * (ou null para apagá-lo). Recusa cliques em mensagens de lobbies já encerrados.
 */
async function mutateLobby(ctx, change) {
    const ref = lobbyRef(ctx.guildId);
    return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const lobby = snap.exists ? snap.data() : null;
        if (!lobby || lobby.messageId !== ctx.interaction.message?.id) return { error: 'Este lobby já foi encerrado.' };
        const result = change(lobby);
        if (result.error) return result;
        if (result.lobby === null) tx.delete(ref);
        else tx.set(ref, result.lobby);
        return { lobby: result.lobby, before: lobby };
    });
}

/** Botões do lobby (lobby:join, lobby:leave, lobby:clear, lobby:balanced, lobby:random). */
export async function handleLobbyButton(ctx, action) {
    const state = await loadState();

    if (action === 'clear') {
        const isAdmin = hasPerm(ctx.interaction, PERMS.ManageGuild);
        const res = await mutateLobby(ctx, (lobby) =>
            ctx.userId !== lobby.hostId && !isAdmin
                ? { error: 'Apenas quem abriu o lobby ou administradores podem fechar.' }
                : { lobby: null },
        );
        if (res.error) return ctx.fail(res.error);
        await ctx.send({ content: '🗑️ Lobby de esquentação encerrado.', embeds: [], components: [] });
        return;
    }

    if (action === 'join') {
        const player = state.findByDiscordId(ctx.userId);
        if (!player) {
            return ctx.fail('Você não está vinculado a um jogador do ranking.\nUse `/mevincular jogador:SeuNome` para se vincular!');
        }
        const res = await mutateLobby(ctx, (lobby) => {
            if (lobby.entries.some((e) => e.discordId === ctx.userId || e.playerId === player.id)) {
                return { error: 'Você já está no lobby!' };
            }
            if (lobby.entries.length >= MAX_PLAYERS) return { error: `O lobby já está lotado (${MAX_PLAYERS} jogadores)!` };
            return { lobby: { ...lobby, entries: [...lobby.entries, { playerId: player.id, discordId: ctx.userId }] } };
        });
        if (res.error) return ctx.fail(res.error);
        await ctx.send(buildLobbyMessage(res.lobby, state));
        return;
    }

    if (action === 'leave') {
        const res = await mutateLobby(ctx, (lobby) => {
            if (!lobby.entries.some((e) => e.discordId === ctx.userId)) return { error: 'Você não está no lobby.' };
            return { lobby: { ...lobby, entries: lobby.entries.filter((e) => e.discordId !== ctx.userId) } };
        });
        if (res.error) return ctx.fail(res.error);
        await ctx.send(buildLobbyMessage(res.lobby, state));
        return;
    }

    if (action === 'balanced' || action === 'random') {
        const res = await mutateLobby(ctx, (lobby) => {
            const entries = withPlayers(lobby, state);
            if (entries.length !== lobby.entries.length ||
                new Set(entries.map(e => e.player.name)).size !== entries.length ||
                new Set(entries.map(e => e.discordId)).size !== entries.length ||
                entries.some(e => !e.discordId || e.discordId.startsWith('unlinked_'))) {
                return { error: 'Há jogadores ausentes ou repetidos. Confira o lobby antes de sortear.' };
            }
            return isValidCount(entries.length)
                ? { lobby: null }
                : { error: `Número inválido de jogadores para sortear (${entries.length}). É necessário 6, 8 ou 10.` };
        });
        if (res.error) return ctx.fail(res.error);

        const entries = withPlayers(res.before, state);
        const match = await createMatch(ctx.guildId, action, state.currentSeason, entries, ctx.userId);
        const sent = await ctx.followUp(buildMatchMessage(match), { visible: true });
        await setMatchMessage(match.id, sent.channel_id, sent.id);
        await ctx.send({ content: `✅ Partida **#${match.id}** sorteada com sucesso! Veja abaixo:`, embeds: [], components: [] });
    }
}

/** Menu de seleção de membros do lobby. */
export async function handleLobbyUserSelect(ctx) {
    const state = await loadState();
    const selected = ctx.interaction.data.values ?? [];
    const unlinked = [];

    const res = await mutateLobby(ctx, (lobby) => {
        const entries = [...lobby.entries];
        for (const id of selected) {
            if (entries.length >= MAX_PLAYERS) break;
            if (entries.some((e) => e.discordId === id)) continue;
            const player = state.findByDiscordId(id);
            if (player && !entries.some((e) => e.playerId === player.id)) entries.push({ playerId: player.id, discordId: id });
            else if (!player) unlinked.push(`<@${id}>`);
        }
        return { lobby: { ...lobby, entries } };
    });
    if (res.error) return ctx.fail(res.error);

    await ctx.send(buildLobbyMessage(res.lobby, state));
    if (unlinked.length) {
        await ctx.followUp(
            `Atenção: estes membros não têm jogador vinculado no ranking: ${[...new Set(unlinked)].join(', ')}.\n` +
            'Eles podem usar `/mevincular`, ou um admin pode usar `/vincular`.',
        );
    }
}
