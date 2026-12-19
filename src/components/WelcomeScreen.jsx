import React, { useMemo, useRef } from 'react';
import BrandMark from './BrandMark';
import '../styles/dashboard.css';
import {
    FileCode2,
    HardDrive,
    Lock,
    FolderTree,
    Columns2,
    Download,
    Plus,
    Upload,
    PanelLeft,
    PanelLeftClose,
    Menu,
    Sun,
    Moon,
    Info,
    Pin,
    Clock,
    CheckSquare,
    Network,
    Calendar,
    FileEdit,
    BookOpen,
    FolderOpen,
    Code,
    ArrowRight,
} from 'lucide-react';

const CAPABILITIES = [
    {
        icon: FileCode2,
        title: 'CodeMirror, Math & Diagrams',
        desc: 'Highlighted Markdown, GFM tables, KaTeX math, Mermaid charts, and Find & Replace.',
    },
    {
        icon: HardDrive,
        title: 'Offline IndexedDB Storage',
        desc: 'Notes, folders, and images save locally in your browser with version snapshots.',
    },
    {
        icon: Lock,
        title: 'AES-256 Encryption',
        desc: 'Password-lock notes locally or share via end-to-end encrypted links.',
    },
    {
        icon: FolderTree,
        title: 'Graph, Tags & Backlinks',
        desc: 'Interactive [[wiki-link]] graph, hover previews, nested folders, and task board.',
    },
    {
        icon: Columns2,
        title: 'Split View & Inspector',
        desc: 'Scroll-synced preview, slash menu, right-side inspector, and focus mode.',
    },
    {
        icon: Download,
        title: 'Portable Export & Backup',
        desc: 'Export as .md, .html, or .txt, print cleanly, or back up everything as JSON.',
    },
];

const QUICK_TEMPLATES = [
    { id: 'meeting', label: 'Meeting', icon: FileEdit },
    { id: 'todo', label: 'To-Do', icon: CheckSquare },
    { id: 'journal', label: 'Journal', icon: BookOpen },
    { id: 'project', label: 'Project', icon: FolderOpen },
    { id: 'code', label: 'Code', icon: Code },
];

const getCleanSnippet = (content, title = '', isLocked = false) => {
    if (isLocked) return 'Locked note';
    if (!content) return 'Empty note';

    const lines = content.split('\n');
    const titleNorm = (title || '').trim().toLowerCase();
    const cleaned = [];
    let inFence = false;

    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i].trim();
        if (raw.startsWith('```')) {
            inFence = !inFence;
            continue;
        }
        if (inFence || !raw) continue;
        if (/^\|[\s:-]+\|/.test(raw)) continue;
        if (/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/i.test(raw)) continue;

        const text = raw
            .replace(/^>\s*/, '')
            .replace(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i, '')
            .replace(/^#{1,6}\s+/, '')
            .replace(/^([-*+]|\d+\.)\s+\[[ xX]\]\s+/, '')
            .replace(/^([-*+]|\d+\.)\s+/, '')
            .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/\[\[([^\]]+)\]\]/g, '$1')
            .replace(/\|/g, ' ')
            .replace(/[*_`~]/g, '')
            .replace(/\s+/g, ' ')
            .trim();

        if (!text) continue;
        if (cleaned.length === 0 && titleNorm && text.toLowerCase() === titleNorm) {
            continue;
        }
        cleaned.push(text);
        if (cleaned.join(' ').length >= 110) break;
    }

    return cleaned.join(' ') || 'Empty note';
};

const formatRelative = (dateStr) => {
    if (!dateStr) return '';
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diffMs / 60000);
    const hrs = Math.floor(diffMs / 3600000);
    const days = Math.floor(diffMs / 86400000);
    if (mins < 1) return 'Now';
    if (mins < 60) return `${mins}m ago`;
    if (hrs < 24) return `${hrs}h ago`;
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days}d ago`;
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(dateStr));
};

