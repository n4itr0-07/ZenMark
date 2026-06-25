import React, { useState, useEffect, useMemo } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { FileText, Download, Save, AlertCircle, ArrowLeft, Lock, Clock, Loader2, ExternalLink, Copy, Check, Eye, EyeOff, Shield } from 'lucide-react';
import { fetchSharedNote, getShareParams, decryptSharedPassword } from '../lib/sharing';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import Mermaid from './Mermaid';

const SharedNoteViewer = ({ onSaveToNotes, onGoHome, theme }) => {
    const [noteData, setNoteData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [saved, setSaved] = useState(false);
    const [timeToLive, setTimeToLive] = useState(null);
    const [copiedCode, setCopiedCode] = useState(null);
    const [passwordRequired, setPasswordRequired] = useState(false);
    const [encryptedData, setEncryptedData] = useState(null);
    const [noteFormat, setNoteFormat] = useState('markdown');
    const [password, setPassword] = useState('');
    const [showPw, setShowPw] = useState(false);
    const [pwError, setPwError] = useState('');
    const [unlocking, setUnlocking] = useState(false);

    const { wordCount, readingTime } = useMemo(() => {
        if (!noteData?.content) return { wordCount: 0, readingTime: '0 min' };
        const content = noteData.content;
        const wordMatches = content.match(/\b[\w']+\b/g);
        const words = wordMatches ? wordMatches.length : 0;
        const minutes = Math.ceil(words / 200);
        const readTime = minutes < 1 ? '< 1 min' : `${minutes} min read`;
        return { wordCount: words, readingTime: readTime };
    }, [noteData?.content]);

    const urlTransform = (url) => {
        if (url.startsWith('data:image/')) {
            return url;
        }
        return defaultUrlTransform(url);
    };

    useEffect(() => {
        loadSharedNote();
    }, []);

    const loadSharedNote = async () => {
        setLoading(true);
        setError('');

        const params = getShareParams();
        if (!params) {
            setError('Invalid share link.');
            setLoading(false);
            return;
        }

        const result = await fetchSharedNote(params.pasteId, params.key);

        setLoading(false);

        if (result.success) {
            if (result.passwordProtected) {
                setPasswordRequired(true);
                setEncryptedData(result.encryptedData);
                setNoteFormat(result.format || 'markdown');
                setTimeToLive(result.timeToLive);
            } else {
                setNoteData(result.noteData);
                setTimeToLive(result.timeToLive);
            }
        } else {
            setError(result.error);
        }
    };

    const handleUnlock = async () => {
        if (!password) { setPwError('Enter the password'); return; }
        setUnlocking(true);
        setPwError('');
        const result = await decryptSharedPassword(encryptedData, password);
        setUnlocking(false);
        if (result === null) {
            setPwError('Wrong password — please try again');
            return;
        }
        setNoteData({ ...result, format: noteFormat });
        setPasswordRequired(false);
    };

    const handleSaveToNotes = () => {
        if (noteData && onSaveToNotes) {
            onSaveToNotes(noteData);
            setSaved(true);
        }
    };

    const handleDownload = () => {
        if (!noteData) return;
        const ext = noteData.format === 'markdown' ? 'md' : 'txt';
        const blob = new Blob([noteData.content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${noteData.title || 'shared-note'}.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const formatTimeRemaining = (seconds) => {
        if (!seconds) return null;
        if (seconds < 60) return 'less than a minute';
        if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes`;
        if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours`;
        return `${Math.floor(seconds / 86400)} days`;
    };

    const handleCopyCode = async (code, id) => {
        try {
            await navigator.clipboard.writeText(code);
            setCopiedCode(id);
            setTimeout(() => setCopiedCode(null), 2000);
        } catch (err) {
            console.error('Failed to copy:', err);
        }
    };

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

    const markdownComponents = {
        code({ node, inline, className, children, ...props }) {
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
                            style={['dark', 'cyberpunk', 'ocean', 'forest'].includes(theme) ? oneDark : oneLight}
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
        h1: ({ children }) => <h1 style={{ fontSize: '2rem', fontWeight: 700, marginTop: '1.5em', marginBottom: '0.5em', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.3em' }}>{children}</h1>,
        h2: ({ children }) => <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '1.25em', marginBottom: '0.5em', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.3em' }}>{children}</h2>,
        h3: ({ children }) => <h3 style={{ fontSize: '1.25rem', fontWeight: 600, marginTop: '1em', marginBottom: '0.5em', color: 'var(--text-primary)' }}>{children}</h3>,
        h4: ({ children }) => <h4 style={{ fontSize: '1rem', fontWeight: 600, marginTop: '1em', marginBottom: '0.5em', color: 'var(--text-primary)' }}>{children}</h4>,
        // Paragraphs
        p: ({ children }) => <p style={{ marginBottom: '1em', lineHeight: 1.7, color: 'var(--text-primary)' }}>{children}</p>,
        // Lists
        ul: ({ children }) => <ul style={{ paddingLeft: '2em', marginBottom: '1em' }}>{children}</ul>,
        ol: ({ children }) => <ol style={{ paddingLeft: '2em', marginBottom: '1em' }}>{children}</ol>,
        li: ({ children }) => <li style={{ marginBottom: '0.5em', color: 'var(--text-primary)' }}>{children}</li>,
        // Links
        a: ({ href, children }) => <a href={href} style={{ color: 'var(--primary-color)', textDecoration: 'none' }} target="_blank" rel="noopener noreferrer">{children}</a>,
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
        input: ({ checked, ...props }) => (
            <input
                type="checkbox"
                checked={checked}
                readOnly
                style={{ marginRight: '8px' }}
                {...props}
            />
        ),
        // Images
        img: ({ src, alt }) => <img src={src} alt={alt} style={{ maxWidth: '100%', borderRadius: '8px', margin: '1em 0' }} />,
    };

    // Loading state
    if (loading) {
        return (
            <div className="sv-page">
                <div className="sv-center-card">
                    <div className="sv-spinner-wrap">
                        <Loader2 size={36} className="spinner-icon" />
                    </div>
                    <h2 className="sv-card-title">Decrypting Note</h2>
                    <p className="sv-card-desc">Fetching and decrypting your shared note...</p>
                </div>
            </div>
        );
    }

    // Error state
    if (error) {
        return (
            <div className="sv-page">
                <div className="sv-center-card">
                    <div className="sv-icon-circle sv-icon-error">
                        <AlertCircle size={28} />
                    </div>
                    <h2 className="sv-card-title">Unable to Open Note</h2>
                    <p className="sv-card-desc">{error}</p>
                    <button className="sv-btn sv-btn-primary" onClick={onGoHome}>
                        <ArrowLeft size={16} />
                        Go to ZenMark
                    </button>
                </div>
            </div>
        );
    }

    // Password prompt
    if (passwordRequired) {
        return (
            <div className="sv-page">
                <div className="sv-center-card sv-card-password">
                    <div className="sv-icon-circle sv-icon-lock">
                        <Lock size={28} />
                    </div>
                    <h2 className="sv-card-title">Password Protected</h2>
                    <p className="sv-card-desc">This note is protected. Enter the password to view it.</p>
                    <form onSubmit={(e) => { e.preventDefault(); handleUnlock(); }} className="sv-pw-form">
                        <div className="sv-pw-field">
                            <input
                                type={showPw ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => { setPassword(e.target.value); setPwError(''); }}
                                autoFocus
                                placeholder="Enter password"
                                className={`sv-pw-input ${pwError ? 'sv-pw-input-error' : ''}`}
                            />
                            <button type="button" className="sv-pw-toggle" onClick={() => setShowPw(!showPw)}>
                                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>
                        {pwError && <p className="sv-pw-error">{pwError}</p>}
                        <button type="submit" className="sv-btn sv-btn-primary sv-btn-full" disabled={unlocking}>
                            {unlocking ? (
                                <><Loader2 size={16} className="spinner-icon" /> Decrypting...</>
                            ) : (
                                <><Lock size={16} /> Unlock Note</>
                            )}
                        </button>
                    </form>
                    {timeToLive && (
                        <div className="sv-meta-badge">
                            <Clock size={12} />
                            Expires in {formatTimeRemaining(timeToLive)}
                        </div>
                    )}
                </div>
                <div className="sv-page-footer">
                    <button className="sv-footer-link" onClick={onGoHome}>
                        <ArrowLeft size={14} />
                        Create your own notes
                    </button>
                    <span className="sv-footer-brand">Powered by <strong>ZenMark</strong></span>
                </div>
            </div>
        );
    }

    // Note content
    return (
        <div className="sv-page">
            <div className="sv-note-card">
                <div className="sv-note-header">
                    <div className="sv-note-header-left">
                        <div className="sv-badge-row">
                            <span className="sv-badge">
                                <Shield size={12} />
                                Encrypted
                            </span>
                            {timeToLive && (
                                <span className="sv-badge sv-badge-muted">
                                    <Clock size={12} />
                                    {formatTimeRemaining(timeToLive)} left
                                </span>
                            )}
                            <span className="sv-badge sv-badge-muted">
                                {wordCount} words
                            </span>
                            <span className="sv-badge sv-badge-muted" style={{ color: 'var(--primary-color)' }}>
                                {readingTime}
                            </span>
                        </div>
                        <h1 className="sv-note-title">
                            <FileText size={22} />
                            {noteData?.title || 'Untitled Note'}
                        </h1>
                    </div>
                    <div className="sv-note-actions">
                        <button className="sv-btn sv-btn-ghost" onClick={handleDownload} title="Download">
                            <Download size={18} />
                            <span className="sv-btn-label">Download</span>
                        </button>
                        <button
                            className={`sv-btn sv-btn-primary ${saved ? 'sv-btn-saved' : ''}`}
                            onClick={handleSaveToNotes}
                            disabled={saved}
                        >
                            <Save size={18} />
                            <span className="sv-btn-label">{saved ? 'Saved!' : 'Save to My Notes'}</span>
                        </button>
                    </div>
                </div>

                <div className="sv-note-body">
                    {noteData?.format === 'markdown' || noteData?.format === undefined ? (
                        <div className="markdown-preview sv-markdown">
                            <ReactMarkdown
                                remarkPlugins={[remarkGfm, remarkMath]}
                                rehypePlugins={[rehypeKatex]}
                                urlTransform={urlTransform}
                                components={markdownComponents}
                            >
                                {noteData?.content || ''}
                            </ReactMarkdown>
                        </div>
                    ) : (
                        <pre className="sv-plaintext">
                            {noteData?.content || ''}
                        </pre>
                    )}
                </div>
            </div>

            <div className="sv-page-footer">
                <button className="sv-footer-link" onClick={onGoHome}>
                    <ArrowLeft size={14} />
                    Create your own notes
                </button>
                <span className="sv-footer-brand">Powered by <strong>ZenMark</strong></span>
            </div>
        </div>
    );
};

export default SharedNoteViewer;
