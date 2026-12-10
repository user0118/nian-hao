// 《年好！》· 序章第一段：刷 #ChinaTravel 短视频（B 的 prologue_reels_v1）+ 被吸进手机（prologue_v1 的 transition）
//
// 第一人称：玩家拿着手机，一条一条往下刷。10 条带「说法」，刷到就自动收藏（书签自己变实心 + 提示条），
// 不用玩家点。评论区可以打开，评论旁边的小心心玩家自己点。
// 刷完第 12 条再往下刷 → 手机屏幕发光 → 播吸入视频 → 白屏 → 捏人画面（不再出现「To check」清单）。
// 坐标都在 assets/ui/prologue_reels_v1/prologue_reels_layout.json：原点是手机屏幕左上角（画布上的 220, 12），
// 文字的 y 是字的顶边（这个包的写法，和后来的包不同）。

const DIR = 'assets/ui/prologue_reels_v1/';
const PRO = 'assets/prologue_v1/';
const S = { x: 220, y: 12, w: 200, h: 336 };   // 手机屏幕
const VIDEO_H = 268;
const TONE = 'medium';                          // 还没捏人，手先用中等肤色（B 的说明）

export class ReelsScene extends Phaser.Scene {
  constructor() { super('Reels'); }

  cfg() { return this.registry.get('cfg'); }

  preload() {
    this.load.json('rl_layout', DIR + 'prologue_reels_layout.json');
    this.load.json('rl_comments', 'data/reel_comments.json');
  }

  create() {
    const { R } = this.cfg();
    this.cameras.main.setZoom(R).centerOn(320, 180);
    this.L = this.cache.json.get('rl_layout');
    const img = (k, f) => { if (!this.textures.exists(k)) this.load.image(k, DIR + f); };
    img('rl_room', 'room_bg.png');
    img('rl_hand_back', `hand_back_${TONE}.png`);
    img('rl_hand_front', `hand_front_${TONE}.png`);
    img('rl_phone', 'phone_body.png');
    img('rl_chrome', 'reels_chrome.png');
    img('rl_check_bg', 'checklist_bg.png');
    ['heart', 'heart_filled', 'comment', 'share', 'bookmark', 'bookmark_filled', 'music_note', 'check_circle', 'checkbox', 'checkbox_ticked']
      .forEach(n => img('rl_' + n, `icon_${n}.png`));
    ['toast_9slice', 'row_9slice', 'btn_red_9slice'].forEach(n => img('rl_' + n, n + '.png'));
    const sheet = (k, f, w, h) => { if (!this.textures.exists(k)) this.load.spritesheet(k, DIR + f, { frameWidth: w, frameHeight: h }); };
    sheet('rl_av24', 'avatar_sheet_24_plus.png', 24, 28);
    sheet('rl_av16', 'avatar_sheet_16.png', 16, 16);
    sheet('rl_thumb', 'thumb_sheet_24.png', 24, 24);
    this.L.reels.forEach((r, i) => img('rl_reel_' + i, 'reels/' + r.video));
    if (!this.textures.exists('pr_glow')) this.load.image('pr_glow', PRO + 'transition/screen_glow.png');
    this.load.once('complete', () => this.build());
    this.load.start();
  }

  // 文字：y 是顶边；center = 水平居中
  txt(x, y, str, px, color, center = false, shadow = null) {
    const { R, font } = this.cfg();
    const mk = (dx, dy, c) => this.add.text(x + dx, y + dy, str, { fontFamily: font, fontSize: px + 'px', color: c, resolution: R }).setOrigin(center ? 0.5 : 0, 0);
    if (!shadow) return [mk(0, 0, color)];
    return [mk(1, 1, shadow), mk(0, 0, color)];
  }

