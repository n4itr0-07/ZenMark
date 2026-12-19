import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState, Compartment, Transaction } from '@codemirror/state';
import {
    EditorView,
    keymap,
    lineNumbers as cmLineNumbers,
    drawSelection,
    dropCursor,
    highlightActiveLine,
    highlightActiveLineGutter,
    placeholder as cmPlaceholder,
} from '@codemirror/view';
import {
    defaultKeymap,
    history,
    historyKeymap,
    indentWithTab,
} from '@codemirror/commands';
import {
    search,
    searchKeymap,
    openSearchPanel,
    highlightSelectionMatches,
} from '@codemirror/search';
import { markdown } from '@codemirror/lang-markdown';
import {
    HighlightStyle,
    syntaxHighlighting,
    bracketMatching,
    indentOnInput,
} from '@codemirror/language';
import { tags } from '@lezer/highlight';
import '../styles/editor-pro.css';

const AUTO_CLOSE_PAIRS = {
    '(': ')',
    '[': ']',
    '{': '}',
    '"': '"',
    "'": "'",
    '`': '`',
};

const CLOSING_CHARS = new Set(Object.values(AUTO_CLOSE_PAIRS));

const obsidianDarkHighlight = HighlightStyle.define([
    { tag: tags.heading1, color: '#f5f5f5', fontWeight: '700', fontSize: '1.38em' },
    { tag: tags.heading2, color: '#f5f5f5', fontWeight: '700', fontSize: '1.2em' },
    { tag: tags.heading3, color: '#e4e4e7', fontWeight: '600', fontSize: '1.08em' },
    { tag: tags.heading, color: '#e4e4e7', fontWeight: '600' },
    { tag: tags.strong, color: '#fafafa', fontWeight: '700' },
    { tag: tags.emphasis, color: '#e4e4e7', fontStyle: 'italic' },
    { tag: tags.strikethrough, color: '#71717a', textDecoration: 'line-through' },
    { tag: tags.link, color: '#4ade80', textDecoration: 'underline', textUnderlineOffset: '2px' },
    { tag: tags.url, color: '#71717a', fontFamily: 'var(--font-mono)', fontSize: '0.9em' },
    { tag: tags.quote, color: '#a1a1aa', fontStyle: 'italic' },
    {
        tag: tags.monospace,
        color: '#86efac',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.88em',
        backgroundColor: 'rgba(255, 255, 255, 0.06)',
        borderRadius: '3px',
    },
    { tag: [tags.processingInstruction, tags.meta], color: '#52525b' },
    { tag: tags.contentSeparator, color: '#52525b', fontWeight: '600' },
    { tag: tags.list, color: '#22c55e' },
    { tag: tags.keyword, color: '#c084fc' },
    { tag: tags.string, color: '#86efac' },
    { tag: tags.number, color: '#fbbf24' },
    { tag: tags.comment, color: '#71717a', fontStyle: 'italic' },
    { tag: tags.punctuation, color: '#71717a' },
]);

const softLightHighlight = HighlightStyle.define([
    { tag: tags.heading1, color: '#18181b', fontWeight: '700', fontSize: '1.38em' },
    { tag: tags.heading2, color: '#18181b', fontWeight: '700', fontSize: '1.2em' },
    { tag: tags.heading3, color: '#27272a', fontWeight: '600', fontSize: '1.08em' },
    { tag: tags.heading, color: '#27272a', fontWeight: '600' },
    { tag: tags.strong, color: '#09090b', fontWeight: '700' },
    { tag: tags.emphasis, color: '#27272a', fontStyle: 'italic' },
    { tag: tags.strikethrough, color: '#a1a1aa', textDecoration: 'line-through' },
    { tag: tags.link, color: '#15803d', textDecoration: 'underline', textUnderlineOffset: '2px' },
    { tag: tags.url, color: '#71717a', fontFamily: 'var(--font-mono)', fontSize: '0.9em' },
    { tag: tags.quote, color: '#52525b', fontStyle: 'italic' },
    {
        tag: tags.monospace,
        color: '#166534',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.88em',
        backgroundColor: 'rgba(24, 24, 27, 0.06)',
        borderRadius: '3px',
    },
    { tag: [tags.processingInstruction, tags.meta], color: '#a1a1aa' },
    { tag: tags.contentSeparator, color: '#a1a1aa', fontWeight: '600' },
    { tag: tags.list, color: '#16a34a' },
    { tag: tags.keyword, color: '#7c3aed' },
    { tag: tags.string, color: '#15803d' },
    { tag: tags.number, color: '#b45309' },
    { tag: tags.comment, color: '#71717a', fontStyle: 'italic' },
    { tag: tags.punctuation, color: '#a1a1aa' },
]);

