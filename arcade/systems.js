export const FEATURED_SYSTEMS = [
    {
        id: "nes",
        name: "NES",
        fullName: "Nintendo Entertainment System",
        year: "1983",
        era: "8-BIT",
        accent: "#ff3b5c",
        glow: "rgba(255, 59, 92, 0.35)",
        extensions: ["nes", "fds", "unif", "unf"],
        tagline: "D-Pad clásico + A/B táctil de respuesta instantánea",
        ascii: [
            "  +-----------------------+",
            "  | [:::NES-001:::]   o o |",
            "  |   _                   |",
            "  | _| |_   [SEL] [STR]   |",
            "  ||_   _|   ___   ___    |",
            "  |  |_|    ( B ) ( A )   |",
            "  +-----------------------+"
        ]
    },
    {
        id: "snes",
        name: "SNES",
        fullName: "Super Nintendo",
        year: "1990",
        era: "16-BIT",
        accent: "#b36bff",
        glow: "rgba(179, 107, 255, 0.35)",
        extensions: ["smc", "sfc", "fig", "gd3", "gd7", "dx2", "bsx", "swc"],
        tagline: "Gatillos L/R + diamante X/Y/A/B para plataformas y RPG",
        ascii: [
            "   ___[ L ]___________[ R ]___ ",
            "  /   _                ( X )  \\",
            " |  _| |_  [SL] [ST] (Y)   (A) |",
            " | |_   _|            ( B )    |",
            "  \\__|_|______________________/"
        ]
    },
    {
        id: "n64",
        name: "N64",
        fullName: "Nintendo 64",
        year: "1996",
        era: "64-BIT",
        accent: "#ffd426",
        glow: "rgba(255, 212, 38, 0.35)",
        extensions: ["z64", "n64", "v64"],
        tagline: "Stick analógico 360° + Z-Trigger + C-Buttons amarillos",
        ascii: [
            "  [ L ]___[ START ]___[ R ]",
            "  /  +   /   (o)   \\  ^C \\",
            " | - + - |  /   \\  | <C>C |",
            "  \\__|___|  | Z |  | (B)(A)",
            "             \\_/          "
        ]
    },
    {
        id: "gba",
        name: "GBA",
        fullName: "Game Boy Advance",
        year: "2001",
        era: "32-BIT HANDHELD",
        accent: "#38bdf8",
        glow: "rgba(56, 189, 248, 0.35)",
        extensions: ["gba"],
        tagline: "Ergo portátil con L/R superiores y cruceta rápida",
        ascii: [
            "  [L]===================[R]",
            "  |   _    +---------+    |",
            "  | _| |_  | GBA LCD | (A)|",
            "  ||_   _| |  READY  |(B) |",
            "  |  |_|   +---------+    |"
        ]
    },
    {
        id: "psx",
        name: "PSX",
        fullName: "Sony PlayStation",
        year: "1994",
        era: "32-BIT DISC",
        accent: "#60a5fa",
        glow: "rgba(96, 165, 250, 0.35)",
        extensions: ["bin", "cue", "iso", "img", "pbp", "chd", "m3u"],
        tagline: "DualShock con 2 sticks analógicos, L1/L2/R1/R2 y △○×□",
        ascii: [
            "  [L2][L1]           [R1][R2]",
            "   /  _   [SL]  [ST]   /\\  \\",
            "  | _| |_  (L)  (R)  []  () |",
            "  ||_   _|            ><    |",
            "   \\_______________________/"
        ]
    },
    {
        id: "segaMD",
        name: "MEGA DRIVE",
        fullName: "Sega Genesis / Mega Drive",
        year: "1988",
        era: "16-BIT BLAST",
        accent: "#22d3ee",
        glow: "rgba(34, 211, 238, 0.35)",
        extensions: ["md", "gen", "smd", "sg"],
        tagline: "Pad de 6 botones A/B/C/X/Y/Z ideal para fighting games",
        ascii: [
            "    _____               _____",
            "   /  _  \\  [MODE][ST] / X Y Z\\",
            "  | _| |_ |           |  A B C |",
            "  ||_   _||            \\_____/ |",
            "   \\_|_|_/____________________/"
        ]
    },
    {
        id: "arcade",
        name: "ARCADE",
        fullName: "MAME / NeoGeo / CPS",
        year: "1978+",
        era: "COIN-OP",
        accent: "#4ade80",
        glow: "rgba(74, 222, 128, 0.35)",
        extensions: ["zip", "7z"],
        tagline: "Palanca 8 direcciones + 6 botones + INSERT COIN",
        ascii: [
            "   +-----------------------+",
            "   |  (O)   [COIN] [1P]    |",
            "   |   |    (Y) (X) (L)    |",
            "   |  /_\\   (B) (A) (R)    |",
            "   +-----------------------+"
        ]
    }
];

