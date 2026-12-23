export const scenes = { forest: 'Evergreen', sunset: 'Afterglow', lunar: 'Moonrise', aurora: 'Aurora' };
const storageKey = 'zenmark-appearance';

export function appearanceFrom(data) {
    return {
        scene: typeof data?.scene === 'string' && Object.hasOwn(scenes, data.scene) ? data.scene : 'forest',
        name: typeof data?.name === 'string' ? data.name.trim().slice(0, 24) : '',
        motion: data?.motion !== false,
    };
}

export function readAppearance() {
    try {
        return appearanceFrom(JSON.parse(localStorage.getItem(storageKey)));
    } catch {
        return appearanceFrom(null);
    }
}

export function saveAppearance(value) {
    localStorage.setItem(storageKey, JSON.stringify(value));
}