const WelcomeScreen = ({
    notes = [],
    onSelectNote,
    onCreateNote,
    onOpenDailyNote,
    onOpenGraph,
    onOpenTasks,
    onImportFile,
    isMobile,
    sidebarVisible = true,
    onOpenSidebar,
    theme = 'dark',
    onToggleTheme,
    onShowAbout,
}) => {
    const fileInputRef = useRef(null);
    const showStandaloneChrome = !sidebarVisible || isMobile;

    const activeNotes = useMemo(
        () => notes.filter(n => !n.deletedAt),
        [notes]
    );

    const dashboardData = useMemo(() => {
        if (activeNotes.length === 0) return null;

        const sorted = [...activeNotes].sort(
            (a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)
        );
        const pinned = sorted.filter(n => n.pinned).slice(0, 4);
        const recent = sorted.slice(0, 6);

        let openTasks = 0;
        let doneTasks = 0;
        let totalLinks = 0;
        const linkRegex = /\[\[([^\]]+)\]\]/g;
        const taskRegex = /^\s*(?:[-*+]|\d+\.)\s+\[([ xX])\]\s+/;

        const activityByDay = new Map();
        const touchDay = (iso) => {
            if (!iso) return;
            const day = iso.slice(0, 10);
            activityByDay.set(day, (activityByDay.get(day) || 0) + 1);
        };

        for (const note of activeNotes) {
            touchDay(note.createdAt);
            if (note.updatedAt && note.updatedAt.slice(0, 10) !== note.createdAt?.slice(0, 10)) {
                touchDay(note.updatedAt);
            }
            if (note.locked || !note.content) continue;

            const matches = note.content.match(linkRegex);
            if (matches) totalLinks += matches.length;

            let inFence = false;
            const lines = note.content.split('\n');
            for (const line of lines) {
                if (line.trim().startsWith('```')) {
                    inFence = !inFence;
                    continue;
                }
                if (inFence) continue;
                const taskMatch = line.match(taskRegex);
                if (taskMatch) {
                    if (taskMatch[1] === ' ') openTasks += 1;
                    else doneTasks += 1;
                }
            }
        }

        const totalTasks = openTasks + doneTasks;
        const taskPercent = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

        const weeks = [];
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const totalDays = 12 * 7;
        const start = new Date(today);
        start.setDate(today.getDate() - (totalDays - 1));

        for (let w = 0; w < 12; w++) {
            const col = [];
            for (let d = 0; d < 7; d++) {
                const cellDate = new Date(start);
                cellDate.setDate(start.getDate() + w * 7 + d);
                const key = cellDate.toISOString().slice(0, 10);
                const count = activityByDay.get(key) || 0;
                const level = count === 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : count <= 4 ? 3 : 4;
                col.push({ key, count, level });
            }
            weeks.push(col);
        }

        return {
            pinned,
            recent,
            openTasks,
            doneTasks,
            totalTasks,
            taskPercent,
            totalLinks,
            weeks,
        };
    }, [activeNotes]);

    const fileInputEl = onImportFile ? (
        <input
            ref={fileInputRef}
            type="file"
            accept=".md,.txt,.json"
            onChange={onImportFile}
            style={{ display: 'none' }}
        />
    ) : null;

    return (
        <div className="welcome-container">
            <div className="welcome-topbar">
                <div className="welcome-topbar-brand">
                    <button
                        className="icon-btn"
                        onClick={onOpenSidebar}
                        title={isMobile ? 'Open Sidebar' : (sidebarVisible ? 'Hide Sidebar' : 'Show Sidebar')}
                    >
                        {isMobile ? <Menu size={18} /> : (sidebarVisible ? <PanelLeftClose size={18} /> : <PanelLeft size={18} />)}
                    </button>
                    {showStandaloneChrome && (
                        <>
                            <BrandMark size={17} />
                            <span>ZenMark</span>
                        </>
                    )}
                </div>
                {showStandaloneChrome && onToggleTheme && (
                    <button
                        className="icon-btn"
                        onClick={onToggleTheme}
                        title={theme === 'dark' ? 'Switch to Light Mode (Alt+T)' : 'Switch to Dark Mode (Alt+T)'}
                    >
                        {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
                    </button>
                )}
            </div>

            {fileInputEl}

            {dashboardData ? (
                <div className="dashboard-wrapper">
                    <div className="dashboard-hero-compact">
                        <div className="dashboard-hero-left">
                            <BrandMark size={34} tile />
                            <div>
                                <h1>ZenMark</h1>
                                <p>Local workspace · {activeNotes.length} {activeNotes.length === 1 ? 'note' : 'notes'} stored offline</p>
                            </div>
                        </div>
                        <div className="dashboard-quick-actions">
                            <button onClick={() => onCreateNote('blank')} className="welcome-btn-primary">
                                <Plus size={16} />
                                New Note
                            </button>
                            {onOpenDailyNote && (
                                <button onClick={onOpenDailyNote} className="welcome-btn-secondary">
                                    <Calendar size={15} />
                                    Daily Note
                                </button>
                            )}
                            {onImportFile && (
                                <button onClick={() => fileInputRef.current?.click()} className="welcome-btn-secondary">
                                    <Upload size={15} />
                                    Import
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="dashboard-stats-row">
                        <div className="dashboard-stat-card">
                            <span className="dashboard-stat-label"><FileCode2 size={13} /> Notes</span>
                            <span className="dashboard-stat-value">{activeNotes.length}</span>
                            <span className="dashboard-stat-sub">{dashboardData.pinned.length} pinned</span>
                        </div>
                        <div
                            className={`dashboard-stat-card ${onOpenTasks ? 'clickable' : ''}`}
                            onClick={onOpenTasks}
                            role={onOpenTasks ? 'button' : undefined}
                            tabIndex={onOpenTasks ? 0 : undefined}
                            onKeyDown={(e) => { if (onOpenTasks && e.key === 'Enter') onOpenTasks(); }}
                        >
                            <span className="dashboard-stat-label"><CheckSquare size={13} /> Open Tasks</span>
                            <span className="dashboard-stat-value">{dashboardData.openTasks}</span>
                            <span className="dashboard-stat-sub">{dashboardData.doneTasks} completed</span>
                        </div>
                        <div
                            className={`dashboard-stat-card ${onOpenGraph ? 'clickable' : ''}`}
                            onClick={onOpenGraph}
                            role={onOpenGraph ? 'button' : undefined}
                            tabIndex={onOpenGraph ? 0 : undefined}
                            onKeyDown={(e) => { if (onOpenGraph && e.key === 'Enter') onOpenGraph(); }}
                        >
                            <span className="dashboard-stat-label"><Network size={13} /> Wiki Links</span>
                            <span className="dashboard-stat-value">{dashboardData.totalLinks}</span>
                            <span className="dashboard-stat-sub">Open graph view</span>
                        </div>
                        <div className="dashboard-stat-card">
                            <span className="dashboard-stat-label"><Clock size={13} /> Completion</span>
                            <span className="dashboard-stat-value">{dashboardData.taskPercent}%</span>
                            <div className="dashboard-task-progress">
                                <div className="dashboard-task-progress-fill" style={{ width: `${dashboardData.taskPercent}%` }} />
                            </div>
                        </div>
                    </div>

                    <div className="dashboard-grid">
                        <div className="dashboard-panel">
                            <div className="dashboard-panel-header">
                                <span className="dashboard-panel-title"><Clock size={13} /> Recent Notes</span>
                                {onOpenTasks && (
                                    <button className="welcome-text-btn" onClick={onOpenTasks}>
                                        Task Board <ArrowRight size={12} />
                                    </button>
                                )}
                            </div>
                            <div className="dashboard-note-list">
                                {dashboardData.recent.map((note) => {
                                    const displayTitle = (note.title || 'Untitled Note').replace(/^🔒\s*/, '');
                                    return (
                                        <button
                                            key={note.id}
                                            className="dashboard-note-row"
                                            onClick={() => onSelectNote?.(note.id)}
                                        >
                                            <div className="dashboard-note-info">
                                                <div className="dashboard-note-title">
                                                    {note.pinned && <Pin size={12} color="var(--warning)" />}
                                                    {note.locked && <Lock size={12} color="var(--primary-color)" />}
                                                    <span>{displayTitle}</span>
                                                </div>
                                                <div className="dashboard-note-snippet">
                                                    {getCleanSnippet(note.content, displayTitle, note.locked)}
                                                </div>
                                            </div>
                                            <span className="dashboard-note-time">{formatRelative(note.updatedAt)}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0 }}>
                            {dashboardData.pinned.length > 0 && (
                                <div className="dashboard-panel">
                                    <div className="dashboard-panel-header">
                                        <span className="dashboard-panel-title"><Pin size={13} /> Pinned</span>
                                    </div>
                                    <div className="dashboard-note-list">
                                        {dashboardData.pinned.map((note) => (
                                            <button
                                                key={note.id}
                                                className="dashboard-note-row"
                                                onClick={() => onSelectNote?.(note.id)}
                                            >
                                                <div className="dashboard-note-info">
                                                    <div className="dashboard-note-title">
                                                        <span>{(note.title || 'Untitled Note').replace(/^🔒\s*/, '')}</span>
                                                    </div>
                                                </div>
                                                <span className="dashboard-note-time">{formatRelative(note.updatedAt)}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="dashboard-panel">
                                <div className="dashboard-panel-header">
                                    <span className="dashboard-panel-title"><Calendar size={13} /> Activity (12 weeks)</span>
                                    {onOpenGraph && (
                                        <button className="welcome-text-btn" onClick={onOpenGraph}>
                                            Graph <ArrowRight size={12} />
                                        </button>
                                    )}
                                </div>
                                <div className="dashboard-heatmap-wrap">
                                    <div className="dashboard-heatmap">
                                        {dashboardData.weeks.map((week, wIdx) => (
                                            <div key={wIdx} className="dashboard-heat-col">
                                                {week.map((cell) => (
                                                    <div
                                                        key={cell.key}
                                                        className={`dashboard-heat-cell ${cell.level > 0 ? `level-${cell.level}` : ''}`}
                                                        title={`${cell.key}: ${cell.count} ${cell.count === 1 ? 'edit' : 'edits'}`}
                                                    />
                                                ))}
                                            </div>
                                        ))}
                                    </div>
                                    <div className="dashboard-heat-legend">
                                        <span>12 weeks ago</span>
                                        <span>Today</span>
                                    </div>
                                </div>
                            </div>

                            <div className="dashboard-panel">
                                <div className="dashboard-panel-header">
                                    <span className="dashboard-panel-title"><Plus size={13} /> Quick Templates</span>
                                </div>
                                <div className="dashboard-templates">
                                    {QUICK_TEMPLATES.map((tpl) => {
                                        const Icon = tpl.icon;
                                        return (
                                            <button
                                                key={tpl.id}
                                                className="dashboard-template-btn"
                                                onClick={() => onCreateNote(tpl.id)}
                                            >
                                                <Icon size={14} color="var(--primary-color)" />
                                                <span>{tpl.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="welcome-footer">
                        <div className="welcome-credit">
                            <strong>ZenMark</strong> · Local-first Markdown workspace
                        </div>
                        <div className="welcome-footer-links">
                            <span>New: <kbd className="kbd">Alt+N</kbd></span>
                            <span>Daily: <kbd className="kbd">Alt+D</kbd></span>
                            <span>Palette: <kbd className="kbd">Ctrl+P</kbd></span>
                            {showStandaloneChrome && onShowAbout && (
                                <button className="welcome-text-btn" onClick={onShowAbout}>
                                    <Info size={13} />
                                    About
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="welcome-content-wrapper compact-fit">
                    <div className="welcome-hero">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                            <BrandMark size={38} tile />
                            <h1 className="welcome-title" style={{ marginBottom: 0 }}>ZenMark</h1>
                        </div>
                        <p className="welcome-subtitle">
                            Offline-first Markdown workspace stored locally in your browser. No accounts, no tracking, zero cloud lock-in.
                        </p>
                    </div>

                    <div className="welcome-actions">
                        <button onClick={() => onCreateNote('blank')} className="welcome-btn-primary">
                            <Plus size={18} />
                            New Note
                        </button>
                        {onOpenDailyNote && (
                            <button onClick={onOpenDailyNote} className="welcome-btn-secondary">
                                <Calendar size={17} />
                                Daily Note
                            </button>
                        )}
                        {onImportFile && (
                            <button onClick={() => fileInputRef.current?.click()} className="welcome-btn-secondary">
                                <Upload size={17} />
                                Import .md / .json
                            </button>
                        )}
                        {isMobile && (
                            <button onClick={onOpenSidebar} className="welcome-btn-secondary">
                                <PanelLeft size={17} />
                                Browse Notes
                            </button>
                        )}
                    </div>

                    <div className="welcome-section-label">Core Capabilities</div>
                    <div className="welcome-features-grid">
                        {CAPABILITIES.map((item) => {
                            const Icon = item.icon;
                            return (
                                <div key={item.title} className="feature-card">
                                    <div className="feature-icon-wrap">
                                        <Icon size={18} />
                                    </div>
                                    <div>
                                        <h3 className="feature-title">{item.title}</h3>
                                        <p className="feature-desc">{item.desc}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="welcome-footer">
                        <div className="welcome-credit">
                            <strong>ZenMark</strong> · Local-first Markdown workspace
                        </div>
                        <div className="welcome-footer-links">
                            <span>New: <kbd className="kbd">Alt+N</kbd></span>
                            <span>Daily: <kbd className="kbd">Alt+D</kbd></span>
                            <span>Theme: <kbd className="kbd">Alt+T</kbd></span>
                            {showStandaloneChrome && onShowAbout && (
                                <button className="welcome-text-btn" onClick={onShowAbout}>
                                    <Info size={13} />
                                    About
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default WelcomeScreen;