export const ALL_SYSTEMS = [
    ...FEATURED_SYSTEMS.map((s) => ({ ...s, featured: true })),
    { id: "gb", name: "Game Boy / Color", fullName: "Nintendo Game Boy & GBC", year: "1989", era: "8-BIT", accent: "#a3e635", extensions: ["gb", "gbc"] },
    { id: "nds", name: "Nintendo DS", fullName: "Nintendo DS Dual Screen", year: "2004", era: "HANDHELD", accent: "#cbd5e1", extensions: ["nds"] },
    { id: "psp", name: "PSP", fullName: "PlayStation Portable", year: "2004", era: "HANDHELD", accent: "#818cf8", extensions: ["cso", "pbp", "iso"], requiresThreads: true, requiresWebGL2: true },
    { id: "segaMS", name: "Master System", fullName: "Sega Master System", year: "1985", era: "8-BIT", accent: "#f43f5e", extensions: ["sms"] },
    { id: "segaGG", name: "Game Gear", fullName: "Sega Game Gear", year: "1990", era: "8-BIT", accent: "#3b82f6", extensions: ["gg"] },
    { id: "segaCD", name: "Sega CD", fullName: "Sega Mega-CD", year: "1991", era: "16-BIT CD", accent: "#06b6d4", extensions: ["cue", "iso", "chd"] },
    { id: "sega32x", name: "Sega 32X", fullName: "Sega Super 32X", year: "1994", era: "32-BIT", accent: "#eab308", extensions: ["32x"] },
    { id: "segaSaturn", name: "Sega Saturn", fullName: "Sega Saturn", year: "1994", era: "32-BIT", accent: "#94a3b8", extensions: ["cue", "iso", "chd"] },
    { id: "mame", name: "MAME 2003+", fullName: "Multiple Arcade Machine Emulator", year: "1997", era: "COIN-OP", accent: "#22c55e", extensions: ["zip"] },
    { id: "atari2600", name: "Atari 2600", fullName: "Atari VCS / 2600", year: "1977", era: "CLASSIC", accent: "#f97316", extensions: ["a26"] },
    { id: "atari5200", name: "Atari 5200", fullName: "Atari 5200 SuperSystem", year: "1982", era: "8-BIT", accent: "#fb923c", extensions: ["a52"] },
    { id: "atari7800", name: "Atari 7800", fullName: "Atari 7800 ProSystem", year: "1986", era: "8-BIT", accent: "#ea580c", extensions: ["a78"] },
    { id: "lynx", name: "Atari Lynx", fullName: "Atari Lynx", year: "1989", era: "16-BIT", accent: "#facc15", extensions: ["lnx"] },
    { id: "jaguar", name: "Atari Jaguar", fullName: "Atari Jaguar", year: "1993", era: "64-BIT", accent: "#ef4444", extensions: ["j64", "jag"] },
    { id: "pce", name: "PC Engine", fullName: "NEC TurboGrafx-16 / PC Engine", year: "1987", era: "16-BIT", accent: "#f59e0b", extensions: ["pce"] },
    { id: "pcfx", name: "NEC PC-FX", fullName: "NEC PC-FX", year: "1994", era: "32-BIT", accent: "#a855f7", extensions: ["cue", "ccd"] },
    { id: "ngp", name: "NeoGeo Pocket", fullName: "SNK NeoGeo Pocket Color", year: "1998", era: "16-BIT", accent: "#ec4899", extensions: ["ngp", "ngc"] },
    { id: "ws", name: "WonderSwan", fullName: "Bandai WonderSwan Color", year: "1999", era: "16-BIT", accent: "#14b8a6", extensions: ["ws", "wsc"] },
    { id: "vb", name: "Virtual Boy", fullName: "Nintendo Virtual Boy", year: "1995", era: "32-BIT", accent: "#dc2626", extensions: ["vb"] },
    { id: "3do", name: "3DO", fullName: "Panasonic 3DO Interactive", year: "1993", era: "32-BIT", accent: "#d946ef", extensions: ["iso", "cue"] },
    { id: "coleco", name: "ColecoVision", fullName: "ColecoVision", year: "1982", era: "8-BIT", accent: "#f472b6", extensions: ["col", "cv"] },
    { id: "intv", name: "Intellivision", fullName: "Mattel Intellivision", year: "1979", era: "16-BIT", accent: "#eab308", extensions: ["int"] },
    { id: "c64", name: "Commodore 64", fullName: "Commodore 64", year: "1982", era: "HOME PC", accent: "#6366f1", extensions: ["d64", "t64", "prg"] },
    { id: "c128", name: "Commodore 128", fullName: "Commodore 128", year: "1985", era: "HOME PC", accent: "#818cf8", extensions: ["d71", "d81"] },
    { id: "vic20", name: "Commodore VIC-20", fullName: "Commodore VIC-20", year: "1980", era: "HOME PC", accent: "#a5b4fc", extensions: ["prg"] },
    { id: "plus4", name: "Commodore Plus/4", fullName: "Commodore Plus/4", year: "1984", era: "HOME PC", accent: "#c7d2fe", extensions: ["prg"] },
    { id: "pet", name: "Commodore PET", fullName: "Commodore PET", year: "1977", era: "HOME PC", accent: "#94a3b8", extensions: ["prg"] },
    { id: "amiga", name: "Amiga", fullName: "Commodore Amiga (PUAE)", year: "1985", era: "16/32-BIT", accent: "#f43f5e", extensions: ["adf", "dms", "ipf", "lha"] },
    { id: "dos", name: "DOSBox Pure", fullName: "MS-DOS PC", year: "1981", era: "X86 PC", accent: "#10b981", extensions: ["exe", "com", "dosz"], requiresThreads: true },
    { id: "3ds", name: "Nintendo 3DS", fullName: "Nintendo 3DS (Azahar)", year: "2011", era: "HANDHELD", accent: "#fb7185", extensions: ["3ds", "cci", "cia", "cxi"], requiresThreads: true, requiresWebGL2: true }
];

