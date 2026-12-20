import { getElo } from '../../src/utils/elo.js';
import { editMessage } from './api.js';
import { countVotes, getMatch, majority } from './match.js';
import { average, formatPercent, ruleById } from './scoring.js';

export const COLORS = { pending: 0xc89b3c, red: 0xed4245, blue: 0x3498db, cancelled: 0x747f8d };
const TEAM_LABEL = { red: '🔴 Time Vermelho', blue: '🔵 Time Azul' };

// Estilos de botão da API do Discord.
export const BUTTON = { Primary: 1, Secondary: 2, Success: 3, Danger: 4 };

export const buttonId = (matchId, action) => `match:${matchId}:${action}`;

export function parseButtonId(customId) {
    const m = /^match:(\d+):(red|blue|cancel)$/.exec(customId);
    return m ? { matchId: Number(m[1]), action: m[2] } : null;
}

const signed = (n) => (n > 0 ? `+${n}` : `${n}`);

function teamField(match, team) {
    const rule = ruleById(match.rule);
    const list = match.players.filter((p) => p.team === team).sort((a, b) => b.ratingBefore - a.ratingBefore);
    const avg = average(list.map((p) => p.ratingBefore));
    const chance = team === 'red' ? match.teamRedChance : 1 - match.teamRedChance;

    const lines = list.map((p) => {
        const delta = p.change !== null && p.change !== undefined ? ` **${signed(p.change)}**` : '';
        const who = p.discordId && !p.discordId.startsWith('unlinked_') ? `<@${p.discordId}>` : `**${p.name}**`;
        return `${getElo(p.ratingBefore).icon} ${who} · ${p.ratingBefore}${delta}`;
    });

    const summary = [`PDL médio: **${Math.round(avg)}**`, `Chance de vitória: **${formatPercent(chance)}**`];
    if (match.status === 'pending') summary.push(`Se vencer: **+${rule.points(chance)} PDL**`);

    return {
        name: `${TEAM_LABEL[team]}${match.winner === team ? ' 🏆' : ''}`,
        value: [...lines, '', ...summary].join('\n'),
        inline: true,
    };
}

/** Corpo da mensagem da partida (embed + botões de voto). */
export function buildMatchMessage(match) {
    const modeLabel = match.mode === 'balanced' ? '⚖️ Equilibrado' : '🎲 Sorteio puro';
    const embed = {
        title: `⚔️ Partida #${match.id}`,
        footer: { text: `${modeLabel} · ${match.season} · ${match.players.length} jogadores` },
        fields: [teamField(match, 'red'), teamField(match, 'blue')],
    };

    if (match.status === 'preview') {
        embed.title = '⚔️ Prévia dos times';
        embed.color = COLORS.pending;
        embed.description = `Sem votação nem alteração de PDL. São necessários ${majority(match.players.length)} votos. Usem /mevincular e refaçam o sorteio para valer pontos.`;
        return { content: '', embeds: [embed], components: [], allowed_mentions: { parse: [] } };
    }
    if (match.status === 'pending') {
        const votes = countVotes(match);
        embed.color = COLORS.pending;
        embed.description = 'Em andamento. Ao terminar, os jogadores votam no vencedor.';
        embed.fields.push({
            name: 'Votos',
            value:
                `🔴 Vermelho: **${votes.red}** · 🔵 Azul: **${votes.blue}** · ✖️ Cancelar: **${votes.cancel}**\n` +
                `Necessário: **${majority(match.players.length)}** de ${match.players.length}`,
        });
    } else if (match.status === 'finished' && match.winner) {
        embed.color = COLORS[match.winner];
        embed.description = `🎉 **Vitória do ${TEAM_LABEL[match.winner]}!** ±${match.points} PDL. Registrado no ranking do site.`;
    } else {
        embed.color = COLORS.cancelled;
        embed.description = '**Partida cancelada.** Nenhum PDL foi alterado.';
    }

    const disabled = match.status !== 'pending';
    const button = (action, label, emoji, style) => ({
        type: 2,
        custom_id: buttonId(match.id, action),
        label,
        style,
        disabled,
        ...(emoji ? { emoji: { name: emoji } } : {}),
    });

    return {
        content: '',
        embeds: [embed],
        components: [{
            type: 1,
            components: [
                button('red', 'Vermelho venceu', '🔴', BUTTON.Danger),
                button('blue', 'Azul venceu', '🔵', BUTTON.Primary),
                button('cancel', 'Cancelar', null, BUTTON.Secondary),
            ],
        }],
        allowed_mentions: { parse: [] },
    };
}

/** Reedita a mensagem da partida (quando o voto vem de um comando, não do botão). */
export async function refreshMatchMessage(matchId) {
    const match = await getMatch(matchId);
    if (!match?.channelId || !match.messageId) return match;
    try {
        await editMessage(match.channelId, match.messageId, buildMatchMessage(match));
    } catch (err) {
        console.warn(`Não foi possível editar a mensagem da partida #${matchId}:`, err.message);
    }
    return match;
}
