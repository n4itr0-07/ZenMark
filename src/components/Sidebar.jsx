import React, { useState, useRef, useMemo } from 'react';
import { Plus, Trash2, Search, FileText, Github, Info, Pin, Sun, Moon, Upload, Download, ChevronDown, FileEdit, CheckSquare, BookOpen, FolderOpen, Code, X, Tag, Folder, FolderPlus, ChevronRight, Edit2, RotateCcw } from 'lucide-react';
const TAG_COLORS = [
    '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b',
    '#10b981', '#ef4444', '#06b6d4', '#f97316',
];

const getTagColor = (tag) => {
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
        hash = tag.charCodeAt(i) + ((hash << 5) - hash);
    }
    return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
};

const FolderNode = ({
    folder,
    depth,
    folders,
    notes,
    activeNoteId,
    expandedFolders,
    onToggleFolder,
    editingFolderId,
    editingFolderName,
    onStartRename,
    onRenameChange,
    onRenameSubmit,
    onRenameCancel,
    onCreateSubfolder,
    onDeleteFolder,
    onExportFolder,
    onSelectNote,
    onDeleteNote,
    onTogglePin,
    onMoveNote,
    onMoveFolder,
    formatDate,
    getTagColor,
    noteUncheckedTaskCounts
}) => {
    const isExpanded = expandedFolders.includes(folder.id);
    const isEditing = editingFolderId === folder.id;
    
    const childFolders = folders.filter(f => f.parentId === folder.id).sort((a, b) => a.name.localeCompare(b.name));
    const childNotes = notes.filter(n => n.folderId === folder.id && !n.deletedAt).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            onRenameSubmit(folder.id);
        } else if (e.key === 'Escape') {
            onRenameCancel();
        }
    };

    return (
        <div 
            className="folder-node" 
            style={{ display: 'flex', flexDirection: 'column' }}
            onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.classList.add('drag-over');
            }}
            onDragLeave={(e) => {
                e.stopPropagation();
                e.currentTarget.classList.remove('drag-over');
            }}
            onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.classList.remove('drag-over');
                try {
                    const data = JSON.parse(e.dataTransfer.getData('text/plain'));
                    if (data.type === 'note') {
                        onMoveNote(data.id, folder.id);
                    } else if (data.type === 'folder') {
                        onMoveFolder(data.id, folder.id);
                    }
                } catch (err) {
                    console.error(err);
                }
            }}
        >
            <div 
                className="folder-item"
                draggable
                onDragStart={(e) => {
                    e.stopPropagation();
                    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'folder', id: folder.id }));
                }}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '8px 10px 8px ' + (depth * 12 + 10) + 'px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    color: 'var(--text-secondary)',
                    transition: 'all 0.2s',
                    position: 'relative',
                }}
            >
                <div 
                    onClick={(e) => { e.stopPropagation(); onToggleFolder(folder.id); }}
                    style={{ display: 'flex', alignItems: 'center', marginRight: '6px', opacity: 0.7 }}
                >
                    {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </div>
                
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0, overflow: 'hidden' }}>
                    {isExpanded ? <FolderOpen size={16} color="var(--primary-color)" /> : <Folder size={16} color="var(--primary-color)" />}
                    
                    {isEditing ? (
                        <input
                            type="text"
                            value={editingFolderName}
                            onChange={(e) => onRenameChange(e.target.value)}
                            onBlur={() => onRenameSubmit(folder.id)}
                            onKeyDown={handleKeyDown}
                            autoFocus
                            onClick={(e) => e.stopPropagation()}
                            style={{
                                background: 'var(--bg-sidebar)',
                                border: '1px solid var(--primary-color)',
                                borderRadius: '4px',
                                color: 'var(--text-primary)',
                                padding: '2px 6px',
                                fontSize: '0.9rem',
                                width: '100%',
                                outline: 'none'
                            }}
                        />
                    ) : (
                        <span 
                            onClick={(e) => { e.stopPropagation(); onToggleFolder(folder.id); }}
                            className="folder-name" 
                            style={{ fontSize: '0.9rem', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1, minWidth: 0 }}
                        >
                            {folder.name}
                        </span>
                    )}
                </div>

                {!isEditing && (
                    <div className="folder-actions" style={{ display: 'flex', gap: '2px', marginLeft: '6px' }}>
                        <button
                            className="icon-btn"
                            style={{ padding: '3px', opacity: 0.5 }}
                            onClick={(e) => { e.stopPropagation(); onCreateSubfolder(folder.id); }}
                            title="New Subfolder"
                        >
                            <FolderPlus size={12} />
                        </button>
                        <button
                            className="icon-btn"
                            style={{ padding: '3px', opacity: 0.5 }}
                            onClick={(e) => { e.stopPropagation(); onStartRename(folder.id, folder.name); }}
                            title="Rename"
                        >
                            <Edit2 size={12} />
                        </button>
                        <button
                            className="icon-btn"
                            style={{ padding: '3px', opacity: 0.5 }}
                            onClick={(e) => { e.stopPropagation(); onExportFolder(folder.id); }}
                            title="Export Folder"
                        >
                            <Download size={12} />
                        </button>
                        <button
                            className="icon-btn"
                            style={{ padding: '3px', opacity: 0.5 }}
                            onClick={(e) => { e.stopPropagation(); onDeleteFolder(folder.id); }}
                            title="Delete"
                        >
                            <Trash2 size={12} />
                        </button>
                    </div>
                )}
            </div>

            {isExpanded && (
                <div className="folder-children">
                    {childFolders.map(child => (
                        <FolderNode
                            key={child.id}
                            folder={child}
                            depth={depth + 1}
                            folders={folders}
                            notes={notes}
                            activeNoteId={activeNoteId}
                            expandedFolders={expandedFolders}
                            onToggleFolder={onToggleFolder}
                            editingFolderId={editingFolderId}
                            editingFolderName={editingFolderName}
                            onStartRename={onStartRename}
                            onRenameChange={onRenameChange}
                            onRenameSubmit={onRenameSubmit}
                            onRenameCancel={onRenameCancel}
                            onCreateSubfolder={onCreateSubfolder}
                            onDeleteFolder={onDeleteFolder}
                            onExportFolder={onExportFolder}
                            onSelectNote={onSelectNote}
                            onDeleteNote={onDeleteNote}
                            onTogglePin={onTogglePin}
                            onMoveNote={onMoveNote}
                            onMoveFolder={onMoveFolder}
                            formatDate={formatDate}
                            getTagColor={getTagColor}
                            noteUncheckedTaskCounts={noteUncheckedTaskCounts}
                        />
                    ))}
                    
                    {childNotes.map(note => (
                        <div
                            key={note.id}
                            className={`file-item ${note.id === activeNoteId ? 'active' : ''}`}
                            onClick={() => onSelectNote(note.id)}
                            draggable
                            onDragStart={(e) => {
                                e.stopPropagation();
                                e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'note', id: note.id }));
                            }}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                padding: '8px 10px 8px ' + ((depth + 1) * 12 + 10) + 'px',
                                margin: '2px 8px 2px 0',
                                borderRadius: '6px',
                                cursor: 'pointer',
                                transition: 'all 0.2s',
                            }}
                        >
                            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                <FileText size={14} />
                                {note.pinned && (
                                    <Pin
                                        size={7}
                                        style={{
                                            position: 'absolute',
                                            top: -3,
                                            right: -3,
                                            color: 'var(--warning)',
                                            fill: 'var(--warning)'
                                        }}
                                    />
                                )}
                            </div>
                            <div style={{ flex: 1, marginLeft: '8px', overflow: 'hidden', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <div className="file-name" style={{ fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{note.title || 'Untitled Note'}</div>
                                {noteUncheckedTaskCounts && noteUncheckedTaskCounts[note.id] > 0 && (
                                    <span className="task-count-badge" style={{
                                        background: 'var(--primary-color)',
                                        color: '#fff',
                                        fontSize: '0.65rem',
                                        fontWeight: 600,
                                        padding: '1px 4px',
                                        borderRadius: '8px',
                                        flexShrink: 0
                                    }}>
                                        {noteUncheckedTaskCounts[note.id]}
                                    </span>
                                )}
                            </div>
                            <div className="file-actions" style={{ display: 'flex', gap: '2px' }}>
                                <button
                                    className="icon-btn"
                                    style={{
                                        padding: '2px',
                                        opacity: note.pinned ? 1 : 0.4,
                                        color: note.pinned ? 'var(--warning)' : 'var(--text-muted)'
                                    }}
                                    onClick={(e) => { e.stopPropagation(); onTogglePin(note.id); }}
                                    title={note.pinned ? 'Unpin Note' : 'Pin Note'}
                                >
                                    <Pin size={10} style={note.pinned ? { fill: 'var(--warning)' } : {}} />
                                </button>
                                <button
                                    className="icon-btn"
                                    style={{ padding: '2px', opacity: 0.4 }}
                                    onClick={(e) => { e.stopPropagation(); onDeleteNote(note.id); }}
                                    title="Delete Note"
                                >
                                    <Trash2 size={10} />
                                </button>
                            </div>
                        </div>
                    ))}
                    
                    {childFolders.length === 0 && childNotes.length === 0 && (
                        <div style={{ padding: '6px 10px 6px ' + ((depth + 1) * 12 + 14) + 'px', fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                            Empty folder
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

const Sidebar = ({ notes, folders = [], activeNoteId, onSelectNote, onCreateNote, onDeleteNote, onTogglePin, onShowAbout, theme, onToggleTheme, onImportFile, onExportAll, onCloseSidebar, isMobile, selectedTag, onSelectTag, onCreateFolder, onRenameFolder, onDeleteFolder, onMoveNote, onMoveFolder, onExportFolder, onRestoreNote, onUpdateNote }) => {
    const [search, setSearch] = useState('');
    const [activeSidebarView, setActiveSidebarView] = useState('files');
    const [trashExpanded, setTrashExpanded] = useState(false);
    const [showTemplates, setShowTemplates] = useState(false);
    const fileInputRef = useRef(null);

    const [expandedFolders, setExpandedFolders] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('zenmark-expanded-folders') || '[]');
        } catch {
            return [];
        }
    });
    const [editingFolderId, setEditingFolderId] = useState(null);
    const [editingFolderName, setEditingFolderName] = useState('');

    const toggleFolder = (folderId) => {
        setExpandedFolders(prev => {
            const next = prev.includes(folderId) ? prev.filter(id => id !== folderId) : [...prev, folderId];
            localStorage.setItem('zenmark-expanded-folders', JSON.stringify(next));
            return next;
        });
    };

    const handleStartRename = (folderId, currentName) => {
        setEditingFolderId(folderId);
        setEditingFolderName(currentName);
    };

    const handleRenameSubmit = (folderId) => {
        if (editingFolderName.trim()) {
            onRenameFolder(folderId, editingFolderName.trim());
        }
        setEditingFolderId(null);
        setEditingFolderName('');
    };

    const handleRenameCancel = () => {
        setEditingFolderId(null);
        setEditingFolderName('');
    };

    const handleCreateNewFolder = async (parentId = null) => {
        const newFolder = await onCreateFolder('New Folder', parentId);
        if (newFolder) {
            if (parentId && !expandedFolders.includes(parentId)) {
                toggleFolder(parentId);
            }
            setEditingFolderId(newFolder.id);
            setEditingFolderName('New Folder');
        }
    };

    const templates = [
        { id: 'blank', name: 'Blank Note', icon: FileText },
        { id: 'meeting', name: 'Meeting Notes', icon: FileEdit },
        { id: 'todo', name: 'To-Do List', icon: CheckSquare },
        { id: 'journal', name: 'Daily Journal', icon: BookOpen },
        { id: 'project', name: 'Project Doc', icon: FolderOpen },
        { id: 'code', name: 'Code Snippet', icon: Code },
    ];

    const allTags = useMemo(() => {
        const tagsSet = new Set();
        notes.forEach(note => {
            if (note.deletedAt) return;
            if (Array.isArray(note.tags)) {
                note.tags.forEach(tag => {
                    if (tag && tag.trim()) {
                        tagsSet.add(tag.trim().toLowerCase());
                    }
                });
            }
        });
        return Array.from(tagsSet).sort();
    }, [notes]);

    const filteredNotes = useMemo(() => {
        const searchLower = search.toLowerCase();
        return notes
            .filter(note => {
                if (note.deletedAt) return false;
                const matchesSearch = !search ||
                    note.title.toLowerCase().includes(searchLower) ||
                    note.content.toLowerCase().includes(searchLower) ||
                    (Array.isArray(note.tags) && note.tags.some(t => t.toLowerCase().includes(searchLower)));
                const matchesTag = !selectedTag ||
                    (Array.isArray(note.tags) && note.tags.includes(selectedTag));
                return matchesSearch && matchesTag;
            })
            .sort((a, b) => {
                if (a.pinned && !b.pinned) return -1;
                if (!a.pinned && b.pinned) return 1;
                return new Date(b.updatedAt) - new Date(a.updatedAt);
            });
    }, [notes, search, selectedTag]);

    const activeNotes = useMemo(() => notes.filter(n => !n.deletedAt), [notes]);

    const trashedNotes = useMemo(() => notes.filter(n => n.deletedAt), [notes]);

    const noteUncheckedTaskCounts = useMemo(() => {
        const counts = {};
        const checkboxRegex = /^(\s*([-*+]|\d+\.)\s+\[)([ xX])(\]\s+(.*))$/;
        
        notes.forEach(note => {
            if (note.deletedAt) return;
            const lines = note.content.split('\n');
            let count = 0;
            let inCodeBlock = false;
            
            lines.forEach(line => {
                const trimmed = line.trim();
                if (trimmed.startsWith('```')) {
                    inCodeBlock = !inCodeBlock;
                }
                if (!inCodeBlock) {
                    const match = line.match(checkboxRegex);
                    if (match) {
                        const status = match[3];
                        if (status === ' ' || status === '') {
                            count++;
                        }
                    }
                }
            });
            if (count > 0) {
                counts[note.id] = count;
            }
        });
        return counts;
    }, [notes]);

    const noteTasks = useMemo(() => {
        const tasksByNote = [];
        const checkboxRegex = /^(\s*([-*+]|\d+\.)\s+\[)([ xX])(\]\s+(.*))$/;
        const searchLower = search.toLowerCase();
        
        activeNotes.forEach(note => {
            const matchesTag = !selectedTag || (Array.isArray(note.tags) && note.tags.includes(selectedTag));
            if (!matchesTag) return;

            const lines = note.content.split('\n');
            let checkboxIndex = 0;
            let inCodeBlock = false;
            const uncheckedTasks = [];
            
            lines.forEach(line => {
                const trimmed = line.trim();
                if (trimmed.startsWith('```')) {
                    inCodeBlock = !inCodeBlock;
                }
                
                if (!inCodeBlock) {
                    const match = line.match(checkboxRegex);
                    if (match) {
                        const status = match[3];
                        if (status === ' ' || status === '') {
                            const taskText = match[5].trim();
                            const matchesSearch = !search || 
                                note.title.toLowerCase().includes(searchLower) ||
                                taskText.toLowerCase().includes(searchLower);
                                
                            if (matchesSearch) {
                                uncheckedTasks.push({
                                    text: taskText,
                                    checkboxIndex: checkboxIndex
                                });
                            }
                        }
                        checkboxIndex++;
                    }
                }
            });
            
            if (uncheckedTasks.length > 0) {
                tasksByNote.push({
                    noteId: note.id,
                    noteTitle: note.title || 'Untitled Note',
                    tasks: uncheckedTasks,
                    note: note
                });
            }
        });
        return tasksByNote;
    }, [activeNotes, search, selectedTag]);

    const toggleCheckboxInMarkdown = (markdown, targetIndex) => {
        const lines = markdown.split('\n');
        let currentIndex = 0;
        let inCodeBlock = false;
        const checkboxRegex = /^(\s*([-*+]|\d+\.)\s+\[)([ xX])(\]\s+(.*))$/;
        
        const newLines = lines.map(line => {
            const trimmed = line.trim();
            if (trimmed.startsWith('```')) {
                inCodeBlock = !inCodeBlock;
            }
            
            if (!inCodeBlock) {
                const match = line.match(checkboxRegex);
                if (match) {
                    if (currentIndex === targetIndex) {
                        const currentStatus = match[3];
                        const newStatus = (currentStatus === ' ' || currentStatus === '') ? 'x' : ' ';
                        line = `${match[1]}${newStatus}${match[4]}`;
                    }
                    currentIndex++;
                }
            }
            return line;
        });
        return newLines.join('\n');
    };

    const handleToggleTaskFromSidebar = (note, checkboxIndex) => {
        const updatedContent = toggleCheckboxInMarkdown(note.content, checkboxIndex);
        onUpdateNote({
            ...note,
            content: updatedContent
        });
    };

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins} min ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays} days ago`;

        return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
    };

    const handleCreateFromTemplate = (templateId) => {
        onCreateNote(templateId);
        setShowTemplates(false);
    };

    return (
        <aside style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%', background: 'var(--bg-sidebar)' }}>
            <div className="sidebar-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px', borderBottom: '1px solid var(--border-subtle)' }}>
                <div className="sidebar-heading" style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>ZenMark</div>
                <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                    <button
                        className="icon-btn"
                        onClick={onToggleTheme}
                        title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                    >
                        {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                    </button>
                    <button
                        className="icon-btn"
                        onClick={() => handleCreateNewFolder(null)}
                        title="New Folder"
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                        <FolderPlus size={18} />
                    </button>
                    <div style={{ position: 'relative' }}>
                        <button
                            className="icon-btn active"
                            onClick={() => setShowTemplates(!showTemplates)}
                            title="New Note (Alt+N)"
                            style={{ display: 'flex', alignItems: 'center', gap: '2px' }}
                        >
                            <Plus size={20} />
                            <ChevronDown size={12} />
                        </button>
                        {showTemplates && (
                            <>
                                <div
                                    style={{ position: 'fixed', inset: 0, zIndex: 98 }}
                                    onClick={() => setShowTemplates(false)}
                                />
                                <div style={{
                                    position: 'absolute',
                                    top: '100%',
                                    right: 0,
                                    marginTop: '4px',
                                    background: 'var(--bg-card)',
                                    border: '1px solid var(--border-subtle)',
                                    borderRadius: '8px',
                                    boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
                                    zIndex: 99,
                                    minWidth: '160px',
                                    overflow: 'hidden',
                                }}>
                                    {templates.map((t) => (
                                        <button
                                            key={t.id}
                                            onClick={() => handleCreateFromTemplate(t.id)}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '10px',
                                                width: '100%',
                                                padding: '10px 14px',
                                                border: 'none',
                                                background: 'transparent',
                                                color: 'var(--text-primary)',
                                                cursor: 'pointer',
                                                fontSize: '0.9rem',
                                                textAlign: 'left',
                                            }}
                                            onMouseEnter={(e) => e.target.style.background = 'var(--bg-sidebar)'}
                                            onMouseLeave={(e) => e.target.style.background = 'transparent'}
                                        >
                                            <t.icon size={16} color="var(--text-secondary)" />
                                            {t.name}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            <div style={{ padding: '0 12px', marginTop: '12px' }}>
                <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    background: 'var(--bg-card)',
                    borderRadius: '6px',
                    padding: '6px 10px',
                    border: '1px solid var(--border-subtle)'
                }}>
                    <Search size={14} color="var(--text-muted)" />
                    <input
                        type="text"
                        placeholder="Search notes..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        style={{
                            background: 'transparent',
                            border: 'none',
                            marginLeft: '8px',
                            color: 'var(--text-primary)',
                            width: '100%',
                            outline: 'none',
                            fontSize: '0.9rem'
                        }}
                    />
                    {search && (
                        <button
                            className="icon-btn"
                            onClick={() => setSearch('')}
                            style={{ padding: '2px', flexShrink: 0 }}
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>
            </div>

            {/* Tags list */}
            {allTags.length > 0 && (
                <div className="tag-filter-bar">
                    <button
                        className={`tag-filter-chip ${!selectedTag ? 'active' : ''}`}
                        onClick={() => onSelectTag(null)}
                    >
                        All
                    </button>
                    {allTags.map(tag => {
                        const isActive = tag === selectedTag;
                        return (
                            <button
                                key={tag}
                                className={`tag-filter-chip ${isActive ? 'active' : ''}`}
                                onClick={() => onSelectTag(isActive ? null : tag)}
                                style={{
                                    '--chip-color': getTagColor(tag),
                                }}
                            >
                                <span
                                    className="tag-dot"
                                    style={{ background: getTagColor(tag) }}
                                />
                                {tag}
                            </button>
                        );
                    })}
                </div>
            )}
            {/* Tab Switcher */}
            <div className="sidebar-tabs" style={{ display: 'flex', borderBottom: '1px solid var(--border-subtle)', margin: '8px 12px', flexShrink: 0 }}>
                <button
                    className={`sidebar-tab ${activeSidebarView === 'files' ? 'active' : ''}`}
                    onClick={() => setActiveSidebarView('files')}
                    style={{
                        flex: 1,
                        background: 'transparent',
                        border: 'none',
                        borderBottom: activeSidebarView === 'files' ? '2px solid var(--primary-color)' : '2px solid transparent',
                        color: activeSidebarView === 'files' ? 'var(--text-primary)' : 'var(--text-muted)',
                        padding: '8px 0',
                        fontSize: '0.9rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                    }}
                >
                    Files
                </button>
                <button
                    className={`sidebar-tab ${activeSidebarView === 'tasks' ? 'active' : ''}`}
                    onClick={() => setActiveSidebarView('tasks')}
                    style={{
                        flex: 1,
                        background: 'transparent',
                        border: 'none',
                        borderBottom: activeSidebarView === 'tasks' ? '2px solid var(--primary-color)' : '2px solid transparent',
                        color: activeSidebarView === 'tasks' ? 'var(--text-primary)' : 'var(--text-muted)',
                        padding: '8px 0',
                        fontSize: '0.9rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                    }}
                >
                    Tasks
                </button>
            </div>

            {activeSidebarView === 'tasks' ? (
                <div className="tasks-view" style={{ padding: '12px', flex: 1, overflow: 'auto' }}>
                    {noteTasks.length === 0 ? (
                        <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                            No unchecked tasks!
                        </div>
                    ) : (
                        noteTasks.map(group => (
                            <div key={group.noteId} style={{ marginBottom: '16px' }}>
                                <div 
                                    onClick={() => {
                                        onSelectNote(group.noteId);
                                        if (isMobile) onCloseSidebar();
                                    }}
                                    style={{ 
                                        fontWeight: 600, 
                                        fontSize: '0.85rem', 
                                        color: 'var(--primary-color)', 
                                        cursor: 'pointer',
                                        marginBottom: '8px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px'
                                    }}
                                    className="task-note-title"
                                >
                                    <FileText size={12} />
                                    <span>{group.noteTitle}</span>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingLeft: '8px' }}>
                                    {group.tasks.map((task, idx) => (
                                        <label 
                                            key={idx} 
                                            style={{ 
                                                display: 'flex', 
                                                alignItems: 'flex-start', 
                                                gap: '8px', 
                                                fontSize: '0.85rem', 
                                                color: 'var(--text-secondary)',
                                                cursor: 'pointer',
                                                padding: '4px 6px',
                                                borderRadius: '4px',
                                                transition: 'background 0.2s',
                                            }}
                                            className="task-item-row"
                                        >
                                            <input 
                                                type="checkbox" 
                                                checked={false} 
                                                onChange={() => handleToggleTaskFromSidebar(group.note, task.checkboxIndex)}
                                                style={{ marginTop: '2px', cursor: 'pointer' }}
                                            />
                                            <span style={{ lineHeight: 1.4 }}>{task.text}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            ) : (
                <div 
                    className="file-list" 
                    style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column' }}
                    onDragOver={(e) => {
                        e.preventDefault();
                    }}
                    onDrop={(e) => {
                        e.preventDefault();
                        if (e.target === e.currentTarget || e.target.classList.contains('file-list')) {
                            try {
                                const data = JSON.parse(e.dataTransfer.getData('text/plain'));
                                if (data.type === 'note') {
                                    onMoveNote(data.id, null);
                                } else if (data.type === 'folder') {
                                    onMoveFolder(data.id, null);
                                }
                            } catch (err) {
                                console.error(err);
                            }
                        }
                    }}
                >
                    {search || selectedTag ? (
                    <>
                        {filteredNotes.length === 0 && (
                            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                                No notes found
                            </div>
                        )}
                        {filteredNotes.map(note => (
                            <div
                                key={note.id}
                                className={`file-item ${note.id === activeNoteId ? 'active' : ''}`}
                                onClick={() => onSelectNote(note.id)}
                                draggable
                                onDragStart={(e) => {
                                    e.stopPropagation();
                                    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'note', id: note.id }));
                                }}
                            >
                                <div style={{ position: 'relative' }}>
                                    <FileText size={16} />
                                    {note.pinned && (
                                        <Pin
                                            size={8}
                                            style={{
                                                position: 'absolute',
                                                top: -4,
                                                right: -4,
                                                color: 'var(--warning)',
                                                fill: 'var(--warning)'
                                            }}
                                        />
                                    )}
                                </div>
                                <div style={{ flex: 1, marginLeft: '10px', overflow: 'hidden' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <div className="file-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{note.title || 'Untitled Note'}</div>
                                        {noteUncheckedTaskCounts[note.id] > 0 && (
                                            <span className="task-count-badge" style={{
                                                background: 'var(--primary-color)',
                                                color: '#fff',
                                                fontSize: '0.7rem',
                                                fontWeight: 600,
                                                padding: '1px 5px',
                                                borderRadius: '10px',
                                                flexShrink: 0
                                            }}>
                                                {noteUncheckedTaskCounts[note.id]}
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                            {formatDate(note.updatedAt)}
                                        </span>
                                        {Array.isArray(note.tags) && note.tags.length > 0 && (
                                            <div style={{ display: 'flex', gap: '3px', overflow: 'hidden' }}>
                                                {note.tags.slice(0, 3).map(tag => (
                                                    <span
                                                        key={tag}
                                                        className="tag-mini"
                                                        style={{ '--tag-color': getTagColor(tag) }}
                                                    >
                                                        {tag}
                                                    </span>
                                                ))}
                                                {note.tags.length > 3 && (
                                                    <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                                                        +{note.tags.length - 3}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div style={{ display: 'flex', gap: '2px' }}>
                                    <button
                                        className="icon-btn"
                                        style={{
                                            padding: '4px',
                                            opacity: note.pinned ? 1 : 0.5,
                                            color: note.pinned ? 'var(--warning)' : 'var(--text-muted)'
                                        }}
                                        onClick={(e) => { e.stopPropagation(); onTogglePin(note.id); }}
                                        title={note.pinned ? 'Unpin Note' : 'Pin Note'}
                                    >
                                        <Pin size={12} style={note.pinned ? { fill: 'var(--warning)' } : {}} />
                                    </button>
                                    <button
                                        className="icon-btn"
                                        style={{ padding: '4px', opacity: 0.6 }}
                                        onClick={(e) => { e.stopPropagation(); onDeleteNote(note.id); }}
                                        title="Delete Note"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </>
                ) : (
                    <>
                        {folders.length === 0 && notes.length === 0 && (
                            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                                No notes or folders yet
                            </div>
                        )}
                        
                        {folders
                            .filter(f => !f.parentId || !folders.some(parent => parent.id === f.parentId))
                            .sort((a, b) => a.name.localeCompare(b.name))
                            .map(folder => (
                                <FolderNode
                                    key={folder.id}
                                    folder={folder}
                                    depth={0}
                                    folders={folders}
                                    notes={notes}
                                    activeNoteId={activeNoteId}
                                    expandedFolders={expandedFolders}
                                    onToggleFolder={toggleFolder}
                                    editingFolderId={editingFolderId}
                                    editingFolderName={editingFolderName}
                                    onStartRename={handleStartRename}
                                    onRenameChange={setEditingFolderName}
                                    onRenameSubmit={handleRenameSubmit}
                                    onRenameCancel={handleRenameCancel}
                                    onCreateSubfolder={(parentId) => handleCreateNewFolder(parentId)}
                                    onDeleteFolder={onDeleteFolder}
                                    onExportFolder={onExportFolder}
                                    onSelectNote={onSelectNote}
                                    onDeleteNote={onDeleteNote}
                                    onTogglePin={onTogglePin}
                                    onMoveNote={onMoveNote}
                                    onMoveFolder={onMoveFolder}
                                    formatDate={formatDate}
                                    getTagColor={getTagColor}
                                    noteUncheckedTaskCounts={noteUncheckedTaskCounts}
                                />
                            ))
                        }

                        {notes
                            .filter(n => !n.deletedAt && (!n.folderId || !folders.some(f => f.id === n.folderId)))
                            .sort((a, b) => {
                                if (a.pinned && !b.pinned) return -1;
                                if (!a.pinned && b.pinned) return 1;
                                return new Date(b.updatedAt) - new Date(a.updatedAt);
                            })
                            .map(note => (
                                <div
                                    key={note.id}
                                    className={`file-item ${note.id === activeNoteId ? 'active' : ''}`}
                                    onClick={() => onSelectNote(note.id)}
                                    draggable
                                    onDragStart={(e) => {
                                        e.stopPropagation();
                                        e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'note', id: note.id }));
                                    }}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        padding: '10px 12px',
                                        margin: '2px 8px 2px 12px',
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s',
                                    }}
                                >
                                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                                        <FileText size={16} />
                                        {note.pinned && (
                                            <Pin
                                                size={8}
                                                style={{
                                                    position: 'absolute',
                                                    top: -4,
                                                    right: -4,
                                                    color: 'var(--warning)',
                                                    fill: 'var(--warning)'
                                                }}
                                            />
                                        )}
                                    </div>
                                    <div style={{ flex: 1, marginLeft: '10px', overflow: 'hidden' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <div className="file-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{note.title || 'Untitled Note'}</div>
                                            {noteUncheckedTaskCounts[note.id] > 0 && (
                                                <span className="task-count-badge" style={{
                                                    background: 'var(--primary-color)',
                                                    color: '#fff',
                                                    fontSize: '0.7rem',
                                                    fontWeight: 600,
                                                    padding: '1px 5px',
                                                    borderRadius: '10px',
                                                    flexShrink: 0
                                                }}>
                                                    {noteUncheckedTaskCounts[note.id]}
                                                </span>
                                            )}
                                        </div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                                {formatDate(note.updatedAt)}
                                            </span>
                                            {Array.isArray(note.tags) && note.tags.length > 0 && (
                                                <div style={{ display: 'flex', gap: '3px', overflow: 'hidden' }}>
                                                    {note.tags.slice(0, 3).map(tag => (
                                                        <span
                                                            key={tag}
                                                            className="tag-mini"
                                                            style={{ '--tag-color': getTagColor(tag) }}
                                                        >
                                                            {tag}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: '2px' }}>
                                        <button
                                            className="icon-btn"
                                            style={{
                                                padding: '4px',
                                                opacity: note.pinned ? 1 : 0.5,
                                                color: note.pinned ? 'var(--warning)' : 'var(--text-muted)'
                                            }}
                                            onClick={(e) => { e.stopPropagation(); onTogglePin(note.id); }}
                                            title={note.pinned ? 'Unpin Note' : 'Pin Note'}
                                        >
                                            <Pin size={12} style={note.pinned ? { fill: 'var(--warning)' } : {}} />
                                        </button>
                                        <button
                                            className="icon-btn"
                                            style={{ padding: '4px', opacity: 0.6 }}
                                            onClick={(e) => { e.stopPropagation(); onDeleteNote(note.id); }}
                                            title="Delete Note"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                </div>
                            ))
                        }

                        {(folders.length > 0 || notes.length > 0) && (
                            <div
                                onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.borderColor = 'var(--primary-color)'; e.currentTarget.style.background = 'rgba(59, 130, 246, 0.08)'; }}
                                onDragLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-subtle)'; e.currentTarget.style.background = 'transparent'; }}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    e.currentTarget.style.borderColor = 'var(--border-subtle)';
                                    e.currentTarget.style.background = 'transparent';
                                    try {
                                        const data = JSON.parse(e.dataTransfer.getData('text/plain'));
                                        if (data.type === 'note') {
                                            onMoveNote(data.id, null);
                                        } else if (data.type === 'folder') {
                                            onMoveFolder(data.id, null);
                                        }
                                    } catch (err) {
                                        console.error(err);
                                    }
                                }}
                                style={{
                                    padding: '8px 12px',
                                    margin: '12px',
                                    border: '1px dashed var(--border-subtle)',
                                    borderRadius: '6px',
                                    textAlign: 'center',
                                    fontSize: '0.75rem',
                                    color: 'var(--text-muted)',
                                    cursor: 'default',
                                    transition: 'all 0.2s',
                                    flexShrink: 0,
                                }}
                            >
                                Drop here to move to root
                            </div>
                        )}

                        {/* Trash Section */}
                        {trashedNotes.length > 0 && (
                            <div className="trash-section" style={{ marginTop: 'auto', flexShrink: 0 }}>
                                <div 
                                    onClick={() => setTrashExpanded(!trashExpanded)}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        padding: '10px 12px',
                                        margin: '8px 8px 2px 12px',
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        color: 'var(--text-muted)',
                                        fontWeight: 500,
                                        fontSize: '0.85rem',
                                        transition: 'background 0.2s',
                                    }}
                                    className="trash-header-item"
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', marginRight: '6px', opacity: 0.7 }}>
                                        {trashExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                                        <Trash2 size={14} color="var(--text-muted)" />
                                        <span>Trash ({trashedNotes.length})</span>
                                    </div>
                                </div>
                                
                                {trashExpanded && (
                                    <div className="trash-list" style={{ paddingLeft: '12px' }}>
                                        {trashedNotes.map(note => (
                                            <div
                                                key={note.id}
                                                className="file-item trashed"
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    padding: '8px 10px',
                                                    margin: '2px 8px 2px 12px',
                                                    borderRadius: '6px',
                                                    cursor: 'default',
                                                    color: 'var(--text-muted)',
                                                }}
                                            >
                                                <FileText size={14} style={{ opacity: 0.6 }} />
                                                <div style={{ flex: 1, marginLeft: '8px', overflow: 'hidden' }}>
                                                    <div 
                                                        className="file-name" 
                                                        style={{ 
                                                            fontSize: '0.85rem', 
                                                            textDecoration: 'line-through', 
                                                            overflow: 'hidden', 
                                                            textOverflow: 'ellipsis', 
                                                            whiteSpace: 'nowrap',
                                                            opacity: 0.7
                                                        }}
                                                    >
                                                        {note.title || 'Untitled Note'}
                                                    </div>
                                                </div>
                                                <div style={{ display: 'flex', gap: '4px' }}>
                                                    <button
                                                        className="icon-btn"
                                                        style={{ padding: '3px' }}
                                                        onClick={(e) => { e.stopPropagation(); onRestoreNote(note.id); }}
                                                        title="Restore Note"
                                                    >
                                                        <RotateCcw size={14} />
                                                    </button>
                                                    <button
                                                        className="icon-btn danger"
                                                        style={{ padding: '3px', color: 'var(--danger)' }}
                                                        onClick={(e) => { e.stopPropagation(); onDeleteNote(note.id); }}
                                                        title="Delete Permanently"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
            )}

            <div style={{
                padding: '12px',
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                gap: '8px',
                justifyContent: 'center',
                flexShrink: 0,
            }}>
                <input
                    type="file"
                    ref={fileInputRef}
                    accept=".md,.txt"
                    onChange={onImportFile}
                    style={{ display: 'none' }}
                />
                <button
                    className="icon-btn"
                    onClick={() => fileInputRef.current?.click()}
                    title="Import .md or .txt file"
                >
                    <Upload size={18} />
                </button>
                <button
                    className="icon-btn"
                    onClick={onExportAll}
                    title="Export all notes (backup)"
                >
                    <Download size={18} />
                </button>
                <a
                    href="https://github.com/n4itr0-07/ZenMark"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="icon-btn"
                    title="View on GitHub"
                    style={{ textDecoration: 'none' }}
                >
                    <Github size={18} />
                </a>
                <button
                    className="icon-btn"
                    onClick={onShowAbout}
                    title="About ZenMark"
                >
                    <Info size={18} />
                </button>
            </div>
        </aside>
    );
};

export default Sidebar;
