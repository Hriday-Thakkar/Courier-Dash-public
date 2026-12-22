import { Settings } from "./Settings.js";
import { GameAction } from "./GameAction.js";
import { GameMap } from "./GameMap.js";
import { InputManager } from "./InputManager.js";
import { ResourceManager } from "./ResourceManager.js";
import { SoundManager } from "./SoundManager.js";
import { CreatureState } from "./sprites/Creature.js";

export const GRAVITY: number = 0.002;

export enum STATE {
    Loading,
    Menu,
    Running,
    Finished,
}

export class GameManager {
    resources: ResourceManager; //the resovoir of all loaded resources
    map: GameMap; //the current state of the game
    inputManager: InputManager; //mappings between user events (keyboard, mouse, etc.) and game actions (run-left, jump, etc.)
    settings: Settings;
    soundManager: SoundManager; //a player for background music and event sounds
    oldState: STATE;
    gameState: STATE; //the different possible states the game could be in (loading, menu, running, finished, etc.)
    level: number;
    moveRight: GameAction;
    moveLeft: GameAction;
    jump: GameAction;
    menuSound: p5.SoundFile;

    constructor() {
        this.level = 0;
        this.oldState = STATE.Loading;
        this.gameState = STATE.Loading;
        this.resources = new ResourceManager("assets/assets.json");
        this.inputManager = new InputManager();
        this.settings = new Settings();
        this.soundManager = new SoundManager();
        this.moveRight = new GameAction();
        this.moveLeft = new GameAction();
        this.jump = new GameAction();
    }

    draw() {
        switch (this.gameState) {
            case STATE.Running: {
                this.map.draw();
                break;
            }
            case STATE.Menu: {
                this.map.draw();
                //this.settings.draw();
                this.settings.showMenu();
                break;
            }
            case STATE.Loading: {
                break;
            }
            case STATE.Finished: {
                this.map.draw();
                push();
                noStroke();
                fill(0, 180);
                rect(0, 0, 800, 600);
                fill(255);
                textAlign(CENTER, CENTER);
                textSize(48);
                text("GAME OVER", 400, 260);
                textSize(28);
                text("Final Score: " + this.map.score, 400, 310);
                textSize(20);
                text("Press SPACE to reset, then M to play again", 400, 350);
                pop();
                break;
            }
            default: {
                //should never happen
                console.error("IMPOSSIBLE STATE IN GAME");
                break;
            }
        }
    }

    update() {
        switch (this.gameState) {
            case STATE.Running: {
                this.map.update();
                this.inputManager.checkInput();
                this.processActions();
                if (this.map.gameOver) {
                    this.gameState = STATE.Finished;
                }
                break;
            }
            case STATE.Menu: {
                break;
            }
            case STATE.Loading: {
                if (this.resources.isLoaded()) {
                    //now setup the first map
                    this.map = new GameMap(this.level, this.resources, this.settings);
                    this.settings.setMusic(this.resources.getLoad("music"));
                    this.menuSound = this.resources.getLoad("menu");
                    //this.map.player.setVelocity(1,1);
                    this.inputManager.setGameAction(this.moveRight, RIGHT_ARROW);
                    this.inputManager.setGameAction(this.moveLeft, LEFT_ARROW);
                    this.inputManager.setGameAction(this.jump, 32);
                    this.oldState = STATE.Running;
                    this.gameState = STATE.Menu;
                }
                break;
            }
            case STATE.Finished: {
                this.inputManager.checkInput();
                if (this.jump.isBeginPress()) {
                    this.map.resetGame();
                    this.oldState = STATE.Running;
                    this.gameState = STATE.Menu;
                    this.settings.showMenu();
                }
                break;
            }
            default: {
                //should never happen
                console.error("IMPOSSIBLE STATE IN GAME");
                break;
            }
        }
    }

    processActions() {
        const vel = this.map.player.getVelocity();
        vel.x = 0;
        if (this.moveRight.isPressed() && this.map.player.getState() == CreatureState.NORMAL) {
            vel.x = this.map.player.getMaxSpeed();
        }
        if (this.moveLeft.isPressed() && this.map.player.getState() == CreatureState.NORMAL) {
            vel.x = -this.map.player.getMaxSpeed();
        }
        this.map.player.setVelocity(vel.x, vel.y);
        if (this.jump.isPressed() && this.map.player.getState() == CreatureState.NORMAL) {
            this.map.player.jump(false);
        }
    }

    toggleFullScreen() {
        this.settings.toggleFullScreen();
    }

    toggleMenu() {
        if (this.settings.playEvents && this.menuSound) {
            this.menuSound.play();
        }
        if (this.gameState == STATE.Menu) {
            this.gameState = this.oldState;
            if (this.gameState != STATE.Menu) {
                this.settings.hideMenu();
            } else {
                this.settings.showMenu();
            }
        } else {
            this.oldState = this.gameState;
            this.gameState = STATE.Menu;
            this.settings.showMenu();
        }
    }
}
