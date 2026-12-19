import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
    Eye,
    Edit3,
    Columns,
    Download,
    Type,
    Hash,
    PanelLeftClose,
    PanelLeft,
    Copy,
    Check,
    Save,
    Loader2,
    Bold,
    Italic,
    Link,
    Code,
    List,
    Maximize2,
    Minimize2,
    Printer,
    Strikethrough,
    Heading2,
    Quote,
    Code2,
    Menu,
    Share2,
    Tag,
    X,
    Table,
    ListChecks,
    Image,
    Minus,
    Heading1,
    Lock,
    Unlock,
    ShieldCheck,
    HelpCircle,
    FileText,
    Clock,
    RotateCcw,
    Trash2,
    MoreVertical,
    AlertCircle,
    Highlighter,
    Sigma,
    GitBranch,
    Asterisk,
    ClipboardCopy,
    Search,
    PanelRight,
    FileCode,
    Info,
    ListOrdered,
} from 'lucide-react';
import MarkdownRenderer, { extractHeadings } from './MarkdownRenderer';
import CodeEditor from './CodeEditor';
import { getNoteHistory } from '../lib/storage';
import { saveImageAsset, extractInlineDataImages } from '../lib/images';
import { exportNoteAsHtml } from '../lib/exportHtml';

const VALID_VIEW_MODES = ['edit', 'split', 'preview'];
const SPLIT_RATIO_STORAGE_KEY = 'zenmark-split-ratio';
const LINE_NUMBERS_STORAGE_KEY = 'zenmark-line-numbers';
const MIN_SPLIT_RATIO = 30;
const MAX_SPLIT_RATIO = 70;
const DEFAULT_SPLIT_RATIO = 50;
const MAX_IMAGE_DIMENSION = 1200;
const IMAGE_WEBP_QUALITY = 0.82;
const LEGACY_DATA_IMAGE_REGEX = /!\[[^\]]*\]\(\s*data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/=]+(?:\s+["'][^"']*["'])?\s*\)/gi;

const TAG_COLORS = [
    '#22c55e', '#8b5cf6', '#ec4899', '#f59e0b',
    '#14b8a6', '#ef4444', '#06b6d4', '#f97316',
];

const getTagColor = (tag) => {
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
        hash = tag.charCodeAt(i) + ((hash << 5) - hash);
    }
    return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
};

const clampSplitRatio = (value) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return DEFAULT_SPLIT_RATIO;
    return Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, num));
};

const loadSavedSplitRatio = () => {
    try {
        const stored = window.localStorage.getItem(SPLIT_RATIO_STORAGE_KEY);
        if (stored === null) return DEFAULT_SPLIT_RATIO;
        return clampSplitRatio(parseFloat(stored));
    } catch {
        return DEFAULT_SPLIT_RATIO;
    }
};

const persistSplitRatio = (ratio) => {
    try {
        window.localStorage.setItem(SPLIT_RATIO_STORAGE_KEY, String(Math.round(ratio * 10) / 10));
    } catch {
        // Ignore storage errors (private mode / quota)
    }
};

const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sanitizeImageAlt = (name) => {
    if (!name || typeof name !== 'string') return 'image';
    const cleaned = name.replace(/[[\]\r\n]/g, '').trim();
    return cleaned || 'image';
};

const compressImageToWebP = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = (event) => {
        const img = new window.Image();
        img.onerror = () => reject(new Error('Failed to decode image file.'));
        img.onload = () => {
            try {
                let width = img.naturalWidth || img.width;
                let height = img.naturalHeight || img.height;

                if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
                    const scale = Math.min(MAX_IMAGE_DIMENSION / width, MAX_IMAGE_DIMENSION / height);
                    width = Math.max(1, Math.round(width * scale));
                    height = Math.max(1, Math.round(height * scale));
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    reject(new Error('Canvas context unavailable.'));
                    return;
                }
                ctx.drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/webp', IMAGE_WEBP_QUALITY);
                resolve(dataUrl);
            } catch (err) {
                reject(err);
            }
        };
        img.src = event.target?.result;
    };
    reader.readAsDataURL(file);
});

