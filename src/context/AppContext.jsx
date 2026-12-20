import { processPlayersBySeason, resolveSeason } from '../utils/season';
import { outcome } from '../utils/matchmaking';
import { snapshotPodium } from '../utils/competition';
import { useState, useEffect } from 'react';
import { AppContext } from './AppState';
import { db, auth } from '../firebase';
import { syncDiscordRanking } from '../utils/discordSync';
import { 
    collection, onSnapshot, doc, runTransaction
} from "firebase/firestore";
import { 
    signInWithEmailAndPassword, onAuthStateChanged, signOut
} from "firebase/auth";

export const AppProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [players, setPlayers] = useState([]);
    const [history, setHistory] = useState([]);
    const [playersReady, setPlayersReady] = useState(false);
    const [historyReady, setHistoryReady] = useState(false);
    const [dataError, setDataError] = useState(false);
    const [loading, setLoading] = useState(true);
    const [currentSeason, setCurrentSeason] = useState(null);
    const [podiums, setPodiums] = useState({});
    const [archive, setArchive] = useState(null);
    const selectedSeason = archive || currentSeason;
    const [region, setRegion] = useState(localStorage.getItem('runeterra_region') || 'default');

    const changeRegion = (newRegion) => {
        setRegion(newRegion);
        localStorage.setItem('runeterra_region', newRegion);
    };

    const [seasonError, setSeasonError] = useState(false);
    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            setSeasonError(false);
            setCurrentSeason(null);
            setArchive(null);
            setPodiums({});
            setPlayersReady(false);
            setHistoryReady(false);
            setDataError(false);
            setPlayers([]);
            setHistory([]);
            setUser(currentUser);
            setLoading(false);
        });

        return unsubscribe;
    }, []);

    useEffect(() => {
        if (!user) return;
        const configRef = doc(db, "config", "season_settings");
        return onSnapshot(configRef, (docSnap) => {
            setCurrentSeason(resolveSeason(docSnap.data()?.currentSeason));
            setPodiums(docSnap.data()?.podiums ?? {});
            setArchive(null);
        }, (error) => {
            console.error('Erro ao carregar temporada', error);
            setSeasonError(true);
            setCurrentSeason(null);
        });
    }, [user]);

    // Uma nova tentativa da transação não pode reutilizar um histórico desatualizado.
    const checkSnapshot = async (transaction, roster) => {
        const configRef = doc(db, 'config', 'season_settings');
        const [config, ...rows] = await Promise.all([
            transaction.get(configRef),
            ...roster.map(p => transaction.get(doc(db, 'players', p.id)))
        ]);
        if (resolveSeason(config.data()?.currentSeason) !== currentSeason) {
            throw new Error('A temporada mudou. Atualize a página.');
        }
        const fields = ['name', 'rating', 'total', 'vitorias', 'derrotas'];
        if (rows.some((row, i) => !row.exists() || fields.some(key => row.get(key) !== roster[i][key]))) {
            throw new Error('O ranking mudou. Atualize a página e confira os jogadores antes de tentar novamente.');
        }
        return config;
    };

    const changeSeason = async (newSeason) => {
        const configRef = doc(db, "config", "season_settings");
        const podium = snapshotPodium(players, history, currentSeason);
        await runTransaction(db, async transaction => {
            const snapshot = await checkSnapshot(transaction, players);
            if (snapshot.data()?.currentSeason !== currentSeason || snapshot.data()?.podiums?.[currentSeason]) {
                throw new Error('A temporada já foi encerrada. Atualize a página.');
            }
            transaction.set(configRef, {
                currentSeason: newSeason,
                podiums: { [currentSeason]: podium }
            }, { merge: true });
        });
        syncDiscordRanking();
    };

    useEffect(() => {
        const onError = error => {
            console.error('Erro ao carregar dados do ranking', error);
            setDataError(true);
        };
        if (!user) return;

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

    const logout = () => signOut(auth);

    const addPlayer = async (name) => {
        const newPlayer = {
            name: name.trim(),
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
        const ref = doc(db, 'players', 'web_' + encodeURIComponent(key));
        await runTransaction(db, async transaction => {
            if ((await transaction.get(ref)).exists()) {
                throw new Error('Esse nome já está cadastrado. Escolha outro nome.');
            }
            transaction.set(ref, newPlayer);
        });
    };

    // A classificação depende do histórico. Grave o histórico e os totais juntos.
    const updateTotals = async (transaction, names, matches) => {
        const roster = players.filter(p => names.has(p.name));
        if (new Set(roster.map(p => p.name)).size !== roster.length) {
            throw new Error('Há jogadores com o mesmo nome nesta partida. Confira os cadastros.');
        }
        await checkSnapshot(transaction, roster);
        for (const p of processPlayersBySeason(roster, matches, currentSeason)) {
            const { total, vitorias, derrotas, rating, streak } = p;
            transaction.update(doc(db, 'players', p.id), { total, vitorias, derrotas, rating, streak });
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
        const ref = doc(collection(db, 'history'));
        await runTransaction(db, async transaction => {
            await updateTotals(transaction, names, [...history, match]);
            transaction.set(ref, match);
        });
        syncDiscordRanking();
        return points;
    };

    const deleteMatch = async (match) => {
        if (match.season !== currentSeason) throw new Error('Temporada arquivada.');
        const names = new Set([...match.winners, ...match.losers]);
        const ref = doc(db, 'history', match.id);
        await runTransaction(db, async transaction => {
            if (!(await transaction.get(ref)).exists()) throw new Error('Esta partida já foi excluída.');
            await updateTotals(transaction, names, history.filter(m => m.id !== match.id));
            transaction.delete(ref);
        });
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
            podiums,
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
