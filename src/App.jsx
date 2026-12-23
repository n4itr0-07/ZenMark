import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';
import Sidebar from './components/Sidebar';
import AboutPage from './components/AboutPage';
import WelcomeScreen from './components/WelcomeScreen';
import Flashcards from './components/Flashcards';
import GraphView from './components/GraphView';
import TasksView from './components/TasksView';
import ShareModal from './components/ShareModal';
import ShortcutsModal from './components/ShortcutsModal';
import LockModal from './components/LockModal';
import CommandPalette from './components/CommandPalette';
import { initDB, getAllNotes, getNote, createNewNote, saveNote as dbSaveNote, deleteNote, getAllFolders, saveFolder, createNewFolder, deleteFolderRecursive } from './lib/storage';
import { getAllImages, restoreImages, hydrateImagesForExport } from './lib/images';
import { parseRoute, buildNotePath, navigateTo, VALID_VIEW_MODES } from './lib/router';
import { encryptContent, decryptContent } from './lib/crypto';
import { backupNotes, createNoteWriter } from './lib/notePersistence';
import { localDay } from './lib/workspace';
import { readAppearance, saveAppearance } from './lib/appearance';
import { appendTask, changeTask, parseTaskText, taskText, toggleTaskLine } from './lib/tasks';
import Modal from './components/Modal';

const Editor = React.lazy(() => import('./components/Editor'));
const SharedNoteViewer = React.lazy(() => import('./components/SharedNoteViewer'));

function LoadingNote() {
  return <div className="loading-note" role="status">Opening note…</div>;
}

