export class Settings {
    public playMusic: boolean;
    public playEvents: boolean;

    music: p5.SoundFile;

    menu: p5.Element;
    full: p5.Element;

    constructor() {
        this.playMusic = false;
        this.playEvents = true;
        this.menu = createDiv();
        this.menu.style("background-color", "rgba(0,0,0,0.75)");
        this.menu.style("overflow-y", "auto");
        this.menu.position(30, 30);

        const instructions = createDiv(
            "<h3 style='margin:4px 0 8px 0; color:#ffffff; font-family:sans-serif;'>How to Play</h3>" +
                "<p style='margin:2px 0; color:#eeeeee; font-family:sans-serif; font-size:14px;'>Move: <b>Left Arrow</b> / <b>Right Arrow</b> &nbsp;&nbsp; Jump: <b>Space</b></p>" +
                "<p style='margin:2px 0; color:#eeeeee; font-family:sans-serif; font-size:14px;'>Menu: <b>M</b> &nbsp;&nbsp; Fullscreen: <b>Esc</b></p>" +
                "<p style='margin:2px 0 10px 0; color:#eeeeee; font-family:sans-serif; font-size:14px;'>Game Over? Press <b>Space</b> to reset and return to the menu, then <b>M</b> to start playing again.</p>" +
                "<p style='margin:2px 0; color:#eeeeee; font-family:sans-serif; font-size:14px;'>Collect parcels for points. Score again within 3 seconds to build a combo multiplier.</p>" +
                "<p style='margin:2px 0; color:#eeeeee; font-family:sans-serif; font-size:14px;'>Avoid enemies, or jump on them to stomp them.</p>" +
                "<p style='margin:2px 0 10px 0; color:#eeeeee; font-family:sans-serif; font-size:14px;'>Reach the delivery locker to complete the route. You have 3 lives.</p>"
        );
        this.menu.child(instructions);

        const music = createCheckbox("Play Music", this.playMusic);
        music.changed(this.togglePlayMusic.bind(this));
        this.styleSettingRow(music);
        this.menu.child(music);
        const events = createCheckbox("Play Event Sounds", true);
        events.changed(this.toogleEventSounds.bind(this));
        this.styleSettingRow(events);
        this.menu.child(events);
        this.full = createCheckbox("Full Screen", false);
        this.full.changed(this.toggleFullScreen.bind(this));
        this.styleSettingRow(this.full);
        this.menu.child(this.full);
        this.menu.hide();
    }

    //gives one settings checkbox row a white background/black text so it stays readable
    //against the menu's dark background; the checkbox's behavior is untouched.
    styleSettingRow(row: p5.Element) {
        row.style("background-color", "#ffffff");
        row.style("color", "#000000");
        row.style("padding", "4px 8px");
    }

    showMenu() {
        const scaleFactor = min(width / 800, height / 600);
        this.menu.size(800 * scaleFactor - 60, 600 * scaleFactor - 60);
        this.menu.show();
    }

    hideMenu() {
        this.menu.hide();
    }

    toggleFullScreen() {
        fullscreen(!fullscreen());
    }

    togglePlayMusic() {
        this.playMusic = !this.playMusic;
        if (this.playMusic) {
            this.music.setLoop(true);
            this.music.playMode("restart");
            this.music.play();
        } else {
            this.music.stop();
        }
    }

    setMusic(m: p5.SoundFile) {
        this.music = m;
    }

    toogleEventSounds() {
        this.playEvents = !this.playEvents;
    }
}
