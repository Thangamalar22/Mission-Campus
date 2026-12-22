import { getBackpackWeight, getIdSearchInfo, getItemDef, getItemSize, hasItem } from '../state';
import type { RunState } from '../types';

export interface IdSearchCallbacks {
  icons: Record<string, string>;
  onFoundId: (searchDurationSec: number, wasBuried: boolean) => void;
  onNoIdClose: () => void;
  onCancel: () => void;
}

/**
 * Tactile 4x4 backpack search modal used at the College Gate.
 * The clock keeps ticking while you dig! A full, heavy, or badly packed bag slows searching down.
 */
export class IdSearchOverlay {
  private overlay: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private cb: IdSearchCallbacks;
  private isOpen = false;
  private progress = 0;
  private durationSec = 1.2;
  private wasBuried = false;
  private hasId = false;
  private foundReady = false;
  private barFillEl: HTMLDivElement | null = null;
  private statusEl: HTMLDivElement | null = null;
  private actionBtnEl: HTMLButtonElement | null = null;
  private idItemEl: HTMLDivElement | null = null;

  constructor(container: HTMLElement, cb: IdSearchCallbacks) {
    this.cb = cb;

    this.styleEl = document.createElement('style');
    this.styleEl.textContent = `
      .cq-id-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(24, 18, 14, 0.55);
        z-index: 60;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 10px;
        font-family: "Courier New", Courier, monospace;
        color: #2b211a;
        pointer-events: auto;
      }
      .cq-id-backdrop.open { display: flex; }
      .cq-id-card {
        background: #f6ecd4;
        border: 3px solid #2b211a;
        box-shadow: 0 5px 0 #2b211a, inset 0 2px 0 #fff9ea;
        border-radius: 6px;
        width: min(380px, 94vw);
        overflow: hidden;
      }
      .cq-id-head {
        background: #2d7d7d;
        color: #f6ecd4;
        padding: 7px 12px;
        border-bottom: 3px solid #2b211a;
        font-weight: bold;
        font-size: 13px;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .cq-id-body {
        padding: 12px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
      }
      .cq-id-grid {
        position: relative;
        background: #6c4a32;
        border: 3px solid #2b211a;
        border-radius: 4px;
      }
      .cq-id-cell {
        position: absolute;
        box-sizing: border-box;
        border: 1px dashed rgba(246, 236, 212, 0.32);
      }
      .cq-id-item {
        position: absolute;
        box-sizing: border-box;
        background: #e8d7b4;
        border: 2px solid #2b211a;
        border-radius: 3px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        font-size: 8px;
        font-weight: bold;
        opacity: 0.72;
        transition: transform 0.15s, background 0.15s, opacity 0.15s;
      }
      .cq-id-item img { width: 20px; height: 20px; image-rendering: pixelated; }
      .cq-id-item.found {
        background: #dff2dd;
        border-color: #1e5858;
        box-shadow: 0 0 0 3px #f2cf66;
        opacity: 1;
        cursor: pointer;
        z-index: 5;
        transform: scale(1.06);
      }
      .cq-dig-bar {
        width: 100%;
        height: 12px;
        background: #433329;
        border: 2px solid #2b211a;
        border-radius: 3px;
        overflow: hidden;
      }
      .cq-dig-fill {
        height: 100%;
        width: 0%;
        background: #d99b26;
        transition: width 0.06s linear;
      }
      .cq-id-foot {
        padding: 8px 12px;
        border-top: 2px solid #d4be92;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        width: 100%;
        box-sizing: border-box;
      }
    `;
    document.head.appendChild(this.styleEl);

    this.overlay = document.createElement('div');
    this.overlay.className = 'cq-id-backdrop';
    container.appendChild(this.overlay);
  }

