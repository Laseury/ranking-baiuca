import { calculateAchievements } from '../../src/utils/season.js';
import { hasPerm, PERMS } from './api.js';
import { col, db } from './firebase.js';
import { loadState, matchesOfSeason, OFFICIAL_MIN_GAMES, sortRanking, STARTING_RATING } from './data.js';
import { MAX_PLAYERS, MIN_PLAYERS, openLobby } from './lobby.js';
import { castVote, createMatch, describeOutcome, findLatestPendingMatch, forceCancel, setMatchMessage } from './match.js';
import { buildMatchMessage, refreshMatchMessage } from './matchMessage.js';
import { getSettings, saveSettings, updateAllRankings, updateRanking, winRateLabel } from './ranking.js';

// Tipos de opção e permissões da API do Discord.
const OPT = { String: 3, Boolean: 5, User: 6, Channel: 7 };
const GUILD_TEXT = 0;
const GUILD_ONLY = { contexts: [0], integration_types: [0] };

// ---------------------------------------------------------------- sorteio

/** Lê os jogadores mencionados (@a @b) ou digitados por nome. */
function collectEntries(raw, state) {
    const seasonList = state.seasonPlayers();
    const byDiscordId = new Map(seasonList.filter((p) => p.discordId).map((p) => [p.discordId, p]));
    const byName = new Map(seasonList.map((p) => [p.name.trim().toLowerCase(), p]));
    const entries = [];
    const seen = new Set();
    const add = (player, discordId) => {
        if (seen.has(player.id)) return;
        seen.add(player.id);
        entries.push({ player, discordId: discordId || player.discordId || `unlinked_${player.id}` });
    };

    const mentionIds = [...new Set([...raw.matchAll(/<@!?(\d{15,25})>/g)].map((m) => m[1]))];
    for (const id of mentionIds) {
        const sp = byDiscordId.get(id);
        if (!sp) {
            return {
                error:
                    `Sem jogador do ranking vinculado à menção <@${id}>.\n` +
                    'Peça ao jogador para usar `/mevincular` ou informe o nome do jogador no ranking diretamente.',
            };
        }
        add(sp, id);
    }

    const tokens = raw
        .replace(/<@!?\d{15,25}>/g, ' ')
        .split(/[,;\n]+/)
        .map((t) => t.trim())
        .filter(Boolean);
    const notFound = [];
    for (const token of tokens) {
        const sp = byName.get(token.toLowerCase());
        if (sp) {
            add(sp);
            continue;
        }
        // Também aceita nomes separados só por espaço ("Ministro Zethun Wyller").
        const words = token.split(/\s+/).map((w) => byName.get(w.toLowerCase()));
        if (words.every(Boolean)) words.forEach((p) => add(p));
        else notFound.push(token);
    }
    if (notFound.length) {
        return {
            error:
                `Não encontrei no ranking o(s) seguinte(s) jogador(es): **${notFound.join(', ')}**.\n` +
                'Confira os nomes disponíveis com `/jogadores`.',
        };
    }

    if (entries.length < MIN_PLAYERS || entries.length > MAX_PLAYERS || entries.length % 2 !== 0) {
        return {
            error: `São necessários entre ${MIN_PLAYERS} e ${MAX_PLAYERS} jogadores, em número par (encontrei ${entries.length}).`,
        };
    }
    return { entries };
}

async function runDraft(ctx, mode) {
    const state = await loadState();
    const result = collectEntries(ctx.opt('jogadores') ?? '', state);
    if (result.error) return ctx.fail(result.error);

    const match = await createMatch(ctx.guildId, mode, state.currentSeason, result.entries, ctx.userId);
    const message = await ctx.send(buildMatchMessage(match));
    if (match.status === 'pending') await setMatchMessage(match.id, message.channel_id, message.id);
}

const draftOption = {
    type: OPT.String,
    name: 'jogadores',
    description: 'Mencione (@a @b) ou digite os nomes no ranking (ex: Wyller, Zethun...)',
    required: true,
};

