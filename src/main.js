import Phaser from 'phaser';
import './style.css';
import { BoardScene } from './scenes/board-scene.js';
import { mountHud } from './ui/hud.js';

const root = document.getElementById('game-root');

export function createGame() {
  const boardScene = new BoardScene();
  mountHud(boardScene);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: root,
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: '#0d3b49',
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [boardScene],
  });

  return { game, boardScene };
}

createGame();
