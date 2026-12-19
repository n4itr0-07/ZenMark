import React from 'react';
import BrandMark from './BrandMark';
import {
    ArrowLeft,
    Github,
    ExternalLink,
    FileCode2,
    Columns2,
    Pin,
    Sun,
    Upload,
    Download,
    Copy,
    Printer,
    Maximize2,
    Clock,
    Share2,
    Lock,
    FolderTree,
    HardDrive,
    FileText,
} from 'lucide-react';

const FEATURES = [
    { icon: FileCode2, title: 'Markdown, KaTeX & Mermaid', desc: 'GFM tables, task lists, math equations, and diagrams' },
    { icon: Columns2, title: 'Edit, Split & Preview', desc: 'Scroll-synced split view with outline navigation' },
    { icon: HardDrive, title: 'IndexedDB Storage', desc: 'Offline local persistence with automatic history snapshots' },
    { icon: Lock, title: 'AES-256 Note Locking', desc: 'Encrypt sensitive notes locally with a password' },
    { icon: Share2, title: 'Encrypted Share Links', desc: 'Zero-knowledge sharing with optional expiry and password' },
    { icon: FolderTree, title: 'Folders, Tags & Backlinks', desc: 'Nested folders, tag filters, and [[wiki-links]]' },
    { icon: Sun, title: 'Light & Dark Themes', desc: 'Clean white and dark modes toggled with Alt+T' },
    { icon: FileText, title: '6 Structured Templates', desc: 'Blank, Meeting, To-Do, Journal, Project, and Code' },
    { icon: Pin, title: 'Pin & Sort Notes', desc: 'Pin priority notes and sort by date, title, or size' },
    { icon: Clock, title: 'Word Count & Reading Time', desc: 'Live word, character, line, and read-time metrics' },
    { icon: Copy, title: 'Duplicate & Print', desc: 'Clone notes in one click or print formatted output' },
    { icon: Maximize2, title: 'Focus Mode', desc: 'Hide sidebars for distraction-free writing' },
    { icon: Upload, title: 'Import Files', desc: 'Import .md, .txt, or full JSON workspace backups' },
    { icon: Download, title: 'Export & Backup', desc: 'Export notes as .md/.txt or back up folders as JSON' },
];

const SHORTCUTS = [
    { keys: 'Ctrl + S', action: 'Save note' },
    { keys: 'Alt + N', action: 'New note' },
    { keys: 'Alt + T', action: 'Toggle theme' },
    { keys: 'Ctrl + /', action: 'Shortcuts guide' },
    { keys: 'Ctrl + B', action: 'Bold text' },
    { keys: 'Ctrl + I', action: 'Italic text' },
    { keys: 'Ctrl + K', action: 'Insert link' },
    { keys: 'Ctrl + `', action: 'Inline code' },
    { keys: 'Ctrl + Shift + C', action: 'Code block' },
    { keys: 'Ctrl + Shift + S', action: 'Strikethrough' },
    { keys: 'Ctrl + H', action: 'Heading' },
    { keys: 'Ctrl + Shift + Q', action: 'Blockquote' },
    { keys: 'Ctrl + Shift + L', action: 'List item' },
];