  build() {
    const P = this.L.palette;
    this.col = { cream: '#F1E8D8', bar: P.bar, muted: P.muted_tab, tag: P.tag_blue, row: P.row_text, shadow: P.count_shadow };
    this.saved = [];          // 收藏的说法（claim id），按刷到的顺序
    this.liked = new Set();
    this.index = 0;
    this.sliding = false;

    this.add.image(0, 0, 'rl_room').setOrigin(0).setDepth(0);
    this.add.image(0, 0, 'rl_hand_back').setOrigin(0).setDepth(1);
    // 屏幕：圆角遮罩，里面是 视频层 → 框架（顶栏、底栏）→ 文字图标层
    const g = this.make.graphics({ add: false });
    g.fillStyle(0xffffff).fillRoundedRect(S.x, S.y, S.w, S.h, 10);
    this.mask = g.createGeometryMask();
    this.videoLayer = this.add.container(S.x, S.y).setDepth(2).setMask(this.mask);
    this.chrome = this.add.image(S.x, S.y, 'rl_chrome').setOrigin(0).setDepth(2.5).setMask(this.mask);
    this.overLayer = this.add.container(S.x, S.y).setDepth(3).setMask(this.mask);
    this.fixedLayer = this.add.container(S.x, S.y).setDepth(3.5).setMask(this.mask);
    this.add.image(212, 4, 'rl_phone').setOrigin(0).setDepth(4);
    this.add.image(0, 0, 'rl_hand_front').setOrigin(0).setDepth(5);

    // 顶栏的字（不跟着滑）
    const RS = this.L.reel_screen;
    this.fixedLayer.add(this.txt(RS.time.x, RS.time.y, RS.time.text, RS.time.px, this.col.cream));
    this.fixedLayer.add(this.txt(RS.tab_following.x_center, RS.tab_following.y, 'Following', 12, this.col.muted, true));
    this.fixedLayer.add(this.txt(RS.tab_for_you.x_center, RS.tab_for_you.y, 'For You', 12, this.col.cream, true));

    // 右边的操作提示
    // 右边的操作提示：深色底板，墙是浅色的
    this.add.rectangle(440, 110, 190, 146, 0x40332E, 0.88).setOrigin(0).setDepth(5.9).setStrokeStyle(1, 0xD5AE72);
    const hint = (y, s) => this.add.text(450, y, s, { fontFamily: this.cfg().font, fontSize: '12px', color: '#F1E8D8', resolution: this.cfg().R, wordWrap: { width: 172 }, lineSpacing: 3 }).setDepth(6);
    this.hint1 = hint(120, 'Scroll or swipe to move\nup and down (↑ ↓)');
    this.hint2 = hint(165, 'Posts with a claim are saved\nfor you automatically.\nTap the bubble or press C\nto read comments.');
    this.counter = this.add.text(450, 236, '', { fontFamily: this.cfg().font, fontSize: '12px', color: '#D5AE72', resolution: this.cfg().R }).setDepth(6);

    this.showReel(0);
    // 刷视频的画面出来了，才开始在后台下其他章节的图；吸入视频晚 4 秒再下，不跟第一屏抢网速
    this.registry.get('startBackgroundLoad')?.();
    this.time.delayedCall(4000, () => this.preloadVideo());

    // 往下刷：滚轮、↓ / 空格、在屏幕上往上滑
    this.input.on('wheel', (p, o, dx, dy) => { if (dy > 0) this.nextReel(); else if (dy < 0) this.prevReel(); });
    this.input.keyboard.on('keydown-UP', () => this.prevReel());
    this.input.keyboard.on('keydown-DOWN', () => this.nextReel());
    this.input.keyboard.on('keydown-SPACE', () => this.nextReel());
    this.input.keyboard.on('keydown-S', () => this.nextReel());
    this.input.keyboard.on('keydown-C', () => this.toggleComments());
    this.input.keyboard.on('keydown-ESC', () => this.closeComments());
    this.input.on('pointerdown', p => { this.dragY = p.y; });
    this.input.on('pointerup', p => {
      if (this.dragY != null && this.dragY - p.y > 30 * this.cfg().R) this.nextReel();
      else if (this.dragY != null && p.y - this.dragY > 30 * this.cfg().R) this.prevReel();   // 往下拖：回上一条
      this.dragY = null;
    });
    this.cameras.main.fadeIn(500, 0, 0, 0);
  }

