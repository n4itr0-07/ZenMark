import { openZenMarkDB, IMAGES_STORE } from './storage';

const DATA_IMAGE_URL_REGEX = /^data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/;
const IMAGE_REF_REGEX = /^img:\/\/([a-zA-Z0-9_-]+)$/;
const SAFE_IMAGE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const INLINE_DATA_IMAGE_REGEX = /!\[([^\]]*)\]\(\s*(data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/]+={0,2})(\s+"[^"]*")?\s*\)/g;
const INLINE_IMAGE_REF_REGEX = /(!\[[^\]]*\]\(\s*)(img:\/\/([a-zA-Z0-9_-]+))(\s*(?:"[^"]*")?\s*\))/g;
const REF_DEF_IMAGE_REF_REGEX = /^(\s*\[[^\]]+\]:\s*)(img:\/\/([a-zA-Z0-9_-]+))/gm;
const MAX_IMAGE_DATA_URL_LENGTH = 15 * 1024 * 1024;
const MAX_IMAGE_NAME_LENGTH = 200;

const memoryCache = new Map();

function sanitizeImageName(name) {
    if (typeof name !== 'string') return 'image';
    // eslint-disable-next-line no-control-regex
    const cleaned = name.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!cleaned) return 'image';
    return cleaned.slice(0, MAX_IMAGE_NAME_LENGTH);
}

function isValidDataImageUrl(value) {
    return (
        typeof value === 'string' &&
        value.length <= MAX_IMAGE_DATA_URL_LENGTH &&
        DATA_IMAGE_URL_REGEX.test(value)
    );
}

function generateImageId() {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        const bytes = new Uint8Array(5);
        crypto.getRandomValues(bytes);
        const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        return `img_${hex}`;
    }
    const fallback = Math.random().toString(16).slice(2, 12).padEnd(10, '0');
    return `img_${fallback}`;
}

