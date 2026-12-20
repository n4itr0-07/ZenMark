import { extractTasksFromNote, taskMatches, validDueDate } from './tasks.js';
import { localDay } from './workspace.js';

export const SEARCH_FILTERS = [
    ['is:pinned', 'Pinned'],
    ['has:tasks', 'Open tasks'],
    ['is:overdue', 'Overdue'],
    ['is:locked', 'Locked'],
    ['tag:daily', 'Daily'],
];

export function noteMatcher(query, today = localDay(new Date())) {
    const tokens = query.trim().toLowerCase().match(/(?:[^"\s]+|"[^"]*")+/g) || [];
    const filters = tokens.map(token => token.replaceAll('"', '')).filter(Boolean);
    return note => {
        if (!note || note.deletedAt) return false;
        if (!filters.length) return true;
        const title = (note.title || '').toLowerCase();
        const tags = Array.isArray(note.tags) ? note.tags.map(t => String(t).toLowerCase()) : [];
        let tasks;
        let content;
        return filters.every(token => {
            const value = token.slice(token.indexOf(':') + 1);
            if (token === 'is:pinned') return !!note.pinned;
            if (token === 'is:locked') return !!note.locked;
            if (token === 'has:tasks' || token === 'is:overdue') {
                tasks ??= extractTasksFromNote(note);
                return tasks.some(task => token === 'has:tasks' ? !task.done : taskMatches(task, 'late', today));
            }
            if (value && token.startsWith('tag:')) return tags.includes(value);
            if (value && token.startsWith('title:')) return title.includes(value);
            if ((token.startsWith('before:') || token.startsWith('after:')) && validDueDate(value)) {
                const date = new Date(note.updatedAt);
                if (!Number.isFinite(date.getTime())) return false;
                return token.startsWith('before:') ? localDay(date) < value : localDay(date) > value;
            }
            if (title.includes(token) || tags.some(tag => tag.includes(token))) return true;
            if (note.locked) return false;
            content ??= (note.content || '').toLowerCase();
            return content.includes(token);
        });
    };
}