const EXT_TO_CORE = {
    fds: "nes", nes: "nes", unif: "nes", unf: "nes",
    smc: "snes", fig: "snes", sfc: "snes", gd3: "snes", gd7: "snes", dx2: "snes", bsx: "snes", swc: "snes",
    z64: "n64", n64: "n64", v64: "n64",
    gba: "gba",
    gb: "gb", gbc: "gb",
    nds: "nds",
    md: "segaMD", sg: "segaMD", smd: "segaMD", gen: "segaMD",
    sms: "segaMS",
    gg: "segaGG",
    "32x": "sega32x",
    pce: "pce",
    ngp: "ngp", ngc: "ngp",
    ws: "ws", wsc: "ws",
    col: "coleco", cv: "coleco",
    d64: "c64", t64: "c64",
    a26: "atari2600", a52: "atari5200", a78: "atari7800",
    lnx: "lynx", j64: "jaguar", jag: "jaguar",
    vb: "vb",
    adf: "amiga",
    "3ds": "3ds", cci: "3ds", cia: "3ds", cxi: "3ds",
    cso: "psp", pbp: "psp",
    zip: "arcade"
};

export function detectSystemFromFilename(filename) {
    if (!filename) return null;
    const ext = filename.split(".").pop().toLowerCase();
    return EXT_TO_CORE[ext] || null;
}