async function transformOutsideCodeFences(markdown, transformer) {
    const lines = markdown.split(/(\r?\n)/);
    const segments = [];
    let buffer = [];
    let activeFence = null;

    const flush = (isCode) => {
        if (buffer.length > 0) {
            segments.push({ isCode, text: buffer.join('') });
            buffer = [];
        }
    };

    for (let i = 0; i < lines.length; i += 2) {
        const line = lines[i];
        const eol = lines[i + 1] ?? '';
        const fenceMatch = line.match(/^[ ]{0,3}(`{3,}|~{3,})/);

        if (!activeFence && fenceMatch) {
            flush(false);
            activeFence = fenceMatch[1];
            buffer.push(line + eol);
        } else if (activeFence) {
            buffer.push(line + eol);
            const closingRegex = new RegExp(`^[ ]{0,3}${activeFence[0]}{${activeFence.length},}\\s*$`);
            if (closingRegex.test(line)) {
                flush(true);
                activeFence = null;
            }
        } else {
            buffer.push(line + eol);
        }
    }

    flush(Boolean(activeFence));

    let output = '';
    for (const segment of segments) {
        if (segment.isCode) {
            output += segment.text;
        } else {
            output += await transformer(segment.text);
        }
    }
    return output;
}

export function isImageRef(url) {
    return typeof url === 'string' && IMAGE_REF_REGEX.test(url);
}

export function extractImageId(url) {
    if (typeof url !== 'string') return null;
    const match = url.match(IMAGE_REF_REGEX);
    return match ? match[1] : null;
}

export async function saveImageAsset(dataUrl, name = 'image') {
    if (typeof dataUrl !== 'string') {
        throw new Error('Invalid image data URL.');
    }

    const normalized = dataUrl.trim();
    if (!isValidDataImageUrl(normalized)) {
        throw new Error(
            'Unsupported image format or size. Only PNG, JPEG, GIF, WebP, and AVIF base64 images are allowed.'
        );
    }

    const db = await openZenMarkDB();
    let id = generateImageId();
    for (let attempt = 0; attempt < 5; attempt++) {
        if (!memoryCache.has(id)) {
            const existing = await db.get(IMAGES_STORE, id);
            if (!existing) break;
        }
        id = generateImageId();
    }

    const record = {
        id,
        dataUrl: normalized,
        name: sanitizeImageName(name),
        createdAt: new Date().toISOString(),
    };

    await db.put(IMAGES_STORE, record);
    memoryCache.set(id, normalized);

    return `img://${id}`;
}

export async function getImageAsset(id) {
    if (typeof id !== 'string') return null;

    const normalizedId = isImageRef(id) ? extractImageId(id) : id;
    if (!normalizedId || !SAFE_IMAGE_ID_REGEX.test(normalizedId)) {
        return null;
    }

    const cached = memoryCache.get(normalizedId);
    if (cached) return cached;

    try {
        const db = await openZenMarkDB();
        const record = await db.get(IMAGES_STORE, normalizedId);
        if (!record || !isValidDataImageUrl(record.dataUrl)) {
            return null;
        }
        memoryCache.set(normalizedId, record.dataUrl);
        return record.dataUrl;
    } catch {
        return null;
    }
}

export async function extractInlineDataImages(markdown) {
    if (typeof markdown !== 'string' || !markdown.includes('data:image/')) {
        return {
            content: typeof markdown === 'string' ? markdown : '',
            migratedCount: 0,
        };
    }

    const dedupeRefs = new Map();
    let migratedCount = 0;

    const content = await transformOutsideCodeFences(markdown, async (segment) => {
        if (!segment.includes('data:image/')) return segment;

        const matches = Array.from(segment.matchAll(INLINE_DATA_IMAGE_REGEX));
        if (matches.length === 0) return segment;

        let result = '';
        let cursor = 0;

        for (const match of matches) {
            const fullMatch = match[0];
            const alt = match[1] ?? '';
            const dataUrl = match[2];
            const titlePart = match[3] ?? '';
            const start = match.index;

            result += segment.slice(cursor, start);
            cursor = start + fullMatch.length;

            try {
                let ref = dedupeRefs.get(dataUrl);
                if (!ref) {
                    ref = await saveImageAsset(dataUrl, alt || 'image');
                    dedupeRefs.set(dataUrl, ref);
                }
                result += `![${alt}](${ref}${titlePart})`;
                migratedCount += 1;
            } catch {
                // Keep original token intact if an individual image fails validation or storage
                result += fullMatch;
            }
        }

        result += segment.slice(cursor);
        return result;
    });

    return { content, migratedCount };
}

export async function hydrateImagesForExport(markdown) {
    if (typeof markdown !== 'string' || !markdown.includes('img://')) {
        return typeof markdown === 'string' ? markdown : '';
    }

    const resolvedCache = new Map();

    const resolveId = async (id) => {
        if (resolvedCache.has(id)) {
            return resolvedCache.get(id);
        }
        const asset = await getImageAsset(id);
        resolvedCache.set(id, asset);
        return asset;
    };

    const replaceMatches = async (text, regex, buildReplacement) => {
        const matches = Array.from(text.matchAll(regex));
        if (matches.length === 0) return text;

        let result = '';
        let cursor = 0;

        for (const match of matches) {
            const start = match.index;
            const fullMatch = match[0];
            result += text.slice(cursor, start);
            cursor = start + fullMatch.length;

            const asset = await resolveId(match[3]);
            result += asset ? buildReplacement(match, asset) : fullMatch;
        }

        result += text.slice(cursor);
        return result;
    };

    return transformOutsideCodeFences(markdown, async (segment) => {
        if (!segment.includes('img://')) return segment;

        let updated = await replaceMatches(
            segment,
            INLINE_IMAGE_REF_REGEX,
            (match, asset) => `${match[1]}${asset}${match[4]}`
        );

        updated = await replaceMatches(
            updated,
            REF_DEF_IMAGE_REF_REGEX,
            (match, asset) => `${match[1]}${asset}`
        );

        return updated;
    });
}

export async function getAllImages() {
    const db = await openZenMarkDB();
    const records = await db.getAll(IMAGES_STORE);
    return records.filter(
        (record) =>
            record &&
            typeof record.id === 'string' &&
            SAFE_IMAGE_ID_REGEX.test(record.id) &&
            isValidDataImageUrl(record.dataUrl)
    );
}

export async function restoreImages(images = []) {
    if (!Array.isArray(images) || images.length === 0) return;

    const validRecords = [];
    for (const img of images) {
        if (!img || typeof img !== 'object') continue;
        if (typeof img.id !== 'string' || !SAFE_IMAGE_ID_REGEX.test(img.id)) continue;
        if (typeof img.dataUrl !== 'string') continue;

        const normalizedUrl = img.dataUrl.trim();
        if (!isValidDataImageUrl(normalizedUrl)) continue;

        validRecords.push({
            id: img.id,
            dataUrl: normalizedUrl,
            name: sanitizeImageName(img.name),
            createdAt:
                typeof img.createdAt === 'string' && img.createdAt
                    ? img.createdAt
                    : new Date().toISOString(),
        });
    }

    if (validRecords.length === 0) return;

    const db = await openZenMarkDB();
    const tx = db.transaction(IMAGES_STORE, 'readwrite');
    const store = tx.objectStore(IMAGES_STORE);

    for (const record of validRecords) {
        await store.put(record);
    }

    await tx.done;

    for (const record of validRecords) {
        memoryCache.set(record.id, record.dataUrl);
    }
}
