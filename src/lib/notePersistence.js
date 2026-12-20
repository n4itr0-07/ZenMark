import { encryptContent } from './crypto.js';

// Only a session-unlocked note has plaintext in memory and a saved password.
export async function storedNote(note, passwords) {
    if (!note.locked || !Object.hasOwn(passwords, note.id)) return note;
    const content = await encryptContent(note.content, passwords[note.id]);
    return { ...note, content };
}

export async function backupNotes(notes, passwords) {
    const result = [];
    for (const note of notes) {
        const { id, title, content, format, pinned, tags, folderId, createdAt, updatedAt,
            locked, lockedTitle, deletedAt } = await storedNote(note, passwords);
        result.push({
            id, title, content, format, pinned, tags: tags || [], folderId: folderId || null,
            createdAt, updatedAt, locked, lockedTitle, deletedAt,
        });
    }
    return result;
}

// A slow encrypted save must finish before a newer edit to the same note.
export function createNoteWriter(write) {
    const writing = new Map();
    const enqueue = (note, passwords = {}) => {
        const save = async () => write(await storedNote(note, passwords));
        const previous = writing.get(note.id);
        const current = previous ? previous.then(save, save) : save();
        writing.set(note.id, current);
        const cleanup = () => {
            if (writing.get(note.id) === current) writing.delete(note.id);
        };
        current.then(cleanup, cleanup);
        return current;
    };
    enqueue.drain = () => Promise.all(writing.values());
    return enqueue;
}