function App() {
  const [initialRoute] = useState(() => parseRoute());
  const [notes, setNotes] = useState([]);
  const [folders, setFolders] = useState([]);
  const [activeNoteId, setActiveNoteId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = parseInt(localStorage.getItem('zenmark-sidebar-width'), 10);
    return saved && saved >= 236 ? saved : 268;
  });
  const [isResizing, setIsResizing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showAbout, setShowAbout] = useState(() => initialRoute.page === 'about');
  const [showGraph, setShowGraph] = useState(() => initialRoute.page === 'graph');
  const [showTasks, setShowTasks] = useState(() => initialRoute.page === 'tasks');
  const [studying, setStudying] = useState(false);
  const [appearance, setAppearance] = useState(readAppearance);
  useEffect(() => {
    document.documentElement.dataset.motion = appearance.motion ? 'on' : 'off';
  }, [appearance.motion]);
  const [saveStates, setSaveStates] = useState({});
  const [captureDraft, setCaptureDraft] = useState({ text: '', checklist: false });
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [viewMode, setViewMode] = useState(() => (
    initialRoute.viewMode || (window.innerWidth <= 768 ? 'edit' : 'split')
  ));
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('zenmark-theme');
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  });
  const pendingSaves = useRef(new Map());
  const creatingDaily = useRef(false);
  const editorRef = useRef(null);
  const notesRef = useRef(notes);
  const foldersRef = useRef(folders);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  useEffect(() => {
    foldersRef.current = folders;
  }, [folders]);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState(null);

  const [isDeleteFolderModalOpen, setIsDeleteFolderModalOpen] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState(null);

  const [viewingSharedNote, setViewingSharedNote] = useState(() => initialRoute.page === 'share');
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  const [selectedTag, setSelectedTag] = useState(null);

  const [isLockModalOpen, setIsLockModalOpen] = useState(false);
  const [lockMode, setLockMode] = useState('lock');
  const [unlockedNotes, setUnlockedNotes] = useState({});

  const cancelPendingSave = useCallback((id) => {
    clearTimeout(pendingSaves.current.get(id)?.timer);
    pendingSaves.current.delete(id);
  }, []);

  const [writeNote] = useState(() => createNoteWriter(dbSaveNote));
  const saveNote = useCallback((note, passwords = unlockedNotes) => {
    cancelPendingSave(note.id);
    return writeNote(note, passwords);
  }, [unlockedNotes, cancelPendingSave, writeNote]);

  const [importSummary, setImportSummary] = useState(null);
  const [importStrategy, setImportStrategy] = useState('overwrite');
  const [toast, setToast] = useState(null);
  const toastTimeoutRef = useRef(null);

  const showToast = useCallback((message, type = 'info') => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setToast({ message, type });
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  // Handle window resize for mobile detection
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      // Auto-close mobile sidebar when switching to desktop
      if (!mobile) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!isMobile) return;
    let startX = 0, startY = 0;
    const onTouchStart = (e) => {
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    };
    const onTouchEnd = (e) => {
      const deltaX = e.changedTouches[0].clientX - startX;
      const deltaY = e.changedTouches[0].clientY - startY;
      if (Math.abs(deltaX) < 60 || Math.abs(deltaY) > Math.abs(deltaX)) return;
      if (deltaX > 0 && startX < 30) {
        setSidebarOpen(true);
      } else if (deltaX < 0 && sidebarOpen) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [isMobile, sidebarOpen]);

  const handleMouseDown = useCallback((e) => {
    e.preventDefault();
    setIsResizing(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const handleMouseMove = (moveEvent) => {
      const newWidth = Math.max(236, Math.min(450, moveEvent.clientX));
      setSidebarWidth(newWidth);
      localStorage.setItem('zenmark-sidebar-width', newWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('zenmark-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'light' ? '#efede8' : '#0b0b0c');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Load notes and folders on mount and resolve initial URL route
  useEffect(() => {
    let cancelled = false;
    const loadData = async () => {
      try {
        await initDB();
        const savedNotes = await getAllNotes();
        const savedFolders = await getAllFolders();

        // Auto-purge trash notes older than 30 days
        const now = new Date();
        const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
        const notesToKeep = [];
        for (const note of savedNotes) {
          if (note.deletedAt) {
            const deletedDate = new Date(note.deletedAt);
            if (now - deletedDate > thirtyDaysMs) {
              await deleteNote(note.id);
              continue;
            }
          }
          notesToKeep.push(note);
        }

        notesToKeep.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        if (cancelled) return;

        setNotes(notesToKeep);
        notesRef.current = notesToKeep;
        setFolders(savedFolders);

        const route = parseRoute();
        if (route.page === 'share') {
          setViewingSharedNote(true);
          setShowAbout(false);
          setShowGraph(false);
          setShowTasks(false);
          setActiveNoteId(null);
        } else if (route.page === 'about') {
          setViewingSharedNote(false);
          setShowAbout(true);
          setShowGraph(false);
          setShowTasks(false);
          setActiveNoteId(null);
        } else if (route.page === 'graph') {
          setViewingSharedNote(false);
          setShowAbout(false);
          setShowGraph(true);
          setShowTasks(false);
          setActiveNoteId(null);
        } else if (route.page === 'tasks') {
          setViewingSharedNote(false);
          setShowAbout(false);
          setShowGraph(false);
          setShowTasks(true);
          setActiveNoteId(null);
        } else if (route.page === 'note') {
          const matchedNote = notesToKeep.find(n => n.id === route.noteId && !n.deletedAt);
          setViewingSharedNote(false);
          setShowAbout(false);
          setShowGraph(false);
          setShowTasks(false);
          if (matchedNote) {
            setActiveNoteId(matchedNote.id);
            if (route.viewMode) {
              setViewMode(route.viewMode);
            }
          } else {
            setActiveNoteId(null);
            showToast('Note not found.', 'error');
            navigateTo('/', { replace: true });
          }
        } else {
          // '/' home route -> show WelcomeScreen cleanly
          setViewingSharedNote(false);
          setShowAbout(false);
          setShowGraph(false);
          setShowTasks(false);
          setActiveNoteId(null);
        }
      } catch (err) {
        console.error("Failed to load notes & folders", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };
    loadData();
    return () => {
      cancelled = true;
    };
  }, [showToast]);

  // Handle browser Back / Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const route = parseRoute();
      if (route.page === 'share') {
        setViewingSharedNote(true);
        setShowAbout(false);
        setShowGraph(false);
        setShowTasks(false);
        setActiveNoteId(null);
        return;
      }

      setViewingSharedNote(false);

      if (route.page === 'about') {
        setShowAbout(true);
        setShowGraph(false);
        setShowTasks(false);
        if (isMobile) setSidebarOpen(false);
        return;
      }

      if (route.page === 'graph') {
        setShowAbout(false);
        setShowGraph(true);
        setShowTasks(false);
        if (isMobile) setSidebarOpen(false);
        return;
      }

      if (route.page === 'tasks') {
        setShowAbout(false);
        setShowGraph(false);
        setShowTasks(true);
        if (isMobile) setSidebarOpen(false);
        return;
      }

      setShowAbout(false);
      setShowGraph(false);
      setShowTasks(false);

      if (route.page === 'note') {
        if (loading) return;
        const target = notesRef.current.find(n => n.id === route.noteId && !n.deletedAt);
        if (target) {
          setActiveNoteId(target.id);
          setViewMode(route.viewMode || (isMobile ? 'edit' : 'split'));
          if (isMobile) setSidebarOpen(false);
        } else {
          setActiveNoteId(null);
          showToast('Note not found.', 'error');
          navigateTo('/', { replace: true });
        }
        return;
      }

      setActiveNoteId(null);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isMobile, loading, showToast]);

  const handleSelectNote = useCallback((id) => {
    setActiveNoteId(id);
    setShowAbout(false);
    setShowGraph(false);
    setShowTasks(false);
    setViewingSharedNote(false);
    if (isMobile) setSidebarOpen(false);
    navigateTo(buildNotePath(id, viewMode));
  }, [isMobile, viewMode]);

  const handleViewModeChange = useCallback((nextMode) => {
    if (!VALID_VIEW_MODES.includes(nextMode)) return;
    setViewMode(nextMode);
    if (activeNoteId && !showAbout && !showGraph && !showTasks && !viewingSharedNote) {
      navigateTo(buildNotePath(activeNoteId, nextMode), { replace: true });
    }
  }, [activeNoteId, showAbout, showGraph, showTasks, viewingSharedNote]);

  const handleShowAbout = useCallback(() => {
    setShowAbout(true);
    setShowGraph(false);
    setShowTasks(false);
    setViewingSharedNote(false);
    if (isMobile) setSidebarOpen(false);
    navigateTo('/about');
  }, [isMobile]);

  const handleOpenGraph = useCallback(() => {
    setShowAbout(false);
    setShowGraph(true);
    setShowTasks(false);
    setViewingSharedNote(false);
    if (isMobile) setSidebarOpen(false);
    navigateTo('/graph');
  }, [isMobile]);

  const handleOpenTasks = useCallback(() => {
    setShowAbout(false);
    setShowGraph(false);
    setShowTasks(true);
    setViewingSharedNote(false);
    if (isMobile) setSidebarOpen(false);
    navigateTo('/tasks');
  }, [isMobile]);

  const handleCloseAbout = useCallback(() => {
    setShowAbout(false);
    setShowGraph(false);
    setShowTasks(false);
    if (activeNoteId && notesRef.current.some(n => n.id === activeNoteId && !n.deletedAt)) {
      navigateTo(buildNotePath(activeNoteId, viewMode));
    } else {
      setActiveNoteId(null);
      navigateTo('/');
    }
  }, [activeNoteId, viewMode]);

  const handleOpenDailyNote = useCallback(async (date = new Date()) => {
    const dailyTitle = localDay(date);
    const existing = notesRef.current.find(
      n => !n.deletedAt && (n.title || '').trim() === dailyTitle
    );
    if (existing) {
      handleSelectNote(existing.id);
      return existing;
    }

    if (creatingDaily.current) return null;
    creatingDaily.current = true;
    try {
      let dailyFolder = foldersRef.current.find(
        f => (f.name || '').trim().toLowerCase() === 'daily' && !f.parentId
      );
      if (!dailyFolder) {
        dailyFolder = await createNewFolder('Daily', null);
        setFolders(prev => [...prev, dailyFolder]);
      }

      const dailyNote = await createNewNote('markdown', 'blank', {
        title: dailyTitle,
        folderId: dailyFolder.id,
        tags: ['daily'],
        content: `# ${dailyTitle}\n\n## Focus\n- [ ] Top priority for today\n\n## Notes\n\n\n## Summary\n- \n`,
      });
      const targetMode = isMobile ? 'edit' : 'split';
      setNotes(prev => [dailyNote, ...prev]);
      setViewMode(targetMode);
      setActiveNoteId(dailyNote.id);
      setShowAbout(false);
      setShowGraph(false);
      setShowTasks(false);
      setViewingSharedNote(false);
      if (isMobile) setSidebarOpen(false);
      navigateTo(buildNotePath(dailyNote.id, targetMode));
      showToast(`Created daily note ${dailyTitle}.`, 'success');
      return dailyNote;
    } catch (err) {
      console.error('Failed to open daily note:', err);
      showToast('Failed to open daily note.', 'error');
      return null;
    } finally {
      creatingDaily.current = false;
    }
  }, [handleSelectNote, isMobile, showToast]);

  const handleCreateNote = useCallback(async (template = 'blank', folderId = null, customTitle = null) => {
    try {
      const newNote = await createNewNote('markdown', template, {
        folderId,
        ...(customTitle ? { title: customTitle, content: `# ${customTitle}\n\nStart writing here...` } : {}),
      });
      const targetMode = isMobile ? 'edit' : 'split';
      setNotes(prev => [newNote, ...prev]);
      setViewMode(targetMode);
      setActiveNoteId(newNote.id);
      setShowAbout(false);
      setShowGraph(false);
      setShowTasks(false);
      setViewingSharedNote(false);
      if (isMobile) setSidebarOpen(false);
      navigateTo(buildNotePath(newNote.id, targetMode));
      return newNote;
    } catch (err) {
      console.error("Failed to create note:", err);
      showToast("Could not create this note.", "error");
      return null;
    }
  }, [showToast, isMobile]);

  const deriveTitle = useCallback((content) => {
    if (!content) return '';
    const headingMatch = content.match(/^#{1,3}\s+(.+)$/m);
    if (headingMatch) {
      const title = headingMatch[1].trim();
      return title.length > 50 ? title.substring(0, 47) + '...' : title;
    }
    const firstLine = content.split('\n').find(l => l.trim().length > 0);
    if (firstLine) {
      const clean = firstLine.replace(/^[#>*\-\s]+/, '').trim();
      return clean.length > 50 ? clean.substring(0, 47) + '...' : clean;
    }
    return '';
  }, []);

  const applyAppearance = useCallback(value => {
    setAppearance(value);
    try {
      saveAppearance(value);
    } catch {
      showToast('Appearance changed for this session only. Storage unavailable.', 'info');
    }
  }, [showToast]);

  const openCards = useCallback(() => {
    setSidebarOpen(false);
    setStudying(true);
  }, []);

  const createWorkspaceNote = useCallback(async (title, content) => {
    const note = await createNewNote('markdown', 'blank', { title, content });
    setNotes(prev => [note, ...prev]);
    return note;
  }, []);

  const handleCapture = useCallback(async (content, checklist) => {
    if (!content.trim()) return;
    const title = deriveTitle(checklist ? parseTaskText(content.split('\n', 1)[0].replace(/^- \[[ xX]\] /, '')).text : content);
    try {
      await createWorkspaceNote(title, content);
      setCaptureDraft(prev => ({ checklist: prev.checklist, text: '' }));
      showToast(checklist ? 'Checklist saved.' : 'Note saved.', 'success');
    } catch {
      showToast('Could not save. Your draft is still here.', 'error');
    }
  }, [createWorkspaceNote, deriveTitle, showToast]);

  const persistEdit = useCallback(async (note) => {
    const id = note.id;
    setSaveStates(prev => ({ ...prev, [id]: 'saving' }));
    try {
      await saveNote(note);
      setSaveStates(prev => prev[id] === 'saving' ? { ...prev, [id]: 'saved' } : prev);
    } catch {
      setSaveStates(prev => ({ ...prev, [id]: 'unsaved' }));
      showToast('Could not save changes. Please try saving again.', 'error');
    }
  }, [saveNote, showToast]);

  const handleUpdateNote = useCallback((updatedNote, immediate = false) => {
    const { id, title, content } = updatedNote;
    const note = {
      ...updatedNote,
      title: title === 'Untitled Note' ? deriveTitle(content) || title : title,
      updatedAt: new Date().toISOString(),
    };
    setNotes(prev => prev.map(item => item.id === id ? note : item));
    if (immediate) return persistEdit(note);

    cancelPendingSave(id);
    setSaveStates(prev => ({ ...prev, [id]: 'unsaved' }));
    const flush = () => persistEdit(note);
    pendingSaves.current.set(id, { timer: setTimeout(flush, 300), flush });
  }, [deriveTitle, cancelPendingSave, persistEdit]);

  const handleToggleTask = useCallback((task) => {
    const note = notesRef.current.find(item => item.id === task.noteId);
    if (!note || note.deletedAt || note.locked) return;
    const content = toggleTaskLine(note.content, task.lineIndex, !task.done);
    if (content !== null && content !== note.content) handleUpdateNote({ ...note, content }, true);
  }, [handleUpdateNote]);

  const handleSaveTask = useCallback(async (task, details) => {
    if (!details.noteId) {
      const note = await createNewNote('markdown', 'blank', {
        title: deriveTitle(details.text),
        content: '- [ ] ' + taskText(details),
      });
      setNotes(prev => [note, ...prev]);
      return;
    }
    const note = notesRef.current.find(item => item.id === details.noteId);
    if (!note || note.deletedAt || note.locked) return 'This note is unavailable.';
    const content = task ? changeTask(note.content, task, details) : appendTask(note, details);
    if (content === null) return task
      ? 'This task has changed. Close and reopen it to try again.'
      : 'This note ends inside a code block. Close the block or choose another note.';
    if (content === note.content) return;
    const updated = { ...note, content, updatedAt: new Date().toISOString() };
    await saveNote(updated);
    setNotes(prev => prev.map(item => item.id === updated.id ? updated : item));
  }, [deriveTitle, saveNote]);

  // Toggle pin for a note
  const handleTogglePin = useCallback(async (noteId) => {
    const note = notes.find(n => n.id === noteId);
    if (note) {
      const updatedNote = { ...note, pinned: !note.pinned, updatedAt: new Date().toISOString() };
      setNotes(prev => prev.map(n => n.id === noteId ? updatedNote : n));
      await persistEdit(updatedNote);
    }
  }, [notes, persistEdit]);

  // Force save function (for Ctrl+S)
  const handleForceSave = useCallback(async () => {
    const activeNote = notes.find(n => n.id === activeNoteId);
    if (activeNote) await persistEdit(activeNote);
  }, [notes, activeNoteId, persistEdit]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (document.querySelector('dialog[open]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleForceSave();
      }
      if (e.altKey && e.key === 'n') {
        e.preventDefault();
        handleCreateNote();
      }
      if (e.altKey && e.key === 't') {
        e.preventDefault();
        toggleTheme();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        setIsShortcutsOpen(prev => !prev);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && !viewingSharedNote) {
        e.preventDefault();
        setIsPaletteOpen(prev => !prev);
      }
      if (e.altKey && e.key.toLowerCase() === 'd' && !viewingSharedNote) {
        e.preventDefault();
        handleOpenDailyNote();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleForceSave, handleCreateNote, handleOpenDailyNote, toggleTheme, viewingSharedNote]);

  useEffect(() => {
    const saves = pendingSaves.current;
    const flush = () => {
      if (document.hidden) saves.forEach(entry => entry.flush());
    };
    document.addEventListener('visibilitychange', flush);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      saves.forEach(entry => clearTimeout(entry.timer));
      saves.clear();
    };
  }, []);

  const handleDeleteNote = async (id) => {
    setNoteToDelete(id);
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (noteToDelete) {
      const note = notes.find(n => n.id === noteToDelete);
      if (note) {
        if (note.deletedAt) {
          await deleteNote(noteToDelete);
          const newNotes = notes.filter(n => n.id !== noteToDelete);
          setNotes(newNotes);
          if (activeNoteId === noteToDelete) {
            const firstActive = newNotes.find(n => !n.deletedAt);
            if (firstActive) {
              setActiveNoteId(firstActive.id);
              navigateTo(buildNotePath(firstActive.id, viewMode), { replace: true });
            } else {
              setActiveNoteId(null);
              navigateTo('/', { replace: true });
            }
          }
        } else {
          const trashedNote = { ...note, deletedAt: new Date().toISOString(), pinned: false };
          await saveNote(trashedNote);
          const newNotes = notes.map(n => n.id === noteToDelete ? trashedNote : n);
          setNotes(newNotes);
          if (activeNoteId === noteToDelete) {
            const firstActive = newNotes.find(n => !n.deletedAt);
            if (firstActive) {
              setActiveNoteId(firstActive.id);
              navigateTo(buildNotePath(firstActive.id, viewMode), { replace: true });
            } else {
              setActiveNoteId(null);
              navigateTo('/', { replace: true });
            }
          }
        }
      }
      setIsDeleteModalOpen(false);
      setNoteToDelete(null);
    }
  };

  const handleRestoreNote = useCallback(async (noteId) => {
    const note = notes.find(n => n.id === noteId);
    if (note) {
      const restored = { ...note };
      delete restored.deletedAt;
      await saveNote(restored);
      setNotes(prev => prev.map(n => n.id === noteId ? restored : n));
      handleSelectNote(noteId);
    }
  }, [notes, saveNote, handleSelectNote]);

  // Folder Handlers
  const handleCreateFolder = useCallback(async (name = 'New Folder', parentId = null) => {
    try {
      const newFolder = await createNewFolder(name, parentId);
      setFolders(prev => [...prev, newFolder]);
      return newFolder;
    } catch (err) {
      console.error("Failed to create folder:", err);
    }
  }, []);

  const handleRenameFolder = useCallback(async (folderId, newName) => {
    try {
      const folder = folders.find(f => f.id === folderId);
      if (folder) {
        const updated = { ...folder, name: newName };
        await saveFolder(updated);
        setFolders(prev => prev.map(f => f.id === folderId ? updated : f));
      }
    } catch (err) {
      console.error("Failed to rename folder:", err);
    }
  }, [folders]);

  const handleDeleteFolder = useCallback((folderId) => {
    setFolderToDelete(folderId);
    setIsDeleteFolderModalOpen(true);
  }, []);

  const confirmDeleteFolder = async () => {
    if (folderToDelete) {
      try {
        // Commit pending edits before deleting their folder so they can't recreate notes.
        await Promise.all(Array.from(pendingSaves.current.values(), entry => entry.flush()));
        await writeNote.drain();
        const deletedIds = await deleteFolderRecursive(folderToDelete);
        const deletedSet = new Set(deletedIds);

        // Remove deleted folders from state
        setFolders(prev => prev.filter(f => !deletedSet.has(f.id)));

        // Remove notes belonging to deleted folders using latest ref snapshot
        const currentNotes = notesRef.current;
        const activeWasDeleted = Boolean(
          activeNoteId && currentNotes.some(n => n.id === activeNoteId && n.folderId && deletedSet.has(n.folderId))
        );
        const remainingNotes = currentNotes.filter(n => !n.folderId || !deletedSet.has(n.folderId));
        setNotes(remainingNotes);

        if (activeWasDeleted) {
          const firstActive = remainingNotes.find(n => !n.deletedAt);
          if (firstActive) {
            setActiveNoteId(firstActive.id);
            navigateTo(buildNotePath(firstActive.id, viewMode), { replace: true });
          } else {
            setActiveNoteId(null);
            navigateTo('/', { replace: true });
          }
        }
      } catch (err) {
        console.error("Failed to delete folder:", err);
      } finally {
        setIsDeleteFolderModalOpen(false);
        setFolderToDelete(null);
      }
    }
  };

  const handleMoveNote = useCallback(async (noteId, folderId) => {
    try {
      const note = notes.find(n => n.id === noteId);
      if (note) {
        const updatedNote = { ...note, folderId, updatedAt: new Date().toISOString() };
        setNotes(prev => prev.map(n => n.id === noteId ? updatedNote : n));
        await persistEdit(updatedNote);
      }
    } catch (err) {
      console.error("Failed to move note:", err);
    }
  }, [notes, persistEdit]);

  const handleMoveFolder = useCallback(async (folderId, parentId) => {
    try {
      if (folderId === parentId) return;
      
      const isDescendant = (parent, childId) => {
        if (!parent) return false;
        if (parent.parentId === childId) return true;
        const parentFolder = folders.find(f => f.id === parent.parentId);
        return isDescendant(parentFolder, childId);
      };
      
      const targetParent = folders.find(f => f.id === parentId);
      if (isDescendant(targetParent, folderId)) {
        showToast('Cannot move a folder inside one of its subfolders.', 'error');
        return;
      }
      
      const folder = folders.find(f => f.id === folderId);
      if (folder) {
        const updated = { ...folder, parentId, updatedAt: new Date().toISOString() };
        setFolders(prev => prev.map(f => f.id === folderId ? updated : f));
        await saveFolder(updated);
      }
    } catch (err) {
      console.error('Failed to move folder:', err);
    }
  }, [folders, showToast]);

  const handleExportFolder = useCallback(async (folderId) => {
    const folder = folders.find(f => f.id === folderId);
    if (!folder) return;

    const getSubfolderIds = (id) => {
      const ids = [id];
      let queue = [id];
      while (queue.length > 0) {
        const current = queue.shift();
        const children = folders.filter(f => f.parentId === current);
        children.forEach(c => {
          ids.push(c.id);
          queue.push(c.id);
        });
      }
      return new Set(ids);
    };

    const targetFolderIds = getSubfolderIds(folderId);
    const folderNotes = notes.filter(n => n.folderId && targetFolderIds.has(n.folderId));

    try {
      const exportData = {
        version: '1.0',
        exportedAt: new Date().toISOString(),
        folderName: folder.name,
        folders: folders.filter(f => targetFolderIds.has(f.id)).map(({ id, name, parentId, createdAt, updatedAt }) => ({
          id, name, parentId, createdAt, updatedAt
        })),
        notes: await backupNotes(folderNotes, unlockedNotes),
      };

      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `zenmark-folder-${folder.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}-${new Date().toISOString().split('T')[0]}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export folder:', err);
      showToast('Failed to export folder.', 'error');
    }
  }, [notes, folders, unlockedNotes, showToast]);

  const handleDownload = useCallback(async (note, format) => {
    const safeTitle = (note.title || 'note').replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'note';

    if (format === 'md') {
      try {
        const hydratedContent = await hydrateImagesForExport(note.content || '');
        const blob = new Blob([hydratedContent], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${safeTitle}.md`;
        link.click();
        URL.revokeObjectURL(url);
      } catch (err) {
        console.error('Failed to export Markdown note:', err);
        showToast('Failed to export Markdown file.', 'error');
      }
    } else if (format === 'txt') {
      const blob = new Blob([note.content || ''], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeTitle}.txt`;
      link.click();
      URL.revokeObjectURL(url);
    }
  }, [showToast]);

  // Import .md, .txt, or JSON Backup file
  const handleImportFile = useCallback(async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      if (file.name.endsWith('.json')) {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data || (!Array.isArray(data.notes) && !Array.isArray(data.folders))) {
          showToast("Invalid backup file. Must contain 'notes' or 'folders'.", 'error');
          event.target.value = '';
          return;
        }

        const importedNotes = data.notes || [];
        const importedFolders = data.folders || [];

        const existingNoteIds = new Set(notes.map(n => n.id));
        const existingFolderIds = new Set(folders.map(f => f.id));

        const noteConflicts = importedNotes.filter(n => existingNoteIds.has(n.id));
        const folderConflicts = importedFolders.filter(f => existingFolderIds.has(f.id));

        const importedImages = Array.isArray(data.images) ? data.images : [];

        setImportSummary({
          fileData: data,
          totalNotes: importedNotes.length,
          totalFolders: importedFolders.length,
          totalImages: importedImages.length,
          noteConflictsCount: noteConflicts.length,
          folderConflictsCount: folderConflicts.length,
          newNotesCount: importedNotes.length - noteConflicts.length,
          newFoldersCount: importedFolders.length - folderConflicts.length,
        });
        setImportStrategy('overwrite'); // Reset to default
      } else {
        const content = await file.text();
        const title = file.name.replace(/\.md$|\.txt$/i, '') || 'Imported Note';
        const newNote = await createNewNote();
        const importedNote = {
          ...newNote,
          title,
          content,
          format: file.name.endsWith('.md') ? 'markdown' : 'text',
        };
        const targetMode = isMobile ? 'edit' : 'split';
        await saveNote(importedNote);
        setNotes(prev => [importedNote, ...prev]);
        setViewMode(targetMode);
        setActiveNoteId(importedNote.id);
        setShowAbout(false);
        setViewingSharedNote(false);
        navigateTo(buildNotePath(importedNote.id, targetMode));
        showToast('Note imported successfully.', 'success');
      }
    } catch (err) {
      console.error('Failed to import file:', err);
      showToast('Failed to import selected file. Check file format.', 'error');
    }
    // Reset input
    event.target.value = '';
  }, [notes, folders, isMobile, saveNote, showToast]);

  const executeImport = useCallback(async (strategy) => {
    if (!importSummary) return;
    const { fileData } = importSummary;
    const importedNotes = fileData.notes || [];
    const importedFolders = fileData.folders || [];

    try {
      const updatedFoldersList = [...folders];
      const updatedNotesList = [...notes];
      const folderIdMap = {};

      // 1. Process Folders
      if (strategy === 'duplicate') {
        for (const folder of importedFolders) {
          if (folders.some(f => f.id === folder.id)) {
            folderIdMap[folder.id] = crypto.randomUUID();
          }
        }
      }

      for (const folder of importedFolders) {
        const exists = folders.some(f => f.id === folder.id);
        const mappedId = folderIdMap[folder.id] || folder.id;
        const mappedParentId = folder.parentId ? (folderIdMap[folder.parentId] || folder.parentId) : null;

        const folderToSave = {
          ...folder,
          id: mappedId,
          parentId: mappedParentId,
          ...(folderIdMap[folder.id] ? { name: `${folder.name} (Imported)` } : {})
        };

        if (!exists || strategy === 'duplicate') {
          await saveFolder(folderToSave);
          updatedFoldersList.push(folderToSave);
        } else if (strategy === 'overwrite') {
          await saveFolder(folderToSave);
          const idx = updatedFoldersList.findIndex(f => f.id === folder.id);
          if (idx !== -1) {
            updatedFoldersList[idx] = folderToSave;
          } else {
            updatedFoldersList.push(folderToSave);
          }
        }
      }

      // Backups already contain the stored representation, even for unlocked sessions.
      const replacedIds = new Set();
      for (const note of importedNotes) {
        const exists = notes.some(n => n.id === note.id);
        const finalFolderId = note.folderId ? (folderIdMap[note.folderId] || note.folderId) : null;

        if (!exists) {
          const noteToSave = { ...note, folderId: finalFolderId };
          await saveNote(noteToSave, {});
          updatedNotesList.push(noteToSave);
        } else {
          if (strategy === 'overwrite') {
            const noteToSave = { ...note, folderId: finalFolderId };
            await saveNote(noteToSave, {});
            replacedIds.add(note.id);
            const idx = updatedNotesList.findIndex(n => n.id === note.id);
            if (idx !== -1) {
              updatedNotesList[idx] = noteToSave;
            } else {
              updatedNotesList.push(noteToSave);
            }
          } else if (strategy === 'duplicate') {
            const newId = crypto.randomUUID();
            const duplicatedNote = {
              ...note,
              id: newId,
              folderId: finalFolderId,
              title: `${note.title} (Imported)`,
              updatedAt: new Date().toISOString(),
              createdAt: new Date().toISOString()
            };
            await saveNote(duplicatedNote);
            updatedNotesList.push(duplicatedNote);
          }
        }
      }

      // 3. Restore embedded image assets (if present in backup)
      if (Array.isArray(fileData.images) && fileData.images.length > 0) {
        await restoreImages(fileData.images);
      }

      setFolders(updatedFoldersList);
      if (replacedIds.size) {
        setUnlockedNotes(prev => {
          const next = { ...prev };
          for (const id of replacedIds) delete next[id];
          return next;
        });
      }
      setNotes(updatedNotesList);
      setImportSummary(null);

      if (importedNotes.length > 0) {
        const firstImported = strategy === 'duplicate'
          ? updatedNotesList[updatedNotesList.length - 1]
          : updatedNotesList.find(n => n.id === importedNotes[0].id);
        if (firstImported && !firstImported.deletedAt) {
          setActiveNoteId(firstImported.id);
          setShowGraph(false);
          setShowTasks(false);
          setShowAbout(false);
          setViewingSharedNote(false);
          navigateTo(buildNotePath(firstImported.id, viewMode));
        }
      }

      showToast('Backup imported successfully.', 'success');
    } catch (err) {
      console.error("Execute import failed:", err);
      showToast('Failed to import backup data.', 'error');
    }
  }, [importSummary, notes, folders, viewMode, saveNote, showToast]);

  // Export all notes, folders, and image assets as JSON backup
  const handleExportAll = useCallback(async () => {
    try {
      const images = await getAllImages();
      const exportData = {
        version: '2.0',
        exportedAt: new Date().toISOString(),
        folders: folders.map(({ id, name, parentId, createdAt, updatedAt }) => ({
          id, name, parentId, createdAt, updatedAt
        })),
        notes: await backupNotes(notes, unlockedNotes),
        images,
      };
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `zenmark-backup-${new Date().toISOString().split('T')[0]}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export backup:', err);
      showToast('Failed to export backup.', 'error');
    }
  }, [notes, folders, unlockedNotes, showToast]);

  // Duplicate note
  const handleDuplicateNote = useCallback(async (note) => {
    try {
      const duplicatedNote = await createNewNote('markdown', 'blank');
      const newNote = {
        ...duplicatedNote,
        title: `${note.title} (Copy)`,
        content: note.content,
        pinned: false,
      };
      await saveNote(newNote);
      setNotes(prev => [newNote, ...prev]);
      setActiveNoteId(newNote.id);
      setShowAbout(false);
      setShowGraph(false);
      setShowTasks(false);
      setViewingSharedNote(false);
      navigateTo(buildNotePath(newNote.id, viewMode));
    } catch (err) {
      console.error('Failed to duplicate note:', err);
    }
  }, [saveNote, viewMode]);

  // Print note
  const handlePrint = useCallback(() => {
    window.print();
  }, []);

  // Focus mode state
  const [focusMode, setFocusMode] = useState(false);
  const toggleFocusMode = useCallback(() => {
    setFocusMode(prev => {
      const newFocusMode = !prev;
      if (newFocusMode) {
        setSidebarVisible(false);
      }
      return newFocusMode;
    });
  }, []);

  const activeNote = notes.find(n => n.id === activeNoteId);

  const handleLockNote = useCallback(() => {
    if (!activeNote) return;
    if (activeNote.locked) {
      setLockMode('unlock');
    } else {
      setLockMode('lock');
    }
    setIsLockModalOpen(true);
  }, [activeNote]);

  const handleLockSubmit = useCallback(async (password) => {
    if (!activeNote) return;
    try {
      if (lockMode === 'lock') {
        // Encrypt the note content
        const encrypted = await encryptContent(activeNote.content, password);
        const lockedNote = {
          ...activeNote,
          content: encrypted,
          locked: true,
          lockedTitle: activeNote.title,
          updatedAt: new Date().toISOString(),
        };
        await saveNote(lockedNote, {});
        setNotes(prev => prev.map(n => n.id === lockedNote.id ? lockedNote : n));
      } else {
        // Decrypt the note content from DB first to verify password
        const dbNote = await getNote(activeNote.id);
        const encryptedContent = dbNote ? dbNote.content : activeNote.content;
        const decrypted = await decryptContent(encryptedContent, password);
        if (decrypted === null) {
          showToast('Wrong password. Please try again.', 'error');
          return;
        }
        const unlockedNote = {
          ...activeNote,
          content: decrypted,
          locked: false,
          title: activeNote.lockedTitle || activeNote.title.replace(/^🔒\s*/, ''),
          lockedTitle: undefined,
          updatedAt: new Date().toISOString(),
        };
        await saveNote(unlockedNote);
        setNotes(prev => prev.map(n => n.id === unlockedNote.id ? unlockedNote : n));
        setUnlockedNotes(prev => {
          const next = { ...prev };
          delete next[unlockedNote.id];
          return next;
        });
      }
      setIsLockModalOpen(false);
    } catch (err) {
      console.error('Lock/unlock failed:', err);
      showToast('Operation failed. Please try again.', 'error');
    }
  }, [activeNote, lockMode, showToast, saveNote]);

  const handleUnlockNoteInMemory = useCallback(async (password) => {
    if (!activeNote) return false;
    try {
      const decrypted = await decryptContent(activeNote.content, password);
      if (decrypted === null) {
        return false;
      }
      setUnlockedNotes(prev => ({ ...prev, [activeNote.id]: password }));
      setNotes(prev => prev.map(n => n.id === activeNote.id ? { ...n, content: decrypted } : n));
      return true;
    } catch (err) {
      console.error('Session unlock failed:', err);
      return false;
    }
  }, [activeNote]);

  const handleLockSession = useCallback(async (noteId) => {
    const note = notes.find(n => n.id === noteId);
    if (!note?.locked || !unlockedNotes[noteId]) return;
    try {
      const lockedNote = await saveNote(note);
      setNotes(prev => prev.map(n => n.id === noteId ? lockedNote : n));
      setUnlockedNotes(prev => {
        const next = { ...prev };
        delete next[noteId];
        return next;
      });
    } catch (err) {
      console.error("Failed to lock session:", err);
      showToast('Failed to lock session. Please try again.', 'error');
    }
  }, [notes, unlockedNotes, showToast, saveNote]);

  const handlePermanentlyUnlockNote = useCallback(async (noteId) => {
    const note = notes.find(n => n.id === noteId);
    if (!note) return;
    const pwd = unlockedNotes[noteId];
    if (!pwd) return;
    try {
      const unlockedNote = {
        ...note,
        locked: false,
        title: note.lockedTitle || note.title.replace(/^🔒\s*/, ''),
        lockedTitle: undefined,
        updatedAt: new Date().toISOString(),
      };
      await saveNote(unlockedNote);
      setNotes(prev => prev.map(n => n.id === noteId ? unlockedNote : n));
      setUnlockedNotes(prev => {
        const next = { ...prev };
        delete next[noteId];
        return next;
      });
    } catch (err) {
      console.error("Failed to remove protection:", err);
      showToast('Failed to remove protection. Please try again.', 'error');
    }
  }, [notes, unlockedNotes, showToast, saveNote]);

  // Handle saving a shared note to user's notes
  const handleSaveSharedNote = useCallback(async (noteData) => {
    try {
      const newNote = await createNewNote(noteData.format || 'markdown', 'blank');
      const savedNote = {
        ...newNote,
        title: noteData.title || 'Shared Note',
        content: noteData.content || '',
      };
      const targetMode = isMobile ? 'edit' : 'split';
      await saveNote(savedNote);
      setNotes(prev => [savedNote, ...prev]);
      setViewMode(targetMode);
      setActiveNoteId(savedNote.id);
      setShowAbout(false);
      setViewingSharedNote(false);
      navigateTo(buildNotePath(savedNote.id, targetMode));
      showToast('Shared note saved to your workspace.', 'success');
    } catch (err) {
      console.error('Failed to save shared note:', err);
      showToast('Failed to save shared note.', 'error');
    }
  }, [saveNote, isMobile, showToast]);

  const handleGoHome = useCallback(() => {
    setSidebarOpen(false);
    setViewingSharedNote(false);
    setShowAbout(false);
    setShowGraph(false);
    setShowTasks(false);
    setActiveNoteId(null);
    navigateTo('/');
  }, []);

  // If viewing a shared note, render the viewer
  if (viewingSharedNote) {
    return (
      <React.Suspense fallback={<LoadingNote />}>
        <SharedNoteViewer
          onSaveToNotes={handleSaveSharedNote}
          onGoHome={handleGoHome}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      </React.Suspense>
    );
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-app)', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
        Loading ZenMark...
      </div>
    );
  }

  const fittedSidebarWidth = `min(${sidebarWidth}px, 40vw)`;

  return (
    <div className="app-container">
      {/* Mobile Overlay - only visible when sidebar is open on mobile */}
      {isMobile && sidebarOpen && (
        <div
          className="mobile-overlay visible"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      {/* On mobile: always in DOM for animation, controlled by CSS .open class */}
      {/* On desktop: conditionally rendered based on sidebarVisible */}
      {(isMobile || sidebarVisible) && (
        <div
          inert={isMobile && !sidebarOpen}
          className={`sidebar ${isMobile ? 'mobile' : 'desktop'} ${isMobile && sidebarOpen ? 'open' : ''}`}
          style={!isMobile ? { width: fittedSidebarWidth, minWidth: fittedSidebarWidth, position: 'relative' } : {}}
        >
          <Sidebar
            onOpenCards={openCards}
            onGoHome={handleGoHome}
            currentPage={showTasks ? 'tasks' : showGraph ? 'graph' : showAbout ? 'about' : activeNote ? 'note' : 'home'}
            notes={notes}
            folders={folders}
            activeNoteId={activeNoteId}
            onSelectNote={handleSelectNote}
            onCreateNote={handleCreateNote}
            onDeleteNote={handleDeleteNote}
            onTogglePin={handleTogglePin}
            onShowAbout={handleShowAbout}
            theme={theme}
            onToggleTheme={toggleTheme}
            onImportFile={handleImportFile}
            onExportAll={handleExportAll}
            onCloseSidebar={() => setSidebarOpen(false)}
            isMobile={isMobile}
            selectedTag={selectedTag}
            onSelectTag={setSelectedTag}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onDeleteFolder={handleDeleteFolder}
            onMoveNote={handleMoveNote}
            onMoveFolder={handleMoveFolder}
            onExportFolder={handleExportFolder}
            onRestoreNote={handleRestoreNote}
            onToggleTask={handleToggleTask}
            onOpenCommandPalette={() => setIsPaletteOpen(true)}
            onOpenGraph={handleOpenGraph}
            onOpenTasks={handleOpenTasks}
            onOpenDailyNote={handleOpenDailyNote}
          />
          {!isMobile && (
            <div
              className="sidebar-resizer"
              onMouseDown={handleMouseDown}
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                bottom: 0,
                width: '6px',
                cursor: 'col-resize',
                zIndex: 100,
                background: isResizing ? 'var(--primary-color)' : 'transparent',
                transition: 'background 0.2s',
              }}
              onMouseEnter={(e) => {
                if (!isResizing) e.currentTarget.style.background = 'var(--border-active)';
              }}
              onMouseLeave={(e) => {
                if (!isResizing) e.currentTarget.style.background = 'transparent';
              }}
            />
          )}
        </div>
      )}

      {/* Show About Page, Graph View, Task Board, Welcome Screen, or Editor */}
      {showAbout ? (
        <AboutPage onBack={handleCloseAbout} />
      ) : showGraph ? (
        <GraphView
          notes={notes}
          folders={folders}
          activeNoteId={activeNoteId}
          onSelectNote={handleSelectNote}
          onBack={handleCloseAbout}
          theme={theme}
        />
      ) : showTasks ? (
        <TasksView
          onSaveTask={handleSaveTask}
          notes={notes}
          folders={folders}
          onToggleTask={handleToggleTask}
          onSelectNote={handleSelectNote}
          onBack={handleCloseAbout}
        />
      ) : !activeNote ? (
        <WelcomeScreen
          appearance={appearance}
          onAppearanceChange={applyAppearance}
          onOpenCards={openCards}
          onOpenPalette={() => setIsPaletteOpen(true)}
          draft={captureDraft}
          onDraftChange={setCaptureDraft}
          onCapture={handleCapture}
          onToggleTask={handleToggleTask}
          onOpenShortcuts={() => setIsShortcutsOpen(true)}
          notes={notes}
          onSelectNote={handleSelectNote}
          onCreateNote={handleCreateNote}
          onOpenDailyNote={handleOpenDailyNote}
          onOpenGraph={handleOpenGraph}
          onOpenTasks={handleOpenTasks}
          onImportFile={handleImportFile}
          isMobile={isMobile}
          sidebarVisible={sidebarVisible}
          onOpenSidebar={() => {
            if (isMobile) {
              setSidebarOpen(true);
            } else {
              setSidebarVisible(prev => !prev);
            }
          }}
          theme={theme}
          onToggleTheme={toggleTheme}
          onShowAbout={handleShowAbout}
        />
      ) : (
        <React.Suspense fallback={<LoadingNote />}>
          <Editor
            ref={editorRef}
            activeNote={activeNote}
            onUpdateNote={handleUpdateNote}
            onDownload={handleDownload}
            onToggleSidebar={() => {
              if (isMobile) {
                setSidebarOpen(!sidebarOpen);
              } else {
                setSidebarVisible(!sidebarVisible);
              }
            }}
            onCollapseSidebar={() => {
              if (isMobile) {
                setSidebarOpen(false);
              } else {
                setSidebarVisible(false);
              }
            }}
            sidebarVisible={isMobile ? true : sidebarVisible}
            saveStatus={saveStates[activeNoteId] || 'saved'}
            theme={theme}
            focusMode={focusMode}
            onToggleFocusMode={toggleFocusMode}
            onDuplicate={handleDuplicateNote}
            onPrint={handlePrint}
            isMobile={isMobile}
            onShare={() => setIsShareModalOpen(true)}
            onOpenShortcuts={() => setIsShortcutsOpen(true)}
            notes={notes}
            onNavigateToNote={handleSelectNote}
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
            onLockNote={handleLockNote}
            isLocked={activeNote?.locked || false}
            isLockedAndNotUnlocked={activeNote?.locked && !Object.hasOwn(unlockedNotes, activeNote.id)}
            onUnlockNoteInMemory={handleUnlockNoteInMemory}
            onLockSession={handleLockSession}
            onPermanentlyUnlockNote={handlePermanentlyUnlockNote}
            onCreateNote={handleCreateNote}
            onRestoreNote={handleRestoreNote}
            onDeleteNote={handleDeleteNote}
          />
        </React.Suspense>
      )}

      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        note={activeNote}
      />

      <LockModal
        isOpen={isLockModalOpen}
        onClose={() => setIsLockModalOpen(false)}
        mode={lockMode}
        onSubmit={handleLockSubmit}
      />

      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {studying && (
        <Flashcards notes={notes} onSave={createWorkspaceNote} onSelectNote={handleSelectNote} onClose={() => setStudying(false)} />
      )}

      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        notes={notes}
        onSelectNote={handleSelectNote}
        onCreateNote={handleCreateNote}
        onToggleTheme={toggleTheme}
        theme={theme}
        onExportAll={handleExportAll}
        onShowAbout={handleShowAbout}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        onLockNote={handleLockNote}
        hasActiveNote={Boolean(activeNote)}
        onOpenGraph={handleOpenGraph}
        onOpenTasks={handleOpenTasks}
        onOpenDailyNote={handleOpenDailyNote}
      />

      {importSummary && (
        <Modal
          isOpen={!!importSummary}
          onClose={() => setImportSummary(null)}
          title="Import Backup Summary"
          actions={
            <>
              <button className="btn-secondary" onClick={() => setImportSummary(null)}>Cancel</button>
              <button className="btn-primary" onClick={() => executeImport(importStrategy)}>Import</button>
            </>
          }
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', color: 'var(--text-primary)' }}>
            <div>
              <p style={{ margin: '0 0 6px 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                We analyzed your backup file:
              </p>
              <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '0.9rem', lineHeight: '1.6' }}>
                <li>Notes found: <strong>{importSummary.totalNotes}</strong> ({importSummary.newNotesCount} new, {importSummary.noteConflictsCount} conflicting)</li>
                {importSummary.totalFolders > 0 && (
                  <li>Folders found: <strong>{importSummary.totalFolders}</strong> ({importSummary.newFoldersCount} new, {importSummary.folderConflictsCount} conflicting)</li>
                )}
                {importSummary.totalImages > 0 && (
                  <li>Images found: <strong>{importSummary.totalImages}</strong></li>
                )}
              </ul>
            </div>
            
            {(importSummary.noteConflictsCount > 0 || importSummary.folderConflictsCount > 0) && (
              <div style={{ marginTop: '8px' }}>
                <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '8px' }}>
                  Conflict Resolution Strategy
                </label>
                <div className="custom-radio-group">
                  {[
                    { value: 'overwrite', label: 'Overwrite existing local items (Recommended)' },
                    { value: 'duplicate', label: 'Keep both (generate new IDs, suffix with "(Imported)")' },
                    { value: 'skip', label: 'Skip conflicting items' },
                  ].map((opt) => (
                    <label
                      key={opt.value}
                      className={`custom-radio-option ${importStrategy === opt.value ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="import-strategy"
                        value={opt.value}
                        checked={importStrategy === opt.value}
                        onChange={() => setImportStrategy(opt.value)}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}


      <Modal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="Delete Note"
        actions={
          <>
            <button className="btn-secondary" onClick={() => setIsDeleteModalOpen(false)}>Cancel</button>
            <button className="btn-danger" onClick={confirmDelete}>Delete</button>
          </>
        }
      >
        <p>Are you sure you want to delete this note? This action cannot be undone.</p>
      </Modal>

      <Modal
        isOpen={isDeleteFolderModalOpen}
        onClose={() => setIsDeleteFolderModalOpen(false)}
        title="Delete Folder"
        actions={
          <>
            <button className="btn-secondary" onClick={() => setIsDeleteFolderModalOpen(false)}>Cancel</button>
            <button className="btn-danger" onClick={confirmDeleteFolder}>Delete</button>
          </>
        }
      >
        <p>Are you sure you want to delete this folder? This will also delete all subfolders and notes inside them. This action cannot be undone.</p>
      </Modal>

      {toast && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className={`toast-item ${toast.type}`}>
            {toast.type === 'success' && <CheckCircle2 size={16} color="var(--success)" style={{ flexShrink: 0 }} />}
            {toast.type === 'error' && <AlertCircle size={16} color="var(--danger)" style={{ flexShrink: 0 }} />}
            {toast.type === 'info' && <Info size={16} color="var(--primary-color)" style={{ flexShrink: 0 }} />}
            <span style={{ flex: 1 }}>{toast.message}</span>
            <button
              className="icon-btn"
              onClick={() => setToast(null)}
              style={{ width: '24px', height: '24px', minWidth: '24px', minHeight: '24px', padding: 0 }}
              aria-label="Dismiss notification"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
