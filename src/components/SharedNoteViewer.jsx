import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
    Download,
    BookmarkPlus,
    AlertCircle,
    ArrowLeft,
    Lock,
    Clock,
    Loader2,
    Copy,
    Check,
    Eye,
    EyeOff,
    ShieldCheck,
    Sun,
    Moon,
    Link2,
    List,
    X,
    MoreHorizontal,
    RefreshCw,
    FileCode2,
} from 'lucide-react';
import { fetchSharedNote, getShareParams, decryptSharedPassword } from '../lib/sharing';
import { isValidPasteId, isValidShareKey } from '../lib/router';
import MarkdownRenderer, { extractHeadings } from './MarkdownRenderer';

const DEFAULT_NOOP = () => {};

function formatTimeRemaining(seconds) {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return null;
    if (seconds <= 0) return 'Expired';
    if (seconds < 60) return 'Less than a minute left';
    if (seconds < 3600) {
        const mins = Math.floor(seconds / 60);
        return `${mins} ${mins === 1 ? 'min' : 'mins'} left`;
    }
    if (seconds < 86400) {
        const hours = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        return mins > 0 ? `${hours}h ${mins}m left` : `${hours}h left`;
    }
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    return hours > 0 ? `${days}d ${hours}h left` : `${days} ${days === 1 ? 'day' : 'days'} left`;
}

function sanitizeFilename(title) {
    const forbidden = new Set(['<', '>', ':', '"', '/', '\\', '|', '?', '*']);
    const raw = String(title || 'shared-note');
    let filtered = '';
    for (let i = 0; i < raw.length; i += 1) {
        const ch = raw[i];
        const code = raw.charCodeAt(i);
        if (code < 0x20 || forbidden.has(ch)) continue;
        filtered += ch;
    }
    const cleaned = filtered.replace(/\s+/g, ' ').trim().slice(0, 100);
    return cleaned || 'shared-note';
}

async function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Legacy fallback below
        }
    }
    try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
    } catch {
        return false;
    }
}

