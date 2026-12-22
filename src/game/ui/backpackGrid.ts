import {
  canPlaceInGrid,
  getBackpackWeight,
  getItemDef,
  getItemSize,
  getPackedEntry,
  placeInGrid,
  removeFromGrid
} from '../state';
import type { ItemDef, RunState } from '../types';

export interface BackpackGridCallbacks {
  icons: Record<string, string>;
  onClose: () => void;
  onChange: () => void;
  playSound: (kind: 'pick' | 'drop' | 'rotate' | 'error') => void;
}

interface DragState {
  itemId: string;
  rotated: boolean;
  fromGrid: boolean;
  origCol: number;
  origRow: number;
  origRot: boolean;
  ghostEl: HTMLDivElement;
  hoverCol: number | null;
  hoverRow: number | null;
  pointerId: number;
}

/**
 * Tactile 4x4 grid backpack packing overlay.
 * Supports mouse & touch drag-and-drop, rotation (R or button), removing items,
 * and tap-to-place fallback for small phone screens.
 */
export class BackpackGridUI {
  private overlay: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private gridEl!: HTMLDivElement;
  private trayEl!: HTMLDivElement;
  private metaEl!: HTMLSpanElement;
  private rotateBtn!: HTMLButtonElement;
  private takeOutBtn!: HTMLButtonElement;
  private cb: BackpackGridCallbacks;
  private state: RunState | null = null;
  private isOpen = false;
  private selectedId: string | null = null;
  private selectedRot = false;
  private drag: DragState | null = null;
  private cellSize = 46;
  private keyHandler: (e: KeyboardEvent) => void;

