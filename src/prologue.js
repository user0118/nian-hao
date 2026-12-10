// 序章：创建旅行者（Create my traveler）→ 免签提示条 → 前测（Quick check）
// 美术和坐标都来自 B：
//   assets/ui/ui_create_traveler/ui_create_traveler_layout.json
//   assets/ui/ui_quick_check/ui_quick_check_layout.json
// 图里没有文字，文字全部由这里用像素字体写。

const CT = 'assets/ui/ui_create_traveler/assets/ui/create_traveler/';
const QC = 'assets/ui/ui_quick_check/assets/ui/quick_check/';
const ROOM = 'assets/ui/prologue_reels_v1/room_bg.png';

const COL = { text: '#4A2414', text2: '#7A4224', cream: '#FCEBC8', toastSub: '#E8CFA4' };

const OPTIONS = {
  skin: ['light', 'light_medium', 'medium', 'tan', 'deep'],
  hairstyle: ['short', 'buzz', 'sidepart', 'long', 'curly', 'locs', 'bun', 'hijab'],
  hair: ['black', 'darkbrown', 'goldbrown', 'auburn'],
  jacket: ['coral', 'rose', 'lavender'],
  passport: ['Visa-free', '240h transit', 'Need a visa', 'Not sure'],
  chinese: ['None', 'A few words', 'Conversational'],
  diet: ['No restrictions', 'Vegetarian', 'Halal', 'Other']
};

const ROWS = [
  { key: 'skin', label: 'Skin Tone', y: 73, cells: [373, 419, 465, 511, 557], ring: 44 },
  { key: 'hairstyle', label: 'Hair Style', y: 118, cells: [364, 393, 422, 450, 479, 508, 536, 565], ring: 36 },
  { key: 'hair', label: 'Hair Color', y: 163, cells: [379, 436, 493, 551], ring: 44 },
  { key: 'jacket', label: 'Jacket', y: 207, cells: [388, 465, 541], ring: 44 }
];
const TRAY_X = 346, TRAY_W = 238, TRAY_H = 34;

const DROPDOWNS = [
  { key: 'passport', box: [55, 265, 158, 28], placeholder: 'Passport', tx: 93, arrow: [191, 276] },
  { key: 'chinese', box: [232, 265, 171, 28], placeholder: 'Chinese Level', tx: 270, arrow: [381, 276] },
  { key: 'diet', box: [422, 265, 165, 28], placeholder: 'Dietary Needs', tx: 460, arrow: [565, 276] }
];

// 前测题目（Q2 等 C 定稿：要和结局后测用同一题）
const PRETEST = [
  { id: 'q1', type: 'tf', text: 'Shops in China close for a whole week during Chinese New Year.' },
  { id: 'q2', type: 'tf', text: 'Cash is useless in China. You can only pay with mobile apps.' },
  { id: 'q3', type: 'scale', text: 'How much do you want to spend Chinese New Year in China?' }
];

export function playerKey(look) {
  const hair = look.hairstyle === 'hijab' ? 'none' : look.hair;
  return `pl_${look.hairstyle}_${hair}_${look.skin}_${look.jacket}`;
}
export function playerPath(look) {
  return 'assets/player/' + playerKey(look).replace(/^pl_/, 'player_') + '.png';
}

// ---------------------------------------------------------------------
// 两个序章画面共用的小工具
// ---------------------------------------------------------------------
class PrologueBase extends Phaser.Scene {
  cfg() { return this.registry.get('cfg'); }

  setupCamera() {
    const { R } = this.cfg();
    this.cameras.main.setZoom(R).centerOn(320, 180);
    this.layer = this.add.layer();
  }

  // y 是大写字母的中线（B 的规则）。像素字体里大写字母大约占字号的 0.75，往上挪 1 px 对齐
  txt(x, y, str, px, color, { center = false, bold = false } = {}) {
    const { R, font } = this.cfg();
    const make = dx => {
      const t = this.add.text(x + dx, y - 1, str, { fontFamily: font, fontSize: px + 'px', color, resolution: R })
        .setOrigin(center ? 0.5 : 0, 0.5);
      this.layer.add(t);
      return t;
    };
    const t = make(0);
    if (bold) { const t2 = make(1); return { setText: s => { t.setText(s); t2.setText(s); }, objs: [t, t2], width: t.width + 1 }; }
    return t;
  }

  img(x, y, key) {
    const im = this.add.image(x, y, key).setOrigin(0);
    this.layer.add(im);
    return im;
  }