function handleSmartNewline(view) {
    if (view.state.readOnly) return false;
    const { state } = view;
    const sel = state.selection.main;
    if (!sel.empty) return false;

    const line = state.doc.lineAt(sel.from);
    const beforeCursor = line.text.slice(0, sel.from - line.from);
    const afterCursor = line.text.slice(sel.from - line.from);

    // Task list: - [ ] or - [x]
    const taskMatch = beforeCursor.match(/^(\s*)([-*+])\s+\[[ xX]\](\s+)(.*)$/);
    if (taskMatch) {
        const [, indent, marker, space, content] = taskMatch;
        if (!content.trim() && !afterCursor.trim()) {
            view.dispatch({
                changes: { from: line.from, to: sel.from, insert: '' },
                scrollIntoView: true,
            });
            return true;
        }
        const insertion = `\n${indent}${marker} [ ]${space}`;
        view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: insertion },
            selection: { anchor: sel.from + insertion.length },
            scrollIntoView: true,
        });
        return true;
    }

    // Bullet list: - , * , +
    const bulletMatch = beforeCursor.match(/^(\s*)([-*+])(\s+)(.*)$/);
    if (bulletMatch) {
        const [, indent, marker, space, content] = bulletMatch;
        if (!content.trim() && !afterCursor.trim()) {
            view.dispatch({
                changes: { from: line.from, to: sel.from, insert: '' },
                scrollIntoView: true,
            });
            return true;
        }
        const insertion = `\n${indent}${marker}${space}`;
        view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: insertion },
            selection: { anchor: sel.from + insertion.length },
            scrollIntoView: true,
        });
        return true;
    }

    // Ordered list: 1. , 2. , ...
    const orderedMatch = beforeCursor.match(/^(\s*)(\d+)\.(\s+)(.*)$/);
    if (orderedMatch) {
        const [, indent, numStr, space, content] = orderedMatch;
        if (!content.trim() && !afterCursor.trim()) {
            view.dispatch({
                changes: { from: line.from, to: sel.from, insert: '' },
                scrollIntoView: true,
            });
            return true;
        }
        const nextNum = Number(numStr) + 1;
        const insertion = `\n${indent}${nextNum}.${space}`;
        view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: insertion },
            selection: { anchor: sel.from + insertion.length },
            scrollIntoView: true,
        });
        return true;
    }

    // Blockquote: >
    const quoteMatch = beforeCursor.match(/^(\s*(?:>\s*)+)(.*)$/);
    if (quoteMatch) {
        const [, prefix, content] = quoteMatch;
        if (!content.trim() && !afterCursor.trim()) {
            view.dispatch({
                changes: { from: line.from, to: sel.from, insert: '' },
                scrollIntoView: true,
            });
            return true;
        }
        const normalizedPrefix = prefix.endsWith(' ') ? prefix : `${prefix} `;
        const insertion = `\n${normalizedPrefix}`;
        view.dispatch({
            changes: { from: sel.from, to: sel.to, insert: insertion },
            selection: { anchor: sel.from + insertion.length },
            scrollIntoView: true,
        });
        return true;
    }

    return false;
}

