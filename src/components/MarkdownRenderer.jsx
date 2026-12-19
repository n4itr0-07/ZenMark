import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark, oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism';
import {
    AlertCircle,
    AlertTriangle,
    Check,
    Copy,
    Image as ImageIcon,
    ImageOff,
    Info,
    Lightbulb,
    ShieldAlert,
} from 'lucide-react';
import Mermaid from './Mermaid';
import { isImageRef, extractImageId, getImageAsset } from '../lib/images';

const LANGUAGE_NAMES = {
    js: 'JavaScript',
    javascript: 'JavaScript',
    mjs: 'JavaScript',
    cjs: 'JavaScript',
    ts: 'TypeScript',
    typescript: 'TypeScript',
    jsx: 'JSX',
    tsx: 'TSX',
    py: 'Python',
    python: 'Python',
    java: 'Java',
    cpp: 'C++',
    'c++': 'C++',
    cc: 'C++',
    c: 'C',
    cs: 'C#',
    csharp: 'C#',
    php: 'PHP',
    rb: 'Ruby',
    ruby: 'Ruby',
    go: 'Go',
    golang: 'Go',
    rust: 'Rust',
    rs: 'Rust',
    swift: 'Swift',
    kotlin: 'Kotlin',
    kt: 'Kotlin',
    scala: 'Scala',
    sql: 'SQL',
    html: 'HTML',
    htm: 'HTML',
    css: 'CSS',
    scss: 'SCSS',
    sass: 'Sass',
    less: 'Less',
    json: 'JSON',
    jsonc: 'JSONC',
    xml: 'XML',
    svg: 'SVG',
    yaml: 'YAML',
    yml: 'YAML',
    toml: 'TOML',
    ini: 'INI',
    md: 'Markdown',
    markdown: 'Markdown',
    mdx: 'MDX',
    bash: 'Bash',
    shell: 'Shell',
    sh: 'Shell',
    zsh: 'Zsh',
    fish: 'Fish',
    powershell: 'PowerShell',
    ps1: 'PowerShell',
    cmd: 'Batch',
    bat: 'Batch',
    dockerfile: 'Dockerfile',
    docker: 'Docker',
    nginx: 'Nginx',
    apache: 'Apache',
    graphql: 'GraphQL',
    gql: 'GraphQL',
    diff: 'Diff',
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
    csv: 'CSV',
    latex: 'LaTeX',
    tex: 'LaTeX',
};

const ALERT_CONFIG = {
    note: { label: 'Note', Icon: Info },
    tip: { label: 'Tip', Icon: Lightbulb },
    important: { label: 'Important', Icon: AlertCircle },
    warning: { label: 'Warning', Icon: AlertTriangle },
    caution: { label: 'Caution', Icon: ShieldAlert },
};

const ALERT_MARKER_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]*\r?\n|[ \t]+|$)/i;
const INLINE_TOKEN_RE = /(\[\[[^\]]+\]\]|==[^=\n]+==)/g;
const DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/;
const SAFE_NOTE_PATH_RE = /^\/notes\/[a-zA-Z0-9_-]{1,128}(?:\?mode=(?:edit|split|preview))?(?:#[a-zA-Z0-9_-]*)?$/;
const SAFE_ANCHOR_RE = /^#[a-zA-Z0-9._:-]*$/;

function hasControlChars(str) {
    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (code <= 0x1f || code === 0x7f) return true;
    }
    return false;
}

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_KATEX_OPTIONS = { throwOnError: false, strict: false };

function getLanguageDisplayName(lang) {
    if (!lang) return 'Code';
    const lower = lang.toLowerCase();
    return LANGUAGE_NAMES[lower] || lang.charAt(0).toUpperCase() + lang.slice(1);
}

function getFenceInfo(line) {
    const match = line.match(/^(`{3,}|~{3,})/);
    if (!match) return null;
    return { char: match[1][0], length: match[1].length };
}

function cleanHeadingTitle(raw) {
    return raw
        .replace(/\s+#+\s*$/, '')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        .replace(/==([^=\n]+)==/g, '$1')
        .replace(/[*_`~]/g, '')
        .trim();
}

