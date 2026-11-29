// Variáveis de ambiente do bot (configuradas no painel da Vercel).
function required(name) {
    const value = process.env[name];
    if (!value) throw new Error(`Variável de ambiente ${name} não definida (veja .env.example).`);
    return value;
}

export const env = {
    /** Discord Developer Portal > General Information > Public Key. */
    get publicKey() { return required('DISCORD_PUBLIC_KEY'); },
    /** Discord Developer Portal > Bot > Token. */
    get token() { return required('DISCORD_TOKEN'); },
    /** Discord Developer Portal > General Information > Application ID. */
    get clientId() { return required('DISCORD_CLIENT_ID'); },
    get guildId() { return process.env.DISCORD_GUILD_ID || undefined; },
    /** JSON da conta de serviço do Firebase em uma linha. */
    get serviceAccountJson() { return process.env.FIREBASE_SERVICE_ACCOUNT_JSON || undefined; },
};
