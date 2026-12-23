import { openDB } from 'idb';

export const DB_NAME = 'zenmark-db';
export const DB_VERSION = 5;
const STORE_NAME = 'notes';
export const IMAGES_STORE = 'images';

let dbPromise = null;
let persistRequested = false;

const requestPersistentStorage = () => {
    if (persistRequested) return;
    persistRequested = true;

    if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
        return;
    }

    Promise.resolve()
        .then(async () => {
            const alreadyPersisted = navigator.storage.persisted
                ? await navigator.storage.persisted()
                : false;
            if (!alreadyPersisted) {
                await navigator.storage.persist();
            }
        })
        .catch(() => {
            // Storage persistence is best-effort and may be denied in private mode
        });
};

export const openZenMarkDB = async () => {
    if (!dbPromise) {
        dbPromise = openDB(DB_NAME, DB_VERSION, {
            upgrade(db, oldVersion, newVersion, transaction) {
                void oldVersion;
                void newVersion;

                if (!db.objectStoreNames.contains(STORE_NAME)) {
                    const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                    store.createIndex('updatedAt', 'updatedAt');
                    store.createIndex('tags', 'tags', { multiEntry: true });
                } else {
                    const store = transaction.objectStore(STORE_NAME);
                    if (!store.indexNames.contains('tags')) {
                        store.createIndex('tags', 'tags', { multiEntry: true });
                    }
                }

                if (!db.objectStoreNames.contains('folders')) {
                    db.createObjectStore('folders', { keyPath: 'id' });
                }

                if (!db.objectStoreNames.contains('history')) {
                    const historyStore = db.createObjectStore('history', { keyPath: 'id' });
                    historyStore.createIndex('noteId', 'noteId');
                }

                if (!db.objectStoreNames.contains(IMAGES_STORE)) {
                    db.createObjectStore(IMAGES_STORE, { keyPath: 'id' });
                }
            },
            blocking() {
                if (dbPromise) {
                    dbPromise.then((db) => db.close()).catch(() => {});
                    dbPromise = null;
                }
            },
            terminated() {
                dbPromise = null;
            },
        })
            .then((db) => {
                requestPersistentStorage();
                return db;
            })
            .catch((err) => {
                dbPromise = null;
                throw err;
            });
    }

    return dbPromise;
};

export const initDB = async () => openZenMarkDB();

export const getAllNotes = async () => {
    const db = await initDB();
    return db.getAllFromIndex(STORE_NAME, 'updatedAt');
};

export const getNote = async (id) => {
    const db = await initDB();
    return db.get(STORE_NAME, id);
};

export const saveNote = async (note) => {
    const db = await initDB();
    const now = new Date().toISOString();
    const noteToSave = {
        ...note,
        updatedAt: now,
        createdAt: note.createdAt || now,
    };
    await db.put(STORE_NAME, noteToSave);
    
    if (!noteToSave.locked && !noteToSave.deletedAt && noteToSave.content) {
        saveHistorySnapshot(noteToSave.id, noteToSave.title, noteToSave.content).catch(console.error);
    }
    
    return noteToSave;
};

export const deleteNote = async (id) => {
    const db = await initDB();
    await db.delete(STORE_NAME, id);
    await deleteNoteHistory(id);
};

const generateUUID = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        var r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
};

export const noteTemplates = {
    blank: {
        name: 'Blank Note',
        content: '# Untitled Note\n\nStart writing here...'
    },
    meeting: {
        name: 'Meeting Notes',
        content: `# Meeting Notes

> **Date:** ${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}  
> **Time:**  
> **Location:** 

## Attendees
- [ ] Attendee 1
- [ ] Attendee 2

---

## Agenda
1. 
2. 
3. 

## Discussion Summary


## Action Items
| Task | Owner | Due Date |
|------|-------|----------|
|  |  |  |

## Next Meeting
- **Date:** 
- **Topics to follow up:** 
`
    },
    todo: {
        name: 'To-Do List',
        content: `# To-Do List

> Created: ${new Date().toLocaleDateString()}

## High Priority
- [ ] High priority task
- [ ] Follow up task

## Medium Priority
- [ ] Medium priority task
- [ ] Review notes

## Low Priority
- [ ] Low priority task

---

## In Progress
- [ ] Active task

## Completed
- [x] Example completed task

---
*Tip: Use \`- [ ]\` for unchecked and \`- [x]\` for checked items*
`
    },
    journal: {
        name: 'Daily Journal',
        content: `# Daily Journal

> **${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}**

## Morning Intentions
*What do I want to accomplish today?*
- 

## Notes & Thoughts


## Key Accomplishments
- 

## What I Learned


## Reflection
*How was today overall? What could be improved?*

`
    },
    project: {
        name: 'Project Doc',
        content: `# Project: [Name]

## Overview
Brief description of what this project is about.

## Goals & Objectives
- [ ] Primary goal
- [ ] Secondary goal

## Status
| Phase | Status | Progress |
|-------|--------|----------|
| Planning | Done | 100% |
| Design | In Progress | 50% |
| Development | Pending | 0% |
| Testing | Pending | 0% |
| Launch | Pending | 0% |

## Timeline
- **Start Date:** 
- **Target Completion:** 

## Team
| Name | Role |
|------|------|
|  | Project Lead |
|  | Developer |

## Requirements
### Must Have
- 

### Nice to Have
- 

## Resources & Links
- 

## Notes
- 
`
    },
    study: {
        name: 'Study Notes',
        content: `# Study Notes

## Key ideas
-

## Questions
- [ ] What can I explain from memory?
- [ ] What needs another look?

## Flashcards
Write one \`Question :: Answer\` per line below.

## Examples

## Summary

## Further reading
-
`
    },
    code: {
        name: 'Code Snippet',
        content: `# Code Snippet

> **Language:** JavaScript  
> **Category:** Utility

## Description
What does this code do?

## Code

\`\`\`javascript
// Your code here
function example() {
  return "Hello, World!";
}
\`\`\`

## Usage

\`\`\`javascript
// How to use this code
const result = example();
console.log(result);
\`\`\`

## Parameters
| Name | Type | Description |
|------|------|-------------|
| param1 | string | Description |

## Returns
- \`string\` - Description of return value

## Notes
- Important considerations
- Edge cases to be aware of
`
    }
};

