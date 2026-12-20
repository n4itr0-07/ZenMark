const CHECKBOX_LINE_RE = /^(\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+)\[([ xX])\](?:\s+(.*))?$/;

function getFenceInfo(line) {
    const match = line.match(/^(`{3,}|~{3,})/);
    if (!match) return null;
    return { char: match[1][0], length: match[1].length };
}

export function extractTasksFromNote(note, folderName) {
    if (!note || note.deletedAt || note.locked || typeof note.content !== 'string') {
        return [];
    }

    const lines = note.content.split(/\r?\n/);
    const tasks = [];
    let openFence = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trimStart().replace(/^(?:>\s*)+/, '');
        const fence = getFenceInfo(trimmed);

        if (fence) {
            if (!openFence) {
                openFence = fence;
            } else if (
                fence.char === openFence.char &&
                fence.length >= openFence.length &&
                trimmed.slice(fence.length).trim() === ''
            ) {
                openFence = null;
            }
            continue;
        }

        if (openFence) continue;

        const match = line.match(CHECKBOX_LINE_RE);
        if (!match) continue;

        const text = (match[3] || '').trim();
        if (!text) continue;

        tasks.push({
            id: `${note.id}:${i}`,
            noteId: note.id,
            noteTitle: (note.title && note.title.trim()) || 'Untitled Note',
            folderId: note.folderId || null,
            folderName: folderName || 'Unfiled',
            tags: Array.isArray(note.tags)
                ? note.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim())
                : [],
            lineIndex: i,
            source: line,
            ...parseTaskText(text),
            done: match[2].toLowerCase() === 'x',
        });
    }

    return tasks;
}

export function toggleTaskLine(content, lineIndex, nextDone) {
    if (typeof content !== 'string') return null;
    const segments = content.split(/(\r?\n)/);
    const segmentIndex = lineIndex * 2;
    const line = segments[segmentIndex];
    if (typeof line !== 'string') return null;

    const match = line.match(CHECKBOX_LINE_RE);
    if (!match) return null;

    const mark = nextDone ? 'x' : ' ';
    const offset = match[1].length + 1;
    segments[segmentIndex] = line.slice(0, offset) + mark + line.slice(offset + 1);
    return segments.join('');
}

export function validDueDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const date = new Date(value + 'T12:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Only interpret trailing markers. Keep dates in prose and code untouched.
export function parseTaskText(value) {
    let text = value.trim();
    let due = '';
    let high = false;
    for (let i = 0; i < 2; i++) {
        const match = text.match(/\s+@(high|due\((\d{4}-\d{2}-\d{2})\))$/);
        if (!match) break;
        if (match[1] === 'high' && !high) high = true;
        else if (!due && validDueDate(match[2])) due = match[2];
        else break;
        text = text.slice(0, match.index);
    }
    return { text, due, high };
}

export function taskText({ text, due, high }) {
    return text.trim() + (validDueDate(due) ? ' @due(' + due + ')' : '') + (high ? ' @high' : '');
}

export function changeTask(content, task, details) {
    if (!details.text.trim() || /[\r\n]/.test(details.text)) return null;
    const parts = content.split(/(\r?\n)/);
    const index = task.lineIndex * 2;
    const line = parts[index];
    const match = line?.match(CHECKBOX_LINE_RE);
    if (!match || line !== task.source || !match[3]) return null;
    const start = line.length - match[3].length;
    parts[index] = line.slice(0, start) + taskText(details) + line.slice(line.trimEnd().length);
    return parts.join('');
}

export function appendTask(note, details) {
    if (!note || note.deletedAt || note.locked || typeof note.content !== 'string' ||
        !details.text.trim() || /[\r\n]/.test(details.text)) return null;
    const newline = note.content.includes('\r\n') ? '\r\n' : '\n';
    const separator = !note.content || note.content.endsWith('\n') ? '' : newline;
    const content = note.content + separator + '- [ ] ' + taskText(details);
    // A trailing unclosed code block would swallow the new checkbox.
    const last = extractTasksFromNote({ ...note, content }).at(-1);
    return last?.lineIndex === content.split('\n').length - 1 ? content : null;
}

export function compareTasks(a, b) {
    return Number(a.done) - Number(b.done) ||
        (a.due || 'z').localeCompare(b.due || 'z') || Number(b.high) - Number(a.high);
}

export function taskMatches(task, filter, today) {
    switch (filter) {
        case 'today': return !task.done && task.due === today;
        case 'late': return !task.done && !!task.due && task.due < today;
        case 'upcoming': return !task.done && task.due > today;
        case 'high': return !task.done && task.high;
        default: return true;
    }
}
