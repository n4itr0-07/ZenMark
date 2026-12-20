import { noteMatcher, SEARCH_FILTERS } from '../lib/search';
import { getCleanNotePreview } from '../lib/notePreview';
import { TEMPLATES } from './templates';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    Search,
    Bookmark,
    FileText,
    FilePlus2,
    Sun,
    Moon,
    Download,
    Lock,
    Keyboard,
    Info,
    CornerDownLeft,
    Network,
    ListTodo,
    CalendarDays,
} from 'lucide-react';

const SEARCH_KEY = 'zenmark-saved-searches';

function getSavedSearches() {
    try {
        const stored = JSON.parse(localStorage.getItem(SEARCH_KEY));
        return Array.isArray(stored) ? stored.filter(item => typeof item === 'string' && item.trim()) : [];
    } catch {
        return [];
    }
}

const MAX_DEFAULT_NOTES = 8;
const MAX_SEARCH_NOTES = 25;

const formatShortDate = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const CommandPaletteDialog = ({
    onClose,
    notes,
    onSelectNote,
    onCreateNote,
    onToggleTheme,
    theme,
    onExportAll,
    onShowAbout,
    onOpenShortcuts,
    onLockNote,
    hasActiveNote,
    onOpenGraph,
    onOpenTasks,
    onOpenDailyNote,
}) => {
    const [query, setQuery] = useState('');
    const [saved, setSaved] = useState(getSavedSearches);
    const [searchError, setSearchError] = useState(false);
    const bookmarked = saved.includes(query.trim());
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef(null);
    const itemRefs = useRef([]);

    useEffect(() => {
        inputRef.current?.focus();
    }, []);

    const activeNotes = useMemo(() => {
        return notes
            .filter((n) => n && !n.deletedAt)
            .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
    }, [notes]);

    const templates = useMemo(() => TEMPLATES.slice(1).map(template => ({
        id: 'template-' + template.id,
        label: template.name,
        keywords: 'template create ' + template.id + ' ' + template.keywords,
        icon: template.icon,
        run: () => onCreateNote?.(template.id),
    })), [onCreateNote]);

    const actions = useMemo(() => {
        const list = [
            {
                id: 'action-new-blank',
                label: 'New Blank Note',
                keywords: 'create blank note add empty',
                icon: FilePlus2,
                shortcut: ['Alt', 'N'],
                run: () => onCreateNote?.('blank'),
            },
        ];

        if (onOpenDailyNote) {
            list.push({
                id: 'action-daily-note',
                label: "Open Today's Daily Note",
                keywords: 'daily note today journal calendar log alt+d',
                icon: CalendarDays,
                shortcut: ['Alt', 'D'],
                run: () => onOpenDailyNote?.(),
            });
        }

        if (onOpenGraph) {
            list.push({
                id: 'action-open-graph',
                label: 'Open Note Graph',
                keywords: 'graph network backlinks links connections map',
                icon: Network,
                run: () => onOpenGraph?.(),
            });
        }

        if (onOpenTasks) {
            list.push({
                id: 'action-open-tasks',
                label: 'Open Task Board',
                keywords: 'task board checklist todo tasks',
                icon: ListTodo,
                run: () => onOpenTasks?.(),
            });
        }

        list.push(
            {
                id: 'action-toggle-theme',
                label: theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
                keywords: 'toggle light dark theme mode appearance color',
                icon: theme === 'dark' ? Sun : Moon,
                shortcut: ['Alt', 'T'],
                run: () => onToggleTheme?.(),
            },
            {
                id: 'action-export-all',
                label: 'Backup All Notes',
                keywords: 'export backup download json archive save all',
                icon: Download,
                run: () => onExportAll?.(),
            }
        );

        if (hasActiveNote && onLockNote) {
            list.push({
                id: 'action-lock-note',
                label: 'Lock / Unlock Active Note',
                keywords: 'encrypt decrypt password security lock unlock note',
                icon: Lock,
                run: () => onLockNote?.(),
            });
        }

        list.push(
            {
                id: 'action-shortcuts',
                label: 'Keyboard Shortcuts',
                keywords: 'keys hotkeys help shortcuts commands',
                icon: Keyboard,
                shortcut: ['Ctrl', '/'],
                run: () => onOpenShortcuts?.(),
            },
            {
                id: 'action-about',
                label: 'About ZenMark',
                keywords: 'about info version zenmark credits',
                icon: Info,
                run: () => onShowAbout?.(),
            }
        );

        return list;
    }, [
        theme,
        hasActiveNote,
        onCreateNote,
        onOpenDailyNote,
        onOpenGraph,
        onOpenTasks,
        onToggleTheme,
        onExportAll,
        onLockNote,
        onOpenShortcuts,
        onShowAbout,
    ]);

    const { filteredNotes, filteredTemplates, filteredActions, flatItems } = useMemo(() => {
        const trimmed = query.trim().toLowerCase();

        const matchedNotes = trimmed
            ? activeNotes.filter(noteMatcher(trimmed)).slice(0, MAX_SEARCH_NOTES)
            : activeNotes.slice(0, MAX_DEFAULT_NOTES);

        const matchesQuery = (item) => (
            !trimmed ||
            item.label.toLowerCase().includes(trimmed) ||
            item.keywords.includes(trimmed)
        );

        const matchedTemplates = templates.filter(matchesQuery);
        const matchedActions = actions.filter(matchesQuery);

        const items = [
            ...matchedNotes.map((note) => ({
                type: 'note',
                id: `note-${note.id}`,
                note,
                run: () => onSelectNote?.(note.id),
            })),
            ...matchedTemplates.map((template) => ({
                type: 'template',
                ...template,
            })),
            ...matchedActions.map((action) => ({
                type: 'action',
                ...action,
            })),
        ];

        return {
            filteredNotes: matchedNotes,
            filteredTemplates: matchedTemplates,
            filteredActions: matchedActions,
            flatItems: items,
        };
    }, [query, activeNotes, templates, actions, onSelectNote]);

    const clampedIndex = flatItems.length === 0 ? 0 : Math.min(activeIndex, flatItems.length - 1);

    useEffect(() => {
        const el = itemRefs.current[clampedIndex];
        if (el) {
            el.scrollIntoView({ block: 'nearest' });
        }
    }, [clampedIndex, flatItems.length]);

    const executeItem = useCallback((item) => {
        if (!item) return;
        onClose?.();
        item.run?.();
    }, [onClose]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onClose?.();
                return;
            }
            if (e.target !== inputRef.current || e.isComposing) return;
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (flatItems.length === 0) return;
                setActiveIndex((prev) => (prev + 1) % flatItems.length);
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (flatItems.length === 0) return;
                setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
                return;
            }
            if (e.key === 'Enter' && flatItems.length > 0) {
                e.preventDefault();
                executeItem(flatItems[clampedIndex]);
            }
        };

        document.addEventListener('keydown', handleKeyDown, true);
        return () => document.removeEventListener('keydown', handleKeyDown, true);
    }, [flatItems, clampedIndex, executeItem, onClose]);

    const handleQueryChange = (e) => {
        setQuery(e.target.value);
        setActiveIndex(0);
    };

    const applyQuery = next => {
        setQuery(next);
        setActiveIndex(0);
        inputRef.current?.focus();
    };

    const toggleSaved = () => {
        const next = bookmarked ? saved.filter(item => item !== query.trim()) : [query.trim(), ...saved];
        try {
            localStorage.setItem(SEARCH_KEY, JSON.stringify(next));
            setSaved(next);
            setSearchError(false);
        } catch {
            setSearchError(true);
        }
        inputRef.current?.focus();
    };

    itemRefs.current = [];
    let runningIndex = 0;

    return (
        <>
            <div className="modal-backdrop" onClick={onClose} />
            <div
                className="cmd-palette"
                role="dialog"
                aria-modal="true"
                aria-label="Command palette"
            >
                <div className="cmd-input-wrap">
                    <Search size={17} color="var(--text-muted)" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        className="cmd-input"
                        value={query}
                        onChange={handleQueryChange}
                        placeholder="Search notes or run a command..."
                        aria-label="Search notes or commands"
                        autoComplete="off"
                        spellCheck={false}
                    />
                    {query.trim() && <button className="icon-btn" aria-pressed={bookmarked}
                        title={bookmarked ? 'Remove saved search' : 'Save search on this device'} onClick={toggleSaved}>
                        <Bookmark size={16} fill={bookmarked ? 'currentColor' : 'none'} />
                    </button>}
                    <button className="cmd-dismiss" aria-label="Close search" onClick={onClose}>
                        <kbd className="kbd">Esc</kbd>
                    </button>
                </div>

                <div className="search-tools">
                    <div className="search-filters" role="group" aria-label="Note filters">
                        {SEARCH_FILTERS.map(([token, label]) => {
                            const words = query.trim().split(/\s+/);
                            const selected = words.includes(token);
                            return (
                                <button key={token} title={token} aria-pressed={selected}
                                    onClick={() => applyQuery(selected
                                        ? query.replace(new RegExp('(^|\\s)' + token + '(?=\\s|$)', 'g'), '').trim()
                                        : (query.trim() + ' ' + token).trim() + ' ')}>
                                    {label}
                                </button>
                            );
                        })}
                    </div>
                    {!query.trim() && saved.length > 0 && <div className="search-filters" aria-label="Saved searches">
                        {saved.map(item => (
                            <button key={item} onClick={() => applyQuery(item)} title={item}>
                                <Bookmark size={13} /><span>{item}</span>
                            </button>
                        ))}
                    </div>}
                    {searchError && <span role="alert">Could not update saved searches.</span>}
                </div>
                <div className="cmd-list" role="listbox" aria-label="Search results">
                    {flatItems.length === 0 ? (
                        <div className="cmd-empty">
                            No matching notes or commands for &ldquo;{query.trim()}&rdquo;
                        </div>
                    ) : (
                        <>
                            {filteredNotes.length > 0 && (
                                <div role="group" aria-label="Notes">
                                    <div className="cmd-group-label">Notes</div>
                                    {filteredNotes.map((note) => {
                                        const idx = runningIndex++;
                                        const isActive = idx === clampedIndex;
                                        const snippet = getCleanNotePreview(note, 72);
                                        const dateLabel = formatShortDate(note.updatedAt);

                                        return (
                                            <button
                                                key={`note-${note.id}`}
                                                type="button"
                                                role="option"
                                                aria-selected={isActive}
                                                ref={(el) => { itemRefs.current[idx] = el; }}
                                                className={`cmd-item${isActive ? ' active' : ''}`}
                                                onMouseEnter={() => setActiveIndex(idx)}
                                                onClick={() => executeItem(flatItems[idx])}
                                            >
                                                <span className="cmd-item-icon" aria-hidden="true">
                                                    {note.locked ? <Lock size={15} /> : <FileText size={15} />}
                                                </span>
                                                <span className="cmd-item-meta">
                                                    <span style={{ color: 'inherit', fontWeight: 500 }}>
                                                        {note.title || 'Untitled Note'}
                                                    </span>
                                                    {snippet && (
                                                        <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                                                            {snippet}
                                                        </span>
                                                    )}
                                                </span>
                                                {dateLabel && (
                                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem', flexShrink: 0 }}>
                                                        {dateLabel}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            {filteredTemplates.length > 0 && (
                                <div role="group" aria-label="Templates">
                                    <div className="cmd-group-label">Templates</div>
                                    {filteredTemplates.map((template) => {
                                        const idx = runningIndex++;
                                        const isActive = idx === clampedIndex;
                                        const Icon = template.icon;

                                        return (
                                            <button
                                                key={template.id}
                                                type="button"
                                                role="option"
                                                aria-selected={isActive}
                                                ref={(el) => { itemRefs.current[idx] = el; }}
                                                className={`cmd-item${isActive ? ' active' : ''}`}
                                                onMouseEnter={() => setActiveIndex(idx)}
                                                onClick={() => executeItem(flatItems[idx])}
                                            >
                                                <span className="cmd-item-icon" aria-hidden="true">
                                                    <Icon size={15} />
                                                </span>
                                                <span className="cmd-item-meta">
                                                    {template.label}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            {filteredActions.length > 0 && (
                                <div role="group" aria-label="Actions">
                                    <div className="cmd-group-label">Actions</div>
                                    {filteredActions.map((action) => {
                                        const idx = runningIndex++;
                                        const isActive = idx === clampedIndex;
                                        const Icon = action.icon;

                                        return (
                                            <button
                                                key={action.id}
                                                type="button"
                                                role="option"
                                                aria-selected={isActive}
                                                ref={(el) => { itemRefs.current[idx] = el; }}
                                                className={`cmd-item${isActive ? ' active' : ''}`}
                                                onMouseEnter={() => setActiveIndex(idx)}
                                                onClick={() => executeItem(flatItems[idx])}
                                            >
                                                <span className="cmd-item-icon" aria-hidden="true">
                                                    <Icon size={15} />
                                                </span>
                                                <span className="cmd-item-meta">
                                                    {action.label}
                                                </span>
                                                {action.shortcut && (
                                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                                                        {action.shortcut.map((key) => (
                                                            <kbd key={key} className="kbd">{key}</kbd>
                                                        ))}
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="cmd-footer">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <kbd className="kbd">↑</kbd>
                        <kbd className="kbd">↓</kbd>
                        <span>Navigate</span>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <kbd className="kbd" aria-label="Enter">
                            <CornerDownLeft size={11} />
                        </kbd>
                        <span>Select</span>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <kbd className="kbd">Esc</kbd>
                        <span>Close</span>
                    </span>
                </div>
            </div>
        </>
    );
};

const CommandPalette = ({
    isOpen,
    onClose,
    notes = [],
    onSelectNote,
    onCreateNote,
    onToggleTheme,
    theme = 'dark',
    onExportAll,
    onShowAbout,
    onOpenShortcuts,
    onLockNote,
    hasActiveNote = false,
    onOpenGraph,
    onOpenTasks,
    onOpenDailyNote,
}) => {
    if (!isOpen) return null;

    return (
        <CommandPaletteDialog
            onClose={onClose}
            notes={notes}
            onSelectNote={onSelectNote}
            onCreateNote={onCreateNote}
            onToggleTheme={onToggleTheme}
            theme={theme}
            onExportAll={onExportAll}
            onShowAbout={onShowAbout}
            onOpenShortcuts={onOpenShortcuts}
            onLockNote={onLockNote}
            hasActiveNote={hasActiveNote}
            onOpenGraph={onOpenGraph}
            onOpenTasks={onOpenTasks}
            onOpenDailyNote={onOpenDailyNote}
        />
    );
};

export default CommandPalette;
