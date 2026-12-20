import { parseTaskText } from './tasks.js';

const normalizeHeadingText = (value) => (
    (value || '')
        .replace(/^🔒\s*/, '')
        .replace(/[*_~`]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
);

export const getCleanNotePreview = ({ content, title, locked }, maxLength = 0) => {
    if (locked) return 'Locked note';
    if (!content) return 'Empty note';

    const normalizedTitle = normalizeHeadingText(title);
    const rawLines = content
        .replace(/data:image\/[^)\s]+/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .split('\n');

    const cleanedLines = [];
    let inFence = false;
    let fenceChar = '';
    let checkedFirstH1 = false;

    for (const rawLine of rawLines) {
        const trimmed = rawLine.trim();

        const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!inFence) {
                inFence = true;
                fenceChar = marker;
            } else if (marker === fenceChar) {
                inFence = false;
                fenceChar = '';
            }
            continue;
        }
        if (inFence || !trimmed) continue;

        if (/^[-*_]{3,}$/.test(trimmed)) continue;

        if (
            /^\|.*\|$/.test(trimmed) ||
            /^\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed)
        ) {
            continue;
        }

        let line = trimmed.replace(/^(?:>\s*)+/, '');

        if (/^\[![A-Z]+\]\s*$/i.test(line)) continue;
        line = line.replace(/^\[![A-Z]+\]\s*/i, '');

        const h1Match = line.match(/^#\s+(.+)$/);
        if (h1Match) {
            const h1Text = h1Match[1].replace(/\s+#+\s*$/, '').trim();
            if (!checkedFirstH1) {
                checkedFirstH1 = true;
                if (normalizedTitle && normalizeHeadingText(h1Text) === normalizedTitle) {
                    continue;
                }
            }
            line = h1Text;
        } else {
            line = line.replace(/^#{1,6}\s+(.+?)(?:\s+#+)?$/, '$1');
        }

        const taskLine = line.match(/^(?:[-*+]|\d+\.)\s+\[[ xX]\]\s+(.+)/);
        if (taskLine) line = parseTaskText(taskLine[1]).text;
        line = line.replace(/^(?:[-*+]|\d+\.)\s+/, '');

        line = line
            .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
            .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
            .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
            .replace(/\[\[([^\]]+)\]\]/g, '$1')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/[*_~]+/g, '')
            .replace(/\s+/g, ' ')
            .trim();

        if (line) {
            cleanedLines.push(line);
            if (cleanedLines.length >= 2) break;
        }
    }

    const result = cleanedLines.slice(0, 2).join(' ').trim();
    if (!result) return 'Empty note';
    if (maxLength > 0 && result.length > maxLength) {
        return `${result.slice(0, maxLength).trimEnd()}...`;
    }
    return result;
};