export const getAllTags = async () => {
    const notes = await getAllNotes();
    const tagSet = new Set();
    notes.forEach(note => {
        if (Array.isArray(note.tags)) {
            note.tags.forEach(tag => tagSet.add(tag));
        }
    });
    return [...tagSet].sort();
};

export const createNewNote = async (format = 'markdown', template = 'blank', { title, content, folderId, tags = [] } = {}) => {
    const id = generateUUID();
    const templateData = noteTemplates[template] || noteTemplates.blank;
    const defaultContent = format === 'markdown'
        ? (templateData.content || '# Untitled Note\n\nStart typing here...')
        : 'Untitled Note\n\nStart typing here...';
    const defaultTitle = template !== 'blank' ? templateData.name : 'Untitled Note';
    const note = {
        id,
        title: title || defaultTitle,
        content: content ?? defaultContent,
        format,
        tags,
        ...(folderId ? { folderId } : {}),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };
    return saveNote(note);
};

export const getAllFolders = async () => {
    const db = await initDB();
    return db.getAll('folders');
};

export const saveFolder = async (folder) => {
    const db = await initDB();
    const now = new Date().toISOString();
    const folderToSave = {
        ...folder,
        updatedAt: now,
        createdAt: folder.createdAt || now,
    };
    await db.put('folders', folderToSave);
    return folderToSave;
};

export const createNewFolder = async (name = 'New Folder', parentId = null) => {
    const id = generateUUID();
    const folder = {
        id,
        name,
        parentId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };
    await saveFolder(folder);
    return folder;
};

export const deleteFolderRecursive = async (folderId) => {
    const db = await initDB();
    const tx = db.transaction(['folders', 'notes'], 'readwrite');
    const folderStore = tx.objectStore('folders');
    const noteStore = tx.objectStore('notes');

    const allFolders = await folderStore.getAll();
    const allNotes = await noteStore.getAll();

    const foldersToDelete = new Set([folderId]);

    let foundNew = true;
    while (foundNew) {
        foundNew = false;
        allFolders.forEach(f => {
            if (f.parentId && foldersToDelete.has(f.parentId) && !foldersToDelete.has(f.id)) {
                foldersToDelete.add(f.id);
                foundNew = true;
            }
        });
    }

    for (const id of foldersToDelete) {
        await folderStore.delete(id);
    }

    for (const note of allNotes) {
        if (note.folderId && foldersToDelete.has(note.folderId)) {
            await noteStore.delete(note.id);
        }
    }

    await tx.done;
    return Array.from(foldersToDelete);
};

export const getNoteHistory = async (noteId) => {
    const db = await initDB();
    const tx = db.transaction('history', 'readonly');
    const store = tx.objectStore('history');
    const index = store.index('noteId');
    const snapshots = await index.getAll(noteId);
    snapshots.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return snapshots;
};

export const saveHistorySnapshot = async (noteId, title, content) => {
    if (!noteId || !content) return;
    const db = await initDB();
    const tx = db.transaction('history', 'readwrite');
    const store = tx.objectStore('history');
    const index = store.index('noteId');
    const snapshots = await index.getAll(noteId);
    
    snapshots.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    const latest = snapshots[0];
    const now = new Date();
    const fiveMinsMs = 5 * 60 * 1000;
    
    if (!latest || (now - new Date(latest.timestamp) > fiveMinsMs && latest.content !== content)) {
        const snapshot = {
            id: generateUUID(),
            noteId,
            title,
            content,
            timestamp: now.toISOString()
        };
        await store.put(snapshot);
    }
    await tx.done;
};

export const deleteNoteHistory = async (noteId) => {
    const db = await initDB();
    const tx = db.transaction('history', 'readwrite');
    const store = tx.objectStore('history');
    const index = store.index('noteId');
    const snapshots = await index.getAll(noteId);
    
    for (const snapshot of snapshots) {
        await store.delete(snapshot.id);
    }
    await tx.done;
};