export function getSystemMeta(systemId) {
    return ALL_SYSTEMS.find((s) => s.id === systemId) || ALL_SYSTEMS[0];
}

const ASPECT_BY_SYSTEM = {
    gba: { label: "3:2", css: "3 / 2", ratio: 1.5 },
    gb: { label: "10:9", css: "10 / 9", ratio: 10 / 9 },
    segaGG: { label: "10:9", css: "10 / 9", ratio: 10 / 9 },
    nds: { label: "2:3", css: "2 / 3", ratio: 2 / 3 },
    psp: { label: "16:9", css: "16 / 9", ratio: 16 / 9 },
    vb: { label: "12:7", css: "12 / 7", ratio: 12 / 7 },
    ngp: { label: "20:19", css: "20 / 19", ratio: 20 / 19 },
    ws: { label: "14:9", css: "14 / 9", ratio: 14 / 9 },
    lynx: { label: "16:10", css: "16 / 10", ratio: 1.6 }
};

export function getSystemAspect(systemId) {
    return ASPECT_BY_SYSTEM[systemId] || { label: "4:3", css: "4 / 3", ratio: 4 / 3 };
}

// Button IDs match RetroArch / EmulatorJS simulateInput indices in data/src/frontend.js
export const CONTROLLER_LAYOUTS = {
    nes: {
        label: "NES Classic Pad",
        theme: "#ff3b5c",
        leftStick: false,
        rightStick: false,
        shoulders: [],
        center: [
            { id: 2, label: "SELECT" },
            { id: 3, label: "START" }
        ],
        faceStyle: "duo",
        face: [
            { id: 0, label: "B", color: "#ef4444" },
            { id: 8, label: "A", color: "#ef4444" }
        ]
    },
    gb: {
        label: "Game Boy Pad",
        theme: "#a3e635",
        leftStick: false,
        rightStick: false,
        shoulders: [],
        center: [
            { id: 2, label: "SELECT" },
            { id: 3, label: "START" }
        ],
        faceStyle: "duo",
        face: [
            { id: 0, label: "B", color: "#be185d" },
            { id: 8, label: "A", color: "#be185d" }
        ]
    },
    gba: {
        label: "Game Boy Advance",
        theme: "#38bdf8",
        leftStick: false,
        rightStick: false,
        shoulders: [
            { id: 10, label: "L", side: "left" },
            { id: 11, label: "R", side: "right" }
        ],
        center: [
            { id: 2, label: "SELECT" },
            { id: 3, label: "START" }
        ],
        faceStyle: "duo",
        face: [
            { id: 0, label: "B", color: "#38bdf8" },
            { id: 8, label: "A", color: "#38bdf8" }
        ]
    },
    snes: {
        label: "Super Nintendo Pad",
        theme: "#b36bff",
        leftStick: false,
        rightStick: false,
        shoulders: [
            { id: 10, label: "L", side: "left" },
            { id: 11, label: "R", side: "right" }
        ],
        center: [
            { id: 2, label: "SELECT" },
            { id: 3, label: "START" }
        ],
        faceStyle: "diamond",
        face: [
            { id: 9, label: "X", pos: "top", color: "#60a5fa" },
            { id: 1, label: "Y", pos: "left", color: "#4ade80" },
            { id: 8, label: "A", pos: "right", color: "#f87171" },
            { id: 0, label: "B", pos: "bottom", color: "#facc15" }
        ]
    },
    nds: {
        label: "Nintendo DS Pad",
        theme: "#cbd5e1",
        leftStick: false,
        rightStick: false,
        shoulders: [
            { id: 10, label: "L", side: "left" },
            { id: 11, label: "R", side: "right" }
        ],
        center: [
            { id: 2, label: "SELECT" },
            { id: 3, label: "START" }
        ],
        faceStyle: "diamond",
        face: [
            { id: 9, label: "X", pos: "top", color: "#38bdf8" },
            { id: 1, label: "Y", pos: "left", color: "#38bdf8" },
            { id: 8, label: "A", pos: "right", color: "#38bdf8" },
            { id: 0, label: "B", pos: "bottom", color: "#38bdf8" }
        ]
    },
    n64: {
        label: "Nintendo 64 Trident",
        theme: "#ffd426",
        leftStick: true,
        rightStick: false,
        dpad: true,
        shoulders: [
            { id: 10, label: "L", side: "left" },
            { id: 12, label: "Z", side: "left" },
            { id: 11, label: "R", side: "right" }
        ],
        center: [
            { id: 3, label: "START", color: "#ef4444" }
        ],
        faceStyle: "n64",
        face: [
            { id: 0, label: "A", pos: "main-a", color: "#3b82f6" },
            { id: 1, label: "B", pos: "main-b", color: "#22c55e" },
            { id: 23, label: "C▲", pos: "c-up", color: "#facc15", analogValue: 0x7fff },
            { id: 21, label: "C◄", pos: "c-left", color: "#facc15", analogValue: 0x7fff },
            { id: 20, label: "C►", pos: "c-right", color: "#facc15", analogValue: 0x7fff },
            { id: 22, label: "C▼", pos: "c-down", color: "#facc15", analogValue: 0x7fff }
        ]
    },
    psx: {
        label: "PlayStation DualShock",
        theme: "#60a5fa",
        leftStick: true,
        rightStick: true,
        shoulders: [
            { id: 12, label: "L2", side: "left" },
            { id: 10, label: "L1", side: "left" },
            { id: 11, label: "R1", side: "right" },
            { id: 13, label: "R2", side: "right" }
        ],
        center: [
            { id: 2, label: "SELECT" },
            { id: 3, label: "START" }
        ],
        faceStyle: "diamond",
        face: [
            { id: 9, label: "△", pos: "top", color: "#4ade80" },
            { id: 1, label: "□", pos: "left", color: "#f472b6" },
            { id: 8, label: "○", pos: "right", color: "#fb7185" },
            { id: 0, label: "×", pos: "bottom", color: "#60a5fa" }
        ]
    },
    psp: {
        label: "PSP Handheld",
        theme: "#818cf8",
        leftStick: true,
        rightStick: false,
        shoulders: [
            { id: 10, label: "L", side: "left" },
            { id: 11, label: "R", side: "right" }
        ],
        center: [
            { id: 2, label: "SELECT" },
            { id: 3, label: "START" }
        ],
        faceStyle: "diamond",
        face: [
            { id: 9, label: "△", pos: "top", color: "#4ade80" },
            { id: 1, label: "□", pos: "left", color: "#f472b6" },
            { id: 8, label: "○", pos: "right", color: "#fb7185" },
            { id: 0, label: "×", pos: "bottom", color: "#60a5fa" }
        ]
    },
    segaMD: {
        label: "Sega 6-Button Pad",
        theme: "#22d3ee",
        leftStick: false,
        rightStick: false,
        shoulders: [],
        center: [
            { id: 2, label: "MODE" },
            { id: 3, label: "START" }
        ],
        faceStyle: "six",
        face: [
            { id: 10, label: "X", row: 0, color: "#94a3b8" },
            { id: 9, label: "Y", row: 0, color: "#94a3b8" },
            { id: 11, label: "Z", row: 0, color: "#94a3b8" },
            { id: 1, label: "A", row: 1, color: "#22d3ee" },
            { id: 0, label: "B", row: 1, color: "#22d3ee" },
            { id: 8, label: "C", row: 1, color: "#22d3ee" }
        ]
    },
    segaSaturn: {
        label: "Sega Saturn 6-Button",
        theme: "#94a3b8",
        leftStick: false,
        rightStick: false,
        shoulders: [
            { id: 12, label: "L", side: "left" },
            { id: 13, label: "R", side: "right" }
        ],
        center: [
            { id: 3, label: "START" }
        ],
        faceStyle: "six",
        face: [
            { id: 9, label: "X", row: 0, color: "#94a3b8" },
            { id: 10, label: "Y", row: 0, color: "#94a3b8" },
            { id: 11, label: "Z", row: 0, color: "#94a3b8" },
            { id: 1, label: "A", row: 1, color: "#38bdf8" },
            { id: 0, label: "B", row: 1, color: "#38bdf8" },
            { id: 8, label: "C", row: 1, color: "#38bdf8" }
        ]
    },
    arcade: {
        label: "Arcade FightStick",
        theme: "#4ade80",
        leftStick: true,
        rightStick: false,
        shoulders: [],
        center: [
            { id: 2, label: "COIN", color: "#facc15" },
            { id: 3, label: "START", color: "#4ade80" }
        ],
        faceStyle: "six",
        face: [
            { id: 1, label: "LP", row: 0, color: "#60a5fa" },
            { id: 9, label: "MP", row: 0, color: "#facc15" },
            { id: 10, label: "HP", row: 0, color: "#ef4444" },
            { id: 0, label: "LK", row: 1, color: "#60a5fa" },
            { id: 8, label: "MK", row: 1, color: "#facc15" },
            { id: 11, label: "HK", row: 1, color: "#ef4444" }
        ]
    },
    atari2600: {
        label: "Atari CX40 Joystick",
        theme: "#f97316",
        leftStick: false,
        rightStick: false,
        shoulders: [],
        center: [
            { id: 2, label: "SELECT" },
            { id: 3, label: "RESET" }
        ],
        faceStyle: "single",
        face: [
            { id: 0, label: "FIRE", color: "#ef4444" }
        ]
    },
    pce: {
        label: "PC Engine Pad",
        theme: "#f59e0b",
        leftStick: false,
        rightStick: false,
        shoulders: [],
        center: [
            { id: 2, label: "SELECT" },
            { id: 3, label: "RUN" }
        ],
        faceStyle: "duo",
        face: [
            { id: 0, label: "II", color: "#f59e0b" },
            { id: 8, label: "I", color: "#f59e0b" }
        ]
    }
};

export function getControlLayout(systemId) {
    if (["segaCD", "sega32x"].includes(systemId)) return CONTROLLER_LAYOUTS.segaMD;
    if (systemId === "mame") return CONTROLLER_LAYOUTS.arcade;
    if (["segaMS", "segaGG", "ngp", "lynx"].includes(systemId)) {
        return {
            ...CONTROLLER_LAYOUTS.nes,
            label: `${getSystemMeta(systemId).name} Pad`,
            theme: getSystemMeta(systemId).accent
        };
    }
    if (CONTROLLER_LAYOUTS[systemId]) return CONTROLLER_LAYOUTS[systemId];

    return {
        ...CONTROLLER_LAYOUTS.psx,
        label: `${getSystemMeta(systemId).name} Gamepad`,
        theme: getSystemMeta(systemId).accent,
        face: [
            { id: 9, label: "X", pos: "top", color: "#60a5fa" },
            { id: 1, label: "Y", pos: "left", color: "#4ade80" },
            { id: 8, label: "A", pos: "right", color: "#f87171" },
            { id: 0, label: "B", pos: "bottom", color: "#facc15" }
        ]
    };
}
