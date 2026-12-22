import { getBackpackSlots, getBackpackWeight } from '../state';
import type { BusScheduleEntry, RunState, SettingsState } from '../types';

export interface OnBusHudState {
  balance: number; // -1..+1
  showBalanceMeter: boolean;
  warningLabel: string | null;
  warningType: 'brake' | 'turn_left' | 'turn_right' | 'pothole' | null;
  warningIsActive: boolean;
  warningProgress: number; // 0..1
  warningDirection: number; // -1 left, +1 right, 0 pothole
  isHolding: boolean;
  isHoldingPole: boolean;
  isSeated: boolean;
  actLabel: string; // 'SIT' | 'STAND' | 'PAY $12' | ''
  showStopNames: boolean;
  nextStopLabel: string;
  bellRequested: boolean;
}

export interface HudSnapshot {
  sheltered: boolean;
  timetableVisible: boolean;
  stageFinished: boolean;
  activeBus: BusScheduleEntry | null;
  nextBusInSec: number | null;
  puddlesHit: number;
  stageLabel?: string;
  canWalkOption?: boolean;
  onBus?: OnBusHudState;
}

export interface HudCallbacks {
  icons: Record<string, HTMLCanvasElement>;
  getSettings: () => SettingsState;
  onSettingsChange: (patch: Partial<SettingsState>) => void;
  onPauseToggle: () => void;
  onTouchMove: (x: number, y: number) => void;
  onTouchJump: () => void;
  onTouchUse: () => void;
  onTouchHold?: (down: boolean) => void;
  onTouchBell?: () => void;
  onToggleUmbrella: () => void;
  onCloseTimetable: () => void;
  onOpenBackpack?: () => void;
  onWalkFromStop?: () => void;
  onContinue?: () => void;
  onMainMenu?: () => void;
  onRestart: (opts: {
    newSeed: boolean;
    code?: string;
    difficulty?: string;
    weather?: string;
    destination?: string;
  }) => void;
}

