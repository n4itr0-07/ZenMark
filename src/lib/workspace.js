import { parseTaskText, taskText } from './tasks.js';

// Daily note titles follow the device's calendar, including around UTC midnight.
export function localDay(date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map(value => String(value).padStart(2, '0')).join('-');
}

export function calendarDays(month) {
    const year = month.getFullYear();
    const index = month.getMonth();
    const first = new Date(year, index, 1, 12);
    const offset = (first.getDay() + 6) % 7;
    const count = new Date(year, index + 1, 0).getDate();
    return Array.from({ length: Math.ceil((offset + count) / 7) * 7 },
        (_, i) => new Date(year, index, 1 - offset + i, 12));
}

export function captureContent(text, checklist, defaults = {}) {
    if (!text.trim()) return '';
    if (!checklist) return text;
    return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
        const item = line.replace(/^(?:[-*+]|\d+\.)\s+/, '');
        const marker = item.match(/^\[[ xX]\]\s+/)?.[0] || '';
        const parsed = parseTaskText(item.slice(marker.length));
        const due = parsed.due || defaults.due;
        const high = parsed.high || defaults.high;
        return '- ' + (marker || '[ ] ') + taskText({ text: parsed.text, due, high });
    }).join('\n');
}
