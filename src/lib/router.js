export const VALID_VIEW_MODES = Object.freeze(['edit', 'split', 'preview']);

const NOTE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const PASTE_ID_REGEX = /^[a-zA-Z0-9_-]{6,64}$/;
const SHARE_KEY_REGEX = /^[1-9A-HJ-NP-Za-km-z]{16,128}$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;

function getFallbackOrigin() {
    if (typeof window !== 'undefined' && window.location?.origin) {
        return window.location.origin;
    }
    return 'https://zenmark.local';
}

export function isValidNoteId(noteId) {
    return typeof noteId === 'string' && NOTE_ID_REGEX.test(noteId);
}

export function isValidPasteId(pasteId) {
    return typeof pasteId === 'string' && PASTE_ID_REGEX.test(pasteId);
}

export function isValidShareKey(key) {
    return typeof key === 'string' && SHARE_KEY_REGEX.test(key);
}

export function sanitizeRedirectPath(path) {
    if (typeof path !== 'string' || path.length === 0) return null;
    if (CONTROL_CHARS_REGEX.test(path)) return null;
    if (path.includes('\\')) return null;
    if (!path.startsWith('/') || path.startsWith('//')) return null;

    try {
        const origin = getFallbackOrigin();
        const parsed = new URL(path, origin);

        if (parsed.origin !== origin) return null;
        if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) return null;
        if (parsed.pathname.includes('\\')) return null;

        return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
        return null;
    }
}

export function parseRoute(
    pathname = typeof window !== 'undefined' ? window.location.pathname : '/',
    search = typeof window !== 'undefined' ? window.location.search : '',
    hash = typeof window !== 'undefined' ? window.location.hash : ''
) {
    const emptyRoute = {
        page: 'home',
        noteId: null,
        viewMode: null,
        pasteId: null,
        shareKey: null,
    };

    if (typeof pathname !== 'string') return emptyRoute;

    const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

    if (cleanPath === '/' || cleanPath === '') {
        return emptyRoute;
    }

    if (cleanPath === '/about') {
        return { ...emptyRoute, page: 'about' };
    }

    if (cleanPath === '/graph') {
        return { ...emptyRoute, page: 'graph' };
    }

    if (cleanPath === '/tasks') {
        return { ...emptyRoute, page: 'tasks' };
    }

    if (cleanPath === '/share') {
        const params = new URLSearchParams(typeof search === 'string' ? search : '');
        const rawPasteId = params.get('p');
        const rawKey =
            typeof hash === 'string'
                ? hash.startsWith('#')
                    ? hash.slice(1)
                    : hash
                : '';

        return {
            page: 'share',
            noteId: null,
            viewMode: null,
            pasteId: isValidPasteId(rawPasteId) ? rawPasteId : null,
            shareKey: isValidShareKey(rawKey) ? rawKey : null,
        };
    }

    const noteMatch = cleanPath.match(/^\/notes\/([^/]+)$/);
    if (noteMatch) {
        let decodedId;
        try {
            decodedId = decodeURIComponent(noteMatch[1]);
        } catch {
            return emptyRoute;
        }

        if (!isValidNoteId(decodedId)) {
            return emptyRoute;
        }

        const params = new URLSearchParams(typeof search === 'string' ? search : '');
        const rawMode = params.get('mode');
        const viewMode = VALID_VIEW_MODES.includes(rawMode) ? rawMode : null;

        return {
            page: 'note',
            noteId: decodedId,
            viewMode,
            pasteId: null,
            shareKey: null,
        };
    }

    return emptyRoute;
}

export function buildNotePath(noteId, viewMode) {
    if (!isValidNoteId(noteId)) return '/';
    const basePath = `/notes/${encodeURIComponent(noteId)}`;
    if (viewMode && VALID_VIEW_MODES.includes(viewMode)) {
        return `${basePath}?mode=${viewMode}`;
    }
    return basePath;
}

export function navigateTo(path, { replace = false } = {}) {
    if (typeof window === 'undefined' || !window.history) return;

    const safePath = sanitizeRedirectPath(path);
    if (!safePath) return;

    const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (currentPath === safePath) return;

    if (replace) {
        window.history.replaceState(null, '', safePath);
    } else {
        window.history.pushState(null, '', safePath);
    }
}
