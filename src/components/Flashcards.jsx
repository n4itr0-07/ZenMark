import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Check, ChevronRight, FileText, Layers, Plus, Repeat2, RotateCcw, Shuffle, Sparkles, Trophy } from 'lucide-react';
import { getDecks, newRound, readCards, review } from '../lib/cards';
import WorkspaceDialog from './WorkspaceDialog';
import '../styles/cards.css';

function CardArt() {
    return <span className="card-art" aria-hidden="true"><span /><span /><span><Sparkles size={22} /></span></span>;
}

const countLabel = count => count + (count === 1 ? ' card' : ' cards');

export function StudyBanner({ notes, onOpen }) {
    const count = useMemo(() => getDecks(notes).reduce((total, deck) => total + deck.cards.length, 0), [notes]);
    return (
        <button className="study-banner" onClick={onOpen}>
            <CardArt />
            <span>Flashcards<small>{count ? countLabel(count) + ' ready to review' : 'Turn notes into a study deck'}</small></span>
            <span>{count ? 'Review' : 'Create'} <ChevronRight size={16} /></span>
        </button>
    );
}

function DeckBuilder({ onSave, onBack }) {
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const cards = useMemo(() => readCards(content), [content]);
    const invalid = useMemo(() => {
        const indices = new Set(cards.map(card => card.index));
        return content.split('\n').findIndex((line, i) => line.trim() && !indices.has(i));
    }, [cards, content]);

    const submit = async event => {
        event.preventDefault();
        if (!title.trim() || invalid >= 0 || !cards.length || saving) return;
        setSaving(true);
        try {
            await onSave(title.trim(), content.trimEnd());
        } catch {
            setError('Could not save your deck. Try again.');
            setSaving(false);
        }
    };

    return (
        <form className="deck-builder" onSubmit={submit}>
            <label>Deck name<input placeholder="World capitals" required disabled={saving}
                value={title} onChange={e => setTitle(e.target.value)} /></label>
            <label>One question :: answer per line
                <textarea placeholder={'Capital of Japan? :: Tokyo\nCapital of Kenya? :: Nairobi'} rows={5}
                    required disabled={saving} value={content} onChange={e => setContent(e.target.value)} />
            </label>
            <small aria-live="polite">{invalid >= 0
                ? 'Check line ' + (invalid + 1) + '. Put a space on both sides of :: between question and answer.'
                : countLabel(cards.length) + ' · Saved as a Markdown note you can edit later.'}</small>
            {error && <p role="alert">{error}</p>}
            <footer>
                {onBack && <button type="button" disabled={saving} className="btn-secondary" onClick={onBack}>Back</button>}
                <button className="btn-primary" disabled={saving || !title.trim() || invalid >= 0 || !cards.length}>
                    {saving ? 'Saving…' : 'Save & study'}<ChevronRight size={16} />
                </button>
            </footer>
        </form>
    );
}