  hit(x, y, w, h, fn) {
    const z = this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
    z.on('pointerdown', fn);
    this.layer.add(z);
    return z;
  }

  // 人物框里的小人：把正面待机帧按 3 倍、不平滑地画到一张图上（整数倍，像素不会糊）。
  // 以前用第二个镜头拍，镜头会盖在下拉菜单上面，只好在菜单打开时把小人藏起来；现在小人和菜单在同一层
  portrait(rect) {
    const [x, y] = rect;
    this.portraitKey = 'ct_portrait_' + this.scene.key;
    if (!this.textures.exists(this.portraitKey)) this.textures.createCanvas(this.portraitKey, 96, 144);
    this.portraitSprite = this.add.image(x, y, this.portraitKey).setOrigin(0).setVisible(false);
    this.layer.add(this.portraitSprite);
  }

  showPortrait(key) {
    if (!this.textures.exists(key)) return;
    const fr = this.textures.getFrame(key, 1);
    const c = this.textures.get(this.portraitKey);
    const ctx = c.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 96, 144);
    ctx.drawImage(fr.source.image, fr.cutX, fr.cutY, 32, 48, 0, 0, 96, 144);
    c.refresh();
    this.portraitSprite.setVisible(true);
  }

  // 按需读取玩家图（435 张不一次读完，用到哪张读哪张）
  ensurePlayer(keys, done) {
    const need = keys.filter(k => !this.textures.exists(k));
    if (!need.length) return done();
    need.forEach(k => this.load.spritesheet(k, 'assets/player/' + k.replace(/^pl_/, 'player_') + '.png', { frameWidth: 32, frameHeight: 48 }));
    this.load.once('complete', done);
    this.load.start();
  }
}

// ---------------------------------------------------------------------
// 1. Create my traveler
// ---------------------------------------------------------------------
export class CreateTravelerScene extends PrologueBase {
  constructor() { super('CreateTraveler'); }

  preload() {
    // 从吸入视频的白屏过来：读素材的这一下先铺白底，不闪深色
    if (this.registry.get('whiteIn')) this.cameras.main.setBackgroundColor('#FFFFFF');
    this.load.image('room_bg', ROOM);
    ['ct_frame', 'ct_haircolor_off', 'sel_ring_44', 'sel_ring_36', 'btn_next', 'dd_arrow_down', 'dd_arrow_up', 'menu_9slice', 'menu_row_sel_9slice']
      .forEach(k => this.load.image(k, CT + k + '.png'));
    this.load.image('toast_visa', QC + 'toast_visa.png');
  }

  create() {
    this.look = { skin: 'medium', hairstyle: 'short', hair: 'darkbrown', jacket: 'coral' };
    this.lastHair = 'darkbrown';
    this.situation = { passport: null, chinese: null, diet: null };
    this.toastShown = false;
    this.setupCamera();
    // 从吸入视频的白屏淡进来
    if (this.registry.get('whiteIn')) { this.registry.set('whiteIn', false); this.cameras.main.fadeIn(500, 255, 255, 255); }

    this.img(0, 0, 'room_bg');
    this.img(0, 0, 'ct_frame');
    this.txt(320, 33, 'Create my traveler', 24, COL.cream, { center: true, bold: true });
    this.portrait([86, 94, 96, 144]);

    // 四行选项
    this.rings = {};
    this.heads = [];
    ROWS.forEach(row => {
      this.txt(249, row.y + 16.5, row.label, 12, COL.text);
      const ring = this.img(0, row.y - 2, 'sel_ring_' + row.ring);
      this.rings[row.key] = ring;
      row.cells.forEach((cx, i) => {
        const left = i === 0 ? TRAY_X : (row.cells[i - 1] + cx) / 2;
        const right = i === row.cells.length - 1 ? TRAY_X + TRAY_W : (cx + row.cells[i + 1]) / 2;
        this.hit(left, row.y, right - left, TRAY_H, () => this.pick(row.key, OPTIONS[row.key][i]));
        if (row.key === 'hairstyle') {
          const h = this.add.image(cx - 12, row.y + 5, '__DEFAULT').setOrigin(0).setVisible(false);
          this.layer.add(h);
          this.heads.push(h);
        }
      });
    });
    this.hijabOff = this.img(346, 163, 'ct_haircolor_off').setVisible(false);
    this.hijabNote = this.txt(465, 180, 'Covered by the hijab', 12, COL.text2, { center: true });
    this.hijabNote.setVisible(false);

    // 三个下拉框
    this.dd = {};
    DROPDOWNS.forEach(d => {
      const [x, y, w, h] = d.box;
      const label = this.txt(d.tx, y + h / 2, d.placeholder, 12, COL.text);
      const arrow = this.img(d.arrow[0], d.arrow[1], 'dd_arrow_down');
      const flash = this.add.rectangle(x, y, w, h, 0xE09A3A, 0).setOrigin(0);
      this.layer.add(flash);
      this.hit(x, y, w, h, () => this.openMenu(d));
      this.dd[d.key] = { label, arrow, flash, d };
    });

    // Next
    this.nextBtn = this.img(473, 301, 'btn_next');
    this.nextText = this.txt(529, 316.5, 'Next', 12, COL.cream, { center: true });
    this.hit(473, 301, 113, 31, () => this.next());

    this.menu = null;
    this.refresh();
  }

