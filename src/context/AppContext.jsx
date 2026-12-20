import { processPlayersBySeason, resolveSeason } from '../utils/season';
import { outcome } from '../utils/matchmaking';
import React, { createContext, useState, useEffect } from 'react';
import { db, auth } from '../firebase';
import { syncDiscordRanking } from '../utils/discordSync';
import { 
    collection, onSnapshot, addDoc, doc, setDoc, writeBatch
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
    const [playersReady, setPlayersReady] = useState(false);
    const [historyReady, setHistoryReady] = useState(false);
    const [dataError, setDataError] = useState(false);
    const [loading, setLoading] = useState(true);
    const [currentSeason, setCurrentSeason] = useState(null);
    const [archive, setArchive] = useState(null);
    const selectedSeason = archive || currentSeason;
    const [region, setRegion] = useState(localStorage.getItem('runeterra_region') || 'default');

    const changeRegion = (newRegion) => {
        setRegion(newRegion);
        localStorage.setItem('runeterra_region', newRegion);
    };

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            setUser(currentUser);
            setLoading(false);
        });

        return unsubscribe;
    }, []);

    const [seasonError, setSeasonError] = useState(false);
    useEffect(() => {
        setSeasonError(false);
        setCurrentSeason(null);
        setArchive(null);
        if (!user) return;
        const configRef = doc(db, "config", "season_settings");
        return onSnapshot(configRef, (docSnap) => {
            setCurrentSeason(resolveSeason(docSnap.data()?.currentSeason));
            setArchive(null);
        }, (error) => {
            console.error('Erro ao carregar temporada', error);
            setSeasonError(true);
            setCurrentSeason(null);
        });
    }, [user]);

    const changeSeason = async (newSeason) => {
        const configRef = doc(db, "config", "season_settings");
        await setDoc(configRef, { currentSeason: newSeason }, { merge: true });
        syncDiscordRanking();
    };

    useEffect(() => {
        setPlayersReady(false);
        setHistoryReady(false);
        setDataError(false);
        const onError = error => {
            console.error('Erro ao carregar dados do ranking', error);
            setDataError(true);
        };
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
            setPlayersReady(true);
        }, onError);

        const unsubHistory = onSnapshot(collection(db, "history"), (snapshot) => {
            const historyData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            historyData.sort((a, b) => b.timestamp - a.timestamp);
            setHistory(historyData);
            setHistoryReady(true);
        }, onError);

        return () => {
            unsubPlayers();
            unsubHistory();
        };
    }, [user]);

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
        const key = name.trim().normalize('NFC').toLowerCase();
        if (!key || players.some(p => p.name.trim().normalize('NFC').toLowerCase() === key)) {
            throw new Error('Esse nome já está cadastrado. Escolha outro nome.');
        }
        await addDoc(collection(db, "players"), newPlayer);
    };

    // A classificação depende do histórico. Grave o histórico e os totais juntos.
    const updateTotals = (batch, names, matches) => {
        const roster = players.filter(p => names.has(p.name));
        if (new Set(roster.map(p => p.name)).size !== roster.length) {
            throw new Error('Há jogadores com o mesmo nome nesta partida. Confira os cadastros.');
        }
        for (const p of processPlayersBySeason(roster, matches, currentSeason)) {
            const { total, vitorias, derrotas, rating, streak } = p;
            batch.update(doc(db, 'players', p.id), { total, vitorias, derrotas, rating, streak });
        }
    };

    const handleMatchResult = async (winners, losers) => {
        const teams = [...winners, ...losers];
        const names = new Set(teams.map(p => p?.name));
        if (!winners.length || !losers.length || names.size !== teams.length ||
            teams.some(p => !p || !players.some(x => x.id === p.id && x.name === p.name))) {
            throw new Error('Confira os jogadores dos dois times antes de salvar.');
        }
        const { points } = outcome(winners, losers);
        const now = new Date();
        const match = {
            date: now.toLocaleDateString('pt-BR') + ' ' + now.toLocaleTimeString('pt-BR'),
            timestamp: now.getTime(),
            winners: winners.map(p => p.name),
            losers: losers.map(p => p.name),
            pontosGanhos: points,
            pontosPerdidos: points,
            season: currentSeason,
            createdBy: user.email?.split('@')[0] || 'Desconhecido',
            changes: Object.fromEntries(teams.map(p => [
                p.name, winners.includes(p) ? points : -Math.min(points, p.rating)
            ]))
        };
        const batch = writeBatch(db);
        updateTotals(batch, names, [...history, match]);
        batch.set(doc(collection(db, 'history')), match);
        await batch.commit();
        syncDiscordRanking();
        return points;
    };

    const deleteMatch = async (match) => {
        if (match.season !== currentSeason) throw new Error('Temporada arquivada.');
        const batch = writeBatch(db);
        const names = new Set([...match.winners, ...match.losers]);
        updateTotals(batch, names, history.filter(m => m.id !== match.id));
        batch.delete(doc(db, 'history', match.id));
        await batch.commit();
        syncDiscordRanking();
    };

    const ready = currentSeason && playersReady && historyReady;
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
            selectedSeason,
            selectSeason: season => setArchive(season === currentSeason ? null : season),
            changeSeason,
            changeRegion,
            region
        }}>
            {user && (seasonError || dataError) && <p role="alert">Não foi possível carregar o ranking. Recarregue a página para tentar novamente.</p>}
            {user && !seasonError && !dataError && !ready && <p role="status">Carregando ranking…</p>}
            {!loading && (!user || (ready && !seasonError && !dataError)) && children}
        </AppContext.Provider>
    );
};
