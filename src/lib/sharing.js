import { encryptContent, decryptContent } from './crypto';
import { hydrateImagesForExport } from './images';
import { parseRoute, isValidPasteId, isValidShareKey } from './router';

const PRIVATEBIN_HOST = 'https://privatebin.net';

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const MAX_SHARE_PAYLOAD_BYTES = 10 * 1024 * 1024;
const MIN_PBKDF2_ITERATIONS = 10000;
const MAX_PBKDF2_ITERATIONS = 1000000;
const EXPECTED_KEY_BYTES = 32;

export const EXPIRE_OPTIONS = [
    { value: '5min', label: '5 minutes' },
    { value: '10min', label: '10 minutes' },
    { value: '1hour', label: '1 hour' },
    { value: '1day', label: '1 day' },
    { value: '1week', label: '1 week' }
];

const VALID_EXPIRE_VALUES = new Set(EXPIRE_OPTIONS.map((opt) => opt.value));

function extractTitleAndContent(rawContent) {
    let title = 'Shared Note';
    let content = typeof rawContent === 'string' ? rawContent : '';

    const lines = content.split(/\r?\n/);
    if (lines[0]?.startsWith('# ')) {
        const parsedTitle = lines[0].slice(2).trim();
        if (parsedTitle) {
            title = parsedTitle;
        }
        const startLine = lines[1] === '' ? 2 : 1;
        content = lines.slice(startLine).join('\n');
    }

    return { title, content };
}

function base58Encode(bytes) {
    const digits = [0];
    for (let i = 0; i < bytes.length; i++) {
        let carry = bytes[i];
        for (let j = 0; j < digits.length; j++) {
            carry += digits[j] << 8;
            digits[j] = carry % 58;
            carry = (carry / 58) | 0;
        }
        while (carry > 0) {
            digits.push(carry % 58);
            carry = (carry / 58) | 0;
        }
    }
    let output = '';
    for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
        output += BASE58_ALPHABET[0];
    }
    for (let i = digits.length - 1; i >= 0; i--) {
        output += BASE58_ALPHABET[digits[i]];
    }
    return output;
}

function base58Decode(str) {
    const bytes = [0];
    for (let i = 0; i < str.length; i++) {
        const value = BASE58_ALPHABET.indexOf(str[i]);
        if (value < 0) throw new Error('Invalid base58 character');
        let carry = value;
        for (let j = 0; j < bytes.length; j++) {
            carry += bytes[j] * 58;
            bytes[j] = carry & 0xff;
            carry >>= 8;
        }
        while (carry > 0) {
            bytes.push(carry & 0xff);
            carry >>= 8;
        }
    }
    for (let i = 0; i < str.length && str[i] === BASE58_ALPHABET[0]; i++) {
        bytes.push(0);
    }
    return new Uint8Array(bytes.reverse());
}

function randomBytes(length) {
    return crypto.getRandomValues(new Uint8Array(length));
}

