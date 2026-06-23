import React, { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Eye, Edit3, Columns, Download, Type, Hash, PanelLeftClose, PanelLeft, Copy, Check, Save, Loader2, Bold, Italic, Link, Code, List, Maximize2, Minimize2, Printer, Strikethrough, Heading2, Quote, Code2, Menu, Share2, Image, Tag, X, HelpCircle, Table } from 'lucide-react';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import Mermaid from './Mermaid';

const Editor = ({ activeNote, onUpdateNote, onDownload, onToggleSidebar, sidebarVisible, saveStatus = 'saved', theme = 'dark', focusMode = false, onToggleFocusMode, onDuplicate, onPrint, isMobile = false, onShare, onOpenShortcuts }) => {
    const [viewMode, setViewMode] = useState('split');
    const [copiedCode, setCopiedCode] = useState(null);
    const [tagInput, setTagInput] = useState('');
    const [showTablePicker, setShowTablePicker] = useState(false);
    const [hoveredCell, setHoveredCell] = useState(null);
    const textareaRef = useRef(null);
    const fileInputRef = useRef(null);
    const previewRef = useRef(null);
    const activeScrollSource = useRef(null);
    const scrollTimeoutRef = useRef(null);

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
        if (activeNote) {
            const noteFormat = activeNote.format || 'markdown';
            if (noteFormat === 'text' && (viewMode === 'split' || viewMode === 'preview')) {
                setViewMode('edit');
            }
        }
    }, [activeNote?.id, activeNote?.format]);

    const handleCopyCode = async (code, id) => {
        try {
            await navigator.clipboard.writeText(code);
            setCopiedCode(id);
            setTimeout(() => setCopiedCode(null), 2000);
        } catch (err) {
            console.error('Failed to copy:', err);
        }
    };

    if (!activeNote) {
        return (
            <div className="main-content" style={{ alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                <p>Select a note or create a new one to start writing.</p>
            </div>
        );
    }

    const noteFormat = activeNote.format || 'markdown';

    const onEditField = (field, value) => {
        onUpdateNote({
            ...activeNote,
            [field]: value,
            updatedAt: new Date().toISOString(),
        });
    };

    const toggleFormat = () => {
        onEditField('format', noteFormat === 'markdown' ? 'text' : 'markdown');
    };

    // Markdown formatting helper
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
    const handleHorizontalRule = useCallback(() => insertFormatting('\n---\n', ''), [insertFormatting]);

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

        clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = setTimeout(() => {
            activeScrollSource.current = null;
        }, 100);
    };

    const handleTagInputKeyDown = (e) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            const tag = tagInput.trim().toLowerCase().replace(/#/g, '');
            if (tag) {
                const currentTags = Array.isArray(activeNote.tags) ? activeNote.tags : [];
                if (!currentTags.includes(tag)) {
                    const newTags = [...currentTags, tag];
                    onUpdateNote({
                        ...activeNote,
                        tags: newTags,
                        updatedAt: new Date().toISOString(),
                    });
                }
            }
            setTagInput('');
        }
    };

    const handleRemoveTag = (tagToRemove) => {
        const currentTags = Array.isArray(activeNote.tags) ? activeNote.tags : [];
        const newTags = currentTags.filter(t => t !== tagToRemove);
        onUpdateNote({
            ...activeNote,
            tags: newTags,
            updatedAt: new Date().toISOString(),
        });
    };

    const compressImage = (file) => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new window.Image();
                img.src = event.target.result;
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const MAX_WIDTH = 1200;
                    let width = img.width;
                    let height = img.height;

                    if (width > MAX_WIDTH) {
                        height = Math.round((height * MAX_WIDTH) / width);
                        width = MAX_WIDTH;
                    }

                    canvas.width = width;
                    canvas.height = height;

                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);

                    const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
                    resolve(dataUrl);
                };
                img.onerror = (err) => reject(err);
            };
            reader.onerror = (err) => reject(err);
        });
    };

    const handlePaste = useCallback(async (e) => {
        if (noteFormat !== 'markdown') return;

        const items = e.clipboardData?.items;
        if (!items) return;

        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf('image') !== -1) {
                const file = items[i].getAsFile();
                if (file) {
                    e.preventDefault();
                    try {
                        const compressedBase64 = await compressImage(file);
                        insertFormatting('![image](' + compressedBase64, ')');
                    } catch (err) {
                        console.error('Image processing failed:', err);
                    }
                }
            }
        }
    }, [noteFormat, insertFormatting]);

    const handleDragOver = useCallback((e) => {
        if (noteFormat !== 'markdown') return;

        const types = e.dataTransfer?.types;
        if (types && Array.from(types).includes('Files')) {
            e.preventDefault();
        }
    }, [noteFormat]);

    const handleDrop = useCallback(async (e) => {
        if (noteFormat !== 'markdown') return;

        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
            let hasImage = false;
            for (let i = 0; i < files.length; i++) {
                if (files[i].type.startsWith('image/')) {
                    hasImage = true;
                    e.preventDefault();
                    try {
                        const compressedBase64 = await compressImage(files[i]);
                        insertFormatting('![image](' + compressedBase64, ')');
                    } catch (err) {
                        console.error('Image processing failed:', err);
                    }
                }
            }
        }
    }, [noteFormat, insertFormatting]);

    const handleInsertImageClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = async (e) => {
        const files = e.target.files;
        if (files && files.length > 0) {
            const file = files[0];
            if (file.type.startsWith('image/')) {
                try {
                    const compressedBase64 = await compressImage(file);
                    insertFormatting('![image](' + compressedBase64, ')');
                } catch (err) {
                    console.error('Image processing failed:', err);
                }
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

    return (
        <div className="main-content">
            <div className="toolbar" style={{ overflowX: 'auto' }}>
                <button
                    className="icon-btn"
                    onClick={onToggleSidebar}
                    title={isMobile ? 'Open Menu' : (sidebarVisible ? 'Hide Sidebar' : 'Show Sidebar')}
                    style={{ marginRight: '8px', flexShrink: 0 }}
                >
                    {isMobile ? <Menu size={20} /> : (sidebarVisible ? <PanelLeftClose size={18} /> : <PanelLeft size={18} />)}
                </button>

                <input
                    className="file-title-input note-title-input"
                    value={activeNote.title}
                    onChange={(e) => onEditField('title', e.target.value)}
                    placeholder="Note Title"
                    style={{ minWidth: isMobile ? '100px' : '150px', flex: isMobile ? '1' : 'unset' }}
                />

                <div style={{ display: 'flex', gap: '4px', alignItems: 'center', flexShrink: 0, marginLeft: 'auto' }}>
                    <button
                        className={`icon-btn ${noteFormat === 'markdown' ? 'active' : ''}`}
                        onClick={toggleFormat}
                        title={noteFormat === 'markdown' ? 'Switch to Plain Text' : 'Switch to Markdown'}
                    >
                        {noteFormat === 'markdown' ? <Hash size={18} /> : <Type size={18} />}
                    </button>

                    <div style={{ width: '1px', background: 'var(--border-subtle)', margin: '0 4px' }}></div>

                    <button
                        className={`icon-btn ${viewMode === 'edit' ? 'active' : ''}`}
                        onClick={() => setViewMode('edit')}
                        title="Edit Mode"
                    >
                        <Edit3 size={18} />
                    </button>

                    {noteFormat === 'markdown' && (
                        <>
                            <button
                                className={`icon-btn ${viewMode === 'split' ? 'active' : ''}`}
                                onClick={() => setViewMode('split')}
                                title="Split View"
                                style={{ display: window.innerWidth < 768 ? 'none' : 'flex' }}
                            >
                                <Columns size={18} />
                            </button>
                            <button
                                className={`icon-btn ${viewMode === 'preview' ? 'active' : ''}`}
                                onClick={() => setViewMode('preview')}
                                title="Preview Mode"
                            >
                                <Eye size={18} />
                            </button>
                        </>
                    )}

                    {!isMobile && <div style={{ width: '1px', background: 'var(--border-subtle)', margin: '0 4px' }}></div>}

                    <button
                        className="icon-btn"
                        onClick={() => onDownload(activeNote, noteFormat === 'markdown' ? 'md' : 'txt')}
                        title={`Download ${noteFormat === 'markdown' ? '.md' : '.txt'}`}
                    >
                        <Download size={18} />
                    </button>
                    <button
                        className="icon-btn share-btn"
                        onClick={onShare}
                        title="Share Note"
                    >
                        <Share2 size={18} />
                    </button>
                    {!isMobile && (
                        <>
                            <button
                                className="icon-btn"
                                onClick={() => onDuplicate && onDuplicate(activeNote)}
                                title="Duplicate Note"
                            >
                                <Copy size={18} />
                            </button>
                            <button
                                className="icon-btn"
                                onClick={onPrint}
                                title="Print Note"
                            >
                                <Printer size={18} />
                            </button>
                            <button
                                className={`icon-btn ${focusMode ? 'active' : ''}`}
                                onClick={onToggleFocusMode}
                                title={focusMode ? 'Exit Focus Mode' : 'Focus Mode'}
                            >
                                {focusMode ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Formatting Toolbar - Only for Markdown */}
            {noteFormat === 'markdown' && showEditor && (
                <div className="formatting-toolbar" style={{
                    display: 'flex',
                    gap: '4px',
                    padding: '8px 16px',
                    borderBottom: '1px solid var(--border-subtle)',
                    background: 'var(--glass-bg)',
                    overflowX: 'auto',
                    WebkitOverflowScrolling: 'touch',
                    flexShrink: 0,
                }}>
                    <button className="icon-btn" onClick={handleBold} title="Bold (Ctrl+B)">
                        <Bold size={16} />
                    </button>
                    <button className="icon-btn" onClick={handleItalic} title="Italic (Ctrl+I)">
                        <Italic size={16} />
                    </button>
                    <button className="icon-btn" onClick={handleStrikethrough} title="Strikethrough (Ctrl+Shift+S)">
                        <Strikethrough size={16} />
                    </button>
                    <div style={{ width: '1px', background: 'var(--border-subtle)', margin: '0 4px' }}></div>
                    <button className="icon-btn" onClick={handleHeading} title="Heading (Ctrl+H)">
                        <Heading2 size={16} />
                    </button>
                    <button className="icon-btn" onClick={handleQuote} title="Quote (Ctrl+Shift+Q)">
                        <Quote size={16} />
                    </button>
                    <button className="icon-btn" onClick={handleList} title="List (Ctrl+Shift+L)">
                        <List size={16} />
                    </button>
                    <div style={{ width: '1px', background: 'var(--border-subtle)', margin: '0 4px' }}></div>
                    <button className="icon-btn" onClick={handleLink} title="Link (Ctrl+K)">
                        <Link size={16} />
                    </button>
                    <button className="icon-btn" onClick={handleInsertImageClick} title="Insert Image">
                        <Image size={16} />
                    </button>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <button 
                            className={`icon-btn ${showTablePicker ? 'active' : ''}`} 
                            onClick={() => setShowTablePicker(!showTablePicker)} 
                            title="Insert Table"
                        >
                            <Table size={16} />
                        </button>
                        {showTablePicker && (
                            <>
                                <div 
                                    style={{ position: 'fixed', inset: 0, zIndex: 98 }} 
                                    onClick={() => setShowTablePicker(false)} 
                                />
                                <div style={{
                                    position: 'absolute',
                                    top: '100%',
                                    left: 0,
                                    marginTop: '4px',
                                    background: 'var(--bg-sidebar)',
                                    border: '1px solid var(--border-subtle)',
                                    borderRadius: '8px',
                                    padding: '12px',
                                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.3), 0 8px 10px -6px rgba(0, 0, 0, 0.3)',
                                    zIndex: 99,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '8px',
                                }}>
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
                                                        border: '1px solid var(--border-subtle)',
                                                        borderRadius: '2px',
                                                        background: isHighlighted ? 'var(--primary-color)' : 'transparent',
                                                        cursor: 'pointer',
                                                        transition: 'background 0.1s',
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
                        <Code size={16} />
                    </button>
                    <button className="icon-btn" onClick={handleCodeBlock} title="Code Block (Ctrl+Shift+C)">
                        <Code2 size={16} />
                    </button>
                </div>
            )}

            {/* Tags Bar - Rendered when editor is visible */}
            {showEditor && (
                <div className="tags-bar" style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '8px',
                    padding: '8px 16px',
                    borderBottom: '1px solid var(--border-subtle)',
                    background: 'var(--bg-editor)',
                    flexShrink: 0,
                }}>
                    <Tag size={14} style={{ color: 'var(--primary-color)' }} />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                        {Array.isArray(activeNote.tags) && activeNote.tags.map(tag => (
                            <span
                                key={tag}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    background: 'var(--bg-card)',
                                    border: '1px solid var(--border-subtle)',
                                    color: 'var(--text-primary)',
                                    borderRadius: '100px',
                                    padding: '2px 8px',
                                    fontSize: '0.75rem',
                                    lineHeight: 1,
                                }}
                            >
                                <span>{tag}</span>
                                <button
                                    onClick={() => handleRemoveTag(tag)}
                                    style={{
                                        background: 'transparent',
                                        border: 'none',
                                        color: 'var(--text-muted)',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        padding: 0,
                                        width: '14px',
                                        height: '14px',
                                        borderRadius: '50%',
                                    }}
                                    onMouseEnter={(e) => e.target.style.color = 'var(--danger)'}
                                    onMouseLeave={(e) => e.target.style.color = 'var(--text-muted)'}
                                >
                                    <X size={10} />
                                </button>
                            </span>
                        ))}
                        <input
                            type="text"
                            placeholder="Add tag..."
                            value={tagInput}
                            onChange={(e) => setTagInput(e.target.value)}
                            onKeyDown={handleTagInputKeyDown}
                            style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--text-primary)',
                                outline: 'none',
                                fontSize: '0.8rem',
                                padding: '2px 4px',
                                minWidth: '80px',
                            }}
                        />
                    </div>
                </div>
            )}

            <div className="editor-preview-container" style={{
                flex: 1,
                display: 'flex',
                overflow: 'hidden',
            }}>
                {/* Editor */}
                {showEditor && (
                    <div className="editor-pane" style={{
                        width: isSplit ? '50%' : '100%',
                        height: '100%',
                        borderRight: isSplit ? '2px solid #3b82f6' : 'none',
                        display: 'flex',
                        flexDirection: 'column',
                    }}>
                        <textarea
                            ref={textareaRef}
                            value={activeNote.content}
                            onChange={(e) => onEditField('content', e.target.value)}
                            onPaste={handlePaste}
                            onDragOver={handleDragOver}
                            onDrop={handleDrop}
                            onScroll={handleEditorScroll}
                            placeholder={noteFormat === 'markdown' ? 'Type your markdown here...' : 'Type your text here...'}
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
                                padding: '24px 32px',
                                boxSizing: 'border-box',
                            }}
                        />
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
                            padding: '24px 32px',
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
            </div>

            {/* Status Bar */}
            <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 20px',
                borderTop: '1px solid var(--border-subtle)',
                background: 'var(--bg-sidebar)',
                fontSize: '0.75rem',
                color: 'var(--text-secondary)',
            }}>
                <div style={{ display: 'flex', gap: '16px' }}>
                    <span>{wordCount} words</span>
                    <span>{charCount} chars</span>
                    <span>{lineCount} lines</span>
                    <span style={{ color: 'var(--primary-color)' }}>{readingTime}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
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
                            fontSize: '0.75rem',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            transition: 'color 0.2s',
                            marginRight: '12px',
                        }}
                        onMouseEnter={(e) => e.target.style.color = 'var(--text-primary)'}
                        onMouseLeave={(e) => e.target.style.color = 'var(--text-muted)'}
                        title="Keyboard Shortcuts Guide"
                    >
                        <HelpCircle size={12} />
                        <span>Shortcuts</span>
                    </button>
                    {saveStatus === 'saving' && (
                        <>
                            <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} />
                            <span>Saving...</span>
                        </>
                    )}
                    {saveStatus === 'saved' && (
                        <>
                            <Save size={12} style={{ color: 'var(--success)' }} />
                            <span style={{ color: 'var(--success)' }}>Saved</span>
                        </>
                    )}
                    {saveStatus === 'unsaved' && (
                        <>
                            <span style={{ color: 'var(--text-secondary)' }}>Unsaved changes</span>
                        </>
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
