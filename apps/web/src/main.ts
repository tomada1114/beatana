import * as Phaser from "phaser";

import { createSessionDay } from "./daily/daily.js";
import { selectPlatform } from "./platform/select.js";
import { BattleScene } from "./scenes/BattleScene.js";
import { BootScene } from "./scenes/BootScene.js";
import { CreditsScene } from "./scenes/CreditsScene.js";
import { InterludeScene } from "./scenes/InterludeScene.js";
import { ResultScene } from "./scenes/ResultScene.js";
import { TitleScene } from "./scenes/TitleScene.js";
import { WeaponSelectScene } from "./scenes/WeaponSelectScene.js";
import { colors, layout } from "./theme/tokens.js";

document.body.style.backgroundColor = colors.bg.css;

// init() never rejects: a portal SDK that fails or times out falls back to local itself.
const platform = await selectPlatform();
await platform.init();

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: layout.designWidth,
  height: layout.designHeight,
  backgroundColor: colors.bg.css,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [
    new BootScene(platform),
    new TitleScene(
      platform,
      createSessionDay(() => new Date()),
    ),
    new WeaponSelectScene(),
    new BattleScene(platform),
    new InterludeScene(),
    new ResultScene(platform),
    new CreditsScene(),
  ],
});
