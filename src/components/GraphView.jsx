import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowLeft,
    Folder,
    Link2,
    Lock,
    Minus,
    Network,
    Plus,
    RotateCcw,
    Search,
    Tag,
    X,
} from 'lucide-react';
import '../styles/graph.css';

const WIKI_LINK_RE = /\[\[([^\]]+)\]\]/g;
const INLINE_CODE_RE = /`+[^`]*`+/g;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3.2;
const DRAG_CLICK_THRESHOLD = 5;

const LEADING_DECORATION_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Presentation}|\uFE0F|\u200D|[\u2600-\u27BF]|\s)+/u;

const GRAPH_PALETTES = {
    dark: {
        bg: '#0b0b0c',
        gridDot: 'rgba(255, 255, 255, 0.045)',
        nodeDefault: '#71717a',
        nodeLinked: '#d4d4d8',
        nodeActive: '#22c55e',
        nodeHover: '#4ade80',
        nodeNeighbor: '#22c55e',
        nodeStroke: '#0b0b0c',
        nodeGlow: 'rgba(34, 197, 94, 0.26)',
        edgeWiki: 'rgba(34, 197, 94, 0.42)',
        edgeWikiHighlight: 'rgba(74, 222, 128, 0.92)',
        edgeTag: 'rgba(161, 161, 170, 0.28)',
        edgeTagHighlight: 'rgba(245, 158, 11, 0.78)',
        edgeDim: 'rgba(255, 255, 255, 0.05)',
        labelText: 'rgba(244, 244, 245, 0.9)',
        labelMuted: 'rgba(161, 161, 170, 0.65)',
        labelHalo: 'rgba(11, 11, 12, 0.88)',
    },
    light: {
        bg: '#efede8',
        gridDot: 'rgba(35, 35, 32, 0.065)',
        nodeDefault: '#8c8a82',
        nodeLinked: '#3c3b36',
        nodeActive: '#15803d',
        nodeHover: '#166534',
        nodeNeighbor: '#15803d',
        nodeStroke: '#efede8',
        nodeGlow: 'rgba(21, 128, 61, 0.2)',
        edgeWiki: 'rgba(21, 128, 61, 0.45)',
        edgeWikiHighlight: 'rgba(22, 101, 52, 0.95)',
        edgeTag: 'rgba(110, 109, 101, 0.34)',
        edgeTagHighlight: 'rgba(161, 98, 7, 0.78)',
        edgeDim: 'rgba(35, 35, 32, 0.06)',
        labelText: 'rgba(35, 35, 32, 0.92)',
        labelMuted: 'rgba(82, 81, 74, 0.72)',
        labelHalo: 'rgba(239, 237, 232, 0.92)',
    },
};

function normalizeTitle(title) {
    if (typeof title !== 'string') return '';
    return title
        .replace(LEADING_DECORATION_RE, '')
        .trim()
        .toLowerCase();
}

function getFenceInfo(line) {
    const match = line.match(/^(`{3,}|~{3,})/);
    if (!match) return null;
    return { char: match[1][0], length: match[1].length };
}

function extractWikiLinks(content) {
    if (typeof content !== 'string' || !content.includes('[[')) return [];

    const lines = content.split(/\r?\n/);
    const targets = [];
    let openFence = null;

    for (let i = 0; i < lines.length; i++) {
        const trimmed = lines[i].trimStart();
        const fence = getFenceInfo(trimmed);

        if (fence) {
            if (!openFence) {
                openFence = fence;
            } else if (
                fence.char === openFence.char &&
                fence.length >= openFence.length &&
                trimmed.slice(fence.length).trim() === ''
            ) {
                openFence = null;
            }
            continue;
        }

        if (openFence) continue;

        const cleanedLine = lines[i].replace(INLINE_CODE_RE, ' ');
        WIKI_LINK_RE.lastIndex = 0;
        let match;
        while ((match = WIKI_LINK_RE.exec(cleanedLine)) !== null) {
            const rawTarget = match[1].split('|')[0].trim();
            if (rawTarget) {
                targets.push(normalizeTitle(rawTarget));
            }
        }
    }

    return targets;
}

function makeEdgeKey(a, b) {
    return a < b ? `${a}\0${b}` : `${b}\0${a}`;
}

function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
}