  // 一条短视频：视频画面 + 右边一列按钮 + 文案
  buildReelPage(i, yOff) {
    const r = this.L.reels[i];
    const RS = this.L.reel_screen, RC = RS.right_column, CP = RS.caption;
    const v = this.add.image(0, RS.video.pos[1] + yOff, 'rl_reel_' + i).setOrigin(0);
    const o = this.add.container(0, yOff);
    o.add(this.add.image(RC.author_avatar_24.pos[0], RC.author_avatar_24.pos[1], 'rl_av24', r.avatar).setOrigin(0));
    const heart = this.add.image(RC.heart.pos[0], RC.heart.pos[1], this.liked.has(i) ? 'rl_heart_filled' : 'rl_heart').setOrigin(0);
    o.add(heart);
    const count = (c, s) => o.add(this.txt(c.x_center, c.y, s, c.px, this.col.cream, true, this.col.shadow));
    count(RC.heart.count, r.likes);
    o.add(this.add.image(RC.comment.pos[0], RC.comment.pos[1], 'rl_comment').setOrigin(0));
    count(RC.comment.count, r.comments);
    o.add(this.add.image(RC.share.pos[0], RC.share.pos[1], 'rl_share').setOrigin(0));
    count(RC.share.count, r.shares);
    const book = this.add.image(RC.bookmark.pos[0], RC.bookmark.pos[1], this.saved.includes(r.claim) ? 'rl_bookmark_filled' : 'rl_bookmark').setOrigin(0);
    o.add(book);
    o.add(this.add.image(CP.author_avatar_16.pos[0], CP.author_avatar_16.pos[1], 'rl_av16', r.avatar).setOrigin(0));
    o.add(this.txt(CP.author.x, CP.author.y, r.author, CP.author.px, this.col.cream));
    const cap = this.add.text(CP.text.x, CP.text.y, r.text, { fontFamily: this.cfg().font, fontSize: CP.text.px + 'px', color: this.col.cream, resolution: this.cfg().R, wordWrap: { width: CP.text.width, useAdvancedWrap: true }, lineSpacing: CP.text.line_height - CP.text.px - 1, maxLines: CP.text.max_lines }).setOrigin(0);
    o.add(cap);
    o.add(this.txt(CP.tags.x, CP.tags.y, r.tags.join('  '), CP.tags.px, this.col.tag));
    o.add(this.add.image(CP.music_note.pos[0], CP.music_note.pos[1], 'rl_music_note').setOrigin(0));
    o.add(this.txt(CP.music_text.x, CP.music_text.y, 'Original sound', CP.music_text.px, this.col.cream));
    return { v, o, heart, book };
  }

  showReel(i) {
    this.videoLayer.removeAll(true);
    this.overLayer.removeAll(true);
    this.page = this.buildReelPage(i, 0);
    this.videoLayer.add(this.page.v);
    this.overLayer.add(this.page.o);
    this.updateCounter();
    this.makeHits();
    // 带说法的帖子：停 0.5 秒自动收藏（书签变实心 + 提示条）
    const r = this.L.reels[i];
    if (r.claim && !this.saved.includes(r.claim)) {
      this.autoSave = this.time.delayedCall(500, () => {
        if (this.index !== i || this.mode === 'leaving') return;
        this.saved.push(r.claim);
        this.registry.set('checklist', [...this.saved]);
        this.page.book.setTexture('rl_bookmark_filled');
        this.tweens.add({ targets: this.page.book, scale: { from: 1.4, to: 1 }, duration: 200, ease: 'Back.out' });
        if (!this.sheet) this.toast();   // 评论区开着就不弹提示条，书签变实心就够了
        this.updateCounter();
      });
    }
  }

  updateCounter() {
    this.counter.setText(`${this.index + 1} / ${this.L.reels.length}   ·   saved ${this.saved.length}`);
  }

