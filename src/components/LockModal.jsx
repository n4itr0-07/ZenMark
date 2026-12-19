import React, { useState, useEffect, useId } from 'react';
import { X, Lock, Unlock, Eye, EyeOff, ShieldCheck } from 'lucide-react';

const LockModalContent = ({ onClose, mode, onSubmit }) => {
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const titleId = useId();
    const passwordId = useId();
    const confirmId = useId();

    useEffect(() => {
        const handleEscape = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose?.();
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => document.removeEventListener('keydown', handleEscape);
    }, [onClose]);

    const isLocking = mode === 'lock';
    const title = isLocking ? 'Lock Note' : 'Unlock Note';

    const handleSubmit = (e) => {
        e.preventDefault();
        setError('');
        if (!password) {
            setError('Password is required');
            return;
        }
        if (isLocking && password.length < 4) {
            setError('Password must be at least 4 characters');
            return;
        }
        if (isLocking && password !== confirm) {
            setError('Passwords do not match');
            return;
        }
        onSubmit?.(password);
    };

    return (
        <>
            <div className="modal-backdrop" onClick={onClose} />
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                style={{ maxWidth: '380px' }}
            >
                <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {isLocking
                            ? <Lock size={19} color="var(--primary-color)" aria-hidden="true" />
                            : <Unlock size={19} color="var(--primary-color)" aria-hidden="true" />}
                        <h2 id={titleId} className="modal-title">{title}</h2>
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

                <form onSubmit={handleSubmit} style={{ padding: '18px 20px' }}>
                    <div style={{ marginBottom: '12px' }}>
                        <label
                            htmlFor={passwordId}
                            style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '6px', display: 'block', fontWeight: 500 }}
                        >
                            Password
                        </label>
                        <div style={{ position: 'relative' }}>
                            <input
                                id={passwordId}
                                type={showPassword ? 'text' : 'password'}
                                className="custom-field has-action"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete={isLocking ? 'new-password' : 'current-password'}
                                autoFocus
                                placeholder={isLocking ? 'Enter password' : 'Enter password to unlock'}
                            />
                            <button
                                type="button"
                                className="icon-btn"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                style={{
                                    position: 'absolute',
                                    right: '6px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    minWidth: '28px',
                                    minHeight: '28px',
                                    padding: '4px',
                                }}
                            >
                                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                            </button>
                        </div>
                    </div>

                    {isLocking && (
                        <div style={{ marginBottom: '12px' }}>
                            <label
                                htmlFor={confirmId}
                                style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '6px', display: 'block', fontWeight: 500 }}
                            >
                                Confirm Password
                            </label>
                            <input
                                id={confirmId}
                                type={showPassword ? 'text' : 'password'}
                                className="custom-field"
                                value={confirm}
                                onChange={(e) => setConfirm(e.target.value)}
                                autoComplete="new-password"
                                placeholder="Confirm password"
                            />
                        </div>
                    )}

                    {error && (
                        <div role="alert" style={{ color: 'var(--danger)', fontSize: '0.8rem', marginBottom: '12px' }}>
                            {error}
                        </div>
                    )}

                    {isLocking && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.75rem', marginBottom: '14px' }}>
                            <ShieldCheck size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
                            <span>AES-256 encryption — cannot be recovered without the password</span>
                        </div>
                    )}

                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        <button type="button" className="btn-secondary" onClick={onClose}>
                            Cancel
                        </button>
                        <button type="submit" className="btn-primary">
                            {isLocking ? 'Lock' : 'Unlock'}
                        </button>
                    </div>
                </form>
            </div>
        </>
    );
};

const LockModal = ({ isOpen, onClose, mode, onSubmit }) => {
    if (!isOpen) return null;
    return <LockModalContent key={mode} onClose={onClose} mode={mode} onSubmit={onSubmit} />;
};

export default LockModal;
