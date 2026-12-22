import { buildCharacterSheet, buildUmbrellaTexture, CHAR_FRAME_H, CHAR_FRAME_W, FACING_ROW } from '../art/sprites';
import type { CharacterConfig, SettingsState } from '../types';
import { ensurePixelTheme } from './pixelTheme';

export interface HowToMoveCallbacks {
  getSettings: () => SettingsState;
  character: CharacterConfig;
  proceedLabel: string;
  forceTouchMode?: boolean;
  onFinish: () => void;
  onSkip: () => void;
}

type PageIndex = 0 | 1 | 2;

const PAGE_TITLES: Record<PageIndex, string> = {
  0: 'MOVE',
  1: 'ACTIONS',
  2: 'BACKPACK'
};

/**
 * Illustrated 3-page "How to Move" popup built with the shared pixel-art wooden frame,
 * cream paper panel, ribbon title banner, page dots, and tactile buttons.
 * Uses pictures (keycaps / joystick / touch buttons) beside small animated character canvases.
 */
export class HowToMoveOverlay {
  private backdrop: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private cb: HowToMoveCallbacks;
  private page: PageIndex = 0;
  private isTouch = false;
  private rafId: number | null = null;
  private startTs = 0;
  private lastAnimTick = 0;
  private keyHandler: (e: KeyboardEvent) => void;

  private charSheet: HTMLCanvasElement;
  private umbrellaImg: HTMLCanvasElement;

  // Dynamic elements updated by the mini animation loop
  private canvases: Array<{ canvas: HTMLCanvasElement; kind: string }> = [];
  private activeKeyEls: Record<string, HTMLElement[]> = {};
  private joyKnobEl: HTMLDivElement | null = null;
  private frameEl!: HTMLDivElement;
  private paperEl!: HTMLDivElement;
  private ribbonTextEl!: HTMLSpanElement;
  private bodyEl!: HTMLDivElement;
  private backBtn!: HTMLButtonElement;
  private nextBtn!: HTMLButtonElement;
  private skipBtn!: HTMLButtonElement;
  private dotsWrap!: HTMLDivElement;

