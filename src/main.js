// 《年好！Nian Hao!》 · 主程序
// 规范见《已定决策清单》：画布 640×360，地块 32×32，只按整数倍放大
// 流程：创建角色 → 穿越 → 读取 data/game.json 和各城市文件 → 按区域（zone）进入 B 画的地图
//
// 文件分工：
//   data/game.json      起点区域、要读的城市文件、所有 NPC 精灵图的位置
//   data/<城市>.json    npcs（人物名字和精灵图）、zones（地图、站位、触发点、出口）、
//                       dialogues（对话步骤）、quizzes（误区题）、cards（服务卡）
//   assets/maps/...     B 的地图：bg 背景、fg 前景、layout.json 碰撞和坐标

import { playerFile } from './create.js';
import { CreateTravelerScene, QuickCheckScene } from './prologue.js';
import { StageMixin, MetroMixin } from './stage.js';
import { Ui2Mixin, loadUi2, mergeUi2 } from './ui2.js';
import { ReelsScene } from './reels.js';
import { CabinMixin, loadCabin, sitFile } from './cabin.js';

const GAME_W = 640;
const GAME_H = 360;
const TILE = 32;

// ===== B 调好以后，只改这两个数字 =====
const WALK_SPEED = 64;     // 移动速度：每秒多少像素（64 = 每秒 2 格）
const WALK_FRAME_MS = 140; // 走路动画：每帧多少毫秒（走快了，脚步也要快一点）
// =======================================

const FOLLOW_DIST = 34;  // 咩咩和玩家保持的距离（像素，约一格）
const STEP_PX = 4;       // 玩家每走多少像素留一个脚印
const TALK_RANGE = 44;   // 离 NPC 多近才能对话（像素）
const DEPTH_FG = 5000;   // 前景层（柜台、彩旗、灯笼隧道）要盖住所有人物
const DEPTH_FX = 6000;   // 气泡、顶头特效

// 色板（决策清单第 3 节）
const C = {
  brick: 0xA8443B, gold: 0xD5AE72, ivory: 0xE8D8B9, green: 0x40534B, coffee: 0x40332E,
  terracotta: 0xB96C4D, beige: 0xC8BCA5, cream: 0xF1E8D8, misty: 0x82959A
};
const CSS = { brick: '#A8443B', coffee: '#40332E', cream: '#F1E8D8', soft: '#5E4B43', gold: '#D5AE72', green: '#40534B', terracotta: '#B96C4D' };
const FONT = '"FusionPixel", "Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif';
// 缝合像素字体（index.html 的 @font-face 里叫 FusionPixel）。
// 读到了字体：字号只用 12 / 24 / 48（12 的整数倍才清晰），也不加粗；
// 读不到：用普通字体，按原来的字号显示，游戏照样能玩
let PIXEL_FONT = false;

// 精灵图帧号
const MIMI = { walk: { down: 4, left: 8, right: 12, up: 16 }, stand: { down: 0, left: 9, right: 13, up: 17 } };
const PLAYER = { walk: { down: 0, left: 4, right: 8, up: 12 }, stand: { down: 1, left: 5, right: 9, up: 13 } };
const EMOTE = { question: 0, heart: 1, smile: 2, dots: 3 };
// 咩咩大头像（assets/mimi/portrait/mimi_portrait_badges.json）
const FACE = { smile: 0, curious: 1, wink: 2, deadpan: 3, surprised: 4, happy: 5, worried: 6 };
const BADGES = ['shanghai', 'beijing', 'xian', 'chaoshan'];
const MINI_BADGE = { shanghai: [14, 36], beijing: [29, 36], xian: [14, 42], chaoshan: [29, 42] };

// ---------- 读数据的小工具：兼容「字符串」和「{en, zh}」两种写法 ----------
const en = v => (v == null ? '' : typeof v === 'string' ? v : (v.en ?? v.zh ?? ''));
const zh = v => (v && typeof v === 'object' ? (v.zh ?? '') : '');
// 玩家撞到路人时，路人头上冒的一句话（随机挑一句）
const BUMP_LINES = [
  { en: 'Hey, careful!', zh: '嘿，小心点！' },
  { en: 'Oops! Excuse me!', zh: '哎哟，借过借过！' },
  { en: "Careful! It's crowded!", zh: '小心！人多着呢！' },
  { en: 'Whoa, slow down!', zh: '哇，慢点走！' }
];
const isTrue = a => a === true || a === 'true' || a === '对' || a === 'T';

// ---------- 清晰度：画布按屏幕真实像素来画 ----------
const DPR = window.devicePixelRatio || 1;
function bestScale() {
  const r = Math.floor(Math.min(window.innerWidth * DPR / GAME_W, window.innerHeight * DPR / GAME_H));
  return Math.max(1, r);
}
let R = bestScale();

