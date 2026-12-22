export interface LevelMeta {
  num: number;
  title: string;
  hudTag: string;
}

export const LEVEL_META: Record<'home' | 'bus_stop' | 'on_bus' | 'event' | 'arrival', LevelMeta> = {
  home: { num: 1, title: 'Level 1: Pack and Leave Home', hudTag: 'L1' },
  bus_stop: { num: 2, title: 'Level 2: Catch the Bus', hudTag: 'L2' },
  on_bus: { num: 3, title: 'Level 3: Travel in the Bus', hudTag: 'L3' },
  event: { num: 4, title: 'Level 4: The Unexpected', hudTag: 'L4' },
  arrival: { num: 5, title: 'Level 5: Reach Campus', hudTag: 'L5' }
};

/** Brief non-blocking title card shown when entering each level. */
export function showLevelTitleCard(
  container: HTMLElement,
  stage: keyof typeof LEVEL_META,
  situationLabels: string[] = []
): () => void {
  const meta = LEVEL_META[stage];
  const card = document.createElement('div');
  card.style.cssText = `
    position: fixed;
    left: 50%;
    top: 42%;
    transform: translate(-50%, -50%);
    z-index: 65;
    background: rgba(246, 236, 212, 0.96);
    border: 3px solid #2b211a;
    box-shadow: 0 5px 0 #2b211a, inset 0 2px 0 #fff9ea;
    border-radius: 6px;
    padding: 12px 22px;
    text-align: center;
    font-family: "Courier New", Courier, monospace;
    color: #2b211a;
    pointer-events: auto;
    cursor: pointer;
    transition: opacity 0.25s ease;
    max-width: min(440px, 88vw);
  `;
  const sub =
    situationLabels.length > 0
      ? `<div style="margin-top:5px;font-size:11px;color:#8c4128;font-weight:bold;">${situationLabels.join(' · ')}</div>`
      : '';
  card.innerHTML = `
    <div style="font-size:11px;font-weight:bold;color:#1e5858;letter-spacing:1px;">MISSION: CAMPUS</div>
    <div style="font-size:clamp(15px,2.4vw,20px);font-weight:bold;margin-top:2px;">${meta.title}</div>
    ${sub}
  `;
  container.appendChild(card);

  let removed = false;
  const dismiss = () => {
    if (removed) return;
    removed = true;
    card.style.opacity = '0';
    setTimeout(() => card.remove(), 260);
  };
  card.addEventListener('pointerdown', dismiss);
  const timer = window.setTimeout(dismiss, 1850);
  return () => {
    window.clearTimeout(timer);
    card.remove();
    removed = true;
  };
}