function Practice({ initial, onBack, onSource }) {
    const [round, setRound] = useState(initial);
    const { order, position, flipped, missed } = round;
    const card = order[position];
    const face = useRef(null);
    const drag = useRef(null);
    const swiped = useRef(false);
    const act = action => {
        setRound(prev => review(prev, action));
        face.current?.focus({ preventScroll: true });
    };
    const keys = event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
        const action = { ArrowLeft: 'again', ArrowRight: 'known' }[event.key];
        if (action && flipped) {
            event.preventDefault();
            act(action);
        }
    };
    const beginDrag = event => {
        swiped.current = false;
        if (!flipped || !event.isPrimary || event.button !== 0) return;
        drag.current = { x: event.clientX, id: event.pointerId };
        event.currentTarget.setPointerCapture(event.pointerId);
    };
    const moveDrag = event => {
        if (drag.current?.id !== event.pointerId) return;
        const delta = event.clientX - drag.current.x;
        event.currentTarget.style.setProperty('--drag', Math.max(-72, Math.min(72, delta)) + 'px');
    };
    const endDrag = event => {
        if (drag.current?.id !== event.pointerId) return;
        const delta = event.clientX - drag.current.x;
        drag.current = null;
        event.currentTarget.style.removeProperty('--drag');
        swiped.current = Math.abs(delta) > 10;
        if (event.type === 'pointerup' && Math.abs(delta) >= 60) act(delta < 0 ? 'again' : 'known');
    };

    if (!card) return (
        <div className="study-results" role="status">
            <div className="study-trophy"><Trophy size={46} />
                {Array.from({ length: 10 }, (_, i) => <span key={i} style={{ rotate: i * 36 + 'deg' }} />)}
            </div>
            <h3>Round complete</h3>
            <p>You knew {order.length - missed.length} of {order.length} on this pass.</p>
            <button className="btn-primary" autoFocus onClick={() => setRound(newRound(missed.length ? missed : order, true))}>
                <RotateCcw size={16} />{missed.length ? 'Retry ' + countLabel(missed.length) : 'Study again'}
            </button>
            <button className="btn-secondary" onClick={onBack}>All decks</button>
        </div>
    );

    return (
        <div className="practice" onKeyDown={keys}>
            <div className="deck-toolbar">
                <button onClick={onBack}><ArrowLeft size={15} />Decks</button>
                <span aria-live="polite">{position + 1} / {order.length}</span>
                <button onClick={() => onSource(card.noteId)} title={card.title}><FileText size={14} />Source<ArrowUpRight size={13} /></button>
            </div>
            <div className="round-track"><span style={{ width: position / order.length * 100 + '%' }} /></div>
            <button type="button" className="review-card" ref={face} autoFocus aria-pressed={flipped}
                onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}
                onClick={event => {
                    if (event.detail === 0 || !swiped.current) act('flip');
                }}>
                <span key={card.noteId + ':' + card.index} className="review-sheet">
                    <span className="review-sides">
                        {['Question', 'Answer'].map((label, index) => (
                            <span className="review-side" aria-hidden={flipped !== !!index} key={label}>
                                <small>{label} · {card.title}</small>
                                <strong>{index ? card.answer : card.question}</strong>
                                <span><Repeat2 size={16} />{index ? 'See question' : 'Reveal answer'}</span>
                            </span>
                        ))}
                    </span>
                </span>
            </button>
            <footer>
                <button disabled={!flipped} onClick={() => act('again')} className="btn-secondary"><RotateCcw size={15} />Again</button>
                <button disabled={!flipped} onClick={() => act('known')} className="btn-primary"><Check size={16} />Got it</button>
            </footer>
            <small className="study-hints">Space to flip · ← Again · → Got it</small>
            <small className="swipe-hints">{flipped ? 'Swipe left for Again or right for Got it' : 'Tap the card to flip'}</small>
        </div>
    );
}

export default function Flashcards({ notes, onClose, onSave, onSelectNote }) {
    const decks = useMemo(() => getDecks(notes), [notes]);
    const [adding, setAdding] = useState(false);
    const [round, setRound] = useState(null);
    const [shuffle, setShuffle] = useState(false);
    const start = cards => setRound(newRound(cards, shuffle));
    const openNote = id => {
        onClose();
        onSelectNote(id);
    };
    const save = async (title, content) => {
        const note = await onSave(title, content);
        setAdding(false);
        start(getDecks([note])[0].cards);
    };
    const building = adding || !decks.length;
    return (
        <WorkspaceDialog title={round ? 'Study session' : building ? 'New flashcards' : 'Flashcards'} onClose={onClose}>
            {round ? (
                <Practice initial={round} onBack={() => setRound(null)} onSource={openNote} />
            ) : building ? (
                <DeckBuilder onSave={save} onBack={decks.length ? () => setAdding(false) : null} />
            ) : (
                <div className="deck-library">
                    <div className="deck-toolbar">
                        <button aria-pressed={shuffle} onClick={() => setShuffle(value => !value)}><Shuffle size={15} />Shuffle</button>
                        <button onClick={() => setAdding(true)}><Plus size={15} />New deck</button>
                    </div>
                    <button className="study-all" onClick={() => start(decks.flatMap(deck => deck.cards))}>
                        <CardArt />Study all<ChevronRight size={17} />
                    </button>
                    {decks.map(deck => (
                        <div key={deck.id} className="deck-row">
                            <button onClick={() => start(deck.cards)}>
                                <Layers size={16} /><span>{deck.title}</span><small>{countLabel(deck.cards.length)}</small>
                            </button>
                            <button aria-label={'Open note ' + deck.title} onClick={() => openNote(deck.id)}><ArrowUpRight size={16} /></button>
                        </div>
                    ))}
                    <small>Add a line like <b>Question :: Answer</b> in any unlocked note to make a card.</small>
                </div>
            )}
        </WorkspaceDialog>
    );
}
