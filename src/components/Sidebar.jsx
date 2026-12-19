import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import BrandMark from './BrandMark';
import '../styles/polish.css';
import {
    Plus,
    Trash2,
    Search,
    FileText,
    Github,
    Info,
    Pin,
    Sun,
    Moon,
    Upload,
    Download,
    ChevronDown,
    FileEdit,
    CheckSquare,
    BookOpen,
    FolderOpen,
    Code,
    X,
    Folder,
    FolderPlus,
    ChevronRight,
    Edit2,
    RotateCcw,
    Lock,
    ArrowUpDown,
    Check,
    MoreHorizontal,
    Command,
    Network,
    ListTodo,
    CalendarDays,
} from 'lucide-react';

const TAG_COLORS = [
    '#22c55e', '#8b5cf6', '#ec4899', '#f59e0b',
    '#14b8a6', '#ef4444', '#06b6d4', '#f97316',
];

const SORT_OPTIONS = [
    { value: 'updated', label: 'Last Updated' },
    { value: 'created', label: 'Date Created' },
    { value: 'alphabetical', label: 'Alphabetical' },
    { value: 'length', label: 'Content Length' },
];

const TEMPLATES = [
    { id: 'blank', name: 'Blank Note', icon: FileText },
    { id: 'meeting', name: 'Meeting Notes', icon: FileEdit },
    { id: 'todo', name: 'To-Do List', icon: CheckSquare },
    { id: 'journal', name: 'Daily Journal', icon: BookOpen },
    { id: 'project', name: 'Project Doc', icon: FolderOpen },
    { id: 'code', name: 'Code Snippet', icon: Code },
];

const getTagColor = (tag) => {
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
        hash = tag.charCodeAt(i) + ((hash << 5) - hash);
    }
    return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
};