  pick(key, value) {
    if (key === 'hair' && this.look.hairstyle === 'hijab') return;   // 头巾时发色不能选
    if (key === 'hairstyle') {
      if (value === 'hijab' && this.look.hairstyle !== 'hijab') this.lastHair = this.look.hair;
      if (value !== 'hijab' && this.look.hairstyle === 'hijab') this.look.hair = this.lastHair || 'darkbrown';
    }
    this.look[key] = value;
    this.refresh();
  }

  refresh() {
    const L = this.look;
    const hijab = L.hairstyle === 'hijab';
    ROWS.forEach(row => {
      const i = OPTIONS[row.key].indexOf(L[row.key]);
      const ring = this.rings[row.key];
      ring.setPosition(row.cells[Math.max(0, i)] - row.ring / 2, row.y - 2);
      ring.setVisible(!(row.key === 'hair' && hijab));
    });
    this.hijabOff.setVisible(hijab);
    this.hijabNote.setVisible(hijab);
    // 读当前外观的 8 个发型（发型头像要跟着肤色、发色、外套变）+ 当前这张
    const keys = OPTIONS.hairstyle.map(st => playerKey({ ...L, hairstyle: st }));
    this.ensurePlayer(keys, () => {
      this.heads.forEach((h, i) => {
        const k = keys[i];
        if (!this.textures.exists(k)) return;
        const tex = this.textures.get(k);
        const fk = 'head_' + k;
        if (!tex.has(fk)) tex.add(fk, 0, 32 + 4, 1, 24, 24);   // 第 1 帧（x 32–63）里裁头部 x 4–27、y 1–24
        h.setTexture(k, fk).setVisible(true);
      });
      this.showPortrait(playerKey(L));
    });
  }

