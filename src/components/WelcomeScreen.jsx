import { FocusTimerButton } from './FocusTimer';
import { StudyBanner } from './Flashcards';
import { getCleanNotePreview } from '../lib/notePreview';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Activity, ArrowRight, ArrowUpRight, CalendarDays, CheckSquare, ChevronLeft, ChevronRight,
    Clock, FileText, Info, Keyboard, LayoutGrid, ListChecks, Lock, Menu, Moon, Network,
    PanelLeft, PanelLeftClose, Pin, Plus, Search, Send, Sun, Upload, Zap, Paintbrush,
} from 'lucide-react';
import BrandMark from './BrandMark';
import Landscape from './Landscape';
import Personalize from './Personalize';
import { TEMPLATES } from './templates';
import { TaskBadges, TaskFields } from './TaskPlanner';
import { compareTasks, extractTasksFromNote } from '../lib/tasks';
import { calendarDays, captureContent, localDay } from '../lib/workspace';
import '../styles/dashboard.css';

const formatRelative = (dateStr) => {
    if (!dateStr || !Number.isFinite(Date.parse(dateStr))) return '';
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diffMs / 60000);
    const hrs = Math.floor(diffMs / 3600000);
    const days = Math.floor(diffMs / 86400000);
    if (mins < 1) return 'Now';
    if (mins < 60) return `${mins}m ago`;
    if (hrs < 24) return `${hrs}h ago`;
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days}d ago`;
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(dateStr));
};


function Capture({ draft, onChange, onCapture }) {
    const [saving, setSaving] = useState(false);
    const { text, checklist } = draft;
    const input = useRef(null);

    const submit = async (event) => {
        event.preventDefault();
        const content = captureContent(text, checklist, draft);
        if (!content || saving) return;
        setSaving(true);
        try {
            await onCapture(content, checklist);
        } finally {
            setSaving(false);
        }
    };

    const changeMode = (next) => {
        onChange(prev => ({ ...prev, checklist: next }));
        input.current.focus();
    };

    return (
        <section>
            <h2><Zap />Quick capture</h2>
            <form className="home-panel capture-form" onSubmit={submit}>
                <textarea
                    ref={input}
                    aria-label={checklist ? 'Quick checklist' : 'Quick note'}
                    placeholder={checklist ? 'One task per line…' : 'Write a quick note…'}
                    value={text}
                    readOnly={saving}
                    onChange={e => {
                        const text = e.target.value;
                        onChange(prev => ({ ...prev, text }));
                    }}
                    onKeyDown={e => {
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            e.currentTarget.form.requestSubmit();
                        }
                    }}
                />
                {checklist && <TaskFields value={draft} onChange={onChange} />}
                <div className="capture-bar">
                    <div className="capture-modes" role="group" aria-label="Capture type">
                        <button type="button" aria-pressed={!checklist} onClick={() => changeMode(false)}>
                            <FileText size={14} />Note
                        </button>
                        <button type="button" aria-pressed={checklist} onClick={() => changeMode(true)}>
                            <ListChecks size={16} />Tasks
                        </button>
                    </div>
                    <span className="capture-hint">Ctrl + Enter</span>
                    <button type="submit" className="capture-save" disabled={saving || !text.trim()}>
                        {saving ? 'Saving…' : 'Save'}<Send size={14} />
                    </button>
                </div>
            </form>
        </section>
    );
}

function DailyCalendar({ now, titles, onOpen, tasks, onToggle, onSelect }) {
    const [agenda, setAgenda] = useState(false);
    const [selectedDate, setSelectedDate] = useState(null);
    const dueByDay = useMemo(() => {
        const days = new Map();
        for (const task of tasks) {
            if (!task.due || task.done) continue;
            if (!days.has(task.due)) days.set(task.due, []);
            days.get(task.due).push(task);
        }
        return days;
    }, [tasks]);
    const [selectedMonth, setSelectedMonth] = useState(null);
    const month = selectedMonth || now;
    const shift = offset => {
        const next = new Date(month.getFullYear(), month.getMonth() + offset, 1, 12);
        setSelectedMonth(next);
        setSelectedDate(next);
    };
    const chooseDay = date => {
        if (!agenda) return onOpen(date);
        setSelectedDate(date);
        setSelectedMonth(date);
    };
    const selected = selectedDate || now;
    const dayTasks = dueByDay.get(localDay(selected)) || [];
    const today = localDay(now);

    return (
        <section>
            <h2>
                <CalendarDays />{agenda ? 'Agenda' : 'Daily notes'}
                <button className="home-link" onClick={() => setAgenda(prev => !prev)}>
                    {agenda ? <FileText size={14} /> : <ListChecks size={16} />}
                    {agenda ? 'Daily notes' : 'Agenda'}
                </button>
            </h2>
            <div className="home-panel day-picker">
                <div className="month-bar">
                    <strong aria-live="polite">{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>
                    <button className="today-btn" onClick={() => { setSelectedMonth(null); setSelectedDate(null); }}>Today</button>
                    <button title="Previous month" onClick={() => shift(-1)}><ChevronLeft size={16} /></button>
                    <button title="Next month" onClick={() => shift(1)}><ChevronRight size={16} /></button>
                </div>
                <div className="month-grid" key={month.getFullYear() + '-' + month.getMonth()}>
                    {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(day => <span key={day}>{day}</span>)}
                    {calendarDays(month).map(date => {
                        const key = localDay(date);
                        const exists = titles.has(key);
                        const count = dueByDay.get(key)?.length || 0;
                        const label = agenda
                            ? key + ' · ' + count + (count === 1 ? ' open task' : ' open tasks')
                            : (exists ? 'Open' : 'Create') + ' daily note for ' + key;
                        return (
                            <button
                                key={key}
                                aria-label={label}
                                title={label}
                                aria-current={key === today ? 'date' : undefined}
                                className={month.getMonth() !== date.getMonth() ? 'outside-month' : ''}
                                aria-pressed={agenda ? key === localDay(selected) : undefined}
                                onClick={() => chooseDay(date)}
                            >
                                <span>{date.getDate()}{(agenda ? count > 0 : exists) && <i />}</span>
                            </button>
                        );
                    })}
                </div>
                {agenda ? (
                    <div className="agenda-list">
                        <div className="agenda-head">
                            <strong>{selected.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
                            <button className="home-link" onClick={() => onOpen(selected)}>
                                {titles.has(localDay(selected)) ? 'Open' : 'Create'} daily note <ArrowRight size={13} />
                            </button>
                        </div>
                        {dayTasks.length === 0 && <span>No open tasks due.</span>}
                        {dayTasks.map(task => (
                            <HomeTask key={task.id} task={task} today={today} onToggle={onToggle} onSelect={onSelect} />
                        ))}
                    </div>
                ) : <p><i /> Has daily note</p>}
            </div>
        </section>
    );
}

function NoteList({ notes, onSelect }) {
    const [pinnedOnly, setPinnedOnly] = useState(false);
    const [limit, setLimit] = useState(5);
    const visible = pinnedOnly ? notes.filter(n => n.pinned) : notes;
    return (
        <section>
            <h2>
                <Clock />Recent notes
                <button className="home-link" aria-pressed={pinnedOnly} onClick={() => setPinnedOnly(prev => !prev)}>
                    <Pin size={13} />Pinned
                </button>
            </h2>
            <div className="home-panel home-list">
                {!visible.length && <p>Pin a note in the sidebar to keep it here.</p>}
                {visible.slice(0, limit).map(note => {
                    const title = (note.title || 'Untitled Note').replace(/^🔒\s*/, '');
                    return (
                        <button key={note.id} onClick={() => onSelect(note.id)} className="home-note">
                            {note.locked ? <Lock size={16} /> : note.pinned ? <Pin size={16} /> : <FileText size={16} />}
                            <span><strong>{title}</strong>{getCleanNotePreview(note, 150)}</span>
                            <small>{formatRelative(note.updatedAt)}</small>
                        </button>
                    );
                })}
                {visible.length > limit && <button className="home-link" onClick={() => setLimit(n => n + 10)}>Show more</button>}
            </div>
        </section>
    );
}

function HomeTask({ task, today, onToggle, onSelect }) {
    return (
        <div className="home-task">
            <input type="checkbox" checked={task.done} aria-label={'Complete ' + task.text} onChange={() => onToggle(task)} />
            <button title={'Open ' + task.noteTitle} onClick={() => onSelect(task.noteId)}>
                <strong>{task.text}</strong>{task.noteTitle}
                <TaskBadges task={task} today={today} />
            </button>
        </div>
    );
}

function TaskList({ today, tasks, onToggle, onOpen, onSelect }) {
    const open = tasks.filter(task => !task.done).sort(compareTasks);
    const done = tasks.length - open.length;
    const percent = tasks.length ? Math.round(done * 100 / tasks.length) : 0;
    return (
        <section>
            <h2>
                <CheckSquare />Tasks
                <button className="home-link" onClick={onOpen}>View board <ArrowRight size={14} /></button>
            </h2>
            <div className="home-panel home-list">
                {tasks.length > 0 && (
                    <div className="task-meter">
                        <span>{done} of {tasks.length} completed</span><strong>{percent}%</strong>
                        <progress max={tasks.length} value={done} aria-label="Completed tasks" />
                    </div>
                )}
                {open.slice(0, 5).map(task => (
                    <HomeTask key={task.id} task={task} today={today} onToggle={onToggle} onSelect={onSelect} />
                ))}
                {!open.length && <p>{done ? 'All tasks complete.' : 'Choose Tasks in Quick capture to start a checklist.'}</p>}
            </div>
        </section>
    );
}

function WorkspaceActivity({ notes, now, onGraph }) {
    const { dates, links } = useMemo(() => {
        const dates = new Map();
        let links = 0;
        for (const note of notes) {
            const days = [note.createdAt, note.updatedAt].filter(Boolean).map(value => localDay(new Date(value)));
            for (const key of new Set(days)) dates.set(key, (dates.get(key) || 0) + 1);
            if (!note.locked) links += note.content?.match(/\[\[[^\]]+\]\]/g)?.length || 0;
        }
        return { dates, links };
    }, [notes]);
    return (
        <section>
            <h2>
                <Activity />Activity
                <button className="home-link" onClick={onGraph}><Network size={14} />{links} wiki links</button>
            </h2>
            <div className="home-panel activity-wrap">
                <div className="activity-grid">
                    {Array.from({ length: 84 }, (_, index) => {
                        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + index - 83, 12);
                        const key = localDay(date);
                        const count = dates.get(key) || 0;
                        return <span key={key} title={key + ' · ' + count + ' notes created or last edited'}
                            style={{ opacity: count ? Math.min(1, 0.22 + count * 0.2) : 0.08 }} />;
                    })}
                </div>
                <small>12 weeks ago<span>Today</span></small>
            </div>
        </section>
    );
}

export default function WelcomeScreen({
    notes, onSelectNote, onCreateNote, onOpenDailyNote, onOpenGraph, onOpenTasks, onOpenCards,
    onImportFile, isMobile, sidebarVisible, onOpenSidebar, theme, onToggleTheme,
    onOpenPalette, onShowAbout, draft, onDraftChange, onCapture, onToggleTask, onOpenShortcuts,
    appearance, onAppearanceChange,
}) {
    const fileInput = useRef(null);
    const [personalizing, setPersonalizing] = useState(false);
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const tick = () => setNow(new Date());
        const timer = setInterval(tick, 60000);
        window.addEventListener('focus', tick);
        return () => {
            clearInterval(timer);
            window.removeEventListener('focus', tick);
        };
    }, []);
    const { recent, titles, tasks } = useMemo(() => {
        const recent = notes.filter(n => !n.deletedAt).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        const titles = new Set(recent.map(note => note.title?.trim()));
        const tasks = recent.flatMap(note => extractTasksFromNote(note));
        return { recent, titles, tasks };
    }, [notes]);
    const period = now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening';
    const standalone = !sidebarVisible || isMobile;

    return (
        <>
        <main className="home">
            <header className="home-top">
                <button className="icon-btn" onClick={onOpenSidebar} title={standalone ? 'Open sidebar' : 'Hide sidebar'}>
                    {isMobile ? <Menu size={19} /> : sidebarVisible ? <PanelLeftClose size={18} /> : <PanelLeft size={18} />}
                </button>
                {standalone ? <><BrandMark size={19} />ZenMark</> : 'Home'}
                <span className="local-label"><i />Local workspace</span>
                <FocusTimerButton />
                <button className="icon-btn" title="Search notes and commands" onClick={onOpenPalette}><Search size={17} /></button>
                <button className="icon-btn" title="Keyboard shortcuts" onClick={onOpenShortcuts}><Keyboard size={18} /></button>
                <button className="icon-btn" title="Switch theme" onClick={onToggleTheme}>
                    {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
                </button>
            </header>
            <div className="home-scroll">
                <div className="home-body">
                    <section className="home-hero" data-scene={appearance.scene}>
                        <Landscape scene={appearance.scene} animate={appearance.motion} />
                        <button className="personalize-btn" title="Personalize Home" aria-label="Personalize Home"
                            onClick={() => setPersonalizing(true)}>
                            <Paintbrush size={15} /><span>Customize</span>
                        </button>
                        <div className="hero-content">
                            <p><CalendarDays size={15} />{now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
                            <h1>Good {period}{appearance.name && ', ' + appearance.name}<span>.</span></h1>
                            <div className="hero-actions">
                                <button onClick={() => onCreateNote('blank')}><Plus size={17} />New note</button>
                                <button onClick={() => onOpenDailyNote()}><CalendarDays size={16} />Daily note</button>
                                <button onClick={() => fileInput.current.click()} title="Import Markdown, text or JSON"><Upload size={16} />Import</button>
                                <input hidden ref={fileInput} type="file" accept=".md,.txt,.json" onChange={onImportFile} />
                            </div>
                        </div>
                    </section>
                    <div className="home-columns">
                        <div className="home-stack">
                            <Capture draft={draft} onChange={onDraftChange} onCapture={onCapture} />
                            <StudyBanner notes={recent} onOpen={onOpenCards} />
                            {!!recent.length && <NoteList notes={recent} onSelect={onSelectNote} />}
                            <section>
                                <h2><LayoutGrid />Templates</h2>
                                <div className="template-grid">
                                    {TEMPLATES.slice(1).map(template => {
                                        const { id, icon: Icon, name, color } = template;
                                        return (
                                            <button key={id} className="home-panel" onClick={() => onCreateNote(id)}>
                                                <span style={{ '--ink': color }}><Icon size={19} /></span>
                                                {name}
                                                <ArrowUpRight size={15} />
                                            </button>
                                        );
                                    })}
                                </div>
                            </section>
                        </div>
                        <div className="home-stack">
                            <DailyCalendar now={now} titles={titles} onOpen={onOpenDailyNote}
                                tasks={tasks} onToggle={onToggleTask} onSelect={onSelectNote} />
                            <TaskList today={localDay(now)} tasks={tasks} onOpen={onOpenTasks} onToggle={onToggleTask} onSelect={onSelectNote} />
                            {!!recent.length && <WorkspaceActivity notes={recent} now={now} onGraph={onOpenGraph} />}
                        </div>
                    </div>
                    <footer>
                        Notes stay in this browser.
                        <button onClick={onShowAbout}><Info size={14} />About ZenMark</button>
                    </footer>
                </div>
            </div>
        </main>
        {personalizing && <Personalize appearance={appearance} onSave={onAppearanceChange}
            onClose={() => setPersonalizing(false)} />}
        </>
    );
}
