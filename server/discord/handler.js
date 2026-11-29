import { EPHEMERAL } from './api.js';
import { commandMap, wrongChannelMessage } from './commands.js';
import { makeContext } from './context.js';
import { handleLobbyButton, handleLobbyUserSelect } from './lobby.js';
import { castVote, describeOutcome, getMatch } from './match.js';
import { buildMatchMessage, parseButtonId } from './matchMessage.js';
import { updateAllRankings } from './ranking.js';

// Tipos de interação e de resposta da API do Discord.
const INTERACTION = { Ping: 1, Command: 2, Component: 3, Autocomplete: 4 };
const RESPONSE = { Pong: 1, Message: 4, DeferredMessage: 5, DeferredUpdate: 6, Autocomplete: 8 };

async function safely(ctx, work) {
    try {
        await work();
    } catch (err) {
        console.error('Erro ao processar interação:', err);
        await ctx.fail('Algo deu errado ao processar isso. Tente novamente.').catch(() => {});
    }
}

/** Botões de voto de uma partida. */
async function handleMatchButton(ctx, { matchId, action }) {
    const outcome = await castVote(matchId, ctx.userId, action);
    if (outcome.kind !== 'not_player' && outcome.kind !== 'not_found') {
        const match = await getMatch(matchId);
        if (match) await ctx.send(buildMatchMessage(match));
    }
    if (outcome.kind !== 'recorded') await ctx.followUp(describeOutcome(outcome, action));
    if (outcome.closedAs === 'finished') await updateAllRankings();
}

/**
 * Decide a resposta imediata (o Discord exige em até 3 s) e o trabalho que
 * continua depois dela. Devolve { response, work? }.
 */
export async function route(interaction) {
    if (interaction.type === INTERACTION.Ping) return { response: { type: RESPONSE.Pong } };

    if (!interaction.guild_id) {
        return {
            response: { type: RESPONSE.Message, data: { content: 'Use os comandos dentro de um servidor.', flags: EPHEMERAL } },
        };
    }

    if (interaction.type === INTERACTION.Autocomplete) {
        const command = commandMap.get(interaction.data.name);
        const focused = interaction.data.options?.find((o) => o.focused);
        const choices = command?.autocomplete && focused ? await command.autocomplete(makeContext(interaction), focused.value) : [];
        return { response: { type: RESPONSE.Autocomplete, data: { choices } } };
    }

    if (interaction.type === INTERACTION.Command) {
        const command = commandMap.get(interaction.data.name);
        if (!command) {
            return { response: { type: RESPONSE.Message, data: { content: 'Comando desconhecido.', flags: EPHEMERAL } } };
        }
        const ctx = makeContext(interaction, { ephemeral: !!command.ephemeral });
        return {
            response: { type: RESPONSE.DeferredMessage, data: command.ephemeral ? { flags: EPHEMERAL } : {} },
            work: safely(ctx, async () => {
                if (command.draftChannelOnly) {
                    const wrong = await wrongChannelMessage(ctx);
                    if (wrong) return ctx.fail(wrong);
                }
                await command.run(ctx);
            }),
        };
    }

    if (interaction.type === INTERACTION.Component) {
        const id = interaction.data.custom_id;
        const ctx = makeContext(interaction);
        let work = null;
        const vote = parseButtonId(id);
        if (vote) work = () => handleMatchButton(ctx, vote);
        else if (id === 'lobby:select_users') work = () => handleLobbyUserSelect(ctx);
        else if (id.startsWith('lobby:')) work = () => handleLobbyButton(ctx, id.slice('lobby:'.length));
        if (work) return { response: { type: RESPONSE.DeferredUpdate }, work: safely(ctx, work) };
    }

    return { response: { type: RESPONSE.DeferredUpdate } };
}
