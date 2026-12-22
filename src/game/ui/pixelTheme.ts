/**
 * Shared reusable pixel-art UI design system for Mission: Campus.
 * Provides: wooden frame, brass corner rivets, cream paper panel,
 * ribbon title banner, tactile pixel buttons (hover / pressed / keyboard focus),
 * page dots, 3D keycaps, joystick/touch emblems, and slide-in motion (respecting Reduced Motion).
 */

const THEME_STYLE_ID = 'cq-pixel-theme-css';

export function ensurePixelTheme(): void {
  if (document.getElementById(THEME_STYLE_ID)) return;

  const style = document.createElement('style');
  style.id = THEME_STYLE_ID;
  style.textContent = `
    :root {
      --pq-ink: #2b211a;
      --pq-ink-soft: #564234;
      --pq-wood-light: #a67449;
      --pq-wood-mid: #7d5230;
      --pq-wood-dark: #54341c;
      --pq-brass: #f0c563;
      --pq-brass-dark: #a67218;
      --pq-cream: #f8eed6;
      --pq-cream-hi: #fff9ea;
      --pq-cream-mid: #ecdbb6;
      --pq-cream-deep: #d4bc8c;
      --pq-teal: #2d7d7d;
      --pq-teal-light: #4ca39f;
      --pq-teal-dark: #1d5454;
      --pq-coral: #c95a44;
      --pq-coral-light: #e57b63;
      --pq-coral-dark: #8e3827;
      --pq-green: #4c8c53;
      --pq-green-light: #71b078;
      --pq-font-head: "Courier New", "Lucida Console", ui-monospace, monospace;
      --pq-font-body: "Trebuchet MS", "Segoe UI", system-ui, -apple-system, sans-serif;
    }

    @keyframes cq-panel-slide-in {
      0% {
        opacity: 0;
        transform: translateY(18px) scale(0.97);
      }
      100% {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    @keyframes cq-page-pop {
      0% {
        opacity: 0;
        transform: translateX(10px);
      }
      100% {
        opacity: 1;
        transform: translateX(0);
      }
    }

    /* Softly dimmed full-screen backdrop letting the animated town & bus shine through */
    .cq-dim-backdrop {
      position: fixed;
      inset: 0;
      z-index: 60;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px 12px 12px;
      background:
        radial-gradient(circle at 50% 45%, rgba(28, 21, 16, 0.34) 0%, rgba(20, 14, 10, 0.62) 100%);
      backdrop-filter: blur(1.5px);
      font-family: var(--pq-font-body);
      color: var(--pq-ink);
      pointer-events: auto;
    }

    /* Outer wooden frame with 3D pixel bevel & brass corner rivets */
    .cq-wood-frame {
      position: relative;
      background:
        repeating-linear-gradient(
          90deg,
          var(--pq-wood-mid) 0px,
          var(--pq-wood-mid) 18px,
          #754b2b 18px,
          #754b2b 20px
        );
      border: 4px solid var(--pq-ink);
      border-radius: 10px;
      padding: 10px;
      box-shadow:
        0 8px 0 var(--pq-ink),
        0 18px 40px rgba(0, 0, 0, 0.55),
        inset 0 3px 0 var(--pq-wood-light),
        inset 0 -4px 0 var(--pq-wood-dark);
      width: min(610px, 95vw);
      max-height: calc(100vh - 20px);
      display: flex;
      flex-direction: column;
      animation: cq-panel-slide-in 0.24s cubic-bezier(0.22, 0.85, 0.3, 1) both;
    }

    .cq-dim-backdrop.reduced-motion .cq-wood-frame,
    .cq-dim-backdrop.reduced-motion .cq-page-anim {
      animation: none !important;
    }

    @media (prefers-reduced-motion: reduce) {
      .cq-wood-frame,
      .cq-page-anim {
        animation: none !important;
      }
    }

    /* Corner brass rivets */
    .cq-rivet {
      position: absolute;
      width: 8px;
      height: 8px;
      background: var(--pq-brass);
      border: 2px solid var(--pq-ink);
      border-radius: 2px;
      box-shadow: inset 1px 1px 0 #fff3bf, inset -1px -1px 0 var(--pq-brass-dark);
      pointer-events: none;
      z-index: 3;
    }
    .cq-rivet.tl { top: 4px; left: 4px; }
    .cq-rivet.tr { top: 4px; right: 4px; }
    .cq-rivet.bl { bottom: 4px; left: 4px; }
    .cq-rivet.br { bottom: 4px; right: 4px; }

    /* Inner cream parchment paper panel */
    .cq-paper {
      position: relative;
      background: var(--pq-cream);
      border: 3px solid var(--pq-ink);
      border-radius: 6px;
      box-shadow:
        inset 0 3px 0 var(--pq-cream-hi),
        inset 0 -4px 0 var(--pq-cream-deep);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      min-height: 0;
    }

    /* Top ribbon title banner overlapping the wooden frame */
    .cq-ribbon-wrap {
      position: relative;
      display: flex;
      justify-content: center;
      margin: -22px auto 2px;
      z-index: 4;
      pointer-events: none;
      max-width: 92%;
    }
    .cq-ribbon {
      position: relative;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 24px 6px;
      background: var(--pq-teal);
      border: 3px solid var(--pq-ink);
      border-radius: 4px;
      box-shadow:
        0 4px 0 var(--pq-ink),
        inset 0 3px 0 var(--pq-teal-light),
        inset 0 -3px 0 var(--pq-teal-dark);
      color: var(--pq-cream-hi);
      font-family: var(--pq-font-head);
      font-weight: 900;
      font-size: 18px;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      text-shadow: 0 2px 0 var(--pq-ink);
      white-space: nowrap;
    }
    .cq-ribbon.coral {
      background: var(--pq-coral);
      box-shadow:
        0 4px 0 var(--pq-ink),
        inset 0 3px 0 var(--pq-coral-light),
        inset 0 -3px 0 var(--pq-coral-dark);
    }
    .cq-ribbon::before,
    .cq-ribbon::after {
      content: "";
      position: absolute;
      top: 5px;
      width: 16px;
      height: calc(100% - 2px);
      background: var(--pq-teal-dark);
      border: 3px solid var(--pq-ink);
      z-index: -1;
    }
    .cq-ribbon.coral::before,
    .cq-ribbon.coral::after {
      background: var(--pq-coral-dark);
    }
    .cq-ribbon::before {
      left: -14px;
      border-right: none;
      clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%, 36% 50%);
    }
    .cq-ribbon::after {
      right: -14px;
      border-left: none;
      clip-path: polygon(0 0, 100% 0, 64% 50%, 100% 100%, 0 100%);
    }

    /* Pixel buttons with clear hover, pressed & keyboard-focus states */
    .cq-pbtn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 14px;
      background: var(--pq-cream-hi);
      border: 3px solid var(--pq-ink);
      border-radius: 5px;
      box-shadow:
        0 3px 0 var(--pq-ink),
        inset 0 2px 0 #ffffff,
        inset 0 -2px 0 var(--pq-cream-deep);
      font-family: var(--pq-font-head);
      font-weight: 800;
      font-size: 13px;
      letter-spacing: 0.4px;
      color: var(--pq-ink);
      cursor: pointer;
      transition: transform 0.08s ease, background-color 0.1s ease, box-shadow 0.08s ease;
      white-space: nowrap;
      touch-action: manipulation;
    }
    .cq-pbtn:hover:not(:disabled) {
      background: #fffdf5;
      transform: translateY(-1px);
      box-shadow:
        0 4px 0 var(--pq-ink),
        inset 0 2px 0 #ffffff,
        inset 0 -2px 0 var(--pq-cream-deep);
    }
    .cq-pbtn:active:not(:disabled) {
      transform: translateY(2px);
      box-shadow:
        0 1px 0 var(--pq-ink),
        inset 0 2px 0 rgba(0, 0, 0, 0.08);
    }
    .cq-pbtn:focus-visible {
      outline: 3px solid var(--pq-brass);
      outline-offset: 2px;
      box-shadow: 0 3px 0 var(--pq-ink), 0 0 0 5px var(--pq-ink);
    }
    .cq-pbtn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
      box-shadow: 0 2px 0 var(--pq-ink);
    }

    .cq-pbtn.teal {
      background: var(--pq-teal);
      color: var(--pq-cream-hi);
      text-shadow: 0 1px 0 var(--pq-ink);
      box-shadow:
        0 3px 0 var(--pq-ink),
        inset 0 2px 0 var(--pq-teal-light),
        inset 0 -2px 0 var(--pq-teal-dark);
    }
    .cq-pbtn.teal:hover:not(:disabled) {
      background: #358f8f;
    }

    .cq-pbtn.primary {
      background: var(--pq-coral);
      color: var(--pq-cream-hi);
      text-shadow: 0 1px 0 var(--pq-ink);
      box-shadow:
        0 3px 0 var(--pq-ink),
        inset 0 2px 0 var(--pq-coral-light),
        inset 0 -2px 0 var(--pq-coral-dark);
    }
    .cq-pbtn.primary:hover:not(:disabled) {
      background: #d66750;
    }

    .cq-pbtn.ghost {
      background: transparent;
      border-color: var(--pq-wood-dark);
      box-shadow: none;
      color: var(--pq-ink-soft);
      padding: 6px 10px;
      font-size: 12px;
    }
    .cq-pbtn.ghost:hover:not(:disabled) {
      background: rgba(125, 82, 48, 0.14);
      color: var(--pq-ink);
      box-shadow: none;
      transform: none;
    }
    .cq-pbtn.ghost:focus-visible {
      outline: 3px solid var(--pq-brass);
      outline-offset: 2px;
      background: rgba(240, 197, 99, 0.25);
      box-shadow: none;
    }

    /* Page dots */
    .cq-dots {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .cq-dot {
      width: 12px;
      height: 12px;
      padding: 0;
      border-radius: 3px;
      background: var(--pq-cream-deep);
      border: 2px solid var(--pq-ink);
      cursor: pointer;
      transition: transform 0.1s ease, background-color 0.12s ease;
    }
    .cq-dot:hover {
      background: var(--pq-brass);
    }
    .cq-dot:focus-visible {
      outline: 3px solid var(--pq-brass);
      outline-offset: 2px;
    }
    .cq-dot.active {
      background: var(--pq-coral);
      width: 22px;
      box-shadow: inset 0 2px 0 var(--pq-coral-light);
    }

    /* Tactile 3D pixel keycap */
    .cq-keycap-3d {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 34px;
      height: 32px;
      padding: 0 8px;
      background: #fff9ea;
      border: 2.5px solid var(--pq-ink);
      border-radius: 5px;
      box-shadow: 0 4px 0 var(--pq-ink), inset 0 2px 0 #ffffff, inset 0 -2px 0 #d9c499;
      font-family: var(--pq-font-head);
      font-weight: 900;
      font-size: 13px;
      color: var(--pq-ink);
      transition: transform 0.1s ease, background-color 0.1s ease, box-shadow 0.1s ease;
    }
    .cq-keycap-3d.wide {
      min-width: 82px;
      font-size: 11px;
      letter-spacing: 0.6px;
    }
    .cq-keycap-3d.pressed {
      background: #ffe08a;
      transform: translateY(3px);
      box-shadow: 0 1px 0 var(--pq-ink), inset 0 1px 0 #fff7d6;
    }
    .cq-keycap-3d.sm {
      min-width: 26px;
      height: 24px;
      padding: 0 4px;
      font-size: 11px;
      border-width: 2px;
      box-shadow: 0 3px 0 var(--pq-ink), inset 0 1px 0 #ffffff;
    }
  `;
  document.head.appendChild(style);
}
