import React, { useState, useEffect, useRef, useId } from 'react';
import {
    Share2,
    Copy,
    Check,
    AlertCircle,
    Link2,
    X,
    Clock,
    Loader2,
    Lock,
    Eye,
    EyeOff,
    ShieldCheck,
} from 'lucide-react';
import { createShareLink, EXPIRE_OPTIONS } from '../lib/sharing';

const ShareModalContent = ({ onClose, note }) => {
    const [shareUrl, setShareUrl] = useState('');
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);
    const [expire, setExpire] = useState('1week');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [step, setStep] = useState('options');
    const copiedTimerRef = useRef(null);
    const titleId = useId();
    const passwordId = useId();

    useEffect(() => {
        const handleEscape = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose?.();
            }
        };
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('keydown', handleEscape);
            if (copiedTimerRef.current) {
                clearTimeout(copiedTimerRef.current);
            }
        };
    }, [onClose]);

    const handleShare = async () => {
        if (!note) {
            setError('No active note to share.');
            setStep('error');
            return;
        }
        setStep('generating');
        setError('');

        try {
            const result = await createShareLink(
                {
                    title: note.title || 'Untitled',
                    content: note.content || '',
                    format: note.format || 'markdown',
                },
                { expire, password: password || undefined }
            );

            if (result.success) {
                setShareUrl(result.url);
                setStep('success');
            } else {
                setError(result.error || 'Failed to create share link.');
                setStep('error');
            }
        } catch (err) {
            setError(err?.message || 'Failed to create share link.');
            setStep('error');
        }
    };

    const markCopied = () => {
        setCopied(true);
        if (copiedTimerRef.current) {
            clearTimeout(copiedTimerRef.current);
        }
        copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
    };

    const copyToClipboard = async () => {
        try {
            await navigator.clipboard.writeText(shareUrl);
            markCopied();
        } catch {
            const textarea = document.createElement('textarea');
            textarea.value = shareUrl;
            textarea.setAttribute('readonly', '');
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            markCopied();
        }
    };

    const selectedExpireLabel = EXPIRE_OPTIONS.find((o) => o.value === expire)?.label.toLowerCase() || expire;

    return (
        <>
            <div className="modal-backdrop" onClick={onClose} />
            <div
                className="modal share-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <div className="modal-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Share2 size={19} color="var(--primary-color)" aria-hidden="true" />
                        <h2 id={titleId} className="modal-title">Share Note</h2>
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

                <div className="modal-body">
                    {step === 'options' && (
                        <div className="share-options">
                            <p className="share-description">
                                Create a secure, shareable link for <strong>&ldquo;{note?.title || 'Untitled'}&rdquo;</strong>
                            </p>

                            <div className="share-option-group">
                                <span className="share-option-label">
                                    <Clock size={15} aria-hidden="true" />
                                    Link Expiration
                                </span>
                                <div className="share-expire-grid" role="radiogroup" aria-label="Link expiration">
                                    {EXPIRE_OPTIONS.map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            role="radio"
                                            aria-checked={expire === opt.value}
                                            className={`expire-btn ${expire === opt.value ? 'active' : ''}`}
                                            onClick={() => setExpire(opt.value)}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="share-info-box">
                                <p style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                                    <Lock size={14} color="var(--success)" aria-hidden="true" />
                                    <strong>End-to-end encrypted</strong>
                                </p>
                                <p>Only people with the link can read your note</p>
                            </div>

                            <div className="share-option-group">
                                <label htmlFor={passwordId} className="share-option-label">
                                    <Lock size={15} aria-hidden="true" />
                                    Password Protection (optional)
                                </label>
                                <div style={{ position: 'relative' }}>
                                    <input
                                        id={passwordId}
                                        type={showPassword ? 'text' : 'password'}
                                        className={`custom-field${password ? ' has-action' : ''}`}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        autoComplete="new-password"
                                        placeholder="Leave empty for no password"
                                    />
                                    {password && (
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
                                    )}
                                </div>
                                {password && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                                        <ShieldCheck size={13} aria-hidden="true" style={{ flexShrink: 0 }} />
                                        <span>Viewers will need this password to read the note</span>
                                    </div>
                                )}
                            </div>

                            <button
                                type="button"
                                className="btn-primary share-generate-btn"
                                onClick={handleShare}
                            >
                                <Share2 size={17} aria-hidden="true" />
                                Generate Share Link
                            </button>
                        </div>
                    )}

                    {step === 'generating' && (
                        <div className="share-loading" aria-live="polite">
                            <Loader2 size={30} className="spinner-icon" color="var(--primary-color)" aria-hidden="true" />
                            <p>Encrypting and uploading...</p>
                        </div>
                    )}

                    {step === 'error' && (
                        <div className="share-error" role="alert">
                            <AlertCircle size={30} color="var(--danger)" aria-hidden="true" />
                            <p>{error}</p>
                            <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setStep('options')}
                            >
                                Try Again
                            </button>
                        </div>
                    )}

                    {step === 'success' && (
                        <div className="share-success" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                            <div
                                className="share-success-header"
                                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: 'var(--text-primary)', fontWeight: 600 }}
                            >
                                <Check size={20} color="var(--success)" aria-hidden="true" />
                                <span>Link Created</span>
                            </div>

                            <div className="share-url-container">
                                <Link2 size={16} color="var(--text-muted)" aria-hidden="true" style={{ flexShrink: 0 }} />
                                <input
                                    type="text"
                                    value={shareUrl}
                                    readOnly
                                    className="share-url-input"
                                    aria-label="Shareable link URL"
                                    onClick={(e) => e.target.select()}
                                />
                            </div>

                            <button
                                type="button"
                                className={`btn-primary share-copy-btn${copied ? ' copied' : ''}`}
                                onClick={copyToClipboard}
                            >
                                {copied ? (
                                    <>
                                        <Check size={17} aria-hidden="true" />
                                        Copied to Clipboard
                                    </>
                                ) : (
                                    <>
                                        <Copy size={17} aria-hidden="true" />
                                        Copy Link
                                    </>
                                )}
                            </button>

                            <div
                                className="share-expire-notice"
                                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: '0.8rem' }}
                            >
                                <Clock size={14} aria-hidden="true" />
                                <span>Expires in {selectedExpireLabel}</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
};

const ShareModal = ({ isOpen, onClose, note }) => {
    if (!isOpen) return null;
    return <ShareModalContent key={note?.id || 'share'} onClose={onClose} note={note} />;
};

export default ShareModal;
