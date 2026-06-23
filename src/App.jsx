import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Menu, X } from 'lucide-react';
import Sidebar from './components/Sidebar';
import Editor from './components/Editor';
import AboutPage from './components/AboutPage';
import WelcomeScreen from './components/WelcomeScreen';
import SharedNoteViewer from './components/SharedNoteViewer';
import ShareModal from './components/ShareModal';
import { initDB, getAllNotes, createNewNote, saveNote, deleteNote } from './lib/storage';
import { isShareRoute } from './lib/sharing';
import Modal from './components/Modal';

function App() {
  const [notes, setNotes] = useState([]);
  const [activeNoteId, setActiveNoteId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false); // Mobile sidebar
  const [sidebarVisible, setSidebarVisible] = useState(true); // Desktop sidebar toggle
  const [loading, setLoading] = useState(true);
  const [showAbout, setShowAbout] = useState(false);
  const [saveStatus, setSaveStatus] = useState('saved');
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [theme, setTheme] = useState(() => {
    return localStorage.getItem('zenmark-theme') || 'dark';
  });
  const saveTimeoutRef = useRef(null);
  const editorRef = useRef(null);

  // Modal State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState(null);

  // Share State
  const [viewingSharedNote, setViewingSharedNote] = useState(isShareRoute());
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  // Tags Filter State
  const [selectedTag, setSelectedTag] = useState(null);

  // Shortcuts Modal State
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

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

  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('zenmark-theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  }, []);

  // Load notes on mount
  useEffect(() => {
    const loadNotes = async () => {
      try {
        await initDB();
        const savedNotes = await getAllNotes();
        savedNotes.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        setNotes(savedNotes);
        if (savedNotes.length > 0) {
          setActiveNoteId(savedNotes[0].id);
        }
      } catch (err) {
        console.error("Failed to load notes", err);
      } finally {
        setLoading(false);
      }
    };
    loadNotes();
  }, []);

  const handleCreateNote = useCallback(async (template = 'blank') => {
    try {
      const newNote = await createNewNote('markdown', template);
      setNotes(prev => [newNote, ...prev]);
      setActiveNoteId(newNote.id);
      setShowAbout(false);
      if (window.innerWidth < 768) setSidebarOpen(false);
    } catch (err) {
      console.error("Failed to create note:", err);
    }
  }, []);

  const handleUpdateNote = useCallback(async (updatedNote) => {
    setSaveStatus('unsaved');

    // Clear previous timeout
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    // Update state immediately for responsiveness
    setNotes(prev => prev.map((note) =>
      note.id === updatedNote.id ? updatedNote : note
    ));

    // Debounced save (300ms after last keystroke)
    saveTimeoutRef.current = setTimeout(async () => {
      setSaveStatus('saving');
      try {
        await saveNote(updatedNote);
        setSaveStatus('saved');
      } catch (err) {
        console.error("Failed to save note:", err);
        setSaveStatus('unsaved');
      }
    }, 300);
  }, []);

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

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ctrl+S or Cmd+S - Save
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleForceSave();
      }
      // Alt+N - New note (using Alt to avoid browser's Ctrl+N)
      if (e.altKey && e.key === 'n') {
        e.preventDefault();
        handleCreateNote();
      }
      // Alt+T - Toggle theme
      if (e.altKey && e.key === 't') {
        e.preventDefault();
        toggleTheme();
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
      await deleteNote(noteToDelete);
      const newNotes = notes.filter(n => n.id !== noteToDelete);
      setNotes(newNotes);
      if (activeNoteId === noteToDelete) {
        setActiveNoteId(newNotes.length > 0 ? newNotes[0].id : null);
      }
      setIsDeleteModalOpen(false);
      setNoteToDelete(null);
    }
  };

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
      notes: notes.map(({ id, title, content, format, pinned, createdAt, updatedAt }) => ({
        id, title, content, format, pinned, createdAt, updatedAt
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
    setFocusMode(prev => !prev);
    if (!focusMode) {
      setSidebarVisible(false);
    }
  }, [focusMode]);

  const activeNote = notes.find(n => n.id === activeNoteId);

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
        />
      )}

      <ShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        note={activeNote}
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
