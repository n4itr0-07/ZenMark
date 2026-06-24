import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Menu, X } from 'lucide-react';
import Sidebar from './components/Sidebar';
import Editor from './components/Editor';
import AboutPage from './components/AboutPage';
import WelcomeScreen from './components/WelcomeScreen';
import SharedNoteViewer from './components/SharedNoteViewer';
import ShareModal from './components/ShareModal';
import ShortcutsModal from './components/ShortcutsModal';
import LockModal from './components/LockModal';
import { initDB, getAllNotes, createNewNote, saveNote, deleteNote, getAllFolders, saveFolder, createNewFolder, deleteFolderRecursive, getNoteHistory } from './lib/storage';
import { isShareRoute } from './lib/sharing';
import { encryptContent, decryptContent } from './lib/crypto';
import Modal from './components/Modal';

function App() {
  const [notes, setNotes] = useState([]);
  const [folders, setFolders] = useState([]);
  const [activeNoteId, setActiveNoteId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [loading, setLoading] = useState(true);
  const [showAbout, setShowAbout] = useState(false);
  const [saveStatus, setSaveStatus] = useState('saved');
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('zenmark-theme') || 'dark';
  });
  const saveTimeoutRef = useRef(null);
  const editorRef = useRef(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState(null);

  const [isDeleteFolderModalOpen, setIsDeleteFolderModalOpen] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState(null);

  const [viewingSharedNote, setViewingSharedNote] = useState(isShareRoute());
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  // Tags Filter State
  const [selectedTag, setSelectedTag] = useState(null);

  // Lock Modal State
  const [isLockModalOpen, setIsLockModalOpen] = useState(false);
  const [lockMode, setLockMode] = useState('lock');

  // Handle window resize for mobile detection
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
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

  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('zenmark-theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  }, []);

  // Load notes and folders on mount
  useEffect(() => {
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
        setNotes(notesToKeep);
        setFolders(savedFolders);
        
        const firstActive = notesToKeep.find(n => !n.deletedAt);
        if (firstActive) {
          setActiveNoteId(firstActive.id);
        }
      } catch (err) {
        console.error("Failed to load notes & folders", err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const handleCreateNote = useCallback(async (template = 'blank', folderId = null, customTitle = null) => {
    try {
      let newNote = await createNewNote('markdown', template);
      if (folderId || customTitle) {
        newNote = {
          ...newNote,
          ...(folderId ? { folderId } : {}),
          ...(customTitle ? { title: customTitle, content: `# ${customTitle}\n\nStart writing here...` } : {})
        };
        await saveNote(newNote);
      }
      setNotes(prev => [newNote, ...prev]);
      setActiveNoteId(newNote.id);
      setShowAbout(false);
      if (window.innerWidth < 768) setSidebarOpen(false);
      return newNote;
    } catch (err) {
      console.error("Failed to create note:", err);
      return null;
    }
  }, []);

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

  const handleUpdateNote = useCallback(async (updatedNote) => {
    setSaveStatus('unsaved');

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    const activeNote = notes.find(n => n.id === updatedNote.id);
    const titleIsDefault = updatedNote.title === 'Untitled Note' ||
      (activeNote && activeNote.title === updatedNote.title && updatedNote.content !== activeNote?.content);

    let noteToSave = updatedNote;
    if (titleIsDefault && updatedNote.title === 'Untitled Note') {
      const autoTitle = deriveTitle(updatedNote.content);
      if (autoTitle) {
        noteToSave = { ...updatedNote, title: autoTitle };
      }
    }

    setNotes(prev => prev.map((note) =>
      note.id === noteToSave.id ? noteToSave : note
    ));

    saveTimeoutRef.current = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        await saveNote(noteToSave);
        setSaveStatus('saved');
      } catch (err) {
        console.error("Failed to save note:", err);
        setSaveStatus('unsaved');
      }
    }, 300);
  }, [notes, deriveTitle]);

  // Toggle pin for a note
  const handleTogglePin = useCallback(async (noteId) => {
    const note = notes.find(n => n.id === noteId);
    if (note) {
      const updatedNote = { ...note, pinned: !note.pinned, updatedAt: new Date().toISOString() };
      setNotes(prev => prev.map(n => n.id === noteId ? updatedNote : n));
      await saveNote(updatedNote);
    }
  }, [notes]);

  // Force save function (for Ctrl+S)
  const handleForceSave = useCallback(async () => {
    const activeNote = notes.find(n => n.id === activeNoteId);
    if (activeNote) {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
      setSaveStatus('saving');
      try {
        await saveNote(activeNote);
        setSaveStatus('saved');
      } catch (err) {
        console.error("Failed to save note:", err);
        setSaveStatus('unsaved');
      }
    }
  }, [notes, activeNoteId]);



  useEffect(() => {
    const handleKeyDown = (e) => {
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
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleForceSave, handleCreateNote, toggleTheme]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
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
            setActiveNoteId(firstActive ? firstActive.id : null);
          }
        } else {
          const trashedNote = { ...note, deletedAt: new Date().toISOString(), pinned: false };
          await saveNote(trashedNote);
          const newNotes = notes.map(n => n.id === noteToDelete ? trashedNote : n);
          setNotes(newNotes);
          if (activeNoteId === noteToDelete) {
            const firstActive = newNotes.find(n => !n.deletedAt);
            setActiveNoteId(firstActive ? firstActive.id : null);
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
      setActiveNoteId(noteId);
    }
  }, [notes]);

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
        const deletedIds = await deleteFolderRecursive(folderToDelete);
        const deletedSet = new Set(deletedIds);
        
        // Remove deleted folders from state
        setFolders(prev => prev.filter(f => !deletedSet.has(f.id)));
        
        // Remove notes belonging to deleted folders
        setNotes(prev => {
          const remainingNotes = prev.filter(n => !n.folderId || !deletedSet.has(n.folderId));
          if (activeNoteId && prev.find(n => n.id === activeNoteId && n.folderId && deletedSet.has(n.folderId))) {
            setActiveNoteId(remainingNotes.length > 0 ? remainingNotes[0].id : null);
          }
          return remainingNotes;
        });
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
        await saveNote(updatedNote);
      }
    } catch (err) {
      console.error("Failed to move note:", err);
    }
  }, [notes]);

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
        alert("Cannot move a folder inside one of its subfolders.");
        return;
      }
      
      const folder = folders.find(f => f.id === folderId);
      if (folder) {
        const updated = { ...folder, parentId, updatedAt: new Date().toISOString() };
        setFolders(prev => prev.map(f => f.id === folderId ? updated : f));
        await saveFolder(updated);
      }
    } catch (err) {
      console.error("Failed to move folder:", err);
    }
  }, [folders]);

  const handleExportFolder = useCallback((folderId) => {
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

    const exportData = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      folderName: folder.name,
      folders: folders.filter(f => targetFolderIds.has(f.id)).map(({ id, name, parentId, createdAt, updatedAt }) => ({
        id, name, parentId, createdAt, updatedAt
      })),
      notes: folderNotes.map(({ id, title, content, format, pinned, tags, folderId, createdAt, updatedAt }) => ({
        id, title, content, format, pinned, tags: tags || [], folderId, createdAt, updatedAt
      }))
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zenmark-folder-${folder.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [notes, folders]);

  const handleDownload = (note, format) => {
    const safeTitle = note.title.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'note';

    if (format === 'md') {
      const blob = new Blob([note.content], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeTitle}.md`;
      link.click();
      URL.revokeObjectURL(url);
    } else if (format === 'txt') {
      const blob = new Blob([note.content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safeTitle}.txt`;
      link.click();
      URL.revokeObjectURL(url);
    }
  };

  // Import .md file
  const handleImportFile = useCallback(async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const content = await file.text();
      const title = file.name.replace(/\.md$|\.txt$/i, '') || 'Imported Note';
      const newNote = await createNewNote();
      const importedNote = {
        ...newNote,
        title,
        content,
        format: file.name.endsWith('.md') ? 'markdown' : 'text',
      };
      await saveNote(importedNote);
      setNotes(prev => [importedNote, ...prev]);
      setActiveNoteId(importedNote.id);
      setShowAbout(false);
    } catch (err) {
      console.error('Failed to import file:', err);
    }
    // Reset input
    event.target.value = '';
  }, []);

  // Export all notes as JSON backup
  const handleExportAll = useCallback(() => {
    const exportData = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      notes: notes.map(({ id, title, content, format, pinned, tags, createdAt, updatedAt }) => ({
        id, title, content, format, pinned, tags: tags || [], createdAt, updatedAt
      }))
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zenmark-backup-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, [notes]);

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
    } catch (err) {
      console.error('Failed to duplicate note:', err);
    }
  }, []);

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

  // Lock/Unlock note handlers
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
          title: `🔒 ${activeNote.title}`,
          updatedAt: new Date().toISOString(),
        };
        setNotes(prev => prev.map(n => n.id === lockedNote.id ? lockedNote : n));
        await saveNote(lockedNote);
      } else {
        // Decrypt the note content
        const decrypted = await decryptContent(activeNote.content, password);
        if (decrypted === null) {
          alert('Wrong password. Please try again.');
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
        setNotes(prev => prev.map(n => n.id === unlockedNote.id ? unlockedNote : n));
        await saveNote(unlockedNote);
      }
      setIsLockModalOpen(false);
    } catch (err) {
      console.error('Lock/unlock failed:', err);
      alert('Operation failed. Please try again.');
    }
  }, [activeNote, lockMode]);

  // Handle saving a shared note to user's notes
  const handleSaveSharedNote = useCallback(async (noteData) => {
    try {
      const newNote = await createNewNote(noteData.format || 'markdown', 'blank');
      const savedNote = {
        ...newNote,
        title: noteData.title || 'Shared Note',
        content: noteData.content || '',
      };
      await saveNote(savedNote);
      setNotes(prev => [savedNote, ...prev]);
      setActiveNoteId(savedNote.id);
      setViewingSharedNote(false);
      // Update URL to remove share path
      window.history.pushState({}, '', '/');
    } catch (err) {
      console.error('Failed to save shared note:', err);
    }
  }, []);

  // Handle returning home from shared view
  const handleGoHome = useCallback(() => {
    setViewingSharedNote(false);
    window.history.pushState({}, '', '/');
  }, []);

  // If viewing a shared note, render the viewer
  if (viewingSharedNote) {
    return (
      <SharedNoteViewer
        onSaveToNotes={handleSaveSharedNote}
        onGoHome={handleGoHome}
        theme={theme}
      />
    );
  }

  if (loading) {
    return <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center' }}>Loading ZenMark...</div>;
  }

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
          className={`sidebar ${isMobile ? 'mobile' : 'desktop'} ${isMobile && sidebarOpen ? 'open' : ''}`}
        >
          <Sidebar
            notes={notes}
            folders={folders}
            activeNoteId={activeNoteId}
            onSelectNote={(id) => {
              setActiveNoteId(id);
              if (isMobile) setSidebarOpen(false);
              setShowAbout(false);
            }}
            onCreateNote={handleCreateNote}
            onDeleteNote={handleDeleteNote}
            onTogglePin={handleTogglePin}
            onShowAbout={() => { setShowAbout(true); if (isMobile) setSidebarOpen(false); }}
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
            onUpdateNote={handleUpdateNote}
          />
        </div>
      )}

      {/* Show About Page, Welcome Screen, or Editor */}
      {showAbout ? (
        <AboutPage onBack={() => setShowAbout(false)} />
      ) : !activeNote ? (
        <WelcomeScreen
          onCreateNote={handleCreateNote}
          isMobile={isMobile}
          onOpenSidebar={() => setSidebarOpen(true)}
        />
      ) : (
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
          sidebarVisible={isMobile ? true : sidebarVisible}
          saveStatus={saveStatus}
          theme={theme}
          focusMode={focusMode}
          onToggleFocusMode={toggleFocusMode}
          onDuplicate={handleDuplicateNote}
          onPrint={handlePrint}
          isMobile={isMobile}
          onShare={() => setIsShareModalOpen(true)}
          onOpenShortcuts={() => setIsShortcutsOpen(true)}
          notes={notes}
          onNavigateToNote={(noteId) => {
            setActiveNoteId(noteId);
            if (isMobile) setSidebarOpen(false);
          }}
          onLockNote={handleLockNote}
          isLocked={activeNote?.locked || false}
          onCreateNote={handleCreateNote}
          onRestoreNote={handleRestoreNote}
          onDeleteNote={handleDeleteNote}
        />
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

      <Modal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
        title="Markdown & Keyboard Shortcuts Guide"
        actions={
          <button className="btn-primary" onClick={() => setIsShortcutsOpen(false)} style={{ minHeight: '40px', padding: '8px 16px' }}>Close Guide</button>
        }
      >
        <div style={{ maxHeight: '60vh', overflowY: 'auto', paddingRight: '4px' }}>
          <h4 style={{ marginBottom: '8px', color: 'var(--primary-color)' }}>Text Formatting</h4>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                <th style={{ padding: '6px 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Element</th>
                <th style={{ padding: '6px 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Markdown Syntax</th>
                <th style={{ padding: '6px 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Shortcut</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Bold</td>
                <td style={{ padding: '8px 0', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>**text**</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Ctrl+B</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Italic</td>
                <td style={{ padding: '8px 0', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>*text*</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Ctrl+I</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Strikethrough</td>
                <td style={{ padding: '8px 0', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>~~text~~</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Ctrl+Shift+S</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Heading</td>
                <td style={{ padding: '8px 0', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>## Heading</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Ctrl+H</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Blockquote</td>
                <td style={{ padding: '8px 0', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>&gt; text</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Ctrl+Shift+Q</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Inline Code</td>
                <td style={{ padding: '8px 0', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>`code`</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Ctrl+`</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Code Block</td>
                <td style={{ padding: '8px 0', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>```code```</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Ctrl+Shift+C</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Link</td>
                <td style={{ padding: '8px 0', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>[label](url)</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Ctrl+K</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Bullet List</td>
                <td style={{ padding: '8px 0', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>- item</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Ctrl+Shift+L</td>
              </tr>
            </tbody>
          </table>

          <h4 style={{ marginTop: '16px', marginBottom: '8px', color: 'var(--primary-color)' }}>Application Shortcuts</h4>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' }}>
                <th style={{ padding: '6px 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Action</th>
                <th style={{ padding: '6px 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Shortcut</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Create New Note</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Alt+N</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Save Note manually</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Ctrl+S / Cmd+S</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                <td style={{ padding: '8px 0', fontSize: '0.9rem' }}>Toggle Light/Dark Theme</td>
                <td style={{ padding: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Alt+T</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}

export default App;
