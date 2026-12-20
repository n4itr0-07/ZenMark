import { useState } from 'react';
import { CalendarDays, Flag, X } from 'lucide-react';
import WorkspaceDialog from './WorkspaceDialog';

export function TaskFields({ value, onChange }) {
    return (
        <div className="plan-fields">
            <label>
                <CalendarDays size={15} />
                <input type="date" aria-label="Due date" min="0001-01-01" max="9999-12-31"
                    value={value.due || ''} onChange={e => {
                        const due = e.target.value;
                        onChange(prev => ({ ...prev, due }));
                    }} />
            </label>
            {value.due && <button type="button" className="icon-btn" aria-label="Clear due date"
                onClick={() => onChange(prev => ({ ...prev, due: '' }))}><X size={14} /></button>}
            <button className="plan-flag" type="button" aria-pressed={!!value.high}
                onClick={() => onChange(prev => ({ ...prev, high: !prev.high }))}>
                <Flag size={14} />High priority
            </button>
        </div>
    );
}

export function TaskBadges({ task, today }) {
    if (!task.due && !task.high) return null;
    const date = task.due && new Date(task.due + 'T12:00:00');
    const overdue = !task.done && task.due && task.due < today;
    return (
        <span className="plan-badges">
            {task.high && <span className="priority"><Flag size={12} />High</span>}
            {date && <time dateTime={task.due} className={overdue ? 'late' : ''}>
                <CalendarDays size={12} />
                {overdue && 'Overdue · '}
                {task.due === today ? 'Today' : date.toLocaleDateString('en-US', {
                    month: 'short', day: 'numeric',
                    year: task.due.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
                })}
            </time>}
        </span>
    );
}

export function TaskPlanner({ task, notes, onSave, onClose }) {
    const [details, setDetails] = useState(() => ({
        text: task?.text || '', due: task?.due || '', high: !!task?.high, noteId: task?.noteId || '',
    }));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submit = async event => {
        event.preventDefault();
        if (!details.text.trim() || busy) return;
        setBusy(true);
        try {
            const message = await onSave(task, details);
            if (message) setError(message);
            else onClose();
        } catch {
            setError('Could not save this task. Try again.');
        } finally {
            setBusy(false);
        }
    };
    return (
        <WorkspaceDialog title={task ? 'Edit task' : 'New task'} onClose={onClose}>
            <form className="plan-form" onSubmit={submit}>
                <label>Task
                    <input required autoFocus type="text" placeholder="What needs doing?"
                        value={details.text} onChange={e => {
                            const text = e.target.value;
                            setDetails(prev => ({ ...prev, text }));
                        }} />
                </label>
                {!task && <label>Save to
                    <select aria-label="Save to" value={details.noteId} onChange={e => {
                        const noteId = e.target.value;
                        setDetails(prev => ({ ...prev, noteId }));
                    }}>
                        <option value="">New checklist note</option>
                        {notes.filter(note => note.format !== 'text').map(note =>
                            <option key={note.id} value={note.id}>{note.title || 'Untitled Note'}</option>
                        )}
                    </select>
                </label>}
                <TaskFields value={details} onChange={setDetails} />
                {error && <p role="alert">{error}</p>}
                <footer>
                    <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
                    <button className="btn-primary" disabled={busy || !details.text.trim()}>
                        {busy ? 'Saving…' : task ? 'Save changes' : 'Add task'}
                    </button>
                </footer>
            </form>
        </WorkspaceDialog>
    );
}
