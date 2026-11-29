// Registra os comandos slash do bot no Discord. Rode de novo sempre que mudar
// algum comando em server/discord/commands.js:
//   node --env-file=.env scripts/register-commands.js
import { commands } from '../server/discord/commands.js';
import { discord } from '../server/discord/api.js';
import { env } from '../server/discord/env.js';

const body = commands.map((c) => c.definition);
const route = env.guildId
    ? `/applications/${env.clientId}/guilds/${env.guildId}/commands`
    : `/applications/${env.clientId}/commands`;

await discord('PUT', route, body);
console.log(
    env.guildId
        ? `${body.length} comandos registrados no servidor ${env.guildId}.`
        : `${body.length} comandos registrados globalmente (podem levar alguns minutos para aparecer).`,
);
process.exit(0);
