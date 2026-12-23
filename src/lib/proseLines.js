// Keep source line numbers intact when skipping Markdown code examples.
export function* proseLines(content) {
    let fence = '';
    for (const [index, line] of content.split(/\r?\n/).entries()) {
        const text = line.trimStart().replace(/^(?:>\s*)+/, '');
        const marker = text.match(/^(`{3,}|~{3,})/)?.[0];
        if (fence) {
            if (marker?.startsWith(fence) && !text.slice(marker.length).trim()) fence = '';
        } else if (marker) {
            fence = marker;
        } else {
            yield [index, line];
        }
    }
}
