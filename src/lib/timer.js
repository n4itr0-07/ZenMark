export function newClock(minutes = 25) {
    return { minutes, remaining: minutes * 60, deadline: null };
}

export function readClock(clock, now) {
    if (!clock || !Number.isInteger(clock.minutes) || clock.minutes < 1 || clock.minutes > 180 ||
        !Number.isInteger(clock.remaining) || clock.remaining < 0 || clock.remaining > clock.minutes * 60 ||
        (clock.deadline !== null && !Number.isSafeInteger(clock.deadline))) return newClock();
    if (clock.deadline === null) return clock;
    const seconds = Math.ceil((clock.deadline - now) / 1000);
    if (seconds <= 0) return { ...clock, deadline: null, remaining: 0 };
    return { ...clock, remaining: Math.min(clock.minutes * 60, seconds) };
}

export function toggleClock(clock, now) {
    if (clock.deadline !== null) return { ...readClock(clock, now), deadline: null };
    const remaining = clock.remaining || clock.minutes * 60;
    return { ...clock, remaining, deadline: now + remaining * 1000 };
}

export function clockLabel(seconds) {
    return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}