// eslint-disable-next-line react-refresh/only-export-components
export function extractHeadings(text) {
    if (!text || typeof text !== 'string') return [];

    const lines = text.split('\n');
    const headings = [];
    let openFence = null;
    let h1Count = 0;
    let h2Count = 0;
    let h3Count = 0;

    for (let i = 0; i < lines.length; i++) {
        const trimmed = lines[i].trimStart();
        const fence = getFenceInfo(trimmed);

        if (fence) {
            if (!openFence) {
                openFence = fence;
            } else if (fence.char === openFence.char && fence.length >= openFence.length && trimmed.slice(fence.length).trim() === '') {
                openFence = null;
            }
            continue;
        }

        if (openFence) continue;

        const match = lines[i].match(/^\s{0,3}(#{1,3})[ \t]+(.+?)\s*$/);
        if (!match) continue;

        const level = match[1].length;
        const title = cleanHeadingTitle(match[2]);
        if (!title) continue;

        let id = '';
        if (level === 1) {
            h1Count++;
            id = `heading-h1-${h1Count}`;
        } else if (level === 2) {
            h2Count++;
            id = `heading-h2-${h2Count}`;
        } else {
            h3Count++;
            id = `heading-h3-${h3Count}`;
        }

        headings.push({ level, title, id, lineIndex: i });
    }

    return headings;
}

// eslint-disable-next-line react-refresh/only-export-components
export function safeUrlTransform(url, key) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed || hasControlChars(trimmed)) return '';

    if (SAFE_ANCHOR_RE.test(trimmed)) {
        return trimmed;
    }

    if (SAFE_NOTE_PATH_RE.test(trimmed)) {
        return trimmed;
    }

    if (isImageRef(trimmed)) {
        return key === 'href' ? '' : trimmed;
    }

    if (trimmed.toLowerCase().startsWith('data:')) {
        if (key === 'href') return '';
        return DATA_IMAGE_RE.test(trimmed) ? trimmed : '';
    }

    if (trimmed.startsWith('//') || trimmed.includes('\\')) {
        return '';
    }

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.href;
        }
        if (parsed.protocol === 'mailto:') {
            return key === 'src' ? '' : trimmed;
        }
        return '';
    } catch {
        return '';
    }
}

function rehypeZenMarkMetadata() {
    return (tree) => {
        const headingCounts = { h1: 0, h2: 0, h3: 0 };
        let checkboxIndex = 0;

        const visit = (node, insideBlockquote = false) => {
            if (!node || typeof node !== 'object') return;

            let nextInsideBlockquote = insideBlockquote;
            if (node.type === 'element') {
                const tag = node.tagName;
                if (tag === 'blockquote') {
                    nextInsideBlockquote = true;
                } else if (!insideBlockquote && (tag === 'h1' || tag === 'h2' || tag === 'h3')) {
                    headingCounts[tag] += 1;
                    node.properties = {
                        ...node.properties,
                        id: `heading-${tag}-${headingCounts[tag]}`,
                    };
                } else if (tag === 'input' && node.properties?.type === 'checkbox') {
                    node.properties = {
                        ...node.properties,
                        dataCheckboxIndex: checkboxIndex,
                    };
                    checkboxIndex += 1;
                }
            }

            if (Array.isArray(node.children)) {
                for (const child of node.children) {
                    visit(child, nextInsideBlockquote);
                }
            }
        };

        visit(tree);
    };
}

const REHYPE_PLUGINS = [
    [rehypeKatex, REHYPE_KATEX_OPTIONS],
    rehypeZenMarkMetadata,
];

function extractNodeText(node) {
    if (!node) return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(extractNodeText).join('');
    if (node.type === 'text' && typeof node.value === 'string') return node.value;
    if (node.props?.children !== undefined) return extractNodeText(node.props.children);
    if (Array.isArray(node.children)) return node.children.map(extractNodeText).join('');
    return '';
}

