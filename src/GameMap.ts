import { Player } from "./sprites/Player.js";
import { ResourceManager } from "./ResourceManager.js";
import { Sprite } from "./sprites/Sprite.js";
import { GRAVITY } from "./GameManager.js";
import { Creature, CreatureState } from "./sprites/Creature.js";
import { Heart, Music, PowerUp, Star } from "./sprites/PowerUp.js";
import { Settings } from "./Settings.js";

export const STARTING_LIVES = 3;
export const LIFE_LOST_MESSAGE_DURATION = 1200; //milliseconds

const LIVES_HUD_X = 10;
const LIVES_HUD_Y = 10;
const LIVES_HUD_W = 130;
const LIVES_HUD_H = 56;

export function computeParallaxX(
    offsetX: number,
    myW: number,
    mapWidth: number,
    bgWidth: number
): number {
    const denominator = myW - mapWidth;
    if (denominator === 0) return 0;
    return Math.trunc((offsetX * (myW - bgWidth)) / denominator);
}

export const STAR_POINTS = 100;
export const ENEMY_DEFEAT_POINTS = 200;
export const COMBO_WINDOW_MS = 3000;
export const MAX_COMBO_MULTIPLIER = 5;

export class GameMap {
    tiles: p5.Image[][];
    tile_size: number;
    sprites: Sprite[];
    player: Player;
    background: p5.Image[];
    width: number; //height and width in tiles
    height: number;
    level: number;
    resources: ResourceManager;
    settings: Settings;
    prize: p5.SoundFile;
    music: p5.SoundFile;
    boop: p5.SoundFile;
    hurt: p5.SoundFile;
    delivery: p5.SoundFile;
    lives: number;
    gameOver: boolean;
    lifeLostMessageTime: number;

    //score persists across death/level-change; only resetScoring() (via resetGame()) clears it
    score: number;
    comboMultiplier: number;
    comboTimer: number; //ms remaining in the current combo window; 0 means the combo is inactive

    constructor(level: number, resources: ResourceManager, settings: Settings) {
        this.settings = settings;
        this.level = level;
        this.resources = resources;
        this.score = 0;
        this.lives = STARTING_LIVES;
        this.gameOver = false;
        this.lifeLostMessageTime = 0;
        this.initialize();
    }

    //fully resets the game: score, combo, lives, level, and the map itself
    resetGame() {
        this.resetScoring();
        this.lives = STARTING_LIVES;
        this.gameOver = false;
        this.lifeLostMessageTime = 0;
        this.level = 0;
        this.initialize();
    }

    initialize() {
        //initialize() runs on first load, on death, and on level change: the combo resets
        //every time, but this.score is left untouched so it survives death/level changes.
        this.resetCombo();
        this.prize = this.resources.getLoad("prize");
        this.music = this.resources.getLoad("music");
        this.boop = this.resources.getLoad("boop2");
        this.hurt = this.resources.getLoad("hurt");
        this.delivery = this.resources.getLoad("delivery");
        this.sprites = [];
        this.background = []; //this.resources.get("background");
        this.tile_size = this.resources.get("TILE_SIZE");
        const mappings = this.resources.get("mappings");
        let map = this.resources.getLoad(this.resources.get("levels")[this.level]);
        if (!map) {
            this.level = 0;
            map = this.resources.getLoad(this.resources.get("levels")[this.level]);
        }
        const lines = [];
        let width = 0;
        let height = 0;
        map.forEach((line) => {
            if (!line.startsWith("#")) {
                //ignore comment lines
                if (line.startsWith("@")) {
                    const parts = line.split(" ");
                    switch (parts[0]) {
                        case "@parallax-layer": {
                            this.background.push(this.resources.getLoad(parts[1]));
                            break;
                        }
                        case "@music": {
                            this.music = this.resources.getLoad(parts[1]);
                            break;
                        }
                        default: {
                            console.warn("don't know how to handle this tag:" + parts[0]);
                            break;
                        }
                    }
                } else {
                    lines.push(line);
                    width = Math.max(width, line.length);
                }
            }
        });
        height = lines.length;
        this.width = width;
        this.height = height;
        this.tiles = [...Array(width)].map(() => Array(height));
        for (let y = 0; y < height; y++) {
            const line = lines[y];
            for (let x = 0; x < line.length; x++) {
                const ch = line.charAt(x);
                if (ch === " ") continue;
                //tiles are A-Z, sprites are a-z, 0-9, and special characters
                if (ch.match(/[A-Z]/)) {
                    //no need to look at mappings for tiles.
                    this.tiles[x][y] = this.resources.get(ch);
                } else {
                    const s = this.resources.get(mappings[ch]).clone();
                    s.setPosition(
                        this.tilesToPixels(x) + this.tile_size - s.getImage().width / 2,
                        this.tilesToPixels(y) + this.tile_size - s.getImage().height
                    );
                    if (ch == "0") {
                        //I don't like hard-coding in the character for the player.
                        this.player = s;
                    } else {
                        this.sprites.push(s);
                    }
                }
            }
        }
    }