function bytesToBase64(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

async function deriveKey(password, salt, iterations = 100000) {
    const keyMaterial = await crypto.subtle.importKey(
        'raw',
        password,
        'PBKDF2',
        false,
        ['deriveBits', 'deriveKey']
    );

    return await crypto.subtle.deriveKey(
        {
            name: 'PBKDF2',
            salt: salt,
            iterations: iterations,
            hash: 'SHA-256'
        },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
    );
}

async function encryptForPrivateBin(content, format = 'markdown') {
    const masterKey = randomBytes(32);
    const iv = randomBytes(16);
    const salt = randomBytes(8);
    const iterations = 100000;

    const encKey = await deriveKey(masterKey, salt, iterations);

    const pasteData = JSON.stringify({
        paste: content
    });

    const encoder = new TextEncoder();
    const plaintext = encoder.encode(pasteData);

    const adata = [
        [bytesToBase64(iv), bytesToBase64(salt), iterations, 256, 128, 'aes', 'gcm', 'none'],
        format === 'markdown' ? 'markdown' : 'plaintext',
        0,
        0
    ];

    const ciphertext = await crypto.subtle.encrypt(
        {
            name: 'AES-GCM',
            iv: iv,
            additionalData: encoder.encode(JSON.stringify(adata)),
            tagLength: 128
        },
        encKey,
        plaintext
    );

    return {
        masterKey,
        payload: {
            v: 2,
            adata: adata,
            ct: bytesToBase64(new Uint8Array(ciphertext)),
            meta: { expire: '1week' }
        }
    };
}

async function decryptFromPrivateBin(payload, masterKey) {
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.adata) || !Array.isArray(payload.adata[0]) || typeof payload.ct !== 'string') {
        throw new Error('Malformed encrypted payload.');
    }

    const adata = payload.adata;
    const [ivB64, saltB64, iterations] = adata[0];

    if (typeof ivB64 !== 'string' || typeof saltB64 !== 'string') {
        throw new Error('Malformed encryption metadata.');
    }

    if (
        typeof iterations !== 'number' ||
        !Number.isInteger(iterations) ||
        iterations < MIN_PBKDF2_ITERATIONS ||
        iterations > MAX_PBKDF2_ITERATIONS
    ) {
        throw new Error('Unsupported encryption parameters.');
    }

    const iv = base64ToBytes(ivB64);
    const salt = base64ToBytes(saltB64);
    const ciphertext = base64ToBytes(payload.ct);

    if (iv.length === 0 || salt.length === 0 || ciphertext.length === 0) {
        throw new Error('Invalid encrypted payload bytes.');
    }

    const encKey = await deriveKey(masterKey, salt, iterations);

    const encoder = new TextEncoder();
    const decrypted = await crypto.subtle.decrypt(
        {
            name: 'AES-GCM',
            iv: iv,
            additionalData: encoder.encode(JSON.stringify(adata)),
            tagLength: 128
        },
        encKey,
        ciphertext
    );

    const decoder = new TextDecoder();
    const data = JSON.parse(decoder.decode(decrypted));

    if (!data || typeof data !== 'object' || typeof data.paste !== 'string') {
        throw new Error('Decrypted payload is empty or invalid.');
    }

    return {
        content: data.paste,
        format: adata[1] === 'markdown' ? 'markdown' : 'text'
    };
}

export async function createShareLink(noteData, options = {}) {
    const { expire = '1week', password } = options;

    try {
        if (!noteData || typeof noteData !== 'object') {
            return { success: false, error: 'Invalid note data.' };
        }

        if (typeof crypto === 'undefined' || !crypto.subtle) {
            return { success: false, error: 'Your browser does not support secure sharing.' };
        }

        const safeExpire = VALID_EXPIRE_VALUES.has(expire) ? expire : '1week';
        const rawBody = typeof noteData.content === 'string' ? noteData.content : '';
        const hydratedBody = await hydrateImagesForExport(rawBody);
        const safeTitle = typeof noteData.title === 'string' ? noteData.title.trim() : '';

        let fullContent = safeTitle
            ? `# ${safeTitle}\n\n${hydratedBody}`
            : hydratedBody;

        if (password) {
            const encrypted = await encryptContent(fullContent, password);
            fullContent = JSON.stringify({ passwordProtected: true, data: encrypted });
        }

        const { masterKey, payload } = await encryptForPrivateBin(
            fullContent,
            noteData.format || 'markdown'
        );

        payload.meta.expire = safeExpire;

        const serializedPayload = JSON.stringify(payload);
        const payloadBytes = new TextEncoder().encode(serializedPayload).byteLength;
        if (payloadBytes > MAX_SHARE_PAYLOAD_BYTES) {
            return {
                success: false,
                error: 'This note is too large to share (including embedded images). Try removing or compressing large images.'
            };
        }

        const response = await fetch(PRIVATEBIN_HOST, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'JSONHttpRequest'
            },
            body: serializedPayload
        });

        let result = null;
        try {
            result = await response.json();
        } catch {
            result = null;
        }

        if (!response.ok) {
            if (response.status === 413) {
                return { success: false, error: 'This note exceeds the sharing server size limit.' };
            }
            if (response.status === 429) {
                return { success: false, error: 'Too many requests. Please wait a moment and try again.' };
            }
            return { success: false, error: result?.message || 'Failed to create share link.' };
        }

        if (!result || result.status !== 0) {
            return { success: false, error: result?.message || 'Failed to create share link.' };
        }

        const pasteId = result.id;
        if (!isValidPasteId(pasteId)) {
            return { success: false, error: 'Received an invalid share identifier from the server.' };
        }

        const encodedKey = base58Encode(masterKey);
        const baseUrl = window.location.origin;
        const url = `${baseUrl}/share?p=${encodeURIComponent(pasteId)}#${encodedKey}`;

        return {
            success: true,
            url,
            pasteId,
            deleteToken: result.deletetoken
        };
    } catch {
        return { success: false, error: 'Failed to create share link. Please try again.' };
    }
}

