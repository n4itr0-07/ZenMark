import test from 'node:test';
import assert from 'node:assert/strict';
import { backupNotes, createNoteWriter } from '../src/lib/notePersistence.js';
import { decryptContent } from '../src/lib/crypto.js';
import { extractTasksFromNote, toggleTaskLine } from '../src/lib/tasks.js';

test('a JSON backup preserves locked bodies and trash while a note is open', async () => {
    const password = 'temporary-test-password';
    const open = { id: 'a', locked: true, title: 'Review', content: 'Private task' };
    const trash = { id: 'b', deletedAt: '2026-12-20', content: 'Old note' };
    const data = await backupNotes([open, trash], { a: password });
    const json = JSON.stringify(data);
    assert.ok(!json.includes(open.content));
    assert.ok(!json.includes(password));
    const [restored, deleted] = JSON.parse(json);
    assert.equal(restored.locked, true);
    assert.equal(deleted.deletedAt, trash.deletedAt);
    assert.equal(await decryptContent(restored.content, password), open.content);
    const [closed] = await backupNotes([restored], {});
    assert.equal(closed.content, restored.content);
});

test('writes preserve order for each note and allow other notes to save independently', async () => {
    const events = [];
    let resume;
    const wait = new Promise(resolve => { resume = resolve; });
    const write = createNoteWriter(async note => {
        if (note.content === 'first') await wait;
        events.push(note.content);
    });
    const first = write({ id: 'a', content: 'first' });
    const second = write({ id: 'a', content: 'second' });
    await write({ id: 'b', content: 'other' });
    assert.deepEqual(events, ['other']);
    resume();
    await write.drain();
    await Promise.all([first, second]);
    assert.deepEqual(events, ['other', 'first', 'second']);
});

test('a failed save does not block retrying the note', async () => {
    const write = createNoteWriter(note => {
        if (!note.content) throw new Error('write failed');
        return note;
    });
    const failure = write({ id: 'a', content: '' });
    const retry = write({ id: 'a', content: 'retry' });
    await assert.rejects(failure, /write failed/);
    assert.equal((await retry).content, 'retry');
});

test('source lines keep quoted examples separate from interactive tasks', () => {
    const lines = ['> ~~~md', '> - [ ] Example', '> ~~~', '', '> 1) [ ] Actual task'];
    const content = lines.join('\r\n');
    const tasks = extractTasksFromNote({ id: 'a', content });
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].lineIndex, 4);
    assert.equal(toggleTaskLine(content, 4, true), content.replace('[ ] Actual', '[x] Actual'));
});