    //resets the combo multiplier/timer only; score is untouched (see resetScoring)
    resetCombo() {
        this.comboMultiplier = 1;
        this.comboTimer = 0;
    }

    //clears all scoring state, including accumulated score. Called by resetGame() when the
    //player starts a new game after a Game Over.
    resetScoring() {
        this.score = 0;
        this.resetCombo();
    }

    //awards points for one scoring action, applying/advancing the combo multiplier.
    //Callers must only invoke this once per collection/defeat (see call sites).
    addScore(basePoints: number) {
        if (this.comboTimer > 0) {
            this.comboMultiplier = Math.min(this.comboMultiplier + 1, MAX_COMBO_MULTIPLIER);
        } else {
            this.comboMultiplier = 1;
        }
        this.score += basePoints * this.comboMultiplier;
        this.comboTimer = COMBO_WINDOW_MS;
    }

    tilesToPixels(x: number): number {
        return Math.floor(x * this.tile_size);
    }

    pixelsToTiles(x: number): number {
        return Math.floor(x / this.tile_size);
    }

    draw() {
        const myW = 800;
        const myH = 600;
        const mapWidth = this.tilesToPixels(this.width);
        const position = this.player.getPosition();
        let offsetX = myW / 2 - Math.round(position.x) - this.tile_size;
        offsetX = Math.min(offsetX, 0);
        offsetX = Math.trunc(Math.max(offsetX, myW - mapWidth));

        const offsetY = Math.trunc(myH - this.tilesToPixels(this.height));
        this.background.forEach((bg) => {
            const x = computeParallaxX(offsetX, myW, mapWidth, bg.width);
            const y = Math.trunc(myH - bg.height);
            image(bg, 0, 0, myW, myH, 0 - x, 0 - y, 800, 600);
        });

        const firstTileX = Math.trunc(this.pixelsToTiles(-offsetX));
        const lastTileX = Math.trunc(firstTileX + this.pixelsToTiles(myW) + 1);
        for (let y = 0; y < this.height; y++) {
            for (let x = firstTileX; x <= lastTileX; x++) {
                if (this.tiles[x] && this.tiles[x][y]) {
                    image(
                        this.tiles[x][y],
                        this.tilesToPixels(x) + offsetX,
                        this.tilesToPixels(y) + offsetY
                    );
                }
            }
        }

        image(
            this.player.getImage(),
            Math.trunc(Math.trunc(position.x) + offsetX),
            Math.trunc(Math.trunc(position.y) + offsetY)
        );

        this.sprites.forEach((sprite) => {
            const p = sprite.getPosition();
            image(
                sprite.getImage(),
                Math.trunc(Math.trunc(p.x) + offsetX),
                Math.trunc(Math.trunc(p.y) + offsetY)
            );
            if (sprite instanceof Creature && p.x + offsetX > 0 && p.x + offsetX < myW) {
                sprite.wakeUp();
            }
        });

        this.drawScoreHUD();
        this.drawLivesHUDPanel();
        this.drawLivesHUD();
        this.drawLifeLostMessage();
    }

    //draws score + combo in the top-right corner (top-left is reserved for the lives HUD)
    drawScoreHUD() {
        const margin = 10;
        const hasCombo = this.comboMultiplier > 1;

        const boxPadding = 8;
        const boxWidth = 170;
        //content bottom: score text ends ~margin+24; with combo, the timer bar ends at margin+53
        const contentBottom = margin + (hasCombo ? 53 : 24);
        const boxTop = margin - boxPadding;
        const boxHeight = contentBottom + boxPadding - boxTop;
        const boxRight = 800 - margin + boxPadding;

        push();
        noStroke();
        //dark, semi-transparent backdrop so the light text stays readable over light level backgrounds
        fill(0, 140);
        rect(boxRight - boxWidth - boxPadding, boxTop, boxWidth + boxPadding * 2, boxHeight);

        fill(255);
        textAlign(RIGHT, TOP);
        textSize(20);
        text("Score: " + this.score, 800 - margin, margin);

        if (hasCombo) {
            fill(255, 210, 60);
            textSize(16);
            text("Combo x" + this.comboMultiplier, 800 - margin, margin + 26);

            //a shrinking bar showing how much time is left in the combo window
            const barWidth = 100;
            const barHeight = 5;
            const barX = 800 - margin - barWidth;
            const barY = margin + 48;
            fill(80);
            rect(barX, barY, barWidth, barHeight);
            fill(255, 210, 60);
            rect(barX, barY, barWidth * (this.comboTimer / COMBO_WINDOW_MS), barHeight);
        }
        pop();
    }

