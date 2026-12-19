import React, { useRef } from 'react';
import BrandMark from './BrandMark';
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
} from 'lucide-react';

const CAPABILITIES = [
    {
        icon: FileCode2,
        title: 'Markdown, Math & Diagrams',
        desc: 'GFM tables, task lists, KaTeX equations, Mermaid charts, and syntax-highlighted code.',
    },
    {
        icon: HardDrive,
        title: 'Offline IndexedDB Storage',
        desc: 'Notes and folders save automatically in your browser with local version snapshots.',
    },
    {
        icon: Lock,
        title: 'AES-256 Encryption',
        desc: 'Password-lock individual notes locally or share via end-to-end encrypted links.',
    },
    {
        icon: FolderTree,
        title: 'Folders, Tags & Backlinks',
        desc: 'Nested folders, tag filters, [[wiki-links]], and an interactive task tracker.',
    },
    {
        icon: Columns2,
        title: 'Split View & Slash Commands',
        desc: 'Scroll-synced preview, "/" command menu, table of contents, and focus mode.',
    },
    {
        icon: Download,
        title: 'Portable Export & Backup',
        desc: 'Export notes as .md or .txt, print cleanly, or back up everything as JSON.',
    },
];

const WelcomeScreen = ({
    onCreateNote,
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

            <div className="welcome-content-wrapper">
                <div className="welcome-hero">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                        <BrandMark size={40} tile />
                        <h1 className="welcome-title" style={{ marginBottom: 0 }}>ZenMark</h1>
                    </div>
                    <p className="welcome-subtitle">
                        Offline-first Markdown workspace stored locally in your browser. No accounts, no tracking, zero cloud lock-in.
                    </p>
                </div>

                <div className="welcome-actions">
                    <button
                        onClick={() => onCreateNote('blank')}
                        className="welcome-btn-primary"
                    >
                        <Plus size={18} />
                        New Note
                    </button>
                    {onImportFile && (
                        <>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".md,.txt,.json"
                                onChange={onImportFile}
                                style={{ display: 'none' }}
                            />
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                className="welcome-btn-secondary"
                            >
                                <Upload size={17} />
                                Import .md / .json
                            </button>
                        </>
                    )}
                    {isMobile && (
                        <button
                            onClick={onOpenSidebar}
                            className="welcome-btn-secondary"
                        >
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
                        <span>New note: <kbd className="kbd">Alt+N</kbd></span>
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
        </div>
    );
};

export default WelcomeScreen;
