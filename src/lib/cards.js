import { proseLines } from './proseLines.js';

export function readCards(content) {
    const cards = [];
    for (const [index, line] of proseLines(content)) {
        if (/^(?: {4}|\t)/.test(line)) continue;
        const text = line.trim().replace(/^(?:[-*+]|\d+[.)])\s+/, '');
        if (/^\[[ xX]\]\s/.test(text)) continue;
        const split = text.indexOf(' :: ');
        if (split < 1 || (text.slice(0, split).match(/\x60/g)?.length || 0) % 2) continue;
        const question = text.slice(0, split).trim();
        const answer = text.slice(split + 4).trim();
        if (question && answer) cards.push({ question, answer, index });
    }
    return cards;
}

export function getDecks(notes) {
    const decks = [];
    for (const note of notes) {
        if (note.deletedAt || note.locked || typeof note.content !== 'string' || !note.content.includes(' :: ')) continue;
        const cards = readCards(note.content);
        if (cards.length) {
            const title = note.title?.trim() || 'Untitled Note';
            decks.push({ id: note.id, title, cards: cards.map(card => ({ ...card, title, noteId: note.id })) });
        }
    }
    return decks;
}

export function newRound(cards, shuffle = false) {
    const order = [...cards];
    if (shuffle) {
        for (let i = order.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [order[i], order[j]] = [order[j], order[i]];
        }
    }
    return { order, position: 0, flipped: false, missed: [] };
}

export function review(round, action) {
    const card = round.order[round.position];
    if (!card) return round;
    if (action === 'flip') return { ...round, flipped: !round.flipped };
    if (!round.flipped || !['again', 'known'].includes(action)) return round;
    return {
        ...round, position: round.position + 1, flipped: false,
        missed: action === 'again' ? [...round.missed, card] : round.missed,
    };
}