  open(state: RunState): void {
    this.isOpen = true;
    this.progress = 0;
    this.foundReady = false;
    this.hasId = hasItem(state, 'student_id');
    const info = getIdSearchInfo(state);
    this.durationSec = this.hasId ? info.durationSec : Math.min(2.2, info.durationSec);
    this.wasBuried = info.isBuried;

    const cs = window.innerHeight <= 460 ? 34 : 42;
    const cols = state.data.items.gridCols;
    const rows = state.data.items.gridRows;

    const card = document.createElement('div');
    card.className = 'cq-id-card';
    card.innerHTML = `
      <div class="cq-id-head">
        <span>SEARCHING BACKPACK (${getBackpackWeight(state)} kg)</span>
        <span style="font-size:10px;color:#ffe5a8;">CLOCK RUNNING!</span>
      </div>
      <div class="cq-id-body">
        <div class="cq-id-grid" style="width:${cols * cs}px;height:${rows * cs}px;"></div>
        <div class="cq-dig-bar"><div class="cq-dig-fill"></div></div>
        <div class="cq-id-status" style="font-size:11px;font-weight:bold;text-align:center;">
          ${
            this.hasId
              ? info.isBuried
                ? 'Digging past clutter to reach your ID card...'
                : 'Pulling out your ID card...'
              : 'Checking your backpack for an ID card...'
          }
        </div>
      </div>
      <div class="cq-id-foot">
        <button class="cq-btn" id="cq-id-cancel">Close</button>
        <button class="cq-btn teal" id="cq-id-action" disabled>Searching...</button>
      </div>
    `;

    const grid = card.querySelector('.cq-id-grid') as HTMLDivElement;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = document.createElement('div');
        cell.className = 'cq-id-cell';
        cell.style.left = `${c * cs}px`;
        cell.style.top = `${r * cs}px`;
        cell.style.width = `${cs}px`;
        cell.style.height = `${cs}px`;
        grid.appendChild(cell);
      }
    }

    // Show spatial packed layout if available, else fall back to sequential slots (e.g. URL test packs)
    const fallbackItems =
      state.backpackGrid.length > 0
        ? state.backpackGrid
        : state.backpack.map((id, i) => ({
            id,
            col: i % cols,
            row: Math.floor(i / cols) % rows,
            rotated: false
          }));

    this.idItemEl = null;
    for (const p of fallbackItems) {
      const def = getItemDef(state, p.id);
      if (!def) continue;
      const sz = state.backpackGrid.length > 0 ? getItemSize(def, p.rotated) : { w: 1, h: 1 };
      const el = document.createElement('div');
      el.className = 'cq-id-item';
      el.style.left = `${p.col * cs + 2}px`;
      el.style.top = `${p.row * cs + 2}px`;
      el.style.width = `${Math.max(1, sz.w) * cs - 4}px`;
      el.style.height = `${Math.max(1, sz.h) * cs - 4}px`;
      const ico = this.cb.icons[def.icon] || '';
      el.innerHTML = `${ico ? `<img src="${ico}" alt=""/>` : ''}`;
      if (p.id === 'student_id') {
        this.idItemEl = el;
        el.addEventListener('click', () => {
          if (this.foundReady && this.hasId) this.completeAction();
        });
      }
      grid.appendChild(el);
    }

    this.barFillEl = card.querySelector('.cq-dig-fill') as HTMLDivElement;
    this.statusEl = card.querySelector('.cq-id-status') as HTMLDivElement;
    this.actionBtnEl = card.querySelector('#cq-id-action') as HTMLButtonElement;

    (card.querySelector('#cq-id-cancel') as HTMLButtonElement).onclick = () => {
      this.close();
      this.cb.onCancel();
    };
    this.actionBtnEl.onclick = () => this.completeAction();

    this.overlay.innerHTML = '';
    this.overlay.appendChild(card);
    this.overlay.classList.add('open');
  }

  step(dt: number): void {
    if (!this.isOpen || this.foundReady) return;
    this.progress = Math.min(this.durationSec, this.progress + dt);
    const pct = Math.min(100, Math.round((this.progress / Math.max(0.1, this.durationSec)) * 100));
    if (this.barFillEl) this.barFillEl.style.width = `${pct}%`;

    if (this.progress >= this.durationSec) {
      this.foundReady = true;
      if (this.barFillEl) {
        this.barFillEl.style.background = this.hasId ? '#4c8c53' : '#c95a44';
      }
      if (this.hasId) {
        this.idItemEl?.classList.add('found');
        if (this.statusEl) {
          this.statusEl.textContent = 'Found your ID card! Click it or press SHOW ID.';
        }
        if (this.actionBtnEl) {
          this.actionBtnEl.disabled = false;
          this.actionBtnEl.textContent = 'SHOW ID';
        }
      } else {
        if (this.statusEl) {
          this.statusEl.textContent = 'No ID card in your backpack — sign the visitor register at the gate.';
        }
        if (this.actionBtnEl) {
          this.actionBtnEl.disabled = false;
          this.actionBtnEl.textContent = 'GO TO REGISTER';
        }
      }
    }
  }

  completeAction(): void {
    if (!this.foundReady) return;
    this.close();
    if (this.hasId) {
      this.cb.onFoundId(this.durationSec, this.wasBuried);
    } else {
      this.cb.onNoIdClose();
    }
  }

  getOpen(): boolean {
    return this.isOpen;
  }

  isReady(): boolean {
    return this.foundReady;
  }

  close(): void {
    this.isOpen = false;
    this.overlay.classList.remove('open');
  }

  destroy(): void {
    this.overlay.remove();
    this.styleEl.remove();
  }
}
