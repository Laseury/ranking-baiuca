import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { env } from './env.js';

// O Admin SDK usa a conta de serviço e ignora as regras do Firestore.
// getApps() evita inicializar de novo quando a Vercel reaproveita a instância.
const app = getApps()[0] ?? initializeApp({
    credential: env.serviceAccountJson ? cert(JSON.parse(env.serviceAccountJson)) : applicationDefault(),
});

export const db = getFirestore(app);
export const adminAuth = getAuth(app);

/** Coleções do site (compartilhadas) e do bot. */
export const col = {
    players: db.collection('players'),
    history: db.collection('history'),
    config: db.collection('config'),
    botMatches: db.collection('bot_matches'),
    botGuilds: db.collection('bot_guilds'),
    botConfig: db.collection('bot_config'),
    botLobbies: db.collection('bot_lobbies'),
};
