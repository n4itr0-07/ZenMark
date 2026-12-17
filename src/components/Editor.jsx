import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Eye, Edit3, Columns, Download, Type, Hash, PanelLeftClose, PanelLeft, Copy, Check, Save, Loader2, Bold, Italic, Link, Code, List, Maximize2, Minimize2, Printer, Strikethrough, Heading2, Quote, Code2, Menu, Share2, Tag, X, Table, ListChecks, Image, Minus, Heading1, Lock, Unlock, ShieldCheck, HelpCircle, FileText, Clock, RotateCcw, Trash2, MoreVertical } from 'lucide-react';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import Mermaid from './Mermaid';
import { getNoteHistory } from '../lib/storage';

const getHeadings = (text) => {
    if (!text) return [];
    const lines = text.split('\n');
    const headings = [];
    let inCodeBlock = false;
    let h1Count = 0;
    let h2Count = 0;
    let h3Count = 0;
    
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line.startsWith('```')) {
            inCodeBlock = !inCodeBlock;
            continue;
        }
        if (inCodeBlock) continue;
        
        const match = lines[i].match(/^(#{1,3})\s+(.+)$/);
        if (match) {
            const level = match[1].length;
            let title = match[2].trim();
            // Strip any simple markdown formatting from title
            title = title.replace(/[*_`~]/g, '').replace(/\[\[([^\]]+)\]\]/g, '$1');
            
            let id = '';
            if (level === 1) { h1Count++; id = `heading-h1-${h1Count}`; }
            else if (level === 2) { h2Count++; id = `heading-h2-${h2Count}`; }
            else if (level === 3) { h3Count++; id = `heading-h3-${h3Count}`; }
            
            headings.push({ level, title, id, lineIndex: i });
        }
    }
    return headings;
};

const TAG_COLORS = [
    '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b',
    '#10b981', '#ef4444', '#06b6d4', '#f97316',
];

const getTagColor = (tag) => {
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
        hash = tag.charCodeAt(i) + ((hash << 5) - hash);
    }
    return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
};

const SLASH_COMMANDS = [
    { id: 'h1', icon: Heading1, label: 'Heading 1', desc: 'Large heading', insert: '# ' },
    { id: 'h2', icon: Heading2, label: 'Heading 2', desc: 'Medium heading', insert: '## ' },
    { id: 'list', icon: List, label: 'Bullet List', desc: 'Unordered list', insert: '- ' },
    { id: 'checklist', icon: ListChecks, label: 'Checklist', desc: 'Task list', insert: '- [ ] ' },
    { id: 'code', icon: Code2, label: 'Code Block', desc: 'Fenced code block', insert: '```\n\n```', cursorOffset: 4 },
    { id: 'table', icon: Table, label: 'Table', desc: 'Insert table', insert: '| Column 1 | Column 2 | Column 3 |\n|----------|----------|----------|\n| Cell 1   | Cell 2   | Cell 3   |\n' },
    { id: 'divider', icon: Minus, label: 'Divider', desc: 'Horizontal rule', insert: '\n---\n' },
    { id: 'quote', icon: Quote, label: 'Blockquote', desc: 'Quote text', insert: '> ' },
    { id: 'image', icon: Image, label: 'Image', desc: 'Image link', insert: '![alt text](url)' },
    { id: 'link', icon: Link, label: 'Link', desc: 'Hyperlink', insert: '[link text](url)' },
];

const Editor = ({ activeNote, onUpdateNote, onDownload, onToggleSidebar, sidebarVisible, saveStatus = 'saved', theme = 'dark', focusMode = false, onToggleFocusMode, onDuplicate, onPrint, isMobile = false, onShare, onOpenShortcuts, notes = [], onNavigateToNote, onLockNote, isLocked = false, isLockedAndNotUnlocked = false, onUnlockNoteInMemory, onCreateNote, onRestoreNote, onDeleteNote, onLockSession, onPermanentlyUnlockNote }) => {
    const [viewMode, setViewMode] = useState('split');
    const [copiedCode, setCopiedCode] = useState(null);
    const [tagInput, setTagInput] = useState('');
    const [showTagInput, setShowTagInput] = useState(false);
    const [showTablePicker, setShowTablePicker] = useState(false);
    const [hoveredCell, setHoveredCell] = useState(null);
    const textareaRef = useRef(null);
    const fileInputRef = useRef(null);
    const previewRef = useRef(null);
    const activeScrollSource = useRef(null);
    const scrollTimeoutRef = useRef(null);
    const tagInputRef = useRef(null);
    const slashMenuRef = useRef(null);
    const wikiMenuRef = useRef(null);

    const [slashMenu, setSlashMenu] = useState({ show: false, filter: '', index: 0, pos: 0 });
    const [wikiMenu, setWikiMenu] = useState({ show: false, filter: '', index: 0, pos: 0 });
    const [showBottomPanel, setShowBottomPanel] = useState(false);
    const [bottomPanelTab, setBottomPanelTab] = useState('backlinks');
    const [historySnapshots, setHistorySnapshots] = useState([]);
    const [compareSnapshot, setCompareSnapshot] = useState(null);
    const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
    const [showTOC, setShowTOC] = useState(false);
    const [activeHeadingId, setActiveHeadingId] = useState(null);
    const [shake, setShake] = useState(false);
    const [unlockError, setUnlockError] = useState(false);
    const [isInputFocused, setIsInputFocused] = useState(false);
    const [showTrashBanner, setShowTrashBanner] = useState(false);
    const [showMobileActions, setShowMobileActions] = useState(false);

    useEffect(() => {
        setUnlockError(false);
        setShake(false);
        setIsInputFocused(false);
        setShowMobileActions(false);
        setShowTablePicker(false);
    }, [activeNote?.id]);

    useEffect(() => {
        if (!showMobileActions && !showTablePicker) return;
        const handleEscape = (e) => {
            if (e.key === 'Escape') {
                setShowMobileActions(false);
                setShowTablePicker(false);
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [showMobileActions, showTablePicker]);

    const activeNoteId = activeNote?.id;
    const activeNoteDeletedAt = activeNote?.deletedAt;
    const activeNoteFormat = activeNote?.format;

    useEffect(() => {
        if (activeNoteId && activeNoteDeletedAt) {
            setShowTrashBanner(true);
            const timer = setTimeout(() => {
                setShowTrashBanner(false);
            }, 6000); // disappear after 6 seconds
            return () => clearTimeout(timer);
        } else {
            setShowTrashBanner(false);
        }
    }, [activeNoteId, activeNoteDeletedAt]);

    useEffect(() => {
        if (!activeNoteId) {
            setHistorySnapshots([]);
            return;
        }
        
        let active = true;
        const loadHistory = async () => {
            try {
                const snapshots = await getNoteHistory(activeNoteId);
                if (active) {
                    setHistorySnapshots(snapshots);
                }
            } catch (err) {
                console.error("Failed to load note history", err);
            }
        };
        loadHistory();
        return () => { active = false; };
    }, [activeNoteId, showBottomPanel, bottomPanelTab]);

    const handleCompareHistory = (snapshot) => {
        setCompareSnapshot(snapshot);
        setIsCompareModalOpen(true);
    };

    const handleToggleCheckbox = (index) => {
        if (!activeNote || activeNote.deletedAt) return;
        
        const lines = activeNote.content.split('\n');
        let currentIndex = 0;
        let inCodeBlock = false;
        const checkboxRegex = /^(\s*([-*+]|\d+\.)\s+\[)([ xX])(\]\s+(.*))$/;
        
        const newLines = lines.map(line => {
            const trimmed = line.trim();
            if (trimmed.startsWith('```')) {
                inCodeBlock = !inCodeBlock;
            }
            
            if (!inCodeBlock) {
                const match = line.match(checkboxRegex);
                if (match) {
                    if (currentIndex === index) {
                        const currentStatus = match[3];
                        const newStatus = (currentStatus === ' ' || currentStatus === '') ? 'x' : ' ';
                        line = `${match[1]}${newStatus}${match[4]}`;
                    }
                    currentIndex++;
                }
            }
            return line;
        });
        
        onUpdateNote({
            ...activeNote,
            content: newLines.join('\n')
        });
    };

    const computeLineDiff = (oldText, newText) => {
        const oldLines = oldText ? oldText.split('\n') : [];
        const newLines = newText ? newText.split('\n') : [];
        
        const m = oldLines.length;
        const n = newLines.length;
        
        if (m * n > 1500000) {
            const diff = [];
            const maxLen = Math.max(m, n);
            for (let idx = 0; idx < maxLen; idx++) {
                if (idx < m && idx < n) {
                    if (oldLines[idx] === newLines[idx]) {
                        diff.push({ type: 'unchanged', text: oldLines[idx] });
                    } else {
                        diff.push({ type: 'removed', text: oldLines[idx] });
                        diff.push({ type: 'added', text: newLines[idx] });
                    }
                } else if (idx < m) {
                    diff.push({ type: 'removed', text: oldLines[idx] });
                } else {
                    diff.push({ type: 'added', text: newLines[idx] });
                }
            }
            return diff;
        }
        
        const dp = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));
        
        for (let i = 1; i <= m; i++) {
            for (let j = 1; j <= n; j++) {
                if (oldLines[i - 1] === newLines[j - 1]) {
                    dp[i][j] = dp[i - 1][j - 1] + 1;
                } else {
                    dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
                }
            }
        }
        
        const diff = [];
        let i = m, j = n;
        while (i > 0 || j > 0) {
            if (i > 0 && j > 0 && oldLines[i - 1] === newLines[j - 1]) {
                diff.unshift({ type: 'unchanged', text: oldLines[i - 1] });
                i--;
                j--;
            } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
                diff.unshift({ type: 'added', text: newLines[j - 1] });
                j--;
            } else {
                diff.unshift({ type: 'removed', text: oldLines[i - 1] });
                i--;
            }
        }
        
        return diff;
    };

    const backlinks = useMemo(() => {
        if (!activeNote || !activeNote.title) return [];
        const currentTitle = activeNote.title.toLowerCase();

        return notes.filter(note => {
            if (note.id === activeNote.id) return false;
            if (note.locked) return false;

            const content = note.content || '';
            const wikiLinkRegex = /\[\[([^\]]+)\]\]/g;
            let match;
            while ((match = wikiLinkRegex.exec(content)) !== null) {
                if (match[1].trim().toLowerCase() === currentTitle) {
                    return true;
                }
            }
            return false;
        });
    }, [notes, activeNote]);

    const getBacklinkSnippet = (content, targetTitle) => {
        if (!content || !targetTitle) return '';
        const regex = new RegExp(`\\[\\[(${targetTitle})\\]\\]`, 'i');
        const match = content.match(regex);
        if (!match) return '';

        const index = match.index;
        const start = Math.max(0, index - 40);
        const end = Math.min(content.length, index + match[0].length + 40);

        let snippet = content.substring(start, end);
        if (start > 0) snippet = '...' + snippet;
        if (end < content.length) snippet = snippet + '...';

        return snippet;
    };

    const renderBacklinkSnippet = (content, targetTitle) => {
        const snippet = getBacklinkSnippet(content, targetTitle);
        if (!snippet) return '';

        const parts = snippet.split(new RegExp(`(\\[\\[${targetTitle}\\]\\])`, 'gi'));
        return parts.map((part, i) => {
            if (part.toLowerCase() === `[[${targetTitle.toLowerCase()}]]`) {
                return (
                    <mark
                        key={i}
                        style={{
                            background: 'rgba(59, 130, 246, 0.25)',
                            color: 'var(--primary-color)',
                            padding: '0 2px',
                            borderRadius: '2px',
                            fontWeight: 500,
                        }}
                    >
                        {part}
                    </mark>
                );
            }
            return part;
        });
    };

    // Calculate word, character, line count, and reading time
    const { wordCount, charCount, lineCount, readingTime } = useMemo(() => {
        if (!activeNote?.content) return { wordCount: 0, charCount: 0, lineCount: 0, readingTime: '0 min' };

        const content = activeNote.content;

        // Character count (including spaces and newlines)
        const chars = content.length;

        // Line count
        const lines = content.split('\n').length;

        // Word count - match actual words (alphanumeric sequences)
        const wordMatches = content.match(/\b[\w']+\b/g);
        const words = wordMatches ? wordMatches.length : 0;

        // Reading time (average 200 words per minute)
        const minutes = Math.ceil(words / 200);
        const readTime = minutes < 1 ? '< 1 min' : `${minutes} min read`;

        return { wordCount: words, charCount: chars, lineCount: lines, readingTime: readTime };
    }, [activeNote?.content]);

    // Handle responsiveness
    useEffect(() => {
        const handleResize = () => {
            if (window.innerWidth < 768 && viewMode === 'split') {
                setViewMode('edit');
            }
        };
        window.addEventListener('resize', handleResize);
        handleResize();
        return () => window.removeEventListener('resize', handleResize);
    }, [viewMode]);

    // Reset view mode when switching notes
    useEffect(() => {
        if (activeNoteId) {
            const fmt = activeNoteFormat || 'markdown';
            if (fmt === 'text') {
                setViewMode(prev => (prev === 'split' || prev === 'preview' ? 'edit' : prev));
            }
        }
    }, [activeNoteId, activeNoteFormat]);

    const handleCopyCode = async (code, id) => {
        try {
            await navigator.clipboard.writeText(code);
            setCopiedCode(id);
            setTimeout(() => setCopiedCode(null), 2000);
        } catch (err) {
            console.error('Failed to copy:', err);
        }
    };

    const noteFormat = activeNote?.format || 'markdown';
    const noteTags = Array.isArray(activeNote?.tags) ? activeNote.tags : [];

    const onEditField = useCallback((field, value) => {
        if (!activeNote) return;
        onUpdateNote({
            ...activeNote,
            [field]: value,
            updatedAt: new Date().toISOString(),
        });
    }, [activeNote, onUpdateNote]);

    const toggleFormat = () => {
        onEditField('format', noteFormat === 'markdown' ? 'text' : 'markdown');
    };

    const addTag = (raw) => {
        const tag = raw.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
        if (tag && !noteTags.includes(tag)) {
            onEditField('tags', [...noteTags, tag]);
        }
        setTagInput('');
    };

    const removeTag = (tagToRemove) => {
        onEditField('tags', noteTags.filter(t => t !== tagToRemove));
    };

    const handleTagKeyDown = (e) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            addTag(tagInput);
        } else if (e.key === 'Backspace' && !tagInput && noteTags.length > 0) {
            removeTag(noteTags[noteTags.length - 1]);
        } else if (e.key === 'Escape') {
            setShowTagInput(false);
            setTagInput('');
        }
    };

    const filteredSlashCommands = useMemo(() => {
        if (!slashMenu.filter) return SLASH_COMMANDS;
        const f = slashMenu.filter.toLowerCase();
        return SLASH_COMMANDS.filter(cmd =>
            cmd.label.toLowerCase().includes(f) || cmd.desc.toLowerCase().includes(f)
        );
    }, [slashMenu.filter]);

    const insertSlashCommand = useCallback((cmd) => {
        const textarea = textareaRef.current;
        if (!textarea) return;

        const text = activeNote.content;
        const slashStart = slashMenu.pos;
        const slashEnd = textarea.selectionStart;

        const before = text.substring(0, slashStart);
        const after = text.substring(slashEnd);
        const newText = before + cmd.insert + after;
        const cursorPos = cmd.cursorOffset
            ? slashStart + cmd.cursorOffset
            : slashStart + cmd.insert.length;

        onEditField('content', newText);
        setSlashMenu({ show: false, filter: '', index: 0, pos: 0 });

        setTimeout(() => {
            textarea.focus();
            textarea.setSelectionRange(cursorPos, cursorPos);
        }, 0);
    }, [activeNote?.content, slashMenu.pos, onEditField]);

    const filteredWikiNotes = useMemo(() => {
        const f = wikiMenu.filter.toLowerCase();
        const matches = notes.filter(n => n.title.toLowerCase().includes(f));
        
        const exactExists = notes.some(n => n.title.toLowerCase() === f);
        if (f.trim() && !exactExists) {
            return [...matches, { id: 'create-new', title: `Create new note: "${wikiMenu.filter.trim()}"`, isCreationOption: true, newTitle: wikiMenu.filter.trim() }];
        }
        return matches;
    }, [notes, wikiMenu.filter]);

    const insertWikiLink = useCallback(async (option) => {
        const textarea = textareaRef.current;
        if (!textarea) return;

        const text = activeNote.content;
        const startPos = wikiMenu.pos;
        const endPos = textarea.selectionStart;

        const before = text.substring(0, startPos);
        const after = text.substring(endPos);

        let targetTitle = '';
        if (option.isCreationOption) {
            const newNote = await onCreateNote('blank', null, option.newTitle);
            if (newNote) {
                targetTitle = newNote.title;
            } else {
                targetTitle = option.newTitle;
            }
        } else {
            targetTitle = option.title;
        }

        const insertText = targetTitle + ']]';
        const newText = before + insertText + after;
        const cursorPos = startPos + insertText.length;

        onEditField('content', newText);
        setWikiMenu({ show: false, filter: '', index: 0, pos: 0 });

        setTimeout(() => {
            textarea.focus();
            textarea.setSelectionRange(cursorPos, cursorPos);
        }, 0);
    }, [activeNote?.content, wikiMenu.pos, onEditField, onCreateNote]);

    const handleContentChange = useCallback((e) => {
        const textarea = e.target;
        const value = textarea.value;
        const cursorPos = textarea.selectionStart;

        onEditField('content', value);

        if (slashMenu.show) {
            const typed = value.substring(slashMenu.pos, cursorPos);
            if (typed.includes(' ') || typed.includes('\n') || cursorPos <= slashMenu.pos) {
                setSlashMenu({ show: false, filter: '', index: 0, pos: 0 });
            } else {
                setSlashMenu(prev => ({ ...prev, filter: typed.replace('/', ''), index: 0 }));
            }
            return;
        }

        if (wikiMenu.show) {
            const typed = value.substring(wikiMenu.pos, cursorPos);
            if (typed.includes('\n') || typed.includes(']') || cursorPos <= wikiMenu.pos) {
                setWikiMenu({ show: false, filter: '', index: 0, pos: 0 });
            } else {
                setWikiMenu(prev => ({ ...prev, filter: typed, index: 0 }));
            }
            return;
        }

        const lineStart = value.lastIndexOf('\n', cursorPos - 2) + 1;
        const lineBeforeCursor = value.substring(lineStart, cursorPos);
        if (lineBeforeCursor.endsWith('[[') && noteFormat === 'markdown') {
            setWikiMenu({ show: true, filter: '', index: 0, pos: cursorPos });
        } else if (lineBeforeCursor === '/' && noteFormat === 'markdown') {
            setSlashMenu({ show: true, filter: '', index: 0, pos: cursorPos - 1 });
        }
    }, [slashMenu.show, slashMenu.pos, wikiMenu.show, wikiMenu.pos, noteFormat, onEditField]);

    const handleSlashKeyDown = useCallback((e) => {
        if (!slashMenu.show) return false;
        const cmds = filteredSlashCommands;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSlashMenu(prev => ({ ...prev, index: (prev.index + 1) % cmds.length }));
            return true;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSlashMenu(prev => ({ ...prev, index: (prev.index - 1 + cmds.length) % cmds.length }));
            return true;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            if (cmds.length > 0) {
                insertSlashCommand(cmds[slashMenu.index] || cmds[0]);
            }
            return true;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            setSlashMenu({ show: false, filter: '', index: 0, pos: 0 });
            return true;
        }
        return false;
    }, [slashMenu, filteredSlashCommands, insertSlashCommand]);

    const handleWikiKeyDown = useCallback((e) => {
        if (!wikiMenu.show) return false;
        const opts = filteredWikiNotes;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setWikiMenu(prev => ({ ...prev, index: opts.length > 0 ? (prev.index + 1) % opts.length : 0 }));
            return true;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            setWikiMenu(prev => ({ ...prev, index: opts.length > 0 ? (prev.index - 1 + opts.length) % opts.length : 0 }));
            return true;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            if (opts.length > 0) {
                insertWikiLink(opts[wikiMenu.index] || opts[0]);
            }
            return true;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            setWikiMenu({ show: false, filter: '', index: 0, pos: 0 });
            return true;
        }
        return false;
    }, [wikiMenu, filteredWikiNotes, insertWikiLink]);

    const [isDragging, setIsDragging] = useState(false);

    const processImageFile = useCallback((file) => {
        if (!file || !file.type.startsWith('image/')) return;
        if (noteFormat !== 'markdown') return;
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new window.Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const maxW = 800;
                let w = img.width, h = img.height;
                if (w > maxW) { h = (h * maxW) / w; w = maxW; }
                canvas.width = w;
                canvas.height = h;
                canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                const dataUrl = canvas.toDataURL('image/webp', 0.8);

                const textarea = textareaRef.current;
                if (!textarea) return;
                const pos = textarea.selectionStart;
                const text = activeNote.content;
                const imgMd = `\n![${file.name || 'image'}](${dataUrl})\n`;
                const newText = text.substring(0, pos) + imgMd + text.substring(pos);
                onEditField('content', newText);

                setTimeout(() => {
                    const newPos = pos + imgMd.length;
                    textarea.focus();
                    textarea.setSelectionRange(newPos, newPos);
                }, 0);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }, [activeNote?.content, onEditField, noteFormat]);

    const handlePaste = useCallback((e) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of items) {
            if (item.type.startsWith('image/')) {
                e.preventDefault();
                processImageFile(item.getAsFile());
                return;
            }
        }
    }, [processImageFile]);

    const handleDrop = useCallback((e) => {
        e.preventDefault();
        setIsDragging(false);
        const files = e.dataTransfer?.files;
        if (files?.length > 0) {
            for (const file of files) {
                if (file.type.startsWith('image/')) {
                    processImageFile(file);
                    return;
                }
            }
        }
    }, [processImageFile]);

    const insertFormatting = useCallback((prefix, suffix = prefix) => {
        const textarea = textareaRef.current;
        if (!textarea) return;

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const text = activeNote.content;
        const selectedText = text.substring(start, end);

        let newText;
        let newCursorPos;

        if (selectedText) {
            // Wrap selection
            newText = text.substring(0, start) + prefix + selectedText + suffix + text.substring(end);
            newCursorPos = end + prefix.length + suffix.length;
        } else {
            // Insert placeholder
            newText = text.substring(0, start) + prefix + suffix + text.substring(end);
            newCursorPos = start + prefix.length;
        }

        onEditField('content', newText);

        // Restore cursor position after state update
        setTimeout(() => {
            textarea.focus();
            textarea.setSelectionRange(newCursorPos, newCursorPos);
        }, 0);
    }, [activeNote?.content, onEditField]);

    // Formatting shortcuts
    const handleBold = useCallback(() => insertFormatting('**'), [insertFormatting]);
    const handleItalic = useCallback(() => insertFormatting('*'), [insertFormatting]);
    const handleLink = useCallback(() => insertFormatting('[', '](url)'), [insertFormatting]);
    const handleCode = useCallback(() => insertFormatting('`'), [insertFormatting]);
    const handleList = useCallback(() => insertFormatting('- ', ''), [insertFormatting]);
    const handleCodeBlock = useCallback(() => insertFormatting('```\n', '\n```'), [insertFormatting]);
    const handleStrikethrough = useCallback(() => insertFormatting('~~'), [insertFormatting]);
    const handleHeading = useCallback(() => insertFormatting('## ', ''), [insertFormatting]);
    const handleQuote = useCallback(() => insertFormatting('> ', ''), [insertFormatting]);

    const handleInsertTable = useCallback((rows, cols) => {
        let md = '\n';
        // Header Row
        md += '| ' + Array.from({ length: cols }, (_, i) => `Header ${i + 1}`).join(' | ') + ' |\n';
        // Separator Row
        md += '| ' + Array.from({ length: cols }, () => '---').join(' | ') + ' |\n';
        // Data Rows
        for (let r = 0; r < rows - 1; r++) {
            md += '| ' + Array.from({ length: cols }, () => 'Cell').join(' | ') + ' |\n';
        }
        md += '\n';

        insertFormatting(md, '');
        setShowTablePicker(false);
    }, [insertFormatting]);

    // Keyboard shortcuts for formatting
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (!activeNote || noteFormat !== 'markdown') return;

            // Ctrl/Cmd + B = Bold
            if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
                e.preventDefault();
                handleBold();
            }
            // Ctrl/Cmd + I = Italic
            if ((e.ctrlKey || e.metaKey) && e.key === 'i') {
                e.preventDefault();
                handleItalic();
            }
            // Ctrl/Cmd + K = Link
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault();
                handleLink();
            }
            // Ctrl/Cmd + Shift + C = Code Block (triple ticks)
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'C') {
                e.preventDefault();
                handleCodeBlock();
            }
            // Ctrl/Cmd + ` = Inline Code
            if ((e.ctrlKey || e.metaKey) && e.key === '`') {
                e.preventDefault();
                handleCode();
            }
            // Ctrl/Cmd + Shift + S = Strikethrough
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'S') {
                e.preventDefault();
                handleStrikethrough();
            }
            // Ctrl/Cmd + H = Heading
            if ((e.ctrlKey || e.metaKey) && e.key === 'h') {
                e.preventDefault();
                handleHeading();
            }
            // Ctrl/Cmd + Shift + Q = Quote
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'Q') {
                e.preventDefault();
                handleQuote();
            }
            // Ctrl/Cmd + Shift + L = List
            if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'L') {
                e.preventDefault();
                handleList();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [activeNote, noteFormat, handleBold, handleItalic, handleLink, handleCode, handleCodeBlock, handleStrikethrough, handleHeading, handleQuote, handleList]);

    const urlTransform = useCallback((url) => {
        if (url.startsWith('data:image/')) {
            return url;
        }
        return defaultUrlTransform(url);
    }, []);

    const handleEditorScroll = (e) => {
        if (activeScrollSource.current === 'preview') return;
        activeScrollSource.current = 'editor';

        const editor = e.target;
        const preview = previewRef.current;
        if (!editor || !preview) return;

        const maxEditorScroll = editor.scrollHeight - editor.clientHeight;
        const percentage = maxEditorScroll > 0 ? editor.scrollTop / maxEditorScroll : 0;

        preview.scrollTop = percentage * (preview.scrollHeight - preview.clientHeight);

        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = setTimeout(() => {
            activeScrollSource.current = null;
        }, 100);
    };

    const handlePreviewScroll = (e) => {
        if (activeScrollSource.current === 'editor') return;
        activeScrollSource.current = 'preview';

        const preview = e.target;
        const editor = textareaRef.current;
        if (!editor || !preview) return;

        const maxPreviewScroll = preview.scrollHeight - preview.clientHeight;
        const percentage = maxPreviewScroll > 0 ? preview.scrollTop / maxPreviewScroll : 0;

        editor.scrollTop = percentage * (editor.scrollHeight - editor.clientHeight);

        if (showTOC) {
            const headings = getHeadings(activeNote.content);
            if (headings.length > 0) {
                let currentActive = headings[0].id;
                const containerRect = preview.getBoundingClientRect();
                
                for (const heading of headings) {
                    const el = preview.querySelector(`#${heading.id}`);
                    if (el) {
                        const rect = el.getBoundingClientRect();
                        if (rect.top - containerRect.top <= 120) {
                            currentActive = heading.id;
                        } else {
                            break;
                        }
                    }
                }
                setActiveHeadingId(currentActive);
            }
        }

        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = setTimeout(() => {
            activeScrollSource.current = null;
        }, 100);
    };

    const handleTOCClick = useCallback((heading) => {
        if (viewMode === 'edit') {
            const textarea = textareaRef.current;
            if (textarea && activeNote?.content) {
                textarea.focus();
                const lines = activeNote.content.split('\n');
                let charPos = 0;
                for (let i = 0; i < heading.lineIndex; i++) {
                    charPos += lines[i].length + 1;
                }
                textarea.setSelectionRange(charPos, charPos + lines[heading.lineIndex].length);
                const lineHeight = 25;
                textarea.scrollTop = Math.max(0, (heading.lineIndex - 5) * lineHeight);
            }
        } else {
            const previewEl = previewRef.current;
            if (previewEl) {
                const element = previewEl.querySelector(`#${heading.id}`);
                if (element) {
                    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    setActiveHeadingId(heading.id);
                }
            }
        }
    }, [viewMode, activeNote?.content]);

    if (!activeNote) {
        return (
            <div className="main-content" style={{ alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                <p>Select a note or create a new one to start writing.</p>
            </div>
        );
    }

    const handleInsertImageClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = (e) => {
        const files = e.target.files;
        if (files && files.length > 0) {
            const file = files[0];
            if (file.type.startsWith('image/')) {
                processImageFile(file);
            }
        }
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const showEditor = viewMode === 'edit' || viewMode === 'split' || noteFormat === 'text';
    const showPreview = noteFormat === 'markdown' && (viewMode === 'preview' || viewMode === 'split');
    const isSplit = viewMode === 'split' && noteFormat === 'markdown';

    // Custom components for ReactMarkdown
    // Language display names mapping
    const languageNames = {
        js: 'JavaScript',
        javascript: 'JavaScript',
        ts: 'TypeScript',
        typescript: 'TypeScript',
        jsx: 'JSX',
        tsx: 'TSX',
        py: 'Python',
        python: 'Python',
        java: 'Java',
        cpp: 'C++',
        'c++': 'C++',
        c: 'C',
        cs: 'C#',
        csharp: 'C#',
        php: 'PHP',
        rb: 'Ruby',
        ruby: 'Ruby',
        go: 'Go',
        rust: 'Rust',
        rs: 'Rust',
        swift: 'Swift',
        kotlin: 'Kotlin',
        kt: 'Kotlin',
        scala: 'Scala',
        sql: 'SQL',
        html: 'HTML',
        css: 'CSS',
        scss: 'SCSS',
        sass: 'Sass',
        less: 'Less',
        json: 'JSON',
        xml: 'XML',
        yaml: 'YAML',
        yml: 'YAML',
        md: 'Markdown',
        markdown: 'Markdown',
        bash: 'Bash',
        shell: 'Shell',
        sh: 'Shell',
        zsh: 'Zsh',
        powershell: 'PowerShell',
        ps1: 'PowerShell',
        dockerfile: 'Dockerfile',
        docker: 'Docker',
        nginx: 'Nginx',
        apache: 'Apache',
        graphql: 'GraphQL',
        r: 'R',
        matlab: 'MATLAB',
        perl: 'Perl',
        lua: 'Lua',
        dart: 'Dart',
        vue: 'Vue',
        svelte: 'Svelte',
        elixir: 'Elixir',
        erlang: 'Erlang',
        haskell: 'Haskell',
        clojure: 'Clojure',
        lisp: 'Lisp',
        scheme: 'Scheme',
        text: 'Text',
        plaintext: 'Plain Text',
        txt: 'Text',
    };

    const getLanguageDisplayName = (lang) => {
        if (!lang) return 'Code';
        const lower = lang.toLowerCase();
        return languageNames[lower] || lang.charAt(0).toUpperCase() + lang.slice(1);
    };

    let codeBlockCounter = 0;
    let checkboxCounter = 0;
    let h1Count = 0;
    let h2Count = 0;
    let h3Count = 0;

    const markdownComponents = {
        code({ inline, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const language = match ? match[1] : '';
            const codeString = String(children).replace(/\n$/, '');
            codeBlockCounter++;
            const codeId = `code-block-${codeBlockCounter}`;

            if (language && language.toLowerCase().trim() === 'mermaid') {
                return <Mermaid chart={codeString} theme={theme} />;
            }

            if (!inline && (language || codeString.includes('\n'))) {
                return (
                    <div style={{
                        position: 'relative',
                        margin: '1em 0',
                        borderRadius: '8px',
                        overflow: 'hidden',
                        border: '1px solid var(--border-subtle)',
                    }}>
                        {/* Code block header */}
                        <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '8px 12px',
                            background: 'var(--code-header)',
                            borderBottom: '1px solid var(--border-subtle)',
                        }}>
                            <span style={{
                                fontSize: '0.75rem',
                                fontWeight: 500,
                                color: 'var(--text-secondary)',
                                letterSpacing: '0.3px',
                            }}>
                                {getLanguageDisplayName(language)}
                            </span>
                            <button
                                onClick={(e) => {
                                    e.preventDefault();
                                    handleCopyCode(codeString, codeId);
                                }}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '4px 8px',
                                    background: copiedCode === codeId ? 'rgba(16, 185, 129, 0.1)' : 'transparent',
                                    border: `1px solid ${copiedCode === codeId ? 'var(--success)' : 'var(--border-subtle)'}`,
                                    borderRadius: '4px',
                                    color: copiedCode === codeId ? 'var(--success)' : 'var(--text-secondary)',
                                    cursor: 'pointer',
                                    fontSize: '0.75rem',
                                    transition: 'all 0.2s',
                                }}
                                title="Copy code"
                            >
                                {copiedCode === codeId ? (
                                    <>
                                        <Check size={12} />
                                        <span>Copied!</span>
                                    </>
                                ) : (
                                    <>
                                        <Copy size={12} />
                                        <span>Copy</span>
                                    </>
                                )}
                            </button>
                        </div>
                        <SyntaxHighlighter
                            style={theme === 'dark' ? oneDark : oneLight}
                            language={language || 'text'}
                            PreTag="div"
                            customStyle={{
                                margin: 0,
                                borderRadius: 0,
                                fontSize: '0.9em',
                                padding: '16px',
                            }}
                            {...props}
                        >
                            {codeString}
                        </SyntaxHighlighter>
                    </div>
                );
            }

            // Inline code
            return (
                <code style={{
                    background: 'var(--bg-card)',
                    padding: '0.2em 0.4em',
                    borderRadius: '4px',
                    fontSize: '0.9em',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-primary)',
                }} {...props}>
                    {children}
                </code>
            );
        },
        // Headings
        h1: ({ children }) => {
            h1Count++;
            return <h1 id={`heading-h1-${h1Count}`} style={{ fontSize: '2rem', fontWeight: 700, marginTop: '1.5em', marginBottom: '0.5em', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.3em' }}>{children}</h1>;
        },
        h2: ({ children }) => {
            h2Count++;
            return <h2 id={`heading-h2-${h2Count}`} style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '1.25em', marginBottom: '0.5em', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.3em' }}>{children}</h2>;
        },
        h3: ({ children }) => {
            h3Count++;
            return <h3 id={`heading-h3-${h3Count}`} style={{ fontSize: '1.25rem', fontWeight: 600, marginTop: '1em', marginBottom: '0.5em', color: 'var(--text-primary)' }}>{children}</h3>;
        },
        h4: ({ children }) => <h4 style={{ fontSize: '1rem', fontWeight: 600, marginTop: '1em', marginBottom: '0.5em', color: 'var(--text-primary)' }}>{children}</h4>,
        p: ({ children }) => {
            const processChildren = (kids) => {
                return React.Children.map(kids, child => {
                    if (typeof child !== 'string') return child;
                    const parts = child.split(/(\[\[[^\]]+\]\])/g);
                    if (parts.length === 1) return child;
                    return parts.map((part, i) => {
                        const wikiMatch = part.match(/^\[\[([^\]]+)\]\]$/);
                        if (wikiMatch) {
                            const linkTitle = wikiMatch[1];
                            const targetNote = notes.find(n => n.title.toLowerCase() === linkTitle.toLowerCase());
                            return (
                                <a
                                    key={i}
                                    href="#"
                                    className={`wiki-link ${targetNote ? '' : 'broken'}`}
                                    onClick={(e) => {
                                        e.preventDefault();
                                        if (targetNote && onNavigateToNote) {
                                            onNavigateToNote(targetNote.id);
                                        }
                                    }}
                                    title={targetNote ? `Go to: ${targetNote.title}` : `Note not found: ${linkTitle}`}
                                >
                                    {linkTitle}
                                </a>
                            );
                        }
                        return part;
                    });
                });
            };
            return <p style={{ marginBottom: '1em', lineHeight: 1.7, color: 'var(--text-primary)' }}>{processChildren(children)}</p>;
        },
        // Lists
        ul: ({ children }) => <ul style={{ paddingLeft: '2em', marginBottom: '1em' }}>{children}</ul>,
        ol: ({ children }) => <ol style={{ paddingLeft: '2em', marginBottom: '1em' }}>{children}</ol>,
        li: ({ children }) => <li style={{ marginBottom: '0.5em', color: 'var(--text-primary)' }}>{children}</li>,
        a: ({ href, children }) => (
            <a href={href} style={{ color: 'var(--primary-color)', textDecoration: 'none' }} target="_blank" rel="noopener noreferrer">{children}</a>
        ),
        // Blockquotes
        blockquote: ({ children }) => (
            <blockquote style={{
                borderLeft: '4px solid var(--primary-color)',
                paddingLeft: '16px',
                margin: '1em 0',
                color: 'var(--text-secondary)',
                background: 'var(--bg-card)',
                padding: '12px 16px',
                borderRadius: '0 8px 8px 0',
            }}>
                {children}
            </blockquote>
        ),
        // Strong/Bold
        strong: ({ children }) => <strong style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{children}</strong>,
        // Emphasis/Italic
        em: ({ children }) => <em style={{ fontStyle: 'italic' }}>{children}</em>,
        // Horizontal rule
        hr: () => <hr style={{ border: 'none', height: '1px', background: 'var(--border-subtle)', margin: '2em 0' }} />,
        // Tables
        table: ({ children }) => <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1em' }}>{children}</table>,
        th: ({ children }) => <th style={{ border: '1px solid var(--border-subtle)', padding: '8px 12px', background: 'var(--bg-card)', fontWeight: 600, textAlign: 'left', color: 'var(--text-primary)' }}>{children}</th>,
        td: ({ children }) => <td style={{ border: '1px solid var(--border-subtle)', padding: '8px 12px', color: 'var(--text-primary)' }}>{children}</td>,
        // Strikethrough
        del: ({ children }) => <del style={{ textDecoration: 'line-through', color: 'var(--text-muted)' }}>{children}</del>,
        // Task lists
        input: ({ checked, ...props }) => {
            const index = checkboxCounter++;
            return (
                <input
                    type="checkbox"
                    checked={checked}
                    style={{ marginRight: '8px', cursor: 'pointer' }}
                    onChange={() => handleToggleCheckbox(index)}
                    {...props}
                />
            );
        },
        // Images
        img: ({ src, alt }) => <img src={src} alt={alt} style={{ maxWidth: '100%', borderRadius: '8px', margin: '1em 0' }} />,
    };

    return (
        <div className="main-content">
            <div className="toolbar">
                <div className="toolbar-left">
                    <button
                        className="icon-btn"
                        onClick={onToggleSidebar}
                        title={isMobile ? 'Open Menu' : (sidebarVisible ? 'Hide Sidebar' : 'Show Sidebar')}
                    >
                        {isMobile ? <Menu size={16} /> : (sidebarVisible ? <PanelLeftClose size={16} /> : <PanelLeft size={16} />)}
                    </button>

                    <input
                        className="file-title-input note-title-input"
                        value={isLockedAndNotUnlocked ? (activeNote.title || '').replace(/^🔒\s*/, '') : activeNote.title}
                        onChange={(e) => onEditField('title', e.target.value)}
                        placeholder="Note Title"
                        disabled={isLockedAndNotUnlocked}
                    />
                </div>

                <div className="toolbar-right">
                    {!isMobile && (
                        <>
                            <button
                                className={`icon-btn ${noteFormat === 'markdown' ? 'active' : ''}`}
                                onClick={toggleFormat}
                                title={noteFormat === 'markdown' ? 'Switch to Plain Text' : 'Switch to Markdown'}
                                disabled={isLockedAndNotUnlocked}
                            >
                                {noteFormat === 'markdown' ? <Hash size={15} /> : <Type size={15} />}
                            </button>
                            <div className="toolbar-divider" />
                        </>
                    )}

                    <div className="view-mode-group">
                        <button
                            className={`icon-btn ${viewMode === 'edit' ? 'active' : ''}`}
                            onClick={() => setViewMode('edit')}
                            title="Edit Mode"
                            disabled={isLockedAndNotUnlocked}
                        >
                            <Edit3 size={15} />
                        </button>

                        {noteFormat === 'markdown' && (
                            <>
                                {!isMobile && (
                                    <button
                                        className={`icon-btn ${viewMode === 'split' ? 'active' : ''}`}
                                        onClick={() => setViewMode('split')}
                                        title="Split View"
                                        disabled={isLockedAndNotUnlocked}
                                    >
                                        <Columns size={15} />
                                    </button>
                                )}
                                <button
                                    className={`icon-btn ${viewMode === 'preview' ? 'active' : ''}`}
                                    onClick={() => setViewMode('preview')}
                                    title="Preview Mode"
                                    disabled={isLockedAndNotUnlocked}
                                >
                                    <Eye size={15} />
                                </button>
                            </>
                        )}
                    </div>

                    {!isMobile ? (
                        <>
                            <div className="toolbar-divider" />

                            <button
                                className="icon-btn"
                                onClick={() => onDownload(activeNote, noteFormat === 'markdown' ? 'md' : 'txt')}
                                title={`Download ${noteFormat === 'markdown' ? '.md' : '.txt'}`}
                                disabled={isLockedAndNotUnlocked}
                            >
                                <Download size={15} />
                            </button>
                            <button
                                className="icon-btn share-btn"
                                onClick={onShare}
                                title="Share Note"
                                disabled={isLockedAndNotUnlocked}
                            >
                                <Share2 size={15} />
                            </button>
                            {isLocked ? (
                                isLockedAndNotUnlocked ? (
                                    <button
                                        className="icon-btn active"
                                        onClick={() => {
                                            const pwdInput = document.querySelector('input[name="password"]');
                                            if (pwdInput) pwdInput.focus();
                                        }}
                                        title="This note is locked. Enter password below to unlock."
                                    >
                                        <Lock size={15} />
                                    </button>
                                ) : (
                                    <>
                                        <button
                                            className="icon-btn"
                                            onClick={() => onLockSession && onLockSession(activeNote.id)}
                                            title="Lock Session (encrypt and close note)"
                                        >
                                            <Unlock size={15} style={{ color: 'var(--success)' }} />
                                        </button>
                                        <button
                                            className="icon-btn"
                                            onClick={() => onPermanentlyUnlockNote && onPermanentlyUnlockNote(activeNote.id)}
                                            title="Remove Protection (permanently decrypt note)"
                                        >
                                            <ShieldCheck size={15} style={{ color: 'var(--primary-color)' }} />
                                        </button>
                                    </>
                                )
                            ) : (
                                <button
                                    className="icon-btn"
                                    onClick={onLockNote}
                                    title="Lock Note (encrypt with password)"
                                >
                                    <Unlock size={15} />
                                </button>
                            )}
                            <button
                                className={`icon-btn ${showTOC ? 'active' : ''}`}
                                onClick={() => setShowTOC(prev => !prev)}
                                title="Table of Contents"
                                disabled={isLockedAndNotUnlocked}
                            >
                                <List size={15} />
                            </button>
                            <button
                                className={`icon-btn ${showBottomPanel && bottomPanelTab === 'backlinks' ? 'active' : ''}`}
                                onClick={() => {
                                    if (showBottomPanel && bottomPanelTab === 'backlinks') {
                                        setShowBottomPanel(false);
                                    } else {
                                        setShowBottomPanel(true);
                                        setBottomPanelTab('backlinks');
                                    }
                                }}
                                title="Backlinks"
                                disabled={isLockedAndNotUnlocked}
                            >
                                <Link size={15} />
                            </button>
                            <button
                                className={`icon-btn ${showBottomPanel && bottomPanelTab === 'history' ? 'active' : ''}`}
                                onClick={() => {
                                    if (showBottomPanel && bottomPanelTab === 'history') {
                                        setShowBottomPanel(false);
                                    } else {
                                        setShowBottomPanel(true);
                                        setBottomPanelTab('history');
                                    }
                                }}
                                title="Version History"
                                disabled={isLockedAndNotUnlocked}
                            >
                                <Clock size={15} />
                            </button>
                            <button
                                className="icon-btn"
                                onClick={() => onDuplicate && onDuplicate(activeNote)}
                                title="Duplicate Note"
                                disabled={isLockedAndNotUnlocked}
                            >
                                <Copy size={15} />
                            </button>
                            <button
                                className="icon-btn"
                                onClick={onPrint}
                                title="Print Note"
                                disabled={isLockedAndNotUnlocked}
                            >
                                <Printer size={15} />
                            </button>
                            <button
                                className={`icon-btn ${focusMode ? 'active' : ''}`}
                                onClick={onToggleFocusMode}
                                title={focusMode ? 'Exit Focus Mode' : 'Focus Mode'}
                                disabled={isLockedAndNotUnlocked}
                            >
                                {focusMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                            </button>
                        </>
                    ) : (
                        <div style={{ position: 'relative' }}>
                            <button
                                className={`icon-btn ${showMobileActions ? 'active' : ''}`}
                                onClick={() => setShowMobileActions(prev => !prev)}
                                title="Note Actions"
                                aria-label="Note Actions"
                            >
                                <MoreVertical size={16} />
                            </button>
                            {showMobileActions && (
                                <>
                                    <div className="dropdown-backdrop" onClick={() => setShowMobileActions(false)} />
                                    <div className="dropdown-menu" style={{ minWidth: '195px' }}>
                                        <button
                                            className="dropdown-item"
                                            disabled={isLockedAndNotUnlocked}
                                            onClick={() => {
                                                toggleFormat();
                                                setShowMobileActions(false);
                                            }}
                                        >
                                            {noteFormat === 'markdown' ? <Type size={14} /> : <Hash size={14} />}
                                            <span>{noteFormat === 'markdown' ? 'Switch to Plain Text' : 'Switch to Markdown'}</span>
                                        </button>
                                        <button
                                            className={`dropdown-item ${showTOC ? 'active' : ''}`}
                                            disabled={isLockedAndNotUnlocked}
                                            onClick={() => {
                                                setShowTOC(prev => !prev);
                                                setShowMobileActions(false);
                                            }}
                                        >
                                            <List size={14} />
                                            <span>Table of Contents</span>
                                        </button>
                                        <button
                                            className={`dropdown-item ${showBottomPanel && bottomPanelTab === 'backlinks' ? 'active' : ''}`}
                                            disabled={isLockedAndNotUnlocked}
                                            onClick={() => {
                                                if (showBottomPanel && bottomPanelTab === 'backlinks') {
                                                    setShowBottomPanel(false);
                                                } else {
                                                    setShowBottomPanel(true);
                                                    setBottomPanelTab('backlinks');
                                                }
                                                setShowMobileActions(false);
                                            }}
                                        >
                                            <Link size={14} />
                                            <span>Backlinks ({backlinks.length})</span>
                                        </button>
                                        <button
                                            className={`dropdown-item ${showBottomPanel && bottomPanelTab === 'history' ? 'active' : ''}`}
                                            disabled={isLockedAndNotUnlocked}
                                            onClick={() => {
                                                if (showBottomPanel && bottomPanelTab === 'history') {
                                                    setShowBottomPanel(false);
                                                } else {
                                                    setShowBottomPanel(true);
                                                    setBottomPanelTab('history');
                                                }
                                                setShowMobileActions(false);
                                            }}
                                        >
                                            <Clock size={14} />
                                            <span>History ({historySnapshots.length})</span>
                                        </button>
                                        <div className="dropdown-divider" />
                                        <button
                                            className="dropdown-item"
                                            disabled={isLockedAndNotUnlocked}
                                            onClick={() => {
                                                onShare();
                                                setShowMobileActions(false);
                                            }}
                                        >
                                            <Share2 size={14} />
                                            <span>Share Note</span>
                                        </button>
                                        <button
                                            className="dropdown-item"
                                            disabled={isLockedAndNotUnlocked}
                                            onClick={() => {
                                                onDownload(activeNote, noteFormat === 'markdown' ? 'md' : 'txt');
                                                setShowMobileActions(false);
                                            }}
                                        >
                                            <Download size={14} />
                                            <span>Download {noteFormat === 'markdown' ? '.md' : '.txt'}</span>
                                        </button>
                                        <button
                                            className="dropdown-item"
                                            disabled={isLockedAndNotUnlocked}
                                            onClick={() => {
                                                onDuplicate && onDuplicate(activeNote);
                                                setShowMobileActions(false);
                                            }}
                                        >
                                            <Copy size={14} />
                                            <span>Duplicate Note</span>
                                        </button>
                                        <button
                                            className="dropdown-item"
                                            disabled={isLockedAndNotUnlocked}
                                            onClick={() => {
                                                onPrint();
                                                setShowMobileActions(false);
                                            }}
                                        >
                                            <Printer size={14} />
                                            <span>Print Note</span>
                                        </button>
                                        <div className="dropdown-divider" />
                                        {isLocked ? (
                                            isLockedAndNotUnlocked ? (
                                                <button
                                                    className="dropdown-item"
                                                    onClick={() => {
                                                        setShowMobileActions(false);
                                                        const pwdInput = document.querySelector('input[name="password"]');
                                                        if (pwdInput) pwdInput.focus();
                                                    }}
                                                >
                                                    <Lock size={14} />
                                                    <span>Unlock Note</span>
                                                </button>
                                            ) : (
                                                <>
                                                    <button
                                                        className="dropdown-item"
                                                        onClick={() => {
                                                            onLockSession && onLockSession(activeNote.id);
                                                            setShowMobileActions(false);
                                                        }}
                                                    >
                                                        <Lock size={14} />
                                                        <span>Lock Session</span>
                                                    </button>
                                                    <button
                                                        className="dropdown-item"
                                                        onClick={() => {
                                                            onPermanentlyUnlockNote && onPermanentlyUnlockNote(activeNote.id);
                                                            setShowMobileActions(false);
                                                        }}
                                                    >
                                                        <ShieldCheck size={14} />
                                                        <span>Remove Password</span>
                                                    </button>
                                                </>
                                            )
                                        ) : (
                                            <button
                                                className="dropdown-item"
                                                onClick={() => {
                                                    onLockNote();
                                                    setShowMobileActions(false);
                                                }}
                                            >
                                                <Lock size={14} />
                                                <span>Lock with Password</span>
                                            </button>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Formatting Toolbar - Only for Markdown */}
            {noteFormat === 'markdown' && showEditor && !isLockedAndNotUnlocked && (
                <div className="formatting-toolbar">
                    <button className="icon-btn" onClick={handleBold} title="Bold (Ctrl+B)">
                        <Bold size={14} />
                    </button>
                    <button className="icon-btn" onClick={handleItalic} title="Italic (Ctrl+I)">
                        <Italic size={14} />
                    </button>
                    <button className="icon-btn" onClick={handleStrikethrough} title="Strikethrough (Ctrl+Shift+S)">
                        <Strikethrough size={14} />
                    </button>
                    <div className="toolbar-divider" />
                    <button className="icon-btn" onClick={handleHeading} title="Heading (Ctrl+H)">
                        <Heading2 size={14} />
                    </button>
                    <button className="icon-btn" onClick={handleQuote} title="Quote (Ctrl+Shift+Q)">
                        <Quote size={14} />
                    </button>
                    <button className="icon-btn" onClick={handleList} title="List (Ctrl+Shift+L)">
                        <List size={14} />
                    </button>
                    <div className="toolbar-divider" />
                    <button className="icon-btn" onClick={handleLink} title="Link (Ctrl+K)">
                        <Link size={14} />
                    </button>
                    <button className="icon-btn" onClick={handleInsertImageClick} title="Insert Image">
                        <Image size={14} />
                    </button>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <button
                            className={`icon-btn ${showTablePicker ? 'active' : ''}`}
                            onClick={() => setShowTablePicker(!showTablePicker)}
                            title="Insert Table"
                        >
                            <Table size={14} />
                        </button>
                        {showTablePicker && (
                            <>
                                <div
                                    style={{ position: 'fixed', inset: 0, zIndex: 998 }}
                                    onClick={() => setShowTablePicker(false)}
                                />
                                <div
                                    style={{
                                        position: 'fixed',
                                        top: isMobile ? '100px' : '92px',
                                        left: '50%',
                                        transform: 'translateX(-50%)',
                                        background: 'var(--bg-elevated)',
                                        border: '1px solid var(--border-strong)',
                                        borderRadius: '8px',
                                        padding: '12px',
                                        boxShadow: 'var(--glass-shadow)',
                                        zIndex: 999,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: '8px',
                                    }}
                                >
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                                        {hoveredCell ? `${hoveredCell.r} x ${hoveredCell.c} Table` : 'Select Table Size'}
                                    </div>
                                    <div
                                        style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: '4px' }}
                                        onMouseLeave={() => setHoveredCell(null)}
                                    >
                                        {Array.from({ length: 64 }).map((_, idx) => {
                                            const r = Math.floor(idx / 8) + 1;
                                            const c = (idx % 8) + 1;
                                            const isHighlighted = hoveredCell && r <= hoveredCell.r && c <= hoveredCell.c;
                                            return (
                                                <div
                                                    key={idx}
                                                    onMouseEnter={() => setHoveredCell({ r, c })}
                                                    onClick={() => handleInsertTable(r, c)}
                                                    style={{
                                                        width: '16px',
                                                        height: '16px',
                                                        border: '1px solid var(--border-strong)',
                                                        borderRadius: '2px',
                                                        background: isHighlighted ? 'var(--primary-color)' : 'transparent',
                                                        cursor: 'pointer',
                                                    }}
                                                />
                                            );
                                        })}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                    <button className="icon-btn" onClick={handleCode} title="Inline Code (Ctrl+`)">
                        <Code size={14} />
                    </button>
                    <button className="icon-btn" onClick={handleCodeBlock} title="Code Block (Ctrl+Shift+C)">
                        <Code2 size={14} />
                    </button>
                </div>
            )}

            {activeNote.deletedAt && showTrashBanner && (
                <div className="trash-banner">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Trash2 size={16} color="var(--danger)" />
                        <span>This note is in the Trash. Edits are disabled.</span>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                        <button 
                            className="btn-secondary" 
                            onClick={() => onRestoreNote(activeNote.id)}
                            style={{ padding: '4px 12px', fontSize: '0.85rem', cursor: 'pointer' }}
                        >
                            Restore
                        </button>
                        <button 
                            className="btn-danger" 
                            onClick={() => onDeleteNote(activeNote.id)}
                            style={{ padding: '4px 12px', fontSize: '0.85rem', cursor: 'pointer' }}
                        >
                            Delete Permanently
                        </button>
                        <button
                            className="icon-btn"
                            onClick={() => setShowTrashBanner(false)}
                            style={{
                                padding: '4px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                opacity: 0.7,
                                cursor: 'pointer',
                                color: 'var(--text-primary)',
                                background: 'transparent',
                                border: 'none',
                                outline: 'none'
                            }}
                            title="Dismiss Banner"
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>
            )}

            {!isLockedAndNotUnlocked && (
                <div className="tag-bar">
                    <button
                        className={`icon-btn ${showTagInput ? 'active' : ''}`}
                        onClick={() => {
                            if (activeNote.deletedAt) return;
                            setShowTagInput(!showTagInput);
                            if (!showTagInput) {
                                setTimeout(() => tagInputRef.current?.focus(), 50);
                            }
                        }}
                        title="Tags"
                        style={{ flexShrink: 0 }}
                        disabled={!!activeNote.deletedAt}
                    >
                        <Tag size={12} />
                    </button>
                    {noteTags.map(tag => (
                        <span key={tag} className="tag-chip" style={{ '--tag-color': getTagColor(tag) }}>
                            {tag}
                            {!activeNote.deletedAt && (
                                <button
                                    className="tag-remove"
                                    onClick={() => removeTag(tag)}
                                    aria-label={`Remove tag ${tag}`}
                                >
                                    <X size={10} />
                                </button>
                            )}
                        </span>
                    ))}
                    {showTagInput && (
                        <input
                            ref={tagInputRef}
                            type="text"
                            className="tag-input"
                            placeholder="Add tag..."
                            value={tagInput}
                            onChange={(e) => setTagInput(e.target.value)}
                            onKeyDown={handleTagKeyDown}
                            onBlur={() => {
                                if (tagInput.trim()) addTag(tagInput);
                                setShowTagInput(false);
                            }}
                            maxLength={24}
                        />
                    )}
                    {!showTagInput && noteTags.length === 0 && !activeNote.deletedAt && (
                        <span
                            style={{ fontSize: '0.75rem', color: 'var(--text-muted)', cursor: 'pointer' }}
                            onClick={() => {
                                setShowTagInput(true);
                                setTimeout(() => tagInputRef.current?.focus(), 50);
                            }}
                        >
                            Add tags...
                        </span>
                    )}
                </div>
            )}

            <div className="editor-preview-container" style={{
                flex: 1,
                display: 'flex',
                overflow: 'hidden',
                alignItems: isLockedAndNotUnlocked ? 'center' : 'unset',
                justifyContent: isLockedAndNotUnlocked ? 'center' : 'unset',
            }}>
                {isLockedAndNotUnlocked ? (
                    <div className={`lock-overlay ${shake ? 'shake' : ''}`} style={{
                        maxWidth: '380px',
                        width: '100%',
                        padding: '32px 24px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px',
                        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.25), 0 10px 10px -5px rgba(0, 0, 0, 0.25)',
                        textAlign: 'center',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '16px',
                        margin: 'auto'
                    }}>
                        <div style={{
                            width: '48px',
                            height: '48px',
                            borderRadius: '50%',
                            background: 'rgba(59, 130, 246, 0.1)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--primary-color)',
                            marginBottom: '8px'
                        }}>
                            <Lock size={24} />
                        </div>
                        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>This note is locked</h2>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
                            It is encrypted using AES-256. Enter the password to view and edit its contents.
                        </p>
                        <form
                            onSubmit={async (e) => {
                                e.preventDefault();
                                const pwd = e.target.password.value;
                                if (!pwd) return;
                                const success = await onUnlockNoteInMemory(pwd);
                                if (!success) {
                                    setUnlockError(true);
                                    setShake(true);
                                    setTimeout(() => setShake(false), 500);
                                } else {
                                    setUnlockError(false);
                                }
                            }}
                            style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '8px' }}
                        >
                            <input
                                type="password"
                                name="password"
                                placeholder="Enter password"
                                autoFocus
                                onFocus={() => setIsInputFocused(true)}
                                onBlur={() => setIsInputFocused(false)}
                                onChange={() => { if (unlockError) setUnlockError(false); }}
                                style={{
                                    width: '100%',
                                    padding: '10px 12px',
                                    background: 'var(--bg-sidebar)',
                                    border: unlockError 
                                        ? '1px solid var(--danger-color, #ef4444)' 
                                        : isInputFocused 
                                            ? '1px solid var(--primary-color)' 
                                            : '1px solid var(--border-subtle)',
                                    borderRadius: '6px',
                                    color: 'var(--text-primary)',
                                    fontSize: '0.9rem',
                                    outline: 'none',
                                    boxSizing: 'border-box',
                                    boxShadow: unlockError 
                                        ? '0 0 0 3px rgba(239, 68, 68, 0.25)' 
                                        : isInputFocused 
                                            ? '0 0 0 3px rgba(59, 130, 246, 0.25)' 
                                            : 'none',
                                    transition: 'all 0.25s ease',
                                }}
                            />
                            <button
                                type="submit"
                                className="btn-primary"
                                style={{
                                    width: '100%',
                                    padding: '10px',
                                    borderRadius: '6px',
                                    fontWeight: 500,
                                    fontSize: '0.9rem',
                                    cursor: 'pointer',
                                    border: 'none',
                                }}
                            >
                                Unlock
                            </button>
                        </form>
                    </div>
                ) : (
                    <>
                        {/* Editor */}
                {showEditor && (
                    <div className="editor-pane" style={{
                        width: isSplit ? '50%' : '100%',
                        height: '100%',
                        borderRight: isSplit ? '2px solid #3b82f6' : 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        position: 'relative',
                    }}>
                        <textarea
                            ref={textareaRef}
                            value={activeNote.content}
                            onChange={handleContentChange}
                            onKeyDown={(e) => {
                                if (handleSlashKeyDown(e)) return;
                                if (handleWikiKeyDown(e)) return;
                            }}
                            onPaste={handlePaste}
                            onDragOver={(e) => {
                                e.preventDefault();
                                setIsDragging(true);
                            }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={handleDrop}
                            onScroll={handleEditorScroll}
                            placeholder={noteFormat === 'markdown' ? 'Type your markdown here... (try "/" for commands)' : 'Type your text here...'}
                            readOnly={!!activeNote.deletedAt}
                            style={{
                                width: '100%',
                                flex: 1,
                                background: 'transparent',
                                border: 'none',
                                resize: 'none',
                                color: 'var(--text-primary)',
                                fontFamily: 'var(--font-mono)',
                                fontSize: '1rem',
                                lineHeight: 1.6,
                                outline: 'none',
                                padding: '16px 24px',
                                boxSizing: 'border-box',
                            }}
                        />
                        {isDragging && (
                            <div style={{
                                position: 'absolute',
                                inset: 0,
                                background: 'rgba(59, 130, 246, 0.08)',
                                border: '2px dashed var(--primary-color)',
                                borderRadius: '8px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'var(--primary-color)',
                                fontSize: '1rem',
                                fontWeight: 600,
                                pointerEvents: 'none',
                                zIndex: 10,
                            }}>
                                Drop image here
                            </div>
                        )}
                        {slashMenu.show && filteredSlashCommands.length > 0 && (
                            <div
                                ref={slashMenuRef}
                                className="slash-menu"
                                style={{
                                    position: 'absolute',
                                    top: '60px',
                                    left: '32px',
                                }}
                            >
                                <div className="slash-menu-header">Commands</div>
                                {filteredSlashCommands.map((cmd, i) => (
                                    <button
                                        key={cmd.id}
                                        className={`slash-menu-item ${i === slashMenu.index ? 'active' : ''}`}
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            insertSlashCommand(cmd);
                                        }}
                                        onMouseEnter={() => setSlashMenu(prev => ({ ...prev, index: i }))}
                                    >
                                        <cmd.icon size={16} />
                                        <div className="slash-menu-item-text">
                                            <span className="slash-menu-item-label">{cmd.label}</span>
                                            <span className="slash-menu-item-desc">{cmd.desc}</span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                        {wikiMenu.show && filteredWikiNotes.length > 0 && (
                            <div
                                ref={wikiMenuRef}
                                className="slash-menu"
                                style={{
                                    position: 'absolute',
                                    top: '60px',
                                    left: '32px',
                                }}
                            >
                                <div className="slash-menu-header">Link Note</div>
                                {filteredWikiNotes.map((opt, i) => (
                                    <button
                                        key={opt.id}
                                        className={`slash-menu-item ${i === wikiMenu.index ? 'active' : ''}`}
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            insertWikiLink(opt);
                                        }}
                                        onMouseEnter={() => setWikiMenu(prev => ({ ...prev, index: i }))}
                                    >
                                        <FileText size={16} />
                                        <div className="slash-menu-item-text">
                                            <span className="slash-menu-item-label">{opt.title}</span>
                                            {opt.isCreationOption && <span className="slash-menu-item-desc">Creates a new note with this title</span>}
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Preview */}
                {showPreview && (
                    <div
                        className="preview-pane"
                        ref={previewRef}
                        onScroll={handlePreviewScroll}
                        style={{
                            flex: 1,
                            height: '100%',
                            overflow: 'auto',
                            padding: '16px 24px',
                        }}
                    >
                        <div style={{ maxWidth: '800px', margin: '0 auto' }}>
                            <ReactMarkdown
                                remarkPlugins={[remarkGfm, remarkMath]}
                                rehypePlugins={[rehypeKatex]}
                                components={markdownComponents}
                                urlTransform={urlTransform}
                            >
                                {activeNote.content}
                            </ReactMarkdown>
                        </div>
                    </div>
                )}

                {showTOC && (
                    <>
                        <div className="toc-backdrop" onClick={() => setShowTOC(false)} />
                        <div className="toc-panel">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
                                <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>Table of Contents</span>
                                <button className="icon-btn" onClick={() => setShowTOC(false)}>
                                    <X size={14} />
                                </button>
                            </div>
                            <div style={{ flex: 1, overflowY: 'auto', padding: '10px 12px' }}>
                                {getHeadings(activeNote.content).length === 0 ? (
                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>No headings found</div>
                                ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        {getHeadings(activeNote.content).map(h => (
                                            <button
                                                key={h.id}
                                                onClick={() => {
                                                    handleTOCClick(h);
                                                    if (isMobile) setShowTOC(false);
                                                }}
                                                style={{
                                                    background: 'transparent',
                                                    borderLeft: activeHeadingId === h.id ? '2px solid var(--primary-color)' : '2px solid transparent',
                                                    borderTop: 'none',
                                                    borderRight: 'none',
                                                    borderBottom: 'none',
                                                    textAlign: 'left',
                                                    padding: '6px 8px',
                                                    borderRadius: '4px',
                                                    fontSize: '0.8rem',
                                                    color: activeHeadingId === h.id ? 'var(--primary-color)' : 'var(--text-secondary)',
                                                    backgroundColor: activeHeadingId === h.id ? 'var(--primary-soft)' : 'transparent',
                                                    fontWeight: activeHeadingId === h.id ? 600 : 400,
                                                    cursor: 'pointer',
                                                    paddingLeft: `${(h.level - 1) * 12 + 8}px`,
                                                    transition: 'all 0.15s',
                                                    whiteSpace: 'nowrap',
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis',
                                                    width: '100%',
                                                    display: 'block'
                                                }}
                                                className="toc-item"
                                            >
                                                {h.title}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </>
                )}
                    </>
                )}
            </div>

            {showBottomPanel && (
                <div 
                    className="bottom-drawer-panel" 
                    style={{
                        borderTop: '1px solid var(--border-subtle)',
                        background: 'var(--bg-sidebar)',
                        maxHeight: '260px',
                        display: 'flex',
                        flexDirection: 'column',
                        flexShrink: 0,
                    }}
                >
                    {/* Panel Header with Tabs */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 16px', borderBottom: '1px solid var(--border-subtle)' }}>
                        <div style={{ display: 'flex', gap: '16px' }}>
                            <button
                                onClick={() => setBottomPanelTab('backlinks')}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    borderBottom: bottomPanelTab === 'backlinks' ? '2px solid var(--primary-color)' : '2px solid transparent',
                                    color: bottomPanelTab === 'backlinks' ? 'var(--text-primary)' : 'var(--text-muted)',
                                    padding: '6px 0',
                                    fontSize: '0.85rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px'
                                }}
                            >
                                <Link size={12} />
                                Backlinks ({backlinks.length})
                            </button>
                            <button
                                onClick={() => setBottomPanelTab('history')}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    borderBottom: bottomPanelTab === 'history' ? '2px solid var(--primary-color)' : '2px solid transparent',
                                    color: bottomPanelTab === 'history' ? 'var(--text-primary)' : 'var(--text-muted)',
                                    padding: '6px 0',
                                    fontSize: '0.85rem',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px'
                                }}
                            >
                                <Clock size={12} />
                                History ({historySnapshots.length})
                            </button>
                        </div>
                        <button
                            className="icon-btn"
                            onClick={() => setShowBottomPanel(false)}
                            style={{ padding: '2px' }}
                            title="Close Panel"
                        >
                            <X size={14} />
                        </button>
                    </div>

                    {/* Panel Content */}
                    <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
                        {bottomPanelTab === 'backlinks' ? (
                            backlinks.length === 0 ? (
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                    No other notes link to this note.
                                </div>
                            ) : (
                                <div 
                                    style={{ 
                                        display: 'grid', 
                                        gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', 
                                        gap: '12px',
                                        paddingBottom: '8px'
                                    }}
                                >
                                    {backlinks.map(link => (
                                        <div
                                            key={link.id}
                                            onClick={() => onNavigateToNote(link.id)}
                                            style={{
                                                padding: '10px 12px',
                                                borderRadius: '6px',
                                                background: 'var(--bg-card)',
                                                border: '1px solid var(--border-subtle)',
                                                cursor: 'pointer',
                                                transition: 'all 0.2s',
                                            }}
                                            className="backlink-card"
                                        >
                                            <div style={{ fontWeight: 600, fontSize: '0.85rem', marginBottom: '4px', color: 'var(--text-primary)' }}>
                                                {link.title}
                                            </div>
                                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.4 }}>
                                                {renderBacklinkSnippet(link.content, activeNote.title)}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )
                        ) : (
                            /* History Tab */
                            historySnapshots.length === 0 ? (
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                    No version history snapshots available yet. Snapshots are auto-saved every 5 minutes when changes occur.
                                </div>
                            ) : (
                                <div 
                                    style={{ 
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '8px',
                                        paddingBottom: '8px'
                                    }}
                                >
                                    {historySnapshots.map(snapshot => (
                                        <div
                                            key={snapshot.id}
                                            style={{
                                                padding: '10px 16px',
                                                borderRadius: '6px',
                                                background: 'var(--bg-card)',
                                                border: '1px solid var(--border-subtle)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between'
                                            }}
                                        >
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                                    {snapshot.title}
                                                </span>
                                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                    Saved on: {new Date(snapshot.timestamp).toLocaleString()}
                                                </span>
                                            </div>
                                            <button
                                                className="btn-secondary"
                                                onClick={() => handleCompareHistory(snapshot)}
                                                style={{ fontSize: '0.8rem', padding: '4px 10px', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                                            >
                                                <Eye size={12} />
                                                Compare
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )
                        )}
                    </div>
                </div>
            )}

            {/* Compare Modal */}
            {isCompareModalOpen && compareSnapshot && (
                <div style={{
                    position: 'fixed',
                    inset: 0,
                    background: 'rgba(0, 0, 0, 0.6)',
                    backdropFilter: 'blur(4px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 1000,
                    padding: '20px'
                }}>
                    <div style={{
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px',
                        boxShadow: '0 8px 30px rgba(0, 0, 0, 0.4)',
                        width: '90%',
                        maxWidth: '800px',
                        height: '80vh',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden'
                    }}>
                        {/* Modal Header */}
                        <div style={{
                            padding: '16px 20px',
                            borderBottom: '1px solid var(--border-subtle)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexShrink: 0
                        }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                    Compare with Snapshot
                                </h3>
                                <p style={{ margin: '4px 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                    Saved: {new Date(compareSnapshot.timestamp).toLocaleString()}
                                </p>
                            </div>
                            <button
                                className="icon-btn"
                                onClick={() => { setIsCompareModalOpen(false); setCompareSnapshot(null); }}
                                style={{ padding: '4px' }}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Modal Content - Line Diff list */}
                        <div style={{
                            flex: 1,
                            overflowY: 'auto',
                            padding: '20px',
                            background: 'var(--bg-editor)',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.9rem',
                            lineHeight: 1.5,
                            whiteSpace: 'pre-wrap'
                        }}>
                            {computeLineDiff(compareSnapshot.content, activeNote.content).map((line, idx) => {
                                let bgColor = 'transparent';
                                let textColor = 'var(--text-primary)';
                                let prefix = ' ';
                                
                                if (line.type === 'added') {
                                    bgColor = 'rgba(16, 185, 129, 0.15)';
                                    textColor = '#10b981';
                                    prefix = '+';
                                } else if (line.type === 'removed') {
                                    bgColor = 'rgba(239, 68, 68, 0.15)';
                                    textColor = '#ef4444';
                                    prefix = '-';
                                }
                                
                                return (
                                    <div 
                                        key={idx}
                                        style={{
                                            background: bgColor,
                                            color: textColor,
                                            padding: '2px 8px',
                                            borderRadius: '2px',
                                            display: 'flex',
                                            gap: '8px'
                                        }}
                                    >
                                        <span style={{ userSelect: 'none', opacity: 0.5, width: '12px' }}>{prefix}</span>
                                        <span>{line.text}</span>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Modal Footer */}
                        <div style={{
                            padding: '16px 20px',
                            borderTop: '1px solid var(--border-subtle)',
                            display: 'flex',
                            justifyContent: 'flex-end',
                            gap: '12px',
                            flexShrink: 0
                        }}>
                            <button
                                className="btn-secondary"
                                onClick={() => { setIsCompareModalOpen(false); setCompareSnapshot(null); }}
                            >
                                Cancel
                            </button>
                            <button
                                className="btn-primary"
                                onClick={() => {
                                    onUpdateNote({
                                        ...activeNote,
                                        title: compareSnapshot.title,
                                        content: compareSnapshot.content
                                    });
                                    setIsCompareModalOpen(false);
                                    setCompareSnapshot(null);
                                }}
                                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                            >
                                <RotateCcw size={14} />
                                Restore Version
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Status Bar */}
            <div className="status-bar">
                <div className="status-bar-metrics">
                    <span>{wordCount} words</span>
                    <span className="status-hide-sm">{charCount} chars</span>
                    <span className="status-hide-sm">{lineCount} lines</span>
                    <span style={{ color: 'var(--primary-color)' }}>{readingTime}</span>
                </div>
                <div className="status-bar-right">
                    <button
                        onClick={onOpenShortcuts}
                        style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '0.74rem',
                            padding: '2px 6px',
                            borderRadius: '4px',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; }}
                        title="Keyboard Shortcuts Guide"
                    >
                        <HelpCircle size={12} />
                        <span className="status-hide-sm">Shortcuts</span>
                    </button>
                    {saveStatus === 'saving' && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} />
                            <span>Saving...</span>
                        </span>
                    )}
                    {saveStatus === 'saved' && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--success)' }}>
                            <Save size={12} />
                            <span>Saved</span>
                        </span>
                    )}
                    {saveStatus === 'unsaved' && (
                        <span style={{ color: 'var(--text-secondary)' }}>Unsaved</span>
                    )}
                </div>
            </div>
            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                style={{ display: 'none' }}
            />
        </div>
    );
};

export default Editor;