  openMenu(d) {
    if (this.menu) { const same = this.menu.key === d.key; this.closeMenu(); if (same) return; }
    const [x, y, w] = d.box;
    const opts = OPTIONS[d.key];
    const h = 6 + 22 * opts.length;
    const my = y - 2 - h;
    const parts = [];
    // 点菜单外面就关掉
    const blocker = this.add.zone(0, 0, 640, 360).setOrigin(0).setInteractive();
    blocker.on('pointerdown', () => this.closeMenu());
    parts.push(blocker);
    parts.push(this.add.rectangle(x + 2, my + 3, w, h, 0x28140A, 0.47).setOrigin(0));
    parts.push(this.add.nineslice(x, my, 'menu_9slice', undefined, w, h, 8, 8, 8, 8).setOrigin(0));
    const { R, font } = this.cfg();
    opts.forEach((o, i) => {
      const ry = my + 3 + i * 22;
      if (i > 0) parts.push(this.add.rectangle(x + 8, ry, w - 16, 1, 0xE8BE92).setOrigin(0));
      if (this.situation[d.key] === o) parts.push(this.add.nineslice(x + 4, ry + 1, 'menu_row_sel_9slice', undefined, w - 8, 20, 5, 5, 5, 5).setOrigin(0));
      parts.push(this.add.text(x + 10, ry + 11 - 1, o, { fontFamily: font, fontSize: '12px', color: COL.text, resolution: R }).setOrigin(0, 0.5));
      const z = this.add.zone(x, ry, w, 22).setOrigin(0).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => this.choose(d, o));
      parts.push(z);
    });
    parts.forEach(p => this.layer.add(p));
    this.dd[d.key].arrow.setTexture('dd_arrow_up');
    this.menu = { key: d.key, parts };
  }

  closeMenu() {
    if (!this.menu) return;
    this.menu.parts.forEach(p => p.destroy());
    this.dd[this.menu.key].arrow.setTexture('dd_arrow_down');
    this.menu = null;
  }

  choose(d, value) {
    this.situation[d.key] = value;
    this.dd[d.key].label.setText(value);
    this.closeMenu();
    if (d.key === 'passport' && !this.toastShown) { this.toastShown = true; this.showToast(); }
  }

  // 第一次选护照时弹出免签说法：把 sh-q6 存进 To check 清单，到上海边检再揭晓
  showToast() {
    const saved = this.registry.get('toCheck') || [];
    if (!saved.includes('sh-q6')) saved.push('sh-q6');
    this.registry.set('toCheck', saved);
    const { R, font } = this.cfg();
    const box = this.add.container(0, 4);
    box.add(this.add.image(182, 211, 'toast_visa').setOrigin(0));
    box.add(this.add.text(333, 245 - 1, '"Visa-free entry ends in 2026?"', { fontFamily: font, fontSize: '12px', color: COL.cream, resolution: R }).setOrigin(0.5));
    box.add(this.add.text(333, 257 - 1, 'Saved to your check list', { fontFamily: font, fontSize: '10px', color: COL.toastSub, resolution: R }).setOrigin(0.5));
    box.setAlpha(0);
    this.layer.add(box);
    const kill = () => { if (!box.active) return; this.tweens.add({ targets: box, alpha: 0, duration: 300, onComplete: () => box.destroy() }); };
    this.tweens.add({ targets: box, alpha: 1, y: 0, duration: 150, onComplete: () => this.time.delayedCall(1800, kill) });
    // 晚一点再挂「点任意处关闭」，不然选护照的这一下点击就会直接把它关掉
    this.time.delayedCall(150, () => this.input.once('pointerdown', kill));
  }

  next() {
    if (this.menu) this.closeMenu();
    const empty = DROPDOWNS.filter(d => !this.situation[d.key]);
    if (empty.length) {
      // 没选完：按钮左右抖 2 px，空着的下拉框闪一下
      [this.nextBtn, this.nextText].forEach(o => this.tweens.add({ targets: o, x: o.x + 2, duration: 40, yoyo: true, repeat: 2 }));
      empty.forEach(d => this.tweens.add({ targets: this.dd[d.key].flash, fillAlpha: 0.35, duration: 150, yoyo: true, repeat: 1 }));
      return;
    }
    const profile = { ...this.registry.get('profile') };
    profile.look = { hair: this.look.hairstyle, hairColor: this.look.hair, skin: this.look.skin, coat: this.look.jacket };
    profile.situation = { ...this.situation };
    this.registry.set('profile', profile);
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('QuickCheck', { look: { ...this.look } }));
  }
}

// ---------------------------------------------------------------------
// 2. Quick check（前测）：不显示对错，答案只存在浏览器里，结局拿来和后测比
// ---------------------------------------------------------------------
export class QuickCheckScene extends PrologueBase {
  constructor() { super('QuickCheck'); }

  init(data) { this.look = data.look; }

  preload() {
    ['qc_frame', 'qpanel_9slice', 'dot_on', 'dot_off', 'btn_true', 'btn_false', 'icon_check', 'icon_cross', 'btn_notsure', 'octo_off', 'octo_on', 'dash_left', 'dash_right', 'cloud_small']
      .forEach(k => this.load.image(k, QC + k + '.png'));
  }

  create() {
    this.setupCamera();
    this.cameras.main.fadeIn(250, 0, 0, 0);
    this.img(0, 0, 'room_bg');
    this.img(0, 0, 'qc_frame');
    this.txt(320, 33, 'Quick check', 24, COL.cream, { center: true, bold: true });
    this.portrait([72, 110, 96, 144]);
    this.showPortrait(playerKey(this.look));
    this.dots = [296, 326, 356].map(cx => this.img(cx - 6, 79 - 6, 'dot_off'));
    this.answers = {};
    this.qi = 0;
    this.page = this.add.container(0, 0);
    this.layer.add(this.page);
    this.showQuestion();
  }

  add2(obj) { this.page.add(obj); return obj; }

  t(x, y, str, px, color, center = true) {
    const { R, font } = this.cfg();
    return this.add2(this.add.text(x, y - 1, str, { fontFamily: font, fontSize: px + 'px', color, resolution: R, align: 'center' }).setOrigin(center ? 0.5 : 0, 0.5));
  }

