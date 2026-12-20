import { memo, useEffect, useRef } from 'react';

// Draw at the actual banner size so the horizon stays in frame on small screens.
function paint(canvas) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx || !width || !height) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const w = width * 240 / height;
    ctx.scale(canvas.width / w, canvas.height / 240);
    const sun = w * (w < 520 ? 0.81 : 0.74);
    let seed = 9281;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const fill = (gradient, stops) => {
        stops.forEach((color, i) => gradient.addColorStop(i / (stops.length - 1), color));
        ctx.fillStyle = gradient;
    };
    const circle = (x, y, radius) => {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
    };

    fill(ctx.createLinearGradient(0, 0, 0, 160), ['#113238', '#40847e', '#a4d7b5', '#ffdaa2']);
    ctx.fillRect(0, 0, w, 240);
    fill(ctx.createRadialGradient(sun, 89, 10, sun, 89, 216), ['#fff5bbab', '#fff3a526', '#fff3a500']);
    ctx.fillRect(0, 0, w, 170);
    ctx.fillStyle = '#fef5c7';
    circle(sun, 87, w < 520 ? 22 : 31);
    for (let i = 0; i < w / 6; i++) {
        ctx.globalAlpha = rand() * 0.75;
        circle(rand() * w, rand() * 74, rand() * 0.9);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#163e3b';
    for (const [dx, y, size] of [[-94, 51, 8], [-116, 58, 5], [-73, 42, 5], [70, 75, 4], [82, 68, 6]]) {
        const x = sun + dx;
        ctx.beginPath();
        ctx.moveTo(x - size, y - 2);
        ctx.quadraticCurveTo(x - 3, y - 2, x, y + 1);
        ctx.quadraticCurveTo(x + 3, y - 3, x + size, y - 4);
        ctx.quadraticCurveTo(x + 2, y, x, y + 3);
        ctx.fill();
    }

    function pine(x, y, h) {
        ctx.beginPath();
        ctx.moveTo(x, y - h);
        for (let i = 1; i <= 9; i++) {
            ctx.lineTo(x + h * i * 0.019, y - h + h * i * 0.106);
            ctx.lineTo(x + h * i * 0.009, y - h + h * i * 0.1);
        }
        ctx.lineTo(x, y);
        for (let i = 9; i > 0; i--) {
            ctx.lineTo(x - h * i * 0.009, y - h + h * i * 0.1);
            ctx.lineTo(x - h * i * 0.019, y - h + h * i * 0.106);
        }
        ctx.fill();
    }

    function ridge(color, base, slope, trees, phase) {
        ctx.fillStyle = color;
        const points = [];
        let jitter = 0;
        for (let x = 0; x <= w + 2; x += 1.5) {
            const d = x - sun;
            jitter = jitter * 0.87 + (rand() - 0.5) * 3;
            const slopeHeight = Math.min(145, Math.abs(d) * slope);
            const y = base - slopeHeight + Math.sin(d / 40 + phase) * 12
                + Math.sin(d / 17 + phase) * 4 + jitter;
            points.push([x, y]);
            if (trees) pine(x, y + 3, (0.3 + rand()) * trees + 4);
        }
        ctx.beginPath();
        ctx.moveTo(0, 240);
        for (const [x, y] of points) ctx.lineTo(x, y);
        ctx.lineTo(w, 240);
        ctx.fill();
    }

    ridge('#679987', 128, 0.29, 0, 1);
    ridge('#457f73', 149, 0.31, 0, 5);
    ridge('#28635d', 163, 0.23, 5, 3);
    ridge('#154943', 178, 0.22, 12, 4);
    fill(ctx.createLinearGradient(0, 169, 0, 240), ['#8ab6a0', '#367873', '#174443']);
    ctx.fillRect(0, 169, w, 71);
    for (let i = 0; i < w; i++) {
        const y = rand() * 71;
        const x = rand() < 0.42 ? sun + (rand() - 0.5) * (20 + y) : rand() * w;
        ctx.fillStyle = Math.abs(x - sun) < 15 + y / 3 ? '#fff2a94d' : '#154b4533';
        ctx.fillRect(x, 169 + y, 1 + rand() * 14, 0.4 + rand());
    }
    ridge('#0d3835', 244, 0.35, 21, 0);
    ridge('#082825', 286, 0.54, 40, 4);
    ctx.fillStyle = '#061d1d';
    for (let i = 0; i < w / 7; i++) {
        const x = rand() * w;
        const distance = Math.abs(sun - x) / Math.min(320, w * 0.25);
        if (distance > 0.57) pine(x, 267, 30 + rand() * 164 * Math.min(distance, 1));
    }
}

export default memo(function Landscape() {
    const ref = useRef(null);
    useEffect(() => {
        const canvas = ref.current;
        const observer = new ResizeObserver(() => paint(canvas));
        observer.observe(canvas);
        return () => observer.disconnect();
    }, []);
    return <canvas ref={ref} aria-hidden="true" />;
});
