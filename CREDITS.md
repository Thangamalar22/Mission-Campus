# Mission: Campus — Credits & Asset Sources

All visual art, animations, procedural audio, and game code in **Mission: Campus** are original works created specifically for this project. No art or sprites were copied from external packs or reference images.

## Original Pixel Art & Visuals
- **Home room (Stage 1)**: Cut-away 2:1 isometric bedroom & living area, bed, desk, dresser, bookshelf, sofa, side table & vintage radio, rugs, window weather view, and exit door — procedurally rendered in `src/game/art/homeArt.ts` (MIT).
- **Bus Stop & Town (Stage 2 & Main Menu backdrop)**: Running-bond cobbled pavement, curb, crosswalk, 4 shops with striped scalloped awnings, swaying trees, planters, vintage streetlamps, bus shelter, puddles, rain, and the cream-and-teal isometric bus — procedurally rendered in `src/game/art/busStopArt.ts` and `src/game/art/busArt.ts` (MIT).
- **On the Bus Interior (Stage 3)**: Scrolling city skyline, bus interior, seats, poles, swaying hand straps, bell cord, stop signs, and conductor sprites — procedurally rendered in `src/game/art/busInteriorArt.ts` (MIT).
- **Unexpected Event Street (Stage 4)**: Side-scrolling street, stopped bus, smoke puffs, auto-rickshaw stand, barriers, diversion signs, and vehicles — procedurally rendered in `src/game/art/eventArt.ts` (MIT).
- **Arrival & Courtyard (Stage 5)**: Brick college entrance, wrought-iron gate, guard booth, visitor register desk, campus tower clock, muddy patches, directory signboard, bench, and 3 academic doors — procedurally rendered in `src/game/art/arrivalArt.ts` (MIT).
- **Animated Characters & HUD Icons**: 4 playable commuters (`Maya`, `Arjun`, `Elena`, `Arthur`), campus/town NPCs, striped umbrellas, and all 16×16 backpack & HUD pixel icons — procedurally drawn in `src/game/art/sprites.ts` and `src/game/art/uiIcons.ts` (MIT).

## Audio
- **Sound effects & rain ambience**: Synthesized dynamically at runtime with the Web Audio API in `src/game/audio.ts` — no external audio files (MIT).

## Fonts & Styling
- **UI typography**: System monospace stack (`"Courier New", Courier, monospace`) for crisp cross-platform readability with zero external font downloads.

## Open-Source Libraries
- **Phaser 3** (`phaser`) — MIT License — https://phaser.io
- **Vite** (`vite`) — MIT License — https://vitejs.dev
- **TypeScript** (`typescript`) — Apache-2.0 License — https://www.typescriptlang.org
