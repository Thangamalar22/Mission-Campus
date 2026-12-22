import { ACHIEVEMENTS } from '../achievements';
import { buildCharacterSheet, CHAR_FRAME_H, CHAR_FRAME_W } from '../art/sprites';
import { decodeJourneyCode } from '../rng';
import { loadAchievements, loadPrefs, savePrefs } from '../storage';
import type {
  CharacterConfig,
  DifficultyConfig,
  DifficultyId,
  GameDataBundle,
  SettingsState
} from '../types';
import { HowToMoveOverlay } from './howToMoveOverlay';

export interface MainMenuCallbacks {
  getSettings: () => SettingsState;
  updateSettings: (patch: Partial<SettingsState>) => void;
  initialPanel?: MenuPanel;
  forceTouchGuide?: boolean;
  onStartNewJourney: (opts: { characterId: string; difficulty: DifficultyId }) => void;
  onStartJourneyCode: (opts: { code: string; characterId: string }) => void;
}

type MenuPanel = 'home' | 'setup' | 'code' | 'achievements' | 'settings' | 'guide';

function charPreviewUrl(ch: CharacterConfig): string {
  const sheet = buildCharacterSheet(ch.palette, true);
  const c = document.createElement('canvas');
  c.width = CHAR_FRAME_W;
  c.height = CHAR_FRAME_H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sheet, 0, CHAR_FRAME_H, CHAR_FRAME_W, CHAR_FRAME_H, 0, 0, CHAR_FRAME_W, CHAR_FRAME_H);
  return c.toDataURL();
}

export class MainMenuOverlay {
  private root: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private data: GameDataBundle;
  private cb: MainMenuCallbacks;
  private panel: MenuPanel = 'home';
  private selectedCharId: string;
  private selectedDiff: DifficultyId;
  private codeError = '';
  private pendingStart: { kind: 'new' } | { kind: 'code'; code: string } | null = null;
  private charUrls: Record<string, string> = {};
  private guideOverlay: HowToMoveOverlay | null = null;
  private container: HTMLElement;

