import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Coffee, Hourglass, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { clockLabel, newClock, readClock, toggleClock } from '../lib/timer';
import WorkspaceDialog from './WorkspaceDialog';

const TimerContext = createContext(null);
const storageKey = 'zenmark-session-clock';
const presets = [
    [25, 'Focus', <Timer size={15} aria-hidden="true" />],
    [50, 'Long focus', <Hourglass size={15} aria-hidden="true" />],
    [5, 'Break', <Coffee size={15} aria-hidden="true" />],
];

function restoreClock() {
    try {
        return readClock(JSON.parse(sessionStorage.getItem(storageKey)), Date.now());
    } catch {
        return newClock();
    }
}

export function FocusTimerButton() {
    const { open, label, active, complete } = useContext(TimerContext);
    return (
        <button type="button" className="focus-clock" aria-label="Focus timer" title="Focus timer"
            data-active={active} onClick={open}>
            <Timer size={16} />
            {active ? <span>{complete ? 'Done' : label}</span> : <span className="timer-idle">Focus</span>}
        </button>
    );
}

export default function FocusTimerProvider({ children }) {
    const [clock, setClock] = useState(restoreClock);
    const [visible, setVisible] = useState(false);
    const [custom, setCustom] = useState('');
    const { minutes, deadline, remaining } = clock;
    const active = deadline !== null || remaining !== minutes * 60;
    const label = clockLabel(remaining);
    const complete = remaining === 0;
    const open = useCallback(() => setVisible(true), []);
    const value = useMemo(() => ({ open, label, active, complete }), [open, label, active, complete]);

    useEffect(() => {
        if (deadline === null) return;
        const tick = () => {
            const now = Date.now();
            setClock(prev => readClock(prev, now));
        };
        const timer = setInterval(tick, 1000);
        document.addEventListener('visibilitychange', tick);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', tick);
        };
    }, [deadline]);

    useEffect(() => {
        try {
            sessionStorage.setItem(storageKey, JSON.stringify(clock));
        } catch {
            // The in-memory clock still works when browser storage is unavailable.
        }
    }, [clock]);

    const choose = duration => {
        setCustom('');
        setClock(newClock(duration));
    };
    const toggle = () => {
        const now = Date.now();
        setClock(prev => toggleClock(prev, now));
    };
    const action = deadline ? 'Pause' : complete ? 'Start again' : active ? 'Resume' : 'Start';

    return (
        <TimerContext.Provider value={value}>
            {children}
            {visible && (
                <WorkspaceDialog title="Focus timer" onClose={() => setVisible(false)}>
                    <div className="timer-face" style={{ '--elapsed': (1 - remaining / (minutes * 60)) * 360 + 'deg' }}>
                        <div data-running={!!deadline}>
                            <strong role="timer">{label}</strong>
                            <span role="status">{complete ? 'Time’s up' : deadline ? 'In progress' : active ? 'Paused' : 'Ready'}</span>
                        </div>
                    </div>
                    <div className="timer-options" role="group" aria-label="Timer presets">
                        {presets.map(([duration, name, icon]) => (
                            <button key={duration} disabled={!!deadline} aria-pressed={minutes === duration}
                                aria-label={name + ' ' + duration + ' min'} title={name}
                                onClick={() => choose(duration)}>
                                {icon}
                                <span className="timer-preset-name">{name}</span>
                                <span className="timer-duration">{duration} min</span>
                            </button>
                        ))}
                    </div>
                    <form className="timer-custom" onSubmit={e => {
                        e.preventDefault();
                        choose(Number(custom));
                    }}>
                        <input aria-label="Custom minutes" placeholder="1–180 min" type="number" inputMode="numeric" min="1" max="180"
                            required disabled={!!deadline} value={custom} onChange={e => setCustom(e.target.value)} />
                        <button disabled={!!deadline || !custom} className="btn-secondary">Set minutes</button>
                    </form>
                    <div className="timer-controls">
                        <button className="btn-secondary" onClick={() => choose(minutes)}><RotateCcw size={15} />Reset</button>
                        <button className="btn-primary" onClick={toggle}>
                            {deadline ? <Pause size={16} /> : <Play size={16} />}{action}
                        </button>
                    </div>
                    <p className="timer-help">The timer keeps running in this tab.</p>
                </WorkspaceDialog>
            )}
        </TimerContext.Provider>
    );
}