// =====================================================================
// 1. 读取所有数据和素材
// =====================================================================
class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    this.failed = [];
    this.load.on('loaderror', f => this.failed.push(f.src || f.key));
    this.load.json('game', 'data/game.json');
  }

  create() {
    this.cameras.main.setZoom(R).centerOn(GAME_W / 2, GAME_H / 2);
    this.add.text(GAME_W / 2, GAME_H / 2, 'Loading…', { fontFamily: FONT, fontSize: '14px', color: CSS.cream, resolution: R }).setOrigin(0.5);
    const game = this.cache.json.get('game');
    if (!game) return this.fail();

    // 第一轮：城市文件
    game.cities.forEach(path => this.load.json(path, path));
    // B 的透视场景（scenes_v1、beijing_v2）：坐标、路线、速度；后面的文件覆盖前面同名的场景
    this.stageFiles = [].concat(game.stages || []);
    this.stageFiles.forEach(path => this.load.json(path, path));
    this.uiFiles = [].concat(game.ui || []);
    this.uiFiles.forEach(path => { if (!this.stageFiles.includes(path)) this.load.json(path, path); });
    if (game.prologue) this.load.json('prologue', game.prologue);   // 序章：机舱、入境卡、生肖卡
    this.load.once('complete', () => this.loadAssets(game));
    this.load.start();
  }

  loadAssets(game) {
    const world = { npcs: {}, dialogues: {}, quizzes: {}, cards: {}, zones: {}, sprites: game.sprites || {}, start: game.start };
    game.cities.forEach(path => {
      const city = this.cache.json.get(path);
      if (!city) { this.failed.push(path); return; }
      (city.npcs || []).forEach(n => { world.npcs[n.id] = n; });
      Object.assign(world.dialogues, city.dialogues || {});
      Object.assign(world.quizzes, city.quizzes || {});
      Object.assign(world.cards, city.cards || {});
      Object.entries(city.zones || {}).forEach(([id, z]) => { world.zones[id] = { ...z, id, city: city.city }; });
    });
    if (this.failed.length) return this.fail();
    // 透视场景：区域里写 "stage": "bj2_street"，背景就用 B 的透视图
    const dirOf = path => path.replace(/[^/]*$/, '');
    world.stages = {};
    (this.stageFiles || []).forEach(path => {
      const pack = this.cache.json.get(path);
      if (!pack) return;
      (pack.scenes || []).forEach(s => { world.stages[s.id] = { ...s, _dir: dirOf(path) }; });
      if (pack.metro) world.metro = { ...pack.metro, _dir: dirOf(path) };
    });
    // B 的新界面（对话框、卡片、手机）
    this.uiPacks = (this.uiFiles || []).map(path => ({ json: this.cache.json.get(path), dir: dirOf(path) })).filter(p => p.json);
    this.uiPacks.forEach(p => mergeUi2(world, p.json, p.dir));
    Object.values(world.zones).forEach(z => {
      if (z.metro) { if (world.metro) z.bg = world.metro._dir + 'bg/scene_metro_car.png'; delete z.layout; return; }
      if (z.cabin) { z.bg = 'assets/prologue_v1/cabin/cabin_bg.png'; delete z.layout; return; }
      if (!z.stage) return;
      const st = world.stages[z.stage];
      if (!st) { this.failed.push(`区域 ${z.id} 的 stage「${z.stage}」不在 game.json 的 stages 文件里`); return; }
      z.bg = st._dir + st.bg;
      delete z.fg; delete z.layout;
    });
    if (this.failed.length) return this.fail();
    this.registry.set('world', world);

    const sheet = (key, path, w = 32, h = 48) => {
      if (!this.textures.exists(key)) this.load.spritesheet(key, path, { frameWidth: w, frameHeight: h });
    };
    const profile = this.registry.get('profile');
    // 测试用：网址带 ?zone=… 就跳过序章，用默认外观直接进地图
    const test = new URLSearchParams(location.search).get('zone');
    if (test && !profile.look) profile.look = { hair: 'short', hairColor: 'darkbrown', skin: 'medium', coat: 'coral' };
    if (test && !profile.name) profile.name = 'Alex';
    if (profile.look) sheet('player', playerFile(profile.look));
    if (profile.look) this.load.image('player_sit', sitFile(profile.look));
    world.prologue = this.cache.json.get('prologue');
    if (world.prologue) loadCabin(this, world.prologue, world);
    sheet('mimi', 'assets/mimi/mimi_sheet.png');
    sheet('mimi_portrait', 'assets/mimi/portrait/mimi_portrait_sheet.png', 48, 48);
    sheet('emotes', 'assets/sprites/emote_bubbles_v2.png', 16, 16);
    sheet('mimi_bonk_l', 'assets/mimi/bonk/mimi_bonk_left_sheet.png');
    sheet('mimi_bonk_r', 'assets/mimi/bonk/mimi_bonk_right_sheet.png');
    sheet('bonk_stars', 'assets/mimi/bonk/bonk_stars_sheet.png', 32, 16);
    sheet('bonk_impact', 'assets/mimi/bonk/bonk_impact_sheet.png', 16, 16);
    this.load.image('bonk_text', 'assets/mimi/bonk/bonk_text.png');
    if (profile.look) this.load.image('hit_face', `assets/mimi/bonk/player_hit_face_${profile.look.skin}.png`);
    BADGES.forEach(c => {
      this.load.image('badge_' + c, `assets/ui/badge/badge_${c}.png`);
      this.load.image('badge_mini_' + c, `assets/ui/badge/badge_mini_${c}.png`);
    });
    Object.entries(world.sprites).forEach(([key, path]) => sheet(key, path));
    // 透视场景里走动的路人（crowd_*）和脚下的影子
    const v1 = Object.values(world.stages).find(st => /scenes\/$/.test(st._dir));
    if (v1 || world.metro) this.load.image('stage_shadow', (v1 || world.metro)._dir + 'fx/shadow.png');
    Object.values(world.stages).forEach(st => (st.walkers || []).forEach(wk => {
      if (!world.sprites[wk.sheet]) sheet(wk.sheet, st._dir + 'crowd/' + wk.sheet + '.png');
    }));
    // 地铁过场：车厢、隧道、坐着的人、站着的人
    if (world.metro) {
      const m = world.metro, d = m._dir;
      this.load.image('metro_tunnel', d + 'bg/scene_metro_tunnel.png');
      (m.seated || []).concat([m.mimi_seat]).forEach(se => sheet(se.sheet, d + 'seated/' + se.sheet + '.png'));
      (m.standing || []).forEach(sd => sheet(sd.sheet, d + 'crowd/' + sd.sheet + '.png'));
    }
    (this.uiPacks || []).forEach(p => loadUi2(this, p.json, p.dir));
    Object.values(world.zones).forEach(z => {
      this.load.image(z.id + '_bg', z.bg);
      if (z.fg) this.load.image(z.id + '_fg', z.fg);
      if (z.layout) this.load.json(z.id + '_layout', z.layout);
    });
    if (!profile.look) {
      // 序章先开：刷视频只要它自己的几张图，先让玩家看到画面。
      // 其他章节的图（机舱、上海、北京……）等刷视频的图下完，再在后台慢慢下；进机舱前还没下完就显示 Loading
      this.registry.set('cfg', { R, font: FONT, enterGame: sc => enterGame(sc, world) });
      this.registry.set('assetsReady', false);
      this.load.once('complete', () => {
        if (this.failed.length) console.error('[年好] 读不到：\n' + [...new Set(this.failed)].join('\n'));
        this.registry.set('assetsReady', true);
      });
      let started = false;
      this.registry.set('startBackgroundLoad', () => { if (!started) { started = true; this.load.start(); } });
      this.scene.launch('Reels');
      return;
    }
    this.load.once('complete', () => {
      if (this.failed.length) return this.fail();
      // 序章（捏人 → 前测）要用的设置；前测结束时调用 enterGame 进地图
      this.registry.set('cfg', { R, font: FONT, enterGame: sc => enterGame(sc, world) });
      if (!profile.look) return this.scene.start('Reels');   // 序章：刷手机 → 吸入 → 捏人 → 前测 → 机舱
      this.makeAnims(world);
      this.scene.start('Zone', { zone: test && world.zones[test] ? test : world.start });
    });
    this.load.start();
  }

  makeAnims(world) {
    const a = this.anims;
    a.create({
      key: 'mimi-idle', repeat: -1, frames: [
        { key: 'mimi', frame: 0, duration: 500 }, { key: 'mimi', frame: 1, duration: 400 },
        { key: 'mimi', frame: 2, duration: 150 }, { key: 'mimi', frame: 3, duration: 400 }
      ]
    });
    ['down', 'left', 'right', 'up'].forEach(dir => {
      a.create({ key: 'mimi-' + dir, frameRate: 1000 / WALK_FRAME_MS, repeat: -1,
        frames: a.generateFrameNumbers('mimi', { start: MIMI.walk[dir], end: MIMI.walk[dir] + 3 }) });
      a.create({ key: 'player-' + dir, frameRate: 1000 / WALK_FRAME_MS, repeat: -1,
        frames: a.generateFrameNumbers('player', { start: PLAYER.walk[dir], end: PLAYER.walk[dir] + 3 }) });
    });
    Object.keys(world.sprites).forEach(k => a.create({ key: k + '-idle', frameRate: 3, repeat: -1,
      frames: a.generateFrameNumbers(k, { start: 0, end: 3 }) }));
    if (world.metro) (world.metro.seated || []).concat([world.metro.mimi_seat]).forEach(se => {
      if (!a.exists(se.sheet + '-idle')) a.create({ key: se.sheet + '-idle', frameRate: 3, repeat: -1, frames: a.generateFrameNumbers(se.sheet, { start: 0, end: 3 }) });
    });
    a.create({ key: 'bonk-stars', frameRate: 1000 / 150, repeat: -1, frames: a.generateFrameNumbers('bonk_stars', { start: 0, end: 3 }) });
    a.create({ key: 'bonk-impact', frameRate: 1000 / 150, frames: a.generateFrameNumbers('bonk_impact', { start: 0, end: 1 }) });
  }

  fail() {
    const list = [...new Set(this.failed)].join('\n') || 'data/game.json';
    this.add.rectangle(0, 0, GAME_W, GAME_H, C.coffee).setOrigin(0);
    this.add.text(40, 60, '⚠ 有文件读不到\n\n' + list + '\n\n检查文件名和位置是否正确。按 F12 看 Console 里的红字。',
      { fontFamily: FONT, fontSize: '12px', color: CSS.cream, resolution: R, wordWrap: { width: 560 } });
    console.error('[年好] 读不到：\n' + list);
  }
}

// =====================================================================
// 2. 一个区域（一张地图）
// =====================================================================
class ZoneScene extends Phaser.Scene {
  constructor() { super('Zone'); }

  init(data) {
    // 换地图时 Phaser 会重用同一个场景对象，上一张地图留下的状态要清掉
    this.leaving = false;
    this.exitWarned = null;
    this.keyChoice = null;
    this.debugG = null;
    this.debugT = null;
    this.zoneId = data.zone;
    this.stage = null;
    this.pA = null;
    this.metro = null;
    this.cabin = null;
    this.phoneC = null; this.phoneDim = null; this.phoneOpen = false;
    this.onKey = null; this.primary = null;
    this.input.setDefaultCursor('default');
    this.W = this.registry.get('world');
    this.profile = this.registry.get('profile');
    if (!this.registry.get('state')) {
      this.registry.set('state', { flags: {}, guesses: {}, badges: [], cards: [], hud: { date: '', goal: '' }, lang: 'en', showZh: false });
    }
    this.S = this.registry.get('state');
  }

  create() {
    const zone = this.W.zones[this.zoneId];
    if (!zone) return this.showError('找不到区域', `区域「${this.zoneId}」不在任何城市文件的 zones 里。`);
    this.zone = zone;
    this.stage = zone.stage ? this.W.stages[zone.stage] : null;
    this.layout = this.cache.json.get(this.zoneId + '_layout') || {};
    const size = this.layout.size || [GAME_W, GAME_H];
    this.mapW = size[0];
    this.mapH = size[1];
    this.tint = zone.tint ? parseInt(String(zone.tint).replace('#', '0x')) : null;

    // 两个镜头：main 拍地图（跟随玩家），uiCam 拍对话框（固定不动）
    this.worldLayer = this.add.layer();
    this.uiLayer = this.add.layer().setDepth(10000);
    const cam = this.cameras.main;
    cam.setZoom(R).setBounds(0, 0, this.mapW, this.mapH);
    this.uiCam = this.cameras.add(0, 0, GAME_W * R, GAME_H * R).setZoom(R).centerOn(GAME_W / 2, GAME_H / 2);
    cam.ignore(this.uiLayer);
    this.uiCam.ignore(this.worldLayer);

    if (zone.cabin) {
      // 序章：机舱（src/cabin.js）
      this.cabinBuild();
      cam.centerOn(GAME_W / 2, GAME_H / 2);
      this.bubble = this.w(this.add.sprite(0, 0, 'emotes', EMOTE.dots).setOrigin(0.5, 1).setVisible(false));
    } else if (zone.metro) {
      // 地铁过场（src/stage.js）
      this.metroBuild();
      cam.centerOn(GAME_W / 2, GAME_H / 2);
      this.bubble = this.w(this.add.sprite(0, 0, 'emotes', EMOTE.dots).setOrigin(0.5, 1).setVisible(false));
    } else if (this.stage) {
      // 透视场景（src/stage.js）：镜头不动，人物按远近缩放
      this.stageBuild();
      cam.centerOn(GAME_W / 2, GAME_H / 2);
      this.bubble = this.w(this.add.sprite(0, 0, 'emotes', EMOTE.dots).setOrigin(0.5, 1).setVisible(false).setDepth(DEPTH_FX));
      this.makeMarker();
    } else {
    this.w(this.add.image(0, 0, this.zoneId + '_bg').setOrigin(0).setDepth(0));
    // 前景层：默认盖住所有人物；也可以在区域里写 fgDepth（例如柜台前板的下边 y），
    // 这样站在柜台后面的人被挡住，站在柜台前面的人照常显示
    if (zone.fg) this.w(this.add.image(0, 0, this.zoneId + '_fg').setOrigin(0).setDepth(zone.fgDepth ?? DEPTH_FG));

    // 遮挡块：从背景图上「剪」一块盖在人物上面（例如牌楼的横梁），人走过门洞时就像在门下面穿过。
    // 写法：zone.overlays = [{ x, y, w, h }]，坐标用按 G 时看到的数字；可选 depth（默认盖住所有人）
    (zone.overlays || []).forEach(o => {
      this.w(this.add.image(0, 0, this.zoneId + '_bg').setOrigin(0).setCrop(o.x, o.y, o.w, o.h).setDepth(o.depth ?? DEPTH_FG));
    });

    // 玩家和咩咩
    const spawn = this.at(zone.spawn || 'player_spawn') || { x: 48, y: 200 };
    this.player = this.w(this.add.sprite(spawn.x, spawn.y, 'player', PLAYER.stand.down).setOrigin(0.5, 1));
    this.facing = zone.facing || 'down';
    this.player.setFrame(PLAYER.stand[this.facing]);
    this.placeNpcs();
    // 咩咩出现在玩家旁边一格：不能在墙里，也不能和 NPC 重叠
    const free = p => !this.wallAt(p.x, p.y) && !this.npcs.some(n => Math.abs(p.x - n.body.x) < 24 && Math.abs(p.y - n.body.y) < 16);
    const ms = [[-28, 0], [28, 0], [0, -24], [0, 24], [-28, 24], [28, 24], [-28, -24], [28, -24]]
      .map(([dx, dy]) => ({ x: spawn.x + dx, y: spawn.y + dy })).find(free) || spawn;
    this.mimi = this.w(this.add.sprite(ms.x, ms.y, 'mimi', 0).setOrigin(0.5, 1));
    this.mimi.play('mimi-idle');
    this.trail = [];
    this.bubble = this.w(this.add.sprite(0, 0, 'emotes', EMOTE.dots).setOrigin(0.5, 1).setVisible(false).setDepth(DEPTH_FX));
    this.makeMarker();
    if (this.tint) [this.player, this.mimi, ...this.npcs.map(n => n.body)].forEach(s => s.setTint(this.tint));

    cam.startFollow(this.player, true);
    }
    cam.fadeIn(300, 64, 51, 46);

    this.ui = this.u(this.add.container(0, 0));
    this.hud = this.u(this.add.container(0, 0));
    this.busy = false;
    this.mode = null;
    this.drawHud();

    this.keys = this.input.keyboard.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D');
    this.input.on('pointerdown', (pointer, over) => {
      if (over.length) return;
      if (this.busy) this.advance();
      else if (this.stage) this.stageClick(pointer);   // 透视场景：点地面走过去，点 NPC 上前说话
    });
    this.input.keyboard.on('keydown-SPACE', () => (this.busy ? this.advance() : this.stage ? this.stageTalkNearby() : this.talkToNearby()));
    this.input.keyboard.on('keydown-ENTER', () => this.advance());
    this.input.keyboard.on('keydown-T', () => this.keyChoice && this.keyChoice(true));
    this.input.keyboard.on('keydown-F', () => this.keyChoice && this.keyChoice(false));
    this.input.keyboard.on('keydown-G', () => this.toggleDebug());
    this.input.keyboard.on('keydown', ev => { if (this.onKey) this.onKey(ev); });   // 付款键盘等
    ['ONE', 'TWO', 'THREE', 'FOUR'].forEach((k, i) => this.input.keyboard.on('keydown-' + k, () => this.choiceGo && this.choiceGo[i] && this.choiceGo[i]()));
    this.input.keyboard.on('keydown-C', () => this.toggleLang());

    // 第一次进入这个区域时播放的对话
    const enterFlag = 'enter:' + this.zoneId;
    if (zone.enter && !this.S.flags[enterFlag]) {
      this.S.flags[enterFlag] = true;
      this.time.delayedCall(350, () => this.play(zone.enter));
    } else {
      this.showIdleHint();
    }
  }

