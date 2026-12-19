import React, { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';

const MERMAID_FONT = 'Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif';

const DARK_THEME_VARS = {
    darkMode: true,
    background: '#111113',
    primaryColor: '#161618',
    primaryTextColor: '#f5f5f5',
    primaryBorderColor: '#22c55e',
    secondaryColor: '#1c1c1f',
    secondaryTextColor: '#f5f5f5',
    secondaryBorderColor: '#3f3f46',
    tertiaryColor: '#131315',
    tertiaryTextColor: '#d4d4d8',
    tertiaryBorderColor: '#27272a',
    lineColor: '#71717a',
    textColor: '#f5f5f5',
    mainBkg: '#161618',
    nodeBorder: '#22c55e',
    clusterBkg: '#131315',
    clusterBorder: '#27272a',
    titleColor: '#f5f5f5',
    edgeLabelBackground: '#161618',
    actorBkg: '#161618',
    actorBorder: '#22c55e',
    actorTextColor: '#f5f5f5',
    actorLineColor: '#71717a',
    signalColor: '#e4e4e7',
    signalTextColor: '#f5f5f5',
    labelBoxBkgColor: '#161618',
    labelBoxBorderColor: '#27272a',
    labelTextColor: '#f5f5f5',
    loopTextColor: '#e4e4e7',
    noteBkgColor: '#1c1c1f',
    noteTextColor: '#f5f5f5',
    noteBorderColor: '#22c55e',
    fontFamily: MERMAID_FONT,
};

const LIGHT_THEME_VARS = {
    darkMode: false,
    background: '#efede8',
    primaryColor: '#f4f2ec',
    primaryTextColor: '#232320',
    primaryBorderColor: '#15803d',
    secondaryColor: '#e7e4dc',
    secondaryTextColor: '#232320',
    secondaryBorderColor: '#ccc8be',
    tertiaryColor: '#e9e6de',
    tertiaryTextColor: '#3c3b36',
    tertiaryBorderColor: '#ccc8be',
    lineColor: '#52514a',
    textColor: '#232320',
    mainBkg: '#f4f2ec',
    nodeBorder: '#15803d',
    clusterBkg: '#e9e6de',
    clusterBorder: '#ccc8be',
    titleColor: '#232320',
    edgeLabelBackground: '#efede8',
    actorBkg: '#f4f2ec',
    actorBorder: '#15803d',
    actorTextColor: '#232320',
    actorLineColor: '#52514a',
    signalColor: '#3c3b36',
    signalTextColor: '#232320',
    labelBoxBkgColor: '#f4f2ec',
    labelBoxBorderColor: '#ccc8be',
    labelTextColor: '#232320',
    loopTextColor: '#3c3b36',
    noteBkgColor: '#e7e4dc',
    noteTextColor: '#232320',
    noteBorderColor: '#15803d',
    fontFamily: MERMAID_FONT,
};

let renderQueue = Promise.resolve();
let renderSeq = 0;

function enqueueMermaidRender(fn) {
    const task = renderQueue.then(fn, fn);
    renderQueue = task.catch(() => {});
    return task;
}

mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    themeVariables: DARK_THEME_VARS,
});

function extractMermaidError(err) {
    if (!err) return 'Failed to render diagram.';
    if (err instanceof Error && err.message) return err.message;
    if (typeof err === 'string') return err;
    if (typeof err === 'object' && typeof err.str === 'string') return err.str;
    return 'Failed to render diagram.';
}

function cleanupMermaidTempNodes(renderId) {
    const ids = [`d${renderId}`, 'dmermaid'];
    for (const id of ids) {
        const el = document.getElementById(id);
        if (el) el.remove();
    }
}

const Mermaid = ({ chart = '', theme = 'dark' }) => {
    const reactId = useId();
    const safeBaseId = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
    const trimmedChart = typeof chart === 'string' ? chart.trim() : '';
    const activeTheme = theme === 'light' ? 'light' : 'dark';
    const currentKey = `${activeTheme}::${trimmedChart}`;

    const [renderState, setRenderState] = useState({
        key: null,
        svg: '',
        error: null,
    });

    useEffect(() => {
        if (!trimmedChart) return undefined;

        let cancelled = false;
        const renderId = `mermaid-${safeBaseId || 'diagram'}-${++renderSeq}`;

        enqueueMermaidRender(async () => {
            if (cancelled) return;
            try {
                mermaid.initialize({
                    startOnLoad: false,
                    securityLevel: 'strict',
                    theme: 'base',
                    themeVariables: activeTheme === 'dark' ? DARK_THEME_VARS : LIGHT_THEME_VARS,
                    fontFamily: MERMAID_FONT,
                });

                const { svg: renderedSvg } = await mermaid.render(renderId, trimmedChart);

                if (!cancelled) {
                    setRenderState({
                        key: currentKey,
                        svg: renderedSvg,
                        error: null,
                    });
                }
            } catch (err) {
                cleanupMermaidTempNodes(renderId);
                if (!cancelled) {
                    setRenderState({
                        key: currentKey,
                        svg: '',
                        error: extractMermaidError(err),
                    });
                }
            }
        });

        return () => {
            cancelled = true;
        };
    }, [trimmedChart, activeTheme, currentKey, safeBaseId]);

    if (!trimmedChart) {
        return null;
    }

    const isPending = renderState.key !== currentKey;
    const error = !isPending ? renderState.error : null;
    const svg = !isPending ? renderState.svg : '';

    if (error) {
        return (
            <div className="mermaid-wrap mermaid-error" role="alert">
                <div className="mermaid-error-title">Diagram render error</div>
                <pre className="mermaid-error-msg">{error}</pre>
            </div>
        );
    }

    if (isPending || !svg) {
        return (
            <div className="mermaid-wrap mermaid-loading" aria-busy="true">
                <span>Rendering diagram...</span>
            </div>
        );
    }

    return (
        <div
            className="mermaid-wrap mermaid-diagram"
            dangerouslySetInnerHTML={{ __html: svg }}
        />
    );
};

export default React.memo(Mermaid);
