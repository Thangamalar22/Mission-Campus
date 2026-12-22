import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './art/iso';
import { ArrivalScene } from './scenes/ArrivalScene';
import { BootScene } from './scenes/BootScene';
import { BusStopScene } from './scenes/BusStopScene';
import { EventScene } from './scenes/EventScene';
import { HomeScene } from './scenes/HomeScene';
import { MenuScene } from './scenes/MenuScene';
import { OnBusScene } from './scenes/OnBusScene';

export function createGameConfig(parent: HTMLElement): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    parent,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    backgroundColor: '#231c18',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: GAME_WIDTH,
      height: GAME_HEIGHT
    },
    render: {
      pixelArt: true,
      antialias: false,
      roundPixels: true
    },
    scene: [BootScene, MenuScene, HomeScene, BusStopScene, OnBusScene, EventScene, ArrivalScene]
  };
}