const createAutoCloseExtension = () => EditorView.inputHandler.of((view, from, to, text) => {
    if (view.state.readOnly || text.length !== 1) return false;
    const { state } = view;
    const nextChar = state.doc.sliceString(to, to + 1);

    // Step over matching closing char when selection is empty
    if (from === to && CLOSING_CHARS.has(text) && nextChar === text) {
        view.dispatch({ selection: { anchor: from + 1 } });
        return true;
    }

    const closing = AUTO_CLOSE_PAIRS[text];
    if (!closing) return false;

    // Wrap selected text in matching pair
    if (from !== to) {
        const selected = state.doc.sliceString(from, to);
        view.dispatch({
            changes: { from, to, insert: `${text}${selected}${closing}` },
            selection: { anchor: from + 1, head: to + 1 },
        });
        return true;
    }

    // Avoid auto-closing quotes/backticks inside words
    const prevChar = state.doc.sliceString(Math.max(0, from - 1), from);
    const isQuote = text === '"' || text === "'" || text === '`';
    if (isQuote && /[A-Za-z0-9]/.test(prevChar)) return false;

    // Auto-close when followed by whitespace, EOF, or closing bracket
    if (nextChar && !/[\s)\]}.,;:!?]/.test(nextChar)) return false;

    view.dispatch({
        changes: { from, to, insert: `${text}${closing}` },
        selection: { anchor: from + 1 },
    });
    return true;
});

function clampPos(pos, docLength) {
    const n = Number(pos);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(docLength, Math.floor(n)));
}

