import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowLeft,
    Check,
    CheckSquare,
    ChevronDown,
    ChevronRight,
    Columns2,
    FileText,
    Folder,
    List,
    Pencil,
    Plus,
    Search,
    X,
} from 'lucide-react';
import '../styles/tasks.css';

import { TaskBadges, TaskPlanner } from './TaskPlanner';
import { localDay } from '../lib/workspace';
import { compareTasks, taskMatches, extractTasksFromNote } from '../lib/tasks';

const INLINE_FORMAT_RE = /(`[^`]+`|\*\*[^*]+\*\*|~~[^~]+~~|\[\[[^\]]+\]\]|\[[^\]]+\]\([^)]+\))/g;
const UNFILED_VALUE = '__unfiled__';

function renderTaskText(text) {
    const parts = text.split(INLINE_FORMAT_RE);
    if (parts.length === 1) return text;

    return parts.map((part, idx) => {
        if (!part) return null;
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
            return (
                <code key={idx} className="tasks-inline-code">
                    {part.slice(1, -1)}
                </code>
            );
        }
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return <strong key={idx}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) {
            return <del key={idx}>{part.slice(2, -2)}</del>;
        }
        if (part.startsWith('[[') && part.endsWith(']]') && part.length > 4) {
            return <span key={idx}>{part.slice(2, -2).split('|').pop()}</span>;
        }
        if (part.startsWith('[')) {
            const linkMatch = part.match(/^\[([^\]]+)\]\([^)]+\)$/);
            if (linkMatch) {
                return <span key={idx}>{linkMatch[1]}</span>;
            }
        }
        return part;
    });
}

const TaskRow = React.memo(({
    task,
    showOrigin,
    today,
    onPlan,
    onToggle,
    onSelectNote,
}) => (
    <div className="tasks-row">
        <button
            type="button"
            className={`tasks-check-btn${task.done ? ' checked' : ''}`}
            onClick={() => onToggle(task)}
            aria-label={task.done ? `Mark "${task.text}" as open` : `Mark "${task.text}" as done`}
            aria-pressed={task.done}
        >
            <Check size={12} strokeWidth={3} />
        </button>

        <div className="tasks-row-body">
            <div className={`tasks-row-text${task.done ? ' done' : ''}`}>
                {renderTaskText(task.text)}
            </div>
            <TaskBadges task={task} today={today} />
            {showOrigin && (
                <div className="tasks-row-meta">
                    <button
                        type="button"
                        className="tasks-origin-badge"
                        onClick={() => onSelectNote?.(task.noteId)}
                        title={`Open ${task.noteTitle}`}
                    >
                        <FileText size={11} />
                        <span className="tasks-origin-text">{task.noteTitle}</span>
                    </button>
                    {task.folderId && (
                        <span className="tasks-folder-pill">
                            <Folder size={10} />
                            {task.folderName}
                        </span>
                    )}
                    <span className="tasks-line-label">L{task.lineIndex + 1}</span>
                </div>
            )}
        </div>
        <button className="icon-btn task-edit" title="Edit task" aria-label={'Edit ' + task.text}
            onClick={() => onPlan(task)}>
            <Pencil size={15} />
        </button>
    </div>
));

TaskRow.displayName = 'TaskRow';

function TasksView({
    notes = [],
    folders = [],
    onToggleTask,
    onSaveTask,
    onSelectNote,
    onBack,
}) {
    const [editing, setEditing] = useState(null);
    const [planFilter, setPlanFilter] = useState('all');
    const [today, setToday] = useState(() => localDay(new Date()));
    useEffect(() => {
        const tick = () => setToday(localDay(new Date()));
        const timer = setInterval(tick, 60000);
        window.addEventListener('focus', tick);
        return () => {
            clearInterval(timer);
            window.removeEventListener('focus', tick);
        };
    }, []);
    const [statusFilter, setStatusFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedFolderId, setSelectedFolderId] = useState('all');
    const [groupMode, setGroupMode] = useState('note');
    const [collapsedNotes, setCollapsedNotes] = useState({});
    const [folderMenuOpen, setFolderMenuOpen] = useState(false);

    const dropdownRef = useRef(null);

    useEffect(() => {
        if (!folderMenuOpen) return;

        const handleOutsideClick = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setFolderMenuOpen(false);
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setFolderMenuOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [folderMenuOpen]);

    const activeNotes = useMemo(
        () => (Array.isArray(notes) ? notes.filter((n) => n && n.id && !n.deletedAt && !n.locked) : []),
        [notes]
    );

    const folderNameById = useMemo(() => {
        const map = new Map();
        if (Array.isArray(folders)) {
            folders.forEach((f) => {
                if (f && f.id) map.set(f.id, f.name || 'Untitled Folder');
            });
        }
        return map;
    }, [folders]);

    const allTasks = useMemo(() => {
        const result = [];
        activeNotes.forEach((note) => {
            const folderName = note.folderId ? folderNameById.get(note.folderId) || 'Unfiled' : 'Unfiled';
            const noteTasks = extractTasksFromNote(note, folderName);
            for (let i = 0; i < noteTasks.length; i++) {
                result.push(noteTasks[i]);
            }
        });
        return result.sort(compareTasks);
    }, [activeNotes, folderNameById]);

    const stats = useMemo(() => {
        const total = allTasks.length;
        const done = allTasks.reduce((acc, t) => acc + (t.done ? 1 : 0), 0);
        const open = total - done;
        const completionPct = total > 0 ? Math.round((done / total) * 100) : 0;
        return { total, open, done, completionPct };
    }, [allTasks]);

    const folderOptions = useMemo(() => {
        const counts = new Map();
        let unfiledCount = 0;

        allTasks.forEach((task) => {
            if (!task.folderId) {
                unfiledCount++;
            } else {
                counts.set(task.folderId, (counts.get(task.folderId) || 0) + 1);
            }
        });

        const list = [{ id: 'all', label: 'All folders', count: allTasks.length }];
        if (unfiledCount > 0) {
            list.push({ id: UNFILED_VALUE, label: 'Unfiled', count: unfiledCount });
        }

        const sortedFolders = Array.isArray(folders)
            ? [...folders].filter((f) => f && f.id).sort((a, b) => (a.name || '').localeCompare(b.name || ''))
            : [];

        sortedFolders.forEach((folder) => {
            const count = counts.get(folder.id) || 0;
            if (count > 0) {
                list.push({ id: folder.id, label: folder.name || 'Untitled Folder', count });
            }
        });

        return list;
    }, [allTasks, folders]);

    const effectiveFolderId = useMemo(() => {
        if (selectedFolderId === 'all') return 'all';
        return folderOptions.some((opt) => opt.id === selectedFolderId) ? selectedFolderId : 'all';
    }, [selectedFolderId, folderOptions]);

    const selectedFolderLabel = useMemo(() => {
        const found = folderOptions.find((opt) => opt.id === effectiveFolderId);
        return found ? found.label : 'All folders';
    }, [folderOptions, effectiveFolderId]);

    const filteredTasks = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        return allTasks.filter((task) => {
            if (!taskMatches(task, planFilter, today)) return false;
            if (statusFilter === 'open' && task.done) return false;
            if (statusFilter === 'done' && !task.done) return false;

            if (effectiveFolderId === UNFILED_VALUE && task.folderId) return false;
            if (
                effectiveFolderId !== 'all' &&
                effectiveFolderId !== UNFILED_VALUE &&
                task.folderId !== effectiveFolderId
            ) {
                return false;
            }

            if (query) {
                const haystack = `${task.text} ${task.noteTitle} ${task.folderName} ${task.tags.join(' ')}`.toLowerCase();
                if (!haystack.includes(query)) return false;
            }

            return true;
        });
    }, [allTasks, statusFilter, planFilter, today, effectiveFolderId, searchQuery]);

    const groupedByNote = useMemo(() => {
        const groups = new Map();
        filteredTasks.forEach((task) => {
            let group = groups.get(task.noteId);
            if (!group) {
                group = {
                    noteId: task.noteId,
                    noteTitle: task.noteTitle,
                    folderId: task.folderId,
                    folderName: task.folderName,
                    tasks: [],
                    doneCount: 0,
                };
                groups.set(task.noteId, group);
            }
            group.tasks.push(task);
            if (task.done) group.doneCount++;
        });
        return Array.from(groups.values());
    }, [filteredTasks]);

    const openTasks = useMemo(
        () => filteredTasks.filter((t) => !t.done),
        [filteredTasks]
    );

    const doneTasks = useMemo(
        () => filteredTasks.filter((t) => t.done),
        [filteredTasks]
    );

    const handleToggleCollapse = useCallback((noteId) => {
        setCollapsedNotes((prev) => ({
            ...prev,
            [noteId]: !prev[noteId],
        }));
    }, []);

    const handleClearFilters = useCallback(() => {
        setStatusFilter('all');
        setPlanFilter('all');
        setSearchQuery('');
        setSelectedFolderId('all');
    }, []);

    const hasAnyNotes = Array.isArray(notes) && notes.some((n) => n && !n.deletedAt);
    const hasAnyTasks = allTasks.length > 0;
    const hasFilteredTasks = filteredTasks.length > 0;

    return (
        <div className="tasks-view">
            {editing && <TaskPlanner task={editing === 'new' ? null : editing} notes={activeNotes}
                onClose={() => setEditing(null)} onSave={async (task, details) => {
                    const error = await onSaveTask(task, details);
                    if (!error && !task) {
                        handleClearFilters();
                        if (details.noteId) setCollapsedNotes(prev => ({ ...prev, [details.noteId]: false }));
                    }
                    return error;
                }} />}
            <header className="tasks-header">
                <div className="tasks-header-left">
                    {onBack && (
                        <button
                            type="button"
                            className="tasks-back-btn"
                            onClick={onBack}
                            aria-label="Back to editor"
                        >
                            <ArrowLeft size={15} />
                            <span>Back</span>
                        </button>
                    )}
                    <div className="tasks-title-group">
                        <CheckSquare size={18} className="tasks-title-icon" />
                        <h1 className="tasks-title">Tasks</h1>
                    </div>
                </div>

                <button className="btn-primary task-add" onClick={() => setEditing('new')}>
                    <Plus size={16} />New task
                </button>
                <div className="tasks-group-switch" role="group" aria-label="Group tasks">
                    <button
                        type="button"
                        className={`tasks-group-btn${groupMode === 'note' ? ' active' : ''}`}
                        onClick={() => setGroupMode('note')}
                        aria-pressed={groupMode === 'note'}
                    >
                        <List size={14} />
                        <span>By Note</span>
                    </button>
                    <button
                        type="button"
                        className={`tasks-group-btn${groupMode === 'status' ? ' active' : ''}`}
                        onClick={() => setGroupMode('status')}
                        aria-pressed={groupMode === 'status'}
                    >
                        <Columns2 size={14} />
                        <span>By Status</span>
                    </button>
                </div>
            </header>

            <div className="tasks-scroll-area">
                <div className="tasks-container">
                    <section className="tasks-stats-card" aria-label="Task summary">
                        <div className="tasks-stat-item">
                            <span className="tasks-stat-label">Total</span>
                            <span className="tasks-stat-value">{stats.total}</span>
                        </div>
                        <div className="tasks-stat-item">
                            <span className="tasks-stat-label">Open</span>
                            <span className="tasks-stat-value open">{stats.open}</span>
                        </div>
                        <div className="tasks-stat-item">
                            <span className="tasks-stat-label">Done</span>
                            <span className="tasks-stat-value done">{stats.done}</span>
                        </div>
                        <div className="tasks-progress-block">
                            <div className="tasks-progress-header">
                                <span className="tasks-progress-label">Completion</span>
                                <span className="tasks-progress-pct">{stats.completionPct}%</span>
                            </div>
                            <div
                                className="tasks-progress-track"
                                role="progressbar"
                                aria-valuenow={stats.completionPct}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <div
                                    className="tasks-progress-fill"
                                    style={{ width: `${stats.completionPct}%` }}
                                />
                            </div>
                        </div>
                    </section>

                    <div className="tasks-toolbar">
                        <div className="tasks-status-tabs" role="tablist" aria-label="Filter by status">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={statusFilter === 'all'}
                                className={`tasks-status-tab${statusFilter === 'all' ? ' active' : ''}`}
                                onClick={() => { setStatusFilter('all'); setPlanFilter('all'); }}
                            >
                                <span>All</span>
                                <span className="tasks-tab-count">{stats.total}</span>
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={statusFilter === 'open'}
                                className={`tasks-status-tab${statusFilter === 'open' ? ' active' : ''}`}
                                onClick={() => setStatusFilter('open')}
                            >
                                <span>Open</span>
                                <span className="tasks-tab-count">{stats.open}</span>
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={statusFilter === 'done'}
                                className={`tasks-status-tab${statusFilter === 'done' ? ' active' : ''}`}
                                onClick={() => { setStatusFilter('done'); setPlanFilter('all'); }}
                            >
                                <span>Done</span>
                                <span className="tasks-tab-count">{stats.done}</span>
                            </button>
                        </div>

                        <div className="tasks-filter-controls">
                            <div className="tasks-search-wrap">
                                <Search size={14} className="tasks-search-icon" />
                                <input
                                    type="text"
                                    className="tasks-search-input"
                                    placeholder="Search tasks or notes..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    aria-label="Search tasks"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        className="tasks-search-clear"
                                        onClick={() => setSearchQuery('')}
                                        aria-label="Clear search"
                                    >
                                        <X size={13} />
                                    </button>
                                )}
                            </div>

                            <div className="tasks-dropdown" ref={dropdownRef}>
                                <button
                                    type="button"
                                    className={`tasks-dropdown-trigger${effectiveFolderId !== 'all' ? ' active' : ''}`}
                                    onClick={() => setFolderMenuOpen((prev) => !prev)}
                                    aria-haspopup="listbox"
                                    aria-expanded={folderMenuOpen}
                                >
                                    <Folder size={14} />
                                    <span className="tasks-dropdown-label">{selectedFolderLabel}</span>
                                    <ChevronDown size={14} />
                                </button>

                                {folderMenuOpen && (
                                    <div className="tasks-dropdown-menu" role="listbox" aria-label="Filter by folder">
                                        {folderOptions.map((option) => {
                                            const isSelected = option.id === effectiveFolderId;
                                            return (
                                                <button
                                                    key={option.id}
                                                    type="button"
                                                    role="option"
                                                    aria-selected={isSelected}
                                                    className={`tasks-dropdown-option${isSelected ? ' selected' : ''}`}
                                                    onClick={() => {
                                                        setSelectedFolderId(option.id);
                                                        setFolderMenuOpen(false);
                                                    }}
                                                >
                                                    <span className="tasks-dropdown-option-name">{option.label}</span>
                                                    <span className="tasks-dropdown-option-count">{option.count}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {hasAnyTasks && <div className="plan-filters" role="group" aria-label="Plan filters">
                        {Object.entries({ all: 'Any date', late: 'Overdue', today: 'Today', upcoming: 'Upcoming', high: 'High priority' }).map(([key, label]) => (
                            <button key={key} aria-pressed={planFilter === key} onClick={() => {
                                setPlanFilter(key);
                                if (key !== 'all') setStatusFilter('open');
                            }}>
                                {label}
                                {key !== 'all' && <span>{allTasks.filter(t => taskMatches(t, key, today)).length}</span>}
                            </button>
                        ))}
                    </div>}

                    {!hasAnyNotes && (
                        <div className="tasks-empty">
                            <div className="tasks-empty-icon">
                                <FileText size={22} />
                            </div>
                            <h2 className="tasks-empty-title">No notes yet</h2>
                            <p className="tasks-empty-desc">
                                Create a note and add markdown checkboxes like <code>- [ ] Task</code> to track them here.
                            </p>
                        </div>
                    )}

                    {hasAnyNotes && !hasAnyTasks && (
                        <div className="tasks-empty">
                            <div className="tasks-empty-icon">
                                <CheckSquare size={22} />
                            </div>
                            <h2 className="tasks-empty-title">No tasks found</h2>
                            <p className="tasks-empty-desc">
                                Add markdown checkboxes (<code>- [ ]</code> or <code>- [x]</code>) to any unlocked note to build your task board.
                            </p>
                        </div>
                    )}

                    {hasAnyTasks && !hasFilteredTasks && (
                        <div className="tasks-empty">
                            <div className="tasks-empty-icon">
                                <Search size={22} />
                            </div>
                            <h2 className="tasks-empty-title">No matching tasks</h2>
                            <p className="tasks-empty-desc">
                                Try another date, priority, status, folder or search.
                            </p>
                            <button type="button" className="tasks-empty-btn" onClick={handleClearFilters}>
                                Clear filters
                            </button>
                        </div>
                    )}

                    {hasFilteredTasks && groupMode === 'note' && (
                        <div className="tasks-groups">
                            {groupedByNote.map((group) => {
                                const isCollapsed = Boolean(collapsedNotes[group.noteId]);
                                return (
                                    <section key={group.noteId} className="tasks-note-card">
                                        <div className={`tasks-note-header${isCollapsed ? ' collapsed' : ''}`}>
                                            <div className="tasks-note-header-left">
                                                <button
                                                    type="button"
                                                    className="tasks-collapse-btn"
                                                    onClick={() => handleToggleCollapse(group.noteId)}
                                                    aria-label={isCollapsed ? `Expand ${group.noteTitle}` : `Collapse ${group.noteTitle}`}
                                                    aria-expanded={!isCollapsed}
                                                >
                                                    {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="tasks-note-badge"
                                                    onClick={() => onSelectNote?.(group.noteId)}
                                                    title={`Open ${group.noteTitle}`}
                                                >
                                                    <FileText size={14} />
                                                    <span className="tasks-note-badge-text">{group.noteTitle}</span>
                                                </button>
                                                {group.folderId && (
                                                    <span className="tasks-folder-pill">
                                                        <Folder size={11} />
                                                        {group.folderName}
                                                    </span>
                                                )}
                                            </div>
                                            <span className="tasks-note-count">
                                                {group.doneCount}/{group.tasks.length}
                                            </span>
                                        </div>

                                        {!isCollapsed && (
                                            <div className="tasks-list">
                                                {group.tasks.map((task) => (
                                                    <TaskRow
                                                        key={task.id}
                                                        task={task}
                                                        showOrigin={false}
                                                        today={today}
                                                        onPlan={setEditing}
                                                        onToggle={onToggleTask}
                                                        onSelectNote={onSelectNote}
                                                    />
                                                ))}
                                            </div>
                                        )}
                                    </section>
                                );
                            })}
                        </div>
                    )}

                    {hasFilteredTasks && groupMode === 'status' && (
                        <div className="tasks-kanban">
                            <section className="tasks-kanban-col" aria-label="Open tasks">
                                <div className="tasks-kanban-col-header">
                                    <span className="tasks-kanban-col-title">
                                        <span className="tasks-status-dot open" />
                                        Open
                                    </span>
                                    <span className="tasks-note-count">{openTasks.length}</span>
                                </div>
                                {openTasks.length > 0 ? (
                                    <div className="tasks-list">
                                        {openTasks.map((task) => (
                                            <TaskRow
                                                key={task.id}
                                                task={task}
                                                showOrigin
                                                today={today}
                                                onPlan={setEditing}
                                                onToggle={onToggleTask}
                                                onSelectNote={onSelectNote}
                                            />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="tasks-col-empty">No open tasks</div>
                                )}
                            </section>

                            <section className="tasks-kanban-col" aria-label="Completed tasks">
                                <div className="tasks-kanban-col-header">
                                    <span className="tasks-kanban-col-title">
                                        <span className="tasks-status-dot done" />
                                        Done
                                    </span>
                                    <span className="tasks-note-count">{doneTasks.length}</span>
                                </div>
                                {doneTasks.length > 0 ? (
                                    <div className="tasks-list">
                                        {doneTasks.map((task) => (
                                            <TaskRow
                                                key={task.id}
                                                task={task}
                                                showOrigin
                                                today={today}
                                                onPlan={setEditing}
                                                onToggle={onToggleTask}
                                                onSelectNote={onSelectNote}
                                            />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="tasks-col-empty">No completed tasks</div>
                                )}
                            </section>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default TasksView;