const countLegacyDataImages = (content) => {
    if (!content || !content.includes('data:image/')) return 0;
    const lines = content.split('\n');
    let inFence = false;
    let fenceChar = '';
    let count = 0;
    for (const line of lines) {
        const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
        if (fenceMatch) {
            const marker = fenceMatch[1];
            if (!inFence) {
                inFence = true;
                fenceChar = marker[0];
            } else if (marker[0] === fenceChar) {
                inFence = false;
                fenceChar = '';
            }
            continue;
        }
        if (inFence) continue;
        const matches = line.match(LEGACY_DATA_IMAGE_REGEX);
        if (matches) count += matches.length;
    }
    return count;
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
    let i = m;
    let j = n;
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

const getBacklinkSnippet = (content, targetTitle) => {
    if (!content || !targetTitle) return '';
    const regex = new RegExp(`\\[\\[${escapeRegExp(targetTitle)}\\]\\]`, 'i');
    const match = content.match(regex);
    if (!match || typeof match.index !== 'number') return '';

    const index = match.index;
    const start = Math.max(0, index - 40);
    const end = Math.min(content.length, index + match[0].length + 40);

    let snippet = content.substring(start, end);
    if (start > 0) snippet = '...' + snippet;
    if (end < content.length) snippet = snippet + '...';
    return snippet;
};

const SLASH_COMMANDS = [
    { id: 'h1', icon: Heading1, label: 'Heading 1', desc: 'Large section heading', insert: '# ' },
    { id: 'h2', icon: Heading2, label: 'Heading 2', desc: 'Medium section heading', insert: '## ' },
    { id: 'list', icon: List, label: 'Bullet List', desc: 'Unordered list', insert: '- ' },
    { id: 'checklist', icon: ListChecks, label: 'Checklist', desc: 'Interactive task list', insert: '- [ ] ' },
    { id: 'code', icon: Code2, label: 'Code Block', desc: 'Fenced code block', insert: '```\n\n```', cursorOffset: 4 },
    { id: 'alert', icon: AlertCircle, label: 'GitHub Alert', desc: 'Note callout block', insert: '> [!NOTE]\n> Write your note here.\n' },
    { id: 'highlight', icon: Highlighter, label: 'Highlight', desc: 'Highlighted text', insert: '==highlighted text==', cursorOffset: 2 },
    { id: 'footnote', icon: Asterisk, label: 'Footnote', desc: 'Reference footnote', insert: '[^1]\n\n[^1]: Footnote text.', cursorOffset: 12 },
    { id: 'math', icon: Sigma, label: 'Math Block', desc: 'KaTeX display equation', insert: '$$\n\n$$', cursorOffset: 3 },
    { id: 'mermaid', icon: GitBranch, label: 'Mermaid Diagram', desc: 'Flowchart diagram block', insert: '```mermaid\nflowchart TD\n    A[Start] --> B[End]\n```\n', cursorOffset: 28 },
    { id: 'table', icon: Table, label: 'Table', desc: 'Insert markdown table', insert: '| Column 1 | Column 2 | Column 3 |\n|----------|----------|----------|\n| Cell 1   | Cell 2   | Cell 3   |\n' },
    { id: 'divider', icon: Minus, label: 'Divider', desc: 'Horizontal rule', insert: '\n---\n' },
    { id: 'quote', icon: Quote, label: 'Blockquote', desc: 'Quote text', insert: '> ' },
    { id: 'image', icon: Image, label: 'Image', desc: 'Image markdown link', insert: '![alt text](url)', cursorOffset: 2 },
    { id: 'link', icon: Link, label: 'Link', desc: 'Hyperlink', insert: '[link text](url)', cursorOffset: 1 },
];

const Editor = ({
    activeNote,
    onUpdateNote,
    onDownload,
    onToggleSidebar,
    onCollapseSidebar,
    sidebarVisible,
    saveStatus = 'saved',
    theme = 'dark',
    focusMode = false,
    onToggleFocusMode,
    onDuplicate,
    onPrint,
    isMobile = false,
    onShare,
    onOpenShortcuts,
    notes = [],
    onNavigateToNote,
    onResolveNote,
    onLockNote,
    isLocked = false,
    isLockedAndNotUnlocked = false,
    onUnlockNoteInMemory,
    onCreateNote,
    onRestoreNote,
    onDeleteNote,
    onLockSession,
    onPermanentlyUnlockNote,
    initialViewMode,
    viewMode: controlledViewMode,
    onViewModeChange,
}) => {
    const [internalViewMode, setInternalViewMode] = useState(() => {
        if (initialViewMode && VALID_VIEW_MODES.includes(initialViewMode)) {
            return initialViewMode;
        }
        return isMobile ? 'edit' : 'split';
    });

    const [splitRatio, setSplitRatio] = useState(loadSavedSplitRatio);
    const [isResizing, setIsResizing] = useState(false);

    const [copiedMarkdown, setCopiedMarkdown] = useState(false);
    const [tagInput, setTagInput] = useState('');
    const [showTablePicker, setShowTablePicker] = useState(false);
    const [hoveredCell, setHoveredCell] = useState(null);
    const [slashMenu, setSlashMenu] = useState({ show: false, filter: '', index: 0, pos: 0, coords: null });
    const [wikiMenu, setWikiMenu] = useState({ show: false, filter: '', index: 0, pos: 0, coords: null });
    const [showInspector, setShowInspector] = useState(false);
    const [inspectorTab, setInspectorTab] = useState('outline');
    const [historySnapshots, setHistorySnapshots] = useState([]);
    const [compareSnapshot, setCompareSnapshot] = useState(null);
    const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
    const [activeHeadingId, setActiveHeadingId] = useState(null);
    const [unlockErrorNoteId, setUnlockErrorNoteId] = useState(null);
    const [shakeNoteId, setShakeNoteId] = useState(null);
    const [dismissedTrashNoteId, setDismissedTrashNoteId] = useState(null);
    const [showOverflowMenu, setShowOverflowMenu] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const [lightboxImage, setLightboxImage] = useState(null);
    const [isCompactingImages, setIsCompactingImages] = useState(false);
    const [dismissedLegacyNoteId, setDismissedLegacyNoteId] = useState(null);
    const [imageNotice, setImageNotice] = useState(null);
    const [showLineNumbers, setShowLineNumbers] = useState(() => {
        try {
            return window.localStorage.getItem(LINE_NUMBERS_STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    });
    const [isNarrowViewport, setIsNarrowViewport] = useState(() => (
        typeof window !== 'undefined' ? window.innerWidth <= 1366 : false
    ));

    const editorRef = useRef(null);
    const editorPaneRef = useRef(null);
    const fileInputRef = useRef(null);
    const previewRef = useRef(null);
    const splitContainerRef = useRef(null);
    const activeScrollSource = useRef(null);
    const scrollTimeoutRef = useRef(null);
    const copyMarkdownTimeoutRef = useRef(null);
    const imageNoticeTimeoutRef = useRef(null);
    const shakeTimeoutRef = useRef(null);
    const slashMenuRef = useRef(null);
    const wikiMenuRef = useRef(null);
    const activeNoteRef = useRef(activeNote);
    const onUpdateNoteRef = useRef(onUpdateNote);

    useEffect(() => {
        const handleResize = () => {
            setIsNarrowViewport(window.innerWidth <= 1366);
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    useEffect(() => {
        activeNoteRef.current = activeNote;
    }, [activeNote]);

    useEffect(() => {
        onUpdateNoteRef.current = onUpdateNote;
    }, [onUpdateNote]);

    useEffect(() => {
        return () => {
            clearTimeout(scrollTimeoutRef.current);
            clearTimeout(copyMarkdownTimeoutRef.current);
            clearTimeout(imageNoticeTimeoutRef.current);
            clearTimeout(shakeTimeoutRef.current);
        };
    }, []);

    const activeNoteId = activeNote?.id ?? null;
    const activeNoteDeletedAt = activeNote?.deletedAt ?? null;
    const noteFormat = activeNote?.format || 'markdown';
    const noteContent = activeNote?.content ?? '';
    const noteTags = useMemo(
        () => (Array.isArray(activeNote?.tags) ? activeNote.tags : []),
        [activeNote?.tags]
    );

    const rawViewMode = controlledViewMode && VALID_VIEW_MODES.includes(controlledViewMode)
        ? controlledViewMode
        : internalViewMode;

    const viewMode = useMemo(() => {
        if (noteFormat === 'text') return 'edit';
        if (isMobile && rawViewMode === 'split') return 'edit';
        return rawViewMode;
    }, [noteFormat, isMobile, rawViewMode]);

    const setViewMode = useCallback((nextMode) => {
        if (!VALID_VIEW_MODES.includes(nextMode)) return;
        const normalized = isMobile && nextMode === 'split' ? 'edit' : nextMode;
        if (!controlledViewMode) {
            setInternalViewMode(normalized);
        }
        onViewModeChange?.(normalized);
    }, [controlledViewMode, isMobile, onViewModeChange]);

    const showImageNotice = useCallback((type, message, noteId = null) => {
        clearTimeout(imageNoticeTimeoutRef.current);
        setImageNotice({ type, message, noteId: noteId ?? activeNoteRef.current?.id ?? null });
        imageNoticeTimeoutRef.current = setTimeout(() => {
            setImageNotice(null);
        }, 4500);
    }, []);

    const legacyImageCount = useMemo(() => {
        if (noteFormat !== 'markdown' || isLockedAndNotUnlocked) return 0;
        return countLegacyDataImages(noteContent);
    }, [noteFormat, isLockedAndNotUnlocked, noteContent]);

    const tocHeadings = useMemo(() => extractHeadings(noteContent), [noteContent]);

    useEffect(() => {
        if (!lightboxImage && !showOverflowMenu && !showTablePicker && !isCompareModalOpen && !showInspector) return;
        const handleEscape = (e) => {
            if (e.key !== 'Escape') return;
            if (lightboxImage) {
                setLightboxImage(null);
                return;
            }
            if (showOverflowMenu) {
                setShowOverflowMenu(false);
                return;
            }
            if (showTablePicker) {
                setShowTablePicker(false);
                return;
            }
            if (isCompareModalOpen) {
                setIsCompareModalOpen(false);
                setCompareSnapshot(null);
                return;
            }
            if (showInspector && isNarrowViewport) {
                setShowInspector(false);
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [lightboxImage, showOverflowMenu, showTablePicker, isCompareModalOpen, showInspector, isNarrowViewport]);

    useEffect(() => {
        if (!activeNoteId) return;
        let active = true;
        const loadHistory = async () => {
            try {
                const snapshots = await getNoteHistory(activeNoteId);
                if (active) {
                    setHistorySnapshots(Array.isArray(snapshots) ? snapshots : []);
                }
            } catch (err) {
                console.error('Failed to load note history', err);
            }
        };
        loadHistory();
        return () => { active = false; };
    }, [activeNoteId, showInspector, inspectorTab]);

    useEffect(() => {
        if (!isResizing) return;

        const handlePointerMove = (e) => {
            const container = splitContainerRef.current;
            if (!container) return;
            const rect = container.getBoundingClientRect();
            if (rect.width <= 0) return;
            const rawPercent = ((e.clientX - rect.left) / rect.width) * 100;
            setSplitRatio(clampSplitRatio(rawPercent));
        };

        const handlePointerUp = () => {
            setIsResizing(false);
        };

        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerUp);
        window.addEventListener('pointercancel', handlePointerUp);

        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerUp);
            window.removeEventListener('pointercancel', handlePointerUp);
        };
    }, [isResizing]);

    useEffect(() => {
        if (!isResizing) {
            persistSplitRatio(splitRatio);
        }
    }, [splitRatio, isResizing]);

    const handleResizerPointerDown = useCallback((e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        setIsResizing(true);
    }, []);

    const handleResizerDoubleClick = useCallback(() => {
        setSplitRatio(DEFAULT_SPLIT_RATIO);
        persistSplitRatio(DEFAULT_SPLIT_RATIO);
    }, []);

    const handleResizerKeyDown = useCallback((e) => {
        const step = e.shiftKey ? 5 : 2;
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setSplitRatio(prev => {
                const next = clampSplitRatio(prev - step);
                persistSplitRatio(next);
                return next;
            });
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            setSplitRatio(prev => {
                const next = clampSplitRatio(prev + step);
                persistSplitRatio(next);
                return next;
            });
        } else if (e.key === 'Home') {
            e.preventDefault();
            setSplitRatio(MIN_SPLIT_RATIO);
            persistSplitRatio(MIN_SPLIT_RATIO);
        } else if (e.key === 'End') {
            e.preventDefault();
            setSplitRatio(MAX_SPLIT_RATIO);
            persistSplitRatio(MAX_SPLIT_RATIO);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            setSplitRatio(DEFAULT_SPLIT_RATIO);
            persistSplitRatio(DEFAULT_SPLIT_RATIO);
        }
    }, []);

    const onEditField = useCallback((field, value) => {
        const current = activeNoteRef.current;
        if (!current) return;
        onUpdateNoteRef.current({
            ...current,
            [field]: value,
            updatedAt: new Date().toISOString(),
        });
    }, []);

    const toggleLineNumbers = useCallback(() => {
        setShowLineNumbers((prev) => {
            const next = !prev;
            try {
                window.localStorage.setItem(LINE_NUMBERS_STORAGE_KEY, String(next));
            } catch {
                // Ignore storage errors
            }
            return next;
        });
    }, []);

    const handleExportHtml = useCallback(() => {
        const current = activeNoteRef.current;
        if (!current || isLockedAndNotUnlocked) return;
        try {
            const renderedHtml = previewRef.current?.querySelector('.markdown-body')?.innerHTML || '';
            exportNoteAsHtml(current, { theme, renderedHtml });
        } catch (err) {
            console.error('Failed to export HTML:', err);
            showImageNotice('error', 'Failed to export note as HTML.');
        }
    }, [theme, isLockedAndNotUnlocked, showImageNotice]);

    const handleOpenSearch = useCallback(() => {
        if (viewMode === 'preview') {
            setViewMode('edit');
            setTimeout(() => editorRef.current?.openSearch(), 40);
            return;
        }
        editorRef.current?.openSearch();
    }, [viewMode, setViewMode]);

    const handleCopyMarkdown = useCallback(async () => {
        if (!activeNote || isLockedAndNotUnlocked) return;
        try {
            await navigator.clipboard.writeText(activeNote.content || '');
            setCopiedMarkdown(true);
            clearTimeout(copyMarkdownTimeoutRef.current);
            copyMarkdownTimeoutRef.current = setTimeout(() => setCopiedMarkdown(false), 2000);
        } catch (err) {
            console.error('Failed to copy markdown:', err);
            showImageNotice('error', 'Could not copy to clipboard.');
        }
    }, [activeNote, isLockedAndNotUnlocked, showImageNotice]);

    const handleCompactLegacyImages = useCallback(async () => {
        const current = activeNoteRef.current;
        if (!current || current.deletedAt || isCompactingImages) return;

        setIsCompactingImages(true);
        try {
            const { content: compactedContent, migratedCount } = await extractInlineDataImages(current.content || '');
            if (migratedCount > 0) {
                const latest = activeNoteRef.current;
                if (latest && latest.id === current.id) {
                    onUpdateNoteRef.current({
                        ...latest,
                        content: compactedContent,
                        updatedAt: new Date().toISOString(),
                    });
                }
                showImageNotice(
                    'success',
                    `Compacted ${migratedCount} inline ${migratedCount === 1 ? 'image' : 'images'} to compact references.`,
                    current.id
                );
            } else {
                showImageNotice('success', 'No inline base64 images found to compact.', current.id);
            }
        } catch (err) {
            console.error('Failed to compact inline images:', err);
            showImageNotice('error', 'Failed to compact inline images.', current.id);
        } finally {
            setIsCompactingImages(false);
        }
    }, [isCompactingImages, showImageNotice]);

    const handleToggleCheckbox = useCallback((index) => {
        const current = activeNoteRef.current;
        if (!current || current.deletedAt) return;

        const lines = (current.content || '').split('\n');
        let currentIndex = 0;
        let inCodeBlock = false;
        const checkboxRegex = /^(\s*([-*+]|\d+\.)\s+\[)([ xX])(\]\s+(.*))$/;

        const newLines = lines.map((line) => {
            const trimmed = line.trim();
            if (trimmed.startsWith('```')) {
                inCodeBlock = !inCodeBlock;
            }
            if (!inCodeBlock) {
                const match = line.match(checkboxRegex);
                if (match) {
                    if (currentIndex === index) {
                        const newStatus = match[3].trim() === '' ? 'x' : ' ';
                        line = `${match[1]}${newStatus}${match[4]}`;
                    }
                    currentIndex++;
                }
            }
            return line;
        });

        onUpdateNoteRef.current({
            ...current,
            content: newLines.join('\n'),
            updatedAt: new Date().toISOString(),
        });
    }, []);

    const handleImageClick = useCallback((src, alt) => {
        if (!src) return;
        setLightboxImage({ src, alt: alt || '' });
    }, []);

    const backlinks = useMemo(() => {
        if (!activeNote?.title) return [];
        const currentTitle = activeNote.title.toLowerCase();

        return notes.filter((note) => {
            if (note.id === activeNote.id || note.locked) return false;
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

    const renderBacklinkSnippet = useCallback((content, targetTitle) => {
        const snippet = getBacklinkSnippet(content, targetTitle);
        if (!snippet) return '';
        const parts = snippet.split(new RegExp(`(\\[\\[${escapeRegExp(targetTitle)}\\]\\])`, 'gi'));
        return parts.map((part, i) => {
            if (part.toLowerCase() === `[[${targetTitle.toLowerCase()}]]`) {
                return (
                    <mark key={i} className="md-highlight">
                        {part}
                    </mark>
                );
            }
            return part;
        });
    }, []);

    const { wordCount, charCount, lineCount, readingTime } = useMemo(() => {
        if (!noteContent) return { wordCount: 0, charCount: 0, lineCount: 0, readingTime: '0 min' };
        const chars = noteContent.length;
        const lines = noteContent.split('\n').length;
        const wordMatches = noteContent.match(/\b[\w']+\b/g);
        const words = wordMatches ? wordMatches.length : 0;
        const minutes = Math.ceil(words / 200);
        const readTime = minutes < 1 ? '< 1 min' : `${minutes} min read`;
        return { wordCount: words, charCount: chars, lineCount: lines, readingTime: readTime };
    }, [noteContent]);

    const toggleFormat = useCallback(() => {
        onEditField('format', noteFormat === 'markdown' ? 'text' : 'markdown');
    }, [noteFormat, onEditField]);

    const addTag = useCallback((raw) => {
        const tag = raw.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
        if (tag && !noteTags.includes(tag)) {
            onEditField('tags', [...noteTags, tag]);
        }
        setTagInput('');
    }, [noteTags, onEditField]);

    const removeTag = useCallback((tagToRemove) => {
        onEditField('tags', noteTags.filter(t => t !== tagToRemove));
    }, [noteTags, onEditField]);

    const handleTagKeyDown = useCallback((e) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            addTag(tagInput);
        } else if (e.key === 'Backspace' && !tagInput && noteTags.length > 0) {
            removeTag(noteTags[noteTags.length - 1]);
        } else if (e.key === 'Escape') {
            setTagInput('');
        }
    }, [addTag, removeTag, tagInput, noteTags]);

    const computeMenuCoords = useCallback(() => {
        const pane = editorPaneRef.current;
        const coords = editorRef.current?.getCursorCoords?.();
        if (!pane || !coords) return null;
        const paneRect = pane.getBoundingClientRect();
        const rawTop = coords.bottom - paneRect.top + 4;
        const rawLeft = coords.left - paneRect.left;
        const maxTop = Math.max(48, paneRect.height - 260);
        const maxLeft = Math.max(12, paneRect.width - 260);
        return {
            top: Math.max(42, Math.min(maxTop, rawTop)),
            left: Math.max(12, Math.min(maxLeft, rawLeft)),
        };
    }, []);

    const filteredSlashCommands = useMemo(() => {
        if (!slashMenu.filter) return SLASH_COMMANDS;
        const f = slashMenu.filter.toLowerCase();
        return SLASH_COMMANDS.filter(cmd =>
            cmd.label.toLowerCase().includes(f) || cmd.desc.toLowerCase().includes(f)
        );
    }, [slashMenu.filter]);

    const insertSlashCommand = useCallback((cmd) => {
        const editor = editorRef.current;
        const current = activeNoteRef.current;
        if (!editor || !current) return;

        const slashStart = slashMenu.pos;
        const slashEnd = editor.selectionStart;
        const cursorPos = typeof cmd.cursorOffset === 'number'
            ? slashStart + cmd.cursorOffset
            : slashStart + cmd.insert.length;

        editor.replaceRange(slashStart, slashEnd, cmd.insert, cursorPos);
        setSlashMenu({ show: false, filter: '', index: 0, pos: 0, coords: null });
    }, [slashMenu.pos]);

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
        const editor = editorRef.current;
        const current = activeNoteRef.current;
        if (!editor || !current) return;

        const startPos = wikiMenu.pos;
        const endPos = editor.selectionStart;
        const targetNoteId = current.id;

        let targetTitle = option.title;
        if (option.isCreationOption && onCreateNote) {
            const newNote = await onCreateNote('blank', null, option.newTitle);
            targetTitle = newNote?.title || option.newTitle;
        }

        const latest = activeNoteRef.current;
        if (!latest || latest.id !== targetNoteId || !editorRef.current) return;

        const insertText = `${targetTitle}]]`;
        editorRef.current.replaceRange(startPos, endPos, insertText, startPos + insertText.length);
        setWikiMenu({ show: false, filter: '', index: 0, pos: 0, coords: null });
    }, [wikiMenu.pos, onCreateNote]);

    const handleContentChange = useCallback((value, sel) => {
        const cursorPos = typeof sel?.selectionStart === 'number' ? sel.selectionStart : value.length;

        onEditField('content', value);

        if (slashMenu.show) {
            const typed = value.substring(slashMenu.pos, cursorPos);
            if (typed.includes(' ') || typed.includes('\n') || cursorPos <= slashMenu.pos) {
                setSlashMenu({ show: false, filter: '', index: 0, pos: 0, coords: null });
            } else {
                setSlashMenu(prev => ({ ...prev, filter: typed.replace('/', ''), index: 0 }));
            }
            return;
        }

        if (wikiMenu.show) {
            const typed = value.substring(wikiMenu.pos, cursorPos);
            if (typed.includes('\n') || typed.includes(']') || cursorPos <= wikiMenu.pos) {
                setWikiMenu({ show: false, filter: '', index: 0, pos: 0, coords: null });
            } else {
                setWikiMenu(prev => ({ ...prev, filter: typed, index: 0 }));
            }
            return;
        }

        const lineStart = value.lastIndexOf('\n', cursorPos - 2) + 1;
        const lineBeforeCursor = value.substring(lineStart, cursorPos);
        if (lineBeforeCursor.endsWith('[[') && noteFormat === 'markdown') {
            setWikiMenu({ show: true, filter: '', index: 0, pos: cursorPos, coords: computeMenuCoords() });
        } else if (lineBeforeCursor === '/' && noteFormat === 'markdown') {
            setSlashMenu({ show: true, filter: '', index: 0, pos: cursorPos - 1, coords: computeMenuCoords() });
        }
    }, [slashMenu.show, slashMenu.pos, wikiMenu.show, wikiMenu.pos, noteFormat, onEditField, computeMenuCoords]);

    const handleSlashKeyDown = useCallback((e) => {
        if (!slashMenu.show) return false;
        const cmds = filteredSlashCommands;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSlashMenu(prev => ({ ...prev, index: cmds.length > 0 ? (prev.index + 1) % cmds.length : 0 }));
            return true;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSlashMenu(prev => ({ ...prev, index: cmds.length > 0 ? (prev.index - 1 + cmds.length) % cmds.length : 0 }));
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
            setSlashMenu({ show: false, filter: '', index: 0, pos: 0, coords: null });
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
            setWikiMenu({ show: false, filter: '', index: 0, pos: 0, coords: null });
            return true;
        }
        return false;
    }, [wikiMenu, filteredWikiNotes, insertWikiLink]);

    const processImageFile = useCallback(async (file) => {
        if (!file || !file.type.startsWith('image/')) return;
        const current = activeNoteRef.current;
        if (!current || current.deletedAt || (current.format || 'markdown') !== 'markdown') return;

        const targetNoteId = current.id;
        const editor = editorRef.current;
        const insertStart = editor ? editor.selectionStart : (current.content || '').length;
        const insertEnd = editor ? editor.selectionEnd : insertStart;
        const cleanAlt = sanitizeImageAlt(file.name);

        try {
            const dataUrl = await compressImageToWebP(file);
            const imgRef = await saveImageAsset(dataUrl, cleanAlt);
            const latest = activeNoteRef.current;
            if (!latest || latest.id !== targetNoteId) return;

            const latestContent = latest.content || '';
            const safeStart = Math.min(insertStart, latestContent.length);
            const safeEnd = Math.min(Math.max(safeStart, insertEnd), latestContent.length);
            const imgMd = `\n![${cleanAlt}](${imgRef})\n`;

            if (editorRef.current) {
                editorRef.current.replaceRange(safeStart, safeEnd, imgMd, safeStart + imgMd.length);
            } else {
                const newText = latestContent.substring(0, safeStart) + imgMd + latestContent.substring(safeEnd);
                onUpdateNoteRef.current({
                    ...latest,
                    content: newText,
                    updatedAt: new Date().toISOString(),
                });
            }
        } catch (err) {
            console.error('Failed to insert image:', err);
            showImageNotice('error', 'Failed to process or save image.', targetNoteId);
        }
    }, [showImageNotice]);

    const handlePaste = useCallback(async (e) => {
        const items = e.clipboardData?.items;
        if (items) {
            for (const item of items) {
                if (item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file) {
                        e.preventDefault();
                        processImageFile(file);
                        return;
                    }
                }
            }
        }

        const pastedText = e.clipboardData?.getData('text/plain');
        if (
            pastedText &&
            noteFormat === 'markdown' &&
            !activeNoteRef.current?.deletedAt &&
            countLegacyDataImages(pastedText) > 0
        ) {
            e.preventDefault();
            const current = activeNoteRef.current;
            const targetNoteId = current.id;
            const editor = editorRef.current;
            const insertStart = editor ? editor.selectionStart : (current.content || '').length;
            const insertEnd = editor ? editor.selectionEnd : insertStart;

            try {
                const { content: cleanedText, migratedCount } = await extractInlineDataImages(pastedText);
                const latest = activeNoteRef.current;
                if (!latest || latest.id !== targetNoteId) return;

                const latestContent = latest.content || '';
                const safeStart = Math.min(insertStart, latestContent.length);
                const safeEnd = Math.min(Math.max(safeStart, insertEnd), latestContent.length);

                if (editorRef.current) {
                    editorRef.current.replaceRange(safeStart, safeEnd, cleanedText, safeStart + cleanedText.length);
                } else {
                    const newText = latestContent.substring(0, safeStart) + cleanedText + latestContent.substring(safeEnd);
                    onUpdateNoteRef.current({
                        ...latest,
                        content: newText,
                        updatedAt: new Date().toISOString(),
                    });
                }

                if (migratedCount > 0) {
                    showImageNotice(
                        'success',
                        `Stored ${migratedCount} pasted ${migratedCount === 1 ? 'image' : 'images'} as compact references.`,
                        targetNoteId
                    );
                }
            } catch (err) {
                console.error('Failed to compact pasted images:', err);
                showImageNotice('error', 'Failed to compact pasted inline images.', targetNoteId);
            }
        }
    }, [noteFormat, processImageFile, showImageNotice]);

    const handleDrop = useCallback((e) => {
        const files = e.dataTransfer?.files;
        if (files?.length > 0) {
            for (const file of files) {
                if (file.type.startsWith('image/')) {
                    e.preventDefault();
                    setIsDragging(false);
                    processImageFile(file);
                    return;
                }
            }
        }
        setIsDragging(false);
    }, [processImageFile]);

    const insertFormatting = useCallback((prefix, suffix = prefix) => {
        const editor = editorRef.current;
        const current = activeNoteRef.current;
        if (!editor || !current || current.deletedAt) return;
        editor.wrapSelection(prefix, suffix, '');
    }, []);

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
        md += '| ' + Array.from({ length: cols }, (_, i) => `Header ${i + 1}`).join(' | ') + ' |\n';
        md += '| ' + Array.from({ length: cols }, () => '---').join(' | ') + ' |\n';
        for (let r = 0; r < rows - 1; r++) {
            md += '| ' + Array.from({ length: cols }, () => 'Cell').join(' | ') + ' |\n';
        }
        md += '\n';

        insertFormatting(md, '');
        setShowTablePicker(false);
    }, [insertFormatting]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            const current = activeNoteRef.current;
            if (!current || (current.format || 'markdown') !== 'markdown' || current.deletedAt) return;
            const editorEl = editorRef.current?.getElement?.();
            if (!editorEl || (document.activeElement !== editorEl && !editorEl.contains(document.activeElement))) return;
            if (!(e.ctrlKey || e.metaKey)) return;

            const key = e.key.toLowerCase();
            if (!e.shiftKey && key === 'b') {
                e.preventDefault();
                handleBold();
            } else if (!e.shiftKey && key === 'i') {
                e.preventDefault();
                handleItalic();
            } else if (!e.shiftKey && key === 'k') {
                e.preventDefault();
                handleLink();
            } else if (e.shiftKey && key === 'c') {
                e.preventDefault();
                handleCodeBlock();
            } else if (!e.shiftKey && e.key === '`') {
                e.preventDefault();
                handleCode();
            } else if (e.shiftKey && key === 's') {
                e.preventDefault();
                handleStrikethrough();
            } else if (!e.shiftKey && key === 'h') {
                e.preventDefault();
                handleHeading();
            } else if (e.shiftKey && key === 'q') {
                e.preventDefault();
                handleQuote();
            } else if (e.shiftKey && key === 'l') {
                e.preventDefault();
                handleList();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleBold, handleItalic, handleLink, handleCode, handleCodeBlock, handleStrikethrough, handleHeading, handleQuote, handleList]);

    const handleEditorScroll = useCallback((scrollInfo) => {
        if (activeScrollSource.current === 'preview') return;
        const preview = previewRef.current;
        if (!preview) return;
        activeScrollSource.current = 'editor';

        const maxEditorScroll = scrollInfo.scrollHeight - scrollInfo.clientHeight;
        const percentage = maxEditorScroll > 0 ? scrollInfo.scrollTop / maxEditorScroll : 0;
        preview.scrollTop = percentage * (preview.scrollHeight - preview.clientHeight);

        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = setTimeout(() => {
            activeScrollSource.current = null;
        }, 100);
    }, []);

    const handlePreviewScroll = useCallback((e) => {
        const preview = e.target;
        if (activeScrollSource.current !== 'editor') {
            const editor = editorRef.current;
            if (editor) {
                activeScrollSource.current = 'preview';
                const maxPreviewScroll = preview.scrollHeight - preview.clientHeight;
                const percentage = maxPreviewScroll > 0 ? preview.scrollTop / maxPreviewScroll : 0;
                editor.scrollTop = percentage * (editor.scrollHeight - editor.clientHeight);

                clearTimeout(scrollTimeoutRef.current);
                scrollTimeoutRef.current = setTimeout(() => {
                    activeScrollSource.current = null;
                }, 100);
            }
        }

        if (showInspector && inspectorTab === 'outline' && tocHeadings.length > 0) {
            let currentActive = tocHeadings[0].id;
            const containerRect = preview.getBoundingClientRect();
            for (const heading of tocHeadings) {
                const el = preview.querySelector(`#${CSS.escape(heading.id)}`);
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
    }, [showInspector, inspectorTab, tocHeadings]);

    const handleTOCClick = useCallback((heading) => {
        if (viewMode === 'edit') {
            const editor = editorRef.current;
            if (editor && noteContent) {
                editor.focus();
                const lines = noteContent.split('\n');
                let charPos = 0;
                for (let i = 0; i < heading.lineIndex && i < lines.length; i++) {
                    charPos += lines[i].length + 1;
                }
                const lineLen = lines[heading.lineIndex]?.length ?? 0;
                editor.setSelectionRange(charPos, charPos + lineLen);
            }
        } else {
            const previewEl = previewRef.current;
            if (previewEl) {
                const element = previewEl.querySelector(`#${CSS.escape(heading.id)}`);
                if (element) {
                    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    setActiveHeadingId(heading.id);
                }
            }
        }
    }, [viewMode, noteContent]);

    const handleInsertImageClick = useCallback(() => {
        fileInputRef.current?.click();
    }, []);

    const handleFileChange = useCallback((e) => {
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
    }, [processImageFile]);

    const handleToggleInspector = useCallback((tab) => {
        if (tab) {
            if (showInspector && inspectorTab === tab) {
                setShowInspector(false);
            } else {
                setInspectorTab(tab);
                setShowInspector(true);
            }
            return;
        }
        setShowInspector((prev) => !prev);
    }, [showInspector, inspectorTab]);

    const handleCompareHistory = useCallback((snapshot) => {
        setCompareSnapshot(snapshot);
        setIsCompareModalOpen(true);
    }, []);

    if (!activeNote) {
        return (
            <div className="main-content" style={{ alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                <p>Select a note or create a new one to start writing.</p>
            </div>
        );
    }

    const showEditor = viewMode === 'edit' || viewMode === 'split' || noteFormat === 'text';
    const showPreview = noteFormat === 'markdown' && (viewMode === 'preview' || viewMode === 'split');
    const isSplit = viewMode === 'split' && noteFormat === 'markdown';
    const showTrashBanner = !!activeNoteDeletedAt && dismissedTrashNoteId !== activeNoteId;
    const showLegacyBanner = legacyImageCount > 0 && dismissedLegacyNoteId !== activeNoteId && !activeNoteDeletedAt;
    const visibleImageNotice = imageNotice && (!imageNotice.noteId || imageNotice.noteId === activeNoteId) ? imageNotice : null;
    const unlockError = unlockErrorNoteId === activeNoteId;
    const shake = shakeNoteId === activeNoteId;

    return (
        <div className="main-content">
            <div className="toolbar editor-toolbar">
                <div className="toolbar-left">
                    <button
                        className="icon-btn"
                        onClick={onToggleSidebar}
                        title={isMobile ? 'Open Menu' : (sidebarVisible ? 'Hide Sidebar' : 'Show Sidebar')}
                        aria-label={isMobile ? 'Open Menu' : (sidebarVisible ? 'Hide Sidebar' : 'Show Sidebar')}
                    >
                        {isMobile ? <Menu size={16} /> : (sidebarVisible ? <PanelLeftClose size={16} /> : <PanelLeft size={16} />)}
                    </button>

                    <input
                        className="file-title-input note-title-input"
                        value={isLockedAndNotUnlocked ? (activeNote.title || '').replace(/^🔒\s*/, '') : activeNote.title}
                        onChange={(e) => onEditField('title', e.target.value)}
                        placeholder="Note Title"
                        disabled={isLockedAndNotUnlocked}
                        aria-label="Note Title"
                    />
                </div>

                <div className="toolbar-right">
                    {isMobile && noteFormat === 'markdown' ? (
                        <div className="view-mode-segmented" role="group" aria-label="Editor view mode">
                            <button
                                type="button"
                                className={`view-mode-segment-btn ${viewMode === 'edit' ? 'active' : ''}`}
                                onClick={() => setViewMode('edit')}
                                disabled={isLockedAndNotUnlocked}
                                aria-pressed={viewMode === 'edit'}
                            >
                                Write
                            </button>
                            <button
                                type="button"
                                className={`view-mode-segment-btn ${viewMode === 'preview' ? 'active' : ''}`}
                                onClick={() => setViewMode('preview')}
                                disabled={isLockedAndNotUnlocked}
                                aria-pressed={viewMode === 'preview'}
                            >
                                Preview
                            </button>
                        </div>
                    ) : (
                        <div className="view-mode-group" role="group" aria-label="Editor view mode">
                            <button
                                type="button"
                                className={`icon-btn ${viewMode === 'edit' ? 'active' : ''}`}
                                onClick={() => setViewMode('edit')}
                                title="Edit Mode"
                                aria-label="Edit Mode"
                                disabled={isLockedAndNotUnlocked}
                            >
                                <Edit3 size={15} />
                            </button>

                            {noteFormat === 'markdown' && (
                                <>
                                    {!isMobile && (
                                        <button
                                            type="button"
                                            className={`icon-btn ${viewMode === 'split' ? 'active' : ''}`}
                                            onClick={() => setViewMode('split')}
                                            title="Split View"
                                            aria-label="Split View"
                                            disabled={isLockedAndNotUnlocked}
                                        >
                                            <Columns size={15} />
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className={`icon-btn ${viewMode === 'preview' ? 'active' : ''}`}
                                        onClick={() => setViewMode('preview')}
                                        title="Preview Mode"
                                        aria-label="Preview Mode"
                                        disabled={isLockedAndNotUnlocked}
                                    >
                                        <Eye size={15} />
                                    </button>
                                </>
                            )}
                        </div>
                    )}

                    {!isMobile && (
                        <button
                            type="button"
                            className="editor-action-pill"
                            onClick={onShare}
                            title="Share Note"
                            aria-label="Share Note"
                            disabled={isLockedAndNotUnlocked}
                        >
                            <Share2 size={14} />
                            <span className="editor-action-pill-label">Share</span>
                        </button>
                    )}

                    <button
                        type="button"
                        className={`icon-btn ${showInspector ? 'active' : ''}`}
                        onClick={() => handleToggleInspector()}
                        title={showInspector ? 'Hide Inspector' : 'Show Inspector (Outline, Links, Info, History)'}
                        aria-label={showInspector ? 'Hide Inspector' : 'Show Inspector'}
                        aria-pressed={showInspector}
                        disabled={isLockedAndNotUnlocked}
                    >
                        <PanelRight size={16} />
                    </button>

                    <div className="editor-overflow-wrap">
                        <button
                            type="button"
                            className={`icon-btn ${showOverflowMenu ? 'active' : ''}`}
                            onClick={() => setShowOverflowMenu(prev => !prev)}
                            title="More actions"
                            aria-label="More actions"
                            aria-expanded={showOverflowMenu}
                            aria-haspopup="menu"
                        >
                            <MoreVertical size={16} />
                        </button>
                        {showOverflowMenu && (
                            <>
                                <div className="dropdown-backdrop" onClick={() => setShowOverflowMenu(false)} />
                                <div className="dropdown-menu editor-overflow-menu" role="menu">
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="dropdown-item"
                                        disabled={isLockedAndNotUnlocked}
                                        onClick={() => {
                                            toggleFormat();
                                            setShowOverflowMenu(false);
                                        }}
                                    >
                                        {noteFormat === 'markdown' ? <Type size={14} /> : <Hash size={14} />}
                                        <span>{noteFormat === 'markdown' ? 'Switch to Plain Text' : 'Switch to Markdown'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="dropdown-item"
                                        disabled={isLockedAndNotUnlocked}
                                        onClick={() => {
                                            setShowOverflowMenu(false);
                                            handleOpenSearch();
                                        }}
                                    >
                                        <Search size={14} />
                                        <span>Find &amp; Replace</span>
                                        <span className="editor-menu-shortcut">Ctrl+F</span>
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="dropdown-item"
                                        disabled={isLockedAndNotUnlocked}
                                        onClick={() => {
                                            handleCopyMarkdown();
                                            setShowOverflowMenu(false);
                                        }}
                                    >
                                        {copiedMarkdown ? <Check size={14} style={{ color: 'var(--success)' }} /> : <ClipboardCopy size={14} />}
                                        <span>{copiedMarkdown ? 'Copied Markdown' : 'Copy Markdown'}</span>
                                    </button>
                                    <div className="dropdown-divider" />
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="dropdown-item"
                                        disabled={isLockedAndNotUnlocked}
                                        onClick={() => {
                                            onDownload?.(activeNote, noteFormat === 'markdown' ? 'md' : 'txt');
                                            setShowOverflowMenu(false);
                                        }}
                                    >
                                        <Download size={14} />
                                        <span>Export {noteFormat === 'markdown' ? '.md' : '.txt'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="dropdown-item"
                                        disabled={isLockedAndNotUnlocked}
                                        onClick={() => {
                                            handleExportHtml();
                                            setShowOverflowMenu(false);
                                        }}
                                    >
                                        <FileCode size={14} />
                                        <span>Export .html</span>
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="dropdown-item"
                                        disabled={isLockedAndNotUnlocked}
                                        onClick={() => {
                                            onPrint?.();
                                            setShowOverflowMenu(false);
                                        }}
                                    >
                                        <Printer size={14} />
                                        <span>Print Note</span>
                                    </button>
                                    {isMobile && (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="dropdown-item"
                                            disabled={isLockedAndNotUnlocked}
                                            onClick={() => {
                                                onShare?.();
                                                setShowOverflowMenu(false);
                                            }}
                                        >
                                            <Share2 size={14} />
                                            <span>Share Note</span>
                                        </button>
                                    )}
                                    <div className="dropdown-divider" />
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="dropdown-item"
                                        disabled={isLockedAndNotUnlocked}
                                        onClick={() => {
                                            onDuplicate?.(activeNote);
                                            setShowOverflowMenu(false);
                                        }}
                                    >
                                        <Copy size={14} />
                                        <span>Duplicate Note</span>
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className={`dropdown-item ${showLineNumbers ? 'active' : ''}`}
                                        disabled={isLockedAndNotUnlocked}
                                        onClick={() => {
                                            toggleLineNumbers();
                                            setShowOverflowMenu(false);
                                        }}
                                    >
                                        <ListOrdered size={14} />
                                        <span>Line Numbers</span>
                                        {showLineNumbers && <Check size={13} style={{ marginLeft: 'auto' }} />}
                                    </button>
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className={`dropdown-item ${focusMode ? 'active' : ''}`}
                                        disabled={isLockedAndNotUnlocked}
                                        onClick={() => {
                                            onToggleFocusMode?.();
                                            setShowOverflowMenu(false);
                                        }}
                                    >
                                        {focusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                                        <span>{focusMode ? 'Exit Focus Mode' : 'Focus Mode'}</span>
                                    </button>
                                    <div className="dropdown-divider" />
                                    {isLocked ? (
                                        isLockedAndNotUnlocked ? (
                                            <button
                                                type="button"
                                                role="menuitem"
                                                className="dropdown-item"
                                                onClick={() => {
                                                    setShowOverflowMenu(false);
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
                                                    type="button"
                                                    role="menuitem"
                                                    className="dropdown-item"
                                                    onClick={() => {
                                                        onLockSession?.(activeNote.id);
                                                        setShowOverflowMenu(false);
                                                    }}
                                                >
                                                    <Lock size={14} />
                                                    <span>Lock Session</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    role="menuitem"
                                                    className="dropdown-item"
                                                    onClick={() => {
                                                        onPermanentlyUnlockNote?.(activeNote.id);
                                                        setShowOverflowMenu(false);
                                                    }}
                                                >
                                                    <ShieldCheck size={14} />
                                                    <span>Remove Protection</span>
                                                </button>
                                            </>
                                        )
                                    ) : (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="dropdown-item"
                                            onClick={() => {
                                                onLockNote?.();
                                                setShowOverflowMenu(false);
                                            }}
                                        >
                                            <Unlock size={14} />
                                            <span>Lock with Password</span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className="dropdown-item"
                                        onClick={() => {
                                            onOpenShortcuts?.();
                                            setShowOverflowMenu(false);
                                        }}
                                    >
                                        <HelpCircle size={14} />
                                        <span>Keyboard Shortcuts</span>
                                    </button>
                                    {onDeleteNote && (
                                        <>
                                            <div className="dropdown-divider" />
                                            <button
                                                type="button"
                                                role="menuitem"
                                                className="dropdown-item danger"
                                                onClick={() => {
                                                    setShowOverflowMenu(false);
                                                    onDeleteNote(activeNote.id);
                                                }}
                                            >
                                                <Trash2 size={14} />
                                                <span>{activeNoteDeletedAt ? 'Delete Permanently' : 'Delete Note'}</span>
                                            </button>
                                        </>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {noteFormat === 'markdown' && showEditor && !isLockedAndNotUnlocked && (
                <div className="formatting-toolbar editor-fmt-bar">
                    <button type="button" className="icon-btn" onClick={handleBold} title="Bold (Ctrl+B)" aria-label="Bold">
                        <Bold size={14} />
                    </button>
                    <button type="button" className="icon-btn" onClick={handleItalic} title="Italic (Ctrl+I)" aria-label="Italic">
                        <Italic size={14} />
                    </button>
                    <button type="button" className="icon-btn" onClick={handleStrikethrough} title="Strikethrough (Ctrl+Shift+S)" aria-label="Strikethrough">
                        <Strikethrough size={14} />
                    </button>
                    <div className="toolbar-divider" />
                    <button type="button" className="icon-btn" onClick={handleHeading} title="Heading (Ctrl+H)" aria-label="Heading">
                        <Heading2 size={14} />
                    </button>
                    <button type="button" className="icon-btn" onClick={handleQuote} title="Quote (Ctrl+Shift+Q)" aria-label="Quote">
                        <Quote size={14} />
                    </button>
                    <button type="button" className="icon-btn" onClick={handleList} title="List (Ctrl+Shift+L)" aria-label="List">
                        <List size={14} />
                    </button>
                    <div className="toolbar-divider" />
                    <button type="button" className="icon-btn" onClick={handleLink} title="Link (Ctrl+K)" aria-label="Link">
                        <Link size={14} />
                    </button>
                    <button type="button" className="icon-btn" onClick={handleInsertImageClick} title="Insert Image" aria-label="Insert Image">
                        <Image size={14} />
                    </button>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <button
                            type="button"
                            className={`icon-btn ${showTablePicker ? 'active' : ''}`}
                            onClick={() => setShowTablePicker(prev => !prev)}
                            title="Insert Table"
                            aria-label="Insert Table"
                        >
                            <Table size={14} />
                        </button>
                        {showTablePicker && (
                            <>
                                <div className="dropdown-backdrop" onClick={() => setShowTablePicker(false)} />
                                <div className={`table-picker-popover ${isMobile ? 'mobile' : ''}`}>
                                    <div className="table-picker-label">
                                        {hoveredCell ? `${hoveredCell.r} x ${hoveredCell.c} Table` : 'Select Table Size'}
                                    </div>
                                    <div
                                        className="table-picker-grid"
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
                                                    className={`table-picker-cell ${isHighlighted ? 'highlighted' : ''}`}
                                                />
                                            );
                                        })}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                    <button type="button" className="icon-btn" onClick={handleCode} title="Inline Code (Ctrl+`)" aria-label="Inline Code">
                        <Code size={14} />
                    </button>
                    <button type="button" className="icon-btn" onClick={handleCodeBlock} title="Code Block (Ctrl+Shift+C)" aria-label="Code Block">
                        <Code2 size={14} />
                    </button>

                    <div className="editor-fmt-spacer" />

                    {isSplit && isNarrowViewport && sidebarVisible && !isMobile && (
                        <button
                            type="button"
                            className="editor-split-hint-btn"
                            onClick={() => (onCollapseSidebar ? onCollapseSidebar() : onToggleSidebar?.())}
                            title="Collapse sidebar for more split-view width"
                        >
                            <PanelLeftClose size={12} />
                            <span>More room</span>
                        </button>
                    )}

                    <button
                        type="button"
                        className="editor-fmt-find-btn"
                        onClick={handleOpenSearch}
                        title="Find and Replace (Ctrl+F)"
                        aria-label="Find and Replace"
                    >
                        <Search size={13} />
                        <span className="editor-fmt-find-label">Find</span>
                        <span className="editor-fmt-find-kbd">Ctrl+F</span>
                    </button>
                </div>
            )}

            {showLegacyBanner && (
                <div className="legacy-images-banner" role="status">
                    <div className="legacy-images-info">
                        <Image size={14} />
                        <span>
                            {legacyImageCount} inline base64 {legacyImageCount === 1 ? 'image' : 'images'} detected in this note. Compact to short references for a clean editor.
                        </span>
                    </div>
                    <div className="legacy-images-actions">
                        <button
                            type="button"
                            className="legacy-compact-btn"
                            onClick={handleCompactLegacyImages}
                            disabled={isCompactingImages}
                        >
                            {isCompactingImages ? (
                                <>
                                    <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} />
                                    <span>Compacting...</span>
                                </>
                            ) : (
                                <span>Compact inline images</span>
                            )}
                        </button>
                        <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setDismissedLegacyNoteId(activeNoteId)}
                            title="Dismiss"
                            aria-label="Dismiss banner"
                            style={{ minWidth: '24px', minHeight: '24px', padding: '2px' }}
                        >
                            <X size={14} />
                        </button>
                    </div>
                </div>
            )}

            {visibleImageNotice && (
                <div className={`legacy-images-banner ${visibleImageNotice.type}`} role="status">
                    <div className="legacy-images-info">
                        {visibleImageNotice.type === 'success' ? <Check size={14} /> : <AlertCircle size={14} />}
                        <span>{visibleImageNotice.message}</span>
                    </div>
                    <button
                        type="button"
                        className="icon-btn"
                        onClick={() => setImageNotice(null)}
                        aria-label="Dismiss notice"
                        style={{ minWidth: '24px', minHeight: '24px', padding: '2px' }}
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {showTrashBanner && (
                <div className="trash-banner">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Trash2 size={16} color="var(--danger)" />
                        <span>This note is in the Trash. Edits are disabled.</span>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                        <button
                            className="btn-secondary"
                            onClick={() => onRestoreNote?.(activeNote.id)}
                            style={{ padding: '4px 12px', fontSize: '0.85rem', cursor: 'pointer' }}
                        >
                            Restore
                        </button>
                        <button
                            className="btn-danger"
                            onClick={() => onDeleteNote?.(activeNote.id)}
                            style={{ padding: '4px 12px', fontSize: '0.85rem', cursor: 'pointer' }}
                        >
                            Delete Permanently
                        </button>
                        <button
                            className="icon-btn"
                            onClick={() => setDismissedTrashNoteId(activeNoteId)}
                            title="Dismiss Banner"
                            aria-label="Dismiss Banner"
                            style={{ minWidth: '26px', minHeight: '26px', padding: '4px' }}
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>
            )}

            {!isLockedAndNotUnlocked && noteTags.length > 0 && (
                <div className="editor-compact-tags" aria-label="Note tags">
                    {noteTags.map((tag) => (
                        <span key={tag} className="editor-compact-tag-chip" style={{ '--tag-color': getTagColor(tag) }}>
                            #{tag}
                            {!activeNote.deletedAt && (
                                <button
                                    type="button"
                                    className="editor-compact-tag-remove"
                                    onClick={() => removeTag(tag)}
                                    aria-label={`Remove tag ${tag}`}
                                >
                                    <X size={10} />
                                </button>
                            )}
                        </span>
                    ))}
                </div>
            )}

            <div className="editor-workspace-row">
                <div
                    ref={splitContainerRef}
                    className={`editor-preview-container${isResizing ? ' is-resizing' : ''}${isLockedAndNotUnlocked ? ' is-locked' : ''}`}
                >
                {isLockedAndNotUnlocked ? (
                    <div
                        className={`lock-overlay ${shake ? 'shake' : ''}`}
                        style={{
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
                            margin: 'auto',
                        }}
                    >
                        <div
                            style={{
                                width: '48px',
                                height: '48px',
                                borderRadius: '50%',
                                background: 'var(--primary-soft)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'var(--primary-color)',
                                marginBottom: '8px',
                            }}
                        >
                            <Lock size={24} />
                        </div>
                        <h2 style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                            This note is locked
                        </h2>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0, lineHeight: 1.5 }}>
                            It is encrypted using AES-256. Enter the password to view and edit its contents.
                        </p>
                        <form
                            onSubmit={async (e) => {
                                e.preventDefault();
                                const pwd = e.target.password.value;
                                if (!pwd) return;
                                const success = onUnlockNoteInMemory ? await onUnlockNoteInMemory(pwd) : false;
                                if (!success) {
                                    setUnlockErrorNoteId(activeNoteId);
                                    setShakeNoteId(activeNoteId);
                                    clearTimeout(shakeTimeoutRef.current);
                                    shakeTimeoutRef.current = setTimeout(() => setShakeNoteId(null), 500);
                                } else {
                                    setUnlockErrorNoteId(null);
                                }
                            }}
                            style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '8px' }}
                        >
                            <input
                                type="password"
                                name="password"
                                placeholder="Enter password"
                                autoFocus
                                className={`custom-field${unlockError ? ' error' : ''}`}
                                onChange={() => { if (unlockError) setUnlockErrorNoteId(null); }}
                            />
                            <button
                                type="submit"
                                className="btn-primary"
                                style={{ width: '100%', padding: '10px', borderRadius: '6px' }}
                            >
                                Unlock
                            </button>
                        </form>
                    </div>
                ) : (
                    <>
                        {showEditor && (
                            <div
                                ref={editorPaneRef}
                                className="editor-pane"
                                style={{ width: isSplit ? `${splitRatio}%` : '100%' }}
                            >
                                {isSplit && (
                                    <div className="pane-header">
                                        <span className="pane-header-label">
                                            <Edit3 size={11} />
                                            <span>Markdown</span>
                                        </span>
                                        <span className="pane-header-meta">{Math.round(splitRatio)}%</span>
                                    </div>
                                )}
                                <CodeEditor
                                    ref={editorRef}
                                    noteId={activeNoteId}
                                    value={noteContent}
                                    onChange={handleContentChange}
                                    onKeyDown={(e) => {
                                        if (handleSlashKeyDown(e)) return true;
                                        if (handleWikiKeyDown(e)) return true;
                                        return false;
                                    }}
                                    onPaste={handlePaste}
                                    onDragOver={(e) => {
                                        e.preventDefault();
                                        setIsDragging(true);
                                    }}
                                    onDragLeave={(e) => {
                                        if (e.currentTarget === e.target) {
                                            setIsDragging(false);
                                        }
                                    }}
                                    onDrop={handleDrop}
                                    onScroll={handleEditorScroll}
                                    theme={theme}
                                    format={noteFormat}
                                    lineNumbers={showLineNumbers}
                                    spellcheck={noteFormat === 'text'}
                                    placeholder={noteFormat === 'markdown' ? 'Type your markdown here... (try "/" for commands)' : 'Type your text here...'}
                                    readOnly={!!activeNote.deletedAt}
                                />
                                {isDragging && (
                                    <div className="editor-drop-overlay">
                                        <Image size={28} />
                                        <span>Drop image to insert</span>
                                    </div>
                                )}
                                {slashMenu.show && filteredSlashCommands.length > 0 && (
                                    <div
                                        ref={slashMenuRef}
                                        className="slash-menu"
                                        style={{
                                            position: 'absolute',
                                            top: `${slashMenu.coords?.top ?? (isSplit ? 66 : 52)}px`,
                                            left: `${slashMenu.coords?.left ?? (isMobile ? 12 : 24)}px`,
                                            maxWidth: 'calc(100% - 24px)',
                                        }}
                                    >
                                        <div className="slash-menu-header">Commands</div>
                                        {filteredSlashCommands.map((cmd, i) => (
                                            <button
                                                type="button"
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
                                            top: `${wikiMenu.coords?.top ?? (isSplit ? 66 : 52)}px`,
                                            left: `${wikiMenu.coords?.left ?? (isMobile ? 12 : 24)}px`,
                                            maxWidth: 'calc(100% - 24px)',
                                        }}
                                    >
                                        <div className="slash-menu-header">Link Note</div>
                                        {filteredWikiNotes.map((opt, i) => (
                                            <button
                                                type="button"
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
                                                    {opt.isCreationOption && (
                                                        <span className="slash-menu-item-desc">Creates a new note with this title</span>
                                                    )}
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {isSplit && (
                            <div
                                className={`split-resizer${isResizing ? ' dragging' : ''}`}
                                role="separator"
                                aria-orientation="vertical"
                                aria-label="Resize editor and preview panes"
                                aria-valuemin={MIN_SPLIT_RATIO}
                                aria-valuemax={MAX_SPLIT_RATIO}
                                aria-valuenow={Math.round(splitRatio)}
                                tabIndex={0}
                                title="Drag to resize panes (double-click to reset to 50%)"
                                onPointerDown={handleResizerPointerDown}
                                onDoubleClick={handleResizerDoubleClick}
                                onKeyDown={handleResizerKeyDown}
                            />
                        )}

                        {showPreview && (
                            <div className="preview-pane">
                                {isSplit && (
                                    <div className="pane-header">
                                        <span className="pane-header-label">
                                            <Eye size={11} />
                                            <span>Preview</span>
                                        </span>
                                        <span className="pane-header-meta">{Math.round(100 - splitRatio)}%</span>
                                    </div>
                                )}
                                <div
                                    className="preview-scroll-area"
                                    ref={previewRef}
                                    onScroll={handlePreviewScroll}
                                >
                                    <div className="preview-content-inner">
                                        <MarkdownRenderer
                                            content={noteContent}
                                            theme={theme}
                                            notes={notes}
                                            onNavigateToNote={onNavigateToNote}
                                            onResolveNote={onResolveNote}
                                            onToggleCheckbox={handleToggleCheckbox}
                                            interactiveCheckboxes={!activeNote.deletedAt}
                                            onImageClick={handleImageClick}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

                {showInspector && !isLockedAndNotUnlocked && (
                    <>
                        <div className="inspector-backdrop" onClick={() => setShowInspector(false)} />
                        <aside className="inspector-panel" aria-label="Note Inspector">
                            <div className="inspector-header">
                                <div className="inspector-tabs" role="tablist" aria-label="Inspector sections">
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={inspectorTab === 'outline'}
                                        className={`inspector-tab ${inspectorTab === 'outline' ? 'active' : ''}`}
                                        onClick={() => setInspectorTab('outline')}
                                    >
                                        <span>Outline</span>
                                    </button>
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={inspectorTab === 'links'}
                                        className={`inspector-tab ${inspectorTab === 'links' ? 'active' : ''}`}
                                        onClick={() => setInspectorTab('links')}
                                    >
                                        <span>Links</span>
                                        {backlinks.length > 0 && (
                                            <span className="inspector-tab-count">{backlinks.length}</span>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={inspectorTab === 'info'}
                                        className={`inspector-tab ${inspectorTab === 'info' ? 'active' : ''}`}
                                        onClick={() => setInspectorTab('info')}
                                    >
                                        <span>Info</span>
                                    </button>
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={inspectorTab === 'history'}
                                        className={`inspector-tab ${inspectorTab === 'history' ? 'active' : ''}`}
                                        onClick={() => setInspectorTab('history')}
                                    >
                                        <span>History</span>
                                        {historySnapshots.length > 0 && (
                                            <span className="inspector-tab-count">{historySnapshots.length}</span>
                                        )}
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    className="icon-btn inspector-close-btn"
                                    onClick={() => setShowInspector(false)}
                                    aria-label="Close Inspector"
                                    title="Close Inspector"
                                >
                                    <X size={14} />
                                </button>
                            </div>

                            <div className="inspector-body" role="tabpanel">
                                {inspectorTab === 'outline' && (
                                    tocHeadings.length === 0 ? (
                                        <div className="inspector-empty">
                                            Add Markdown headings (<code>#</code>, <code>##</code>, <code>###</code>) to generate a live outline.
                                        </div>
                                    ) : (
                                        <div className="inspector-toc-list">
                                            {tocHeadings.map((h) => (
                                                <button
                                                    key={h.id}
                                                    type="button"
                                                    onClick={() => {
                                                        handleTOCClick(h);
                                                        if (isMobile) setShowInspector(false);
                                                    }}
                                                    style={{ paddingLeft: `${(h.level - 1) * 12 + 8}px` }}
                                                    className={`inspector-toc-btn${activeHeadingId === h.id ? ' active' : ''}`}
                                                    title={h.title}
                                                >
                                                    {h.title}
                                                </button>
                                            ))}
                                        </div>
                                    )
                                )}

                                {inspectorTab === 'links' && (
                                    backlinks.length === 0 ? (
                                        <div className="inspector-empty">
                                            No other notes link to this note yet. Use <code>[[{activeNote.title || 'Note Title'}]]</code> in another note to connect it.
                                        </div>
                                    ) : (
                                        backlinks.map((link) => (
                                            <button
                                                key={link.id}
                                                type="button"
                                                className="inspector-card"
                                                onClick={() => onNavigateToNote?.(link.id)}
                                            >
                                                <span className="inspector-card-title">{link.title}</span>
                                                <span className="inspector-card-snippet">
                                                    {renderBacklinkSnippet(link.content, activeNote.title)}
                                                </span>
                                            </button>
                                        ))
                                    )
                                )}

                                {inspectorTab === 'info' && (
                                    <>
                                        <div className="inspector-section">
                                            <div className="inspector-section-label">
                                                <Tag size={11} />
                                                <span>Tags</span>
                                            </div>
                                            {noteTags.length > 0 && (
                                                <div className="inspector-tags-wrap">
                                                    {noteTags.map((tag) => (
                                                        <span
                                                            key={tag}
                                                            className="editor-compact-tag-chip"
                                                            style={{ '--tag-color': getTagColor(tag) }}
                                                        >
                                                            #{tag}
                                                            {!activeNote.deletedAt && (
                                                                <button
                                                                    type="button"
                                                                    className="editor-compact-tag-remove"
                                                                    onClick={() => removeTag(tag)}
                                                                    aria-label={`Remove tag ${tag}`}
                                                                >
                                                                    <X size={10} />
                                                                </button>
                                                            )}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                            {!activeNote.deletedAt && (
                                                <input
                                                    type="text"
                                                    className="inspector-tag-input"
                                                    placeholder="Add tag and press Enter..."
                                                    value={tagInput}
                                                    onChange={(e) => setTagInput(e.target.value)}
                                                    onKeyDown={handleTagKeyDown}
                                                    onBlur={() => {
                                                        if (tagInput.trim()) addTag(tagInput);
                                                    }}
                                                    maxLength={24}
                                                    aria-label="Add tag"
                                                />
                                            )}
                                        </div>

                                        <div className="inspector-section">
                                            <div className="inspector-section-label">
                                                <Info size={11} />
                                                <span>Statistics</span>
                                            </div>
                                            <div className="inspector-stats-grid">
                                                <div className="inspector-stat-tile">
                                                    <span className="inspector-stat-value">{wordCount.toLocaleString()}</span>
                                                    <span className="inspector-stat-label">Words</span>
                                                </div>
                                                <div className="inspector-stat-tile">
                                                    <span className="inspector-stat-value">{charCount.toLocaleString()}</span>
                                                    <span className="inspector-stat-label">Characters</span>
                                                </div>
                                                <div className="inspector-stat-tile">
                                                    <span className="inspector-stat-value">{lineCount.toLocaleString()}</span>
                                                    <span className="inspector-stat-label">Lines</span>
                                                </div>
                                                <div className="inspector-stat-tile">
                                                    <span className="inspector-stat-value">{readingTime}</span>
                                                    <span className="inspector-stat-label">Read time</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="inspector-section">
                                            <div className="inspector-section-label">
                                                <FileText size={11} />
                                                <span>Details</span>
                                            </div>
                                            <div className="inspector-meta-row">
                                                <span className="inspector-meta-label">Format</span>
                                                <span className="inspector-meta-value">
                                                    {noteFormat === 'markdown' ? 'Markdown' : 'Plain Text'}
                                                </span>
                                            </div>
                                            <div className="inspector-meta-row">
                                                <span className="inspector-meta-label">Created</span>
                                                <span className="inspector-meta-value">
                                                    {activeNote.createdAt ? new Date(activeNote.createdAt).toLocaleDateString() : 'Unknown'}
                                                </span>
                                            </div>
                                            <div className="inspector-meta-row">
                                                <span className="inspector-meta-label">Updated</span>
                                                <span className="inspector-meta-value">
                                                    {activeNote.updatedAt ? new Date(activeNote.updatedAt).toLocaleString() : 'Unknown'}
                                                </span>
                                            </div>
                                            <div className="inspector-meta-row">
                                                <span className="inspector-meta-label">Protection</span>
                                                <span className={`inspector-status-badge${isLocked ? ' encrypted' : ''}`}>
                                                    {isLocked ? <Lock size={10} /> : <Unlock size={10} />}
                                                    <span>{isLocked ? 'Encrypted' : 'Standard'}</span>
                                                </span>
                                            </div>
                                        </div>
                                    </>
                                )}

                                {inspectorTab === 'history' && (
                                    historySnapshots.length === 0 ? (
                                        <div className="inspector-empty">
                                            No version snapshots yet. Snapshots are saved automatically every 5 minutes when edits occur.
                                        </div>
                                    ) : (
                                        historySnapshots.map((snapshot) => (
                                            <div key={snapshot.id} className="inspector-card" style={{ cursor: 'default' }}>
                                                <span className="inspector-card-title">{snapshot.title}</span>
                                                <span className="inspector-card-meta">
                                                    <Clock size={10} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                                                    {new Date(snapshot.timestamp).toLocaleString()}
                                                </span>
                                                <button
                                                    type="button"
                                                    className="inspector-card-action"
                                                    onClick={() => handleCompareHistory(snapshot)}
                                                >
                                                    <Eye size={12} />
                                                    <span>Compare &amp; Restore</span>
                                                </button>
                                            </div>
                                        ))
                                    )
                                )}
                            </div>
                        </aside>
                    </>
                )}
            </div>

            {isCompareModalOpen && compareSnapshot && (
                <div
                    className="compare-modal-overlay"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) {
                            setIsCompareModalOpen(false);
                            setCompareSnapshot(null);
                        }
                    }}
                >
                    <div className="compare-modal-card">
                        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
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
                                aria-label="Close compare modal"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div
                            style={{
                                flex: 1,
                                overflowY: 'auto',
                                padding: '20px',
                                background: 'var(--bg-editor)',
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.9rem',
                                lineHeight: 1.5,
                                whiteSpace: 'pre-wrap',
                            }}
                        >
                            {computeLineDiff(compareSnapshot.content, noteContent).map((line, idx) => {
                                let bgColor = 'transparent';
                                let textColor = 'var(--text-primary)';
                                let prefix = ' ';

                                if (line.type === 'added') {
                                    bgColor = 'rgba(16, 185, 129, 0.15)';
                                    textColor = 'var(--success)';
                                    prefix = '+';
                                } else if (line.type === 'removed') {
                                    bgColor = 'rgba(239, 68, 68, 0.15)';
                                    textColor = 'var(--danger)';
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
                                            gap: '8px',
                                        }}
                                    >
                                        <span style={{ userSelect: 'none', opacity: 0.5, width: '12px' }}>{prefix}</span>
                                        <span>{line.text}</span>
                                    </div>
                                );
                            })}
                        </div>

                        <div style={{ padding: '16px 20px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '12px', flexShrink: 0 }}>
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
                                        content: compareSnapshot.content,
                                        updatedAt: new Date().toISOString(),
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

            {lightboxImage && (
                <div
                    className="image-lightbox-overlay"
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightboxImage.alt || 'Image preview'}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) {
                            setLightboxImage(null);
                        }
                    }}
                >
                    <button
                        type="button"
                        className="image-lightbox-close"
                        onClick={() => setLightboxImage(null)}
                        aria-label="Close image preview"
                        title="Close (Esc)"
                    >
                        <X size={18} />
                    </button>
                    <div
                        className="image-lightbox-content"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <img
                            src={lightboxImage.src}
                            alt={lightboxImage.alt}
                            className="image-lightbox-img"
                        />
                        {lightboxImage.alt && (
                            <div className="image-lightbox-caption">{lightboxImage.alt}</div>
                        )}
                    </div>
                </div>
            )}

            <div className="status-bar">
                <div className="status-bar-metrics">
                    <span>{wordCount} words</span>
                    <span className="status-hide-sm">{charCount} chars</span>
                    <span className="status-hide-sm">{lineCount} lines</span>
                    <span style={{ color: 'var(--primary-color)' }}>{readingTime}</span>
                </div>
                <div className="status-bar-right">
                    <button
                        type="button"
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
