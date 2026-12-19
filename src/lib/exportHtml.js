const WINDOWS_RESERVED_NAMES = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/i;

const SAFE_EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/;
const SAFE_ANCHOR_RE = /^#[a-zA-Z0-9._:-]*$/;
const SAFE_RELATIVE_NOTE_RE = /^\/notes\/[a-zA-Z0-9_-]{1,128}(?:\?mode=(?:edit|split|preview))?(?:#[a-zA-Z0-9_-]*)?$/;

const FORBIDDEN_TAGS = new Set([
    'script',
    'iframe',
    'object',
    'embed',
    'form',
    'input',
    'button',
    'select',
    'textarea',
    'base',
    'meta',
    'link',
    'style',
    'noscript',
    'template',
    'svg',
    'math',
    'foreignobject',
]);

const ALLOWED_HTML_ATTRS = new Set([
    'id',
    'class',
    'title',
    'href',
    'src',
    'alt',
    'width',
    'height',
    'colspan',
    'rowspan',
    'scope',
    'align',
    'type',
    'checked',
    'disabled',
    'start',
    'open',
    'aria-label',
    'aria-hidden',
    'role',
    'data-checked',
    'style',
]);

function stripControlChars(str) {
    let out = '';
    for (let i = 0; i < str.length; i++) {
        const code = str.charCodeAt(i);
        if (code > 0x1f && code !== 0x7f) {
            out += str[i];
        }
    }
    return out;
}

export function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function sanitizeFilename(name, fallback = 'note') {
    const safeFallback = typeof fallback === 'string' && fallback.trim() ? fallback.trim() : 'note';
    if (typeof name !== 'string') return safeFallback;

    let cleaned = stripControlChars(name)
        .replace(/[<>:"/\\|?*]+/g, ' ')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^[.\s_-]+|[.\s_-]+$/g, '')
        .slice(0, 100);

    if (!cleaned || WINDOWS_RESERVED_NAMES.test(cleaned)) {
        return safeFallback;
    }

    return cleaned;
}

function sanitizeUrl(rawUrl, allowImageData = false) {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = stripControlChars(rawUrl).trim();
    if (!trimmed) return null;

    if (SAFE_ANCHOR_RE.test(trimmed)) return trimmed;
    if (SAFE_RELATIVE_NOTE_RE.test(trimmed)) return trimmed;
    if (allowImageData && SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;

    try {
        const parsed = new URL(trimmed);
        if (SAFE_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
            return parsed.href;
        }
    } catch {
        return null;
    }

    return null;
}

function sanitizeInlineStyle(styleValue) {
    if (typeof styleValue !== 'string') return '';
    const lowered = styleValue.toLowerCase();
    if (
        lowered.includes('url(') ||
        lowered.includes('expression(') ||
        lowered.includes('@import') ||
        lowered.includes('behavior:') ||
        lowered.includes('javascript:')
    ) {
        return '';
    }
    return stripControlChars(styleValue).trim();
}

function sanitizeRenderedHtml(rawHtml) {
    if (typeof rawHtml !== 'string' || !rawHtml.trim()) return '';

    if (typeof DOMParser === 'undefined') {
        return `<pre class="zm-pre"><code>${escapeHtml(rawHtml)}</code></pre>`;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');
    const elements = Array.from(doc.body.querySelectorAll('*'));

    for (const el of elements) {
        const tag = el.tagName.toLowerCase();
        if (tag === 'input' && (el.getAttribute('type') || '').toLowerCase() === 'checkbox') {
            const isChecked = el.hasAttribute('checked') || el.getAttribute('data-checked') === 'true';
            const badge = doc.createElement('span');
            badge.className = isChecked ? 'zm-check checked' : 'zm-check';
            badge.setAttribute('aria-hidden', 'true');
            if (isChecked) {
                badge.textContent = '\u2713';
            }
            el.replaceWith(badge);
            continue;
        }
        if (FORBIDDEN_TAGS.has(tag)) {
            el.remove();
            continue;
        }

        const attrs = Array.from(el.attributes);
        for (const attr of attrs) {
            const attrName = attr.name.toLowerCase();
            if (attrName.startsWith('on') || !ALLOWED_HTML_ATTRS.has(attrName)) {
                el.removeAttribute(attr.name);
                continue;
            }

            if (attrName === 'href') {
                const safeHref = sanitizeUrl(attr.value, false);
                if (!safeHref) {
                    el.removeAttribute(attr.name);
                } else {
                    el.setAttribute('href', safeHref);
                    if (/^https?:\/\//i.test(safeHref)) {
                        el.setAttribute('rel', 'noopener noreferrer');
                    }
                }
            } else if (attrName === 'src') {
                const safeSrc = sanitizeUrl(attr.value, true);
                if (!safeSrc) {
                    el.removeAttribute(attr.name);
                } else {
                    el.setAttribute('src', safeSrc);
                }
            } else if (attrName === 'style') {
                const safeStyle = sanitizeInlineStyle(attr.value);
                if (!safeStyle) {
                    el.removeAttribute('style');
                } else {
                    el.setAttribute('style', safeStyle);
                }
            }
        }
    }

    return doc.body.innerHTML;
}

function buildFallbackBodyHtml(content) {
    if (typeof content !== 'string' || !content.trim()) {
        return '<p class="zm-empty">No content.</p>';
    }

    const escaped = escapeHtml(content);
    const lines = escaped.split(/\r?\n/);
    const html = [];
    let inCode = false;
    let codeLines = [];
    let inList = false;

    const flushList = () => {
        if (inList) {
            html.push('</ul>');
            inList = false;
        }
    };

    for (const line of lines) {
        if (/^(?:`{3,}|~{3,})/.test(line.trimStart())) {
            flushList();
            if (inCode) {
                html.push(`<pre class="zm-pre"><code>${codeLines.join('\n')}</code></pre>`);
                codeLines = [];
                inCode = false;
            } else {
                inCode = true;
            }
            continue;
        }

        if (inCode) {
            codeLines.push(line);
            continue;
        }

        const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
        if (headingMatch) {
            flushList();
            const level = headingMatch[1].length;
            html.push(`<h${level}>${headingMatch[2]}</h${level}>`);
            continue;
        }

        const taskMatch = line.match(/^\s*[-*+]\s+\[([ xX])\]\s*(.*)$/);
        if (taskMatch) {
            if (!inList) {
                html.push('<ul class="contains-task-list">');
                inList = true;
            }
            const checked = taskMatch[1].toLowerCase() === 'x';
            const mark = checked ? '&#10003;' : '';
            html.push(
                `<li class="task-list-item"><span class="zm-check${checked ? ' checked' : ''}" aria-hidden="true">${mark}</span><span>${taskMatch[2]}</span></li>`
            );
            continue;
        }

        const bulletMatch = line.match(/^\s*[-*+]\s+(.+)$/);
        if (bulletMatch) {
            if (!inList) {
                html.push('<ul>');
                inList = true;
            }
            html.push(`<li>${bulletMatch[1]}</li>`);
            continue;
        }

        if (!line.trim()) {
            flushList();
            continue;
        }

        flushList();
        html.push(`<p>${line}</p>`);
    }

    if (inCode && codeLines.length > 0) {
        html.push(`<pre class="zm-pre"><code>${codeLines.join('\n')}</code></pre>`);
    }
    flushList();

    return html.join('\n');
}

function buildStylesheet(isLight) {
    const vars = isLight
        ? {
            bgApp: '#f7f7f5',
            bgSurface: '#ffffff',
            bgCard: '#f1f1ed',
            bgCode: '#f3f3f0',
            bgCodeHeader: '#e8e8e4',
            textPrimary: '#18181b',
            textSecondary: '#52525b',
            textMuted: '#71717a',
            border: 'rgba(24, 24, 27, 0.11)',
            borderStrong: 'rgba(24, 24, 27, 0.2)',
            accent: '#16a34a',
            accentHover: '#15803d',
            accentSoft: 'rgba(22, 163, 74, 0.09)',
            highlightBg: '#fef08a',
            highlightText: '#18181b',
            stripe: '#f8f8f6',
            warning: '#b45309',
            warningBg: 'rgba(180, 83, 9, 0.07)',
            danger: '#dc2626',
            dangerBg: 'rgba(220, 38, 38, 0.07)',
            noteAccent: '#3f6212',
            noteBg: 'rgba(63, 98, 18, 0.07)',
            importantAccent: '#7e22ce',
            importantBg: 'rgba(126, 34, 206, 0.07)',
        }
        : {
            bgApp: '#0b0b0c',
            bgSurface: '#111113',
            bgCard: '#161618',
            bgCode: '#111113',
            bgCodeHeader: '#18181b',
            textPrimary: '#f5f5f5',
            textSecondary: '#a1a1aa',
            textMuted: '#71717a',
            border: 'rgba(255, 255, 255, 0.09)',
            borderStrong: 'rgba(255, 255, 255, 0.18)',
            accent: '#22c55e',
            accentHover: '#16a34a',
            accentSoft: 'rgba(34, 197, 94, 0.11)',
            highlightBg: 'rgba(250, 204, 21, 0.2)',
            highlightText: '#fef08a',
            stripe: 'rgba(255, 255, 255, 0.03)',
            warning: '#f59e0b',
            warningBg: 'rgba(245, 158, 11, 0.09)',
            danger: '#ef4444',
            dangerBg: 'rgba(239, 68, 68, 0.09)',
            noteAccent: '#a3e635',
            noteBg: 'rgba(163, 230, 53, 0.08)',
            importantAccent: '#c084fc',
            importantBg: 'rgba(168, 85, 247, 0.09)',
        };

    return `
:root {
  --bg-app: ${vars.bgApp};
  --bg-surface: ${vars.bgSurface};
  --bg-card: ${vars.bgCard};
  --bg-code: ${vars.bgCode};
  --bg-code-header: ${vars.bgCodeHeader};
  --text-primary: ${vars.textPrimary};
  --text-secondary: ${vars.textSecondary};
  --text-muted: ${vars.textMuted};
  --border: ${vars.border};
  --border-strong: ${vars.borderStrong};
  --accent: ${vars.accent};
  --accent-hover: ${vars.accentHover};
  --accent-soft: ${vars.accentSoft};
  --highlight-bg: ${vars.highlightBg};
  --highlight-text: ${vars.highlightText};
  --stripe: ${vars.stripe};
  --warning: ${vars.warning};
  --warning-bg: ${vars.warningBg};
  --danger: ${vars.danger};
  --danger-bg: ${vars.dangerBg};
  --note-accent: ${vars.noteAccent};
  --note-bg: ${vars.noteBg};
  --important-accent: ${vars.importantAccent};
  --important-bg: ${vars.importantBg};
}
* { box-sizing: border-box; }
html { font-size: 16px; }
body {
  margin: 0;
  padding: 40px 20px 64px;
  background: var(--bg-app);
  color: var(--text-primary);
  font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  line-height: 1.72;
  -webkit-font-smoothing: antialiased;
}
.zm-page {
  max-width: 820px;
  margin: 0 auto;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 44px 48px;
}
.zm-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding-bottom: 18px;
  margin-bottom: 28px;
  border-bottom: 1px solid var(--border);
  font-size: 0.8rem;
  color: var(--text-muted);
}
.zm-brand {
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--accent);
}
.zm-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.zm-tag {
  font-size: 0.75rem;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  border: 1px solid var(--border);
}
.markdown-body {
  word-wrap: break-word;
  overflow-wrap: break-word;
}
.markdown-body > *:first-child { margin-top: 0; }
.markdown-body > *:last-child { margin-bottom: 0; }
.markdown-body h1,
.markdown-body h2,
.markdown-body h3,
.markdown-body h4,
.markdown-body h5,
.markdown-body h6 {
  color: var(--text-primary);
  font-weight: 700;
  line-height: 1.28;
  letter-spacing: -0.02em;
}
.markdown-body h1 { font-size: 2rem; margin: 1.4em 0 0.6em; padding-bottom: 0.3em; border-bottom: 1px solid var(--border); }
.markdown-body h2 { font-size: 1.5rem; margin: 1.4em 0 0.55em; padding-bottom: 0.25em; border-bottom: 1px solid var(--border); }
.markdown-body h3 { font-size: 1.2rem; margin: 1.25em 0 0.45em; }
.markdown-body h4 { font-size: 1.04rem; margin: 1.15em 0 0.4em; }
.markdown-body h5 { font-size: 0.94rem; margin: 1.1em 0 0.35em; color: var(--text-secondary); }
.markdown-body h6 { font-size: 0.84rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted); }
.markdown-body p { margin: 0 0 1.05em; }
.markdown-body a { color: var(--accent); text-decoration: underline; text-underline-offset: 2px; }
.markdown-body a:hover { color: var(--accent-hover); }
.markdown-body del { color: var(--text-muted); }
.markdown-body mark,
.markdown-body .md-highlight {
  background: var(--highlight-bg);
  color: var(--highlight-text);
  padding: 0.08em 0.3em;
  border-radius: 4px;
}
.markdown-body code {
  font-family: "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.86em;
  background: var(--bg-card);
  border: 1px solid var(--border);
  padding: 0.12em 0.4em;
  border-radius: 5px;
}
.markdown-body pre,
.markdown-body .zm-pre,
.markdown-body .md-code-block {
  margin: 1.25em 0;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg-code);
  overflow-x: auto;
}
.markdown-body pre,
.markdown-body .zm-pre { padding: 14px 16px; }
.markdown-body pre code,
.markdown-body .zm-pre code,
.markdown-body .md-code-block code {
  background: transparent;
  border: none;
  padding: 0;
  font-size: 0.86rem;
  line-height: 1.6;
}
.markdown-body .md-code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 12px;
  background: var(--bg-code-header);
  border-bottom: 1px solid var(--border);
  font-size: 0.72rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-secondary);
}
.markdown-body .md-code-copy-btn,
.markdown-body .md-heading-anchor { display: none; }
.markdown-body blockquote {
  margin: 1.2em 0;
  padding: 12px 16px;
  border-left: 3px solid var(--accent);
  border-radius: 0 8px 8px 0;
  background: var(--accent-soft);
  color: var(--text-secondary);
}
.markdown-body blockquote > *:last-child { margin-bottom: 0; }
.markdown-body .markdown-alert {
  padding: 12px 16px;
  margin: 1.25em 0;
  border-left: 3.5px solid var(--accent);
  border-radius: 0 8px 8px 0;
  background: var(--accent-soft);
}
.markdown-body .markdown-alert-title {
  font-weight: 650;
  font-size: 0.9rem;
  margin-bottom: 6px;
  color: var(--accent);
}
.markdown-body .markdown-alert-note { border-left-color: var(--note-accent); background: var(--note-bg); }
.markdown-body .markdown-alert-note .markdown-alert-title { color: var(--note-accent); }
.markdown-body .markdown-alert-tip { border-left-color: var(--accent); background: var(--accent-soft); }
.markdown-body .markdown-alert-tip .markdown-alert-title { color: var(--accent); }
.markdown-body .markdown-alert-important { border-left-color: var(--important-accent); background: var(--important-bg); }
.markdown-body .markdown-alert-important .markdown-alert-title { color: var(--important-accent); }
.markdown-body .markdown-alert-warning { border-left-color: var(--warning); background: var(--warning-bg); }
.markdown-body .markdown-alert-warning .markdown-alert-title { color: var(--warning); }
.markdown-body .markdown-alert-caution { border-left-color: var(--danger); background: var(--danger-bg); }
.markdown-body .markdown-alert-caution .markdown-alert-title { color: var(--danger); }
.markdown-body ul,
.markdown-body ol { padding-left: 1.6em; margin: 0 0 1.1em; }
.markdown-body li { margin-bottom: 0.35em; }
.markdown-body ul.contains-task-list { list-style: none; padding-left: 0.25em; }
.markdown-body li.task-list-item {
  list-style: none;
  display: flex;
  align-items: flex-start;
  gap: 0.55em;
}
.markdown-body .zm-check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  margin-top: 0.35em;
  border-radius: 4px;
  border: 1.5px solid var(--border-strong);
  font-size: 11px;
  line-height: 1;
  color: transparent;
  flex-shrink: 0;
}
.markdown-body .zm-check.checked {
  background: var(--accent);
  border-color: var(--accent);
  color: #ffffff;
}
.markdown-body .md-table-wrap {
  width: 100%;
  overflow-x: auto;
  margin: 1.3em 0;
  border: 1px solid var(--border);
  border-radius: 10px;
}
.markdown-body table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.92rem;
}
.markdown-body th,
.markdown-body td {
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
  text-align: left;
  vertical-align: top;
}
.markdown-body th {
  font-weight: 600;
  background: var(--bg-card);
  color: var(--text-primary);
}
.markdown-body tbody tr:nth-child(even) { background: var(--stripe); }
.markdown-body tbody tr:last-child td { border-bottom: none; }
.markdown-body hr { border: none; height: 1px; background: var(--border); margin: 2em 0; }
.markdown-body img { max-width: 100%; height: auto; border-radius: 8px; display: block; margin: 1.2em auto; }
.markdown-body .wiki-link {
  color: var(--accent);
  text-decoration: none;
  border-bottom: 1px dashed var(--accent);
  padding: 0 2px;
}
.zm-empty { color: var(--text-muted); font-style: italic; }
@media (max-width: 640px) {
  body { padding: 14px 10px 36px; }
  .zm-page { padding: 24px 18px; border-radius: 10px; }
  .markdown-body h1 { font-size: 1.6rem; }
  .markdown-body h2 { font-size: 1.3rem; }
}
@media print {
  :root {
    --bg-app: #ffffff;
    --bg-surface: #ffffff;
    --bg-card: #f4f4f5;
    --bg-code: #f4f4f5;
    --bg-code-header: #e4e4e7;
    --text-primary: #18181b;
    --text-secondary: #3f3f46;
    --text-muted: #52525b;
    --border: rgba(24, 24, 27, 0.16);
    --border-strong: rgba(24, 24, 27, 0.28);
    --accent: #15803d;
    --accent-soft: #f0fdf4;
    --stripe: #fafafa;
  }
  body { padding: 0; background: #ffffff; }
  .zm-page { max-width: none; border: none; border-radius: 0; padding: 0; }
  .markdown-body pre,
  .markdown-body .md-code-block,
  .markdown-body .markdown-alert,
  .markdown-body blockquote,
  .markdown-body .md-table-wrap { break-inside: avoid; }
  .markdown-body a { text-decoration: none; }
}
`.trim();
}

export function exportNoteAsHtml(note, options = {}) {
    if (!note || typeof note !== 'object') {
        throw new Error('A valid note object is required for HTML export.');
    }

    const theme = options.theme === 'light' ? 'light' : 'dark';
    const rawTitle = typeof note.title === 'string' && note.title.trim() ? note.title.trim() : 'Untitled Note';
    const safeTitle = escapeHtml(rawTitle);
    const filename = `${sanitizeFilename(rawTitle, 'note')}.html`;

    const bodyHtml = typeof options.renderedHtml === 'string' && options.renderedHtml.trim()
        ? sanitizeRenderedHtml(options.renderedHtml)
        : buildFallbackBodyHtml(note.content);

    const updatedLabel = note.updatedAt && !Number.isNaN(Date.parse(note.updatedAt))
        ? new Date(note.updatedAt).toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        })
        : new Date().toLocaleDateString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });

    const tagsHtml = Array.isArray(note.tags) && note.tags.length > 0
        ? `<div class="zm-tags">${note.tags
            .filter((tag) => typeof tag === 'string' && tag.trim())
            .map((tag) => `<span class="zm-tag">#${escapeHtml(tag.trim())}</span>`)
            .join('')}</div>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https: http:; font-src data:;">
<title>${safeTitle}</title>
<style>
${buildStylesheet(theme === 'light')}
</style>
</head>
<body>
<main class="zm-page">
  <header class="zm-meta">
    <div>
      <span class="zm-brand">ZenMark</span>
      <span> &middot; Exported ${escapeHtml(updatedLabel)}</span>
      ${tagsHtml}
    </div>
    <span>${safeTitle}</span>
  </header>
  <article class="markdown-body">
${bodyHtml}
  </article>
</main>
</body>
</html>`;

    if (typeof document !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = filename;
        link.rel = 'noopener';
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => {
            URL.revokeObjectURL(objectUrl);
        }, 1000);
    }

    return { filename, html };
}