function stripNonProseForStats(content) {
    return content
        .replace(/data:[a-zA-Z0-9/+.-]+;base64,[A-Za-z0-9+/=]+/gi, ' ')
        .replace(/^[ \t]*\[[^\]]+\]:[ \t]*\S+(?:[ \t]+(?:"[^"]*"|'[^']*'|\([^)]*\)))?[ \t]*$/gm, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/img:\/\/[a-zA-Z0-9_-]+/gi, ' ')
        .replace(/https?:\/\/\S+/gi, ' ');
}

function getReadingStats(content) {
    if (!content) return { wordCount: 0, readingTime: '0 min read' };
    const cleaned = stripNonProseForStats(content);
    const matches = cleaned.match(/\b[\w']+\b/g);
    const words = matches ? matches.length : 0;
    if (words === 0) return { wordCount: 0, readingTime: '< 1 min read' };
    const minutes = Math.max(1, Math.ceil(words / 220));
    return { wordCount: words, readingTime: `${minutes} min read` };
}

function isValidShareParams(params) {
    if (!params) return false;
    return isValidPasteId(params.pasteId) && isValidShareKey(params.key);
}

function findHeadingElement(container, headingId) {
    if (!container || !headingId) return null;
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
        return container.querySelector(`#${CSS.escape(headingId)}`);
    }
    return container.querySelector(`[id="${String(headingId).replace(/"/g, '\\"')}"]`);
}

const SharedNoteViewer = ({
    onSaveToNotes,
    onGoHome,
    theme = 'dark',
    onToggleTheme = DEFAULT_NOOP,
}) => {
    const [noteData, setNoteData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [canRetry, setCanRetry] = useState(false);
    const [saved, setSaved] = useState(false);
    const [expiresAt, setExpiresAt] = useState(null);
    const [remainingSeconds, setRemainingSeconds] = useState(null);

    const [passwordRequired, setPasswordRequired] = useState(false);
    const [encryptedData, setEncryptedData] = useState(null);
    const [noteFormat, setNoteFormat] = useState('markdown');
    const [password, setPassword] = useState('');
    const [showPw, setShowPw] = useState(false);
    const [pwError, setPwError] = useState('');
    const [unlocking, setUnlocking] = useState(false);

    const [copiedType, setCopiedType] = useState(null);
    const [scrollProgress, setScrollProgress] = useState(0);
    const [activeHeadingId, setActiveHeadingId] = useState('');
    const [tocOpen, setTocOpen] = useState(false);
    const [moreMenuOpen, setMoreMenuOpen] = useState(false);
    const [lightbox, setLightbox] = useState(null);

    const pageRef = useRef(null);
    const articleBodyRef = useRef(null);
    const moreMenuRef = useRef(null);
    const copyTimerRef = useRef(null);
    const mountedRef = useRef(true);
    const originalTitleRef = useRef(typeof document !== 'undefined' ? document.title : 'ZenMark');

    const handleToggleTheme = useCallback(() => {
        if (typeof onToggleTheme === 'function') {
            onToggleTheme();
        }
    }, [onToggleTheme]);

    const handleGoHome = useCallback(() => {
        if (typeof onGoHome === 'function') {
            onGoHome();
        } else {
            window.location.assign('/');
        }
    }, [onGoHome]);

    const isMarkdown = noteData?.format === 'markdown' || noteData?.format === undefined;
    const noteContent = noteData?.content || '';

    const { wordCount, readingTime } = useMemo(
        () => getReadingStats(noteContent),
        [noteContent]
    );

    const headings = useMemo(() => {
        if (!isMarkdown || !noteContent) return [];
        const raw = extractHeadings(noteContent);
        if (!Array.isArray(raw)) return [];
        return raw.filter((h) => h && h.id && h.title && h.level <= 4);
    }, [isMarkdown, noteContent]);

    const minHeadingLevel = useMemo(() => {
        if (headings.length === 0) return 1;
        return headings.reduce((min, h) => Math.min(min, h.level), 6);
    }, [headings]);

    const hasToc = headings.length > 0;

    useEffect(() => {
        mountedRef.current = true;
        const savedTitle = originalTitleRef.current;
        return () => {
            mountedRef.current = false;
            if (copyTimerRef.current) {
                clearTimeout(copyTimerRef.current);
            }
            if (typeof document !== 'undefined') {
                document.title = savedTitle;
            }
        };
    }, []);

    useEffect(() => {
        if (typeof document === 'undefined') return;
        if (noteData?.title) {
            document.title = `${noteData.title} — ZenMark`;
        } else if (passwordRequired) {
            document.title = 'Protected Note — ZenMark';
        }
    }, [noteData?.title, passwordRequired]);

    const runFetch = useCallback(async () => {
        const params = getShareParams();
        if (!isValidShareParams(params)) {
            if (!mountedRef.current) return;
            setError('This share link is invalid or incomplete. Please check the full URL including the key after #.');
            setCanRetry(false);
            setLoading(false);
            return;
        }

        const result = await fetchSharedNote(params.pasteId, params.key);
        if (!mountedRef.current) return;

        setLoading(false);

        if (result?.success) {
            if (typeof result.timeToLive === 'number' && result.timeToLive > 0) {
                setExpiresAt(Date.now() + result.timeToLive * 1000);
                setRemainingSeconds(result.timeToLive);
            }

            if (result.passwordProtected) {
                setPasswordRequired(true);
                setEncryptedData(result.encryptedData);
                setNoteFormat(result.format || 'markdown');
            } else {
                setNoteData(result.noteData || { title: 'Shared Note', content: '', format: 'markdown' });
            }
        } else {
            const msg = result?.error || 'Failed to load this shared note.';
            setError(msg);
            setCanRetry(!/invalid|expired|deleted/i.test(msg));
        }
    }, []);

    const handleRetry = useCallback(() => {
        setLoading(true);
        setError('');
        setCanRetry(false);
        setPasswordRequired(false);
        setNoteData(null);
        setSaved(false);
        setExpiresAt(null);
        setRemainingSeconds(null);
        runFetch();
    }, [runFetch]);

    useEffect(() => {
        const timerId = window.setTimeout(() => {
            runFetch();
        }, 0);
        return () => window.clearTimeout(timerId);
    }, [runFetch]);

    useEffect(() => {
        if (!expiresAt) return undefined;

        let timerId = null;

        const scheduleNext = () => {
            const secs = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
            const nextDelay = secs < 120 ? 1000 : 30000;
            timerId = window.setTimeout(() => {
                const updated = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
                setRemainingSeconds(updated);
                if (updated > 0) {
                    scheduleNext();
                }
            }, nextDelay);
        };

        scheduleNext();

        return () => {
            if (timerId !== null) {
                window.clearTimeout(timerId);
            }
        };
    }, [expiresAt]);

    useEffect(() => {
        const container = pageRef.current;
        if (!container || !noteData) return undefined;

        let rafId = null;

        const updateScrollState = () => {
            rafId = null;
            const maxScroll = container.scrollHeight - container.clientHeight;
            if (maxScroll <= 0) {
                setScrollProgress(0);
            } else {
                const ratio = Math.min(1, Math.max(0, container.scrollTop / maxScroll));
                setScrollProgress(ratio);
            }

            if (headings.length === 0) {
                setActiveHeadingId('');
                return;
            }

            const bodyEl = articleBodyRef.current;
            if (!bodyEl) return;

            const containerTop = container.getBoundingClientRect().top;
            const activationOffset = containerTop + 104;
            let currentId = headings[0].id;

            for (let i = 0; i < headings.length; i += 1) {
                const el = findHeadingElement(bodyEl, headings[i].id);
                if (!el) continue;
                const rect = el.getBoundingClientRect();
                if (rect.top <= activationOffset) {
                    currentId = headings[i].id;
                } else {
                    break;
                }
            }

            setActiveHeadingId(currentId);
        };

        const handleScroll = () => {
            if (rafId !== null) return;
            rafId = window.requestAnimationFrame(updateScrollState);
        };

        updateScrollState();
        container.addEventListener('scroll', handleScroll, { passive: true });
        window.addEventListener('resize', handleScroll, { passive: true });

        return () => {
            container.removeEventListener('scroll', handleScroll);
            window.removeEventListener('resize', handleScroll);
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId);
            }
        };
    }, [noteData, headings]);

    useEffect(() => {
        if (!lightbox && !tocOpen && !moreMenuOpen) return undefined;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                if (lightbox) {
                    setLightbox(null);
                } else if (moreMenuOpen) {
                    setMoreMenuOpen(false);
                } else if (tocOpen) {
                    setTocOpen(false);
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightbox, tocOpen, moreMenuOpen]);

    useEffect(() => {
        if (!moreMenuOpen) return undefined;

        const handleOutside = (e) => {
            if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
                setMoreMenuOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('touchstart', handleOutside, { passive: true });
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('touchstart', handleOutside);
        };
    }, [moreMenuOpen]);

    useEffect(() => {
        if (!tocOpen) return undefined;
        const mql = window.matchMedia('(min-width: 1100px)');
        const onChange = (e) => {
            if (e.matches) setTocOpen(false);
        };
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    }, [tocOpen]);

    const flashCopied = useCallback((type) => {
        setCopiedType(type);
        if (copyTimerRef.current) {
            clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
            if (mountedRef.current) setCopiedType(null);
        }, 2000);
    }, []);

    const handleCopyLink = useCallback(async () => {
        const ok = await copyTextToClipboard(window.location.href);
        flashCopied(ok ? 'link' : 'error');
        setMoreMenuOpen(false);
    }, [flashCopied]);

    const handleCopyMarkdown = useCallback(async () => {
        if (!noteData) return;
        const text = noteData.title && isMarkdown
            ? `# ${noteData.title}\n\n${noteData.content || ''}`
            : (noteData.content || '');
        const ok = await copyTextToClipboard(text);
        flashCopied(ok ? 'markdown' : 'error');
        setMoreMenuOpen(false);
    }, [noteData, isMarkdown, flashCopied]);

    const handleDownload = useCallback(() => {
        if (!noteData) return;
        const ext = isMarkdown ? 'md' : 'txt';
        const content = noteData.title && isMarkdown
            ? `# ${noteData.title}\n\n${noteData.content || ''}`
            : (noteData.content || '');
        const blob = new Blob([content], { type: isMarkdown ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${sanitizeFilename(noteData.title)}.${ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMoreMenuOpen(false);
    }, [noteData, isMarkdown]);

    const handleSaveToNotes = useCallback(() => {
        if (noteData && !saved && typeof onSaveToNotes === 'function') {
            onSaveToNotes(noteData);
            setSaved(true);
        }
    }, [noteData, saved, onSaveToNotes]);

    const handleUnlock = useCallback(async (e) => {
        e.preventDefault();
        if (!password) {
            setPwError('Enter the password to unlock this note.');
            return;
        }
        setUnlocking(true);
        setPwError('');
        try {
            const result = await decryptSharedPassword(encryptedData, password);
            if (!mountedRef.current) return;
            setUnlocking(false);
            if (result === null) {
                setPwError('Incorrect password. Please try again.');
                return;
            }
            setNoteData({ ...result, format: noteFormat });
            setPasswordRequired(false);
            setPassword('');
        } catch {
            if (!mountedRef.current) return;
            setUnlocking(false);
            setPwError('Unable to decrypt note. Please try again.');
        }
    }, [password, encryptedData, noteFormat]);

    const handleImageClick = useCallback((src, alt) => {
        if (!src) return;
        setLightbox({ src, alt: alt || '' });
    }, []);

    const handleHeadingClick = useCallback((headingId) => {
        const container = pageRef.current;
        const bodyEl = articleBodyRef.current;
        if (!container || !bodyEl) return;

        const target = findHeadingElement(bodyEl, headingId);
        if (!target) return;

        const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const topbarOffset = 76;
        const targetTop = container.scrollTop + (target.getBoundingClientRect().top - container.getBoundingClientRect().top) - topbarOffset;

        container.scrollTo({
            top: Math.max(0, targetTop),
            behavior: prefersReduced ? 'auto' : 'smooth',
        });
        setActiveHeadingId(headingId);
        setTocOpen(false);
    }, []);

    const formattedTtl = useMemo(() => formatTimeRemaining(remainingSeconds), [remainingSeconds]);
    const isLight = theme === 'light';
    const themeLabel = isLight ? 'Switch to dark theme' : 'Switch to light theme';
    const ThemeIcon = isLight ? Moon : Sun;

    const renderTocItems = () => (
        <ul className="sv-toc-list">
            {headings.map((heading) => {
                const depth = Math.max(0, Math.min(3, heading.level - minHeadingLevel));
                const isActive = activeHeadingId === heading.id;
                return (
                    <li key={heading.id} className="sv-toc-item">
                        <button
                            type="button"
                            className={`sv-toc-link sv-toc-depth-${depth}${isActive ? ' is-active' : ''}`}
                            onClick={() => handleHeadingClick(heading.id)}
                            title={heading.title}
                        >
                            {heading.title}
                        </button>
                    </li>
                );
            })}
        </ul>
    );

    const renderStateTopbar = () => (
        <header className="sv-topbar">
            <div className="sv-topbar-inner">
                <div className="sv-topbar-left">
                    <button type="button" className="sv-brand" onClick={handleGoHome} aria-label="Go to ZenMark home">
                        <span className="sv-brand-mark" aria-hidden="true">
                            <FileCode2 size={15} />
                        </span>
                        <span className="sv-brand-name">ZenMark</span>
                    </button>
                    <span className="sv-shared-pill">Shared Note</span>
                </div>
                <div className="sv-topbar-right">
                    <button
                        type="button"
                        className="sv-icon-action"
                        onClick={handleToggleTheme}
                        title={themeLabel}
                        aria-label={themeLabel}
                    >
                        <ThemeIcon size={17} />
                    </button>
                </div>
            </div>
        </header>
    );

    const renderFooter = () => (
        <footer className="sv-footer">
            <div className="sv-footer-inner">
                <span className="sv-footer-credit">
                    <strong>ZenMark</strong>
                    <span className="sv-footer-sep" aria-hidden="true">—</span>
                    <span>Developed by Zahid Mujtaba Mir</span>
                </span>
                <button type="button" className="sv-footer-cta" onClick={handleGoHome}>
                    <ArrowLeft size={14} />
                    <span>Create your own notes</span>
                </button>
            </div>
        </footer>
    );

    if (loading) {
        return (
            <div className="sv-page sv-state-page">
                {renderStateTopbar()}
                <main className="sv-state-main">
                    <div className="sv-center-card" role="status" aria-live="polite">
                        <div className="sv-icon-circle sv-icon-accent">
                            <Loader2 size={26} className="spinner-icon" />
                        </div>
                        <h1 className="sv-card-title">Decrypting Note</h1>
                        <p className="sv-card-desc">
                            Fetching and decrypting end-to-end encrypted content locally in your browser.
                        </p>
                    </div>
                </main>
                {renderFooter()}
            </div>
        );
    }

    if (error) {
        return (
            <div className="sv-page sv-state-page">
                {renderStateTopbar()}
                <main className="sv-state-main">
                    <div className="sv-center-card" role="alert">
                        <div className="sv-icon-circle sv-icon-error">
                            <AlertCircle size={26} />
                        </div>
                        <h1 className="sv-card-title">Unable to Open Note</h1>
                        <p className="sv-card-desc">{error}</p>
                        <div className="sv-card-actions">
                            {canRetry && (
                                <button type="button" className="sv-btn sv-btn-secondary" onClick={handleRetry}>
                                    <RefreshCw size={15} />
                                    <span>Retry</span>
                                </button>
                            )}
                            <button type="button" className="sv-btn sv-btn-primary" onClick={handleGoHome}>
                                <ArrowLeft size={15} />
                                <span>Go to ZenMark</span>
                            </button>
                        </div>
                    </div>
                </main>
                {renderFooter()}
            </div>
        );
    }

    if (passwordRequired) {
        return (
            <div className="sv-page sv-state-page">
                {renderStateTopbar()}
                <main className="sv-state-main">
                    <div className="sv-center-card">
                        <div className="sv-icon-circle sv-icon-accent">
                            <Lock size={24} />
                        </div>
                        <h1 className="sv-card-title">Password Protected</h1>
                        <p className="sv-card-desc">
                            This shared note is encrypted with an additional password. Enter it to decrypt and read.
                        </p>
                        <form onSubmit={handleUnlock} className="sv-pw-form" noValidate>
                            <div className="sv-pw-field">
                                <input
                                    type={showPw ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => {
                                        setPassword(e.target.value);
                                        if (pwError) setPwError('');
                                    }}
                                    autoFocus
                                    autoComplete="current-password"
                                    placeholder="Enter password"
                                    aria-label="Note password"
                                    aria-invalid={Boolean(pwError)}
                                    className={`sv-pw-input${pwError ? ' is-error' : ''}`}
                                />
                                <button
                                    type="button"
                                    className="sv-pw-toggle"
                                    onClick={() => setShowPw((prev) => !prev)}
                                    aria-label={showPw ? 'Hide password' : 'Show password'}
                                    title={showPw ? 'Hide password' : 'Show password'}
                                >
                                    {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                            {pwError && (
                                <p className="sv-pw-error" role="alert">
                                    {pwError}
                                </p>
                            )}
                            <button type="submit" className="sv-btn sv-btn-primary sv-btn-full" disabled={unlocking}>
                                {unlocking ? (
                                    <>
                                        <Loader2 size={15} className="spinner-icon" />
                                        <span>Decrypting...</span>
                                    </>
                                ) : (
                                    <>
                                        <Lock size={15} />
                                        <span>Unlock Note</span>
                                    </>
                                )}
                            </button>
                        </form>
                        {formattedTtl && (
                            <div className="sv-card-meta">
                                <Clock size={12} />
                                <span>{formattedTtl}</span>
                            </div>
                        )}
                    </div>
                </main>
                {renderFooter()}
            </div>
        );
    }

    const downloadExt = isMarkdown ? '.md' : '.txt';

    return (
        <div className="sv-page" ref={pageRef}>
            <header className="sv-topbar">
                <div className="sv-topbar-inner">
                    <div className="sv-topbar-left">
                        <button type="button" className="sv-brand" onClick={handleGoHome} aria-label="Go to ZenMark home">
                            <span className="sv-brand-mark" aria-hidden="true">
                                <FileCode2 size={15} />
                            </span>
                            <span className="sv-brand-name">ZenMark</span>
                        </button>
                        <span className="sv-shared-pill">Shared Note</span>
                    </div>

                    <div className="sv-topbar-right">
                        {hasToc && (
                            <button
                                type="button"
                                className="sv-icon-action sv-toc-trigger"
                                onClick={() => setTocOpen(true)}
                                title="Table of contents"
                                aria-label="Open table of contents"
                                aria-expanded={tocOpen}
                            >
                                <List size={17} />
                            </button>
                        )}

                        <div className="sv-desktop-actions">
                            <button
                                type="button"
                                className={`sv-tool-btn${copiedType === 'link' ? ' is-success' : ''}`}
                                onClick={handleCopyLink}
                                title="Copy share link"
                                aria-label="Copy share link"
                            >
                                {copiedType === 'link' ? <Check size={15} /> : <Link2 size={15} />}
                                <span className="sv-tool-label">{copiedType === 'link' ? 'Copied' : 'Copy Link'}</span>
                            </button>

                            <button
                                type="button"
                                className={`sv-tool-btn${copiedType === 'markdown' ? ' is-success' : ''}`}
                                onClick={handleCopyMarkdown}
                                title={isMarkdown ? 'Copy Markdown' : 'Copy text'}
                                aria-label={isMarkdown ? 'Copy Markdown' : 'Copy text'}
                            >
                                {copiedType === 'markdown' ? <Check size={15} /> : <Copy size={15} />}
                                <span className="sv-tool-label">
                                    {copiedType === 'markdown' ? 'Copied' : (isMarkdown ? 'Copy MD' : 'Copy')}
                                </span>
                            </button>

                            <button
                                type="button"
                                className="sv-tool-btn"
                                onClick={handleDownload}
                                title={`Download ${downloadExt}`}
                                aria-label={`Download ${downloadExt}`}
                            >
                                <Download size={15} />
                                <span className="sv-tool-label">{downloadExt}</span>
                            </button>
                        </div>

                        <button
                            type="button"
                            className="sv-icon-action"
                            onClick={handleToggleTheme}
                            title={themeLabel}
                            aria-label={themeLabel}
                        >
                            <ThemeIcon size={17} />
                        </button>

                        <div className="sv-mobile-more" ref={moreMenuRef}>
                            <button
                                type="button"
                                className="sv-icon-action"
                                onClick={() => setMoreMenuOpen((prev) => !prev)}
                                title="More actions"
                                aria-label="More actions"
                                aria-haspopup="menu"
                                aria-expanded={moreMenuOpen}
                            >
                                <MoreHorizontal size={17} />
                            </button>
                            {moreMenuOpen && (
                                <div className="sv-dropdown" role="menu">
                                    <button type="button" className="sv-dropdown-item" role="menuitem" onClick={handleCopyLink}>
                                        {copiedType === 'link' ? <Check size={15} /> : <Link2 size={15} />}
                                        <span>{copiedType === 'link' ? 'Link Copied' : 'Copy Link'}</span>
                                    </button>
                                    <button type="button" className="sv-dropdown-item" role="menuitem" onClick={handleCopyMarkdown}>
                                        {copiedType === 'markdown' ? <Check size={15} /> : <Copy size={15} />}
                                        <span>
                                            {copiedType === 'markdown'
                                                ? 'Copied'
                                                : (isMarkdown ? 'Copy Markdown' : 'Copy Text')}
                                        </span>
                                    </button>
                                    <button type="button" className="sv-dropdown-item" role="menuitem" onClick={handleDownload}>
                                        <Download size={15} />
                                        <span>Download {downloadExt}</span>
                                    </button>
                                </div>
                            )}
                        </div>

                        <button
                            type="button"
                            className={`sv-save-btn${saved ? ' is-saved' : ''}`}
                            onClick={handleSaveToNotes}
                            disabled={saved}
                            title={saved ? 'Saved to My Notes' : 'Save to My Notes'}
                            aria-label={saved ? 'Saved to My Notes' : 'Save to My Notes'}
                        >
                            {saved ? <Check size={15} /> : <BookmarkPlus size={15} />}
                            <span className="sv-save-label">{saved ? 'Saved' : 'Save to My Notes'}</span>
                            <span className="sv-save-label-short">{saved ? 'Saved' : 'Save'}</span>
                        </button>
                    </div>
                </div>
                <div className="sv-progress-track" aria-hidden="true">
                    <div
                        className="sv-progress-bar"
                        style={{ transform: `scaleX(${scrollProgress})` }}
                    />
                </div>
            </header>

            {copiedType === 'error' && (
                <div className="sv-inline-toast" role="status">
                    Clipboard permission denied. Select text manually to copy.
                </div>
            )}

            <main className={`sv-shell${hasToc ? ' has-toc' : ''}`}>
                <div className="sv-layout">
                    <article className="sv-article">
                        <header className="sv-article-header">
                            <div className="sv-meta-row">
                                <span className="sv-badge sv-badge-accent">
                                    <ShieldCheck size={12} />
                                    <span>End-to-End Encrypted</span>
                                </span>
                                {formattedTtl && (
                                    <span className="sv-badge">
                                        <Clock size={12} />
                                        <span>{formattedTtl}</span>
                                    </span>
                                )}
                                <span className="sv-badge">
                                    {wordCount.toLocaleString()} {wordCount === 1 ? 'word' : 'words'}
                                </span>
                                <span className="sv-badge">{readingTime}</span>
                            </div>
                            <h1 className="sv-article-title">
                                {noteData?.title || 'Untitled Note'}
                            </h1>
                        </header>

                        <div className="sv-article-body" ref={articleBodyRef}>
                            {isMarkdown ? (
                                <div className="markdown-preview sv-markdown">
                                    <MarkdownRenderer
                                        content={noteData?.content || ''}
                                        theme={theme}
                                        interactiveCheckboxes={false}
                                        onImageClick={handleImageClick}
                                    />
                                </div>
                            ) : (
                                <pre className="sv-plaintext">{noteData?.content || ''}</pre>
                            )}
                        </div>
                    </article>

                    {hasToc && (
                        <aside className="sv-toc-sidebar" aria-label="On this page">
                            <div className="sv-toc-sticky">
                                <div className="sv-toc-heading">On This Page</div>
                                <nav>{renderTocItems()}</nav>
                            </div>
                        </aside>
                    )}
                </div>
            </main>

            {renderFooter()}

            {hasToc && tocOpen && (
                <div
                    className="sv-drawer-backdrop"
                    onClick={() => setTocOpen(false)}
                    role="presentation"
                >
                    <div
                        className="sv-drawer"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Table of Contents"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="sv-drawer-header">
                            <span className="sv-toc-heading">On This Page</span>
                            <button
                                type="button"
                                className="sv-icon-action"
                                onClick={() => setTocOpen(false)}
                                aria-label="Close table of contents"
                            >
                                <X size={17} />
                            </button>
                        </div>
                        <nav className="sv-drawer-body">{renderTocItems()}</nav>
                    </div>
                </div>
            )}

            {lightbox && (
                <div
                    className="sv-lightbox-backdrop"
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightbox.alt || 'Image preview'}
                    onClick={() => setLightbox(null)}
                >
                    <button
                        type="button"
                        className="sv-lightbox-close"
                        onClick={() => setLightbox(null)}
                        aria-label="Close image preview"
                    >
                        <X size={20} />
                    </button>
                    <figure
                        className="sv-lightbox-figure"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <img
                            src={lightbox.src}
                            alt={lightbox.alt || 'Preview'}
                            className="sv-lightbox-img"
                        />
                        {lightbox.alt && (
                            <figcaption className="sv-lightbox-caption">{lightbox.alt}</figcaption>
                        )}
                    </figure>
                </div>
            )}
        </div>
    );
};

export default SharedNoteViewer;
