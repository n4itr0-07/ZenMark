import React, { useEffect, useId } from 'react';
import { X, Keyboard } from 'lucide-react';

const SHORTCUT_GROUPS = [
    {
        category: 'General',
        items: [
            { keys: ['Ctrl', 'P'], action: 'Command palette' },
            { keys: ['Ctrl', 'S'], action: 'Save note' },
            { keys: ['Alt', 'N'], action: 'New note' },
            { keys: ['Alt', 'D'], action: 'Open today’s note' },
            { keys: ['Ctrl', 'Enter'], action: 'Save quick capture on Home' },
            { keys: ['Alt', 'T'], action: 'Toggle theme' },
            { keys: ['Ctrl', '/'], action: 'Shortcuts' },
        ],
    },
    {
        category: 'Formatting',
        items: [
            { keys: ['Ctrl', 'B'], action: 'Bold' },
            { keys: ['Ctrl', 'I'], action: 'Italic' },
            { keys: ['Ctrl', 'K'], action: 'Insert link' },
            { keys: ['Ctrl', '`'], action: 'Inline code' },
            { keys: ['Ctrl', 'H'], action: 'Heading' },
            { keys: ['Ctrl', 'Shift', 'S'], action: 'Strikethrough' },
            { keys: ['Ctrl', 'Shift', 'Q'], action: 'Quote' },
            { keys: ['Ctrl', 'Shift', 'L'], action: 'List' },
            { keys: ['Ctrl', 'Shift', 'C'], action: 'Code block' },
        ],
    },
];

const ShortcutsModal = ({ isOpen, onClose }) => {
    const titleId = useId();

    useEffect(() => {
        if (!isOpen) return;
        const handleEscape = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose?.();
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <>
            <div className="modal-backdrop" onClick={onClose} />
            <div
                className="modal shortcuts-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Keyboard size={19} color="var(--primary-color)" aria-hidden="true" />
                        <h2 id={titleId} className="modal-title">Keyboard Shortcuts</h2>
                    </div>
                    <button
                        type="button"
                        className="icon-btn"
                        onClick={onClose}
                        aria-label="Close modal"
                    >
                        <X size={18} />
                    </button>
                </div>
                <div className="modal-body" style={{ padding: '16px 20px' }}>
                    {SHORTCUT_GROUPS.map((group, groupIndex) => (
                        <div
                            key={group.category}
                            style={{ marginBottom: groupIndex < SHORTCUT_GROUPS.length - 1 ? '20px' : '4px' }}
                        >
                            <div
                                style={{
                                    fontSize: '0.7rem',
                                    fontWeight: 600,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.08em',
                                    color: 'var(--text-muted)',
                                    marginBottom: '10px',
                                }}
                            >
                                {group.category}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                {group.items.map((shortcut) => (
                                    <div
                                        key={shortcut.action}
                                        style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: '12px',
                                            padding: '6px 0',
                                        }}
                                    >
                                        <span style={{ color: 'var(--text-primary)', fontSize: '0.85rem' }}>
                                            {shortcut.action}
                                        </span>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                                            {shortcut.keys.map((key, i) => (
                                                <React.Fragment key={key}>
                                                    <kbd className="kbd">{key}</kbd>
                                                    {i < shortcut.keys.length - 1 && (
                                                        <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>+</span>
                                                    )}
                                                </React.Fragment>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </>
    );
};

export default ShortcutsModal;