  // 中英切换：英文模式整个界面只有英文；中文模式对话框里换成中文（按 C 或点左上角的按钮）
  toggleLang() {
    this.S.lang = this.S.lang === 'zh' ? 'en' : 'zh';
    this.S.showZh = this.S.lang === 'zh';
    this.drawHud();
    if (this.mode === 'line' && this.lastLine) this.showLine(this.lastLine);
    else if (this.mode === 'choice' && this.steps && this.steps[this.stepIndex] && this.steps[this.stepIndex].choose) this.showChoose(this.steps[this.stepIndex].choose);
  }

  // 放进地图层 / 界面层
  w(obj) { this.worldLayer.add(obj); return obj; }
  u(obj) { this.uiLayer.add(obj); return obj; }

  // 坐标：可以直接写 {x, y}，也可以写 layout.json 里的名字，例如 "player_spawn"、"npcs.0"、"interact_spots.sim_desk"
  at(ref) {
    if (!ref) return null;
    if (typeof ref === 'object' && 'x' in ref) return ref;
    let cur = this.layout;
    for (const part of String(ref).split('.')) {
      if (cur == null) return null;
      cur = Array.isArray(cur) && isNaN(part) ? cur.find(o => o.id === part) : cur[part];
    }
    return cur && 'x' in cur ? cur : null;
  }

  // ---------- 条件：flag 是剧情进度的小标记 ----------
  ok(rule) {
    const all = v => (v == null ? [] : Array.isArray(v) ? v : [v]);
    return all(rule.if).every(f => this.S.flags[f]) && !all(rule.unless).some(f => this.S.flags[f]);
  }

  // ---------- NPC ----------
  placeNpcs() {
    this.npcs = [];
    const put = (sprite, x, y) => {
      if (this.textures.exists(sprite)) return this.w(this.add.sprite(x, y, sprite, 0).setOrigin(0.5, 1).play(sprite + '-idle'));
      return this.w(this.add.rectangle(x, y, 24, 40, C.green).setOrigin(0.5, 1).setStrokeStyle(2, C.coffee)); // 还没有素材：占位方块
    };
    (this.zone.npcs || []).forEach(z => {
      const info = this.W.npcs[z.id] || {};
      const pos = this.at(z.at) || z;
      const body = put(z.sprite || info.sprite, pos.x, pos.y);
      this.npcs.push({ id: z.id, body, talk: z.talk || [], talkAt: this.at(z.talkAt), solid: z.solid !== false });
    });
    // 路人：不说话，只当背景
    let crowd = this.zone.crowd || [];
    if (crowd === 'layout') crowd = this.layout.crowd || [];
    crowd.forEach(c => this.npcs.push({ id: null, body: put(c.sprite || c.id, c.x, c.y), talk: [], solid: true }));
  }

