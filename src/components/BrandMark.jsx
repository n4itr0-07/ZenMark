import React from 'react';

const BrandMark = ({ size = 22, tile = false, className = '' }) => {
    if (tile) {
        return (
            <svg
                xmlns="http://www.w3.org/2000/svg"
                width={size}
                height={size}
                viewBox="0 0 64 64"
                fill="none"
                className={className}
                aria-hidden="true"
            >
                <rect
                    x="0.75"
                    y="0.75"
                    width="62.5"
                    height="62.5"
                    rx="14"
                    fill="#0b0b0c"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1.5"
                />
                <path d="M14 14H36L29.5 23H14V14Z" fill="#f5f5f5" />
                <path d="M40 14H50L24 50H14L40 14Z" fill="#22c55e" />
                <path d="M34.5 41H50V50H28L34.5 41Z" fill="#f5f5f5" />
            </svg>
        );
    }

    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            width={size}
            height={size}
            viewBox="12 12 40 40"
            fill="none"
            className={className}
            aria-hidden="true"
        >
            <path d="M14 14H36L29.5 23H14V14Z" fill="currentColor" />
            <path d="M40 14H50L24 50H14L40 14Z" fill="var(--primary-color)" />
            <path d="M34.5 41H50V50H28L34.5 41Z" fill="currentColor" />
        </svg>
    );
};

export default BrandMark;