function stripMarkdownForPreview(content, maxLength = 220) {
    if (!content || typeof content !== 'string') return '';

    let text = content
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/~~~[\s\S]*?~~~/g, ' ')
        .replace(/\$\$[\s\S]*?\$\$/g, ' ')
        .replace(/^\|.*\|$/gm, ' ')
        .replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, ' ')
        .replace(/^\s*>\s*\[!(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/gim, '')
        .replace(/^\s{0,3}#{1,6}\s+/gm, '')
        .replace(/^\s*>\s?/gm, '')
        .replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?/gm, '')
        .replace(/^\s*(?:---|\*\*\*|___)\s*$/gm, ' ')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        .replace(/==([^=\n]+)==/g, '$1')
        .replace(/\[\^[^\]]+\]:?/g, '')
        .replace(/[*_`~]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    if (text.length > maxLength) {
        const sliced = text.slice(0, maxLength);
        const lastSpace = sliced.lastIndexOf(' ');
        text = `${(lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim()}...`;
    }

    return text;
}

function findTargetNote(notes, title, onResolveNote) {
    if (typeof onResolveNote === 'function') {
        const resolved = onResolveNote(title);
        if (resolved) return resolved;
    }
    if (!Array.isArray(notes) || !title) return null;
    const lower = title.trim().toLowerCase();
    return (
        notes.find((n) => n && !n.deletedAt && n.title?.toLowerCase() === lower) ||
        notes.find((n) => n && n.title?.toLowerCase() === lower) ||
        null
    );
}

function renderInlineText(text, notes, onNavigateToNote, keyPrefix, wikiPreviewHandlers, onResolveNote) {
    const parts = text.split(INLINE_TOKEN_RE);
    if (parts.length === 1) return text;

    return parts.map((part, idx) => {
        if (!part) return null;
        const key = `${keyPrefix}-${idx}`;

        if (part.startsWith('[[') && part.endsWith(']]') && part.length > 4) {
            const linkTitle = part.slice(2, -2).trim();
            if (!linkTitle) return part;

            if (onNavigateToNote) {
                const targetNote = findTargetNote(notes, linkTitle, onResolveNote);
                return (
                    <a
                        key={key}
                        href={targetNote ? `/notes/${encodeURIComponent(targetNote.id)}` : '#'}
                        className={`wiki-link${targetNote ? '' : ' broken'}`}
                        onClick={(e) => {
                            e.preventDefault();
                            wikiPreviewHandlers?.hideImmediately?.();
                            if (targetNote) {
                                onNavigateToNote(targetNote.id);
                            }
                        }}
                        onMouseEnter={(e) => {
                            if (targetNote) wikiPreviewHandlers?.show?.(targetNote, e.currentTarget);
                        }}
                        onMouseLeave={() => wikiPreviewHandlers?.scheduleHide?.()}
                        onFocus={(e) => {
                            if (targetNote) wikiPreviewHandlers?.show?.(targetNote, e.currentTarget);
                        }}
                        onBlur={() => wikiPreviewHandlers?.scheduleHide?.()}
                        title={targetNote ? undefined : `Note not found: ${linkTitle}`}
                    >
                        {linkTitle}
                    </a>
                );
            }

            return (
                <span key={key} className="wiki-link wiki-link-static">
                    {linkTitle}
                </span>
            );
        }

        if (part.startsWith('==') && part.endsWith('==') && part.length > 4) {
            const inner = part.slice(2, -2);
            if (inner.trim().length > 0 && inner === inner.trim()) {
                return (
                    <mark key={key} className="md-highlight">
                        {renderInlineText(inner, notes, onNavigateToNote, `${key}-hl`, wikiPreviewHandlers, onResolveNote)}
                    </mark>
                );
            }
        }

        return part;
    });
}

function transformInlineChildren(children, notes, onNavigateToNote, wikiPreviewHandlers, onResolveNote) {
    return React.Children.map(children, (child, index) => {
        if (typeof child !== 'string') return child;
        return renderInlineText(child, notes, onNavigateToNote, `t-${index}`, wikiPreviewHandlers, onResolveNote);
    });
}

function parseAlertBlockquote(children, node) {
    const firstAstElement = node?.children?.find((child) => child.type === 'element');
    if (!firstAstElement || firstAstElement.tagName !== 'p') return null;

    const childArray = React.Children.toArray(children);
    const firstElementIdx = childArray.findIndex((child) => React.isValidElement(child));
    if (firstElementIdx === -1) return null;

    const firstElement = childArray[firstElementIdx];
    const pChildren = React.Children.toArray(firstElement.props?.children);
    if (pChildren.length === 0) return null;

    const firstChild = pChildren[0];
    if (typeof firstChild !== 'string') return null;

    const match = firstChild.match(ALERT_MARKER_RE);
    if (!match) return null;

    const type = match[1].toLowerCase();
    const config = ALERT_CONFIG[type];
    if (!config) return null;

    const remainder = firstChild.slice(match[0].length);
    const nextParagraphChildren = [];

    if (remainder.length > 0) {
        nextParagraphChildren.push(remainder);
    }

    for (let i = 1; i < pChildren.length; i++) {
        const item = pChildren[i];
        if (
            nextParagraphChildren.length === 0 &&
            React.isValidElement(item) &&
            item.type === 'br'
        ) {
            continue;
        }
        nextParagraphChildren.push(item);
    }

    const bodyChildren = [];
    if (nextParagraphChildren.length > 0) {
        bodyChildren.push(
            React.cloneElement(firstElement, { key: 'alert-first-p' }, nextParagraphChildren)
        );
    }

    for (let i = firstElementIdx + 1; i < childArray.length; i++) {
        bodyChildren.push(childArray[i]);
    }

    return { type, config, bodyChildren };
}

const CodeBlock = React.memo(({ code, language, theme }) => {
    const [copied, setCopied] = useState(false);
    const timerRef = useRef(null);

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, []);

    const handleCopy = useCallback(async () => {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error('Failed to copy code block:', err);
        }
    }, [code]);

    return (
        <div className="md-code-block">
            <div className="md-code-header">
                <span className="md-code-lang">{getLanguageDisplayName(language)}</span>
                <button
                    type="button"
                    className={`md-code-copy-btn${copied ? ' copied' : ''}`}
                    onClick={handleCopy}
                    title="Copy code"
                    aria-label={copied ? 'Code copied' : 'Copy code'}
                >
                    {copied ? (
                        <>
                            <Check size={13} aria-hidden="true" />
                            <span>Copied</span>
                        </>
                    ) : (
                        <>
                            <Copy size={13} aria-hidden="true" />
                            <span>Copy</span>
                        </>
                    )}
                </button>
            </div>
            <div className="md-code-body">
                <SyntaxHighlighter
                    style={theme === 'light' ? oneLight : oneDark}
                    language={language || 'text'}
                    PreTag="div"
                    className="md-syntax-highlighter"
                >
                    {code}
                </SyntaxHighlighter>
            </div>
        </div>
    );
});

CodeBlock.displayName = 'CodeBlock';

const ResolvedImage = React.memo(({ src = '', alt = '', onImageClick }) => {
    const isRef = isImageRef(src);
    const imageId = isRef ? extractImageId(src) : null;
    const [assetState, setAssetState] = useState({
        ref: null,
        dataUrl: null,
        failed: false,
    });
    const [failedDirectUrl, setFailedDirectUrl] = useState(null);

    useEffect(() => {
        if (!isRef || !imageId) return undefined;

        let cancelled = false;
        getImageAsset(imageId)
            .then((dataUrl) => {
                if (!cancelled) {
                    setAssetState({
                        ref: src,
                        dataUrl: typeof dataUrl === 'string' && dataUrl.length > 0 ? dataUrl : null,
                        failed: !dataUrl,
                    });
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setAssetState({ ref: src, dataUrl: null, failed: true });
                }
            });

        return () => {
            cancelled = true;
        };
    }, [isRef, imageId, src]);

    if (!src) {
        return (
            <span className="md-image-placeholder md-image-error" role="img" aria-label={alt || 'Blocked image'}>
                <ImageOff size={16} aria-hidden="true" />
                <span>Image blocked for safety</span>
            </span>
        );
    }

    if (isRef) {
        if (!imageId) {
            return (
                <span className="md-image-placeholder md-image-error" role="img" aria-label={alt || 'Invalid image reference'}>
                    <ImageOff size={16} aria-hidden="true" />
                    <span>{alt ? `Invalid image: ${alt}` : 'Invalid image reference'}</span>
                </span>
            );
        }

        const isLoading = assetState.ref !== src;
        if (isLoading) {
            return (
                <span className="md-image-placeholder" aria-busy="true">
                    <ImageIcon size={16} aria-hidden="true" />
                    <span>Loading image...</span>
                </span>
            );
        }

        if (assetState.failed || !assetState.dataUrl) {
            return (
                <span className="md-image-placeholder md-image-error" role="img" aria-label={alt || 'Missing image'}>
                    <ImageOff size={16} aria-hidden="true" />
                    <span>{alt ? `Image unavailable: ${alt}` : 'Image unavailable'}</span>
                </span>
            );
        }
    }

    const displaySrc = isRef ? assetState.dataUrl : src;
    const isBroken = !isRef && failedDirectUrl === displaySrc;

    if (isBroken) {
        return (
            <span className="md-image-placeholder md-image-error" role="img" aria-label={alt || 'Failed to load image'}>
                <ImageOff size={16} aria-hidden="true" />
                <span>{alt ? `Failed to load: ${alt}` : 'Failed to load image'}</span>
            </span>
        );
    }

    const imgEl = (
        <img
            src={displaySrc}
            alt={alt || ''}
            className="md-image"
            loading="lazy"
            decoding="async"
            onError={() => {
                if (isRef) {
                    setAssetState({ ref: src, dataUrl: null, failed: true });
                } else {
                    setFailedDirectUrl(displaySrc);
                }
            }}
        />
    );

    if (typeof onImageClick === 'function') {
        return (
            <button
                type="button"
                className="md-image-btn"
                onClick={() => onImageClick(displaySrc, alt || '')}
                aria-label={alt ? `View image: ${alt}` : 'View image'}
            >
                {imgEl}
            </button>
        );
    }

    return imgEl;
});

ResolvedImage.displayName = 'ResolvedImage';

function MarkdownRenderer({
    content = '',
    theme = 'dark',
    notes = [],
    onNavigateToNote,
    onResolveNote,
    onToggleCheckbox,
    interactiveCheckboxes = false,
    onImageClick,
    onHeadingsChange,
}) {
    const safeContent = typeof content === 'string' ? content : '';
    const activeTheme = theme === 'light' ? 'light' : 'dark';
    const [wikiPreview, setWikiPreview] = useState(null);
    const showTimerRef = useRef(null);
    const hideTimerRef = useRef(null);

    useEffect(() => {
        return () => {
            clearTimeout(showTimerRef.current);
            clearTimeout(hideTimerRef.current);
        };
    }, []);

    useEffect(() => {
        if (!wikiPreview) return undefined;
        const handleKey = (e) => {
            if (e.key === 'Escape') setWikiPreview(null);
        };
        const handleScroll = () => setWikiPreview(null);
        document.addEventListener('keydown', handleKey);
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            document.removeEventListener('keydown', handleKey);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, [wikiPreview]);

    const wikiPreviewHandlers = useMemo(() => {
        const clearTimers = () => {
            clearTimeout(showTimerRef.current);
            clearTimeout(hideTimerRef.current);
        };

        const computePosition = (anchorEl) => {
            const rect = anchorEl.getBoundingClientRect();
            const cardWidth = 292;
            const estimatedHeight = 160;
            const margin = 12;

            let left = rect.left;
            if (left + cardWidth > window.innerWidth - margin) {
                left = window.innerWidth - cardWidth - margin;
            }
            left = Math.max(margin, left);

            let top = rect.bottom + 8;
            if (top + estimatedHeight > window.innerHeight - margin && rect.top - estimatedHeight - 8 > margin) {
                top = rect.top - estimatedHeight - 8;
            }
            top = Math.max(margin, Math.min(window.innerHeight - margin - 80, top));

            return { top, left };
        };

        return {
            show(targetNote, anchorEl) {
                if (!targetNote || !anchorEl) return;
                clearTimers();
                showTimerRef.current = setTimeout(() => {
                    const pos = computePosition(anchorEl);
                    const tags = Array.isArray(targetNote.tags) ? targetNote.tags.slice(0, 4) : [];
                    const snippet = targetNote.locked
                        ? 'This note is encrypted. Click to open and unlock.'
                        : stripMarkdownForPreview(targetNote.content || '');
                    setWikiPreview({
                        note: targetNote,
                        tags,
                        snippet,
                        top: pos.top,
                        left: pos.left,
                    });
                }, 180);
            },
            scheduleHide() {
                clearTimeout(showTimerRef.current);
                clearTimeout(hideTimerRef.current);
                hideTimerRef.current = setTimeout(() => {
                    setWikiPreview(null);
                }, 160);
            },
            cancelHide() {
                clearTimeout(hideTimerRef.current);
            },
            hideImmediately() {
                clearTimers();
                setWikiPreview(null);
            },
        };
    }, []);

    const headings = useMemo(() => extractHeadings(safeContent), [safeContent]);

    useEffect(() => {
        if (typeof onHeadingsChange === 'function') {
            onHeadingsChange(headings);
        }
    }, [headings, onHeadingsChange]);

    const components = useMemo(() => {
        const inline = (kids) => transformInlineChildren(kids, notes, onNavigateToNote, wikiPreviewHandlers, onResolveNote);

        const renderHeading = (Tag, { id, children, node }) => {
            const label = extractNodeText(node);
            return (
                <Tag id={id || undefined} className={`md-heading md-${Tag}`}>
                    {inline(children)}
                    {id && (
                        <a
                            href={`#${id}`}
                            className="md-heading-anchor"
                            aria-label={`Anchor link to ${label}`}
                        >
                            #
                        </a>
                    )}
                </Tag>
            );
        };

        return {
            pre({ node, children }) {
                const codeNode = node?.children?.find(
                    (child) => child.type === 'element' && child.tagName === 'code'
                );

                if (!codeNode) {
                    return <pre className="md-pre">{children}</pre>;
                }

                const rawClass = codeNode.properties?.className;
                const classStr = Array.isArray(rawClass)
                    ? rawClass.join(' ')
                    : typeof rawClass === 'string'
                        ? rawClass
                        : '';
                const langMatch = /language-([^\s]+)/.exec(classStr);
                const language = langMatch ? langMatch[1] : '';
                const codeString = extractNodeText(codeNode).replace(/\n$/, '');

                if (language.toLowerCase() === 'mermaid') {
                    return <Mermaid chart={codeString} theme={activeTheme} />;
                }

                return (
                    <CodeBlock
                        code={codeString}
                        language={language}
                        theme={activeTheme}
                    />
                );
            },
            code({ className, children, ...props }) {
                return (
                    <code
                        className={className ? `md-inline-code ${className}` : 'md-inline-code'}
                        {...props}
                    >
                        {children}
                    </code>
                );
            },
            h1: (props) => renderHeading('h1', props),
            h2: (props) => renderHeading('h2', props),
            h3: (props) => renderHeading('h3', props),
            h4: ({ children }) => <h4 className="md-heading md-h4">{inline(children)}</h4>,
            h5: ({ children }) => <h5 className="md-heading md-h5">{inline(children)}</h5>,
            h6: ({ children }) => <h6 className="md-heading md-h6">{inline(children)}</h6>,
            p: ({ children }) => <p>{inline(children)}</p>,
            ul: ({ className, children }) => <ul className={className}>{children}</ul>,
            ol: ({ className, start, children }) => (
                <ol className={className} start={start}>
                    {children}
                </ol>
            ),
            li: ({ className, children, id }) => (
                <li id={id} className={className}>
                    {inline(children)}
                </li>
            ),
            strong: ({ children }) => <strong>{inline(children)}</strong>,
            em: ({ children }) => <em>{inline(children)}</em>,
            del: ({ children }) => <del>{inline(children)}</del>,
            a: ({ href, children, className, ...props }) => {
                const safeHref = typeof href === 'string' ? href : '';
                const isInternal = safeHref.startsWith('#') || safeHref.startsWith('/notes/');
                return (
                    <a
                        href={safeHref || undefined}
                        className={className}
                        target={isInternal ? undefined : '_blank'}
                        rel={isInternal ? undefined : 'noopener noreferrer'}
                        {...props}
                    >
                        {children}
                    </a>
                );
            },
            blockquote: ({ children, node }) => {
                const alert = parseAlertBlockquote(children, node);
                if (alert) {
                    const { Icon, label } = alert.config;
                    return (
                        <div className={`markdown-alert markdown-alert-${alert.type}`} role="note">
                            <div className="markdown-alert-title">
                                <Icon size={16} aria-hidden="true" />
                                <span>{label}</span>
                            </div>
                            <div className="markdown-alert-body">
                                {alert.bodyChildren}
                            </div>
                        </div>
                    );
                }

                return <blockquote>{children}</blockquote>;
            },
            table: ({ children }) => (
                <div className="md-table-wrap">
                    <table className="md-table">{children}</table>
                </div>
            ),
            th: ({ children, style }) => <th style={style}>{inline(children)}</th>,
            td: ({ children, style }) => <td style={style}>{inline(children)}</td>,
            hr: () => <hr />,
            section: ({ className, children, ...props }) => (
                <section className={className} {...props}>
                    {children}
                </section>
            ),
            input: ({ type, checked, ...props }) => {
                if (type !== 'checkbox') {
                    return <input type={type} {...props} />;
                }

                const inputProps = { ...props };
                const rawIndex = inputProps['data-checkbox-index'];
                delete inputProps['data-checkbox-index'];
                delete inputProps.disabled;

                const parsedIndex =
                    rawIndex !== undefined && rawIndex !== null && rawIndex !== ''
                        ? Number(rawIndex)
                        : NaN;
                const checkboxIndex = Number.isInteger(parsedIndex) && parsedIndex >= 0
                    ? parsedIndex
                    : -1;
                const canToggle = Boolean(
                    interactiveCheckboxes &&
                    typeof onToggleCheckbox === 'function' &&
                    checkboxIndex >= 0
                );

                if (canToggle) {
                    return (
                        <input
                            {...inputProps}
                            type="checkbox"
                            checked={Boolean(checked)}
                            onChange={() => onToggleCheckbox(checkboxIndex)}
                            className="md-task-checkbox"
                        />
                    );
                }

                return (
                    <input
                        {...inputProps}
                        type="checkbox"
                        checked={Boolean(checked)}
                        disabled
                        readOnly
                        className="md-task-checkbox md-task-checkbox-readonly"
                    />
                );
            },
            img: ({ src, alt }) => (
                <ResolvedImage
                    src={typeof src === 'string' ? src : ''}
                    alt={typeof alt === 'string' ? alt : ''}
                    onImageClick={onImageClick}
                />
            ),
        };
    }, [activeTheme, notes, onNavigateToNote, onResolveNote, wikiPreviewHandlers, onToggleCheckbox, interactiveCheckboxes, onImageClick]);

    return (
        <div className="markdown-body">
            <ReactMarkdown
                remarkPlugins={REMARK_PLUGINS}
                rehypePlugins={REHYPE_PLUGINS}
                urlTransform={safeUrlTransform}
                components={components}
            >
                {safeContent}
            </ReactMarkdown>

            {wikiPreview && (
                <div
                    className="wiki-preview-card"
                    role="tooltip"
                    style={{ top: `${wikiPreview.top}px`, left: `${wikiPreview.left}px` }}
                    onMouseEnter={() => wikiPreviewHandlers.cancelHide()}
                    onMouseLeave={() => wikiPreviewHandlers.scheduleHide()}
                >
                    <div className="wiki-preview-header">
                        <span className="wiki-preview-title">
                            {(wikiPreview.note.title || 'Untitled Note').replace(/^🔒\s*/, '')}
                        </span>
                        {wikiPreview.note.locked && (
                            <span className="wiki-preview-badge">Locked</span>
                        )}
                    </div>
                    {wikiPreview.tags.length > 0 && (
                        <div className="wiki-preview-tags">
                            {wikiPreview.tags.map((tag) => (
                                <span key={tag} className="wiki-preview-tag">#{tag}</span>
                            ))}
                        </div>
                    )}
                    <p className="wiki-preview-snippet">
                        {wikiPreview.snippet || 'Empty note'}
                    </p>
                    <div className="wiki-preview-footer">
                        <span>
                            {wikiPreview.note.updatedAt
                                ? `Updated ${new Date(wikiPreview.note.updatedAt).toLocaleDateString()}`
                                : 'Click to open'}
                        </span>
                        <span>Open note</span>
                    </div>
                </div>
            )}
        </div>
    );
}

export default React.memo(MarkdownRenderer);