  constructor(container: HTMLElement, data: GameDataBundle, cb: MainMenuCallbacks) {
    this.container = container;
    this.data = data;
    this.cb = cb;
    if (cb.initialPanel) this.panel = cb.initialPanel;
    const prefs = loadPrefs();
    this.selectedCharId = data.characters.characters.some((c) => c.id === prefs.lastCharacterId)
      ? prefs.lastCharacterId
      : data.characters.characters[0].id;
    this.selectedDiff = prefs.lastDifficultyId;

    for (const ch of data.characters.characters) {
      this.charUrls[ch.id] = charPreviewUrl(ch);
    }

    this.styleEl = document.createElement('style');
    this.styleEl.textContent = `
      .cq-menu-wrap {
        position: fixed;
        inset: 0;
        z-index: 50;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        background: rgba(24, 18, 14, 0.42);
        font-family: "Courier New", Courier, monospace;
        color: #2b211a;
      }
      .cq-menu-wrap.large-text { font-size: 16px; }
      .cq-menu-card {
        background: #f6ecd4;
        border: 3px solid #2b211a;
        box-shadow: 0 6px 0 #2b211a, inset 0 2px 0 #fff9ea, inset 0 -3px 0 #d9c499;
        border-radius: 6px;
        width: min(620px, 96vw);
        max-height: 92vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .cq-menu-hero {
        background: #2d7d7d;
        color: #f6ecd4;
        padding: 12px 16px;
        border-bottom: 3px solid #2b211a;
        text-align: center;
      }
      .cq-menu-hero h1 {
        margin: 0;
        font-size: clamp(22px, 4vw, 30px);
        letter-spacing: 1px;
        text-shadow: 0 2px 0 #133a3a;
      }
      .cq-menu-hero p {
        margin: 5px 0 0 0;
        font-size: 12px;
        color: #fff6dc;
      }
      .cq-menu-body {
        padding: 14px 16px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .cq-menu-grid-btns {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .cq-mbtn {
        background: #fff9ea;
        border: 3px solid #2b211a;
        box-shadow: 0 3px 0 #2b211a;
        border-radius: 5px;
        padding: 10px 12px;
        font-family: inherit;
        font-weight: bold;
        font-size: 14px;
        color: #2b211a;
        cursor: pointer;
        text-align: center;
      }
      .cq-mbtn:hover { background: #fffdf5; }
      .cq-mbtn:active { transform: translateY(2px); box-shadow: 0 1px 0 #2b211a; }
      .cq-mbtn.primary {
        background: #c95a44;
        color: #fff9ea;
        box-shadow: 0 3px 0 #2b211a, inset 0 2px 0 #e57b63;
      }
      .cq-mbtn.primary:hover { background: #d6644d; }
      .cq-mbtn.teal {
        background: #2d7d7d;
        color: #fff9ea;
        box-shadow: 0 3px 0 #2b211a, inset 0 2px 0 #4aa19e;
      }
      .cq-char-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
      }
      .cq-char-card {
        background: #fff9ea;
        border: 2px solid #2b211a;
        border-radius: 5px;
        padding: 6px 5px;
        text-align: center;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        font-size: 10px;
      }
      .cq-char-card.selected {
        background: #dff2dd;
        border: 3px solid #1e5858;
        box-shadow: 0 0 0 2px #f2cf66;
      }
      .cq-char-card img {
        width: 34px;
        height: 54px;
        image-rendering: pixelated;
      }
      .cq-diff-row {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 7px;
      }
      .cq-diff-card {
        background: #fff9ea;
        border: 2px solid #2b211a;
        border-radius: 4px;
        padding: 6px;
        text-align: center;
        cursor: pointer;
        font-size: 10px;
      }
      .cq-diff-card.selected {
        background: #fff0d1;
        border: 3px solid #9e6d17;
        box-shadow: 0 0 0 2px #2d7d7d;
      }
      .cq-ach-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
      }
      .cq-ach-item {
        background: #efe3c6;
        border: 2px solid #8c7a62;
        border-radius: 4px;
        padding: 8px;
        display: flex;
        gap: 8px;
        align-items: center;
        opacity: 0.72;
        font-size: 11px;
      }
      .cq-ach-item.unlocked {
        background: #dff2dd;
        border-color: #1e5858;
        opacity: 1;
      }
      .cq-ach-badge {
        min-width: 42px;
        padding: 5px 4px;
        background: #433329;
        color: #f6ecd4;
        border: 2px solid #2b211a;
        border-radius: 3px;
        text-align: center;
        font-weight: bold;
        font-size: 10px;
      }
      .cq-ach-item.unlocked .cq-ach-badge {
        background: #d99b26;
        color: #2b211a;
      }
      .cq-menu-foot {
        padding: 9px 16px;
        border-top: 2px solid #d4be92;
        background: #e8d7b4;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        font-size: 11px;
      }
      .cq-set-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 6px 0;
        border-bottom: 1px dashed #d4be92;
        font-size: 13px;
        font-weight: bold;
      }
      @media (max-width: 600px), (max-height: 450px) {
        .cq-menu-hero { padding: 8px 12px; }
        .cq-menu-hero h1 { font-size: 20px; }
        .cq-menu-hero p { font-size: 10px; }
        .cq-menu-body { padding: 9px 12px; gap: 7px; }
        .cq-char-card img { width: 26px; height: 42px; }
        .cq-mbtn { padding: 7px 10px; font-size: 12px; }
      }
    `;
    document.head.appendChild(this.styleEl);

    this.root = document.createElement('div');
    this.root.className = 'cq-menu-wrap';
    container.appendChild(this.root);
    this.render();
  }

