import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDays, captureContent, localDay } from '../src/lib/workspace.js';
import { getCleanNotePreview } from '../src/lib/notePreview.js';
import { extractTasksFromNote, toggleTaskLine } from '../src/lib/tasks.js';

test('daily notes use the local date even near midnight', () => {
    assert.equal(localDay(new Date(2026, 0, 2, 0, 1)), '2026-01-02');
    assert.equal(localDay(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('calendar covers whole Monday to Sunday weeks with no duplicate days', () => {
    for (let month = 0; month < 12; month++) {
        const days = calendarDays(new Date(2024, month, 15));
        const current = days.filter(day => day.getMonth() === month);
        assert.equal(current.length, new Date(2024, month + 1, 0).getDate());
        assert.equal(days[0].getDay(), 1);
        assert.equal(days.at(-1).getDay(), 0);
        assert.equal(new Set(days.map(localDay)).size, days.length);
        assert.equal(days.length % 7, 0);
    }
    assert.equal(localDay(calendarDays(new Date(2024, 11, 31)).at(-1)), '2025-01-05');
});

test('quick capture retains raw Markdown and skips blank submissions', () => {
    const original = '    indented code\n\n**Strong**  \nnext line';
    assert.equal(captureContent(original, false), original);
    assert.equal(captureContent('  \r\n', true), '');
    assert.equal(captureContent('  \r\n', false), '');
});

test('one task per line preserves existing checked and unchecked markers', () => {
    const content = captureContent('Plan\r\n\n- Read\n2. [x] Write\n* [ ] Revise\n[X] Print', true);
    const tasks = extractTasksFromNote({ id: 'a', content });
    assert.deepEqual(tasks.map(t => t.text), ['Plan', 'Read', 'Write', 'Revise', 'Print']);
    assert.deepEqual(tasks.map(t => t.done), [false, false, true, false, true]);
});

test('all task views skip fenced examples and excluded notes', () => {
    const content = ['~~~md', '- [ ] example', '~~~', '````', '```', '- [x] hidden', '````', '  1. [ ] Work'].join('\n');
    const note = { id: 'a', content };
    const tasks = extractTasksFromNote(note);
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].lineIndex, 7);
    assert.equal(tasks[0].text, 'Work');
    assert.deepEqual(extractTasksFromNote({ ...note, locked: true }), []);
    assert.deepEqual(extractTasksFromNote({ ...note, deletedAt: '2026-06-01' }), []);
});

test('checking a task only edits its marker and preserves line endings and spaces', () => {
    const content = '# A\r\n  1. [ ]   test  \r\n- [ ] test\n';
    const edited = toggleTaskLine(content, 1, true);
    assert.equal(edited, '# A\r\n  1. [x]   test  \r\n- [ ] test\n');
    assert.equal(toggleTaskLine(edited, 1, false), content);
    assert.equal(toggleTaskLine(content, 0, true), null);
    assert.equal(toggleTaskLine(content, 10, true), null);
});

test('the shared preview omits the title and never displays locked content', () => {
    const note = { title: 'Review', content: '# Review\n- [ ] Read **chapter one**' };
    assert.equal(getCleanNotePreview(note), 'Read chapter one');
    assert.equal(getCleanNotePreview({ ...note, locked: true }), 'Locked note');
});
