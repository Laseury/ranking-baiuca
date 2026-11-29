import { deleteOriginal, editOriginal, EPHEMERAL, followUp } from './api.js';

/**
 * Envolve o payload de uma interação. Toda interação é respondida na hora com
 * "pensando..." (deferred) e o trabalho de verdade roda depois; aqui ficam os
 * atalhos para responder no lugar desse "pensando...".
 */
export function makeContext(interaction, { ephemeral = false } = {}) {
    const user = interaction.member?.user ?? interaction.user;
    const options = interaction.data?.options ?? [];

    return {
        interaction,
        guildId: interaction.guild_id,
        userId: user.id,
        channelId: interaction.channel?.id ?? interaction.channel_id,
        ephemeral,

        /** Valor de uma opção do comando (ou undefined). */
        opt(name) {
            return options.find((o) => o.name === name)?.value;
        },
        /** Usuário resolvido de uma opção do tipo USER. */
        resolvedUser(id) {
            return interaction.data?.resolved?.users?.[id];
        },

        /** Troca o "pensando..." (ou a mensagem do botão) por este conteúdo. */
        send(body) {
            const data = typeof body === 'string' ? { content: body } : body;
            return editOriginal(interaction, { allowed_mentions: { parse: [] }, ...data });
        },
        /** Mensagem extra; privada por padrão. */
        followUp(body, { visible = false } = {}) {
            const data = typeof body === 'string' ? { content: body } : body;
            return followUp(interaction, {
                allowed_mentions: { parse: [] },
                ...data,
                ...(visible ? {} : { flags: EPHEMERAL }),
            });
        },
        /**
         * Responde um erro só para quem usou. Se a resposta original era pública,
         * apaga o "pensando..." e manda o erro em mensagem privada.
         */
        async fail(content) {
            if (interaction.type === 3) {
                await this.followUp(content); // botão: a mensagem original continua
            } else if (ephemeral) {
                await this.send(content);
            } else {
                await deleteOriginal(interaction).catch(() => {});
                await this.followUp(content);
            }
        },
    };
}