const AboutPage = ({ onBack }) => {
    return (
        <div
            style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                background: 'var(--bg-app)',
                overflow: 'auto',
            }}
        >
            <div
                style={{
                    padding: '12px 20px',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    background: 'var(--bg-sidebar)',
                    minHeight: 'var(--header-height)',
                    flexShrink: 0,
                }}
            >
                <button
                    onClick={onBack}
                    className="icon-btn"
                    title="Back to Notes"
                >
                    <ArrowLeft size={18} />
                </button>
                <h1 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    About ZenMark
                </h1>
            </div>

            <div
                style={{
                    flex: 1,
                    padding: 'clamp(20px, 4vw, 40px) clamp(16px, 4vw, 32px)',
                    maxWidth: '860px',
                    width: '100%',
                    margin: '0 auto',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.7,
                }}
            >
                <div style={{ marginBottom: '36px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                        <BrandMark size={36} tile />
                        <h2
                            style={{
                                fontSize: 'clamp(1.75rem, 3vw, 2.25rem)',
                                color: 'var(--text-primary)',
                                margin: 0,
                                fontWeight: 700,
                                letterSpacing: '-0.02em',
                            }}
                        >
                            ZenMark
                        </h2>
                    </div>
                    <p style={{ fontSize: '1.05rem', color: 'var(--text-secondary)', marginBottom: '0' }}>
                        A local-first, offline-capable Markdown note-taking application.
                    </p>
                </div>

                <section style={{ marginBottom: '36px' }}>
                    <h3 style={{ color: 'var(--text-primary)', marginBottom: '12px', fontSize: '1.1rem', fontWeight: 600 }}>
                        Architecture & Privacy
                    </h3>
                    <p style={{ marginBottom: '12px', fontSize: '0.94rem' }}>
                        ZenMark stores all notes, folders, tags, and version snapshots directly inside your browser&apos;s IndexedDB.
                        There are no user accounts, no telemetry, and no backend database.
                    </p>
                    <p style={{ fontSize: '0.94rem' }}>
                        Configured as a Progressive Web App (PWA), it works offline once loaded and supports client-side AES-256-GCM encryption for both local locked notes and shared links.
                    </p>
                </section>

                <section style={{ marginBottom: '36px' }}>
                    <h3 style={{ color: 'var(--text-primary)', marginBottom: '14px', fontSize: '1.1rem', fontWeight: 600 }}>
                        Features
                    </h3>
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                            gap: '10px',
                        }}
                    >
                        {FEATURES.map((feature) => {
                            const Icon = feature.icon;
                            return (
                                <div
                                    key={feature.title}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        gap: '12px',
                                        padding: '12px 14px',
                                        background: 'var(--bg-sidebar)',
                                        borderRadius: '8px',
                                        border: '1px solid var(--border-subtle)',
                                    }}
                                >
                                    <Icon size={18} color="var(--primary-color)" style={{ flexShrink: 0, marginTop: '3px' }} />
                                    <div>
                                        <h4 style={{ color: 'var(--text-primary)', margin: '0 0 2px', fontSize: '0.9rem', fontWeight: 600 }}>
                                            {feature.title}
                                        </h4>
                                        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                                            {feature.desc}
                                        </p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>

                <section style={{ marginBottom: '36px' }}>
                    <h3 style={{ color: 'var(--text-primary)', marginBottom: '14px', fontSize: '1.1rem', fontWeight: 600 }}>
                        Keyboard Shortcuts
                    </h3>
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                            gap: '8px',
                        }}
                    >
                        {SHORTCUTS.map((shortcut) => (
                            <div
                                key={shortcut.action}
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    padding: '9px 12px',
                                    background: 'var(--bg-sidebar)',
                                    borderRadius: '6px',
                                    border: '1px solid var(--border-subtle)',
                                }}
                            >
                                <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{shortcut.action}</span>
                                <kbd className="kbd">{shortcut.keys}</kbd>
                            </div>
                        ))}
                    </div>
                </section>

                <section style={{ marginBottom: '36px' }}>
                    <h3 style={{ color: 'var(--text-primary)', marginBottom: '12px', fontSize: '1.1rem', fontWeight: 600 }}>
                        Source Code
                    </h3>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <a
                            href="https://github.com/n4itr0-07/ZenMark"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-primary"
                            style={{ textDecoration: 'none' }}
                        >
                            <Github size={16} />
                            View on GitHub
                            <ExternalLink size={14} />
                        </a>
                        <a
                            href="https://github.com/n4itr0-07/ZenMark/issues"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-secondary"
                            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                            Report an Issue
                        </a>
                    </div>
                </section>

                <div
                    style={{
                        paddingTop: '24px',
                        borderTop: '1px solid var(--border-subtle)',
                        color: 'var(--text-muted)',
                        fontSize: '0.85rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '8px',
                    }}
                >
                    <span>
                        <strong style={{ color: 'var(--text-primary)' }}>ZenMark</strong> · Open-source Markdown notes
                    </span>
                    <span>MIT License © {new Date().getFullYear()}</span>
                </div>
            </div>
        </div>
    );
};

export default AboutPage;