  // 收藏、点赞的点击区（屏幕坐标 + 220, 12）
  makeHits() {
    (this.hits || []).forEach(h => h.destroy());
    const RC = this.L.reel_screen.right_column;
    const zone = (r, fn) => {
      const z = this.add.zone(S.x + r[0], S.y + r[1], r[2], r[3]).setOrigin(0).setDepth(7).setInteractive({ useHandCursor: true });
      z.on('pointerdown', (p, x, y, ev) => { ev.stopPropagation(); this.dragY = null; fn(); });
      return z;
    };
    this.hits = [
      zone([RC.heart.pos[0] - 4, RC.heart.pos[1] - 4, 24, 24], () => this.toggleLike()),
      zone([RC.comment.pos[0] - 4, RC.comment.pos[1] - 4, 24, 28], () => this.toggleComments())
    ];
  }

  toggleLike() {
    if (this.mode === 'leaving' || this.sliding || this.sheet) return;
    const i = this.index;
    if (this.liked.has(i)) this.liked.delete(i); else this.liked.add(i);
    this.page.heart.setTexture(this.liked.has(i) ? 'rl_heart_filled' : 'rl_heart');
  }

  // ---------- 评论区：从手机底部弹出来 ----------
  toggleComments() {
    if (this.sheet) return this.closeComments();
    if (this.mode === 'leaving' || this.sliding) return;
    const r = this.L.reels[this.index];
    if (this.toastC) { this.toastC.destroy(); this.toastC = null; }
    const list = ((this.cache.json.get('rl_comments') || {}).comments || {})[r.id] || [];
    const top = 112, h = S.h - top;   // 盖住屏幕下面大半
    const sh = this.add.container(0, h);
    const bg = this.add.graphics();
    bg.fillStyle(0x1E1814, 0.45).fillRect(0, -top, S.w, top);         // 上面一条压暗，点它关闭
    bg.fillStyle(0xF1E8D8, 1).fillRoundedRect(0, 0, S.w, h + 10, 8);
    bg.fillStyle(0xC8BCA5, 1).fillRoundedRect(S.w / 2 - 14, 5, 28, 3, 1);   // 小把手
    sh.add(bg);
    sh.add(this.txt(S.w / 2, 12, `${r.comments} comments`, 10, this.col.bar, true));
    sh.add(this.add.rectangle(8, 28, S.w - 16, 1, 0xC8BCA5).setOrigin(0));
    let y = 36;
    this.cLiked = this.cLiked || new Set();
    list.forEach((cm, ci) => {
      sh.add(this.add.image(8, y, 'rl_av16', cm.avatar % 6).setOrigin(0));
      sh.add(this.txt(30, y, cm.author, 8, '#7A6A5C'));
      const t = this.add.text(30, y + 10, cm.en, { fontFamily: this.cfg().font, fontSize: '10px', color: this.col.bar, resolution: this.cfg().R, wordWrap: { width: 140, useAdvancedWrap: true }, lineSpacing: 1 }).setOrigin(0);
      sh.add(t);
      // 小心心：玩家自己点，点了变实心、数字 +1，再点取消
      const key = r.id + ':' + ci;
      const base = Number(cm.likes);
      const heart = this.add.image(176, y + 4, 'rl_heart').setOrigin(0).setScale(0.75);
      const num = this.txt(182, y + 18, '', 8, '#7A6A5C', true)[0];
      const paint = () => {
        const on = this.cLiked.has(key);
        heart.setTexture(on ? 'rl_heart_filled' : 'rl_heart');
        if (on) heart.clearTint(); else heart.setTint(0xB3A594);   // 没点：灰色；点了：原色红心
        num.setText(isNaN(base) ? String(cm.likes) : String(base + (on ? 1 : 0)));
        num.setColor(on ? '#A8443B' : '#7A6A5C');
      };
      paint();
      heart.setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Rectangle(-4, -4, 24, 34), hitAreaCallback: Phaser.Geom.Rectangle.Contains });
      heart.on('pointerdown', (p, x, yy, ev) => {
        ev.stopPropagation(); this.dragY = null;
        if (this.cLiked.has(key)) this.cLiked.delete(key); else this.cLiked.add(key);
        paint();
        this.tweens.add({ targets: heart, scale: { from: 1, to: 0.75 }, duration: 150, ease: 'Back.out' });
      });
      sh.add(heart);
      sh.add(num);
      y += Math.max(30, t.height + 16);
    });
    if (!list.length) sh.add(this.txt(S.w / 2, 60, 'No comments yet.', 10, '#7A6A5C', true));
    this.fixedLayer.add(sh);
    sh.y = h;
    this.tweens.add({ targets: sh, y: top, duration: 180, ease: 'Sine.out' });
    this.sheet = sh;
    (this.hits || []).forEach(h => h.disableInteractive());   // 评论区盖住右边那列按钮，先关掉它们
    // 点上面压暗的那一条关闭
    this.sheetHit = this.add.zone(S.x, S.y, S.w, top).setOrigin(0).setDepth(8).setInteractive({ useHandCursor: true });
    this.sheetHit.on('pointerdown', (p, x, yy, ev) => { ev.stopPropagation(); this.dragY = null; this.closeComments(); });
  }

  closeComments() {
    const sh = this.sheet;
    if (!sh) return;
    this.sheet = null;
    if (this.sheetHit) { this.sheetHit.destroy(); this.sheetHit = null; }
    (this.hits || []).forEach(h => h.active && h.setInteractive({ useHandCursor: true }));
    this.tweens.add({ targets: sh, y: S.h, duration: 150, ease: 'Sine.in', onComplete: () => sh.destroy() });
  }

  // 「Saved to your check list」提示条，1.2 秒
  toast() {
    const T = this.L.reel_screen.toast_saved;
    if (this.toastC) this.toastC.destroy();
    const c = this.add.container(T.pos[0], T.pos[1]);
    c.add(this.add.nineslice(0, 0, 'rl_toast_9slice', null, T.size[0], T.size[1], T.slice, T.slice, T.slice, T.slice).setOrigin(0));
    c.add(this.add.image(T.icon.pos_in_toast[0], T.icon.pos_in_toast[1], 'rl_check_circle').setOrigin(0));
    c.add(this.txt(T.text.x, T.text.y, T.text.text, T.text.px, this.col.cream));
    this.fixedLayer.add(c);
    this.toastC = c;
    this.time.delayedCall(T.show_ms, () => { if (c.active) this.tweens.add({ targets: c, alpha: 0, duration: 150, onComplete: () => c.destroy() }); });
  }

  // 下一条：当前这条往上滑出 268 px，下一条从下面滑进来（约 200 ms）
  nextReel() {
    if (this.sheet) return this.closeComments();   // 评论区开着：先关评论区
    if (this.sliding || this.mode === 'leaving') return;
    if (this.index >= this.L.reels.length - 1) return this.leave();   // 刷完最后一条：直接被吸进手机
    const cur = this.page;
    const nxt = this.buildReelPage(this.index + 1, VIDEO_H);
    this.videoLayer.add(nxt.v);
    this.overLayer.add(nxt.o);
    this.sliding = true;
    if (this.toastC) { this.toastC.destroy(); this.toastC = null; }
    this.tweens.add({
      targets: [cur.v, cur.o, nxt.v, nxt.o], y: `-=${VIDEO_H}`, duration: 200, ease: 'Sine.inOut',
      onComplete: () => {
        this.index += 1;
        this.showReel(this.index);
        this.sliding = false;
      }
    });
  }

  // 上一条：当前这条往下滑出，上一条从上面滑进来
  prevReel() {
    if (this.sheet) return this.closeComments();
    if (this.sliding || this.mode === 'leaving' || this.index === 0) return;
    if (this.autoSave) this.autoSave.remove();
    const cur = this.page;
    const prv = this.buildReelPage(this.index - 1, -VIDEO_H);
    this.videoLayer.add(prv.v);
    this.overLayer.add(prv.o);
    this.sliding = true;
    if (this.toastC) { this.toastC.destroy(); this.toastC = null; }
    this.tweens.add({
      targets: [cur.v, cur.o, prv.v, prv.o], y: `+=${VIDEO_H}`, duration: 200, ease: 'Sine.inOut',
      onComplete: () => {
        this.index -= 1;
        this.showReel(this.index);
        this.sliding = false;
      }
    });
  }

  // 被吸进手机：屏幕发光 0.7 秒 + 房间压暗 → 视频 → 白屏 0.5 秒 → 捏人画面
  leave() {
    if (this.mode === 'leaving') return;
    this.mode = 'leaving';
    if (this.autoSave) this.autoSave.remove();
    (this.hits || []).forEach(h => h.destroy());
    this.hint1.setText('Whoa… the screen\nis glowing!');
    this.hint2.setText('');
    this.counter.setText('');
    // 收藏的说法记下来：后面题目卡写「From your check list」，结局报告也用这张清单
    this.registry.set('checklist', [...this.saved]);
    const glow = this.add.image(S.x, S.y, 'pr_glow').setOrigin(0).setDepth(4.5).setAlpha(0);
    const dim = this.add.rectangle(0, 0, 640, 360, 0x34101A, 0).setOrigin(0).setDepth(4.4);
    this.tweens.add({ targets: glow, alpha: 0.78, duration: 700 });
    this.tweens.add({ targets: dim, fillAlpha: 0.25, duration: 700 });
    this.time.delayedCall(700, () => this.playSuckIn());
  }

  // 吸入视频：一进刷手机就先在后台下载好，点按钮时马上能播
  preloadVideo() {
    const v = document.createElement('video');
    v.src = PRO + 'transition/pr_suckin.mp4';
    v.preload = 'auto';
    v.playsInline = true;
    Object.assign(v.style, { position: 'fixed', left: 0, top: 0, width: '1px', height: '1px', opacity: 0, pointerEvents: 'none', zIndex: 5, objectFit: 'fill' });
    document.body.appendChild(v);
    v.load();
    this.vidEl = v;
    this.events.once('shutdown', () => v.remove());
  }

  playSuckIn() {
    const white = () => {
      if (this.whiteDone) return;
      this.whiteDone = true;
      if (this.vid) this.vid.stop();
      this.add.rectangle(0, 0, 640, 360, 0xFFFFFF, 1).setOrigin(0).setDepth(20);
      this.registry.set('whiteIn', true);
      this.time.delayedCall(500, () => this.scene.start('CreateTraveler'));
    };
    // 用网页自带的 <video> 播：在画面上盖一层，播完就拿掉。浏览器放不了（比如没有 H.264）就直接跳白屏
    // 视频的第一帧就是发光的屏幕（B 的设计），所以真正开始播了才把它显示出来，中间不会闪白
    const canvas = this.game.canvas;
    const r = canvas.getBoundingClientRect();
    if (!this.vidEl) this.preloadVideo();
    const v = this.vidEl;
    // 视频第一帧里的清单是 B 录的（收藏满的样子），和玩家真正收藏的不一定一样：0.4 秒淡进来，接得柔和一点
    Object.assign(v.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', opacity: 0, pointerEvents: 'auto', cursor: 'pointer', transition: 'opacity 0.4s ease' });
    let ended = false;
    const end = () => { if (ended) return; ended = true; v.remove(); white(); };
    v.addEventListener('playing', () => { v.style.opacity = 1; }, { once: true });
    v.addEventListener('ended', end);
    v.addEventListener('error', end);
    v.currentTime = 0;
    const p = v.play();
    if (p && p.catch) p.catch(end);
    // 保险：3 秒还没开始播（网太慢或浏览器放不了）就直接白屏；12 秒还没播完也往下走；按 Esc 可以跳过
    this.time.delayedCall(3000, () => { if (v.style.opacity !== '1') end(); });
    this.time.delayedCall(12000, end);
    this.input.keyboard.once('keydown-ESC', end);
    v.addEventListener('click', end);
    this.events.once('shutdown', () => v.remove());
  }
}