function iconDataUrl(canvas?: HTMLCanvasElement): string {
  return canvas ? canvas.toDataURL() : '';
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export class HudOverlay {
  private root: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private cb: HudCallbacks;

  private topLeftEl: HTMLDivElement;
  private topRightEl: HTMLDivElement;
  private toastEl: HTMLDivElement;
  private bagPanelEl: HTMLDivElement;
  private settingsPanelEl: HTMLDivElement;
  private timetableEl: HTMLDivElement;
  private pauseEl: HTMLDivElement;
  private resultEl: HTMLDivElement;
  private controlsEl: HTMLDivElement;
  private joystickBase: HTMLDivElement;
  private joystickKnob: HTMLDivElement;
  private busWarnEl: HTMLDivElement;
  private busBalanceEl: HTMLDivElement;
  private keyStripEl: HTMLDivElement;
  private jumpBtnEl!: HTMLButtonElement;
  private useBtnEl!: HTMLButtonElement;
  private holdBtnEl!: HTMLButtonElement;
  private bellBtnEl!: HTMLButtonElement;
  private lastStageMode = '';

  private lastResultVisible = false;
  private lastTimetableVisible = false;
  private bagOpen = false;
  private settingsOpen = false;
  private lastTopRightKey = '';
  private lastWalkBtnVisible = false;
  private bagBtnEl!: HTMLButtonElement;
  private diffTagEl!: HTMLDivElement;
  private walkBtnEl!: HTMLButtonElement;
  private soundBtnEl!: HTMLButtonElement;
  private gearBtnEl!: HTMLButtonElement;
  private pauseBtnEl!: HTMLButtonElement;
  private lastState: RunState | null = null;
  private lastBagHtml = '';
  private lastSettingsHtml = '';
  private lastTimetableHtml = '';
  private lastPauseVisible = false;
  private joyActive = false;
  private joyPointerId: number | null = null;
  private iconUrls: Record<string, string> = {};

  constructor(container: HTMLElement, cb: HudCallbacks) {
    this.cb = cb;
    for (const [k, v] of Object.entries(cb.icons)) {
      this.iconUrls[k] = iconDataUrl(v);
    }

    this.styleEl = document.createElement('style');
    this.styleEl.textContent = `
      .cq-hud {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 20;
        font-family: "Courier New", Courier, monospace;
        color: #2b211a;
        --fs: 12px;
        --fs-sm: 10px;
      }
      .cq-hud.large-text {
        --fs: 15px;
        --fs-sm: 12px;
      }
      .cq-panel {
        background: #f6ecd4;
        border: 3px solid #2b211a;
        box-shadow: 0 3px 0 #2b211a, inset 0 2px 0 #fff9ea, inset 0 -2px 0 #d9c499;
        border-radius: 4px;
        pointer-events: auto;
      }
      .cq-top-left {
        position: fixed;
        top: 10px;
        left: 10px;
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
      }
      .cq-top-right {
        position: fixed;
        top: 10px;
        right: 10px;
        display: flex;
        gap: 6px;
        align-items: center;
      }
      .cq-stat {
        display: flex;
        align-items: center;
        gap: 5px;
        padding: 4px 8px;
        font-size: var(--fs);
        font-weight: bold;
        line-height: 1;
      }
      .cq-stat img, .cq-btn img {
        width: 18px;
        height: 18px;
        image-rendering: pixelated;
      }
      .cq-bar {
        width: 42px;
        height: 8px;
        background: #433329;
        border: 1px solid #2b211a;
        overflow: hidden;
      }
      .cq-bar-fill {
        height: 100%;
        transition: width 0.15s linear;
      }
      .cq-btn {
        background: #f6ecd4;
        border: 3px solid #2b211a;
        box-shadow: 0 2px 0 #2b211a, inset 0 2px 0 #fff9ea;
        border-radius: 4px;
        padding: 5px 8px;
        font-family: inherit;
        font-size: var(--fs-sm);
        font-weight: bold;
        color: #2b211a;
        cursor: pointer;
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .cq-btn:hover { background: #fff6e0; }
      .cq-btn:active { transform: translateY(2px); box-shadow: 0 0 0 #2b211a; }
      .cq-btn.teal {
        background: #2d7d7d;
        color: #f6ecd4;
        box-shadow: 0 2px 0 #2b211a, inset 0 2px 0 #4aa19e;
      }
      .cq-btn.teal:hover { background: #368f8f; }
      .cq-toast {
        position: fixed;
        top: 56px;
        left: 50%;
        transform: translateX(-50%);
        padding: 6px 14px;
        font-size: var(--fs);
        font-weight: bold;
        opacity: 0;
        transition: opacity 0.18s ease;
        pointer-events: none;
        white-space: nowrap;
        max-width: 90vw;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .cq-toast.visible { opacity: 1; }
      .cq-toast.good { background: #dff2dd; border-color: #2e5932; color: #1e3b20; }
      .cq-toast.warn { background: #fce8d2; border-color: #8c4128; color: #5c2614; }
      .cq-popover {
        position: fixed;
        top: 52px;
        right: 10px;
        width: 248px;
        padding: 10px;
        font-size: var(--fs-sm);
        display: none;
        z-index: 35;
      }
      .cq-popover.open { display: block; }
      .cq-popover h3 {
        margin: 0 0 6px 0;
        font-size: var(--fs);
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 2px solid #d4be92;
        padding-bottom: 4px;
      }
      .cq-item-row {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 4px 0;
        border-bottom: 1px dashed #d4be92;
      }
      .cq-item-row img { width: 18px; height: 18px; image-rendering: pixelated; }
      .cq-timetable {
        position: fixed;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        width: min(320px, 90vw);
        padding: 12px 14px;
        display: none;
        font-size: var(--fs);
      }
      .cq-timetable.open { display: block; }
      .cq-timetable-head {
        background: #2d7d7d;
        color: #f6ecd4;
        padding: 5px 8px;
        margin: -12px -14px 10px -14px;
        border-bottom: 3px solid #2b211a;
        font-weight: bold;
        display: flex;
        justify-content: space-between;
      }
      .cq-modal {
        position: fixed;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        width: min(400px, 92vw);
        max-height: 86vh;
        overflow-y: auto;
        padding: 14px 16px;
        display: none;
      }
      .cq-modal.open { display: block; }
      .cq-timeline-list {
        margin: 8px 0;
        padding: 0;
        list-style: none;
        font-size: var(--fs-sm);
      }
      .cq-timeline-list li {
        padding: 4px 6px;
        margin-bottom: 4px;
        background: #fff9ea;
        border-left: 4px solid #2d7d7d;
      }
      .cq-timeline-list li.delay { border-left-color: #d99b26; }
      .cq-timeline-list li.damage { border-left-color: #c95a44; }
      .cq-timeline-list li.good { border-left-color: #4c8c53; }
      .cq-controls {
        position: fixed;
        inset: auto 0 12px 0;
        padding: 0 14px;
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        pointer-events: none;
      }
      .cq-controls.hidden { display: none; }
      .cq-joy-base {
        width: 88px;
        height: 88px;
        border-radius: 50%;
        background: rgba(246, 236, 212, 0.58);
        border: 3px solid #2b211a;
        position: relative;
        pointer-events: auto;
        touch-action: none;
      }
      .cq-joy-knob {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: #2d7d7d;
        border: 3px solid #2b211a;
        position: absolute;
        left: 23px;
        top: 23px;
        pointer-events: none;
      }
      .cq-action-cluster {
        display: flex;
        gap: 10px;
        pointer-events: auto;
      }
      .cq-round-btn {
        width: 58px;
        height: 58px;
        border-radius: 50%;
        background: #f6ecd4;
        border: 3px solid #2b211a;
        box-shadow: 0 3px 0 #2b211a;
        font-family: inherit;
        font-weight: bold;
        font-size: 11px;
        color: #2b211a;
        cursor: pointer;
        touch-action: manipulation;
      }
      .cq-round-btn.teal {
        background: #2d7d7d;
        color: #f6ecd4;
      }
      .cq-round-btn:active { transform: translateY(2px); box-shadow: 0 1px 0 #2b211a; }
      .cq-round-btn.gold {
        background: #f0c563;
        color: #2b211a;
      }
      .cq-round-btn.coral {
        background: #c95a44;
        color: #f6ecd4;
      }
      .cq-round-btn.holding {
        background: #ffe08a;
        transform: translateY(2px);
        box-shadow: 0 1px 0 #2b211a;
      }
      .cq-bus-warn {
        position: fixed;
        top: 52px;
        left: 50%;
        transform: translateX(-50%);
        min-width: 196px;
        padding: 5px 12px;
        text-align: center;
        font-size: var(--fs);
        font-weight: bold;
        background: #fce8d2;
        border: 3px solid #963f2e;
        color: #5c2614;
        display: none;
        pointer-events: none;
      }
      .cq-bus-warn.active {
        background: #c95a44;
        border-color: #2b211a;
        color: #fff9ea;
      }
      .cq-bus-warn.open { display: block; }
      .cq-warn-bar {
        width: 100%;
        height: 5px;
        background: rgba(43, 33, 26, 0.28);
        margin-top: 3px;
        overflow: hidden;
      }
      .cq-warn-bar-fill {
        height: 100%;
        background: #d99b26;
      }
      .cq-bus-balance {
        position: fixed;
        bottom: 34px;
        left: 50%;
        transform: translateX(-50%);
        width: min(230px, 52vw);
        padding: 6px 10px;
        display: none;
        pointer-events: none;
        text-align: center;
      }
      .cq-bus-balance.open { display: block; }
      .cq-bal-track {
        position: relative;
        width: 100%;
        height: 12px;
        background: linear-gradient(90deg, #c95a44 0%, #f0c563 22%, #6ca86e 38%, #6ca86e 62%, #f0c563 78%, #c95a44 100%);
        border: 2px solid #2b211a;
        margin-top: 3px;
      }
      .cq-bal-needle {
        position: absolute;
        top: -3px;
        width: 6px;
        height: 14px;
        background: #fff9ea;
        border: 2px solid #2b211a;
        transform: translateX(-50%);
      }
      @media (pointer: coarse) {
        .cq-bus-balance { bottom: 16px; }
        .cq-round-btn { width: 52px; height: 52px; font-size: 10px; }
        .cq-joy-base { width: 78px; height: 78px; }
        .cq-joy-knob { width: 32px; height: 32px; left: 20px; top: 20px; }
      }
      .cq-keycap {
        display: inline-block;
        padding: 1px 4px;
        background: #fff9ea;
        border: 1px solid #2b211a;
        border-radius: 2px;
        font-size: 9px;
      }
      .cq-row-ctrl {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 4px 0;
        border-bottom: 1px dashed #d4be92;
      }
      .cq-hint-strip {
        position: fixed;
        bottom: 8px;
        left: 50%;
        transform: translateX(-50%);
        padding: 3px 10px;
        font-size: 10px;
        background: rgba(246, 236, 212, 0.88);
        border: 2px solid #2b211a;
        border-radius: 3px;
        pointer-events: none;
        white-space: nowrap;
      }
      @media (pointer: coarse) {
        .cq-hint-strip { display: none; }
      }
    `;
    document.head.appendChild(this.styleEl);

    this.root = document.createElement('div');
    this.root.className = 'cq-hud';

    this.topLeftEl = document.createElement('div');
    this.topLeftEl.className = 'cq-top-left';

    this.topRightEl = document.createElement('div');
    this.topRightEl.className = 'cq-top-right';

    this.diffTagEl = document.createElement('div');
    this.diffTagEl.className = 'cq-panel cq-stat';

    this.walkBtnEl = document.createElement('button');
    this.walkBtnEl.className = 'cq-btn';
    this.walkBtnEl.style.background = '#fce8d2';
    this.walkBtnEl.style.borderColor = '#8c4128';
    this.walkBtnEl.textContent = 'WALK (-40s)';
    this.walkBtnEl.style.display = 'none';
    this.walkBtnEl.addEventListener('click', () => this.cb.onWalkFromStop?.());

    this.bagBtnEl = document.createElement('button');
    this.bagBtnEl.className = 'cq-btn';
    this.bagBtnEl.addEventListener('click', () => {
      if (this.cb.onOpenBackpack) {
        this.cb.onOpenBackpack();
        return;
      }
      this.bagOpen = !this.bagOpen;
      if (this.bagOpen) this.settingsOpen = false;
      if (this.lastState) this.renderPopovers(this.lastState);
    });

    this.soundBtnEl = document.createElement('button');
    this.soundBtnEl.className = 'cq-btn';
    this.soundBtnEl.title = 'Toggle sound';
    this.soundBtnEl.addEventListener('click', () => {
      const s = this.cb.getSettings();
      this.cb.onSettingsChange({ soundEnabled: !s.soundEnabled });
    });

    this.gearBtnEl = document.createElement('button');
    this.gearBtnEl.className = 'cq-btn';
    this.gearBtnEl.textContent = 'OPT';
    this.gearBtnEl.addEventListener('click', () => {
      this.settingsOpen = !this.settingsOpen;
      if (this.settingsOpen) this.bagOpen = false;
      if (this.lastState) this.renderPopovers(this.lastState);
    });

    this.pauseBtnEl = document.createElement('button');
    this.pauseBtnEl.className = 'cq-btn teal';
    this.pauseBtnEl.addEventListener('click', () => this.cb.onPauseToggle());

    this.topRightEl.append(
      this.diffTagEl,
      this.walkBtnEl,
      this.bagBtnEl,
      this.soundBtnEl,
      this.gearBtnEl,
      this.pauseBtnEl
    );

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'cq-panel cq-toast';

    this.bagPanelEl = document.createElement('div');
    this.bagPanelEl.className = 'cq-panel cq-popover';

    this.settingsPanelEl = document.createElement('div');
    this.settingsPanelEl.className = 'cq-panel cq-popover';

    this.timetableEl = document.createElement('div');
    this.timetableEl.className = 'cq-panel cq-timetable';

    this.pauseEl = document.createElement('div');
    this.pauseEl.className = 'cq-panel cq-modal';

    this.resultEl = document.createElement('div');
    this.resultEl.className = 'cq-panel cq-modal';

    this.controlsEl = document.createElement('div');
    this.controlsEl.className = 'cq-controls';

    this.joystickBase = document.createElement('div');
    this.joystickBase.className = 'cq-joy-base';
    this.joystickKnob = document.createElement('div');
    this.joystickKnob.className = 'cq-joy-knob';
    this.joystickBase.appendChild(this.joystickKnob);

    const actions = document.createElement('div');
    actions.className = 'cq-action-cluster';
    this.jumpBtnEl = document.createElement('button');
    this.jumpBtnEl.className = 'cq-round-btn';
    this.jumpBtnEl.textContent = 'JUMP';
    this.jumpBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onTouchJump();
    });
    this.useBtnEl = document.createElement('button');
    this.useBtnEl.className = 'cq-round-btn teal';
    this.useBtnEl.textContent = 'USE';
    this.useBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onTouchUse();
    });
    this.holdBtnEl = document.createElement('button');
    this.holdBtnEl.className = 'cq-round-btn gold';
    this.holdBtnEl.textContent = 'HOLD';
    this.holdBtnEl.style.display = 'none';
    const releaseHold = () => {
      this.holdBtnEl.classList.remove('holding');
      this.cb.onTouchHold?.(false);
    };
    this.holdBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.holdBtnEl.classList.add('holding');
      this.holdBtnEl.setPointerCapture?.(e.pointerId);
      this.cb.onTouchHold?.(true);
    });
    this.holdBtnEl.addEventListener('pointerup', releaseHold);
    this.holdBtnEl.addEventListener('pointercancel', releaseHold);

    this.bellBtnEl = document.createElement('button');
    this.bellBtnEl.className = 'cq-round-btn coral';
    this.bellBtnEl.textContent = 'BELL';
    this.bellBtnEl.style.display = 'none';
    this.bellBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onTouchBell?.();
    });

    actions.appendChild(this.holdBtnEl);
    actions.appendChild(this.jumpBtnEl);
    actions.appendChild(this.useBtnEl);
    actions.appendChild(this.bellBtnEl);

    this.controlsEl.appendChild(this.joystickBase);
    this.controlsEl.appendChild(actions);

    this.busWarnEl = document.createElement('div');
    this.busWarnEl.className = 'cq-panel cq-bus-warn';

    this.busBalanceEl = document.createElement('div');
    this.busBalanceEl.className = 'cq-panel cq-bus-balance';

    this.keyStripEl = document.createElement('div');
    this.keyStripEl.className = 'cq-hint-strip';
    this.keyStripEl.innerHTML =
      '<span class="cq-keycap">WASD</span> Move &nbsp; <span class="cq-keycap">SPACE</span> Jump &nbsp; <span class="cq-keycap">E</span> Use / Umbrella / Timetable &nbsp; <span class="cq-keycap">P</span> Pause';

    this.bindJoystick();

    this.root.append(
      this.topLeftEl,
      this.topRightEl,
      this.toastEl,
      this.busWarnEl,
      this.busBalanceEl,
      this.bagPanelEl,
      this.settingsPanelEl,
      this.timetableEl,
      this.pauseEl,
      this.resultEl,
      this.controlsEl,
      this.keyStripEl
    );
    container.appendChild(this.root);
  }

  private bindJoystick(): void {
    const updateJoy = (clientX: number, clientY: number) => {
      const rect = this.joystickBase.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width / 2 - 14;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      this.joystickKnob.style.left = `${23 + dx}px`;
      this.joystickKnob.style.top = `${23 + dy}px`;
      this.cb.onTouchMove(dx / maxR, dy / maxR);
    };

    this.joystickBase.addEventListener('pointerdown', (e) => {
      this.joyActive = true;
      this.joyPointerId = e.pointerId;
      this.joystickBase.setPointerCapture(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    this.joystickBase.addEventListener('pointermove', (e) => {
      if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
      updateJoy(e.clientX, e.clientY);
    });
    const endJoy = () => {
      this.joyActive = false;
      this.joyPointerId = null;
      this.joystickKnob.style.left = '23px';
      this.joystickKnob.style.top = '23px';
      this.cb.onTouchMove(0, 0);
    };
    this.joystickBase.addEventListener('pointerup', endJoy);
    this.joystickBase.addEventListener('pointercancel', endJoy);
  }

  sync(state: RunState, snap: HudSnapshot): void {
    this.lastState = state;
    const settings = this.cb.getSettings();
    this.root.classList.toggle('large-text', settings.largeText);

    // Determine whether touch controls should show
    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    const showControls =
      settings.touchControlsMode === 'on' || (settings.touchControlsMode === 'auto' && isCoarse);
    this.controlsEl.classList.toggle('hidden', !showControls || snap.stageFinished);

    // Top-left resource HUD (Time, Energy, Money, Bag Condition)
    const energyPct = Math.max(0, Math.min(100, Math.round(state.energy)));
    const bagPct = Math.max(0, Math.min(100, Math.round(state.bagCondition)));
    const lowTime = state.timeRemainingSec < 25;

    const abilityShort: Record<string, string> = {
      quick_step: '+12% AGILE',
      weather_sense: 'RAIN -30%',
      light_pack: 'LIGHT BAG',
      discount_pass: '-20% FARE'
    };
    const isHomeStage = snap.stageLabel === 'HOME';
    const abPill = isHomeStage ? '' : (abilityShort[state.scenario.character.abilityId] ?? '');

    this.topLeftEl.innerHTML = `
      <div class="cq-panel cq-stat" style="${lowTime ? 'color:#963f2e;border-color:#963f2e;' : ''}">
        <img src="${this.iconUrls.clock}" alt="" />
        <span>${formatClock(state.timeRemainingSec)}</span>
      </div>
      <div class="cq-panel cq-stat" title="Energy">
        <img src="${this.iconUrls.energy}" alt="" />
        <div class="cq-bar"><div class="cq-bar-fill" style="width:${energyPct}%;background:${energyPct > 40 ? '#d99b26' : '#c95a44'};"></div></div>
      </div>
      <div class="cq-panel cq-stat" title="Money">
        <img src="${this.iconUrls.coin}" alt="" />
        <span>$${state.backpack.includes('wallet') ? Math.round(state.money) : 0}</span>
      </div>
      <div class="cq-panel cq-stat" title="Bag Condition">
        <img src="${this.iconUrls.bag}" alt="" />
        <div class="cq-bar"><div class="cq-bar-fill" style="width:${bagPct}%;background:${bagPct > 45 ? '#4c8c53' : '#c95a44'};"></div></div>
      </div>
      ${
        abPill
          ? `<div class="cq-panel cq-stat" title="${state.scenario.character.name}: ${state.scenario.character.abilityLabel}" style="background:#e6f0f0;color:#1e5858;font-size:var(--fs-sm);">${abPill}</div>`
          : ''
      }
      ${
        !isHomeStage && snap.sheltered
          ? `<div class="cq-panel cq-stat" style="background:#dff2dd;color:#1e4a22;">COVER</div>`
          : !isHomeStage && state.umbrellaOpen
            ? `<div class="cq-panel cq-stat" style="background:#fce8d2;color:#7a3824;">UMBRELLA</div>`
            : ''
      }
    `;

    // Top-right controls updated IN PLACE so clicks never drop during 10Hz ticks!
    const isOnBus = snap.stageLabel === 'ON BUS' && Boolean(snap.onBus);
    const isEvent = snap.stageLabel === 'EVENT';
    const diffLabel =
      isHomeStage
        ? `L1 · HOME · ${state.scenario.difficulty.label.toUpperCase()}`
        : snap.stageLabel === 'ARRIVAL'
          ? `L5 · ${state.scenario.destination.shortName}`
          : isEvent
            ? `L4 · ${state.scenario.roadSituationLabel.toUpperCase()}`
            : isOnBus && snap.onBus
              ? `L3 · BUS ${state.scenario.targetRoute}${snap.onBus.showStopNames ? ` · ${snap.onBus.nextStopLabel}` : ''}`
              : `L2 · ${state.scenario.difficulty.label.toUpperCase()} · ${state.scenario.weather.label}`;

    // Swap touch buttons & key strip cleanly per stage
    const stageMode = isOnBus ? 'on_bus' : isHomeStage ? 'home' : 'default';
    if (stageMode !== this.lastStageMode) {
      this.lastStageMode = stageMode;
      if (isOnBus) {
        this.jumpBtnEl.style.display = 'none';
        this.holdBtnEl.style.display = 'inline-flex';
        this.holdBtnEl.style.alignItems = 'center';
        this.holdBtnEl.style.justifyContent = 'center';
        this.bellBtnEl.style.display = 'inline-flex';
        this.bellBtnEl.style.alignItems = 'center';
        this.bellBtnEl.style.justifyContent = 'center';
        this.keyStripEl.innerHTML =
          '<span class="cq-keycap">WASD</span> Move / Lean &nbsp; <span class="cq-keycap">E</span> Hold Pole / Sit / Pay &nbsp; <span class="cq-keycap">SPACE</span> Ring Bell &nbsp; <span class="cq-keycap">P</span> Pause';
      } else if (isHomeStage) {
        this.jumpBtnEl.style.display = 'inline-flex';
        this.jumpBtnEl.style.alignItems = 'center';
        this.jumpBtnEl.style.justifyContent = 'center';
        this.holdBtnEl.style.display = 'none';
        this.bellBtnEl.style.display = 'none';
        this.useBtnEl.textContent = 'USE';
        this.keyStripEl.innerHTML =
          '<span class="cq-keycap">WASD</span> Move &nbsp; <span class="cq-keycap">SPACE</span> Jump &nbsp; <span class="cq-keycap">E</span> Search / Leave &nbsp; <span class="cq-keycap">B</span> Bag &nbsp; <span class="cq-keycap">P</span> Pause';
      } else {
        this.jumpBtnEl.style.display = 'inline-flex';
        this.jumpBtnEl.style.alignItems = 'center';
        this.jumpBtnEl.style.justifyContent = 'center';
        this.holdBtnEl.style.display = 'none';
        this.bellBtnEl.style.display = 'none';
        this.useBtnEl.textContent = 'USE';
        this.keyStripEl.innerHTML =
          '<span class="cq-keycap">WASD</span> Move &nbsp; <span class="cq-keycap">SPACE</span> Jump &nbsp; <span class="cq-keycap">E</span> Use / Umbrella / Timetable &nbsp; <span class="cq-keycap">P</span> Pause';
      }
    }

    if (isOnBus && snap.onBus) {
      this.useBtnEl.textContent = snap.onBus.actLabel || 'ACT';
      this.useBtnEl.style.opacity = snap.onBus.actLabel ? '1' : '0.6';
      this.busWarnEl.classList.toggle('open', Boolean(snap.onBus.warningLabel) && !snap.stageFinished);
      this.busWarnEl.classList.toggle('active', snap.onBus.warningIsActive);
      if (snap.onBus.warningLabel) {
        const arrow =
          snap.onBus.warningDirection < 0
            ? '◀'
            : snap.onBus.warningDirection > 0
              ? '▶'
              : '▼';
        const pct = snap.onBus.warningIsActive ? 100 : Math.round(snap.onBus.warningProgress * 100);
        this.busWarnEl.innerHTML = `${arrow} ${snap.onBus.warningIsActive ? `${snap.onBus.warningLabel}!` : `BRACE: ${snap.onBus.warningLabel}`}<div class="cq-warn-bar"><div class="cq-warn-bar-fill" style="width:${pct}%;background:${snap.onBus.warningIsActive ? '#fff0b8' : '#d99b26'};"></div></div>`;
      }

      this.busBalanceEl.classList.toggle('open', snap.onBus.showBalanceMeter && !snap.stageFinished);
      if (snap.onBus.showBalanceMeter) {
        const needlePct = Math.max(4, Math.min(96, 50 + snap.onBus.balance * 46));
        const tip =
          Math.abs(snap.onBus.balance) > 0.25
            ? snap.onBus.balance > 0
              ? '◀ LEAN LEFT'
              : 'LEAN RIGHT ▶'
            : snap.onBus.isHoldingPole
              ? 'HOLDING POLE'
              : snap.onBus.isHolding
                ? 'HOLDING STRAP'
                : 'KEEP BALANCE';
        this.busBalanceEl.innerHTML = `<div style="font-size:10px;font-weight:bold;">${tip}</div><div class="cq-bal-track"><div class="cq-bal-needle" style="left:${needlePct}%;"></div></div>`;
      }
    } else {
      this.busWarnEl.classList.remove('open');
      this.busBalanceEl.classList.remove('open');
    }
    const showWalk = Boolean(snap.canWalkOption && this.cb.onWalkFromStop && !snap.stageFinished);
    const slots = getBackpackSlots(state);
    const topRightKey = `${diffLabel}|${showWalk}|${slots}|${settings.soundEnabled}|${state.paused}`;
    if (topRightKey !== this.lastTopRightKey || showWalk !== this.lastWalkBtnVisible) {
      this.lastTopRightKey = topRightKey;
      this.lastWalkBtnVisible = showWalk;
      this.diffTagEl.textContent = diffLabel;
      this.walkBtnEl.style.display = showWalk ? 'inline-flex' : 'none';
      this.bagBtnEl.innerHTML = `<img src="${this.iconUrls.bag}" alt="" />${slots}/${state.data.items.maxSlots}`;
      this.soundBtnEl.innerHTML = `<img src="${settings.soundEnabled ? this.iconUrls.sound_on : this.iconUrls.sound_off}" alt="" />`;
      this.pauseBtnEl.textContent = state.paused ? '▶' : 'II';
    }

    // Status toast
    this.toastEl.textContent = state.statusMessage;
    this.toastEl.className = `cq-panel cq-toast ${state.statusMessage ? 'visible' : ''} ${state.statusTone}`;

    this.renderPopovers(state);

    // Timetable in-world board view (only rebuild when contents change)
    if (snap.timetableVisible !== this.lastTimetableVisible || snap.timetableVisible) {
      this.lastTimetableVisible = snap.timetableVisible;
      this.timetableEl.classList.toggle('open', snap.timetableVisible);
      if (snap.timetableVisible) {
        const dest = state.scenario.destination;
        const upcoming = state.scenario.busSchedule
          .filter((b) => b.arriveAtSec >= state.elapsedSec - 2)
          .slice(0, 4);
        const ttHtml = `
          <div class="cq-timetable-head">
            <span>${state.data.scenarios.busStop.stopName}</span>
            <button id="cq-tt-close" style="background:none;border:none;color:#f6ecd4;font-weight:bold;cursor:pointer;">X</button>
          </div>
          <div style="margin-bottom:6px;">
            <strong>Destination:</strong> ${dest.name}<br/>
            <strong>Your Route:</strong> <span style="background:#2d7d7d;color:#f6ecd4;padding:1px 5px;font-weight:bold;">${state.scenario.targetRoute}</span>
            &nbsp; <strong>Fare:</strong> $${state.scenario.busFare}
          </div>
          <div style="border-top:2px solid #d4be92;padding-top:6px;font-size:var(--fs-sm);">
            ${upcoming
              .map((b) => {
                const eta = Math.max(0, Math.ceil(b.arriveAtSec - state.elapsedSec));
                const mark = b.isCorrect ? '★ ' : '';
                return `<div style="display:flex;justify-content:space-between;padding:2px 0;">
                  <span>${mark}<strong>${b.routeCode}</strong> ${b.destinationLabel}</span>
                  <span>${eta === 0 ? 'NOW' : `${eta}s`}</span>
                </div>`;
              })
              .join('')}
          </div>
        `;
        if (ttHtml !== this.lastTimetableHtml) {
          this.lastTimetableHtml = ttHtml;
          this.timetableEl.innerHTML = ttHtml;
          const closeBtn = this.timetableEl.querySelector('#cq-tt-close') as HTMLButtonElement | null;
          if (closeBtn) closeBtn.onclick = () => this.cb.onCloseTimetable();
        }
      }
    }

    // Pause menu (only rebuild HTML when toggled!)
    const showPause = state.paused && !snap.stageFinished;
    if (showPause !== this.lastPauseVisible) {
      this.lastPauseVisible = showPause;
      this.pauseEl.classList.toggle('open', showPause);
      if (showPause) {
        this.pauseEl.innerHTML = `
          <h3 style="margin:0 0 8px 0;font-size:16px;">Paused — Mission: Campus</h3>
          <div style="font-size:var(--fs-sm);margin-bottom:10px;">
            Journey Code: <strong>${state.scenario.journeyCode}</strong><br/>
            Character: ${state.scenario.character.name} (${state.scenario.character.abilityLabel})
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="cq-btn teal" id="cq-resume-btn">Resume</button>
            <button class="cq-btn" id="cq-replay-btn">Restart</button>
            <button class="cq-btn" id="cq-new-btn">New Journey</button>
            ${this.cb.onMainMenu ? '<button class="cq-btn" id="cq-menu-btn">Main Menu</button>' : ''}
          </div>
        `;
        (this.pauseEl.querySelector('#cq-resume-btn') as HTMLButtonElement).onclick = () =>
          this.cb.onPauseToggle();
        (this.pauseEl.querySelector('#cq-replay-btn') as HTMLButtonElement).onclick = () =>
          this.cb.onRestart({ newSeed: false, code: state.scenario.journeyCode });
        (this.pauseEl.querySelector('#cq-new-btn') as HTMLButtonElement).onclick = () =>
          this.cb.onRestart({ newSeed: true });
        const menuBtn = this.pauseEl.querySelector('#cq-menu-btn') as HTMLButtonElement | null;
        if (menuBtn) menuBtn.onclick = () => this.cb.onMainMenu?.();
      }
    }

    // Stage 2 completion modal (preview of real "Why Was I Late?" timeline)
    if (snap.stageFinished !== this.lastResultVisible) {
      this.lastResultVisible = snap.stageFinished;
      this.resultEl.classList.toggle('open', snap.stageFinished);
      if (snap.stageFinished) {
        const isBusEnd = snap.stageLabel === 'ON BUS' && state.onBusOutcome !== null;
        const isEventEnd = snap.stageLabel === 'EVENT' && state.eventOutcome !== null;
        const boarded = Boolean(state.boardedRoute);
        const walked = Boolean(state.walkedFromStop);
        const won = isEventEnd
          ? true
          : isBusEnd
            ? state.onBusOutcome === 'arrived'
            : boarded || walked;
        const hasWallet = state.backpack.includes('wallet');
        const score =
          isEventEnd || state.onBusOutcome === 'arrived' || (!isBusEnd && won)
            ? Math.round(
                (state.timeRemainingSec * 8 +
                  state.energy * 3 +
                  state.bagCondition * 4 +
                  (hasWallet ? state.money : 0) * 5) *
                  state.scenario.difficulty.scoreMultiplier
              )
            : 0;
        const heading = isEventEnd
          ? state.eventOutcome === 'auto'
            ? 'Took the Auto-Rickshaw!'
            : state.eventOutcome === 'wait'
              ? 'Bus Resolved — Back on Route!'
              : 'Made It On Foot!'
          : isBusEnd
            ? state.onBusOutcome === 'arrived'
              ? `Arrived at ${state.scenario.destination.name}!`
              : state.onBusOutcome === 'missed_stop'
                ? 'Missed Stop — Walking Back!'
                : 'Got Off Early — Walking!'
            : boarded
              ? `Boarded Route ${state.boardedRoute}!`
              : walked
                ? 'Continued on Foot!'
                : 'Missed the Bus!';
        const subtitle = isEventEnd
          ? `Unexpected Event: <strong>${state.scenario.unexpectedEvent.label}</strong> &nbsp;|&nbsp; Code: <strong>${state.scenario.journeyCode}</strong><br/>
             Time Left: <strong>${formatClock(state.timeRemainingSec)}</strong> &nbsp;|&nbsp; Energy: <strong>${Math.round(state.energy)}</strong> &nbsp;|&nbsp; Money: <strong>$${hasWallet ? Math.round(state.money) : 0}</strong><br/>
             Bag: <strong>${Math.round(state.bagCondition)}%</strong> (${getBackpackWeight(state)} kg) &nbsp;|&nbsp; Score: <strong>${score}</strong>`
          : isBusEnd
            ? `On the Bus Stage &nbsp;|&nbsp; Code: <strong>${state.scenario.journeyCode}</strong><br/>
               Time Left: <strong>${formatClock(state.timeRemainingSec)}</strong> &nbsp;|&nbsp; Energy: <strong>${Math.round(state.energy)}</strong> &nbsp;|&nbsp; Money: <strong>$${hasWallet ? Math.round(state.money) : 0}</strong><br/>
               Bag: <strong>${Math.round(state.bagCondition)}%</strong> (${getBackpackWeight(state)} kg) &nbsp;|&nbsp; Falls: <strong>${state.busFalls}</strong>${won ? ` &nbsp;|&nbsp; Score: <strong>${score}</strong>` : ''}`
            : `Bus Stop Stage &nbsp;|&nbsp; Code: <strong>${state.scenario.journeyCode}</strong><br/>
               ${won ? `Score: <strong>${score}</strong> &nbsp;|&nbsp; ` : ''}Puddles hit: <strong>${snap.puddlesHit}</strong> &nbsp;|&nbsp; Bag: <strong>${Math.round(state.bagCondition)}%</strong>`;
        const showContinueBtn = isBusEnd && Boolean(this.cb.onContinue);
        this.resultEl.innerHTML = `
          <h3 style="margin:0 0 6px 0;font-size:16px;color:${won ? '#1e5858' : '#963f2e'};">
            ${heading}
          </h3>
          <div style="font-size:var(--fs-sm);margin-bottom:8px;">
            ${subtitle}
          </div>
          <div style="font-weight:bold;font-size:var(--fs-sm);margin-top:6px;">Journey Timeline ("Why Was I Late?"):</div>
          <ul class="cq-timeline-list">
            ${state.timeline
              .map(
                (t) =>
                  `<li class="${t.kind}"><strong>+${t.atSec}s</strong> — ${t.message}</li>`
              )
              .join('')}
          </ul>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
            ${showContinueBtn ? '<button class="cq-btn teal" id="cq-fin-next">Continue →</button>' : ''}
            <button class="cq-btn ${showContinueBtn ? '' : 'teal'}" id="cq-fin-replay">Replay Seed</button>
            <button class="cq-btn" id="cq-fin-new">New Random Seed</button>
          </div>
        `;
        const nextBtn = this.resultEl.querySelector('#cq-fin-next') as HTMLButtonElement | null;
        if (nextBtn && this.cb.onContinue) nextBtn.onclick = () => this.cb.onContinue!();
        (this.resultEl.querySelector('#cq-fin-replay') as HTMLButtonElement).onclick = () =>
          this.cb.onRestart({ newSeed: false, code: state.scenario.journeyCode });
        (this.resultEl.querySelector('#cq-fin-new') as HTMLButtonElement).onclick = () =>
          this.cb.onRestart({ newSeed: true });
      }
    }
  }

  private renderPopovers(state: RunState): void {
    const settings = this.cb.getSettings();

    // Backpack popover (cache HTML so clicks never get swallowed during 10Hz ticks!)
    this.bagPanelEl.classList.toggle('open', this.bagOpen);
    if (this.bagOpen) {
      const weight = getBackpackWeight(state);
      const maxW = state.data.items.maxWeight;
      const bagKey = `${state.backpack.join(',')}|${state.umbrellaOpen}|${weight}`;
      if (bagKey !== this.lastBagHtml) {
        this.lastBagHtml = bagKey;
        this.bagPanelEl.innerHTML = `
          <h3>
            <span>Backpack (${weight}/${maxW} kg)</span>
            <button id="cq-bag-x" style="border:none;background:none;font-weight:bold;cursor:pointer;">X</button>
          </h3>
          <div>
            ${
              state.backpack.length === 0
                ? '<div style="padding:6px 0;color:#544032;">Your backpack is empty.</div>'
                : state.backpack
                    .map((id) => {
                      const def = state.data.items.items.find((i) => i.id === id);
                      if (!def) return '';
                      const ico = this.iconUrls[def.icon] || '';
                      return `<div class="cq-item-row">
                        ${ico ? `<img src="${ico}" alt=""/>` : ''}
                        <div style="flex:1;"><strong>${def.name}</strong><br/><span style="color:#544032;">${def.weight}kg</span></div>
                        ${
                          id === 'umbrella'
                            ? `<button class="cq-btn teal" id="cq-umb-btn">${state.umbrellaOpen ? 'Fold' : 'Open'}</button>`
                            : ''
                        }
                      </div>`;
                    })
                    .join('')
            }
          </div>
        `;
        (this.bagPanelEl.querySelector('#cq-bag-x') as HTMLButtonElement).onclick = () => {
          this.bagOpen = false;
          this.bagPanelEl.classList.remove('open');
        };
        const umb = this.bagPanelEl.querySelector('#cq-umb-btn') as HTMLButtonElement | null;
        if (umb) umb.onclick = () => this.cb.onToggleUmbrella();
      }
    } else {
      this.lastBagHtml = '';
    }

    // Player Settings popover (no testing controls exposed!)
    this.settingsPanelEl.classList.toggle('open', this.settingsOpen);
    if (this.settingsOpen) {
      const optKey = `${settings.soundEnabled}|${settings.largeText}|${settings.reducedMotion}|${settings.touchControlsMode}`;
      if (optKey !== this.lastSettingsHtml) {
        this.lastSettingsHtml = optKey;
        this.settingsPanelEl.innerHTML = `
          <h3>
            <span>Settings</span>
            <button id="cq-opt-x" style="border:none;background:none;font-weight:bold;cursor:pointer;">X</button>
          </h3>
          <div class="cq-row-ctrl"><span>Sound</span><button class="cq-btn" id="cq-opt-snd">${settings.soundEnabled ? 'ON' : 'OFF'}</button></div>
          <div class="cq-row-ctrl"><span>Large Text</span><button class="cq-btn" id="cq-opt-lg">${settings.largeText ? 'ON' : 'OFF'}</button></div>
          <div class="cq-row-ctrl"><span>Reduced Motion</span><button class="cq-btn" id="cq-opt-rm">${settings.reducedMotion ? 'ON' : 'OFF'}</button></div>
          <div class="cq-row-ctrl"><span>Touch Pad</span><button class="cq-btn" id="cq-opt-tc">${settings.touchControlsMode.toUpperCase()}</button></div>
          ${this.cb.onMainMenu ? '<div style="margin-top:8px;"><button class="cq-btn teal" id="cq-opt-menu" style="width:100%;justify-content:center;">Main Menu</button></div>' : ''}
        `;
        (this.settingsPanelEl.querySelector('#cq-opt-x') as HTMLButtonElement).onclick = () => {
          this.settingsOpen = false;
          this.settingsPanelEl.classList.remove('open');
        };
        (this.settingsPanelEl.querySelector('#cq-opt-snd') as HTMLButtonElement).onclick = () =>
          this.cb.onSettingsChange({ soundEnabled: !settings.soundEnabled });
        (this.settingsPanelEl.querySelector('#cq-opt-lg') as HTMLButtonElement).onclick = () =>
          this.cb.onSettingsChange({ largeText: !settings.largeText });
        (this.settingsPanelEl.querySelector('#cq-opt-rm') as HTMLButtonElement).onclick = () =>
          this.cb.onSettingsChange({ reducedMotion: !settings.reducedMotion });
        (this.settingsPanelEl.querySelector('#cq-opt-tc') as HTMLButtonElement).onclick = () => {
          const next =
            settings.touchControlsMode === 'auto'
              ? 'on'
              : settings.touchControlsMode === 'on'
                ? 'off'
                : 'auto';
          this.cb.onSettingsChange({ touchControlsMode: next });
        };
        const optMenu = this.settingsPanelEl.querySelector('#cq-opt-menu') as HTMLButtonElement | null;
        if (optMenu) {
          optMenu.onclick = () => {
            this.settingsOpen = false;
            this.cb.onMainMenu?.();
          };
        }
      }
    } else {
      this.lastSettingsHtml = '';
    }
  }

  destroy(): void {
    this.root.remove();
    this.styleEl.remove();
  }
}