    //the rounded backing card the lives readout sits on, in fixed screen space
    drawLivesHUDPanel() {
        push();
        noStroke();
        fill(18, 18, 28, 165);
        rect(LIVES_HUD_X, LIVES_HUD_Y, LIVES_HUD_W, LIVES_HUD_H, 12);
        pop();
    }

    //draws a "LIVES" title and one badge icon per remaining life
    drawLivesHUD() {
        const labelX = LIVES_HUD_X + 16;
        const labelY = LIVES_HUD_Y + 16;
        push();
        fill(190, 195, 210);
        noStroke();
        textSize(11);
        textStyle(BOLD);
        textAlign(LEFT, CENTER);
        text("LIVES", labelX, labelY);
        pop();

        // "badge" is the life HUD icon; "heart"/"heart1" is a separate sprite used as the
        // level exit (delivery locker), so the lives display must not load that key.
        const icon = this.resources.getLoad("badge");
        if (icon) {
            const size = 20;
            const spacing = 24;
            const heartsY = LIVES_HUD_Y + 38;
            for (let i = 0; i < this.lives; i++) {
                image(icon, labelX + i * spacing, heartsY - size / 2, size, size);
            }
        }
    }

    //briefly shows a "LIFE LOST" message after a non-fatal death
    drawLifeLostMessage() {
        if (this.lifeLostMessageTime <= 0) return;
        push();
        fill(255, 60, 60);
        noStroke();
        textAlign(CENTER, CENTER);
        textSize(36);
        text("LIFE LOST", 400, 80);
        pop();
    }

    isCollision(s1: Sprite, s2: Sprite): boolean {
        if (s1 == s2) return false;
        if (s1 instanceof Creature && (s1 as Creature).getState() != CreatureState.NORMAL)
            return false;
        if (s2 instanceof Creature && (s2 as Creature).getState() != CreatureState.NORMAL)
            return false;
        const pos1 = s1.getPosition().copy();
        const pos2 = s2.getPosition().copy();
        pos1.x = Math.round(pos1.x);
        pos1.y = Math.round(pos1.y);
        pos2.x = Math.round(pos2.x);
        pos2.y = Math.round(pos2.y);
        const i1 = s1.getImage();
        const i2 = s2.getImage();
        const val =
            pos1.x < pos2.x + i2.width &&
            pos2.x < pos1.x + i1.width &&
            pos1.y < pos2.y + i2.height &&
            pos2.y < pos1.y + i1.height;
        return val;
    }

    getSpriteCollision(s: Sprite): Sprite {
        for (const other of this.sprites) {
            if (this.isCollision(s, other)) {
                return other;
            }
        }
        return null;
    }

    checkPlayerCollision(p: Player, canKill: boolean) {
        if (p.getState() != CreatureState.NORMAL) return;
        const s = this.getSpriteCollision(p);
        if (s) {
            if (s instanceof Creature) {
                if (canKill) {
                    s.setState(CreatureState.DYING);
                    //safe from double-scoring: isCollision() ignores non-NORMAL creatures, so
                    //this branch can't fire again for the same creature until it respawns.
                    this.addScore(ENEMY_DEFEAT_POINTS);
                    if (this.settings.playEvents) {
                        this.boop.play();
                    }
                    const pos = s.getPosition();
                    p.setPosition(p.getPosition().x, pos.y - p.getImage().height);
                    p.jump(true);
                } else {
                    p.setState(CreatureState.DYING);
                }
            } else if (s instanceof PowerUp) {
                this.acquirePowerUp(s);
            }
        }
    }

    removeSprite(s: Sprite) {
        const i = this.sprites.indexOf(s);
        if (i > -1) this.sprites.splice(i, 1);
    }