  constructor(container: HTMLElement, cb: HowToMoveCallbacks) {
    ensurePixelTheme();
    this.cb = cb;

    const settings = cb.getSettings();
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    this.isTouch =
      cb.forceTouchMode === true ||
      settings.touchControlsMode === 'on' ||
      (settings.touchControlsMode === 'auto' && coarse);

    this.charSheet = buildCharacterSheet(cb.character.palette, true);
    this.umbrellaImg = buildUmbrellaTexture('#c95a44', '#f6ecd4');

    this.styleEl = document.createElement('style');
    this.styleEl.textContent = `
      .cq-guide-body {
        padding: 12px 16px 10px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        overflow-y: auto;
        min-height: 0;
      }
      .cq-page-anim {
        animation: cq-page-pop 0.18s ease-out both;
      }
      .cq-guide-sub {
        text-align: center;
        font-family: var(--pq-font-head);
        font-size: 13px;
        font-weight: 800;
        color: var(--pq-teal-dark);
        letter-spacing: 0.8px;
        text-transform: uppercase;
        margin: 0;
      }
      .cq-guide-stage-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 18px;
        background: var(--pq-cream-hi);
        border: 2.5px solid var(--pq-ink);
        border-radius: 6px;
        padding: 14px 16px;
        box-shadow: inset 0 -3px 0 var(--pq-cream-mid);
      }
      .cq-guide-dual {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }
      .cq-guide-tile {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        background: var(--pq-cream-hi);
        border: 2.5px solid var(--pq-ink);
        border-radius: 6px;
        padding: 10px 10px 9px;
        box-shadow: inset 0 -3px 0 var(--pq-cream-mid);
      }
      .cq-guide-tile-main {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 12px;
        width: 100%;
      }
      .cq-guide-canvas {
        width: 96px;
        height: 76px;
        image-rendering: pixelated;
        image-rendering: crisp-edges;
        background: #e6f0e9;
        border: 2.5px solid var(--pq-ink);
        border-radius: 5px;
        flex-shrink: 0;
        box-shadow: inset 0 -2px 0 rgba(0, 0, 0, 0.14);
      }
      .cq-guide-canvas.big {
        width: 128px;
        height: 96px;
      }
      .cq-guide-caption {
        font-family: var(--pq-font-body);
        font-size: 14px;
        font-weight: 700;
        color: var(--pq-ink);
        text-align: center;
        line-height: 1.25;
        margin: 0;
      }
      .cq-guide-cap-muted {
        font-size: 12px;
        font-weight: 600;
        color: var(--pq-ink-soft);
      }

      /* Keycap clusters */
      .cq-wasd {
        display: grid;
        grid-template-columns: repeat(3, 34px);
        gap: 5px;
        justify-items: center;
      }
      .cq-wasd-blank { width: 34px; height: 32px; }
      .cq-arrow-mini {
        display: flex;
        align-items: center;
        gap: 4px;
        margin-top: 8px;
        justify-content: center;
      }

      /* Touch joystick & buttons illustrations */
      .cq-demo-joy {
        width: 78px;
        height: 78px;
        border-radius: 50%;
        background: rgba(232, 215, 180, 0.9);
        border: 3px solid var(--pq-ink);
        box-shadow: inset 0 3px 6px rgba(0, 0, 0, 0.18), 0 3px 0 var(--pq-ink);
        position: relative;
        flex-shrink: 0;
      }
      .cq-demo-knob {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        background: var(--pq-teal);
        border: 3px solid var(--pq-ink);
        box-shadow: inset 0 2px 0 var(--pq-teal-light);
        position: absolute;
        left: 21px;
        top: 21px;
      }
      .cq-demo-tbtn {
        width: 56px;
        height: 56px;
        border-radius: 50%;
        background: var(--pq-cream);
        border: 3px solid var(--pq-ink);
        box-shadow: 0 4px 0 var(--pq-ink), inset 0 2px 0 #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: var(--pq-font-head);
        font-weight: 900;
        font-size: 11px;
        color: var(--pq-ink);
        flex-shrink: 0;
        transition: transform 0.1s ease, background-color 0.1s ease, box-shadow 0.1s ease;
      }
      .cq-demo-tbtn.teal {
        background: var(--pq-teal);
        color: var(--pq-cream-hi);
        box-shadow: 0 4px 0 var(--pq-ink), inset 0 2px 0 var(--pq-teal-light);
      }
      .cq-demo-tbtn.coral {
        background: var(--pq-coral);
        color: var(--pq-cream-hi);
        box-shadow: 0 4px 0 var(--pq-ink), inset 0 2px 0 var(--pq-coral-light);
      }
      .cq-demo-tbtn.pressed {
        transform: translateY(3px);
        box-shadow: 0 1px 0 var(--pq-ink);
        filter: brightness(1.12);
      }
      .cq-bag-pill-demo {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 6px 10px;
        background: var(--pq-cream);
        border: 2.5px solid var(--pq-ink);
        border-radius: 5px;
        box-shadow: 0 4px 0 var(--pq-ink), inset 0 2px 0 #ffffff;
        font-family: var(--pq-font-head);
        font-weight: 900;
        font-size: 12px;
        transition: transform 0.1s ease, box-shadow 0.1s ease, background-color 0.1s ease;
      }
      .cq-bag-pill-demo.pressed {
        transform: translateY(3px);
        background: #ffe08a;
        box-shadow: 0 1px 0 var(--pq-ink);
      }

      /* Footer bar */
      .cq-guide-foot {
        display: grid;
        grid-template-columns: 1fr auto 1fr;
        align-items: center;
        gap: 8px;
        padding: 9px 14px 10px;
        background: var(--pq-cream-mid);
        border-top: 3px solid var(--pq-ink);
      }
      .cq-guide-foot-left {
        display: flex;
        align-items: center;
        gap: 6px;
        justify-self: start;
      }
      .cq-guide-foot-right {
        display: flex;
        align-items: center;
        gap: 8px;
        justify-self: end;
      }

      /* Large Text mode — keep everything readable & unclipped! */
      .cq-dim-backdrop.large-text .cq-ribbon {
        font-size: 20px;
      }
      .cq-dim-backdrop.large-text .cq-guide-sub {
        font-size: 15px;
      }
      .cq-dim-backdrop.large-text .cq-guide-caption {
        font-size: 17px;
      }
      .cq-dim-backdrop.large-text .cq-guide-cap-muted {
        font-size: 14px;
      }
      .cq-dim-backdrop.large-text .cq-pbtn {
        font-size: 15px;
        padding: 9px 15px;
      }

      /* Compact phone landscape (e.g. 844x390) */
      @media (max-height: 450px) {
        .cq-dim-backdrop {
          padding: 18px 10px 8px;
        }
        .cq-wood-frame {
          padding: 7px;
          width: min(630px, 94vw);
          max-height: calc(100vh - 14px);
        }
        .cq-ribbon-wrap {
          margin: -18px auto 0;
        }
        .cq-ribbon {
          font-size: 15px;
          padding: 4px 18px 4px;
        }
        .cq-guide-body {
          padding: 8px 12px 7px;
          gap: 6px;
        }
        .cq-guide-stage-row {
          padding: 8px 12px;
          gap: 14px;
        }
        .cq-guide-tile {
          padding: 7px 8px 6px;
          gap: 5px;
        }
        .cq-guide-tile-main {
          gap: 8px;
        }
        .cq-guide-canvas {
          width: 78px;
          height: 62px;
        }
        .cq-guide-canvas.big {
          width: 108px;
          height: 80px;
        }
        .cq-guide-caption {
          font-size: 13px;
        }
        .cq-guide-cap-muted {
          font-size: 11px;
        }
        .cq-demo-joy {
          width: 66px;
          height: 66px;
        }
        .cq-demo-knob {
          width: 26px;
          height: 26px;
          left: 17px;
          top: 17px;
        }
        .cq-demo-tbtn {
          width: 48px;
          height: 48px;
          font-size: 10px;
        }
        .cq-guide-foot {
          padding: 6px 10px 7px;
        }
        .cq-pbtn {
          padding: 6px 11px;
          font-size: 12px;
        }
        /* Keep Large Text inside 390px height cleanly */
        .cq-dim-backdrop.large-text .cq-ribbon {
          font-size: 16px;
        }
        .cq-dim-backdrop.large-text .cq-guide-sub {
          font-size: 13px;
        }
        .cq-dim-backdrop.large-text .cq-guide-caption {
          font-size: 14px;
        }
        .cq-dim-backdrop.large-text .cq-guide-cap-muted {
          font-size: 12px;
        }
        .cq-dim-backdrop.large-text .cq-pbtn {
          font-size: 13px;
          padding: 6px 11px;
        }
      }
    `;
    document.head.appendChild(this.styleEl);

    this.backdrop = document.createElement('div');
    this.backdrop.className = 'cq-dim-backdrop';
    this.backdrop.setAttribute('role', 'dialog');
    this.backdrop.setAttribute('aria-modal', 'true');
    this.backdrop.setAttribute('aria-label', 'How to Move');

    this.frameEl = document.createElement('div');
    this.frameEl.className = 'cq-wood-frame';

    ['tl', 'tr', 'bl', 'br'].forEach((pos) => {
      const r = document.createElement('span');
      r.className = `cq-rivet ${pos}`;
      this.frameEl.appendChild(r);
    });

    const ribbonWrap = document.createElement('div');
    ribbonWrap.className = 'cq-ribbon-wrap';
    const ribbon = document.createElement('div');
    ribbon.className = 'cq-ribbon';
    this.ribbonTextEl = document.createElement('span');
    this.ribbonTextEl.textContent = 'HOW TO MOVE';
    ribbon.appendChild(this.ribbonTextEl);
    ribbonWrap.appendChild(ribbon);
    this.frameEl.appendChild(ribbonWrap);

    this.paperEl = document.createElement('div');
    this.paperEl.className = 'cq-paper';

    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'cq-guide-body';

    const foot = document.createElement('div');
    foot.className = 'cq-guide-foot';

    const left = document.createElement('div');
    left.className = 'cq-guide-foot-left';
    this.backBtn = document.createElement('button');
    this.backBtn.className = 'cq-pbtn';
    this.backBtn.textContent = '← Back';
    this.backBtn.onclick = () => this.goTo((this.page - 1) as PageIndex);
    left.appendChild(this.backBtn);

    this.dotsWrap = document.createElement('div');
    this.dotsWrap.className = 'cq-dots';
    this.dotsWrap.setAttribute('aria-label', 'Guide pages');

    const right = document.createElement('div');
    right.className = 'cq-guide-foot-right';
    this.skipBtn = document.createElement('button');
    this.skipBtn.className = 'cq-pbtn ghost';
    this.skipBtn.textContent = 'Skip';
    this.skipBtn.onclick = () => this.cb.onSkip();

    this.nextBtn = document.createElement('button');
    this.nextBtn.className = 'cq-pbtn teal';
    this.nextBtn.onclick = () => {
      if (this.page < 2) {
        this.goTo((this.page + 1) as PageIndex);
      } else {
        this.cb.onFinish();
      }
    };
    right.append(this.skipBtn, this.nextBtn);

    foot.append(left, this.dotsWrap, right);
    this.paperEl.append(this.bodyEl, foot);
    this.frameEl.appendChild(this.paperEl);
    this.backdrop.appendChild(this.frameEl);
    container.appendChild(this.backdrop);

    this.keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.cb.onSkip();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (this.page < 2) this.goTo((this.page + 1) as PageIndex);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (this.page > 0) this.goTo((this.page - 1) as PageIndex);
      }
    };
    window.addEventListener('keydown', this.keyHandler, true);

    this.render();
    this.startLoop();
  }

  private goTo(p: PageIndex): void {
    const clamped = Math.max(0, Math.min(2, p)) as PageIndex;
    if (clamped === this.page) return;
    this.page = clamped;
    this.render();
  }

  private regKey(name: string, el: HTMLElement | null): void {
    if (!el) return;
    if (!this.activeKeyEls[name]) this.activeKeyEls[name] = [];
    this.activeKeyEls[name].push(el);
  }

  private setPressed(name: string, on: boolean): void {
    const list = this.activeKeyEls[name];
    if (!list) return;
    for (const el of list) el.classList.toggle('pressed', on);
  }

  private render(): void {
    const settings = this.cb.getSettings();
    this.backdrop.classList.toggle('large-text', settings.largeText);
    this.backdrop.classList.toggle('reduced-motion', settings.reducedMotion);

    this.canvases = [];
    this.activeKeyEls = {};
    this.joyKnobEl = null;

    // Header sub-step title & ribbon
    this.ribbonTextEl.textContent = 'HOW TO MOVE';

    const pageWrap = document.createElement('div');
    pageWrap.className = 'cq-page-anim';
    pageWrap.style.display = 'flex';
    pageWrap.style.flexDirection = 'column';
    pageWrap.style.gap = '9px';

    const sub = document.createElement('p');
    sub.className = 'cq-guide-sub';
    sub.textContent = `${this.page + 1} / 3  ·  ${PAGE_TITLES[this.page]}`;
    pageWrap.appendChild(sub);

    if (this.page === 0) {
      // PAGE 1: MOVE
      const row = document.createElement('div');
      row.className = 'cq-guide-stage-row';

      const ctrlSide = document.createElement('div');
      ctrlSide.style.cssText = 'display:flex;flex-direction:column;align-items:center;';

      if (this.isTouch) {
        ctrlSide.innerHTML = `<div class="cq-demo-joy"><div class="cq-demo-knob" id="g-joy-knob"></div></div>`;
        this.joyKnobEl = ctrlSide.querySelector('#g-joy-knob') as HTMLDivElement;
      } else {
        ctrlSide.innerHTML = `
          <div class="cq-wasd">
            <span class="cq-wasd-blank"></span>
            <span class="cq-keycap-3d" data-k="W">W</span>
            <span class="cq-wasd-blank"></span>
            <span class="cq-keycap-3d" data-k="A">A</span>
            <span class="cq-keycap-3d" data-k="S">S</span>
            <span class="cq-keycap-3d" data-k="D">D</span>
          </div>
          <div class="cq-arrow-mini">
            <span class="cq-keycap-3d sm" data-k="A">←</span>
            <span class="cq-keycap-3d sm" data-k="S">↓</span>
            <span class="cq-keycap-3d sm" data-k="W">↑</span>
            <span class="cq-keycap-3d sm" data-k="D">→</span>
          </div>
        `;
        ctrlSide.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => {
          this.regKey(el.dataset.k!, el);
        });
      }

      const canvas = document.createElement('canvas');
      canvas.width = 112;
      canvas.height = 84;
      canvas.className = 'cq-guide-canvas big';
      this.canvases.push({ canvas, kind: 'move' });

      row.append(ctrlSide, canvas);
      pageWrap.appendChild(row);

      const cap = document.createElement('p');
      cap.className = 'cq-guide-caption';
      cap.innerHTML = this.isTouch
        ? `Drag the stick to walk <span class="cq-guide-cap-muted">· move anywhere</span>`
        : `WASD or Arrows to walk <span class="cq-guide-cap-muted">· lean left &amp; right on the bus</span>`;
      pageWrap.appendChild(cap);
    } else if (this.page === 1) {
      // PAGE 2: ACTIONS
      const dual = document.createElement('div');
      dual.className = 'cq-guide-dual';

      // Tile 1: Jump / Bell
      const tJump = document.createElement('div');
      tJump.className = 'cq-guide-tile';
      const jMain = document.createElement('div');
      jMain.className = 'cq-guide-tile-main';
      if (this.isTouch) {
        jMain.innerHTML = `<div class="cq-demo-tbtn coral" data-k="JUMP">JUMP</div>`;
      } else {
        jMain.innerHTML = `<span class="cq-keycap-3d wide" data-k="JUMP">SPACE</span>`;
      }
      this.regKey('JUMP', jMain.querySelector('[data-k="JUMP"]'));
      const jCanvas = document.createElement('canvas');
      jCanvas.width = 96;
      jCanvas.height = 76;
      jCanvas.className = 'cq-guide-canvas';
      this.canvases.push({ canvas: jCanvas, kind: 'jump' });
      jMain.appendChild(jCanvas);
      const jCap = document.createElement('p');
      jCap.className = 'cq-guide-caption';
      jCap.innerHTML = `Jump puddles<br/><span class="cq-guide-cap-muted">${this.isTouch ? 'Tap BELL on bus' : 'Also rings bus bell'}</span>`;
      tJump.append(jMain, jCap);

      // Tile 2: Use / Umbrella / Pole
      const tUse = document.createElement('div');
      tUse.className = 'cq-guide-tile';
      const uMain = document.createElement('div');
      uMain.className = 'cq-guide-tile-main';
      if (this.isTouch) {
        uMain.innerHTML = `<div class="cq-demo-tbtn teal" data-k="USE">USE</div>`;
      } else {
        uMain.innerHTML = `<span class="cq-keycap-3d" data-k="USE">E</span>`;
      }
      this.regKey('USE', uMain.querySelector('[data-k="USE"]'));
      const uCanvas = document.createElement('canvas');
      uCanvas.width = 96;
      uCanvas.height = 76;
      uCanvas.className = 'cq-guide-canvas';
      this.canvases.push({ canvas: uCanvas, kind: 'use' });
      uMain.appendChild(uCanvas);
      const uCap = document.createElement('p');
      uCap.className = 'cq-guide-caption';
      uCap.innerHTML = `Use &amp; interact<br/><span class="cq-guide-cap-muted">${this.isTouch ? 'Hold HOLD on bus' : 'Hold to grip poles'}</span>`;
      tUse.append(uMain, uCap);

      dual.append(tJump, tUse);
      pageWrap.appendChild(dual);
    } else {
      // PAGE 3: BACKPACK
      const dual = document.createElement('div');
      dual.className = 'cq-guide-dual';

      // Tile 1: Open Bag
      const tBag = document.createElement('div');
      tBag.className = 'cq-guide-tile';
      const bMain = document.createElement('div');
      bMain.className = 'cq-guide-tile-main';
      if (this.isTouch) {
        bMain.innerHTML = `<div class="cq-bag-pill-demo" data-k="BAG">${miniBagSvg()}<span>BAG</span></div>`;
      } else {
        bMain.innerHTML = `<span class="cq-keycap-3d" data-k="BAG">B</span>`;
      }
      this.regKey('BAG', bMain.querySelector('[data-k="BAG"]'));
      const bCanvas = document.createElement('canvas');
      bCanvas.width = 96;
      bCanvas.height = 76;
      bCanvas.className = 'cq-guide-canvas';
      this.canvases.push({ canvas: bCanvas, kind: 'bag' });
      bMain.appendChild(bCanvas);
      const bCap = document.createElement('p');
      bCap.className = 'cq-guide-caption';
      bCap.innerHTML = `Open backpack<br/><span class="cq-guide-cap-muted">${this.isTouch ? 'Drag items into grid' : 'Or click top-right bag'}</span>`;
      tBag.append(bMain, bCap);

      // Tile 2: Rotate & Pause
      const tRot = document.createElement('div');
      tRot.className = 'cq-guide-tile';
      const rMain = document.createElement('div');
      rMain.className = 'cq-guide-tile-main';
      if (this.isTouch) {
        rMain.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;"><div class="cq-bag-pill-demo" data-k="ROT" style="background:#2d7d7d;color:#fff9ea;">ROTATE</div><div class="cq-bag-pill-demo" style="padding:3px 8px;font-size:10px;">II PAUSE</div></div>`;
      } else {
        rMain.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:7px;"><span class="cq-keycap-3d" data-k="ROT">R</span><span class="cq-keycap-3d sm" style="min-width:44px;">P · II</span></div>`;
      }
      this.regKey('ROT', rMain.querySelector('[data-k="ROT"]'));
      const rCanvas = document.createElement('canvas');
      rCanvas.width = 96;
      rCanvas.height = 76;
      rCanvas.className = 'cq-guide-canvas';
      this.canvases.push({ canvas: rCanvas, kind: 'rotate' });
      rMain.appendChild(rCanvas);
      const rCap = document.createElement('p');
      rCap.className = 'cq-guide-caption';
      rCap.innerHTML = `Rotate items<br/><span class="cq-guide-cap-muted">${this.isTouch ? 'Tap II to pause anytime' : 'P or Esc pauses anytime'}</span>`;
      tRot.append(rMain, rCap);

      dual.append(tBag, tRot);
      pageWrap.appendChild(dual);
    }

    this.bodyEl.innerHTML = '';
    this.bodyEl.appendChild(pageWrap);

    // Render page dots
    this.dotsWrap.innerHTML = '';
    ([0, 1, 2] as PageIndex[]).forEach((idx) => {
      const dot = document.createElement('button');
      dot.className = `cq-dot ${idx === this.page ? 'active' : ''}`;
      dot.setAttribute('aria-label', `Page ${idx + 1}: ${PAGE_TITLES[idx]}`);
      dot.setAttribute('aria-current', idx === this.page ? 'step' : 'false');
      dot.onclick = () => this.goTo(idx);
      this.dotsWrap.appendChild(dot);
    });

    // Update footer buttons
    this.backBtn.disabled = this.page === 0;
    this.backBtn.style.visibility = this.page === 0 ? 'hidden' : 'visible';
    if (this.page < 2) {
      this.nextBtn.textContent = 'Next →';
      this.nextBtn.className = 'cq-pbtn teal';
      this.skipBtn.style.display = 'inline-flex';
    } else {
      this.nextBtn.textContent = "Let's go!";
      this.nextBtn.className = 'cq-pbtn primary';
      this.skipBtn.style.display = 'none';
    }

    // Draw initial static frame right away (also crisp when Reduced Motion is ON!)
    this.drawFrame(0);
  }

  private startLoop(): void {
    this.startTs = performance.now();
    this.lastAnimTick = 0;
    const tick = (now: number) => {
      if (this.cb.getSettings().reducedMotion) {
        this.drawFrame(0.35);
      } else if (now - this.lastAnimTick >= 48) {
        this.lastAnimTick = now;
        const elapsed = (now - this.startTs) / 1000;
        this.drawFrame(elapsed);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private drawChar(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    facing: 'sw' | 'se' | 'ne' | 'nw',
    col: number,
    scale = 2
  ): void {
    ctx.imageSmoothingEnabled = false;
    const row = FACING_ROW[facing];
    const dw = CHAR_FRAME_W * scale;
    const dh = CHAR_FRAME_H * scale;
    ctx.drawImage(
      this.charSheet,
      col * CHAR_FRAME_W,
      row * CHAR_FRAME_H,
      CHAR_FRAME_W,
      CHAR_FRAME_H,
      Math.round(dx - dw / 2),
      Math.round(dy - dh + 4 * scale),
      dw,
      dh
    );
  }

  private drawFrame(t: number): void {
    for (const item of this.canvases) {
      const ctx = item.canvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      const w = item.canvas.width;
      const h = item.canvas.height;

      if (item.kind === 'move') {
        // Cozy cobbled street mini-stage
        ctx.fillStyle = '#9ecbd4';
        ctx.fillRect(0, 0, w, 30);
        ctx.fillStyle = '#e8d7b4';
        ctx.fillRect(0, 26, w, 10);
        ctx.fillStyle = '#c9b38c';
        ctx.fillRect(0, 36, w, h - 36);
        for (let y = 40; y < h; y += 11) {
          const off = ((y / 11) & 1) * 10;
          ctx.fillStyle = '#d9c8a6';
          for (let x = -6 + off; x < w; x += 20) {
            ctx.fillRect(x, y, 16, 8);
          }
        }
        // Small shop edge stripe along top
        for (let x = 0; x < w; x += 14) {
          ctx.fillStyle = (x / 14) % 2 === 0 ? '#c95a44' : '#f6ecd4';
          ctx.fillRect(x, 18, 14, 8);
        }
        ctx.fillStyle = '#2b211a';
        ctx.fillRect(0, 26, w, 2);

        const cycle = (t * 0.85) % 4;
        const stepFrame = 1 + (Math.floor(t * 7) % 2);
        let cx = w / 2;
        let cy = 66;
        let facing: 'sw' | 'se' | 'ne' | 'nw' = 'se';
        const p = cycle - Math.floor(cycle);

        if (cycle < 1) {
          // Walk right (D)
          cx = 36 + p * 40;
          cy = 62;
          facing = 'se';
          this.setPressed('D', true);
          this.setPressed('A', false);
          this.setPressed('W', false);
          this.setPressed('S', false);
          if (this.joyKnobEl) {
            this.joyKnobEl.style.left = `${(this.isCompactJoy() ? 17 : 21) + 14}px`;
            this.joyKnobEl.style.top = `${this.isCompactJoy() ? 17 : 21}px`;
          }
        } else if (cycle < 2) {
          // Walk down-left (S)
          cx = 76 - p * 20;
          cy = 62 + p * 12;
          facing = 'sw';
          this.setPressed('D', false);
          this.setPressed('S', true);
          this.setPressed('A', false);
          this.setPressed('W', false);
          if (this.joyKnobEl) {
            this.joyKnobEl.style.left = `${this.isCompactJoy() ? 17 : 21}px`;
            this.joyKnobEl.style.top = `${(this.isCompactJoy() ? 17 : 21) + 13}px`;
          }
        } else if (cycle < 3) {
          // Walk left (A)
          cx = 56 - p * 24;
          cy = 74 - p * 6;
          facing = 'sw';
          this.setPressed('S', false);
          this.setPressed('A', true);
          this.setPressed('W', false);
          this.setPressed('D', false);
          if (this.joyKnobEl) {
            this.joyKnobEl.style.left = `${(this.isCompactJoy() ? 17 : 21) - 14}px`;
            this.joyKnobEl.style.top = `${this.isCompactJoy() ? 17 : 21}px`;
          }
        } else {
          // Walk up (W)
          cx = 32 + p * 4;
          cy = 68 - p * 6;
          facing = 'ne';
          this.setPressed('A', false);
          this.setPressed('W', true);
          this.setPressed('S', false);
          this.setPressed('D', false);
          if (this.joyKnobEl) {
            this.joyKnobEl.style.left = `${this.isCompactJoy() ? 17 : 21}px`;
            this.joyKnobEl.style.top = `${(this.isCompactJoy() ? 17 : 21) - 13}px`;
          }
        }

        // Soft shadow
        ctx.fillStyle = 'rgba(30,22,18,0.28)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 1, 13, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        this.drawChar(ctx, cx, cy, facing, stepFrame, 1.5);
      } else if (item.kind === 'jump') {
        ctx.fillStyle = '#c9e0e5';
        ctx.fillRect(0, 0, w, 34);
        ctx.fillStyle = '#c9b38c';
        ctx.fillRect(0, 34, w, h - 34);
        ctx.fillStyle = '#2b211a';
        ctx.fillRect(0, 33, w, 2);

        // Glossy puddle in center
        ctx.fillStyle = '#4c758a';
        ctx.beginPath();
        ctx.ellipse(w / 2, 60, 22, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#9ecbd4';
        ctx.beginPath();
        ctx.ellipse(w / 2 - 2, 59, 15, 4, 0, 0, Math.PI * 2);
        ctx.fill();

        const phase = (t * 0.9) % 1;
        const hopping = phase > 0.2 && phase < 0.8;
        const hopNorm = hopping ? Math.sin(((phase - 0.2) / 0.6) * Math.PI) : 0;
        const pxX = 16 + phase * 64;
        const z = hopNorm * 26;
        this.setPressed('JUMP', phase > 0.16 && phase < 0.42);

        ctx.fillStyle = 'rgba(30,22,18,0.26)';
        ctx.beginPath();
        ctx.ellipse(pxX, 60, 10 - hopNorm * 3, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        this.drawChar(ctx, pxX, 60 - z, 'se', hopping ? 3 : 1 + (Math.floor(t * 6) % 2), 1.35);
      } else if (item.kind === 'use') {
        // Gentle rainy shelter backdrop
        ctx.fillStyle = '#7c96a3';
        ctx.fillRect(0, 0, w, 34);
        ctx.fillStyle = '#c5b28f';
        ctx.fillRect(0, 34, w, h - 34);
        // Tiny rain streaks
        ctx.fillStyle = 'rgba(232,246,250,0.65)';
        for (let i = 0; i < 8; i++) {
          const rx = ((i * 19 + t * 26) % w);
          const ry = ((i * 23 + t * 65) % 48);
          ctx.fillRect(Math.round(rx), Math.round(ry), 1, 6);
        }
        const openUmbrella = Math.floor(t * 0.75) % 2 === 1;
        this.setPressed('USE', openUmbrella);

        ctx.fillStyle = 'rgba(30,22,18,0.26)';
        ctx.beginPath();
        ctx.ellipse(w / 2, 66, 12, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        this.drawChar(ctx, w / 2, 66, 'se', 0, 1.4);
        if (openUmbrella) {
          ctx.drawImage(this.umbrellaImg, Math.round(w / 2 - 22), 8, 44, 36);
        }
        // Subtle "!" pop sparkle when active
        if (openUmbrella) {
          ctx.fillStyle = '#ffe08a';
          ctx.fillRect(w / 2 + 22, 18, 4, 4);
          ctx.fillRect(w / 2 - 26, 22, 3, 3);
        }
      } else if (item.kind === 'bag') {
        ctx.fillStyle = '#f2e4c4';
        ctx.fillRect(0, 0, w, h);
        // Draw mini 4x4 leather backpack grid
        const gs = 11;
        const gx = 26;
        const gy = 18;
        ctx.fillStyle = '#6c4a32';
        ctx.fillRect(gx - 3, gy - 3, gs * 4 + 6, gs * 4 + 6);
        ctx.strokeStyle = '#2b211a';
        ctx.lineWidth = 2;
        ctx.strokeRect(gx - 3, gy - 3, gs * 4 + 6, gs * 4 + 6);
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 4; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(246,236,212,0.16)' : 'rgba(246,236,212,0.08)';
            ctx.fillRect(gx + c * gs, gy + r * gs, gs - 1, gs - 1);
          }
        }
        // Item sliding in!
        const p = (t * 0.75) % 1;
        this.setPressed('BAG', p < 0.35);
        const ix = p < 0.5 ? 4 + (p / 0.5) * (gx + gs - 4) : gx + gs;
        const iy = gy;
        ctx.fillStyle = '#c95a44';
        ctx.fillRect(Math.round(ix), iy, gs * 2 - 2, gs * 2 - 2);
        ctx.strokeStyle = '#2b211a';
        ctx.strokeRect(Math.round(ix), iy, gs * 2 - 2, gs * 2 - 2);
        // Little ID card dot
        ctx.fillStyle = '#2d7d7d';
        ctx.fillRect(gx, gy + gs * 2, gs - 2, gs - 2);
      } else if (item.kind === 'rotate') {
        ctx.fillStyle = '#f2e4c4';
        ctx.fillRect(0, 0, w, h);
        const gs = 11;
        const gx = 26;
        const gy = 18;
        ctx.fillStyle = '#6c4a32';
        ctx.fillRect(gx - 3, gy - 3, gs * 4 + 6, gs * 4 + 6);
        ctx.strokeStyle = '#2b211a';
        ctx.lineWidth = 2;
        ctx.strokeRect(gx - 3, gy - 3, gs * 4 + 6, gs * 4 + 6);
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 4; c++) {
            ctx.fillStyle = 'rgba(246,236,212,0.14)';
            ctx.fillRect(gx + c * gs, gy + r * gs, gs - 1, gs - 1);
          }
        }
        const rot = Math.floor(t * 0.85) % 2 === 1;
        this.setPressed('ROT', rot);
        const iw = rot ? gs * 3 - 2 : gs - 2;
        const ih = rot ? gs - 2 : gs * 3 - 2;
        const ix = rot ? gx + 4 : gx + 16;
        const iy = rot ? gy + 16 : gy + 4;
        ctx.fillStyle = '#2d7d7d';
        ctx.fillRect(ix, iy, iw, ih);
        ctx.strokeStyle = '#f0c563';
        ctx.lineWidth = 2;
        ctx.strokeRect(ix, iy, iw, ih);
        // Small brass spin arrow corner badge
        ctx.fillStyle = '#2b211a';
        ctx.font = 'bold 12px monospace';
        ctx.fillText('↻', 76, 16);
      }
    }
  }

  private isCompactJoy(): boolean {
    return window.innerHeight <= 450;
  }

  destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.keyHandler, true);
    this.backdrop.remove();
    this.styleEl.remove();
  }
}

function miniBagSvg(): string {
  return `<svg width="16" height="16" viewBox="0 0 16 16" style="image-rendering:pixelated;">
    <rect x="6" y="2" width="4" height="2" fill="#2b211a"/>
    <rect x="3" y="4" width="10" height="10" fill="#2b211a"/>
    <rect x="4" y="5" width="8" height="8" fill="#c95a44"/>
    <rect x="4" y="5" width="8" height="3" fill="#e57b63"/>
    <rect x="6" y="8" width="4" height="3" fill="#e6d3ad"/>
  </svg>`;
}