/** Autocomplete com os nomes dos jogadores do ranking. */
async function autocompletePlayerName(ctx, typed) {
    const state = await loadState({ fresh: false });
    const key = String(typed ?? '').toLowerCase();
    return state.players
        .filter((p) => p.name.toLowerCase().includes(key))
        .sort((a, b) => a.name.localeCompare(b.name))
        .slice(0, 25)
        .map((p) => ({ name: p.discordId ? `${p.name} (vinculado)` : p.name, value: p.name }));
}

// ---------------------------------------------------------------- comandos

/**
 * Cada comando: definição (JSON registrado no Discord), se a resposta é privada,
 * se só vale no canal de sorteio, e o que fazer.
 */
export const commands = [
    {
        definition: {
            name: 'sortear',
            description: 'Sorteia dois times aleatórios com os jogadores informados',
            options: [draftOption],
            ...GUILD_ONLY,
        },
        draftChannelOnly: true,
        run: (ctx) => runDraft(ctx, 'random'),
    },
    {
        definition: {
            name: 'equilibrar',
            description: 'Monta dois times equilibrados por PDL com os jogadores informados',
            options: [draftOption],
            ...GUILD_ONLY,
        },
        draftChannelOnly: true,
        run: (ctx) => runDraft(ctx, 'balanced'),
    },
    {
        definition: {
            name: 'lobby',
            description: 'Abre um painel interativo de fila para entrar e sortear a esquentação',
            ...GUILD_ONLY,
        },
        draftChannelOnly: true,
        run: openLobby,
    },
    {
        definition: {
            name: 'jogadores',
            description: 'Lista os jogadores do ranking e mostra quem está vinculado no Discord',
            options: [{ type: OPT.String, name: 'busca', description: 'Filtrar por parte do nome do jogador' }],
            ...GUILD_ONLY,
        },
        draftChannelOnly: true,
        async run(ctx) {
            const state = await loadState();
            const search = String(ctx.opt('busca') ?? '').trim().toLowerCase();
            let players = sortRanking(state.seasonPlayers());
            if (search) players = players.filter((p) => p.name.toLowerCase().includes(search));
            if (!players.length) {
                return ctx.fail(search ? `Nenhum jogador encontrado com o termo "**${search}**".` : 'Nenhum jogador cadastrado no ranking.');
            }

            const official = players.filter((p) => p.total >= OFFICIAL_MIN_GAMES);
            const provisional = players.filter((p) => p.total < OFFICIAL_MIN_GAMES);
            const formatLine = (p, rank) => {
                const status = p.discordId ? ` · <@${p.discordId}>` : ' · `⚠️ Não vinculado`';
                return `**#${rank}** ${p.elo.icon} **${p.name}** — **${p.pontos} PDL** (${p.vitorias}V/${p.derrotas}D · ${winRateLabel(p)})${status}`;
            };
            const fields = [];
            if (official.length) {
                fields.push({ name: `⭐ Ranking Oficial (${official.length})`, value: official.slice(0, 15).map((p, i) => formatLine(p, i + 1)).join('\n').slice(0, 1024) });
            }
            if (provisional.length) {
                fields.push({ name: `🌱 Provisórios (<${OFFICIAL_MIN_GAMES} jogos) (${provisional.length})`, value: provisional.slice(0, 15).map((p, i) => formatLine(p, i + 1)).join('\n').slice(0, 1024) });
            }

            await ctx.send({
                embeds: [{
                    color: 0xc89b3c,
                    title: `🏆 Jogadores do Ranking (${state.currentSeason})`,
                    description:
                        'Use estes nomes ou as menções ao sortear partidas (`/equilibrar` ou `/sortear`).\n' +
                        'Sem Discord vinculado? Use `/mevincular jogador:SeuNome` para se vincular!\n' +
                        'Admin vinculando outro jogador: `/vincular usuario:@Membro jogador:Nome`',
                    fields,
                    footer: { text: `Total: ${players.length} jogador(es) | Vinculados: ${players.filter((p) => p.discordId).length}` },
                }],
            });
        },
    },
    {
        definition: {
            name: 'vitoria',
            description: 'Vota no time vencedor da sua última partida pendente',
            options: [{
                type: OPT.String,
                name: 'time',
                description: 'Time que venceu',
                required: true,
                choices: [{ name: 'Vermelho', value: 'red' }, { name: 'Azul', value: 'blue' }],
            }],
            ...GUILD_ONLY,
        },
        ephemeral: true,
        draftChannelOnly: true,
        async run(ctx) {
            const team = ctx.opt('time');
            const matchId = await findLatestPendingMatch(ctx.guildId, ctx.userId);
            if (!matchId) return ctx.send('Você não está em nenhuma partida pendente.');

            const outcome = await castVote(matchId, ctx.userId, team);
            await refreshMatchMessage(matchId);
            await ctx.send(`Partida #${matchId}: ${describeOutcome(outcome, team)}`);
            if (outcome.closedAs === 'finished') await updateAllRankings();
        },
    },
    {
        definition: {
            name: 'cancelar',
            description: 'Vota para cancelar a última partida pendente (sem alterar PDL)',
            ...GUILD_ONLY,
        },
        ephemeral: true,
        draftChannelOnly: true,
        async run(ctx) {
            const isAdmin = hasPerm(ctx.interaction, PERMS.ManageGuild);
            const ownMatch = await findLatestPendingMatch(ctx.guildId, ctx.userId);

            // Jogador: vota para cancelar a própria partida (exige maioria).
            if (ownMatch && !isAdmin) {
                const outcome = await castVote(ownMatch, ctx.userId, 'cancel');
                await refreshMatchMessage(ownMatch);
                return ctx.send(`Partida #${ownMatch}: ${describeOutcome(outcome, 'cancel')}`);
            }
            // Administrador: cancela direto a última partida pendente do servidor.
            if (isAdmin) {
                const matchId = ownMatch ?? (await findLatestPendingMatch(ctx.guildId));
                if (!matchId) return ctx.send('Não há partidas pendentes neste servidor.');
                await forceCancel(matchId);
                await refreshMatchMessage(matchId);
                return ctx.send(`Partida #${matchId} cancelada pela administração. Nenhum PDL foi alterado.`);
            }
            await ctx.send('Você não está em nenhuma partida pendente.');
        },
    },
    {
        definition: {
            name: 'perfil',
            description: 'Mostra o seu perfil no ranking, ou o de outro jogador',
            options: [
                { type: OPT.User, name: 'usuario', description: 'Usuário do Discord (vazio = você)' },
                { type: OPT.String, name: 'nome', description: 'Ou o nome do jogador no ranking', autocomplete: true },
            ],
            ...GUILD_ONLY,
        },
        draftChannelOnly: true,
        autocomplete: autocompletePlayerName,
        async run(ctx) {
            const state = await loadState();
            const name = ctx.opt('nome');
            const userId = ctx.opt('usuario') ?? (name ? null : ctx.userId);
            const seasonPlayers = state.seasonPlayers();
            const player = name
                ? seasonPlayers.find((p) => p.name.toLowerCase() === name.trim().toLowerCase())
                : seasonPlayers.find((p) => p.discordId === userId);

            if (!player) {
                return ctx.fail(
                    name
                        ? `Não existe jogador **${name}** no ranking.`
                        : `<@${userId}> não está vinculado a nenhum jogador do ranking. Use \`/mevincular\`.`,
                );
            }

            const season = state.currentSeason;
            const ranked = sortRanking(seasonPlayers);
            const isOfficial = player.total >= OFFICIAL_MIN_GAMES;
            const group = ranked.filter((p) => (p.total >= OFFICIAL_MIN_GAMES) === isOfficial);
            const position = group.findIndex((p) => p.id === player.id) + 1;

            const fields = [
                { name: 'PDL', value: `**${player.pontos}**`, inline: true },
                { name: isOfficial ? 'Ranking oficial' : 'Provisório', value: `#${position} de ${group.length}`, inline: true },
                { name: 'Winrate', value: winRateLabel(player), inline: true },
                { name: 'Vitórias', value: String(player.vitorias), inline: true },
                { name: 'Derrotas', value: String(player.derrotas), inline: true },
                { name: 'Sequência', value: player.streak.length ? player.streak.map((r) => (r === 'W' ? '🟩' : '🟥')).join('') : '—', inline: true },
            ];
            if (!isOfficial) {
                fields.push({ name: '​', value: `Faltam **${OFFICIAL_MIN_GAMES - player.total}** partidas para entrar no ranking oficial.` });
            }

            const recent = matchesOfSeason(state.history, season)
                .filter((m) => m.winners.includes(player.name) || m.losers.includes(player.name))
                .slice(0, 5);
            if (recent.length) {
                fields.push({
                    name: 'Últimas partidas',
                    value: recent.map((m) => {
                        const won = m.winners.includes(player.name);
                        const pts = won ? `+${m.pontosGanhos ?? 20}` : `-${m.pontosPerdidos ?? 20}`;
                        return `${won ? '✅' : '❌'} ${m.date?.split(' ')[0] ?? ''} · **${pts}** PDL`;
                    }).join('\n'),
                });
            }

            const badges = calculateAchievements(player, seasonPlayers, state.history, season);
            if (badges.length) {
                fields.push({
                    name: `Conquistas (${badges.length})`,
                    value: badges.map((b) => `${b.icon} **${b.name}** — ${b.desc}`).join('\n').slice(0, 1024),
                });
            }

            await ctx.send({
                embeds: [{
                    color: 0xc89b3c,
                    title: `${player.elo.icon} ${player.name}`,
                    description: `**${player.elo.name}** · ${season.replace('Season', 'Temporada')}` + (player.discordId ? ` · <@${player.discordId}>` : ''),
                    fields,
                }],
            });
        },
    },
    {
        definition: {
            name: 'mevincular',
            description: 'Vincula seu usuário do Discord ao seu jogador no ranking',
            options: [{ type: OPT.String, name: 'jogador', description: 'Seu nome no ranking', required: true, autocomplete: true }],
            ...GUILD_ONLY,
        },
        ephemeral: true,
        autocomplete: autocompletePlayerName,
        async run(ctx) {
            const state = await loadState();
            const name = String(ctx.opt('jogador') ?? '').trim();
            const target = name && state.findByName(name);
            if (!target) {
                return ctx.send(
                    `Não existe jogador **${name}** no ranking. Confira o nome (o autocomplete ajuda).\n` +
                    'Se você ainda não está cadastrado, peça a um admin para te adicionar.',
                );
            }
            if (target.discordId && target.discordId !== ctx.userId) {
                return ctx.send(
                    `❌ **${target.name}** já está vinculado a <@${target.discordId}>.\n` +
                    'Se isso estiver errado, peça a um admin para usar `/vincular` e corrigir.',
                );
            }
            if (target.discordId === ctx.userId) return ctx.send(`✅ Você já está vinculado a **${target.name}** no ranking!`);

            const notes = await link(ctx.userId, target, 'Você');
            await ctx.send([`✅ Você agora é **${target.name}** no ranking!`, ...notes].join('\n'));
        },
    },
    {
        definition: {
            name: 'vincular',
            description: 'Liga um usuário do Discord a um jogador do ranking (admin) · Para se vincular, use /mevincular',
            default_member_permissions: String(PERMS.ManageGuild),
            options: [
                { type: OPT.User, name: 'usuario', description: 'Usuário do Discord', required: true },
                { type: OPT.String, name: 'jogador', description: 'Nome do jogador no ranking', required: true, autocomplete: true },
                { type: OPT.Boolean, name: 'criar', description: 'Criar o jogador no ranking se o nome ainda não existir' },
            ],
            ...GUILD_ONLY,
        },
        ephemeral: true,
        autocomplete: autocompletePlayerName,
        async run(ctx) {
            if (!hasPerm(ctx.interaction, PERMS.ManageGuild)) return ctx.send('Só quem pode **Gerenciar Servidor** usa este comando.');

            const userId = ctx.opt('usuario');
            const name = String(ctx.opt('jogador') ?? '').trim();
            const create = ctx.opt('criar') ?? false;
            if (ctx.resolvedUser(userId)?.bot) return ctx.send('Bots não jogam. 🙂');
            if (!name) return ctx.send('Informe o nome do jogador.');

            const state = await loadState();
            const target = state.findByName(name);
            if (!target && !create) {
                return ctx.send(`Não existe jogador **${name}** no ranking. Confira o nome (o autocomplete ajuda) ou use \`criar:True\` para cadastrá-lo.`);
            }

            const notes = [];
            if (target?.discordId && target.discordId !== userId) {
                notes.push(`Antes, **${target.name}** estava vinculado a <@${target.discordId}>.`);
            }
            notes.push(...(await link(userId, target ?? { name }, `<@${userId}>`)));
            await ctx.send([`✅ <@${userId}> agora é **${target?.name ?? name}** no ranking.`, ...notes].join('\n'));
        },
    },
    {
        definition: {
            name: 'config',
            description: 'Define o canal de sorteio e o canal de ranking (só admin)',
            default_member_permissions: String(PERMS.Administrator),
            options: [
                { type: OPT.Channel, name: 'canal_sorteio', description: 'Canal onde os comandos do bot funcionam', channel_types: [GUILD_TEXT], required: true },
                { type: OPT.Channel, name: 'canal_ranking', description: 'Canal só de leitura com o ranking', channel_types: [GUILD_TEXT], required: true },
            ],
            ...GUILD_ONLY,
        },
        ephemeral: true,
        async run(ctx) {
            // Reforço além do default_member_permissions (que o servidor pode sobrescrever).
            if (!hasPerm(ctx.interaction, PERMS.Administrator)) return ctx.send('Só administradores podem usar este comando.');
            const draft = ctx.opt('canal_sorteio');
            const ranking = ctx.opt('canal_ranking');
            if (draft === ranking) return ctx.send('O canal de sorteio e o canal de ranking precisam ser diferentes.');

            // Trocar o canal de ranking descarta a mensagem antiga; uma nova será criada.
            const settings = { draftChannelId: draft, rankingChannelId: ranking, rankingMessageId: null };
            await saveSettings(ctx.guildId, settings);

            let note = 'Mensagem de ranking criada.';
            try {
                await updateRanking(ctx.guildId, { guildId: ctx.guildId, ...settings });
            } catch (err) {
                console.error(err);
                note = '⚠️ Não consegui escrever no canal de ranking. Verifique se o bot tem permissão de **Ver canal**, **Enviar mensagens** e **Inserir links** lá.';
            }
            await ctx.send(
                `Configurado!\n• Canal de sorteio: <#${draft}>\n• Canal de ranking: <#${ranking}>\n${note}\n\n` +
                'Dica: no canal de ranking, tire a permissão **Enviar mensagens** de `@everyone` para que só o bot escreva lá.',
            );
        },
    },
];

