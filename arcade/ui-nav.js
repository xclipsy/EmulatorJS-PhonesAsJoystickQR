// Spatial grid & LB/RB tab navigation for Keyboard, Gamepad, and Phone P1 remote

export class SpatialNavigator {
    constructor({ onTabStep, onBack, onQuickRom, onMove }) {
        this.onTabStep = onTabStep || (() => {});
        this.onBack = onBack || (() => {});
        this.onQuickRom = onQuickRom || (() => {});
        this.onMove = onMove || (() => {});
        this.focusIndex = 0;
        this.enabled = true;
        this.bindKeyboard();
    }

    getItems() {
        const activePanel = document.querySelector(".ns-tab-panel.active");
        if (!activePanel) return [];
        return Array.from(activePanel.querySelectorAll("[data-nav-item]:not([disabled])"));
    }

    focusItem(idx, scroll = true) {
        const items = this.getItems();
        if (!items.length) return;
        const clamped = Math.max(0, Math.min(items.length - 1, idx));
        this.focusIndex = clamped;
        items.forEach((el, i) => el.classList.toggle("ns-focused", i === clamped));
        if (scroll) {
            items[clamped].scrollIntoView({ block: "nearest", inline: "nearest" });
        }
    }

    estimateColumns(items) {
        if (items.length < 2) return 1;
        const firstTop = items[0].getBoundingClientRect().top;
        let cols = 0;
        for (const el of items) {
            if (Math.abs(el.getBoundingClientRect().top - firstTop) < 12) {
                cols++;
            } else {
                break;
            }
        }
        return Math.max(1, cols);
    }

    move(dir) {
        if (!this.enabled) return;
        const items = this.getItems();
        if (!items.length) return;
        const cols = this.estimateColumns(items);
        let next = this.focusIndex;
        if (dir === "right") next = Math.min(items.length - 1, this.focusIndex + 1);
        else if (dir === "left") next = Math.max(0, this.focusIndex - 1);
        else if (dir === "down") next = Math.min(items.length - 1, this.focusIndex + cols);
        else if (dir === "up") next = Math.max(0, this.focusIndex - cols);
        if (next !== this.focusIndex) {
            this.focusItem(next);
            this.onMove();
        }
    }

    activateFocused() {
        if (!this.enabled) return;
        const items = this.getItems();
        const target = items[this.focusIndex];
        if (target) target.click();
    }

    bindKeyboard() {
        window.addEventListener("keydown", (e) => {
            if (!this.enabled) return;
            const tag = document.activeElement?.tagName;
            if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") {
                if (e.key === "Escape") document.activeElement.blur();
                return;
            }

            switch (e.key) {
                case "ArrowRight":
                    e.preventDefault();
                    this.move("right");
                    break;
                case "ArrowLeft":
                    e.preventDefault();
                    this.move("left");
                    break;
                case "ArrowDown":
                    e.preventDefault();
                    this.move("down");
                    break;
                case "ArrowUp":
                    e.preventDefault();
                    this.move("up");
                    break;
                case "Enter":
                    e.preventDefault();
                    this.activateFocused();
                    break;
                case "q":
                case "Q":
                case "[":
                    e.preventDefault();
                    this.onTabStep(-1);
                    break;
                case "e":
                case "E":
                case "]":
                    e.preventDefault();
                    this.onTabStep(1);
                    break;
                case "x":
                case "X":
                    e.preventDefault();
                    this.onQuickRom();
                    break;
                case "Escape":
                case "Backspace":
                    e.preventDefault();
                    this.onBack();
                    break;
            }
        });
    }

    // Handle RetroArch button IDs coming from Phone P1 when menu is open
    handlePhoneButton(buttonId, pressed) {
        if (!this.enabled || !pressed) return;
        if (buttonId === 4) this.move("up");
        else if (buttonId === 5) this.move("down");
        else if (buttonId === 6) this.move("left");
        else if (buttonId === 7) this.move("right");
        else if (buttonId === 8 || buttonId === 3) this.activateFocused();
        else if (buttonId === 0) this.onBack();
        else if (buttonId === 9) this.onQuickRom();
        else if (buttonId === 10) this.onTabStep(-1);
        else if (buttonId === 11) this.onTabStep(1);
    }
}