    acquirePowerUp(p: PowerUp) {
        //removeSprite() runs before scoring, so this Star can't be found in another
        //collision check this frame (or any later one) and score again.
        this.removeSprite(p);
        if (p instanceof Star) {
            this.addScore(STAR_POINTS);
            if (this.settings.playEvents) {
                this.prize.play();
            }
        } else if (p instanceof Music) {
            // no-op: music notes collected but have no effect yet
        } else if (p instanceof Heart) {
            if (this.settings.playEvents) {
                this.delivery.play();
            }
            this.level += 1;
            this.initialize();
        }
    }

    getTileCollision(s: Sprite, newPos: p5.Vector) {
        const oldPos = s.getPosition();
        const fromX = Math.min(oldPos.x, newPos.x);
        const fromY = Math.min(oldPos.y, newPos.y);
        const toX = Math.max(oldPos.x, newPos.x);
        const toY = Math.max(oldPos.y, newPos.y);
        const fromTileX = this.pixelsToTiles(fromX);
        const fromTileY = this.pixelsToTiles(fromY);
        const toTileX = this.pixelsToTiles(toX + s.getImage().width - 1);
        const toTileY = this.pixelsToTiles(toY + s.getImage().height - 1);
        for (let x = fromTileX; x <= toTileX; x++) {
            for (let y = fromTileY; y <= toTileY; y++) {
                if (x < 0 || x >= this.tiles.length || this.tiles[x][y]) {
                    return createVector(x, y);
                }
            }
        }
        return null;
    }

    updateSprite(s: Sprite) {
        //update velocity due to gravity
        const oldVel = s.getVelocity();
        const newPos = s.getPosition().copy();

        if (!s.isFlying()) {
            oldVel.y = oldVel.y + GRAVITY * deltaTime;
            s.setVelocity(oldVel.x, oldVel.y);
        }

        //update the x part of position first
        newPos.x = newPos.x + oldVel.x * deltaTime;
        //see if there was a collision with a tile at the new location
        let point = this.getTileCollision(s, newPos);
        if (point) {
            if (oldVel.x > 0) {
                //moving to the right
                newPos.x = this.tilesToPixels(point.x) - s.getImage().width;
            } else if (oldVel.x < 0) {
                //moving to the left
                newPos.x = this.tilesToPixels(point.x + 1);
            }
            s.collideHorizontal();
        }
        s.setPosition(newPos.x, newPos.y);
        if (s instanceof Player) {
            this.checkPlayerCollision(s as Player, false);
        }

        //now update the y part of the position
        const oldY = newPos.y;
        newPos.y = newPos.y + oldVel.y * deltaTime;
        point = this.getTileCollision(s, newPos);
        if (point) {
            if (oldVel.y > 0) {
                newPos.y = this.tilesToPixels(point.y) - s.getImage().height;
            } else if (oldVel.y < 0) {
                newPos.y = this.tilesToPixels(point.y + 1);
            }
            s.collideVertical();
        }
        s.setPosition(newPos.x, newPos.y);
        if (s instanceof Player) {
            this.checkPlayerCollision(s as Player, oldY < newPos.y);
        }
    }

    update() {
        if (this.gameOver) return;
        if (this.lifeLostMessageTime > 0) {
            this.lifeLostMessageTime = Math.max(0, this.lifeLostMessageTime - deltaTime);
        }
        if (this.player.getState() == CreatureState.DEAD) {
            this.lives -= 1;
            if (this.lives <= 0) {
                this.gameOver = true;
            } else {
                this.lifeLostMessageTime = LIFE_LOST_MESSAGE_DURATION;
                if (this.settings.playEvents) {
                    this.hurt.play();
                }
                this.initialize(); //start the level over
            }
            return;
        }
        //Only reached while STATE.Running and the window is focused (see GameManager/Main),
        //so the combo timer naturally pauses whenever the menu is open or the tab is unfocused.
        if (this.comboTimer > 0) {
            this.comboTimer = Math.max(0, this.comboTimer - deltaTime);
            if (this.comboTimer === 0) {
                this.comboMultiplier = 1;
            }
        }
        this.updateSprite(this.player); //moves sprite within the game
        this.player.update(deltaTime); //updates the animation of the sprite

        this.sprites.forEach((sprite, index, obj) => {
            if (sprite instanceof Creature) {
                if (sprite.getState() == CreatureState.DEAD) {
                    //remove the sprite
                    obj.splice(index, 1);
                } else {
                    this.updateSprite(sprite);
                    sprite.update(deltaTime);
                }
            } else if (sprite instanceof PowerUp) {
                sprite.update(deltaTime);
            }
        });
    }
}
