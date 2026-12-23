import { memo, useEffect, useRef } from 'react';

const palettes = {
    forest: {
        sky: ['#113238', '#40847e', '#a4d7b5', '#ffdaa2'],
        light: '#fff5bb', sun: '#fef5c7',
        rock: ['#679987', '#457f73', '#28635d', '#154943', '#0d3835', '#082825', '#061d1d'],
        lake: ['#8ab6a0', '#367873', '#174443'],
    },
    sunset: {
        sky: ['#563c86', '#df6685', '#ff996b', '#ffe49a'],
        light: '#ffcb76', sun: '#fff3b2',
        rock: ['#c76272', '#994977', '#673c68', '#492d54', '#352144', '#24172f', '#180e26'],
        lake: ['#f19383', '#bb5284', '#5d3874'],
    },
    lunar: {
        sky: ['#0d1036', '#303975', '#6869c4', '#e797c0'],
        light: '#bfcaff', sun: '#fffbf4',
        rock: ['#535499', '#444585', '#323369', '#252b57', '#1b2047', '#101733', '#0a0d23'],
        lake: ['#898bd4', '#4b4da3', '#23274e'],
    },
    aurora: {
        sky: ['#071432', '#144668', '#277986', '#99edce'],
        light: '#93ffde', sun: '#eefff9',
        rock: ['#517f99', '#365775', '#20415b', '#16314f', '#102642', '#0a1b30', '#071127'],
        lake: ['#7de6c3', '#305c84', '#183755'],
    },
};

// Draw at the actual banner size so the horizon stays in frame on small screens.
function paint(canvas, scene) {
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

    const palette = palettes[scene];
    const { rock, light } = palette;
    const night = scene === 'lunar' || scene === 'aurora';
    fill(ctx.createLinearGradient(0, 0, 0, 160), palette.sky);
    ctx.fillRect(0, 0, w, 240);
    if (scene === 'aurora') {
        ctx.globalCompositeOperation = 'screen';
        for (let x = 0; x < w; x++) {
            const d = x - sun;
            const h = 60 + 25 * Math.sin(d / 64) + 15 * Math.sin(d / 30);
            const color = d < -70 ? '#8370ff' : '#41ffaf';
            ctx.globalAlpha = .48 + rand() * .22;
            fill(ctx.createLinearGradient(0, h - 105, 0, h + 18),
                [color + '00', color + '2b', color + '76', color + 'e6', color + '00']);
            ctx.fillRect(x, 0, 1.2, 140);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
    }
    fill(ctx.createRadialGradient(sun, 89, 10, sun, 89, 216), [light + (night ? '50' : 'ab'), light + '26', light + '00']);
    ctx.fillRect(0, 0, w, 170);
    ctx.fillStyle = palette.sun;
    for (let i = 0; i < w / (night ? 2 : 6); i++) {
        ctx.globalAlpha = rand() * 0.75;
        circle(rand() * w, rand() * (night ? 118 : 74), rand() * 0.9);
    }
    ctx.globalAlpha = 1;
    if (scene === 'lunar') {
        ctx.beginPath();
        ctx.arc(sun, 76, 25, -Math.PI / 2, Math.PI / 2 + .86, false);
        ctx.bezierCurveTo(sun + 15, 100, sun + 22, 67, sun, 51);
        ctx.fill();
    } else if (scene === 'sunset') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(sun, 96, w < 520 ? 29 : 44, 0, 2 * Math.PI);
        ctx.clip();
        ctx.fillRect(sun - 45, 51, 90, 45);
        for (let i = 0; i < 6; i++) ctx.fillRect(sun - 45, 97 + i * 7, 90, 6 - i * .7);
        ctx.restore();
    } else {
        circle(sun, 87, night ? 13 : w < 520 ? 22 : 31);
    }
    ctx.fillStyle = rock[4];
    const birds = night ? [] : [[-94, 51, 8], [-116, 58, 5], [-73, 42, 5], [70, 75, 4], [82, 68, 6]];
    for (const [dx, y, size] of birds) {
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

    ridge(rock[0], 128, 0.29, 0, 1);
    ridge(rock[1], 149, 0.31, 0, 5);
    ridge(rock[2], 163, 0.23, 5, 3);
    ridge(rock[3], 178, 0.22, 12, 4);
    fill(ctx.createLinearGradient(0, 169, 0, 240), palette.lake);
    ctx.fillRect(0, 169, w, 71);
    for (let i = 0; i < w; i++) {
        const y = rand() * 71;
        const x = rand() < 0.42 ? sun + (rand() - 0.5) * (20 + y) : rand() * w;
        ctx.fillStyle = Math.abs(x - sun) < 15 + y / 3 ? palette.sun + '55' : rock[3] + '33';
        ctx.fillRect(x, 169 + y, 1 + rand() * 14, 0.4 + rand());
    }
    ridge(rock[4], 244, 0.35, 21, 0);
    ridge(rock[5], 286, 0.54, 40, 4);
    ctx.fillStyle = rock[6];
    for (let i = 0; i < w / 7; i++) {
        const x = rand() * w;
        const distance = Math.abs(sun - x) / Math.min(320, w * 0.25);
        if (distance > 0.57) pine(x, 267, 30 + rand() * 164 * Math.min(distance, 1));
    }
}

export default memo(function Landscape({ scene = 'forest', animate = false }) {
    const ref = useRef(null);
    useEffect(() => {
        const canvas = ref.current;
        const observer = new ResizeObserver(() => paint(canvas, scene));
        observer.observe(canvas);
        return () => observer.disconnect();
    }, [scene]);
    return (
        <div key={scene} className="landscape" aria-hidden="true" data-scene={scene}>
            <canvas ref={ref} />
            {animate && <>
                <span className="water-light" />
                {(scene === 'lunar' || scene === 'aurora') && <span className="shooting-star" />}
                {Array.from({ length: 24 }, (_, i) => (
                    <span key={i} className="mote" style={{
                        left: 25 + i * 29 % 74 + '%', top: 3 + i * 41 % 96 + '%',
                        animationDelay: -i * 1.76 + 's', animationDuration: 5 + i % 7 + 's',
                    }} />
                ))}
            </>}
        </div>
    );
});
