import test from 'node:test';
import assert from 'node:assert/strict';
import { readCards, getDecks, newRound, review } from '../src/lib/cards.js';
import { appearanceFrom } from '../src/lib/appearance.js';
import { noteTemplates } from '../src/lib/storage.js';

const note = { id: 'n1', title: 'Capitals', content: 'Japan :: Tokyo\r\n- Kenya :: Nairobi' };

test('card decks retain their source and split only at the first separator', () => {
    const [deck] = getDecks([note]);
    assert.equal(deck.id, note.id);
    assert.deepEqual(deck.cards[1], { noteId: 'n1', title: 'Capitals', index: 1, question: 'Kenya', answer: 'Nairobi' });
    assert.equal(readCards('Q :: A :: details')[0].answer, 'A :: details');
});

test('protected, deleted and malformed notes are excluded', () => {
    assert.deepEqual(getDecks([{ ...note, locked: true }, { ...note, deletedAt: 'today' }, { content: 12 }]), []);
    assert.deepEqual(readCards(' :: blank\nmissing ::    \n- [x] Task :: answer\nno::spaces'), []);
});

test('study examples and fenced code do not count as cards', () => {
    assert.deepEqual(readCards(noteTemplates.study.content), []);
    assert.deepEqual(readCards([
        '    code :: value', '````', 'Q :: A', '```', 'inside :: fence', '````',
        '> ~~~js', '> code :: sample', '> ~~~', 'real :: card',
    ].join('\n')), [{ index: 9, question: 'real', answer: 'card' }]);
});

test('review requires flipping, tracks missed cards, and ends cleanly', () => {
    const cards = readCards(note.content);
    const start = newRound(cards);
    assert.equal(review(start, 'again'), start);
    const next = review(review(start, 'flip'), 'again');
    assert.equal(next.flipped, false);
    const complete = review(review(next, 'flip'), 'known');
    assert.equal(complete.position, cards.length);
    assert.equal(review(complete, 'flip'), complete);
    assert.deepEqual(newRound(complete.missed).order, [cards[0]]);
    assert.deepEqual(new Set(newRound(cards, true).order), new Set(cards));
    assert.equal(start.position, 0);
});

test('appearance uses safe defaults for invalid stored settings', () => {
    const defaults = { scene: 'forest', name: '', motion: true };
    assert.deepEqual(appearanceFrom(null), defaults);
    assert.deepEqual(appearanceFrom({ name: 3, scene: '__proto__' }), defaults);
    assert.deepEqual(appearanceFrom({ name: '  A  ', scene: 'lunar', motion: false }),
        { name: 'A', scene: 'lunar', motion: false });
});