export async function fetchSharedNote(pasteId, keyBase58) {
    try {
        if (!isValidPasteId(pasteId)) {
            return { success: false, error: 'This share link has an invalid note identifier.' };
        }

        if (!isValidShareKey(keyBase58)) {
            return { success: false, error: 'This share link is missing a valid decryption key.' };
        }

        if (typeof crypto === 'undefined' || !crypto.subtle) {
            return { success: false, error: 'Your browser does not support secure decryption.' };
        }

        let masterKey;
        try {
            masterKey = base58Decode(keyBase58);
        } catch {
            return { success: false, error: 'This share link contains a corrupted decryption key.' };
        }

        if (masterKey.length !== EXPECTED_KEY_BYTES) {
            return { success: false, error: 'This share link contains an invalid decryption key length.' };
        }

        const response = await fetch(`${PRIVATEBIN_HOST}/?${encodeURIComponent(pasteId)}`, {
            headers: {
                'X-Requested-With': 'JSONHttpRequest'
            }
        });

        let result = null;
        try {
            result = await response.json();
        } catch {
            result = null;
        }

        if (!response.ok) {
            if (response.status === 404) {
                return { success: false, error: 'This shared note has expired or been deleted.' };
            }
            if (response.status === 429) {
                return { success: false, error: 'Too many requests. Please wait a moment and try again.' };
            }
            return { success: false, error: result?.message || 'Failed to fetch shared note.' };
        }

        if (!result || result.status !== 0) {
            if (result?.status === 1 && /not found|expired|deleted/i.test(result.message || '')) {
                return { success: false, error: 'This shared note has expired or been deleted.' };
            }
            return { success: false, error: result?.message || 'Failed to fetch shared note.' };
        }

        const decrypted = await decryptFromPrivateBin(result, masterKey);
        const rawContent = decrypted.content;

        try {
            const parsed = JSON.parse(rawContent);
            if (parsed && typeof parsed === 'object' && parsed.passwordProtected === true && parsed.data) {
                return {
                    success: true,
                    passwordProtected: true,
                    encryptedData: parsed.data,
                    format: decrypted.format,
                    timeToLive: result.meta?.time_to_live
                };
            }
        } catch {
            // Content is plain markdown/text rather than password-protected JSON
        }

        const { title, content } = extractTitleAndContent(rawContent);

        return {
            success: true,
            noteData: {
                title,
                content,
                format: decrypted.format
            },
            timeToLive: result.meta?.time_to_live
        };
    } catch {
        return { success: false, error: 'Failed to decrypt shared note. The link may be invalid or expired.' };
    }
}

export async function decryptSharedPassword(encryptedData, password) {
    const decrypted = await decryptContent(encryptedData, password);
    if (decrypted === null) return null;

    return extractTitleAndContent(decrypted);
}

export function isShareRoute() {
    const route = parseRoute();
    return route.page === 'share' && Boolean(route.pasteId && route.shareKey);
}

export function getShareParams() {
    const route = parseRoute();
    if (route.page !== 'share' || !route.pasteId || !route.shareKey) {
        return null;
    }
    return {
        pasteId: route.pasteId,
        key: route.shareKey
    };
}
