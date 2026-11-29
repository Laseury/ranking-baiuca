import { average } from './scoring.js';

/** Embaralhamento Fisher-Yates (não altera o array original). */
export function shuffle(items) {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

export function randomDraft(players) {
    const shuffled = shuffle(players);
    const half = shuffled.length / 2;
    return { red: shuffled.slice(0, half), blue: shuffled.slice(half) };
}

/**
 * Testa todas as divisões em dois times de mesmo tamanho e escolhe a de menor
 * diferença de MMR médio. Empates e cores dos times são sorteados.
 */
export function balancedDraft(players) {
    const n = players.length;
    const half = n / 2;
    let bestDiff = Infinity;
    let best = [];

    // Fixar o jogador 0 no primeiro time evita testar cada divisão espelhada.
    const combo = [0];
    const walk = (start) => {
        if (combo.length === half) {
            const inA = new Set(combo);
            const a = [];
            const b = [];
            players.forEach((p, i) => (inA.has(i) ? a : b).push(p.mmr));
            const diff = Math.abs(average(a) - average(b));
            if (diff < bestDiff - 1e-9) {
                bestDiff = diff;
                best = [[...combo]];
            } else if (Math.abs(diff - bestDiff) <= 1e-9) {
                best.push([...combo]);
            }
            return;
        }
        for (let i = start; i < n; i++) {
            if (n - i < half - combo.length) break;
            combo.push(i);
            walk(i + 1);
            combo.pop();
        }
    };
    walk(1);

    const chosen = new Set(best[Math.floor(Math.random() * best.length)]);
    const teamA = shuffle(players.filter((_, i) => chosen.has(i)));
    const teamB = shuffle(players.filter((_, i) => !chosen.has(i)));
    return Math.random() < 0.5 ? { red: teamA, blue: teamB } : { red: teamB, blue: teamA };
}
