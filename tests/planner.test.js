import test from 'node:test';
import assert from 'node:assert/strict';
import { appendTask, changeTask, compareTasks, extractTasksFromNote, parseTaskText, taskMatches, toggleTaskLine } from '../src/lib/tasks.js';
import { captureContent } from '../src/lib/workspace.js';
import { noteMatcher } from '../src/lib/search.js';
import { clockLabel, newClock, readClock, toggleClock } from '../src/lib/timer.js';

const today = '2026-12-20';
const details = { text: 'Read', due: today, high: true };
const note = { id: 'a', title: 'Science', tags: ['Study'], pinned: true,
    content: '## Biology\r\n  2. [ ]   Read @due(2026-12-19) @high  \r\n- [x] Write' };

test('task markers only affect valid dates and priorities at the end', () => {
    assert.deepEqual(parseTaskText('Read @high @due(2026-12-20)'), details);
    assert.equal(parseTaskText('Read @due(2025-02-29)').due, '');
    assert.equal(parseTaskText('Read @due(2024-02-29)').due, '2024-02-29');
    assert.equal(parseTaskText('Read @high today').high, false);
    assert.equal(parseTaskText('Tie `@due(2026-12-20)`').due, '');
});

test('capture defaults apply per item and respect inline due dates', () => {
    const text = captureContent('Read\n- [x] Write @due(2027-01-02)', true, details);
    assert.equal(text, '- [ ] Read @due(2026-12-20) @high\n- [x] Write @due(2027-01-02) @high');
});

test('editing preserves formatting, rejects stale changes and toggles independently', () => {
    const [task] = extractTasksFromNote(note);
    const updated = changeTask(note.content, task, { text: 'Read more', due: '', high: false });
    assert.equal(updated, '## Biology\r\n  2. [ ]   Read more  \r\n- [x] Write');
    assert.equal(changeTask(updated, task, details), null);
    assert.equal(changeTask(note.content, task, { text: 'two\nlines' }), null);
    assert.equal(toggleTaskLine(note.content, 1, true), note.content.replace('[ ]', '[x]'));
});

test('append respects CRLF and rejects inaccessible or unfinished notes', () => {
    assert.equal(appendTask(note, details), note.content + '\r\n- [ ] Read @due(2026-12-20) @high');
    for (const changes of [{ locked: true }, { deletedAt: today }, { content: '~~~md\n' }]) {
        assert.equal(appendTask({ ...note, ...changes }, details), null);
    }
});

test('earliest deadlines come first, with priority breaking ties and done tasks last', () => {
    const input = [{}, { due: today }, { due: today, high: true }, { due: '2020-01-01', done: true }, { due: '2024-01-01' }];
    const sorted = input.map(task => ({ high: false, done: false, ...task })).sort(compareTasks);
    assert.ok(taskMatches(sorted[0], 'late', today));
    assert.ok(taskMatches(sorted[1], 'high', today));
    assert.ok(taskMatches(sorted[2], 'today', today));
    assert.equal(taskMatches(sorted[3], 'late', today), false);
    assert.equal(taskMatches(sorted[4], 'late', today), false);
});

test('search combines exact tags, phrases and metadata without reading locked text', () => {
    const match = query => noteMatcher(query, today);
    assert.ok(match('tag:study title:science is:pinned "read @due" has:tasks is:overdue')(note));
    assert.ok(!match('tag:stud')(note));
    assert.ok(!match('is:overdue')({ ...note, content: '- [x] Book @due(2026-12-15)' }));
    assert.ok(!match('read')({ ...note, locked: true }));
    assert.ok(match('is:locked science')({ ...note, locked: true }));
    assert.ok(!match('science')({ ...note, deletedAt: today }));
    assert.ok(match('after:2025-01-01 before:2027-01-01')({ ...note, updatedAt: '2026-03-02' }));
});

test('timer catches up after sleep, pauses, resumes, finishes, and restarts', () => {
    const started = toggleClock(newClock(5), 1000);
    assert.equal(clockLabel(readClock(started, 61000).remaining), '04:00');
    const paused = toggleClock(started, 121000);
    assert.equal(readClock(paused, 500000).remaining, 180);
    const resumed = toggleClock(paused, 500000);
    const finished = readClock(resumed, 700000);
    assert.equal(finished.deadline, null);
    assert.equal(finished.remaining, 0);
    assert.equal(toggleClock(finished, 710000).remaining, 300);
    assert.deepEqual(readClock({ minutes: -1 }, 0), newClock());
});
