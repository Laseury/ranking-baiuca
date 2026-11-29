import { env } from './env.js';

const BASE = 'https://discord.com/api/v10';
export const EPHEMERAL = 64;

/** Chamada à API REST do Discord, repetindo uma vez se levar rate limit. */
export async function discord(method, path, body, { auth = true } = {}) {
    for (let attempt = 0; attempt < 3; attempt++) {
        const res = await fetch(BASE + path, {
            method,
            headers: {
                ...(auth ? { Authorization: `Bot ${env.token}` } : {}),
                ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        if (res.status === 429) {
            const data = await res.json().catch(() => ({}));
            await new Promise((r) => setTimeout(r, Math.ceil((data.retry_after ?? 1) * 1000)));
            continue;
        }
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            const err = new Error(`Discord ${method} ${path} -> ${res.status}: ${text}`);
            err.status = res.status;
            throw err;
        }
        return res.status === 204 ? null : res.json();
    }
    throw new Error(`Discord ${method} ${path}: rate limit persistente`);
}

// Respostas a uma interação (usam o token da interação, válido por 15 min).
const hook = (i) => `/webhooks/${i.application_id}/${i.token}`;
export const editOriginal = (i, body) => discord('PATCH', `${hook(i)}/messages/@original`, body, { auth: false });
export const deleteOriginal = (i) => discord('DELETE', `${hook(i)}/messages/@original`, undefined, { auth: false });
export const followUp = (i, body) => discord('POST', `${hook(i)}?wait=true`, body, { auth: false });

// Mensagens fora de uma interação (ranking fixo, mensagem da partida).
export const sendMessage = (channelId, body) => discord('POST', `/channels/${channelId}/messages`, body);
export const editMessage = (channelId, messageId, body) =>
    discord('PATCH', `/channels/${channelId}/messages/${messageId}`, body);

// Permissões (bitfield em string no payload da interação).
export const PERMS = { Administrator: 1n << 3n, ManageGuild: 1n << 5n };
export function hasPerm(interaction, perm) {
    const bits = BigInt(interaction.member?.permissions ?? '0');
    return (bits & PERMS.Administrator) !== 0n || (bits & perm) !== 0n;
}