  button(x, y, key, w, h, fn, content = []) {
    const im = this.add2(this.add.image(x, y, key).setOrigin(0));
    const z = this.add2(this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true }));
    // 按下时按钮和里面的内容一起下移 1 px
    z.on('pointerdown', () => { [im, ...content].forEach(o => { o.y += 1; }); });
    z.on('pointerout', () => { if (im.y !== y) [im, ...content].forEach(o => { o.y -= 1; }); });
    z.on('pointerup', () => { if (im.y !== y) [im, ...content].forEach(o => { o.y -= 1; }); fn(); });
    return im;
  }

  showQuestion() {
    this.page.removeAll(true);
    this.dots.forEach((d, i) => d.setTexture(i === this.qi ? 'dot_on' : 'dot_off'));
    const q = PRETEST[this.qi];
    const { R, font } = this.cfg();
    const [px, py, pw, ph] = q.type === 'tf' ? [246, 104, 300, 92] : [224, 110, 344, 70];
    this.add2(this.add.nineslice(px, py, 'qpanel_9slice', undefined, pw, ph, 8, 8, 8, 8).setOrigin(0));
    this.add2(this.add.text(px + pw / 2, py + ph / 2, q.text, {
      fontFamily: font, fontSize: '16px', color: COL.text, resolution: R, align: 'center', lineSpacing: 4,
      wordWrap: { width: pw - 24, useAdvancedWrap: true }
    }).setOrigin(0.5));

    if (q.type === 'tf') {
      const mk = (x, key, icon, word, val) => {
        const iw = icon === 'icon_check' ? 18 : 16;
        const label = this.add.text(0, 0, word, { fontFamily: font, fontSize: '16px', color: COL.cream, resolution: R }).setOrigin(0, 0.5);
        const total = iw + 6 + label.width;
        const ix = x + (132 - total) / 2;
        const ic = this.add.image(ix, 214 + (42 - 12) / 2, icon).setOrigin(0);
        label.setPosition(ix + iw + 6, 214 + 21 - 1);
        this.button(x, 214, key, 132, 42, () => this.answer(val), [ic, label]);
        this.add2(ic); this.add2(label);
      };
      mk(254, 'btn_true', 'icon_check', 'True', true);
      mk(406, 'btn_false', 'icon_cross', 'False', false);
      this.add2(this.add.image(452, 302, 'cloud_small').setOrigin(0));
      const ns = this.t(553, 314, 'Not sure', 12, COL.text);
      this.button(508, 300, 'btn_notsure', 90, 28, () => this.answer('not sure'), [ns]);
      this.page.bringToTop(ns);
    } else {
      this.pickedScale = null;
      this.octos = [246, 321, 396, 471, 546].map((cx, i) => {
        const o = this.add2(this.add.image(cx - 24, 194, 'octo_off').setOrigin(0).setInteractive({ useHandCursor: true }));
        this.t(cx, 218, String(i + 1), 20, COL.text);
        o.on('pointerdown', () => this.pickScale(i + 1));
        return o;
      });
      [['Not really', 246, 30], ["Can't wait!", 546, 33]].forEach(([s, x, hw]) => {
        this.t(x, 258, s, 12, COL.text);
        this.add2(this.add.image(x - hw - 12, 258 - 1, 'dash_left').setOrigin(0));
        this.add2(this.add.image(x + hw + 3, 258 - 1, 'dash_right').setOrigin(0));
      });
      this.add2(this.add.image(421, 302, 'cloud_small').setOrigin(0));
      const done = this.t(529, 316.5, 'Done', 12, COL.cream);
      this.doneBtn = this.button(473, 301, 'btn_next', 113, 31, () => this.finish(), [done]);
      this.doneBtn.setAlpha(0.5);
      this.page.bringToTop(done);
    }
  }

  answer(val) {
    this.answers[PRETEST[this.qi].id] = val;
    this.qi += 1;
    this.showQuestion();
  }

  pickScale(n) {
    this.pickedScale = n;
    this.octos.forEach((o, i) => o.setTexture(i + 1 === n ? 'octo_on' : 'octo_off'));
    this.doneBtn.setAlpha(1);
  }

  finish() {
    if (!this.pickedScale) return;
    this.answers.q3 = this.pickedScale;
    // 前测答案只放在这次游戏的内存里（不上传），结局核查报告拿来对比
    this.registry.set('pretest', { ...this.answers });
    this.cameras.main.fadeOut(400, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => this.registry.get('cfg').enterGame(this));
  }
}
