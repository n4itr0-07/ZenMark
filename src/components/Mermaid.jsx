import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';

// Config default options
mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'loose',
});

const Mermaid = ({ chart, theme }) => {
    const containerRef = useRef(null);
    const [svg, setSvg] = useState('');
    const [error, setError] = useState(null);

    useEffect(() => {
        let isMounted = true;
        
        const renderChart = async () => {
            if (!containerRef.current) return;
            try {
                setError(null);
                
                // Re-initialize mermaid with the active theme
                mermaid.initialize({
                    startOnLoad: false,
                    theme: ['dark', 'cyberpunk', 'ocean', 'forest'].includes(theme) ? 'dark' : 'default',
                    securityLevel: 'loose',
                });
                
                const id = `mermaid-${Math.floor(Math.random() * 1000000)}`;
                
                // Clear any previous chart in container
                containerRef.current.innerHTML = '';
                
                // Render using mermaid
                const { svg: renderedSvg } = await mermaid.render(id, chart);
                
                if (isMounted) {
                    setSvg(renderedSvg);
                }
            } catch (err) {
                console.error('Mermaid render error:', err);
                
                // Extract error message
                let errorMsg = 'Failed to render diagram';
                if (err instanceof Error) {
                    errorMsg = err.message;
                } else if (typeof err === 'string') {
                    errorMsg = err;
                } else if (err.str) { // Mermaid syntax errors often put info in .str
                    errorMsg = err.str;
                }
                
                if (isMounted) {
                    setError(errorMsg);
                }
                
                // Clean up mermaid's error element from the DOM (sometimes it inserts one globally on failure)
                const globalErrorDiv = document.getElementById('dmermaid');
                if (globalErrorDiv) {
                    globalErrorDiv.remove();
                }
            }
        };

        renderChart();
        
        return () => {
            isMounted = false;
        };
    }, [chart, theme]);

    if (error) {
        return (
            <div style={{
                padding: '16px',
                border: '1px solid var(--danger)',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.05)',
                color: 'var(--danger)',
                fontSize: '0.85rem',
                margin: '1em 0',
            }}>
                <div style={{ fontWeight: 600, marginBottom: '6px' }}>Diagram Render Error</div>
                <pre style={{
                    margin: 0,
                    whiteSpace: 'pre-wrap',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.8rem',
                    lineHeight: 1.5,
                }}>{error}</pre>
            </div>
        );
    }

    return (
        <div 
            ref={containerRef} 
            className="mermaid-diagram" 
            dangerouslySetInnerHTML={{ __html: svg }} 
            style={{
                display: 'flex',
                justifyContent: 'center',
                background: 'var(--bg-card)',
                padding: '16px',
                borderRadius: '8px',
                overflowX: 'auto',
                border: '1px solid var(--border-subtle)',
                margin: '1em 0',
            }}
        />
    );
};

export default Mermaid;