  private render(): void {
    const settings = this.cb.getSettings();
    this.root.classList.toggle('large-text', settings.largeText);

    // Delegate "How to Move" directly to the redesigned 3-page illustrated popup!
    if (this.panel === 'guide') {
      this.root.style.display = 'none';
      this.guideOverlay?.destroy();
      const ch =
        this.data.characters.characters.find((c) => c.id === this.selectedCharId) ??
        this.data.characters.characters[0];
      const finishGuide = () => {
        savePrefs({ guideSeen: true });
        this.guideOverlay?.destroy();
        this.guideOverlay = null;
        if (this.pendingStart?.kind === 'new') {
          this.cb.onStartNewJourney({
            characterId: this.selectedCharId,
            difficulty: this.selectedDiff
          });
        } else {
          this.panel = 'home';
          this.root.style.display = 'flex';
          this.render();
        }
      };
      this.guideOverlay = new HowToMoveOverlay(this.container, {
        getSettings: () => this.cb.getSettings(),
        character: ch,
        proceedLabel: "Let's go!",
        forceTouchMode: this.cb.forceTouchGuide,
        onFinish: finishGuide,
        onSkip: finishGuide
      });
      return;
    }

    this.guideOverlay?.destroy();
    this.guideOverlay = null;
    this.root.style.display = 'flex';

    const card = document.createElement('div');
    card.className = 'cq-menu-card';

    const hero = document.createElement('div');
    hero.className = 'cq-menu-hero';
    hero.innerHTML = `
      <h1>Mission: Campus</h1>
      <p>You know your destination, but you never know what your journey will bring!</p>
    `;

    const body = document.createElement('div');
    body.className = 'cq-menu-body';

    const foot = document.createElement('div');
    foot.className = 'cq-menu-foot';

    if (this.panel === 'home') {
      const unlockedSet = new Set(loadAchievements());
      const unlocked = ACHIEVEMENTS.filter((a) => unlockedSet.has(a.id)).length;
      body.innerHTML = `
        <div style="text-align:center;font-size:12px;color:#544032;font-weight:bold;">
          Destination: Mission College &nbsp;·&nbsp; Achievements: ${unlocked}/${ACHIEVEMENTS.length}
        </div>
        <div class="cq-menu-grid-btns">
          <button class="cq-mbtn primary" id="m-new">New Journey</button>
          <button class="cq-mbtn teal" id="m-code">Enter Journey Code</button>
          <button class="cq-mbtn" id="m-ach">Achievements (${unlocked}/${ACHIEVEMENTS.length})</button>
          <button class="cq-mbtn" id="m-set">Settings</button>
        </div>
      `;
      foot.innerHTML = `<span>All ages · Works in desktop & phone landscape</span><button class="cq-mbtn" style="padding:4px 8px;font-size:11px;" id="m-how">How to Move</button>`;
      (body.querySelector('#m-new') as HTMLButtonElement).onclick = () => {
        this.panel = 'setup';
        this.render();
      };
      (body.querySelector('#m-code') as HTMLButtonElement).onclick = () => {
        this.codeError = '';
        this.panel = 'code';
        this.render();
      };
      (body.querySelector('#m-ach') as HTMLButtonElement).onclick = () => {
        this.panel = 'achievements';
        this.render();
      };
      (body.querySelector('#m-set') as HTMLButtonElement).onclick = () => {
        this.panel = 'settings';
        this.render();
      };
      (foot.querySelector('#m-how') as HTMLButtonElement).onclick = () => {
        this.pendingStart = null;
        this.panel = 'guide';
        this.render();
      };
    } else if (this.panel === 'setup') {
      const diffs = Object.values(this.data.difficulties.difficulties) as DifficultyConfig[];
      const selDiff = this.data.difficulties.difficulties[this.selectedDiff];
      body.innerHTML = `
        <div style="font-size:11px;font-weight:bold;">1. Choose Your Commuter (4 ages &amp; abilities)</div>
        <div class="cq-char-grid">
          ${this.data.characters.characters
            .map(
              (ch) => `<div class="cq-char-card ${ch.id === this.selectedCharId ? 'selected' : ''}" data-char="${ch.id}">
                <img src="${this.charUrls[ch.id]}" alt="${ch.name}" />
                <strong>${ch.name}</strong>
                <span style="color:#544032;font-size:9px;">${ch.role}</span>
                <span style="color:#1e5858;font-weight:bold;font-size:9px;line-height:1.15;">${ch.abilityLabel}</span>
              </div>`
            )
            .join('')}
        </div>
        <div style="font-size:11px;font-weight:bold;">2. Choose Difficulty (Destination: Mission College)</div>
        <div class="cq-diff-row">
          ${diffs
            .map(
              (d) => `<div class="cq-diff-card ${d.id === this.selectedDiff ? 'selected' : ''}" data-diff="${d.id}">
                <strong style="font-size:12px;">${d.label}</strong><br/>
                <span>Home: ${d.homeTimerSec}s · $${d.startingMoney}</span><br/>
                <span>Score: ${d.scoreMultiplier}×</span>
              </div>`
            )
            .join('')}
        </div>
        <div style="font-size:10px;color:#544032;text-align:center;">
          ${selDiff.label}: Home ${selDiff.homeTimerSec}s · Energy ${selDiff.startingEnergy} · Bag ${selDiff.startingBagCondition}% · ${selDiff.showWorldHints ? 'Gentle hints ON' : 'No hints'}
        </div>
      `;
      foot.innerHTML = `
        <button class="cq-mbtn" id="s-back" style="padding:6px 12px;font-size:12px;">Back</button>
        <button class="cq-mbtn primary" id="s-go" style="padding:6px 16px;font-size:13px;">Start Journey →</button>
      `;
      body.querySelectorAll<HTMLDivElement>('.cq-char-card').forEach((el) => {
        el.onclick = () => {
          this.selectedCharId = el.dataset.char!;
          savePrefs({ lastCharacterId: this.selectedCharId });
          this.render();
        };
      });
      body.querySelectorAll<HTMLDivElement>('.cq-diff-card').forEach((el) => {
        el.onclick = () => {
          this.selectedDiff = el.dataset.diff as DifficultyId;
          savePrefs({ lastDifficultyId: this.selectedDiff });
          this.render();
        };
      });
      (foot.querySelector('#s-back') as HTMLButtonElement).onclick = () => {
        this.panel = 'home';
        this.render();
      };
      (foot.querySelector('#s-go') as HTMLButtonElement).onclick = () => {
        savePrefs({ lastCharacterId: this.selectedCharId, lastDifficultyId: this.selectedDiff });
        if (!loadPrefs().guideSeen) {
          this.pendingStart = { kind: 'new' };
          this.panel = 'guide';
          this.render();
        } else {
          this.cb.onStartNewJourney({
            characterId: this.selectedCharId,
            difficulty: this.selectedDiff
          });
        }
      };
    } else if (this.panel === 'code') {
      body.innerHTML = `
        <div style="font-size:12px;font-weight:bold;">Enter Journey Code</div>
        <div style="font-size:11px;color:#544032;">Recreates the exact same weather, item hiding spots, delays, events, difficulty, and classroom door.</div>
        <input id="c-input" placeholder="e.g. CQ-N-42B719-C" value="" style="padding:9px 10px;border:3px solid #2b211a;background:#fff9ea;font-family:inherit;font-size:15px;font-weight:bold;text-transform:uppercase;border-radius:4px;" />
        ${this.codeError ? `<div style="color:#8a2c1e;font-size:11px;font-weight:bold;">${this.codeError}</div>` : ''}
      `;
      foot.innerHTML = `
        <button class="cq-mbtn" id="c-back" style="padding:6px 12px;font-size:12px;">Back</button>
        <button class="cq-mbtn teal" id="c-go" style="padding:6px 16px;font-size:13px;">Play Code →</button>
      `;
      const input = body.querySelector('#c-input') as HTMLInputElement;
      const submit = () => {
        const parsed = decodeJourneyCode(input.value);
        if (!parsed) {
          this.codeError = 'Invalid code format. Example: CQ-N-42B719-C';
          this.render();
          return;
        }
        this.cb.onStartJourneyCode({
          code: input.value.trim().toUpperCase(),
          characterId: this.selectedCharId
        });
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submit();
      });
      (foot.querySelector('#c-back') as HTMLButtonElement).onclick = () => {
        this.panel = 'home';
        this.render();
      };
      (foot.querySelector('#c-go') as HTMLButtonElement).onclick = submit;
    } else if (this.panel === 'achievements') {
      const unlockedSet = new Set(loadAchievements());
      const unlockedCount = ACHIEVEMENTS.filter((a) => unlockedSet.has(a.id)).length;
      body.innerHTML = `
        <div class="cq-ach-grid">
          ${ACHIEVEMENTS.map((a) => {
            const ok = unlockedSet.has(a.id);
            return `<div class="cq-ach-item ${ok ? 'unlocked' : ''}">
              <div class="cq-ach-badge">${ok ? a.badge : 'LOCK'}</div>
              <div><strong>${a.title}</strong><br/><span>${a.description}</span></div>
            </div>`;
          }).join('')}
        </div>
      `;
      foot.innerHTML = `<span>${unlockedCount} of ${ACHIEVEMENTS.length} unlocked (saved locally)</span><button class="cq-mbtn" id="a-back" style="padding:6px 12px;font-size:12px;">Back</button>`;
      (foot.querySelector('#a-back') as HTMLButtonElement).onclick = () => {
        this.panel = 'home';
        this.render();
      };
    } else if (this.panel === 'settings') {
      body.innerHTML = `
        <div class="cq-set-row"><span>Sound Effects</span><button class="cq-mbtn" id="st-snd" style="padding:5px 12px;font-size:12px;">${settings.soundEnabled ? 'ON' : 'OFF'}</button></div>
        <div class="cq-set-row"><span>Large Text</span><button class="cq-mbtn" id="st-lg" style="padding:5px 12px;font-size:12px;">${settings.largeText ? 'ON' : 'OFF'}</button></div>
        <div class="cq-set-row"><span>Reduced Motion</span><button class="cq-mbtn" id="st-rm" style="padding:5px 12px;font-size:12px;">${settings.reducedMotion ? 'ON' : 'OFF'}</button></div>
        <div class="cq-set-row"><span>Touch Controls</span><button class="cq-mbtn" id="st-tc" style="padding:5px 12px;font-size:12px;">${settings.touchControlsMode.toUpperCase()}</button></div>
      `;
      foot.innerHTML = `<span>Saved in localStorage</span><button class="cq-mbtn" id="st-back" style="padding:6px 12px;font-size:12px;">Back</button>`;
      (body.querySelector('#st-snd') as HTMLButtonElement).onclick = () => {
        this.cb.updateSettings({ soundEnabled: !settings.soundEnabled });
        this.render();
      };
      (body.querySelector('#st-lg') as HTMLButtonElement).onclick = () => {
        this.cb.updateSettings({ largeText: !settings.largeText });
        this.render();
      };
      (body.querySelector('#st-rm') as HTMLButtonElement).onclick = () => {
        this.cb.updateSettings({ reducedMotion: !settings.reducedMotion });
        this.render();
      };
      (body.querySelector('#st-tc') as HTMLButtonElement).onclick = () => {
        const next =
          settings.touchControlsMode === 'auto'
            ? 'on'
            : settings.touchControlsMode === 'on'
              ? 'off'
              : 'auto';
        this.cb.updateSettings({ touchControlsMode: next });
        this.render();
      };
      (foot.querySelector('#st-back') as HTMLButtonElement).onclick = () => {
        this.panel = 'home';
        this.render();
      };
    } else if (this.panel === 'guide') {
      body.innerHTML = `
        <div style="font-size:13px;font-weight:bold;text-align:center;">How to Move (Quick Guide)</div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;font-size:11px;">
          <div style="background:#fff9ea;border:2px solid #2b211a;padding:8px;border-radius:4px;"><strong>WASD / Arrows</strong><br/>Move (or drag the on-screen joystick on phones).</div>
          <div style="background:#fff9ea;border:2px solid #2b211a;padding:8px;border-radius:4px;"><strong>Space</strong><br/>Jump over puddles &amp; obstacles (or ring the bus bell).</div>
          <div style="background:#fff9ea;border:2px solid #2b211a;padding:8px;border-radius:4px;"><strong>E</strong><br/>Use objects in the world, hold bus poles, board, or talk.</div>
          <div style="background:#fff9ea;border:2px solid #2b211a;padding:8px;border-radius:4px;"><strong>B / Bag Icon · R · P</strong><br/>Open backpack, rotate items when packing, pause anytime.</div>
        </div>
      `;
      const proceedLabel = this.pendingStart ? 'Start Journey →' : 'Got it!';
      foot.innerHTML = `
        <button class="cq-mbtn" id="g-skip" style="padding:6px 12px;font-size:12px;">Skip</button>
        <button class="cq-mbtn primary" id="g-go" style="padding:6px 16px;font-size:13px;">${proceedLabel}</button>
      `;
      const finishGuide = () => {
        savePrefs({ guideSeen: true });
        if (this.pendingStart?.kind === 'new') {
          this.cb.onStartNewJourney({
            characterId: this.selectedCharId,
            difficulty: this.selectedDiff
          });
        } else {
          this.panel = 'home';
          this.render();
        }
      };
      (foot.querySelector('#g-skip') as HTMLButtonElement).onclick = finishGuide;
      (foot.querySelector('#g-go') as HTMLButtonElement).onclick = finishGuide;
    }

    card.append(hero, body, foot);
    this.root.innerHTML = '';
    this.root.appendChild(card);
  }

  destroy(): void {
    this.guideOverlay?.destroy();
    this.guideOverlay = null;
    this.root.remove();
    this.styleEl.remove();
  }
}
