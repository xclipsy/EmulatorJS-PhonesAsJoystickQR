// Crisp vector console/hardware emblems for NeoStation tiles (no emojis)

const CONSOLE_SVGS = {
    all: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="10" y="10" width="18" height="18" rx="4"/>
        <rect x="36" y="10" width="18" height="18" rx="4"/>
        <rect x="10" y="36" width="18" height="18" rx="4"/>
        <rect x="36" y="36" width="18" height="18" rx="4"/>
    </svg>`,
    nes: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <rect x="6" y="18" width="52" height="28" rx="4"/>
        <path d="M18 26v12M12 32h12"/>
        <rect x="28" y="34" width="8" height="3" rx="1" fill="currentColor"/>
        <circle cx="43" cy="34" r="3.5" fill="currentColor"/>
        <circle cx="51" cy="30" r="3.5" fill="currentColor"/>
    </svg>`,
    snes: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.8">
        <rect x="6" y="20" width="52" height="24" rx="12"/>
        <path d="M17 27v10M12 32h10" stroke-linecap="round"/>
        <circle cx="46" cy="26" r="2.6" fill="#60a5fa" stroke="none"/>
        <circle cx="41" cy="31" r="2.6" fill="#4ade80" stroke="none"/>
        <circle cx="51" cy="31" r="2.6" fill="#f87171" stroke="none"/>
        <circle cx="46" cy="36" r="2.6" fill="#facc15" stroke="none"/>
    </svg>`,
    n64: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round">
        <path d="M14 48V16l12 16V16l12 16V48"/>
        <path d="M38 16l12 12v20"/>
        <circle cx="32" cy="48" r="2.5" fill="currentColor"/>
    </svg>`,
    gba: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round">
        <rect x="6" y="16" width="52" height="32" rx="10"/>
        <rect x="20" y="21" width="24" height="20" rx="2"/>
        <path d="M13 28v6M10 31h6" stroke-linecap="round"/>
        <circle cx="50" cy="29" r="2" fill="currentColor"/>
        <circle cx="54" cy="33" r="2" fill="currentColor"/>
    </svg>`,
    gb: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round">
        <rect x="16" y="8" width="32" height="48" rx="4"/>
        <rect x="21" y="14" width="22" height="17" rx="2"/>
        <path d="M24 38v6M21 41h6" stroke-linecap="round"/>
        <circle cx="39" cy="42" r="2.2" fill="currentColor"/>
        <circle cx="43" cy="38" r="2.2" fill="currentColor"/>
    </svg>`,
    nds: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round">
        <rect x="16" y="9" width="32" height="20" rx="3"/>
        <rect x="16" y="35" width="32" height="20" rx="3"/>
        <line x1="14" y1="32" x2="50" y2="32"/>
    </svg>`,
    psx: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M28 14v36"/>
        <path d="M28 14c10 0 14 4 14 11s-4 10-14 10"/>
        <path d="M12 43l16-5M36 41l16 5"/>
    </svg>`,
    psp: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.8">
        <rect x="6" y="19" width="52" height="26" rx="13"/>
        <rect x="19" y="23" width="26" height="18" rx="2"/>
        <circle cx="13" cy="32" r="2.5" fill="currentColor"/>
        <circle cx="51" cy="32" r="2.5" fill="currentColor"/>
    </svg>`,
    segaMD: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round">
        <path d="M8 32c0-10 10-16 24-16s24 6 24 16-8 16-24 16S8 42 8 32z"/>
        <path d="M19 27v10M14 32h10" stroke-linecap="round"/>
        <circle cx="40" cy="35" r="2.2" fill="currentColor"/>
        <circle cx="45" cy="32" r="2.2" fill="currentColor"/>
        <circle cx="50" cy="29" r="2.2" fill="currentColor"/>
    </svg>`,
    arcade: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <rect x="10" y="38" width="44" height="14" rx="4"/>
        <line x1="24" y1="38" x2="24" y2="20"/>
        <circle cx="24" cy="15" r="6" fill="currentColor"/>
        <circle cx="38" cy="45" r="2.5" fill="currentColor"/>
        <circle cx="46" cy="45" r="2.5" fill="currentColor"/>
    </svg>`,
    atari2600: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
        <rect x="14" y="38" width="36" height="14" rx="3"/>
        <line x1="32" y1="38" x2="32" y2="14"/>
        <circle cx="21" cy="45" r="3" fill="currentColor"/>
    </svg>`
};

const DEFAULT_SVG = `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="8" y="18" width="48" height="28" rx="10"/>
    <path d="M20 27v10M15 32h10"/>
    <circle cx="43" cy="29" r="2.5" fill="currentColor"/>
    <circle cx="49" cy="35" r="2.5" fill="currentColor"/>
</svg>`;

export function getConsoleSvg(systemId) {
    return CONSOLE_SVGS[systemId] || DEFAULT_SVG;
}