  // ---------- 目标提示：地上一个发光的圈 + 跳动的 HERE ----------
  // 对话里写 { "goal": "…", "target": "npc:staff" }，target 可以是
  //   "npc:<id>"    走到这个 NPC 跟前（有 talkAt 就用 talkAt）
  //   "spot:<id>"   区域里的触发点（spots）
  //   "exit:<序号>"  出口，例如 "exit:0"
  //   {x, y}        直接写坐标（脚底位置）
  makeMarker() {
    const ring = this.add.graphics();
    ring.fillStyle(C.gold, 0.35).fillEllipse(0, 0, 30, 12);
    ring.lineStyle(2, C.gold, 1).strokeEllipse(0, 0, 30, 12);
    ring.lineStyle(1, C.cream, 1).strokeEllipse(0, 0, 20, 7);
    const label = this.text(0, -40, 'HERE', 11, CSS.cream, { fontStyle: 'bold', backgroundColor: '#B23A2E', padding: { x: 4, y: 2 } }).setOrigin(0.5, 1);
    const arrow = this.add.triangle(0, -34, -4, 0, 4, 0, 0, 5, C.brick).setOrigin(0.5, 0);
    this.markerRing = ring;
    this.marker = this.w(this.add.container(0, 0, [ring, label, arrow]).setDepth(DEPTH_FX - 1).setVisible(false));
    this.tweens.add({ targets: ring, scaleX: 1.25, scaleY: 1.25, alpha: 0.5, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({ targets: [label, arrow], y: '-=4', duration: 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    // 目标在画面外时，画面边上出现一个箭头指过去
    const eg = this.add.triangle(0, 0, 0, -7, 12, 0, 0, 7, C.brick).setStrokeStyle(1, C.cream);
    const et = this.text(0, 14, 'HERE', 9, CSS.cream, { backgroundColor: '#B23A2E', padding: { x: 3, y: 1 } }).setOrigin(0.5, 0);
    this.edgeArrow = this.u(this.add.container(0, 0, [eg, et]).setVisible(false));
    this.edgeArrowHead = eg;
    this.tweens.add({ targets: eg, scaleX: 1.2, scaleY: 1.2, duration: 450, yoyo: true, repeat: -1 });
    this.placeMarker();
  }

  updateEdgeArrow() {
    if (!this.edgeArrow) return;
    const pt = this.busy ? null : this.targetPoint(this.S.hud.target);
    const v = this.cameras.main.worldView;
    if (!pt || (pt.x > v.x + 8 && pt.x < v.right - 8 && pt.y - 30 > v.y && pt.y < v.bottom - 8)) return this.edgeArrow.setVisible(false);
    // 从画面中心指向目标，箭头贴在画面边上
    const cx = v.centerX, cy = v.centerY;
    const ang = Math.atan2(pt.y - cy, pt.x - cx);
    const hw = GAME_W / 2 - 22, hh = GAME_H / 2 - 30;
    const k = Math.min(hw / Math.abs(Math.cos(ang) || 1e-6), hh / Math.abs(Math.sin(ang) || 1e-6));
    this.edgeArrow.setPosition(GAME_W / 2 + Math.cos(ang) * k, GAME_H / 2 + Math.sin(ang) * k).setVisible(true);
    this.edgeArrowHead.setRotation(ang);
  }

  targetPoint(t) {
    if (!t) return null;
    if (typeof t === 'object') return t;
    const [kind, key] = String(t).split(':');
    if (kind === 'obj') {
      const o = (this.objs || []).find(o => o.id === key);
      return o ? o.talkAt : null;
    }
    if (kind === 'npc') {
      const n = this.npcs.find(n => n.id === key);
      return n ? (n.talkAt || { x: n.body.x, y: n.body.y + 10 }) : null;
    }
    const list = kind === 'spot' ? (this.zone.spots || []) : kind === 'exit' ? (this.zone.exits || []) : [];
    const item = kind === 'exit' ? list[Number(key) || 0] : list.find(sp => sp.id === key);
    if (!item) return null;
    const r = this.rectOf(item);
    const W = this.mapW || r.x + r.w, H = this.mapH || r.y + r.h;
    return { x: Phaser.Math.Clamp(r.x + r.w / 2, 18, W - 18), y: Phaser.Math.Clamp(r.y + r.h - 8, 48, H - 8) };
  }

  placeMarker() {
    if (!this.marker) return;
    const pt = this.targetPoint(this.S.hud.target);
    this.marker.setVisible(!!pt && !this.busy);
    if (pt) this.marker.setPosition(Math.round(pt.x), Math.round(pt.y)).setDepth(pt.y - 2);   // 比站在圈上的人低一点
  }

  talkRule(n) { return n.talk.find(r => this.ok(r)); }

  nearestNpc() {
    const p = this.player;
    let best = null, bestD = TALK_RANGE;
    this.npcs.forEach(n => {
      if (!this.talkRule(n)) return;
      const t = n.talkAt || n.body;
      const d = Phaser.Math.Distance.Between(p.x, p.y, t.x, t.y);
      if (d < bestD) { best = n; bestD = d; }
    });
    return best;
  }

  talkToNearby() {
    const n = this.nearestNpc();
    if (!n) return;
    if (n.talkAt == null) this.turnTo(n.body);
    this.play(this.talkRule(n).dialogue);
  }

  turnTo(t) {
    const dx = t.x - this.player.x, dy = t.y - this.player.y;
    this.facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  }

  // ---------- 碰撞 ----------
  // 墙：layout 里的 grid（'#' 不能走）或 walkable_area + blocked 矩形
  wallAt(x, y) {
    if (x < 0 || y < 0 || x >= this.mapW || y >= this.mapH) return true;
    const L = this.layout;
    if (L.grid) {
      const row = L.grid[Math.floor(y / TILE)];
      return !row || row[Math.floor(x / TILE)] !== '.';
    }
    const inRect = r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    if (L.blocked && L.blocked.some(inRect)) return true;
    return false;
  }

  // 玩家脚下一块 12×6 的区域碰到墙或 NPC 就不能走
  blockedFoot(x, y) {
    const pts = [[-6, -1], [6, -1], [-6, -6], [6, -6]];
    if (pts.some(([dx, dy]) => this.wallAt(x + dx, y + dy) && !this.exitAt(x + dx, y + dy))) return true;
    return this.npcs.some(n => n.solid && Math.abs(x - n.body.x) < 14 && Math.abs(y - n.body.y) < 8);
  }

  npcAtFoot(x, y) {
    return this.npcs.find(n => n.solid && Math.abs(x - n.body.x) < 14 && Math.abs(y - n.body.y) < 8);
  }

  // 撞到路人：路人轻轻一跳，头上冒一句「嘿！小心点！」。只对没有对话的路人生效，同一个人 3 秒内只说一次
  bumpNpc(n, time) {
    if (n.id || (n.bumpUntil && time < n.bumpUntil)) return;
    n.bumpUntil = time + 3000;
    const line = Phaser.Utils.Array.GetRandom(BUMP_LINES);
    const t1 = this.text(0, 0, this.S.lang === 'zh' ? line.zh : line.en, 11, CSS.coffee, { fontStyle: 'bold' }).setOrigin(0.5, 0);
    const t2 = null;
    const w = Math.max(t1.width, t2 ? t2.width : 0) + 12;
    const h = t1.height + (t2 ? t2.height + 1 : 0) + 8;
    const g = this.add.graphics();
    g.fillStyle(C.coffee, 1).fillRect(-w / 2 - 1, -1, w + 2, h + 2);
    g.fillStyle(C.ivory, 1).fillRect(-w / 2, 0, w, h);
    g.fillStyle(C.coffee, 1).fillTriangle(-4, h, 4, h, 0, h + 5);
    t1.setY(4); if (t2) t2.setY(5 + t1.height);
    const head = n.head ? n.head() : 58;
    const box = this.w(this.add.container(n.body.x, n.body.y - head - h, [g, t1, t2].filter(Boolean)).setDepth(DEPTH_FX));
    this.tweens.add({ targets: n.body, y: n.body.y - 3, duration: 90, yoyo: true });
    this.tweens.add({ targets: box, y: box.y - 4, alpha: { from: 1, to: 0 }, delay: 1300, duration: 400, onComplete: () => box.destroy() });
  }

  rectOf(s) {
    if (s.w != null) return s;
    const p = this.at(s.at) || s;           // 只有一个点：以这个点为中心，64×48 的范围
    return { x: p.x - 32, y: p.y - 40, w: 64, h: 48 };
  }

  inRect(x, y, r) { return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h; }

  exitAt(x, y) {
    return (this.zone.exits || []).find(e => this.inRect(x, y, this.rectOf(e)));
  }

  // ---------- 调试：按 G 显示碰撞框（红）、触发点（金）、出口（绿）、NPC 对话点（蓝） ----------
  toggleDebug() {
    if (this.debugG) {
      this.debugG.destroy(); this.debugG = null;
      this.debugT.destroy(); this.debugT = null;
      this.input.off('pointermove', this.debugMove, this);
      return;
    }
    // 鼠标指到哪里，左下角就显示那里的地图坐标和格子编号，方便改 layout.json
    this.debugT = this.u(this.text(8, 316, '', 11, '#ffffff', { backgroundColor: '#40332E', padding: { x: 4, y: 2 } }));
    this.debugMove = pointer => {
      const x = Math.floor(pointer.worldX), y = Math.floor(pointer.worldY);
      const col = Math.floor(x / TILE), row = Math.floor(y / TILE);
      this.debugT.setText(`x ${x}, y ${y}   ·   格子：第 ${row} 行，第 ${col} 列   ·   玩家脚下 x ${Math.round(this.player.x)}, y ${Math.round(this.player.y)}`);
    };
    this.input.on('pointermove', this.debugMove, this);
    const g = this.w(this.add.graphics().setDepth(DEPTH_FX + 1));
    const box = (r, color) => { g.fillStyle(color, 0.3).fillRect(r.x, r.y, r.w, r.h); g.lineStyle(1, color, 1).strokeRect(r.x, r.y, r.w, r.h); };
    const L = this.layout;
    if (L.grid) L.grid.forEach((row, ry) => [...row].forEach((ch, cx) => { if (ch !== '.') box({ x: cx * TILE, y: ry * TILE, w: TILE, h: TILE }, 0xff0000); }));
    (L.blocked || []).forEach(r => box(r, 0xff0000));
    (this.zone.spots || []).forEach(sp => box(this.rectOf(sp), 0xffcc00));
    (this.zone.exits || []).forEach(e => box(this.rectOf(e), 0x00cc66));
    (this.zone.overlays || []).forEach(o => box(o, 0x9966ff));
    if (this.stage) this.stageDebug(g);
    this.npcs.forEach(n => {
      if (n.solid) box({ x: n.body.x - 14, y: n.body.y - 8, w: 28, h: 16 }, 0xff0000);
      if (n.talk.length) { const t = n.talkAt || n.body; g.lineStyle(1, 0x3399ff, 1).strokeCircle(t.x, t.y, TALK_RANGE); }
    });
    this.debugG = g;
  }

  // ---------- 每一帧：走路、触发点、出口 ----------
  update(time, delta) {
    if (this.cabin) return;
    if (this.metro) return this.metroUpdate(time, delta);
    if (this.stage && this.pA) return this.stageUpdate(time, delta);
    if (this.busy || !this.player || this.leaving) return;
    const k = this.keys;
    let dx = 0, dy = 0, dir = null;
    if (k.LEFT.isDown || k.A.isDown) { dx = -1; dir = 'left'; }
    else if (k.RIGHT.isDown || k.D.isDown) { dx = 1; dir = 'right'; }
    else if (k.UP.isDown || k.W.isDown) { dy = -1; dir = 'up'; }
    else if (k.DOWN.isDown || k.S.isDown) { dy = 1; dir = 'down'; }

    const p = this.player;
    if (dir) {
      this.facing = dir;
      const step = WALK_SPEED * delta / 1000;
      const nx = p.x + dx * step, ny = p.y + dy * step;
      const bumped = this.npcAtFoot(nx, ny);
      if (bumped) this.bumpNpc(bumped, time);
      if (!this.blockedFoot(nx, ny)) {
        p.setPosition(nx, ny);
        const last = this.trail[this.trail.length - 1];
        if (!last || Phaser.Math.Distance.Between(last.x, last.y, nx, ny) >= STEP_PX) {
          this.trail.push({ x: nx, y: ny });
          if (this.trail.length > 200) this.trail.shift();
        }
      }
      if (p.anims.currentAnim?.key !== 'player-' + dir || !p.anims.isPlaying) p.play('player-' + dir);
    } else {
      p.anims.stop();
      p.setFrame(PLAYER.stand[this.facing]);
    }
    this.followMimi(delta);
    this.updateEdgeArrow();

    const near = this.nearestNpc();
    this.bubble.setVisible(!!near);
    if (near) this.bubble.setPosition(near.body.x, near.body.y - 50);

    [p, this.mimi, ...this.npcs.map(n => n.body)].forEach(o => o.setDepth(o.y));

    if (dir) this.checkSpots();
  }

  checkSpots() {
    const { x, y } = this.player;
    // 触发点：走进去自动播放对话
    const spots = this.zone.spots || [];
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      const flag = `spot:${this.zoneId}:${s.id || i}`;
      if ((s.once !== false && this.S.flags[flag]) || !this.ok(s)) continue;
      if (this.inRect(x, y, this.rectOf(s))) {
        this.S.flags[flag] = true;
        return this.play(s.dialogue);
      }
    }
    // 出口：条件满足就换地图，否则播放提示（例如「这里还没逛完」）
    const e = this.exitAt(x, y);
    if (!e) { this.exitWarned = null; return; }
    if (this.ok(e)) return this.goto(e.to);
    if (e.locked && this.exitWarned !== e) {
      this.exitWarned = e;
      this.play(e.locked, () => { this.player.x -= (this.facing === 'right' ? 10 : this.facing === 'left' ? -10 : 0); this.player.y -= (this.facing === 'down' ? 10 : this.facing === 'up' ? -10 : 0); });
    }
  }

  goto(zoneId) {
    if (this.leaving) return;
    this.leaving = true;
    this.busy = true;
    this.cameras.main.fadeOut(300, 64, 51, 46);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.restart({ zone: zoneId }));
  }

  // 咩咩跟随：离玩家超过一格才走，沿着玩家的脚印走；追上了就停下，转身面向玩家
  followMimi(delta) {
    const m = this.mimi, p = this.player;
    const dirOf = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'));
    const dist = Phaser.Math.Distance.Between(m.x, m.y, p.x, p.y);
    if (dist <= FOLLOW_DIST) {
      this.trail = this.trail.filter(t => Phaser.Math.Distance.Between(t.x, t.y, p.x, p.y) < 2);
      const face = dirOf(p.x - m.x, p.y - m.y);
      if (face === 'down') {
        if (m.anims.currentAnim?.key !== 'mimi-idle') m.play('mimi-idle');
      } else {
        m.anims.stop();
        m.setFrame(MIMI.stand[face]);
      }
      return;
    }
    const target = this.trail[0] || { x: p.x, y: p.y };
    const speed = WALK_SPEED * (dist > FOLLOW_DIST * 2 ? 1.4 : 1) * delta / 1000;
    const dx = target.x - m.x, dy = target.y - m.y;
    const len = Math.hypot(dx, dy);
    if (len <= speed) {
      m.setPosition(target.x, target.y);
      this.trail.shift();
    } else {
      m.setPosition(m.x + dx / len * speed, m.y + dy / len * speed);
    }
    const dir = dirOf(dx, dy);
    if (m.anims.currentAnim?.key !== 'mimi-' + dir || !m.anims.isPlaying) m.play('mimi-' + dir);
  }

  // =====================================================================
  // 3. 对话：一串「步骤」，一步一步播放
  // =====================================================================
  // 步骤类型（写在 dialogues 里）：
  //   { speaker, text, face }      一句台词；face = 咩咩的表情 smile/curious/wink/deadpan/surprised/happy/worried
  //   { subtitle: {en, zh} }       章节字幕（日期 · 距除夕 X 天 · 地点），同时更新左上角
  //   { notice: {zh, en} }         告示牌（中文），咩咩下一句帮玩家翻译
  //   { raise: "sh-q2" }           抛出说法：玩家先猜对或错，任务完成后才揭晓
  //   { reveal: "sh-q2" }          揭晓：Checked! + 答案 + 出处
  //   { card: "sh-c1" }            服务卡
  //   { teach: {zh, pinyin, en} }  教一句中文
  //   { task: {en, zh} }           模拟界面任务（还没做的先显示说明）
  //   { bonk: true }               咩咩顶头（点错时）
  //   { badge: "shanghai" }        获得城市徽章
  //   { goal: "…" }                更新左上角的「下一步」提示
  //   { set: "flag" }              记下剧情进度
  //   { goto: "bj-street" }        换到另一个区域
  //   { choose: [ {label:{en,zh}, run:"对话id"}, … ] }   玩家选一项，接着播放那一段对话（分支）
  //   { run: "对话id" }              直接接着播放另一段对话（分支汇合用）
  //   { phrase: {front:{en,zh}, back:{en,zh}} }    吉祥话卡：先看直译，翻面看真正意思
  play(id, onDone) {
    const steps = this.W.dialogues[id];
    if (!Array.isArray(steps)) return this.showError('找不到对话', `「${id}」不在 dialogues 里。`);
    this.steps = steps;
    this.stepIndex = -1;
    this.onDialogueDone = onDone;
    this.busy = true;
    this.bubble.setVisible(false);
    if (this.marker) this.marker.setVisible(false);
    if (this.edgeArrow) this.edgeArrow.setVisible(false);
    if (this.pA) { this.pA.goal = null; this.pA.onArrive = null; this.pA.moving = false; this.pA.scripted = false; }
    else if (!this.metro && !this.cabin) {
      this.player.anims.stop();
      this.player.setFrame(PLAYER.stand[this.facing]);
    }
    this.next();
  }

  next() {
    this.keyChoice = null;
    this.choiceGo = null;
    this.flipPhrase = null;
    this.pageNext = null;
    this.stepIndex += 1;
    const s = this.steps[this.stepIndex];
    if (!s) return this.endDialogue();
    if ((s.if || s.unless) && !this.ok(s)) return this.next();   // 有条件的步骤：条件不满足就跳过
    if (s.set) { [].concat(s.set).forEach(f => { this.S.flags[f] = true; }); return this.next(); }
    if (s.goal != null) {
      this.S.hud.goal = en(s.goal);
      this.S.hud.target = s.goal ? (s.target || null) : null;   // 地上的「HERE」光圈指向哪里
      this.drawHud();
      this.placeMarker();
      return this.next();
    }
    if (s.goto) { this.endDialogue(); return this.goto(s.goto); }
    if (s.run) return this.play(s.run, this.onDialogueDone);
    // B 的新界面（src/ui2.js）
    if (this.W.ui2) {
      if (s.screen && s.subtitle) return this.showChapter2(s);
      if (s.screen) return this.showScreen2(s);
      if (s.lucky) return this.showLucky2(s.lucky);
      if (s.station) return this.showStation2();
      if (s.phone === 'signup') return this.phoneSignup(s);
      if (s.border) return this.showBorder2();
      if (s.announce) return this.showAnnounce(s);
      if (s.attendant) return this.attendantWalk();
      if (s.arrival) return this.showArrival();
      if (s.zodiacCard) return this.showZodiacCard();
      if (s.walkTo && this.stage) return this.stageWalkTo(s.walkTo);
      if (s.wallet) return this.showWallet2(s);
      if (s.taxRefund) return this.showTaxRefund2(s);
      if (s.phone === 'pay') return this.phonePay(s);
      const qid = s.raise || s.quiz || s.reveal;
      const q = qid && this.W.quizzes[qid];
      if (q && q.card) {
        if (s.reveal) return this.showReveal2(qid, q);
        return this.showClaim2(qid, q, !!s.quiz);
      }
      if (s.card && this.W.ui2['service_' + s.card.replace(/-/g, '_')]) return this.showCard2(s.card);
      if (s.teach) return this.showTeach2(s.teach);
      if (s.badge) return this.showBadge2(s.badge);
    }
    if (s.choose) return this.showChoose(s.choose);
    if (s.phrase) return this.showPhrase(s.phrase);
    if (s.subtitle) return this.showSubtitle(s.subtitle);
    if (s.notice) return this.showNotice(s.notice);
    if (s.raise) return this.showRaise(s.raise);
    if (s.reveal) return this.showReveal(s.reveal);
    if (s.quiz) return this.showRaise(s.quiz, true);
    if (s.card) return this.showCard(s.card);
    if (s.teach) return this.showTeach(s.teach);
    if (s.task) return this.showTask(s.task);
    if (s.bonk) return this.doBonk();
    if (s.badge) return this.showBadge(s.badge);
    return this.showLine(s);
  }

  advance() {
    if (!this.busy) return;
    if (this.mode === 'walk' || this.mode === 'anim2') return;   // 主角在自己走 / 顶头动画中
    if (this.mode === 'subline') return this.subAdvance && this.subAdvance();
    if (this.mode === 'screen') return this.primary && this.primary();
    if (this.mode === 'line' && this.pageNext) return this.pageNext();
    if (this.mode === 'phrase' && this.flipPhrase) return this.flipPhrase();
    if (this.mode === 'panel' && this.pageNext) return this.pageNext();
    if (this.mode === 'line' || this.mode === 'subtitle' || this.mode === 'notice') this.next();
    else if (this.mode === 'panel') this.next();   // 卡片、揭晓、徽章：空格 = 继续
  }

  endDialogue() {
    if (this.closePhone) this.closePhone();
    this.clearUI();
    this.busy = false;
    this.mode = null;
    if (this.stage) this.stageAfterTalk();
    this.placeMarker();
    const cb = this.onDialogueDone;
    this.onDialogueDone = null;
    if (cb) cb();
    this.showIdleHint();
  }

  // ---------- 通用绘图（都画在界面层） ----------
  text(x, y, str, size, color, opts = {}) {
    if (PIXEL_FONT) {
      size = size >= 30 ? 48 : size >= 15 ? 24 : 12;
      opts = { ...opts };
      delete opts.fontStyle;
      opts.lineSpacing = Math.max(opts.lineSpacing || 0, 3);
    }
    return this.add.text(x, y, str, { fontFamily: FONT, fontSize: size + 'px', color, resolution: R, ...opts });
  }

  // 手账风边框：咖啡棕外框 → 米白边带 → 砖红细线 → 浅奶油纸面
  frame(x, y, w, h) {
    const g = this.add.graphics();
    g.fillStyle(C.coffee, 1).fillRect(x, y, w, h);
    g.fillStyle(C.ivory, 1).fillRect(x + 2, y + 2, w - 4, h - 4);
    g.fillStyle(C.brick, 1).fillRect(x + 6, y + 6, w - 12, h - 12);
    g.fillStyle(C.cream, 1).fillRect(x + 7, y + 7, w - 14, h - 14);
    return g;
  }

  panel(x, y, w, h, fill, line) {
    const g = this.add.graphics();
    g.fillStyle(line, 1).fillRect(x, y, w, h);
    g.fillStyle(fill, 1).fillRect(x + 2, y + 2, w - 4, h - 4);
    return g;
  }

  // 半透明遮罩：弹出卡片时用，同时先藏起左上角提示，免得挡住卡片
  dim() { this.hud.setVisible(false); return this.add.rectangle(0, 0, GAME_W, GAME_H, C.coffee, 0.45).setOrigin(0); }

  clearUI() {
    this.ui.removeAll(true);
    this.primary = null;
    if (this.hud) this.hud.setVisible(!this.phoneOpen && !this.cabin);   // 机舱里还没有日期，先不显示
    if (this.mimi && !this.phoneOpen) this.mimi.setVisible(true);
  }

  button(x, y, w, h, label, onClick, fill = C.cream) {
    const box = this.add.container(x, y);
    const g = this.add.graphics();
    const draw = f => { g.clear(); g.fillStyle(C.coffee, 1).fillRect(0, 0, w, h); g.fillStyle(f, 1).fillRect(2, 2, w - 4, h - 6); };
    draw(fill);
    const t = this.text(w / 2, h / 2 - 2, label, 13, CSS.coffee, { fontStyle: 'bold' }).setOrigin(0.5);
    const hit = this.add.rectangle(0, 0, w, h, 0, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => draw(C.gold));
    hit.on('pointerout', () => draw(fill));
    hit.on('pointerdown', onClick);
    box.add([g, t, hit]);
    return box;
  }

  // 头像：咩咩用 B 画的 48×48 表情大头像（马甲上叠迷你徽章）；其他 NPC 用小人上半身
  portrait(x, y, speakerId, face) {
    const items = [];
    if (speakerId === 'mimi') {
      items.push(this.panel(x, y, 56, 56, C.misty, C.coffee));
      items.push(this.add.image(x + 4, y + 4, 'mimi_portrait', FACE[face] ?? 0).setOrigin(0));
      this.S.badges.forEach(c => items.push(this.add.image(x + 4 + MINI_BADGE[c][0], y + 4 + MINI_BADGE[c][1], 'badge_mini_' + c).setOrigin(0)));
      return { items, w: 56 };
    }
    const info = this.W.npcs[speakerId] || {};
    if (!info.sprite || !this.textures.exists(info.sprite)) return { items, w: 0 };
    items.push(this.panel(x, y, 40, 42, C.misty, C.coffee));
    items.push(this.add.sprite(x + 4, y + 4, info.sprite, 0).setOrigin(0).setCrop(0, 0, 32, 35));
    return { items, w: 40 };
  }

  fill(str) { return String(str).replace(/\{name\}/g, this.profile.name); }

  // ---------- 一句台词 ----------
  showLine(line) {
    if (this.W.dialog2) return this.showLine2(line);
    this.clearUI();
    this.mode = 'line';
    this.lastLine = line;
    const x = 16, y = 248, w = 608, h = 100;
    this.ui.add(this.frame(x, y, w, h));
    const txt = en(line.text);
    const face = line.face || (/Checked!/.test(txt) ? 'wink' : /check it out/i.test(txt) ? 'curious' : 'smile');
    const pic = this.portrait(x + 11, y + 11, line.speaker, face);
    this.ui.add(pic.items);
    const tx = x + 11 + (pic.w ? pic.w + 10 : 6);
    const info = this.W.npcs[line.speaker];
    if (info) {
      const nameEn = en(info.name), nameZh = zh(info.name);
      const tag = this.text(tx + 8, y + 16, nameZh ? `${nameEn} • ${nameZh}` : nameEn, 11, CSS.cream, { fontStyle: 'bold' });
      this.ui.add([this.add.rectangle(tx, y + 14, tag.width + 16, 16, C.brick).setOrigin(0), tag]);
    }
    // 英文台词 + 下面一行中文字幕（按 C 键开关中文）
    const wrap = { width: x + w - 24 - tx, useAdvancedWrap: true };
    const body = this.text(tx, y + 36, this.fill(txt), 13, CSS.coffee, { wordWrap: wrap, lineSpacing: 1 });
    this.ui.add(body);
    const sub = this.fill(zh(line.text));
    if (sub && this.S.showZh !== false) this.ui.add(this.text(tx, y + 39 + body.height, sub, 10, CSS.soft, { wordWrap: wrap }));
    this.ui.add(this.continueHint(x + w - 18, y + h - 10));
    this.ui.add(this.text(x + w - 18, y + 12, this.S.showZh !== false ? 'C: 中文 on' : 'C: 中文 off', 8, CSS.soft).setOrigin(1, 0).setAlpha(0.6));
  }

  continueHint(x, y) {
    const hint = this.text(x, y, '▼ Space', 9, CSS.brick).setOrigin(1, 1).setAlpha(0.7);
    this.tweens.add({ targets: hint, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });
    return hint;
  }

  // ---------- 章节字幕 ----------
  showSubtitle(sub) {
    this.clearUI();
    this.mode = 'subtitle';
    // 「日期 · 距除夕 X 天 · 地点」：有日期就更新左上角；只有地点也可以
    const parts = en(sub).split(' · ');
    const hasDate = /\d{4}/.test(parts[0]);
    const top = hasDate ? parts.slice(0, 2).join('  ·  ') : '';
    const place = hasDate ? parts.slice(2).join(' · ') : parts.join(' · ');
    if (hasDate) { this.S.hud.date = parts.slice(0, 2).join(' · '); this.drawHud(); }
    this.hud.setVisible(false);
    this.ui.add(this.add.rectangle(0, 0, GAME_W, GAME_H, C.coffee, 0.82).setOrigin(0));
    this.ui.add(this.add.rectangle(GAME_W / 2, 182, 360, 1, C.gold).setOrigin(0.5));
    if (top) this.ui.add(this.text(GAME_W / 2, 150, top, 13, CSS.gold).setOrigin(0.5));
    this.ui.add(this.text(GAME_W / 2, 206, place, 20, CSS.cream, { fontStyle: 'bold' }).setOrigin(0.5));
    if (zh(sub)) this.ui.add(this.text(GAME_W / 2, 234, zh(sub), 11, CSS.gold).setOrigin(0.5).setAlpha(0.8));
    this.ui.add(this.continueHint(GAME_W - 24, GAME_H - 16));
  }

  // ---------- 告示牌（中文） ----------
  showNotice(n) {
    this.clearUI();
    this.mode = 'notice';
    this.ui.add(this.dim());
    const x = 150, y = 70, w = 340, h = 160;
    this.ui.add(this.panel(x, y, w, h, C.brick, C.coffee));
    this.ui.add(this.panel(x + 10, y + 10, w - 20, h - 20, C.cream, C.gold));
    this.ui.add(this.text(GAME_W / 2, y + h / 2, zh(n) || en(n), 18, CSS.brick, { fontStyle: 'bold', align: 'center', wordWrap: { width: w - 60, useAdvancedWrap: true } }).setOrigin(0.5));
    this.ui.add(this.continueHint(x + w - 14, y + h + 16));
  }

  // ---------- 抛出说法：先猜 ----------
  quiz(id) {
    const q = this.W.quizzes[id];
    if (!q) this.showError('找不到题目', `对话里写的是「${id}」，但 quizzes 里没有这个 id。`);
    return q;
  }

  showRaise(id, revealNow = false) {
    const q = this.quiz(id);
    if (!q) return;
    this.clearUI();
    this.mode = 'choice';
    // 说法长短不一：先排好文字，再按内容高度画框，避免中文字幕和提示叠在一起
    const x = 96, w = 448;
    const wrap = { width: w - 40, useAdvancedWrap: true };
    let qt = this.text(0, 0, '“' + en(q.question) + '”', 16, CSS.coffee, { wordWrap: wrap, lineSpacing: 3 });
    if (qt.height > 100) { qt.destroy(); qt = this.text(0, 0, '“' + en(q.question) + '”', 13, CSS.coffee, { wordWrap: wrap, lineSpacing: 3 }); }
    const sub = zh(q.question) && this.S.showZh !== false ? this.text(0, 0, zh(q.question), 11, CSS.soft, { wordWrap: wrap }) : null;
    const ask = this.text(0, 0, 'What do you think?  (T / F)', 11, CSS.soft);
    const textH = qt.height + (sub ? 6 + sub.height : 0) + 12 + ask.height;
    const h = 50 + textH + 16 + 40 + 20;
    const y = Math.max(8, Math.round((GAME_H - h) / 2) - 20);
    this.ui.add(this.dim());
    this.ui.add(this.frame(x, y, w, h));
    this.ui.add(this.text(x + 20, y + 18, '#ChinaTravel  ·  A POST SAYS…', 11, CSS.brick, { fontStyle: 'bold' }));
    let yy = y + 46;
    qt.setPosition(x + 20, yy); this.ui.add(qt); yy += qt.height;
    if (sub) { yy += 6; sub.setPosition(x + 20, yy); this.ui.add(sub); yy += sub.height; }
    yy += 12;
    ask.setPosition(x + 20, yy); this.ui.add(ask); yy += ask.height + 16;
    const pick = guess => {
      this.S.guesses[id] = guess;
      if (revealNow) return this.showReveal(id);
      this.next();
    };
    this.keyChoice = pick;
    this.ui.add(this.button(x + 40, yy, 170, 40, 'TRUE · 对', () => pick(true)));
    this.ui.add(this.button(x + 238, yy, 170, 40, 'FALSE · 错', () => pick(false)));
  }

  // ---------- 揭晓：Checked! ----------
  showReveal(id) {
    const q = this.quiz(id);
    if (!q) return;
    this.clearUI();
    this.mode = 'panel';
    const x = 80, y = 24, w = 480, h = 312;
    const truth = isTrue(q.answer);
    this.ui.add(this.dim());
    this.ui.add(this.frame(x, y, w, h));
    // 印章：CHECKED
    this.ui.add(this.panel(x + 20, y + 18, 120, 26, C.brick, C.coffee));
    this.ui.add(this.text(x + 80, y + 30, 'CHECKED!', 13, CSS.cream, { fontStyle: 'bold' }).setOrigin(0.5));
    this.ui.add(this.text(x + 152, y + 24, truth ? 'The post is TRUE.' : 'The post is FALSE.', 13, CSS.coffee, { fontStyle: 'bold' }));
    let yy = y + 54;
    const say = this.text(x + 20, yy, '“' + en(q.question) + '”', 11, CSS.soft, { wordWrap: { width: w - 40, useAdvancedWrap: true } });
    this.ui.add(say);
    yy += say.height + 8;
    // 玩家猜的对不对：对 = 墨绿 + ✓，错 = 赤陶 + ✗（不用红色，红色在春节语境里代表喜庆）
    if (id in this.S.guesses) {
      const right = this.S.guesses[id] === truth;
      this.ui.add(this.panel(x + 20, yy, 200, 22, right ? C.green : C.terracotta, C.coffee));
      this.ui.add(this.text(x + 30, yy + 4, right ? '✓  You guessed right!' : '✗  Not what you guessed', 11, CSS.cream, { fontStyle: 'bold' }));
      yy += 30;
    }
    const ex = this.text(x + 20, yy, en(q.explanation), 12, CSS.coffee, { wordWrap: { width: w - 40, useAdvancedWrap: true }, lineSpacing: 2 });
    this.ui.add(ex);
    if (q.tip) {
      yy += ex.height + 8;
      this.ui.add(this.text(x + 20, yy, '★ Tip: ' + en(q.tip), 11, CSS.brick, { wordWrap: { width: w - 40, useAdvancedWrap: true } }));
    }
    const s = q.source || {};
    const src = typeof s === 'string' ? s : [en(s.name), s.checked ? 'checked ' + s.checked : ''].filter(Boolean).join(' · ');
    if (src) this.ui.add(this.text(x + 20, y + h - 68, 'Source: ' + src, 9, CSS.soft, { wordWrap: { width: w - 190, useAdvancedWrap: true } }));
    this.ui.add(this.button(x + w - 150, y + h - 46, 130, 30, 'Continue ▶', () => this.next()));
  }

  // ---------- 服务卡 ----------
  showCard(id) {
    const c = this.W.cards[id];
    if (!c) return this.showError('找不到服务卡', `对话里写的是「${id}」，但 cards 里没有这个 id。`);
    if (!this.S.cards.includes(id)) this.S.cards.push(id);
    this.clearUI();
    this.mode = 'panel';
    const x = 40, y = 12, w = 560, h = 336;
    const wrap = { width: w - 40, useAdvancedWrap: true };
    this.ui.add(this.dim());
    this.ui.add(this.frame(x, y, w, h));
    this.ui.add(this.text(x + 20, y + 14, 'SERVICE CARD · ' + id.toUpperCase() + (c.status === 'draft' ? '  (DRAFT)' : ''), 10, CSS.brick, { fontStyle: 'bold' }));
    let title = this.text(x + 20, y + 30, en(c.title), 16, CSS.coffee, { fontStyle: 'bold', wordWrap: wrap });
    if (title.height > 64) { title.destroy(); title = this.text(x + 20, y + 30, en(c.title), 13, CSS.coffee, { fontStyle: 'bold', wordWrap: wrap }); }
    this.ui.add(title);

    // 内容太多就分页：步骤和小贴士按高度排进一页一页，放不下的放到下一页
    const top = y + 30 + title.height + 10, bottom = y + h - 56;
    const items = [
      ...(c.steps || []).map((st, i) => this.text(0, 0, `${i + 1}. ${en(st)}`, 12, CSS.coffee, { wordWrap: wrap })),
      ...(c.tips || []).map(tp => this.text(0, 0, '★ ' + en(tp), 11, CSS.soft, { wordWrap: wrap }))
    ];
    const pages = [[]];
    let yy = top;
    items.forEach(t => {
      if (yy + t.height > bottom && pages[pages.length - 1].length) { pages.push([]); yy = top; }
      t.setPosition(x + 20, yy).setVisible(false);
      this.ui.add(t);
      pages[pages.length - 1].push(t);
      yy += t.height + 6;
    });
    const src = typeof c.source === 'string' ? c.source : en(c.source && c.source.name);
    const srcText = src ? this.text(x + 20, y + h - 50, 'Source: ' + src, 9, CSS.soft, { wordWrap: { width: w - 240, useAdvancedWrap: true } }) : null;
    if (srcText) this.ui.add(srcText);
    const pageNo = this.text(x + w - 162, y + h - 30, '', 10, CSS.soft).setOrigin(1, 0.5);
    this.ui.add(pageNo);
    let page = 0, btn = null;
    const show = n => {
      page = n;
      pages.forEach((pg, i) => pg.forEach(t => t.setVisible(i === n)));
      const last = n === pages.length - 1;
      if (srcText) srcText.setVisible(last);
      pageNo.setText(pages.length > 1 ? `${n + 1} / ${pages.length}` : '');
      if (btn) btn.destroy();
      btn = this.button(x + w - 150, y + h - 44, 130, 30, last ? 'Got it ▶' : 'Next ▶', last ? () => this.next() : () => show(n + 1));
      this.ui.add(btn);
      this.pageNext = last ? null : () => show(n + 1);   // 空格 = 下一页
    };
    show(0);
  }

  // ---------- 选择（分支） ----------
  showChoose(options) {
    if (this.W.dialog2) return this.showChoose2(options);
    this.clearUI();
    this.mode = 'choice';
    this.choiceGo = [];   // 键盘 1 / 2 / 3 也能选
    const bw = 400, bh = 34, gap = 10;
    const h = 56 + options.length * (bh + gap);
    const x = (GAME_W - bw - 40) / 2, y = Math.max(20, 200 - h / 2);
    this.ui.add(this.dim());
    this.ui.add(this.frame(x, y, bw + 40, h));
    this.ui.add(this.text(x + 20, y + 16, 'WHAT WILL YOU DO?', 11, CSS.brick, { fontStyle: 'bold' }));
    options.forEach((o, i) => {
      const label = en(o.label) + (zh(o.label) && this.S.showZh !== false ? '  ·  ' + zh(o.label) : '');
      const go = () => {
        if (o.set) [].concat(o.set).forEach(f => { this.S.flags[f] = true; });
        if (o.run) this.play(o.run, this.onDialogueDone);
        else this.next();
      };
      this.ui.add(this.button(x + 20, y + 42 + i * (bh + gap), bw, bh, `${i + 1}. ${label}`, go));
      this.choiceGo.push(go);
    });
  }

  // ---------- 吉祥话卡：直译 → 翻面看意思 ----------
  showPhrase(p) {
    this.clearUI();
    this.mode = 'phrase';
    const x = 150, y = 50, w = 340, h = 230;
    this.ui.add(this.dim());
    this.ui.add(this.frame(x, y, w, h));
    this.ui.add(this.text(GAME_W / 2, y + 22, 'NEW YEAR WORD CARD · 吉祥话卡', 10, CSS.brick, { fontStyle: 'bold' }).setOrigin(0.5));
    const wrap = { width: w - 40, useAdvancedWrap: true, align: 'center' };
    const body = this.text(GAME_W / 2, y + 90, en(p.front), 16, CSS.coffee, { fontStyle: 'bold', wordWrap: wrap, align: 'center' }).setOrigin(0.5);
    const sub = this.text(GAME_W / 2, y + 128, this.S.showZh !== false ? (zh(p.front) || '') : '', 11, CSS.soft, { wordWrap: wrap, align: 'center' }).setOrigin(0.5);
    this.ui.add([body, sub]);
    const flip = () => {
      body.setText(en(p.back)).setFontSize(PIXEL_FONT ? 12 : 13).setColor(CSS.brick);
      sub.setText(this.S.showZh !== false ? (zh(p.back) || '') : '');
      sub.setY(y + 150);
      btn.destroy();
      this.mode = 'panel';
      this.flipPhrase = null;
      this.ui.add(this.button(x + w / 2 - 65, y + h - 44, 130, 30, 'Got it ▶', () => this.next()));
    };
    const btn = this.button(x + w / 2 - 65, y + h - 44, 130, 30, 'Flip ↻', flip);
    this.ui.add(btn);
    this.flipPhrase = flip;   // 空格 = 翻面
  }

  // ---------- 教一句中文 ----------
  showTeach(t) {
    this.clearUI();
    this.mode = 'panel';
    const x = 170, y = 60, w = 300, h = 210;
    this.ui.add(this.dim());
    this.ui.add(this.frame(x, y, w, h));
    this.ui.add(this.text(GAME_W / 2, y + 24, 'NEW YEAR PHRASE · 拜年话', 10, CSS.brick, { fontStyle: 'bold' }).setOrigin(0.5));
    this.ui.add(this.text(GAME_W / 2, y + 72, t.zh, 36, CSS.coffee, { fontStyle: 'bold' }).setOrigin(0.5));
    this.ui.add(this.text(GAME_W / 2, y + 112, t.pinyin || '', 15, CSS.brick).setOrigin(0.5));
    this.ui.add(this.text(GAME_W / 2, y + 136, '“' + en(t.en || t.meaning) + '”', 12, CSS.soft).setOrigin(0.5));
    this.ui.add(this.text(GAME_W / 2, y + 156, '(audio coming soon)', 9, CSS.soft).setOrigin(0.5).setAlpha(0.7));
    this.ui.add(this.button(x + w / 2 - 65, y + h - 44, 130, 30, 'Got it ▶', () => this.next()));
  }

  // ---------- 模拟界面任务（界面做好之前先显示说明） ----------
  showTask(t) {
    this.clearUI();
    this.mode = 'choice';
    const x = 120, y = 70, w = 400, h = 190;
    this.ui.add(this.dim());
    this.ui.add(this.frame(x, y, w, h));
    this.ui.add(this.panel(x + 20, y + 18, 70, 22, C.green, C.coffee));
    this.ui.add(this.text(x + 55, y + 29, 'TASK', 11, CSS.cream, { fontStyle: 'bold' }).setOrigin(0.5));
    this.ui.add(this.text(x + 20, y + 54, en(t), 14, CSS.coffee, { wordWrap: { width: w - 40, useAdvancedWrap: true } }));
    this.ui.add(this.text(x + 20, y + h - 62, '(Simulated app screen coming soon)', 10, CSS.soft));
    const done = () => this.next();
    this.keyChoice = done;
    this.ui.add(this.button(x + w - 150, y + h - 46, 130, 30, 'Done ▶', done));
  }

  // ---------- 获得徽章 ----------
  showBadge(city) {
    if (!this.S.badges.includes(city)) this.S.badges.push(city);
    this.drawHud();
    this.clearUI();
    this.mode = 'panel';
    const x = 190, y = 70, w = 260, h = 200;
    this.ui.add(this.dim());
    this.ui.add(this.frame(x, y, w, h));
    this.ui.add(this.text(GAME_W / 2, y + 26, 'BADGE COLLECTED!', 12, CSS.brick, { fontStyle: 'bold' }).setOrigin(0.5));
    const b = this.add.image(GAME_W / 2, y + 88, 'badge_' + city).setScale(2);
    this.tweens.add({ targets: b, y: y + 84, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.ui.add(b);
    const label = { shanghai: 'Shanghai', beijing: 'Beijing', xian: "Xi'an", chaoshan: 'Chaoshan' }[city] || city;
    this.ui.add(this.text(GAME_W / 2, y + 132, label + ` · ${this.S.badges.length} / 4`, 13, CSS.coffee, { fontStyle: 'bold' }).setOrigin(0.5));
    this.ui.add(this.button(x + w / 2 - 65, y + h - 46, 130, 30, 'Yay! ▶', () => this.next()));
  }

  // ---------- 咩咩顶头（B-24） ----------
  doBonk() {
    this.clearUI();
    this.mode = 'anim';
    const p = this.player, m = this.mimi;
    const k = this.stage ? p.scaleY : 1;   // 透视场景：特效跟着人物一起缩放
    const fromRight = m.x >= p.x;
    const key = fromRight ? 'mimi_bonk_l' : 'mimi_bonk_r';
    const startX = p.x + (fromRight ? 40 : -40) * k;
    m.anims.stop();
    m.setPosition(startX, p.y).setTexture(key, 0).setDepth(p.y + 1).setScale(k);
    p.anims.stop();
    p.setFrame(PLAYER.stand.down);
    this.time.delayedCall(300, () => {
      m.setFrame(1);
      this.tweens.add({
        targets: m, x: p.x + (fromRight ? 20 : -20) * k, duration: 250, onComplete: () => {
          m.setFrame(2);
          const top = p.y - 48 * k;
          const fx = [
            this.w(this.add.image(p.x, p.y, 'hit_face').setOrigin(0.5, this.stage ? 46 / 48 : 1).setDepth(DEPTH_FX)),
            this.w(this.add.sprite(p.x - 16 * k, top - 6 * k, 'bonk_stars').setOrigin(0, 0).play('bonk-stars').setDepth(DEPTH_FX)),
            this.w(this.add.image(p.x, top - 18 * k, 'bonk_text').setOrigin(0.5, 0).setDepth(DEPTH_FX)),
            this.w(this.add.sprite(m.x + (fromRight ? -12 : 12) * k, p.y - 24 * k, 'bonk_impact').play('bonk-impact').setDepth(DEPTH_FX))
          ];
          fx.forEach(f => f.setScale(k));
          if (this.tint) fx.forEach(f => f.setTint(this.tint));
          this.tweens.add({ targets: p, x: p.x + (fromRight ? -4 : 4) * k, duration: 120, yoyo: true, hold: 300 });
          this.time.delayedCall(250, () => m.setFrame(3));
          this.time.delayedCall(1700, () => {
            fx.forEach(f => f.destroy());
            m.setTexture('mimi', 0).play('mimi-idle');
            if (this.mA) { this.mA.x = m.x; this.mA.feet = m.y; this.mA.dir = 'down'; this.mA.parkedAt = { x: this.pA.x, feet: this.pA.feet }; }
            this.next();
          });
        }
      });
    });
  }

  // ---------- 左上角：日期和下一步；右上角：徽章 ----------
  drawHud() {
    this.hud.removeAll(true);
    const { date, goal } = this.S.hud;
    if (this.W.ui2 && this.W.ui2.hud_date_countdown) this.drawHud2();
    else if (date || goal) {
      const t1 = date ? this.text(14, 10, date, 10, CSS.gold) : null;
      const t2 = goal ? this.text(14, date ? 24 : 10, '▶ ' + goal, 10, CSS.cream) : null;
      const wBox = Math.max(t1 ? t1.width : 0, t2 ? t2.width : 0) + 16;
      this.hud.add(this.add.rectangle(6, 6, wBox, (date && goal) ? 34 : 20, C.coffee, 0.85).setOrigin(0));
      if (t1) this.hud.add(t1);
      if (t2) this.hud.add(t2);
    }
    BADGES.forEach((c, i) => {
      const img = this.add.image(GAME_W - 152 + i * 36, 8, 'badge_' + c).setOrigin(0);
      if (!this.S.badges.includes(c)) img.setTintFill(C.coffee).setAlpha(0.35);
      this.hud.add(img);
    });
    // 中英切换按钮：EN | 中文，当前语言高亮
    const bx = GAME_W - 152 - 80, by = 10;
    this.hud.add(this.add.rectangle(bx, by, 72, 22, C.coffee, 0.9).setOrigin(0).setStrokeStyle(1, C.gold));
    const zhOn = this.S.lang === 'zh';
    this.hud.add(this.add.rectangle(zhOn ? bx + 36 : bx, by, 36, 22, C.brick).setOrigin(0));
    this.hud.add(this.text(bx + 18, by + 11, 'EN', 12, zhOn ? CSS.gold : CSS.cream).setOrigin(0.5));
    this.hud.add(this.text(bx + 54, by + 11, '中文', 12, zhOn ? CSS.cream : CSS.gold).setOrigin(0.5));
    const hit = this.add.rectangle(bx, by, 72, 22, 0, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', () => this.toggleLang());
    this.hud.add(hit);
  }

  showIdleHint() {
    this.clearUI();
    const hint = this.stage ? 'Arrow keys or click: walk  ·  Click someone: talk' : 'Arrow keys: walk  ·  Space: talk';
    this.ui.add(this.add.rectangle(GAME_W / 2, 341, this.stage ? 380 : 300, 20, C.coffee, 0.85).setOrigin(0.5));
    this.ui.add(this.text(GAME_W / 2, 341, hint, 10, CSS.cream).setOrigin(0.5));
  }

  showError(title, detail) {
    this.clearUI && this.ui && this.clearUI();
    this.busy = true;
    this.mode = 'error';
    const box = [this.frame(80, 100, 480, 160),
      this.text(100, 118, '⚠ ' + title, 16, CSS.brick, { fontStyle: 'bold' }),
      this.text(100, 148, detail + '\n\n按 F12 看 Console 里的红字。', 11, CSS.coffee, { wordWrap: { width: 440, useAdvancedWrap: true } })];
    if (this.ui) this.ui.add(box);
    else this.cameras.main.setZoom(R).centerOn(GAME_W / 2, GAME_H / 2);
    console.error('[年好] ' + title + ' — ' + detail);
  }
}

Object.assign(ZoneScene.prototype, StageMixin, MetroMixin, Ui2Mixin, CabinMixin);
ZoneScene.prototype.FONT = FONT;
ZoneScene.prototype.res = () => R;

// 序章结束：按玩家捏好的外观读入人物图，再进第一个区域
function enterGame(scene, world) {
  // 后台还在下其他章节的图：先显示 Loading，下完再进机舱
  if (scene.registry.get('assetsReady') === false) {
    scene.registry.get('startBackgroundLoad')?.();
    const cam = scene.cameras.main;
    const t = scene.add.text(cam.midPoint.x, cam.midPoint.y + 150, 'Loading…', { fontFamily: FONT, fontSize: '12px', color: CSS.cream, backgroundColor: '#40332E', padding: { x: 6, y: 3 }, resolution: R }).setOrigin(0.5).setDepth(999);
    scene.registry.events.once('changedata-assetsReady', () => { t.destroy(); enterGame(scene, world); });
    return;
  }
  const profile = scene.registry.get('profile');
  const done = () => {
    BootScene.prototype.makeAnims.call(scene, world);
    scene.scene.start('Zone', { zone: world.start });
  };
  if (scene.textures.exists('player')) scene.textures.remove('player');
  if (scene.textures.exists('player_sit')) scene.textures.remove('player_sit');
  scene.load.spritesheet('player', playerFile(profile.look), { frameWidth: 32, frameHeight: 48 });
  scene.load.image('player_sit', sitFile(profile.look));
  scene.load.image('hit_face', `assets/mimi/bonk/player_hit_face_${profile.look.skin}.png`);
  scene.load.once('complete', done);
  scene.load.start();
}

// =====================================================================
// 4. 启动
// =====================================================================
let game = null;

function startGame(profile) {
  game = new Phaser.Game({
    type: Phaser.AUTO,
    width: GAME_W * R,
    height: GAME_H * R,
    backgroundColor: '#40332E',
    pixelArt: true,
    roundPixels: true,
    // zoom = 1/DPR：画布的一个像素正好对应屏幕的一个物理像素
    scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.CENTER_BOTH, zoom: 1 / DPR },
    // 把创建角色的结果交给游戏（只有名字、生肖和外观，生日本身不传）
    callbacks: { preBoot: g => g.registry.set('profile', profile) },
    scene: [BootScene, ReelsScene, CreateTravelerScene, QuickCheckScene, ZoneScene]
  });
  window.__game = game; // 方便在 Console 里调试
}

// 窗口大小变化时，换一个合适的整数倍（已经画好的文字要刷新页面才会重新变清晰）
window.addEventListener('resize', () => {
  if (!game) return;
  const r = bestScale();
  if (r === R) return;
  R = r;
  game.scale.resize(GAME_W * R, GAME_H * R);
  game.scene.getScenes(true).forEach(sc => {
    sc.cameras.main.setZoom(R);
    if (sc.uiCam) sc.uiCam.setSize(GAME_W * R, GAME_H * R).setZoom(R).centerOn(GAME_W / 2, GAME_H / 2);
    else sc.cameras.main.centerOn(GAME_W / 2, GAME_H / 2);
  });
});

// 先创建角色，再开始游戏
// 先等像素字体读完（最多等 3 秒），再开始游戏；读不到就用普通字体
async function startWithFont(profile) {
  try {
    const timeout = new Promise(res => setTimeout(res, 3000));
    await Promise.race([document.fonts.load('12px "FusionPixel"', '年好Aa'), timeout]);
    PIXEL_FONT = document.fonts.check('12px "FusionPixel"', '年好Aa');
  } catch (e) { PIXEL_FONT = false; }
  if (!PIXEL_FONT) console.warn('[年好] 没读到像素字体 assets/fonts/fusion-pixel-subset.ttf，先用普通字体');
  startGame(profile);
}

// 名字和生日改到机舱里的入境卡上填（B 12-10 的序章顺序），开头不再弹网页表单
startWithFont({ name: '', zodiac: null, look: null });