/**
 * Liga um usuário do Discord a um jogador (criando o jogador se `target.id`
 * não existir). Um usuário fica ligado a um único jogador.
 */
async function link(userId, target, who) {
    return db.runTransaction(async (tx) => {
        const notes = []; // recriado a cada tentativa da transação
        const previous = await tx.get(col.players.where('discordId', '==', userId));
        const ref = target.id ? col.players.doc(target.id) : col.players.doc();
        for (const d of previous.docs) {
            if (d.id !== ref.id) {
                tx.update(d.ref, { discordId: null });
                notes.push(`${who} deixou de estar vinculado a **${d.data().name}**.`);
            }
        }
        if (target.id) {
            tx.update(ref, { discordId: userId });
        } else {
            // Mesmo formato do cadastro de jogador do site (addPlayer).
            tx.create(ref, { name: target.name, total: 0, vitorias: 0, derrotas: 0, rating: STARTING_RATING, streak: [], discordId: userId });
            notes.push(`Jogador **${target.name}** criado no ranking com ${STARTING_RATING} PDL.`);
        }
        return notes;
    });
}

export const commandMap = new Map(commands.map((c) => [c.definition.name, c]));

/** Se o servidor configurou um canal de sorteio, recusa comandos fora dele. */
export async function wrongChannelMessage(ctx) {
    const settings = await getSettings(ctx.guildId);
    if (settings?.draftChannelId && ctx.channelId !== settings.draftChannelId) {
        return `Use os comandos do bot no canal <#${settings.draftChannelId}>.`;
    }
    return null;
}