const CodeEditor = forwardRef(function CodeEditor({
    value = '',
    onChange,
    onKeyDown,
    onPaste,
    onDrop,
    onDragOver,
    onDragLeave,
    onScroll,
    theme = 'dark',
    format = 'markdown',
    readOnly = false,
    lineNumbers = false,
    spellcheck = false,
    placeholder = 'Type your markdown here... (try "/" for commands)',
    noteId = null,
}, ref) {
    const containerRef = useRef(null);
    const viewRef = useRef(null);
    const isApplyingExternalRef = useRef(false);
    const lastEmittedValueRef = useRef(typeof value === 'string' ? value : '');
    const scrollRafRef = useRef(null);

    const onChangeRef = useRef(onChange);
    const onKeyDownRef = useRef(onKeyDown);
    const onPasteRef = useRef(onPaste);
    const onDropRef = useRef(onDrop);
    const onDragOverRef = useRef(onDragOver);
    const onDragLeaveRef = useRef(onDragLeave);
    const onScrollRef = useRef(onScroll);
    const formatRef = useRef(format);

    const themeCompRef = useRef(new Compartment());
    const langCompRef = useRef(new Compartment());
    const lineNumCompRef = useRef(new Compartment());
    const readOnlyCompRef = useRef(new Compartment());
    const placeholderCompRef = useRef(new Compartment());
    const spellcheckCompRef = useRef(new Compartment());

    useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
    useEffect(() => { onKeyDownRef.current = onKeyDown; }, [onKeyDown]);
    useEffect(() => { onPasteRef.current = onPaste; }, [onPaste]);
    useEffect(() => { onDropRef.current = onDrop; }, [onDrop]);
    useEffect(() => { onDragOverRef.current = onDragOver; }, [onDragOver]);
    useEffect(() => { onDragLeaveRef.current = onDragLeave; }, [onDragLeave]);
    useEffect(() => { onScrollRef.current = onScroll; }, [onScroll]);
    useEffect(() => { formatRef.current = format; }, [format]);

    const buildExtensions = useRef((cfg) => [
        history(),
        drawSelection(),
        dropCursor(),
        indentOnInput(),
        bracketMatching(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        EditorView.lineWrapping,
        search({ top: true }),
        themeCompRef.current.of(
            syntaxHighlighting(cfg.theme === 'light' ? softLightHighlight : obsidianDarkHighlight)
        ),
        langCompRef.current.of(cfg.format === 'markdown' ? markdown() : []),
        lineNumCompRef.current.of(
            cfg.lineNumbers ? [cmLineNumbers(), highlightActiveLineGutter()] : []
        ),
        readOnlyCompRef.current.of([
            EditorState.readOnly.of(Boolean(cfg.readOnly)),
            EditorView.editable.of(!cfg.readOnly),
        ]),
        placeholderCompRef.current.of(cfg.placeholder ? cmPlaceholder(cfg.placeholder) : []),
        spellcheckCompRef.current.of(
            EditorView.contentAttributes.of({
                spellcheck: cfg.spellcheck ? 'true' : 'false',
                autocorrect: cfg.spellcheck ? 'on' : 'off',
                autocapitalize: cfg.spellcheck ? 'sentences' : 'off',
            })
        ),
        createAutoCloseExtension(),
        EditorView.domEventHandlers({
            keydown(event) {
                if (onKeyDownRef.current) {
                    const handled = onKeyDownRef.current(event);
                    if (handled || event.defaultPrevented) {
                        return true;
                    }
                }
                return false;
            },
            paste(event) {
                if (onPasteRef.current) {
                    onPasteRef.current(event);
                    if (event.defaultPrevented) return true;
                }
                return false;
            },
            drop(event) {
                if (onDropRef.current) {
                    onDropRef.current(event);
                    if (event.defaultPrevented) return true;
                }
                return false;
            },
            dragover(event) {
                if (onDragOverRef.current) {
                    onDragOverRef.current(event);
                }
                return false;
            },
            dragleave(event) {
                if (onDragLeaveRef.current) {
                    onDragLeaveRef.current(event);
                }
                return false;
            },
        }),
        keymap.of([
            {
                key: 'Enter',
                run: (view) => (formatRef.current === 'markdown' ? handleSmartNewline(view) : false),
            },
            ...searchKeymap,
            ...historyKeymap,
            indentWithTab,
            ...defaultKeymap,
        ]),
        EditorView.updateListener.of((update) => {
            if (!update.docChanged || isApplyingExternalRef.current) return;
            const nextValue = update.state.doc.toString();
            lastEmittedValueRef.current = nextValue;
            const sel = update.state.selection.main;
            onChangeRef.current?.(nextValue, {
                selectionStart: sel.from,
                selectionEnd: sel.to,
            });
        }),
    ]);

    const prevNoteIdRef = useRef(noteId);

    // Mount CodeMirror view once
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return undefined;

        const initialDoc = typeof value === 'string' ? value : '';
        lastEmittedValueRef.current = initialDoc;

        const state = EditorState.create({
            doc: initialDoc,
            extensions: buildExtensions.current({
                theme,
                format,
                lineNumbers,
                readOnly,
                placeholder,
                spellcheck,
            }),
        });

        const view = new EditorView({ state, parent: container });
        viewRef.current = view;

        const scroller = view.scrollDOM;
        const handleScroll = () => {
            if (scrollRafRef.current !== null) return;
            scrollRafRef.current = window.requestAnimationFrame(() => {
                scrollRafRef.current = null;
                onScrollRef.current?.({
                    target: scroller,
                    scrollTop: scroller.scrollTop,
                    scrollHeight: scroller.scrollHeight,
                    clientHeight: scroller.clientHeight,
                });
            });
        };

        scroller.addEventListener('scroll', handleScroll, { passive: true });

        return () => {
            if (scrollRafRef.current !== null) {
                window.cancelAnimationFrame(scrollRafRef.current);
                scrollRafRef.current = null;
            }
            scroller.removeEventListener('scroll', handleScroll);
            view.destroy();
            viewRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Reset state (and undo history) cleanly when switching notes
    useEffect(() => {
        const view = viewRef.current;
        if (!view || prevNoteIdRef.current === noteId) return;
        prevNoteIdRef.current = noteId;

        const nextDoc = typeof value === 'string' ? value : '';
        lastEmittedValueRef.current = nextDoc;
        isApplyingExternalRef.current = true;
        try {
            const newState = EditorState.create({
                doc: nextDoc,
                extensions: buildExtensions.current({
                    theme,
                    format,
                    lineNumbers,
                    readOnly,
                    placeholder,
                    spellcheck,
                }),
            });
            view.setState(newState);
            view.scrollDOM.scrollTop = 0;
        } finally {
            isApplyingExternalRef.current = false;
        }
    }, [noteId, value, theme, format, lineNumbers, readOnly, placeholder, spellcheck]);

    // Sync external value changes without triggering an infinite loop
    useEffect(() => {
        const view = viewRef.current;
        if (!view) return;
        const nextDoc = typeof value === 'string' ? value : '';
        if (nextDoc === lastEmittedValueRef.current) return;
        const currentDoc = view.state.doc.toString();
        if (nextDoc === currentDoc) {
            lastEmittedValueRef.current = nextDoc;
            return;
        }

        const sel = view.state.selection.main;
        const anchor = clampPos(sel.anchor, nextDoc.length);
        const head = clampPos(sel.head, nextDoc.length);

        isApplyingExternalRef.current = true;
        lastEmittedValueRef.current = nextDoc;
        try {
            view.dispatch({
                changes: { from: 0, to: currentDoc.length, insert: nextDoc },
                selection: { anchor, head },
                annotations: Transaction.remote.of(true),
            });
        } finally {
            isApplyingExternalRef.current = false;
        }
    }, [value]);

    // Reconfigure compartments when options change
    useEffect(() => {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch({
            effects: themeCompRef.current.reconfigure(
                syntaxHighlighting(theme === 'light' ? softLightHighlight : obsidianDarkHighlight)
            ),
        });
    }, [theme]);

    useEffect(() => {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch({
            effects: langCompRef.current.reconfigure(format === 'markdown' ? markdown() : []),
        });
    }, [format]);

    useEffect(() => {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch({
            effects: lineNumCompRef.current.reconfigure(
                lineNumbers ? [cmLineNumbers(), highlightActiveLineGutter()] : []
            ),
        });
    }, [lineNumbers]);

    useEffect(() => {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch({
            effects: readOnlyCompRef.current.reconfigure([
                EditorState.readOnly.of(Boolean(readOnly)),
                EditorView.editable.of(!readOnly),
            ]),
        });
    }, [readOnly]);

    useEffect(() => {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch({
            effects: placeholderCompRef.current.reconfigure(
                placeholder ? cmPlaceholder(placeholder) : []
            ),
        });
    }, [placeholder]);

    useEffect(() => {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch({
            effects: spellcheckCompRef.current.reconfigure(
                EditorView.contentAttributes.of({
                    spellcheck: spellcheck ? 'true' : 'false',
                    autocorrect: spellcheck ? 'on' : 'off',
                    autocapitalize: spellcheck ? 'sentences' : 'off',
                })
            ),
        });
    }, [spellcheck]);

    useImperativeHandle(ref, () => ({
        focus() {
            viewRef.current?.focus();
        },
        get value() {
            return viewRef.current ? viewRef.current.state.doc.toString() : '';
        },
        get selectionStart() {
            return viewRef.current ? viewRef.current.state.selection.main.from : 0;
        },
        get selectionEnd() {
            return viewRef.current ? viewRef.current.state.selection.main.to : 0;
        },
        setSelectionRange(start, end) {
            const view = viewRef.current;
            if (!view) return;
            const len = view.state.doc.length;
            const anchor = clampPos(start, len);
            const head = clampPos(end, len);
            view.dispatch({
                selection: { anchor, head },
                scrollIntoView: true,
            });
        },
        get scrollTop() {
            return viewRef.current ? viewRef.current.scrollDOM.scrollTop : 0;
        },
        set scrollTop(val) {
            if (viewRef.current) {
                viewRef.current.scrollDOM.scrollTop = Number.isFinite(val) ? val : 0;
            }
        },
        get scrollHeight() {
            return viewRef.current ? viewRef.current.scrollDOM.scrollHeight : 0;
        },
        get clientHeight() {
            return viewRef.current ? viewRef.current.scrollDOM.clientHeight : 0;
        },
        insertText(text, cursorOffset) {
            const view = viewRef.current;
            if (!view || view.state.readOnly) return;
            const insert = typeof text === 'string' ? text : '';
            const sel = view.state.selection.main;
            const cursorPos = typeof cursorOffset === 'number'
                ? sel.from + cursorOffset
                : sel.from + insert.length;
            view.dispatch({
                changes: { from: sel.from, to: sel.to, insert },
                selection: { anchor: clampPos(cursorPos, view.state.doc.length + insert.length) },
                scrollIntoView: true,
            });
            view.focus();
        },
        wrapSelection(prefix, suffix = prefix, placeholderText = '') {
            const view = viewRef.current;
            if (!view || view.state.readOnly) return;
            const p = typeof prefix === 'string' ? prefix : '';
            const s = typeof suffix === 'string' ? suffix : '';
            const sel = view.state.selection.main;
            const selected = view.state.doc.sliceString(sel.from, sel.to);
            const middle = selected || placeholderText;
            const inserted = `${p}${middle}${s}`;
            const nextAnchor = sel.from + p.length;
            const nextHead = nextAnchor + middle.length;
            view.dispatch({
                changes: { from: sel.from, to: sel.to, insert: inserted },
                selection: selected
                    ? { anchor: sel.from + inserted.length }
                    : { anchor: nextAnchor, head: nextHead },
                scrollIntoView: true,
            });
            view.focus();
        },
        replaceSelection(text) {
            const view = viewRef.current;
            if (!view || view.state.readOnly) return;
            const insert = typeof text === 'string' ? text : '';
            const sel = view.state.selection.main;
            view.dispatch({
                changes: { from: sel.from, to: sel.to, insert },
                selection: { anchor: sel.from + insert.length },
                scrollIntoView: true,
            });
            view.focus();
        },
        replaceRange(from, to, text, cursorPos) {
            const view = viewRef.current;
            if (!view || view.state.readOnly) return;
            const len = view.state.doc.length;
            const safeFrom = clampPos(from, len);
            const safeTo = Math.max(safeFrom, clampPos(to, len));
            const insert = typeof text === 'string' ? text : '';
            const nextDocLen = len - (safeTo - safeFrom) + insert.length;
            const anchor = typeof cursorPos === 'number'
                ? clampPos(cursorPos, nextDocLen)
                : clampPos(safeFrom + insert.length, nextDocLen);
            view.dispatch({
                changes: { from: safeFrom, to: safeTo, insert },
                selection: { anchor },
                scrollIntoView: true,
            });
            view.focus();
        },
        openSearch() {
            const view = viewRef.current;
            if (!view) return;
            openSearchPanel(view);
        },
        getElement() {
            return viewRef.current ? viewRef.current.contentDOM : null;
        },
        getCursorCoords() {
            const view = viewRef.current;
            if (!view) return null;
            return view.coordsAtPos(view.state.selection.main.from);
        },
    }), []);

    const wrapperClass = [
        'cm-editor-wrapper',
        format === 'text' ? 'cm-mode-text' : 'cm-mode-markdown',
        lineNumbers ? 'cm-has-gutter' : '',
    ].filter(Boolean).join(' ');

    return <div ref={containerRef} className={wrapperClass} />;
});

export default CodeEditor;