function GraphView({
    notes = [],
    folders = [],
    activeNoteId,
    onSelectNote,
    onBack,
    theme = 'dark',
}) {
    const [searchQuery, setSearchQuery] = useState('');
    const [activeTag, setActiveTag] = useState(null);
    const [includeTagLinks, setIncludeTagLinks] = useState(false);
    const [showOrphans, setShowOrphans] = useState(true);
    const [zoomPercent, setZoomPercent] = useState(100);
    const [tooltip, setTooltip] = useState(null);

    const stageRef = useRef(null);
    const canvasRef = useRef(null);
    const nodesRef = useRef([]);
    const edgesRef = useRef([]);
    const neighborMapRef = useRef(new Map());
    const cameraRef = useRef({ x: 0, y: 0, zoom: 1 });
    const sizeRef = useRef({ width: 800, height: 500 });
    const alphaRef = useRef(1);
    const rafRef = useRef(null);
    const hoveredIdRef = useRef(null);
    const activeNoteIdRef = useRef(activeNoteId);
    const themeRef = useRef(theme);
    const pointerRef = useRef({
        down: false,
        draggingNodeId: null,
        panning: false,
        startX: 0,
        startY: 0,
        lastX: 0,
        lastY: 0,
        moved: false,
    });
    const wakeLoopRef = useRef(() => {});

    useEffect(() => {
        activeNoteIdRef.current = activeNoteId;
        wakeLoopRef.current();
    }, [activeNoteId]);

    useEffect(() => {
        themeRef.current = theme;
        wakeLoopRef.current();
    }, [theme]);

    const visibleNotes = useMemo(
        () => (Array.isArray(notes) ? notes.filter((n) => n && n.id && !n.deletedAt) : []),
        [notes]
    );

    const folderNameById = useMemo(() => {
        const map = new Map();
        if (Array.isArray(folders)) {
            folders.forEach((f) => {
                if (f && f.id) map.set(f.id, f.name || 'Untitled Folder');
            });
        }
        return map;
    }, [folders]);

    const allTags = useMemo(() => {
        const counts = new Map();
        visibleNotes.forEach((note) => {
            if (!Array.isArray(note.tags)) return;
            note.tags.forEach((tag) => {
                if (typeof tag !== 'string') return;
                const clean = tag.trim();
                if (!clean) return;
                counts.set(clean, (counts.get(clean) || 0) + 1);
            });
        });
        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .map(([tag, count]) => ({ tag, count }));
    }, [visibleNotes]);

    const graphData = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        const titleIndex = new Map();
        visibleNotes.forEach((note) => {
            const norm = normalizeTitle(note.title);
            if (norm && !titleIndex.has(norm)) {
                titleIndex.set(norm, note.id);
            }
            const exact = typeof note.title === 'string' ? note.title.trim().toLowerCase() : '';
            if (exact && !titleIndex.has(exact)) {
                titleIndex.set(exact, note.id);
            }
        });

        const matchingNotes = visibleNotes.filter((note) => {
            if (activeTag) {
                const tags = Array.isArray(note.tags)
                    ? note.tags.map((t) => (typeof t === 'string' ? t.trim() : ''))
                    : [];
                if (!tags.includes(activeTag)) return false;
            }
            if (query) {
                const title = (note.title || '').toLowerCase();
                const folderName = (folderNameById.get(note.folderId) || '').toLowerCase();
                const tagText = Array.isArray(note.tags) ? note.tags.join(' ').toLowerCase() : '';
                if (!title.includes(query) && !folderName.includes(query) && !tagText.includes(query)) {
                    return false;
                }
            }
            return true;
        });

        const allowedIds = new Set(matchingNotes.map((n) => n.id));
        const edgeMap = new Map();
        const wikiDegree = new Map();
        const tagDegree = new Map();

        const addEdge = (sourceId, targetId, type) => {
            if (sourceId === targetId) return;
            if (!allowedIds.has(sourceId) || !allowedIds.has(targetId)) return;
            const key = makeEdgeKey(sourceId, targetId);
            const existing = edgeMap.get(key);
            if (existing) {
                if (type === 'wiki' && existing.type !== 'wiki') {
                    existing.type = 'wiki';
                    wikiDegree.set(sourceId, (wikiDegree.get(sourceId) || 0) + 1);
                    wikiDegree.set(targetId, (wikiDegree.get(targetId) || 0) + 1);
                }
                return;
            }
            edgeMap.set(key, { source: sourceId, target: targetId, type });
            if (type === 'wiki') {
                wikiDegree.set(sourceId, (wikiDegree.get(sourceId) || 0) + 1);
                wikiDegree.set(targetId, (wikiDegree.get(targetId) || 0) + 1);
            } else {
                tagDegree.set(sourceId, (tagDegree.get(sourceId) || 0) + 1);
                tagDegree.set(targetId, (tagDegree.get(targetId) || 0) + 1);
            }
        };

        matchingNotes.forEach((note) => {
            if (note.locked) return;
            const targets = extractWikiLinks(note.content);
            targets.forEach((targetKey) => {
                const targetId = titleIndex.get(targetKey);
                if (targetId && targetId !== note.id) {
                    addEdge(note.id, targetId, 'wiki');
                }
            });
        });

        if (includeTagLinks) {
            const byTag = new Map();
            matchingNotes.forEach((note) => {
                if (!Array.isArray(note.tags)) return;
                const uniqueTags = new Set();
                note.tags.forEach((rawTag) => {
                    if (typeof rawTag !== 'string') return;
                    const tag = rawTag.trim().toLowerCase();
                    if (tag) uniqueTags.add(tag);
                });
                uniqueTags.forEach((tag) => {
                    if (!byTag.has(tag)) byTag.set(tag, []);
                    byTag.get(tag).push(note.id);
                });
            });

            byTag.forEach((ids) => {
                if (ids.length < 2) return;
                // Cap huge tag groups into a ring so large vaults stay legible
                if (ids.length > 24) {
                    for (let i = 0; i < ids.length; i++) {
                        addEdge(ids[i], ids[(i + 1) % ids.length], 'tag');
                    }
                    return;
                }
                for (let i = 0; i < ids.length; i++) {
                    for (let j = i + 1; j < ids.length; j++) {
                        addEdge(ids[i], ids[j], 'tag');
                    }
                }
            });
        }

        const totalDegree = new Map();
        edgeMap.forEach((edge) => {
            totalDegree.set(edge.source, (totalDegree.get(edge.source) || 0) + 1);
            totalDegree.set(edge.target, (totalDegree.get(edge.target) || 0) + 1);
        });

        const finalNotes = showOrphans
            ? matchingNotes
            : matchingNotes.filter((n) => (totalDegree.get(n.id) || 0) > 0);

        const finalIds = new Set(finalNotes.map((n) => n.id));
        const finalEdges = Array.from(edgeMap.values()).filter(
            (e) => finalIds.has(e.source) && finalIds.has(e.target)
        );

        const neighbors = new Map();
        finalNotes.forEach((n) => neighbors.set(n.id, new Set()));
        finalEdges.forEach((e) => {
            neighbors.get(e.source)?.add(e.target);
            neighbors.get(e.target)?.add(e.source);
        });

        const nodeList = finalNotes.map((note) => {
            const degree = totalDegree.get(note.id) || 0;
            const tags = Array.isArray(note.tags)
                ? note.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim())
                : [];
            return {
                id: note.id,
                title: (note.title && note.title.trim()) || 'Untitled Note',
                folderName: note.folderId ? folderNameById.get(note.folderId) || '' : '',
                tags,
                locked: Boolean(note.locked),
                degree,
                wikiLinks: wikiDegree.get(note.id) || 0,
                tagLinks: tagDegree.get(note.id) || 0,
                radius: clamp(5 + Math.sqrt(degree) * 2.7, 5, 16),
            };
        });

        return {
            nodes: nodeList,
            edges: finalEdges,
            neighbors,
            wikiEdgeCount: finalEdges.filter((e) => e.type === 'wiki').length,
            tagEdgeCount: finalEdges.filter((e) => e.type === 'tag').length,
        };
    }, [visibleNotes, folderNameById, searchQuery, activeTag, includeTagLinks, showOrphans]);

    useEffect(() => {
        const prevMap = new Map(nodesRef.current.map((n) => [n.id, n]));
        const count = graphData.nodes.length;
        const spread = clamp(Math.sqrt(count) * 58, 90, 380);

        const nextNodes = graphData.nodes.map((meta, index) => {
            const existing = prevMap.get(meta.id);
            if (existing) {
                return {
                    ...meta,
                    x: existing.x,
                    y: existing.y,
                    vx: existing.vx * 0.4,
                    vy: existing.vy * 0.4,
                };
            }
            const angle = (index / Math.max(count, 1)) * Math.PI * 2;
            const r = spread * (0.35 + ((index * 7) % 10) * 0.065);
            return {
                ...meta,
                x: Math.cos(angle) * r,
                y: Math.sin(angle) * r,
                vx: 0,
                vy: 0,
            };
        });

        const nodeById = new Map(nextNodes.map((n) => [n.id, n]));
        const nextEdges = graphData.edges
            .map((e) => {
                const source = nodeById.get(e.source);
                const target = nodeById.get(e.target);
                if (!source || !target) return null;
                return { source, target, type: e.type };
            })
            .filter(Boolean);

        nodesRef.current = nextNodes;
        edgesRef.current = nextEdges;
        neighborMapRef.current = graphData.neighbors;

        if (hoveredIdRef.current && !nodeById.has(hoveredIdRef.current)) {
            hoveredIdRef.current = null;
        }

        alphaRef.current = 1;
        wakeLoopRef.current();
    }, [graphData]);

    const screenToWorld = useCallback((sx, sy) => {
        const { width, height } = sizeRef.current;
        const cam = cameraRef.current;
        return {
            x: (sx - width / 2) / cam.zoom + cam.x,
            y: (sy - height / 2) / cam.zoom + cam.y,
        };
    }, []);

    const findNodeAt = useCallback((sx, sy) => {
        const world = screenToWorld(sx, sy);
        const nodes = nodesRef.current;
        const zoom = cameraRef.current.zoom;
        const hitPad = 6 / zoom;

        for (let i = nodes.length - 1; i >= 0; i--) {
            const node = nodes[i];
            const dx = world.x - node.x;
            const dy = world.y - node.y;
            const threshold = node.radius + hitPad;
            if (dx * dx + dy * dy <= threshold * threshold) {
                return node;
            }
        }
        return null;
    }, [screenToWorld]);

    useEffect(() => {
        const stage = stageRef.current;
        const canvas = canvasRef.current;
        if (!stage || !canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let isMounted = true;
        let dirty = true;

        const resizeCanvas = () => {
            const rect = stage.getBoundingClientRect();
            const width = Math.max(1, Math.floor(rect.width));
            const height = Math.max(1, Math.floor(rect.height));
            const dpr = Math.min(window.devicePixelRatio || 1, 2);

            sizeRef.current = { width, height };
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            dirty = true;
            scheduleFrame();
        };

        const stepPhysics = () => {
            const nodes = nodesRef.current;
            const edges = edgesRef.current;
            const alpha = alphaRef.current;
            const draggingId = pointerRef.current.draggingNodeId;
            const count = nodes.length;

            if (count === 0) {
                alphaRef.current = 0;
                return;
            }

            const repulsion = count > 80 ? 2100 : 3200;
            const gravity = 0.018;
            const damping = 0.84;

            for (let i = 0; i < count; i++) {
                const a = nodes[i];
                for (let j = i + 1; j < count; j++) {
                    const b = nodes[j];
                    let dx = b.x - a.x;
                    let dy = b.y - a.y;
                    let distSq = dx * dx + dy * dy;
                    if (distSq < 1) {
                        dx = (i % 2 === 0 ? 1 : -1) * 0.5;
                        dy = (j % 2 === 0 ? 1 : -1) * 0.5;
                        distSq = dx * dx + dy * dy;
                    }
                    if (distSq > 260000) continue;
                    const dist = Math.sqrt(distSq);
                    const force = (repulsion * alpha) / distSq;
                    const fx = (dx / dist) * force;
                    const fy = (dy / dist) * force;
                    a.vx -= fx;
                    a.vy -= fy;
                    b.vx += fx;
                    b.vy += fy;
                }
            }

            for (let i = 0; i < edges.length; i++) {
                const edge = edges[i];
                const a = edge.source;
                const b = edge.target;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                const targetDist = edge.type === 'wiki' ? 98 : 138;
                const stiffness = edge.type === 'wiki' ? 0.042 : 0.018;
                const force = (dist - targetDist) * stiffness * alpha;
                const fx = (dx / dist) * force;
                const fy = (dy / dist) * force;
                a.vx += fx;
                a.vy += fy;
                b.vx -= fx;
                b.vy -= fy;
            }

            for (let i = 0; i < count; i++) {
                const node = nodes[i];
                if (node.id === draggingId) {
                    node.vx = 0;
                    node.vy = 0;
                    continue;
                }
                node.vx -= node.x * gravity * alpha;
                node.vy -= node.y * gravity * alpha;
                node.vx *= damping;
                node.vy *= damping;
                const speed = Math.sqrt(node.vx * node.vx + node.vy * node.vy);
                if (speed > 18) {
                    const scale = 18 / speed;
                    node.vx *= scale;
                    node.vy *= scale;
                }
                node.x += node.vx;
                node.y += node.vy;
            }

            alphaRef.current = draggingId ? Math.max(alpha * 0.99, 0.35) : alpha * 0.985;
            if (alphaRef.current < 0.012 && !draggingId) {
                alphaRef.current = 0;
            }
        };

        const render = () => {
            const { width, height } = sizeRef.current;
            const palette = GRAPH_PALETTES[themeRef.current === 'light' ? 'light' : 'dark'];
            const cam = cameraRef.current;
            const nodes = nodesRef.current;
            const edges = edgesRef.current;
            const hoveredId = hoveredIdRef.current;
            const activeId = activeNoteIdRef.current;
            const neighborSet = hoveredId ? neighborMapRef.current.get(hoveredId) : null;

            ctx.fillStyle = palette.bg;
            ctx.fillRect(0, 0, width, height);

            // Subtle dot grid synced to camera pan/zoom
            const gridStep = 36 * cam.zoom;
            if (gridStep >= 14) {
                const offsetX = ((width / 2 - cam.x * cam.zoom) % gridStep + gridStep) % gridStep;
                const offsetY = ((height / 2 - cam.y * cam.zoom) % gridStep + gridStep) % gridStep;
                ctx.fillStyle = palette.gridDot;
                for (let x = offsetX; x < width; x += gridStep) {
                    for (let y = offsetY; y < height; y += gridStep) {
                        ctx.fillRect(x, y, 1.5, 1.5);
                    }
                }
            }

            ctx.save();
            ctx.translate(width / 2, height / 2);
            ctx.scale(cam.zoom, cam.zoom);
            ctx.translate(-cam.x, -cam.y);

            // Draw edges
            for (let i = 0; i < edges.length; i++) {
                const edge = edges[i];
                const isIncident = hoveredId && (edge.source.id === hoveredId || edge.target.id === hoveredId);
                ctx.beginPath();
                if (edge.type === 'tag') {
                    ctx.setLineDash([4 / cam.zoom, 4 / cam.zoom]);
                } else {
                    ctx.setLineDash([]);
                }

                if (hoveredId) {
                    if (isIncident) {
                        ctx.strokeStyle = edge.type === 'wiki' ? palette.edgeWikiHighlight : palette.edgeTagHighlight;
                        ctx.lineWidth = (edge.type === 'wiki' ? 2 : 1.5) / cam.zoom;
                    } else {
                        ctx.strokeStyle = palette.edgeDim;
                        ctx.lineWidth = 1 / cam.zoom;
                    }
                } else {
                    ctx.strokeStyle = edge.type === 'wiki' ? palette.edgeWiki : palette.edgeTag;
                    ctx.lineWidth = (edge.type === 'wiki' ? 1.35 : 1) / cam.zoom;
                }

                ctx.moveTo(edge.source.x, edge.source.y);
                ctx.lineTo(edge.target.x, edge.target.y);
                ctx.stroke();
            }
            ctx.setLineDash([]);

            // Draw nodes
            for (let i = 0; i < nodes.length; i++) {
                const node = nodes[i];
                const isHovered = node.id === hoveredId;
                const isNeighbor = neighborSet ? neighborSet.has(node.id) : false;
                const isActive = node.id === activeId;
                const isDimmed = Boolean(hoveredId) && !isHovered && !isNeighbor;

                ctx.save();
                ctx.globalAlpha = isDimmed ? 0.2 : 1;

                if (isHovered || isActive) {
                    ctx.beginPath();
                    ctx.arc(node.x, node.y, node.radius + 6 / cam.zoom, 0, Math.PI * 2);
                    ctx.fillStyle = palette.nodeGlow;
                    ctx.fill();
                }

                ctx.beginPath();
                ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
                if (isHovered) {
                    ctx.fillStyle = palette.nodeHover;
                } else if (isActive) {
                    ctx.fillStyle = palette.nodeActive;
                } else if (isNeighbor) {
                    ctx.fillStyle = palette.nodeNeighbor;
                } else if (node.degree > 0) {
                    ctx.fillStyle = palette.nodeLinked;
                } else {
                    ctx.fillStyle = palette.nodeDefault;
                }
                ctx.fill();

                ctx.lineWidth = 1.6 / cam.zoom;
                ctx.strokeStyle = palette.nodeStroke;
                ctx.stroke();
                ctx.restore();
            }

            // Draw crisp labels
            const showAllLabels = cam.zoom >= 0.72 || nodes.length <= 24;
            const fontSize = clamp(12 / Math.pow(cam.zoom, 0.25), 9, 13.5) / cam.zoom;
            ctx.font = `500 ${fontSize}px Inter, system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';

            for (let i = 0; i < nodes.length; i++) {
                const node = nodes[i];
                const isHovered = node.id === hoveredId;
                const isNeighbor = neighborSet ? neighborSet.has(node.id) : false;
                const isActive = node.id === activeId;
                const isDimmed = Boolean(hoveredId) && !isHovered && !isNeighbor;

                if (!showAllLabels && !isHovered && !isNeighbor && !isActive && node.degree < 2) {
                    continue;
                }

                const label = node.title.length > 26 ? `${node.title.slice(0, 25)}...` : node.title;
                const lx = node.x;
                const ly = node.y + node.radius + 5 / cam.zoom;

                ctx.save();
                ctx.globalAlpha = isDimmed ? 0.16 : 1;
                ctx.lineWidth = 3 / cam.zoom;
                ctx.strokeStyle = palette.labelHalo;
                ctx.lineJoin = 'round';
                ctx.strokeText(label, lx, ly);
                ctx.fillStyle = isHovered || isActive || isNeighbor ? palette.labelText : palette.labelMuted;
                ctx.fillText(label, lx, ly);
                ctx.restore();
            }

            ctx.restore();
        };

        const tick = () => {
            rafRef.current = null;
            if (!isMounted) return;

            const shouldStep = alphaRef.current > 0;
            if (shouldStep) {
                stepPhysics();
                dirty = true;
            }

            if (dirty) {
                render();
                dirty = false;
            }

            if (alphaRef.current > 0 || pointerRef.current.draggingNodeId) {
                rafRef.current = requestAnimationFrame(tick);
            }
        };

        const scheduleFrame = () => {
            dirty = true;
            if (!rafRef.current && isMounted) {
                rafRef.current = requestAnimationFrame(tick);
            }
        };

        wakeLoopRef.current = scheduleFrame;

        const observer = new ResizeObserver(resizeCanvas);
        observer.observe(stage);
        resizeCanvas();

        return () => {
            isMounted = false;
            wakeLoopRef.current = () => {};
            observer.disconnect();
            if (rafRef.current) {
                cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }
        };
    }, []);

    const updateTooltipForNode = useCallback((node, sx, sy) => {
        if (!node) {
            setTooltip(null);
            return;
        }
        const { width, height } = sizeRef.current;
        const left = clamp(sx + 16, 10, Math.max(10, width - 256));
        const top = clamp(sy + 14, 10, Math.max(10, height - 120));
        setTooltip({
            id: node.id,
            title: node.title,
            folderName: node.folderName,
            degree: node.degree,
            tags: node.tags,
            locked: node.locked,
            left,
            top,
        });
    }, []);

    const handlePointerDown = useCallback((e) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const hitNode = findNodeAt(sx, sy);

        canvas.setPointerCapture?.(e.pointerId);
        pointerRef.current = {
            down: true,
            draggingNodeId: hitNode ? hitNode.id : null,
            panning: !hitNode,
            startX: sx,
            startY: sy,
            lastX: sx,
            lastY: sy,
            moved: false,
        };

        if (hitNode) {
            hoveredIdRef.current = hitNode.id;
            alphaRef.current = Math.max(alphaRef.current, 0.45);
            canvas.classList.add('dragging');
            updateTooltipForNode(hitNode, sx, sy);
        } else {
            canvas.classList.add('dragging');
            setTooltip(null);
        }
        wakeLoopRef.current();
    }, [findNodeAt, updateTooltipForNode]);

    const handlePointerMove = useCallback((e) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const p = pointerRef.current;

        if (p.down) {
            const totalDx = sx - p.startX;
            const totalDy = sy - p.startY;
            if (Math.hypot(totalDx, totalDy) > DRAG_CLICK_THRESHOLD) {
                p.moved = true;
            }

            if (p.draggingNodeId) {
                const node = nodesRef.current.find((n) => n.id === p.draggingNodeId);
                if (node) {
                    const world = screenToWorld(sx, sy);
                    node.x = world.x;
                    node.y = world.y;
                    node.vx = 0;
                    node.vy = 0;
                    alphaRef.current = Math.max(alphaRef.current, 0.35);
                    updateTooltipForNode(node, sx, sy);
                }
            } else if (p.panning) {
                const dx = sx - p.lastX;
                const dy = sy - p.lastY;
                cameraRef.current.x -= dx / cameraRef.current.zoom;
                cameraRef.current.y -= dy / cameraRef.current.zoom;
            }

            p.lastX = sx;
            p.lastY = sy;
            wakeLoopRef.current();
            return;
        }

        const hitNode = findNodeAt(sx, sy);
        const nextHoveredId = hitNode ? hitNode.id : null;
        if (nextHoveredId !== hoveredIdRef.current) {
            hoveredIdRef.current = nextHoveredId;
            canvas.classList.toggle('pointer', Boolean(hitNode));
            wakeLoopRef.current();
        }
        updateTooltipForNode(hitNode, sx, sy);
    }, [findNodeAt, screenToWorld, updateTooltipForNode]);

    const handlePointerUp = useCallback((e) => {
        const canvas = canvasRef.current;
        if (canvas) {
            canvas.classList.remove('dragging');
            if (canvas.hasPointerCapture?.(e.pointerId)) {
                canvas.releasePointerCapture(e.pointerId);
            }
        }

        const p = pointerRef.current;
        const clickedNodeId = !p.moved ? p.draggingNodeId : null;
        pointerRef.current = {
            down: false,
            draggingNodeId: null,
            panning: false,
            startX: 0,
            startY: 0,
            lastX: 0,
            lastY: 0,
            moved: false,
        };

        if (clickedNodeId && onSelectNote) {
            onSelectNote(clickedNodeId);
        }
        wakeLoopRef.current();
    }, [onSelectNote]);

    const handlePointerLeave = useCallback(() => {
        if (pointerRef.current.down) return;
        hoveredIdRef.current = null;
        canvasRef.current?.classList.remove('pointer');
        setTooltip(null);
        wakeLoopRef.current();
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const handleWheel = (e) => {
            e.preventDefault();
            const rect = canvas.getBoundingClientRect();
            const sx = e.clientX - rect.left;
            const sy = e.clientY - rect.top;
            const cam = cameraRef.current;
            const before = screenToWorld(sx, sy);
            const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
            const nextZoom = clamp(cam.zoom * factor, MIN_ZOOM, MAX_ZOOM);

            cam.zoom = nextZoom;
            const { width, height } = sizeRef.current;
            cam.x = before.x - (sx - width / 2) / nextZoom;
            cam.y = before.y - (sy - height / 2) / nextZoom;
            setZoomPercent(Math.round(nextZoom * 100));
            wakeLoopRef.current();
        };

        canvas.addEventListener('wheel', handleWheel, { passive: false });
        return () => canvas.removeEventListener('wheel', handleWheel);
    }, [screenToWorld]);

    const handleZoomBy = useCallback((factor) => {
        const cam = cameraRef.current;
        cam.zoom = clamp(cam.zoom * factor, MIN_ZOOM, MAX_ZOOM);
        setZoomPercent(Math.round(cam.zoom * 100));
        wakeLoopRef.current();
    }, []);

    const handleResetView = useCallback(() => {
        cameraRef.current = { x: 0, y: 0, zoom: 1 };
        setZoomPercent(100);
        alphaRef.current = 0.8;
        wakeLoopRef.current();
    }, []);

    const handleClearFilters = useCallback(() => {
        setSearchQuery('');
        setActiveTag(null);
        setShowOrphans(true);
    }, []);

    const hasNotes = visibleNotes.length > 0;
    const hasFilteredNodes = graphData.nodes.length > 0;
    const totalEdges = graphData.wikiEdgeCount + graphData.tagEdgeCount;

    return (
        <div className="graph-view" data-theme={theme}>
            <header className="graph-header">
                <div className="graph-header-left">
                    {onBack && (
                        <button
                            type="button"
                            className="graph-back-btn"
                            onClick={onBack}
                            aria-label="Back to editor"
                        >
                            <ArrowLeft size={15} />
                            <span>Back</span>
                        </button>
                    )}
                    <div className="graph-title-group">
                        <Network size={18} className="graph-title-icon" />
                        <h1 className="graph-title">Graph View</h1>
                        <span className="graph-stats">
                            {graphData.nodes.length} notes · {totalEdges} links
                        </span>
                    </div>
                </div>

                <div className="graph-header-right">
                    <div className="graph-search-wrap">
                        <Search size={14} className="graph-search-icon" />
                        <input
                            type="text"
                            className="graph-search-input"
                            placeholder="Filter notes..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            aria-label="Filter graph notes"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                className="graph-search-clear"
                                onClick={() => setSearchQuery('')}
                                aria-label="Clear search"
                            >
                                <X size={13} />
                            </button>
                        )}
                    </div>

                    <button
                        type="button"
                        className={`graph-toggle-btn${includeTagLinks ? ' active' : ''}`}
                        onClick={() => setIncludeTagLinks((prev) => !prev)}
                        aria-pressed={includeTagLinks}
                    >
                        <Tag size={13} />
                        <span>Tag links</span>
                    </button>

                    <button
                        type="button"
                        className={`graph-toggle-btn${showOrphans ? ' active' : ''}`}
                        onClick={() => setShowOrphans((prev) => !prev)}
                        aria-pressed={showOrphans}
                    >
                        <span>Orphans</span>
                    </button>
                </div>
            </header>

            {allTags.length > 0 && (
                <div className="graph-tag-bar" role="group" aria-label="Filter by tag">
                    <span className="graph-tag-bar-label">
                        <Tag size={12} />
                        Tags
                    </span>
                    <button
                        type="button"
                        className={`graph-tag-chip${activeTag === null ? ' active' : ''}`}
                        onClick={() => setActiveTag(null)}
                    >
                        All
                    </button>
                    {allTags.map(({ tag, count }) => (
                        <button
                            key={tag}
                            type="button"
                            className={`graph-tag-chip${activeTag === tag ? ' active' : ''}`}
                            onClick={() => setActiveTag((prev) => (prev === tag ? null : tag))}
                        >
                            #{tag} ({count})
                        </button>
                    ))}
                </div>
            )}

            <div className="graph-stage" ref={stageRef}>
                <canvas
                    ref={canvasRef}
                    className="graph-canvas"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onPointerLeave={handlePointerLeave}
                    aria-label="Interactive note connection graph"
                />

                {!hasNotes && (
                    <div className="graph-empty">
                        <div className="graph-empty-icon">
                            <Network size={22} />
                        </div>
                        <h2 className="graph-empty-title">No notes to visualize</h2>
                        <p className="graph-empty-desc">
                            Create notes and connect them using [[wiki-links]] or tags to see your knowledge graph.
                        </p>
                    </div>
                )}

                {hasNotes && !hasFilteredNodes && (
                    <div className="graph-empty">
                        <div className="graph-empty-icon">
                            <Search size={22} />
                        </div>
                        <h2 className="graph-empty-title">No matching notes</h2>
                        <p className="graph-empty-desc">
                            No notes match your current search, tag, or orphan filter settings.
                        </p>
                        <button type="button" className="graph-empty-btn" onClick={handleClearFilters}>
                            Reset filters
                        </button>
                    </div>
                )}

                {hasFilteredNodes && (
                    <>
                        <div className="graph-legend" aria-hidden="true">
                            <span className="graph-legend-item">
                                <span className="graph-legend-line" />
                                Wiki-link
                            </span>
                            {includeTagLinks && (
                                <span className="graph-legend-item">
                                    <span className="graph-legend-line dashed" />
                                    Shared tag
                                </span>
                            )}
                            {activeNoteId && (
                                <span className="graph-legend-item">
                                    <span className="graph-legend-dot" />
                                    Active
                                </span>
                            )}
                        </div>

                        <div className="graph-controls" role="toolbar" aria-label="Graph zoom controls">
                            <button
                                type="button"
                                className="graph-ctrl-btn"
                                onClick={() => handleZoomBy(1 / 1.2)}
                                aria-label="Zoom out"
                                title="Zoom out"
                            >
                                <Minus size={15} />
                            </button>
                            <span className="graph-zoom-readout">{zoomPercent}%</span>
                            <button
                                type="button"
                                className="graph-ctrl-btn"
                                onClick={() => handleZoomBy(1.2)}
                                aria-label="Zoom in"
                                title="Zoom in"
                            >
                                <Plus size={15} />
                            </button>
                            <span className="graph-ctrl-divider" />
                            <button
                                type="button"
                                className="graph-ctrl-btn"
                                onClick={handleResetView}
                                aria-label="Reset view"
                                title="Reset view"
                            >
                                <RotateCcw size={14} />
                            </button>
                        </div>
                    </>
                )}

                {tooltip && (
                    <div
                        className="graph-tooltip"
                        style={{ left: tooltip.left, top: tooltip.top }}
                        role="tooltip"
                    >
                        <div className="graph-tooltip-title">
                            {tooltip.locked && <Lock size={13} />}
                            <span>{tooltip.title}</span>
                        </div>
                        <div className="graph-tooltip-meta">
                            <span className="graph-tooltip-meta-item">
                                <Folder size={12} />
                                {tooltip.folderName || 'Unfiled'}
                            </span>
                            <span className="graph-tooltip-meta-item">
                                <Link2 size={12} />
                                {tooltip.degree} {tooltip.degree === 1 ? 'link' : 'links'}
                            </span>
                        </div>
                        {tooltip.tags.length > 0 && (
                            <div className="graph-tooltip-tags">
                                {tooltip.tags.slice(0, 6).map((tag) => (
                                    <span key={tag} className="graph-tooltip-tag">
                                        #{tag}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default GraphView;
