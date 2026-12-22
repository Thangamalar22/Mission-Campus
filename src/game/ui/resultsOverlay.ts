import { ACHIEVEMENTS } from '../achievements';
import { computeFinalScore, hasItem } from '../state';
import type { EndingId, RunState } from '../types';

export interface ResultsCallbacks {
  onReplaySame: () => void;
  onNewJourney: () => void;
  onMainMenu?: () => void;
}

const ENDING_META: Record<
  EndingId,
  { title: string; subtitle: string; color: string; bg: string; badge: string }
> = {
  early: {
    title: 'Early Arrival!',
    subtitle: 'Plenty of time to spare — grab a calm seat before roll call.',
    color: '#1b5e3c',
    bg: '#d7f3e0',
    badge: '★★ EARLY'
  },
  on_time: {
    title: 'On Time!',
    subtitle: 'Made it into attendance comfortably before the closing bell.',
    color: '#1e5858',
    bg: '#dff2dd',
    badge: '★ ON TIME'
  },
  just_in_time: {
    title: 'Just in Time!',
    subtitle: 'Slipped through the classroom door seconds before the bell!',
    color: '#6e5210',
    bg: '#fcf2d4',
    badge: '◷ CLOSE'
  },
  late: {
    title: 'Late Arrival',
    subtitle: 'You made it inside, just past the closing bell.',
    color: '#8a5210',
    bg: '#ffe8cc',
    badge: '◷ LATE'
  },
  missed_attendance: {
    title: 'Missed Attendance',
    subtitle: 'The doors closed before you reached the right room.',
    color: '#8a2c1e',
    bg: '#fce2dc',
    badge: '✕ CLOSED'
  },
  gave_up: {
    title: 'Gave Up',
    subtitle: 'Your energy hit zero before you could finish the journey.',
    color: '#542c3c',
    bg: '#eedee4',
    badge: '— EXHAUSTED'
  }
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export class ResultsOverlay {
  private overlay: HTMLDivElement;
  private styleEl: HTMLStyleElement;
  private cb: ResultsCallbacks;

  constructor(container: HTMLElement, cb: ResultsCallbacks) {
    this.cb = cb;

    this.styleEl = document.createElement('style');
    this.styleEl.textContent = `
      .cq-res-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(24, 18, 14, 0.72);
        z-index: 80;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 12px;
        font-family: "Courier New", Courier, monospace;
        color: #2b211a;
        pointer-events: auto;
      }
      .cq-res-backdrop.open { display: flex; }
      .cq-res-card {
        background: #f6ecd4;
        border: 3px solid #2b211a;
        box-shadow: 0 6px 0 #2b211a, inset 0 2px 0 #fff9ea;
        border-radius: 6px;
        width: min(560px, 96vw);
        max-height: 92vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .cq-res-head {
        padding: 10px 14px;
        border-bottom: 3px solid #2b211a;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }
      .cq-res-head h2 {
        margin: 0;
        font-size: 20px;
        line-height: 1.1;
      }
      .cq-res-badge {
        padding: 4px 9px;
        border: 2px solid #2b211a;
        border-radius: 3px;
        font-size: 11px;
        font-weight: bold;
        background: #fff9ea;
        white-space: nowrap;
      }
      .cq-res-body {
        padding: 12px 14px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .cq-res-stats {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 6px;
      }
      .cq-res-stat {
        background: #fff9ea;
        border: 2px solid #2b211a;
        border-radius: 4px;
        padding: 6px 4px;
        text-align: center;
        font-size: 10px;
      }
      .cq-res-stat strong {
        display: block;
        font-size: 14px;
        margin-top: 2px;
      }
      .cq-res-timeline-box {
        background: #efe3c6;
        border: 2px solid #2b211a;
        border-radius: 4px;
        padding: 8px 10px;
      }
      .cq-res-timeline-title {
        font-size: 12px;
        font-weight: bold;
        margin: 0 0 6px 0;
        display: flex;
        justify-content: space-between;
      }
      .cq-res-list {
        list-style: none;
        margin: 0;
        padding: 0;
        max-height: 150px;
        overflow-y: auto;
        font-size: 11px;
      }
      .cq-res-list li {
        padding: 4px 7px;
        margin-bottom: 4px;
        background: #fff9ea;
        border-left: 4px solid #2d7d7d;
        border-radius: 2px;
      }
      .cq-res-list li.delay { border-left-color: #d99b26; background: #fff5de; }
      .cq-res-list li.damage { border-left-color: #c95a44; background: #fceae5; }
      .cq-res-list li.good { border-left-color: #4c8c53; background: #eaf6e8; }
      .cq-res-foot {
        padding: 10px 14px;
        border-top: 3px solid #2b211a;
        background: #e8d7b4;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .cq-res-code {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 11px;
        font-weight: bold;
      }
      .cq-res-code code {
        background: #fff9ea;
        border: 2px solid #2b211a;
        padding: 3px 6px;
        border-radius: 3px;
        font-size: 12px;
      }
      @media (max-height: 460px) {
        .cq-res-head { padding: 7px 12px; }
        .cq-res-head h2 { font-size: 16px; }
        .cq-res-body { padding: 8px 12px; gap: 7px; }
        .cq-res-list { max-height: 100px; }
        .cq-res-foot { padding: 7px 12px; }
      }
    `;
    document.head.appendChild(this.styleEl);

    this.overlay = document.createElement('div');
    this.overlay.className = 'cq-res-backdrop';
    container.appendChild(this.overlay);
  }

  show(state: RunState, newlyUnlockedIds: string[] = []): void {
    const ending: EndingId = state.arrivalOutcome ?? 'missed_attendance';
    const meta = ENDING_META[ending];
    const score = computeFinalScore(state);
    state.finalScore = score;
    const hasWallet = hasItem(state, 'wallet');
    const walletMoney = hasWallet ? Math.round(state.money) : 0;
    const delayCount = state.timeline.filter((t) => t.kind === 'delay' || t.kind === 'damage').length;

    const card = document.createElement('div');
    card.className = 'cq-res-card';

    card.innerHTML = `
      <div class="cq-res-head" style="background:${meta.bg};color:${meta.color};">
        <div>
          <h2>${meta.title}</h2>
          <div style="font-size:11px;color:#2b211a;margin-top:2px;">Mission: Campus · ${meta.subtitle}</div>
        </div>
        <div class="cq-res-badge" style="color:${meta.color};border-color:${meta.color};">${meta.badge}</div>
      </div>

      <div class="cq-res-body">
        <div class="cq-res-stats">
          <div class="cq-res-stat">TIME LEFT<strong>${formatClock(state.timeRemainingSec)}</strong></div>
          <div class="cq-res-stat">ENERGY<strong>${Math.round(state.energy)}%</strong></div>
          <div class="cq-res-stat">MONEY<strong>$${walletMoney}</strong></div>
          <div class="cq-res-stat">BAG<strong>${Math.round(state.bagCondition)}%</strong></div>
          <div class="cq-res-stat" style="background:#dff2dd;border-color:#1e5858;">SCORE<strong style="color:#1e5858;">${score}</strong></div>
        </div>

        <div class="cq-res-timeline-box">
          <div class="cq-res-timeline-title">
            <span>Why Was I Late? — Journey Timeline</span>
            <span style="color:#544032;">${delayCount} setback${delayCount === 1 ? '' : 's'} · ${state.scenario.difficulty.label} (${state.scenario.difficulty.scoreMultiplier}×)</span>
          </div>
          <ul class="cq-res-list">
            ${state.timeline
              .map(
                (t) =>
                  `<li class="${t.kind}"><strong>${t.stage.replace('_', ' ').toUpperCase()} (+${t.atSec}s):</strong> ${t.message}</li>`
              )
              .join('')}
          </ul>
        </div>
      </div>

      <div class="cq-res-foot">
        <div class="cq-res-code">
          <span>CODE:</span>
          <code>${state.scenario.journeyCode}</code>
          <button class="cq-btn" id="cq-copy-code">Copy</button>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="cq-btn teal" id="cq-res-same">Play same journey</button>
          <button class="cq-btn" id="cq-res-new">New journey</button>
          ${this.cb.onMainMenu ? '<button class="cq-btn" id="cq-res-menu">Main Menu</button>' : ''}
        </div>
      </div>
    `;

    if (newlyUnlockedIds.length > 0) {
      const names = newlyUnlockedIds
        .map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.title ?? id)
        .join(', ');
      const bodyEl = card.querySelector('.cq-res-body');
      if (bodyEl) {
        const banner = document.createElement('div');
        banner.style.cssText =
          'background:#fff0d1;border:2px solid #9e6d17;border-radius:4px;padding:6px 10px;font-size:11px;font-weight:bold;color:#6e4909;';
        banner.textContent = `★ Achievement Unlocked: ${names}`;
        bodyEl.prepend(banner);
      }
    }

    this.overlay.innerHTML = '';
    this.overlay.appendChild(card);
    this.overlay.classList.add('open');

    const copyBtn = card.querySelector('#cq-copy-code') as HTMLButtonElement;
    copyBtn.onclick = () => {
      void navigator.clipboard?.writeText(state.scenario.journeyCode).catch(() => {});
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1200);
    };

    (card.querySelector('#cq-res-same') as HTMLButtonElement).onclick = () => {
      this.hide();
      this.cb.onReplaySame();
    };
    (card.querySelector('#cq-res-new') as HTMLButtonElement).onclick = () => {
      this.hide();
      this.cb.onNewJourney();
    };
    const menuBtn = card.querySelector('#cq-res-menu') as HTMLButtonElement | null;
    if (menuBtn) {
      menuBtn.onclick = () => {
        this.hide();
        this.cb.onMainMenu?.();
      };
    }
  }

  hide(): void {
    this.overlay.classList.remove('open');
  }

  destroy(): void {
    this.overlay.remove();
    this.styleEl.remove();
  }
}