const normalizeHeadingText = (value) => (
    (value || '')
        .replace(/^🔒\s*/, '')
        .replace(/[*_~`]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
);

const getCleanPreview = (content, isLocked, title = '') => {
    if (isLocked) return 'Locked note — password required';
    if (!content) return 'Empty note';

    const normalizedTitle = normalizeHeadingText(title);
    const rawLines = content
        .replace(/data:image\/[^)\s]+/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .split('\n');

    const cleanedLines = [];
    let inFence = false;
    let fenceChar = '';
    let checkedFirstH1 = false;

    for (const rawLine of rawLines) {
        const trimmed = rawLine.trim();

        const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!inFence) {
                inFence = true;
                fenceChar = marker;
            } else if (marker === fenceChar) {
                inFence = false;
                fenceChar = '';
            }
            continue;
        }
        if (inFence || !trimmed) continue;

        if (/^[-*_]{3,}$/.test(trimmed)) continue;

        if (
            /^\|.*\|$/.test(trimmed) ||
            /^\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed)
        ) {
            continue;
        }

        let line = trimmed.replace(/^(?:>\s*)+/, '');

        if (/^\[![A-Z]+\]\s*$/i.test(line)) continue;
        line = line.replace(/^\[![A-Z]+\]\s*/i, '');

        const h1Match = line.match(/^#\s+(.+)$/);
        if (h1Match) {
            const h1Text = h1Match[1].replace(/\s+#+\s*$/, '').trim();
            if (!checkedFirstH1) {
                checkedFirstH1 = true;
                if (normalizedTitle && normalizeHeadingText(h1Text) === normalizedTitle) {
                    continue;
                }
            }
            line = h1Text;
        } else {
            line = line.replace(/^#{1,6}\s+(.+?)(?:\s+#+)?$/, '$1');
        }

        line = line.replace(/^(?:[-*+]|\d+\.)\s+\[[ xX]\]\s*/, '');
        line = line.replace(/^(?:[-*+]|\d+\.)\s+/, '');

        line = line
            .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
            .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
            .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
            .replace(/\[\[([^\]]+)\]\]/g, '$1')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/[*_~]+/g, '')
            .replace(/\s+/g, ' ')
            .trim();

        if (line) {
            cleanedLines.push(line);
            if (cleanedLines.length >= 2) break;
        }
    }

    if (cleanedLines.length === 0) return 'Empty note';
    return cleanedLines.join(' ');
};

const sortNotesList = (notesList, sortBy, sortOrder) => {
    return [...notesList].sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;

        let comparison = 0;
        if (sortBy === 'alphabetical') {
            comparison = (a.title || '').trim().toLowerCase().localeCompare((b.title || '').trim().toLowerCase());
        } else if (sortBy === 'created') {
            comparison = new Date(a.createdAt) - new Date(b.createdAt);
        } else if (sortBy === 'length') {
            comparison = (a.content || '').length - (b.content || '').length;
        } else {
            comparison = new Date(a.updatedAt) - new Date(b.updatedAt);
        }
        return sortOrder === 'asc' ? comparison : -comparison;
    });
};

const NoteListItem = ({
    note,
    isActive,
    indentPx = 10,
    uncheckedCount = 0,
    showMeta = true,
    formatDate,
    onSelectNote,
    onTogglePin,
    onDeleteNote,
    onDragStartItem,
    onDragEndItem,
}) => {
    const displayTitle = (note.title || 'Untitled Note').replace(/^🔒\s*/, '');

    return (
        <div
            className={`file-item ${isActive ? 'active' : ''}`}
            onClick={() => onSelectNote(note.id)}
            draggable
            onDragStart={(e) => {
                e.stopPropagation();
                e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'note', id: note.id }));
                onDragStartItem?.();
            }}
            onDragEnd={() => onDragEndItem?.()}
            style={{ paddingLeft: `${indentPx}px` }}
        >
            <div className="file-item-icon">
                {note.locked ? (
                    <Lock size={14} style={{ color: 'var(--primary-color)' }} />
                ) : (
                    <FileText size={14} />
                )}
                {note.pinned && (
                    <Pin
                        size={8}
                        style={{
                            position: 'absolute',
                            top: -4,
                            right: -4,
                            color: 'var(--warning)',
                            fill: 'var(--warning)',
                        }}
                    />
                )}
            </div>

            <div className="file-item-body">
                <div className="file-item-title-row">
                    <span className="file-name">{displayTitle}</span>
                    {uncheckedCount > 0 && (
                        <span className="task-count-badge">{uncheckedCount}</span>
                    )}
                </div>

                <div className="file-item-preview">
                    {getCleanPreview(note.content, note.locked, displayTitle)}
                </div>

                {showMeta && (
                    <div className="file-item-meta">
                        <span className="file-item-date">{formatDate(note.updatedAt)}</span>
                        {Array.isArray(note.tags) && note.tags.length > 0 && (
                            <div style={{ display: 'flex', gap: '3px', overflow: 'hidden' }}>
                                {note.tags.slice(0, 2).map(tag => (
                                    <span
                                        key={tag}
                                        className="tag-mini"
                                        style={{ '--tag-color': getTagColor(tag) }}
                                    >
                                        {tag}
                                    </span>
                                ))}
                                {note.tags.length > 2 && (
                                    <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                                        +{note.tags.length - 2}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="file-actions">
                <button
                    className="icon-btn"
                    style={{
                        color: note.pinned ? 'var(--warning)' : 'var(--text-muted)',
                    }}
                    onClick={(e) => {
                        e.stopPropagation();
                        onTogglePin(note.id);
                    }}
                    title={note.pinned ? 'Unpin Note' : 'Pin Note'}
                >
                    <Pin size={12} style={note.pinned ? { fill: 'var(--warning)' } : undefined} />
                </button>
                <button
                    className="icon-btn"
                    onClick={(e) => {
                        e.stopPropagation();
                        onDeleteNote(note.id);
                    }}
                    title="Move to Trash"
                >
                    <Trash2 size={12} />
                </button>
            </div>
        </div>
    );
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
    openFolderMenuId,
    onToggleFolderMenu,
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
    noteUncheckedTaskCounts,
    sortBy,
    sortOrder,
    onDragStartItem,
    onDragEndItem,
}) => {
    const isExpanded = expandedFolders.includes(folder.id);
    const isEditing = editingFolderId === folder.id;
    const isMenuOpen = openFolderMenuId === folder.id;
    const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
    const moreBtnRef = useRef(null);

    const childFolders = useMemo(
        () => folders.filter(f => f.parentId === folder.id).sort((a, b) => a.name.localeCompare(b.name)),
        [folders, folder.id]
    );

    const childNotes = useMemo(
        () => sortNotesList(notes.filter(n => n.folderId === folder.id && !n.deletedAt), sortBy, sortOrder),
        [notes, folder.id, sortBy, sortOrder]
    );

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            onRenameSubmit(folder.id);
        } else if (e.key === 'Escape') {
            onRenameCancel();
        }
    };

    const indentPx = depth * 14 + 8;

    return (
        <div
            className="folder-node"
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
                onDragEndItem?.();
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
                    onDragStartItem?.();
                }}
                onDragEnd={() => onDragEndItem?.()}
                onClick={() => !isEditing && onToggleFolder(folder.id)}
                style={{ paddingLeft: `${indentPx}px` }}
            >
                <span style={{ display: 'flex', alignItems: 'center', opacity: 0.7, flexShrink: 0 }}>
                    {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </span>

                <span style={{ display: 'flex', alignItems: 'center', flexShrink: 0, marginRight: '4px' }}>
                    {isExpanded ? (
                        <FolderOpen size={15} color="var(--primary-color)" />
                    ) : (
                        <Folder size={15} color="var(--primary-color)" />
                    )}
                </span>

                {isEditing ? (
                    <input
                        type="text"
                        className="folder-rename-input"
                        value={editingFolderName}
                        onChange={(e) => onRenameChange(e.target.value)}
                        onBlur={() => onRenameSubmit(folder.id)}
                        onKeyDown={handleKeyDown}
                        autoFocus
                        onClick={(e) => e.stopPropagation()}
                    />
                ) : (
                    <span className="folder-name">{folder.name}</span>
                )}

                {!isEditing && (
                    <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                        <button
                            ref={moreBtnRef}
                            className={`icon-btn folder-more-btn ${isMenuOpen ? 'open' : ''}`}
                            onClick={() => {
                                if (!isMenuOpen && moreBtnRef.current) {
                                    const rect = moreBtnRef.current.getBoundingClientRect();
                                    const menuWidth = 160;
                                    const menuHeight = 156;
                                    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
                                    const top = rect.bottom + 4 + menuHeight > window.innerHeight
                                        ? Math.max(8, rect.top - menuHeight - 4)
                                        : rect.bottom + 4;
                                    setMenuPos({ top, left });
                                }
                                onToggleFolderMenu(isMenuOpen ? null : folder.id);
                            }}
                            title="Folder Actions"
                        >
                            <MoreHorizontal size={14} />
                        </button>

                        {isMenuOpen && (
                            <>
                                <div
                                    className="dropdown-backdrop"
                                    onClick={() => onToggleFolderMenu(null)}
                                />
                                <div
                                    className="dropdown-menu"
                                    style={{
                                        position: 'fixed',
                                        top: `${menuPos.top}px`,
                                        left: `${menuPos.left}px`,
                                        right: 'auto',
                                        minWidth: '160px',
                                        zIndex: 1100,
                                    }}
                                >
                                    <button
                                        className="dropdown-item"
                                        onClick={() => {
                                            onToggleFolderMenu(null);
                                            onCreateSubfolder(folder.id);
                                        }}
                                    >
                                        <FolderPlus size={14} />
                                        New Subfolder
                                    </button>
                                    <button
                                        className="dropdown-item"
                                        onClick={() => {
                                            onToggleFolderMenu(null);
                                            onStartRename(folder.id, folder.name);
                                        }}
                                    >
                                        <Edit2 size={14} />
                                        Rename
                                    </button>
                                    <button
                                        className="dropdown-item"
                                        onClick={() => {
                                            onToggleFolderMenu(null);
                                            onExportFolder(folder.id);
                                        }}
                                    >
                                        <Download size={14} />
                                        Export JSON
                                    </button>
                                    <div className="dropdown-divider" />
                                    <button
                                        className="dropdown-item danger"
                                        onClick={() => {
                                            onToggleFolderMenu(null);
                                            onDeleteFolder(folder.id);
                                        }}
                                    >
                                        <Trash2 size={14} />
                                        Delete Folder
                                    </button>
                                </div>
                            </>
                        )}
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
                            openFolderMenuId={openFolderMenuId}
                            onToggleFolderMenu={onToggleFolderMenu}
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
                            noteUncheckedTaskCounts={noteUncheckedTaskCounts}
                            sortBy={sortBy}
                            sortOrder={sortOrder}
                            onDragStartItem={onDragStartItem}
                            onDragEndItem={onDragEndItem}
                        />
                    ))}

                    {childNotes.map(note => (
                        <NoteListItem
                            key={note.id}
                            note={note}
                            isActive={note.id === activeNoteId}
                            indentPx={(depth + 1) * 14 + 10}
                            uncheckedCount={noteUncheckedTaskCounts[note.id] || 0}
                            showMeta={false}
                            formatDate={formatDate}
                            onSelectNote={onSelectNote}
                            onTogglePin={onTogglePin}
                            onDeleteNote={onDeleteNote}
                            onDragStartItem={onDragStartItem}
                            onDragEndItem={onDragEndItem}
                        />
                    ))}

                    {childFolders.length === 0 && childNotes.length === 0 && (
                        <div className="folder-empty-hint" style={{ paddingLeft: `${(depth + 1) * 14 + 14}px` }}>
                            Empty folder
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

const Sidebar = ({
    notes,
    folders = [],
    activeNoteId,
    onSelectNote,
    onCreateNote,
    onDeleteNote,
    onTogglePin,
    onShowAbout,
    theme,
    onToggleTheme,
    onImportFile,
    onExportAll,
    onCloseSidebar,
    isMobile,
    selectedTag,
    onSelectTag,
    onCreateFolder,
    onRenameFolder,
    onDeleteFolder,
    onMoveNote,
    onMoveFolder,
    onExportFolder,
    onRestoreNote,
    onUpdateNote,
    onOpenCommandPalette,
    onOpenGraph,
    onOpenTasks,
    onOpenDailyNote,
}) => {
    const [search, setSearch] = useState('');
    const [sortBy, setSortBy] = useState(() => localStorage.getItem('zenmark-sort-by') || 'updated');
    const [sortOrder, setSortOrder] = useState(() => localStorage.getItem('zenmark-sort-order') || 'desc');
    const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);
    const [activeSidebarView, setActiveSidebarView] = useState('files');
    const [trashExpanded, setTrashExpanded] = useState(false);
    const [showTemplates, setShowTemplates] = useState(false);
    const [openFolderMenuId, setOpenFolderMenuId] = useState(null);
    const [isDraggingItem, setIsDraggingItem] = useState(false);

    const sortDropdownRef = useRef(null);
    const fileInputRef = useRef(null);

    useEffect(() => {
        localStorage.setItem('zenmark-sort-by', sortBy);
        localStorage.setItem('zenmark-sort-order', sortOrder);
    }, [sortBy, sortOrder]);

    useEffect(() => {
        const handleOutsideClick = (e) => {
            if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target)) {
                setIsSortDropdownOpen(false);
            }
        };
        if (isSortDropdownOpen) {
            document.addEventListener('mousedown', handleOutsideClick);
        }
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, [isSortDropdownOpen]);

    useEffect(() => {
        if (!showTemplates && !isSortDropdownOpen && !openFolderMenuId) return;
        const handleEscape = (e) => {
            if (e.key === 'Escape') {
                setShowTemplates(false);
                setIsSortDropdownOpen(false);
                setOpenFolderMenuId(null);
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [showTemplates, isSortDropdownOpen, openFolderMenuId]);

    const [expandedFolders, setExpandedFolders] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('zenmark-expanded-folders') || '[]');
        } catch {
            return [];
        }
    });
    const [editingFolderId, setEditingFolderId] = useState(null);
    const [editingFolderName, setEditingFolderName] = useState('');

    const toggleFolder = useCallback((folderId) => {
        setExpandedFolders(prev => {
            const next = prev.includes(folderId) ? prev.filter(id => id !== folderId) : [...prev, folderId];
            localStorage.setItem('zenmark-expanded-folders', JSON.stringify(next));
            return next;
        });
    }, []);

    const handleStartRename = useCallback((folderId, currentName) => {
        setEditingFolderId(folderId);
        setEditingFolderName(currentName);
    }, []);

    const handleRenameSubmit = useCallback((folderId) => {
        if (editingFolderName.trim()) {
            onRenameFolder(folderId, editingFolderName.trim());
        }
        setEditingFolderId(null);
        setEditingFolderName('');
    }, [editingFolderName, onRenameFolder]);

    const handleRenameCancel = useCallback(() => {
        setEditingFolderId(null);
        setEditingFolderName('');
    }, []);

    const handleCreateNewFolder = useCallback(async (parentId = null) => {
        const newFolder = await onCreateFolder('New Folder', parentId);
        if (newFolder) {
            if (parentId && !expandedFolders.includes(parentId)) {
                toggleFolder(parentId);
            }
            setEditingFolderId(newFolder.id);
            setEditingFolderName('New Folder');
        }
    }, [onCreateFolder, expandedFolders, toggleFolder]);

    const activeNotes = useMemo(() => notes.filter(n => !n.deletedAt), [notes]);
    const trashedNotes = useMemo(() => notes.filter(n => n.deletedAt), [notes]);

    const allTags = useMemo(() => {
        const tagsSet = new Set();
        activeNotes.forEach(note => {
            if (Array.isArray(note.tags)) {
                note.tags.forEach(tag => {
                    if (tag && tag.trim()) {
                        tagsSet.add(tag.trim().toLowerCase());
                    }
                });
            }
        });
        return Array.from(tagsSet).sort();
    }, [activeNotes]);

    const filteredNotes = useMemo(() => {
        const searchLower = search.toLowerCase();
        const matches = activeNotes.filter(note => {
            const matchesSearch =
                !search ||
                note.title.toLowerCase().includes(searchLower) ||
                note.content.toLowerCase().includes(searchLower) ||
                (Array.isArray(note.tags) && note.tags.some(t => t.toLowerCase().includes(searchLower)));
            const matchesTag =
                !selectedTag ||
                (Array.isArray(note.tags) && note.tags.includes(selectedTag));
            return matchesSearch && matchesTag;
        });
        return sortNotesList(matches, sortBy, sortOrder);
    }, [activeNotes, search, selectedTag, sortBy, sortOrder]);

    const rootFolders = useMemo(() => {
        const folderIds = new Set(folders.map(f => f.id));
        return folders
            .filter(f => !f.parentId || !folderIds.has(f.parentId))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [folders]);

    const rootNotes = useMemo(() => {
        const folderIds = new Set(folders.map(f => f.id));
        const unfoldered = activeNotes.filter(n => !n.folderId || !folderIds.has(n.folderId));
        return sortNotesList(unfoldered, sortBy, sortOrder);
    }, [activeNotes, folders, sortBy, sortOrder]);

    const { noteUncheckedTaskCounts, totalUncheckedTasks, noteTasks } = useMemo(() => {
        const counts = {};
        let total = 0;
        const tasksByNote = [];
        const checkboxRegex = /^(\s*([-*+]|\d+\.)\s+\[)([ xX])(\]\s+(.*))$/;
        const searchLower = search.toLowerCase();

        activeNotes.forEach(note => {
            const matchesTag = !selectedTag || (Array.isArray(note.tags) && note.tags.includes(selectedTag));
            const lines = (note.content || '').split('\n');
            let checkboxIndex = 0;
            let inCodeBlock = false;
            let uncheckedCountForNote = 0;
            const uncheckedTasks = [];

            lines.forEach(line => {
                if (line.trim().startsWith('```')) {
                    inCodeBlock = !inCodeBlock;
                    return;
                }
                if (inCodeBlock) return;

                const match = line.match(checkboxRegex);
                if (match) {
                    const status = match[3];
                    if (status === ' ' || status === '') {
                        uncheckedCountForNote++;
                        if (matchesTag) {
                            const taskText = match[5].trim();
                            const matchesSearch =
                                !search ||
                                note.title.toLowerCase().includes(searchLower) ||
                                taskText.toLowerCase().includes(searchLower);
                            if (matchesSearch) {
                                uncheckedTasks.push({ text: taskText, checkboxIndex });
                            }
                        }
                    }
                    checkboxIndex++;
                }
            });

            if (uncheckedCountForNote > 0) {
                counts[note.id] = uncheckedCountForNote;
                total += uncheckedCountForNote;
            }
            if (uncheckedTasks.length > 0) {
                tasksByNote.push({
                    noteId: note.id,
                    noteTitle: (note.title || 'Untitled Note').replace(/^🔒\s*/, ''),
                    tasks: uncheckedTasks,
                    note,
                });
            }
        });

        return { noteUncheckedTaskCounts: counts, totalUncheckedTasks: total, noteTasks: tasksByNote };
    }, [activeNotes, search, selectedTag]);

    const handleToggleTaskFromSidebar = (note, checkboxIndex) => {
        const lines = note.content.split('\n');
        let currentIndex = 0;
        let inCodeBlock = false;
        const checkboxRegex = /^(\s*([-*+]|\d+\.)\s+\[)([ xX])(\]\s+(.*))$/;

        const updatedContent = lines
            .map(line => {
                if (line.trim().startsWith('```')) {
                    inCodeBlock = !inCodeBlock;
                    return line;
                }
                if (!inCodeBlock) {
                    const match = line.match(checkboxRegex);
                    if (match) {
                        if (currentIndex === checkboxIndex) {
                            const newStatus = match[3] === ' ' || match[3] === '' ? 'x' : ' ';
                            line = `${match[1]}${newStatus}${match[4]}`;
                        }
                        currentIndex++;
                    }
                }
                return line;
            })
            .join('\n');

        onUpdateNote({ ...note, content: updatedContent });
    };

    const formatDate = useCallback((dateString) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays}d ago`;

        return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
    }, []);

    const handleCreateFromTemplate = (templateId) => {
        onCreateNote(templateId);
        setShowTemplates(false);
    };

    const currentSortLabel = SORT_OPTIONS.find(o => o.value === sortBy)?.label || 'Last Updated';

    return (
        <aside className="sidebar-inner">
            <div className="sidebar-header">
                <div className="sidebar-brand">
                    <BrandMark size={16} />
                    <h2 className="sidebar-heading">ZenMark</h2>
                    <span className="sidebar-count">{activeNotes.length}</span>
                </div>

                <div className="sidebar-header-actions">
                    <button
                        className="icon-btn"
                        onClick={onToggleTheme}
                        title={theme === 'dark' ? 'Switch to Light Mode (Alt+T)' : 'Switch to Dark Mode (Alt+T)'}
                    >
                        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                    </button>

                    <button
                        className="icon-btn"
                        onClick={() => handleCreateNewFolder(null)}
                        title="New Folder"
                    >
                        <FolderPlus size={16} />
                    </button>

                    <div style={{ position: 'relative' }}>
                        <button
                            className="sidebar-new-btn"
                            onClick={() => setShowTemplates(prev => !prev)}
                            title="New Note (Alt+N)"
                        >
                            <Plus size={14} />
                            <span>New</span>
                            <ChevronDown size={11} />
                        </button>
                        {showTemplates && (
                            <>
                                <div className="dropdown-backdrop" onClick={() => setShowTemplates(false)} />
                                <div className="dropdown-menu" style={{ minWidth: '165px' }}>
                                    {TEMPLATES.map((t) => {
                                        const Icon = t.icon;
                                        return (
                                            <button
                                                key={t.id}
                                                className="dropdown-item"
                                                onClick={() => handleCreateFromTemplate(t.id)}
                                            >
                                                <Icon size={14} />
                                                <span>{t.name}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </div>

                    {isMobile && (
                        <button
                            className="icon-btn"
                            onClick={onCloseSidebar}
                            title="Close Menu"
                            aria-label="Close Menu"
                        >
                            <X size={17} />
                        </button>
                    )}
                </div>
            </div>

            <div className="sidebar-controls">
                <div className="sidebar-search-box">
                    <Search size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                    <input
                        type="text"
                        className="sidebar-search-input"
                        placeholder="Search notes..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    {search ? (
                        <button
                            className="icon-btn"
                            onClick={() => setSearch('')}
                            style={{ padding: '2px', minWidth: '20px', minHeight: '20px' }}
                            title="Clear search"
                            aria-label="Clear search"
                        >
                            <X size={13} />
                        </button>
                    ) : onOpenCommandPalette ? (
                        <button
                            type="button"
                            className="sidebar-cmd-trigger"
                            onClick={onOpenCommandPalette}
                            title="Command Palette (Ctrl+P)"
                            aria-label="Open Command Palette"
                        >
                            <Command size={10} />
                            <span>P</span>
                        </button>
                    ) : null}
                </div>

                <div className="sort-controls" ref={sortDropdownRef}>
                    <button
                        className="sort-trigger-btn"
                        onClick={() => setIsSortDropdownOpen(prev => !prev)}
                    >
                        <span>Sort: {currentSortLabel}</span>
                        <ChevronDown
                            size={12}
                            style={{
                                transform: isSortDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                                transition: 'transform 0.15s',
                            }}
                        />
                    </button>

                    {isSortDropdownOpen && (
                        <div className="dropdown-menu left" style={{ minWidth: '155px' }}>
                            {SORT_OPTIONS.map((opt) => (
                                <button
                                    key={opt.value}
                                    className={`dropdown-item ${sortBy === opt.value ? 'active' : ''}`}
                                    onClick={() => {
                                        setSortBy(opt.value);
                                        setIsSortDropdownOpen(false);
                                    }}
                                >
                                    <span style={{ flex: 1 }}>{opt.label}</span>
                                    {sortBy === opt.value && <Check size={12} />}
                                </button>
                            ))}
                        </div>
                    )}

                    <button
                        className="icon-btn"
                        onClick={() => setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))}
                        title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
                        style={{ width: '26px', height: '26px', minWidth: '26px', minHeight: '26px', padding: 0 }}
                    >
                        <ArrowUpDown
                            size={13}
                            style={{
                                transform: sortOrder === 'asc' ? 'scaleY(1)' : 'scaleY(-1)',
                                transition: 'transform 0.15s',
                            }}
                        />
                    </button>
                </div>
            </div>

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
                                style={{ '--chip-color': getTagColor(tag) }}
                            >
                                <span className="tag-dot" style={{ background: getTagColor(tag) }} />
                                {tag}
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="sidebar-tabs">
                <button
                    className={`sidebar-tab ${activeSidebarView === 'files' ? 'active' : ''}`}
                    onClick={() => setActiveSidebarView('files')}
                >
                    <span>Files</span>
                </button>
                <button
                    className={`sidebar-tab ${activeSidebarView === 'tasks' ? 'active' : ''}`}
                    onClick={() => setActiveSidebarView('tasks')}
                >
                    <span>Tasks</span>
                    {totalUncheckedTasks > 0 && (
                        <span className="sidebar-tab-badge">{totalUncheckedTasks}</span>
                    )}
                </button>
            </div>

            {activeSidebarView === 'tasks' ? (
                <div className="tasks-view">
                    {noteTasks.length === 0 ? (
                        <div className="sidebar-empty-state">No open checklist tasks</div>
                    ) : (
                        noteTasks.map(group => (
                            <div key={group.noteId} style={{ marginBottom: '14px' }}>
                                <div
                                    className="task-note-title"
                                    onClick={() => {
                                        onSelectNote(group.noteId);
                                        if (isMobile) onCloseSidebar();
                                    }}
                                >
                                    <FileText size={12} />
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {group.noteTitle}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingLeft: '6px' }}>
                                    {group.tasks.map((task) => (
                                        <label key={`${group.noteId}-${task.checkboxIndex}`} className="task-item-row">
                                            <input
                                                type="checkbox"
                                                checked={false}
                                                onChange={() => handleToggleTaskFromSidebar(group.note, task.checkboxIndex)}
                                                style={{ marginTop: '3px', cursor: 'pointer' }}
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
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingItem(false);
                        if (e.target === e.currentTarget || e.target.classList.contains('file-list')) {
                            try {
                                const data = JSON.parse(e.dataTransfer.getData('text/plain'));
                                if (data.type === 'note') onMoveNote(data.id, null);
                                else if (data.type === 'folder') onMoveFolder(data.id, null);
                            } catch (err) {
                                console.error(err);
                            }
                        }
                    }}
                >
                    {search || selectedTag ? (
                        filteredNotes.length === 0 ? (
                            <div className="sidebar-empty-state">No matching notes</div>
                        ) : (
                            filteredNotes.map(note => (
                                <NoteListItem
                                    key={note.id}
                                    note={note}
                                    isActive={note.id === activeNoteId}
                                    uncheckedCount={noteUncheckedTaskCounts[note.id] || 0}
                                    formatDate={formatDate}
                                    onSelectNote={onSelectNote}
                                    onTogglePin={onTogglePin}
                                    onDeleteNote={onDeleteNote}
                                    onDragStartItem={() => setIsDraggingItem(true)}
                                    onDragEndItem={() => setIsDraggingItem(false)}
                                />
                            ))
                        )
                    ) : (
                        <>
                            {rootFolders.length === 0 && rootNotes.length === 0 && trashedNotes.length === 0 && (
                                <div className="sidebar-empty-state">
                                    No notes yet. Click <strong>New</strong> above to start writing.
                                </div>
                            )}

                            {rootFolders.map(folder => (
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
                                    openFolderMenuId={openFolderMenuId}
                                    onToggleFolderMenu={setOpenFolderMenuId}
                                    onStartRename={handleStartRename}
                                    onRenameChange={setEditingFolderName}
                                    onRenameSubmit={handleRenameSubmit}
                                    onRenameCancel={handleRenameCancel}
                                    onCreateSubfolder={handleCreateNewFolder}
                                    onDeleteFolder={onDeleteFolder}
                                    onExportFolder={onExportFolder}
                                    onSelectNote={onSelectNote}
                                    onDeleteNote={onDeleteNote}
                                    onTogglePin={onTogglePin}
                                    onMoveNote={onMoveNote}
                                    onMoveFolder={onMoveFolder}
                                    formatDate={formatDate}
                                    noteUncheckedTaskCounts={noteUncheckedTaskCounts}
                                    sortBy={sortBy}
                                    sortOrder={sortOrder}
                                    onDragStartItem={() => setIsDraggingItem(true)}
                                    onDragEndItem={() => setIsDraggingItem(false)}
                                />
                            ))}

                            {rootNotes.map(note => (
                                <NoteListItem
                                    key={note.id}
                                    note={note}
                                    isActive={note.id === activeNoteId}
                                    uncheckedCount={noteUncheckedTaskCounts[note.id] || 0}
                                    formatDate={formatDate}
                                    onSelectNote={onSelectNote}
                                    onTogglePin={onTogglePin}
                                    onDeleteNote={onDeleteNote}
                                    onDragStartItem={() => setIsDraggingItem(true)}
                                    onDragEndItem={() => setIsDraggingItem(false)}
                                />
                            ))}

                            {isDraggingItem && (
                                <div
                                    className="root-drop-zone"
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setIsDraggingItem(false);
                                        try {
                                            const data = JSON.parse(e.dataTransfer.getData('text/plain'));
                                            if (data.type === 'note') onMoveNote(data.id, null);
                                            else if (data.type === 'folder') onMoveFolder(data.id, null);
                                        } catch (err) {
                                            console.error(err);
                                        }
                                    }}
                                >
                                    Drop here to move to root
                                </div>
                            )}

                            {trashedNotes.length > 0 && (
                                <div className="trash-section">
                                    <div
                                        className="trash-header-item"
                                        onClick={() => setTrashExpanded(prev => !prev)}
                                    >
                                        {trashExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                        <Trash2 size={13} />
                                        <span>Trash ({trashedNotes.length})</span>
                                    </div>

                                    {trashExpanded && (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', paddingLeft: '10px', marginTop: '2px' }}>
                                            {trashedNotes.map(note => (
                                                <div key={note.id} className="file-item trashed">
                                                    <FileText size={13} style={{ flexShrink: 0 }} />
                                                    <span
                                                        className="file-name"
                                                        style={{
                                                            fontSize: '0.8rem',
                                                            textDecoration: 'line-through',
                                                            flex: 1,
                                                        }}
                                                    >
                                                        {(note.title || 'Untitled Note').replace(/^🔒\s*/, '')}
                                                    </span>
                                                    <div style={{ display: 'flex', gap: '2px', flexShrink: 0 }}>
                                                        <button
                                                            className="icon-btn"
                                                            style={{ width: '24px', height: '24px', minWidth: '24px', minHeight: '24px', padding: 0 }}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                onRestoreNote(note.id);
                                                            }}
                                                            title="Restore Note"
                                                        >
                                                            <RotateCcw size={12} />
                                                        </button>
                                                        <button
                                                            className="icon-btn"
                                                            style={{ width: '24px', height: '24px', minWidth: '24px', minHeight: '24px', padding: 0, color: 'var(--danger)' }}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                onDeleteNote(note.id);
                                                            }}
                                                            title="Delete Permanently"
                                                        >
                                                            <Trash2 size={12} />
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

            {(onOpenGraph || onOpenDailyNote || onOpenTasks) && (
                <div className="sidebar-quick-nav" aria-label="Quick navigation">
                    {onOpenGraph && (
                        <button
                            type="button"
                            className="sidebar-quick-nav-btn"
                            onClick={() => {
                                onOpenGraph();
                                if (isMobile) onCloseSidebar?.();
                            }}
                            title="Open Note Graph"
                        >
                            <Network size={13} />
                            <span>Graph</span>
                        </button>
                    )}
                    {onOpenDailyNote && (
                        <button
                            type="button"
                            className="sidebar-quick-nav-btn"
                            onClick={() => {
                                onOpenDailyNote();
                                if (isMobile) onCloseSidebar?.();
                            }}
                            title="Open Today's Daily Note (Alt+D)"
                        >
                            <CalendarDays size={13} />
                            <span>Daily</span>
                        </button>
                    )}
                    {onOpenTasks && (
                        <button
                            type="button"
                            className="sidebar-quick-nav-btn"
                            onClick={() => {
                                onOpenTasks();
                                if (isMobile) onCloseSidebar?.();
                            }}
                            title="Open Task Board"
                        >
                            <ListTodo size={13} />
                            <span>Tasks</span>
                        </button>
                    )}
                </div>
            )}

            <div className="sidebar-footer">
                <input
                    type="file"
                    ref={fileInputRef}
                    accept=".md,.txt,.json"
                    onChange={onImportFile}
                    style={{ display: 'none' }}
                />
                <button
                    className="icon-btn"
                    onClick={() => fileInputRef.current?.click()}
                    title="Import (.md, .txt, JSON)"
                >
                    <Upload size={16} />
                </button>
                <button
                    className="icon-btn"
                    onClick={onExportAll}
                    title="Backup All Notes (JSON)"
                >
                    <Download size={16} />
                </button>
                <a
                    href="https://github.com/n4itr0-07/ZenMark"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="icon-btn"
                    title="GitHub Repository"
                    style={{ textDecoration: 'none' }}
                >
                    <Github size={16} />
                </a>
                <button
                    className="icon-btn"
                    onClick={onShowAbout}
                    title="About ZenMark"
                >
                    <Info size={16} />
                </button>
            </div>
        </aside>
    );
};

export default Sidebar;