  constructor(container: HTMLElement, cb: BackpackGridCallbacks) {
    this.cb = cb;

    this.styleEl = document.createElement('style');
    this.styleEl.textContent = `
      .cq-toast { z-index: 15; }
      .cq-pack-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(24, 18, 14, 0.56);
        z-index: 40;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 10px;
        pointer-events: auto;
        font-family: "Courier New", Courier, monospace;
        color: #2b211a;
      }
      .cq-pack-backdrop.open { display: flex; }
      body:has(.cq-pack-backdrop.open) .cq-toast { opacity: 0 !important; }
      .cq-pack-card {
        background: #f6ecd4;
        border: 3px solid #2b211a;
        box-shadow: 0 5px 0 #2b211a, inset 0 2px 0 #fff9ea;
        border-radius: 6px;
        width: min(560px, 96vw);
        max-height: 92vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .cq-pack-head {
        background: #2d7d7d;
        color: #f6ecd4;
        padding: 7px 12px;
        border-bottom: 3px solid #2b211a;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        font-weight: bold;
        font-size: 13px;
      }
      .cq-pack-body {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 12px;
        padding: 12px;
        overflow-y: auto;
        align-items: start;
      }
      .cq-tray-wrap {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 150px;
      }
      .cq-tray-title {
        font-size: 11px;
        font-weight: bold;
        color: #544032;
        text-transform: uppercase;
      }
      .cq-tray {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        min-height: 112px;
        max-height: 196px;
        overflow-y: auto;
        padding: 6px;
        background: #e8d7b4;
        border: 2px solid #2b211a;
        border-radius: 4px;
        align-content: flex-start;
      }
      .cq-tray-item {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 7px;
        background: #fff9ea;
        border: 2px solid #2b211a;
        box-shadow: 0 2px 0 #2b211a;
        border-radius: 3px;
        cursor: grab;
        touch-action: none;
        user-select: none;
        font-size: 11px;
        font-weight: bold;
      }
      .cq-tray-item.selected {
        background: #dff2dd;
        border-color: #1e5858;
        box-shadow: 0 0 0 2px #2d7d7d, 0 2px 0 #2b211a;
      }
      .cq-tray-item img {
        width: 20px;
        height: 20px;
        image-rendering: pixelated;
        pointer-events: none;
      }
      .cq-bag-wrap {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
      }
      .cq-grid {
        position: relative;
        background: #6c4a32;
        border: 3px solid #2b211a;
        box-shadow: inset 0 2px 6px rgba(0,0,0,0.35), 0 3px 0 #2b211a;
        border-radius: 5px;
        touch-action: none;
      }
      .cq-grid-cell {
        position: absolute;
        box-sizing: border-box;
        border: 1px dashed rgba(246, 236, 212, 0.36);
        background: rgba(246, 236, 212, 0.08);
      }
      .cq-grid-cell.ok {
        background: rgba(110, 214, 130, 0.45);
        border: 2px solid #2b6e37;
      }
      .cq-grid-cell.bad {
        background: rgba(224, 98, 76, 0.5);
        border: 2px solid #8a2c1e;
      }
      .cq-packed-item {
        position: absolute;
        box-sizing: border-box;
        background: #f6ecd4;
        border: 2px solid #2b211a;
        box-shadow: inset 0 2px 0 #fff9ea, 0 2px 0 #2b211a;
        border-radius: 3px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        cursor: grab;
        touch-action: none;
        user-select: none;
        padding: 2px;
        overflow: hidden;
      }
      .cq-packed-item.selected {
        background: #e6f5e4;
        border-color: #1e5858;
        box-shadow: 0 0 0 2px #f2cf66, 0 2px 0 #2b211a;
        z-index: 4;
      }
      .cq-packed-item img {
        width: 24px;
        height: 24px;
        image-rendering: pixelated;
        pointer-events: none;
      }
      .cq-packed-item span {
        font-size: 9px;
        font-weight: bold;
        line-height: 1;
        text-align: center;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 100%;
        pointer-events: none;
      }
      .cq-pack-foot {
        padding: 8px 12px;
        border-top: 2px solid #d4be92;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 11px;
      }
      .cq-drag-ghost {
        position: fixed;
        pointer-events: none;
        z-index: 90;
        background: rgba(255, 249, 234, 0.92);
        border: 2px solid #2b211a;
        border-radius: 4px;
        box-shadow: 0 4px 10px rgba(0,0,0,0.4);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        font-family: "Courier New", monospace;
        font-size: 10px;
        font-weight: bold;
        color: #2b211a;
      }
      .cq-drag-ghost img {
        width: 24px;
        height: 24px;
        image-rendering: pixelated;
      }
      @media (max-height: 460px) {
        .cq-pack-body { gap: 8px; padding: 8px; }
        .cq-tray { min-height: 86px; max-height: 150px; }
        .cq-pack-head { padding: 5px 10px; font-size: 12px; }
        .cq-pack-foot { padding: 6px 10px; }
      }
    `;
    document.head.appendChild(this.styleEl);

    this.overlay = document.createElement('div');
    this.overlay.className = 'cq-pack-backdrop';
    this.overlay.addEventListener('pointerdown', (e) => {
      if (e.target === this.overlay) this.close();
    });

    const card = document.createElement('div');
    card.className = 'cq-pack-card';

    const head = document.createElement('div');
    head.className = 'cq-pack-head';
    head.innerHTML = '<span>BACKPACK — 4×4</span>';
    this.metaEl = document.createElement('span');
    this.metaEl.style.fontSize = '11px';
    const closeX = document.createElement('button');
    closeX.className = 'cq-btn';
    closeX.textContent = 'DONE';
    closeX.onclick = () => this.close();
    const headRight = document.createElement('div');
    headRight.style.display = 'flex';
    headRight.style.alignItems = 'center';
    headRight.style.gap = '8px';
    headRight.append(this.metaEl, closeX);
    head.appendChild(headRight);

    const body = document.createElement('div');
    body.className = 'cq-pack-body';

    const trayWrap = document.createElement('div');
    trayWrap.className = 'cq-tray-wrap';
    const trayTitle = document.createElement('div');
    trayTitle.className = 'cq-tray-title';
    trayTitle.textContent = 'Found Items (drag in / drag out)';
    this.trayEl = document.createElement('div');
    this.trayEl.className = 'cq-tray';
    trayWrap.append(trayTitle, this.trayEl);

    const bagWrap = document.createElement('div');
    bagWrap.className = 'cq-bag-wrap';
    const bagTitle = document.createElement('div');
    bagTitle.className = 'cq-tray-title';
    bagTitle.textContent = 'Pack Grid';
    this.gridEl = document.createElement('div');
    this.gridEl.className = 'cq-grid';
    bagWrap.append(bagTitle, this.gridEl);

    body.append(trayWrap, bagWrap);

    const foot = document.createElement('div');
    foot.className = 'cq-pack-foot';
    const footLeft = document.createElement('div');
    footLeft.style.display = 'flex';
    footLeft.style.gap = '6px';
    this.rotateBtn = document.createElement('button');
    this.rotateBtn.className = 'cq-btn teal';
    this.rotateBtn.textContent = 'ROTATE (R)';
    this.rotateBtn.onclick = () => this.rotateSelected();

    this.takeOutBtn = document.createElement('button');
    this.takeOutBtn.className = 'cq-btn';
    this.takeOutBtn.textContent = 'TAKE OUT';
    this.takeOutBtn.onclick = () => this.takeOutSelected();

    footLeft.append(this.rotateBtn, this.takeOutBtn);
    const tip = document.createElement('span');
    tip.style.color = '#544032';
    tip.textContent = 'Drag or tap item → tap grid cell';
    foot.append(footLeft, tip);

    card.append(head, body, foot);
    this.overlay.appendChild(card);
    container.appendChild(this.overlay);

    this.keyHandler = (e: KeyboardEvent) => {
      if (!this.isOpen) return;
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        e.stopPropagation();
        this.rotateSelected();
      } else if (e.key === 'Escape' || e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        e.stopPropagation();
        this.close();
      }
    };
    window.addEventListener('keydown', this.keyHandler, true);
  }

  open(state: RunState, focusItemId?: string): void {
    this.state = state;
    this.isOpen = true;
    this.computeCellSize();
    if (focusItemId) {
      this.selectedId = focusItemId;
      const existing = getPackedEntry(state, focusItemId);
      this.selectedRot = existing ? existing.rotated : false;
    }
    this.overlay.classList.add('open');
    this.render();
  }

  close(): void {
    this.cancelDrag();
    this.isOpen = false;
    this.overlay.classList.remove('open');
    this.cb.onClose();
  }

  getOpen(): boolean {
    return this.isOpen;
  }

  private computeCellSize(): void {
    // Fit comfortably on phone landscape (e.g. 844x390) and desktop (1280x720)
    const compact = window.innerHeight <= 460 || window.innerWidth <= 680;
    this.cellSize = compact ? 38 : 48;
  }

  private rotateSelected(): void {
    if (!this.state) return;
    if (this.drag) {
      this.drag.rotated = !this.drag.rotated;
      this.updateGhostSize();
      this.updateHoverHighlight();
      this.cb.playSound('rotate');
      return;
    }
    if (!this.selectedId) return;
    const packed = getPackedEntry(this.state, this.selectedId);
    if (packed) {
      const nextRot = !packed.rotated;
      if (canPlaceInGrid(this.state, packed.id, packed.col, packed.row, nextRot, packed.id)) {
        placeInGrid(this.state, packed.id, packed.col, packed.row, nextRot);
        this.selectedRot = nextRot;
        this.cb.playSound('rotate');
        this.cb.onChange();
        this.render();
      } else {
        this.cb.playSound('error');
      }
    } else {
      this.selectedRot = !this.selectedRot;
      this.cb.playSound('rotate');
      this.render();
    }
  }

  private takeOutSelected(): void {
    if (!this.state || !this.selectedId) return;
    if (getPackedEntry(this.state, this.selectedId)) {
      removeFromGrid(this.state, this.selectedId);
      this.cb.playSound('drop');
      this.cb.onChange();
      this.render();
    }
  }

  render(): void {
    const state = this.state;
    if (!state) return;

    this.computeCellSize();
    const cols = state.data.items.gridCols;
    const rows = state.data.items.gridRows;
    const cs = this.cellSize;

    const usedCells = state.backpackGrid.reduce((sum, p) => {
      const d = getItemDef(state, p.id);
      return sum + (d ? d.gridW * d.gridH : 0);
    }, 0);
    const weight = getBackpackWeight(state);
    this.metaEl.textContent = `${usedCells}/${cols * rows} cells · ${weight} kg`;

    // Found tray (only items NOT currently packed)
    const unpackedIds = state.foundItems.filter(
      (id) => !state.backpackGrid.some((p) => p.id === id)
    );
    this.trayEl.innerHTML = '';
    if (unpackedIds.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'color:#6e5640;font-size:10px;padding:6px;';
      empty.textContent = state.foundItems.length === 0 ? 'Search furniture to find items.' : 'All found items packed.';
      this.trayEl.appendChild(empty);
    } else {
      for (const id of unpackedIds) {
        const def = getItemDef(state, id);
        if (!def) continue;
        const rot = this.selectedId === id ? this.selectedRot : false;
        const sz = getItemSize(def, rot);
        const btn = document.createElement('div');
        btn.className = `cq-tray-item ${this.selectedId === id ? 'selected' : ''}`;
        const ico = this.cb.icons[def.icon] || '';
        btn.innerHTML = `
          ${ico ? `<img src="${ico}" alt=""/>` : ''}
          <div>
            <div>${def.name}</div>
            <div style="font-size:9px;color:#544032;">${sz.w}×${sz.h} · ${def.weight}kg</div>
          </div>
        `;
        btn.addEventListener('pointerdown', (e) => {
          this.startDrag(e, def, rot, false, 0, 0);
        });
        this.trayEl.appendChild(btn);
      }
    }

    // 4x4 grid cells
    this.gridEl.style.width = `${cols * cs}px`;
    this.gridEl.style.height = `${rows * cs}px`;
    this.gridEl.innerHTML = '';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = document.createElement('div');
        cell.className = 'cq-grid-cell';
        cell.dataset.col = String(c);
        cell.dataset.row = String(r);
        cell.style.left = `${c * cs}px`;
        cell.style.top = `${r * cs}px`;
        cell.style.width = `${cs}px`;
        cell.style.height = `${cs}px`;
        cell.addEventListener('click', () => {
          // Friendly tap-to-place fallback
          if (!this.selectedId || this.drag) return;
          const packed = getPackedEntry(state, this.selectedId);
          const rot = packed ? packed.rotated : this.selectedRot;
          if (placeInGrid(state, this.selectedId, c, r, rot)) {
            this.cb.playSound('drop');
            this.cb.onChange();
            this.render();
          } else {
            this.cb.playSound('error');
          }
        });
        this.gridEl.appendChild(cell);
      }
    }

    // Render packed items inside the 4x4 grid
    for (const p of state.backpackGrid) {
      const def = getItemDef(state, p.id);
      if (!def) continue;
      const sz = getItemSize(def, p.rotated);
      const el = document.createElement('div');
      el.className = `cq-packed-item ${this.selectedId === p.id ? 'selected' : ''}`;
      el.style.left = `${p.col * cs + 2}px`;
      el.style.top = `${p.row * cs + 2}px`;
      el.style.width = `${sz.w * cs - 4}px`;
      el.style.height = `${sz.h * cs - 4}px`;
      const ico = this.cb.icons[def.icon] || '';
      el.innerHTML = `
        ${ico ? `<img src="${ico}" alt=""/>` : ''}
        <span>${def.name}</span>
      `;
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.startDrag(e, def, p.rotated, true, p.col, p.row);
      });
      this.gridEl.appendChild(el);
    }

    const selPacked = this.selectedId ? getPackedEntry(state, this.selectedId) : undefined;
    this.rotateBtn.disabled = !this.selectedId;
    this.takeOutBtn.disabled = !selPacked;
  }

  private startDrag(
    e: PointerEvent,
    def: ItemDef,
    rotated: boolean,
    fromGrid: boolean,
    origCol: number,
    origRow: number
  ): void {
    if (!this.state) return;
    e.preventDefault();
    this.cancelDrag();

    this.selectedId = def.id;
    this.selectedRot = rotated;

    const ghost = document.createElement('div');
    ghost.className = 'cq-drag-ghost';
    const ico = this.cb.icons[def.icon] || '';
    ghost.innerHTML = `${ico ? `<img src="${ico}" alt=""/>` : ''}<span>${def.name}</span>`;
    document.body.appendChild(ghost);

    this.drag = {
      itemId: def.id,
      rotated,
      fromGrid,
      origCol,
      origRow,
      origRot: rotated,
      ghostEl: ghost,
      hoverCol: null,
      hoverRow: null,
      pointerId: e.pointerId
    };
    this.updateGhostSize();
    this.moveGhost(e.clientX, e.clientY);
    this.cb.playSound('pick');

    const onMove = (ev: PointerEvent) => {
      if (!this.drag || ev.pointerId !== this.drag.pointerId) return;
      this.moveGhost(ev.clientX, ev.clientY);
      this.updateHoverHighlight();
    };
    const onUp = (ev: PointerEvent) => {
      if (!this.drag || ev.pointerId !== this.drag.pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      this.finishDrag(ev.clientX, ev.clientY);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  private updateGhostSize(): void {
    if (!this.drag || !this.state) return;
    const def = getItemDef(this.state, this.drag.itemId);
    if (!def) return;
    const sz = getItemSize(def, this.drag.rotated);
    this.drag.ghostEl.style.width = `${sz.w * this.cellSize - 4}px`;
    this.drag.ghostEl.style.height = `${sz.h * this.cellSize - 4}px`;
  }

  private moveGhost(clientX: number, clientY: number): void {
    if (!this.drag || !this.state) return;
    const def = getItemDef(this.state, this.drag.itemId);
    if (!def) return;
    const sz = getItemSize(def, this.drag.rotated);
    const w = sz.w * this.cellSize;
    const h = sz.h * this.cellSize;
    this.drag.ghostEl.style.left = `${clientX - w / 2}px`;
    this.drag.ghostEl.style.top = `${clientY - h / 2}px`;

    const rect = this.gridEl.getBoundingClientRect();
    const relX = clientX - rect.left - w / 2 + this.cellSize * 0.5;
    const relY = clientY - rect.top - h / 2 + this.cellSize * 0.5;
    const col = Math.floor(relX / this.cellSize);
    const row = Math.floor(relY / this.cellSize);
    const inside =
      clientX >= rect.left - 18 &&
      clientX <= rect.right + 18 &&
      clientY >= rect.top - 18 &&
      clientY <= rect.bottom + 18;
    if (inside) {
      this.drag.hoverCol = col;
      this.drag.hoverRow = row;
    } else {
      this.drag.hoverCol = null;
      this.drag.hoverRow = null;
    }
  }

  private updateHoverHighlight(): void {
    const cells = this.gridEl.querySelectorAll<HTMLDivElement>('.cq-grid-cell');
    cells.forEach((c) => c.classList.remove('ok', 'bad'));
    if (!this.drag || !this.state || this.drag.hoverCol === null || this.drag.hoverRow === null) {
      return;
    }
    const def = getItemDef(this.state, this.drag.itemId);
    if (!def) return;
    const sz = getItemSize(def, this.drag.rotated);
    const ok = canPlaceInGrid(
      this.state,
      this.drag.itemId,
      this.drag.hoverCol,
      this.drag.hoverRow,
      this.drag.rotated,
      this.drag.itemId
    );
    cells.forEach((cell) => {
      const c = Number(cell.dataset.col);
      const r = Number(cell.dataset.row);
      if (
        c >= this.drag!.hoverCol! &&
        c < this.drag!.hoverCol! + sz.w &&
        r >= this.drag!.hoverRow! &&
        r < this.drag!.hoverRow! + sz.h
      ) {
        cell.classList.add(ok ? 'ok' : 'bad');
      }
    });
  }

  private finishDrag(clientX: number, clientY: number): void {
    if (!this.drag || !this.state) return;
    const d = this.drag;
    this.moveGhost(clientX, clientY);
    d.ghostEl.remove();
    this.drag = null;

    if (d.hoverCol !== null && d.hoverRow !== null) {
      if (placeInGrid(this.state, d.itemId, d.hoverCol, d.hoverRow, d.rotated)) {
        this.selectedRot = d.rotated;
        this.cb.playSound('drop');
        this.cb.onChange();
      } else {
        this.cb.playSound('error');
      }
    } else if (d.fromGrid) {
      // Dropped outside grid -> take item out!
      removeFromGrid(this.state, d.itemId);
      this.cb.playSound('drop');
      this.cb.onChange();
    }
    this.render();
  }

  private cancelDrag(): void {
    if (this.drag) {
      this.drag.ghostEl.remove();
      this.drag = null;
    }
  }

  destroy(): void {
    this.cancelDrag();
    window.removeEventListener('keydown', this.keyHandler, true);
    this.overlay.remove();
    this.styleEl.remove();
  }
}
