import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export default function WorkspaceDialog({ title, onClose, children }) {
    const ref = useRef(null);
    const titleId = useId();
    useEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);

    return (
        <dialog ref={ref} className="workspace-dialog" aria-labelledby={titleId}
            onCancel={onClose} onClick={event => {
                if (event.target === event.currentTarget) onClose();
            }}>
            <div className="workspace-dialog-body">
                <header>
                    <h2 id={titleId}>{title}</h2>
                    <button type="button" className="icon-btn" aria-label="Close dialog" onClick={onClose}>
                        <X size={18} />
                    </button>
                </header>
                {children}
            </div>
        </dialog>
    );
}
