import React, { createContext, useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { syncDiscordRanking } from '../utils/discordSync';
import { 
    collection, onSnapshot, addDoc, updateDoc, doc, getDocs, deleteDoc, setDoc, getDoc, writeBatch
} from "firebase/firestore";
import { 
    signInWithEmailAndPassword, onAuthStateChanged, signOut, createUserWithEmailAndPassword 
} from "firebase/auth";

export const AppContext = createContext();

const defaultPlayers = [
    { name: "Ministro", total: 11, vitorias: 9, derrotas: 2, streak: ["W", "W", "L", "W", "W"] },
    { name: "Zethun", total: 21, vitorias: 13, derrotas: 8, streak: ["L", "W", "W", "W", "W"] },
    { name: "Wyller", total: 21, vitorias: 12, derrotas: 9, streak: ["L", "W", "W", "L", "L"] },
    { name: "AJR", total: 21, vitorias: 11, derrotas: 10, streak: ["W", "L", "W", "L", "L"] },
    { name: "KalEl", total: 23, vitorias: 12, derrotas: 11, streak: ["L", "L", "L", "L", "W"] },
    { name: "Scanner", total: 18, vitorias: 7, derrotas: 11, streak: ["W", "L", "L", "L", "W"] },
    { name: "Riquelmer45", total: 14, vitorias: 5, derrotas: 9, streak: ["W", "L", "L", "L", "W"] },
    { name: "Alwz", total: 21, vitorias: 7, derrotas: 14, streak: ["W", "L", "W", "L", "L"] },
    { name: "Spotovite", total: 13, vitorias: 4, derrotas: 9, streak: ["L", "L", "L", "W", "L"] },
    { name: "Condottyery", total: 10, vitorias: 3, derrotas: 7, streak: ["W", "L", "L", "L", "W"] },
    { name: "Roisfe", total: 0, vitorias: 0, derrotas: 0, streak: [] }
];

export const AppProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [players, setPlayers] = useState([]);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentSeason, setCurrentSeason] = useState("Season 1");
    const [region, setRegion] = useState(localStorage.getItem('runeterra_region') || 'default');

    const changeRegion = (newRegion) => {
        setRegion(newRegion);
        localStorage.setItem('runeterra_region', newRegion);
    };

    useEffect(() => {
        const cleanupDuplicates = async () => {
            try {
                const snapshot = await getDocs(collection(db, "players"));
                const seen = new Set();
                for (const docSnapshot of snapshot.docs) {
                    const name = docSnapshot.data().name;
                    if (seen.has(name)) {
                        console.log("Deletando duplicata:", name);
                        await deleteDoc(doc(db, "players", docSnapshot.id));
                    } else {
                        seen.add(name);
                    }
                }
            } catch (error) {
                console.error("Erro ao limpar DB:", error);
            }
        };
        cleanupDuplicates();
    }, []);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            setUser(currentUser);
            setLoading(false);
        });

        // Monitorar Config (Temporada Atual)
        const configRef = doc(db, "config", "season_settings");
        const unsubConfig = onSnapshot(configRef, (docSnap) => {
            if (docSnap.exists()) {
                setCurrentSeason(docSnap.data().currentSeason || "Season 1");
            } else {
                setDoc(configRef, { currentSeason: "Season 1" });
            }
        });

        return () => {
            unsubscribe();
            unsubConfig();
        };
    }, []);

    const changeSeason = async (newSeason) => {
        const configRef = doc(db, "config", "season_settings");
        await setDoc(configRef, { currentSeason: newSeason });
    };

    useEffect(() => {
        if (!user) {
            setPlayers([]);
            setHistory([]);
            return;
        }

        const unsubPlayers = onSnapshot(collection(db, "players"), (snapshot) => {
            const playersData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            setPlayers(playersData);
        });

        const unsubHistory = onSnapshot(collection(db, "history"), (snapshot) => {
            const historyData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            historyData.sort((a, b) => b.timestamp - a.timestamp);
            setHistory(historyData);
        });

        return () => {
            unsubPlayers();
            unsubHistory();
        };
    }, [user]);

    // Migração inicial para o novo sistema de ranking
    useEffect(() => {
        if (players.length > 0 && user) {
            const playersToUpdate = players.filter(p => p.rating === undefined);
            if (playersToUpdate.length > 0) {
                console.log("Iniciando migração de rating para", playersToUpdate.length, "jogadores");
                playersToUpdate.forEach(async (p) => {
                    try {
                        const initialRating = 1000 + ((p.vitorias || 0) - (p.derrotas || 0)) * 20;
                        const playerRef = doc(db, "players", p.id);
                        await updateDoc(playerRef, { rating: initialRating });
                    } catch (err) {
                        console.error("Erro na migração do jogador", p.name, err);
                    }
                });
            }
        }
    }, [players, user]);

    const login = async (userInput, password) => {
        try {
            // Se o usuário já digitar um e-mail, usa ele. Se não, adiciona o @baiuca.com
            const email = userInput.includes('@') ? userInput : `${userInput.toLowerCase().trim()}@baiuca.com`;
            await signInWithEmailAndPassword(auth, email, password);
            return true;
        } catch (error) {
            console.error("Erro no Login do Firebase:", error.code);
            return false;
        }
    };

    // Função para criar as contas de todos os jogadores (exceto o Scanner que já deve existir)
    const createAuthUsers = async () => {
        const results = [];
        for (const player of players) {
            if (player.name.toLowerCase() === 'scanner') continue;
            
            const email = `${player.name.toLowerCase().trim()}@baiuca.com`;
            try {
                // Como createUserWithEmailAndPassword faz login automático, 
                // vamos apenas avisar que precisaria ser feito um por um ou via Admin SDK.
                // Mas para facilitar, vou deixar a lógica aqui comentada para você rodar se quiser.
                console.log(`Criando usuário: ${email}`);
                // await createUserWithEmailAndPassword(auth, email, 'baiuca');
                results.push(`${player.name}: Sucesso`);
            } catch (err) {
                results.push(`${player.name}: Erro (${err.code})`);
            }
        }
        return results;
    };

    const logout = async () => {
        try {
            await signOut(auth);
        } catch(error) {
            setUser(null);
        }
    };

    const addPlayer = async (name) => {
        const newPlayer = {
            name,
            total: 0,
            vitorias: 0,
            derrotas: 0,
            rating: 1000,
            streak: []
        };
        try {
            await addDoc(collection(db, "players"), newPlayer);
        } catch(error) {
            console.error("Erro ao add jogador", error);
        }
    };

    const handleMatchResult = async (winners, losers) => {
        try {
            // Cálculo da média de rating dos times para o ELO
            // Se o jogador não tiver rating (ainda não migrado), usamos a fórmula de ajuste inicial
            const getRating = (p) => p.rating !== undefined ? p.rating : (1000 + (p.vitorias - p.derrotas) * 20);
            
            const avgWinners = winners.reduce((sum, p) => sum + getRating(p), 0) / winners.length;
            const avgLosers = losers.reduce((sum, p) => sum + getRating(p), 0) / losers.length;

            // Fórmula ELO da imagem: E = 1 / (1 + 10^((R_adv - R_self) / 800))
            // E é a probabilidade do time vencedor ganhar
            const exponent = (avgLosers - avgWinners) / 800;
            const E = 1 / (1 + Math.pow(10, exponent));

            // Cálculo de Pontos (P): P = 18 + (1 - E) * 9
            const P = Math.round(18 + (1 - E) * 9);

            const updatePromises = [];
            // Variação real de cada jogador (o perdedor pode perder menos por causa do piso 0).
            // Fica salva no histórico para a exclusão devolver o valor exato.
            const changes = {};

            winners.forEach(p => {
                changes[p.name] = P;
                const currentRating = getRating(p);
                const newStreak = [...(p.streak || []), "W"];
                if(newStreak.length > 5) newStreak.shift();
                
                const playerRef = doc(db, "players", p.id);
                updatePromises.push(updateDoc(playerRef, {
                    total: (p.total || 0) + 1,
                    vitorias: (p.vitorias || 0) + 1,
                    rating: currentRating + P,
                    streak: newStreak
                }));
            });

            losers.forEach(p => {
                const currentRating = getRating(p);
                const newStreak = [...(p.streak || []), "L"];
                if(newStreak.length > 5) newStreak.shift();
                const newRating = Math.max(0, currentRating - P);
                changes[p.name] = newRating - currentRating;

                const playerRef = doc(db, "players", p.id);
                updatePromises.push(updateDoc(playerRef, {
                    total: (p.total || 0) + 1,
                    derrotas: (p.derrotas || 0) + 1,
                    rating: newRating,
                    streak: newStreak
                }));
            });

            await Promise.all(updatePromises);

            const author = user.email ? user.email.split('@')[0] : 'Desconhecido';

            const newMatch = {
                date: new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR'),
                timestamp: Date.now(),
                winners: winners.map(w => w.name),
                losers: losers.map(l => l.name),
                pontosGanhos: P,
                pontosPerdidos: P,
                season: currentSeason,
                createdBy: author,
                changes
            };
            await addDoc(collection(db, "history"), newMatch);
            syncDiscordRanking();
            return P;

        } catch(error) {
            console.error("Erro ao registrar partida", error);
        }
    };

    /**
     * Apaga uma partida do histórico e devolve os pontos: vencedores perdem o que
     * ganharam, perdedores recebem de volta o que perderam, e total/vitórias/
     * derrotas/streak voltam ao que eram. Tudo num batch (ou aplica tudo, ou nada).
     *
     * Só a temporada atual mexe nos documentos dos jogadores; temporadas antigas
     * são recalculadas a partir do histórico, então basta apagar a entrada.
     */
    const deleteMatch = async (match) => {
        const batch = writeBatch(db);
        const matchSeason = match.season || 'Season 1';

        if (matchSeason === currentSeason) {
            // Partidas da mesma temporada em ordem cronológica, para achar a posição
            // do resultado apagado dentro do streak (últimos 5) de cada jogador.
            const seasonMatches = history
                .filter(m => (m.season || 'Season 1') === matchSeason)
                .sort((a, b) => a.timestamp - b.timestamp);

            const revert = (name, won) => {
                const p = players.find(x => x.name === name);
                if (!p) return; // jogador apagado depois da partida

                const fallback = won ? (match.pontosGanhos || 0) : -(match.pontosPerdidos || 0);
                const delta = match.changes && match.changes[name] !== undefined ? match.changes[name] : fallback;
                const rating = p.rating !== undefined ? p.rating : (1000 + ((p.vitorias || 0) - (p.derrotas || 0)) * 20);

                // Quantas partidas o jogador fez depois desta: o resultado dela está
                // nessa distância do fim do streak (se ainda estiver nos últimos 5).
                const playerMatches = seasonMatches.filter(m => m.winners.includes(name) || m.losers.includes(name));
                const idx = playerMatches.findIndex(m => m.id === match.id);
                const after = idx === -1 ? 0 : playerMatches.length - 1 - idx;
                const streak = [...(p.streak || [])];
                const pos = streak.length - 1 - after;
                if (pos >= 0 && streak[pos] === (won ? 'W' : 'L')) streak.splice(pos, 1);

                batch.update(doc(db, "players", p.id), {
                    total: Math.max(0, (p.total || 0) - 1),
                    vitorias: Math.max(0, (p.vitorias || 0) - (won ? 1 : 0)),
                    derrotas: Math.max(0, (p.derrotas || 0) - (won ? 0 : 1)),
                    rating: Math.max(0, rating - delta),
                    streak
                });
            };

            match.winners.forEach(name => revert(name, true));
            match.losers.forEach(name => revert(name, false));
        }

        batch.delete(doc(db, "history", match.id));
        await batch.commit();
        syncDiscordRanking();
    };

    return (
        <AppContext.Provider value={{ 
            user, 
            loading, 
            login, 
            logout, 
            players, 
            history, 
            handleMatchResult,
            deleteMatch,
            addPlayer,
            currentSeason,
            changeSeason,
            changeRegion,
            region
        }}>
            {!loading && children}
        </AppContext.Provider>
    );
};
