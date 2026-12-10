// 《年好！》· B 的新界面（beijing_v2，12-09）
//
// 所有底图都在 assets/beijing_v2/，文字的位置、字号、颜色都写在 beijing_v2_layout.json 的 ui / dialog / bonk 里。
// 这里按 B 的 README 叠：场景压暗 → 咩咩身体 → 底图 → 咩咩小手 → 印章 → 文字。
// 按钮画在底图里，点击范围在下面的 BTN 表（从底图上量出来的按钮实际边界）。
//
// 对话步骤里可以用的新写法（写在城市文件的 dialogues 里）：
//   { "screen": "news_flash" }                         直接弹一张界面，按钮或空格继续；可加 "screenText": {"原文字": "新文字"}
//   { "subtitle": {…}, "screen": "chapter_title" }      章节字幕用 B 的全屏图
//   { "notice": {…}, "screen": "notice_temple_fair" }   告示卡
//   { "lucky": "fu" } / { "lucky": { "base": "fu", … } } 吉祥话卡：先问 Why?，再揭晓
//   { "station": true }                                 进站：选证件 → 核验通过
//   { "phone": "signup", "fail": {台词} }               12306 护照注册（第一次名字填错 → 手机顶头）
//   { "phone": "pay", "item": {…}, "amount": 30, "hint": {…} }   扫码付款
// 题目卡、揭晓卡由 quizzes 里的 "card" 决定：{ "claim": "claim_temple_fair", "reveal": "reveal_false" }
// 服务卡：ui 里有 service_<卡片 id> 就用 B 的图。

const P = 'u2:';   // 纹理名前缀

// 按钮点击范围 [x, y, w, h]（底图上量的）
const BTN = {
  claim: { True: [182, 239, 120, 26], False: [338, 238, 120, 27] },
  service: { save: [391, 317, 106, 16] },
  station_select: { Show: [270, 281, 100, 18], Passport: [198, 146, 74, 92], Phone: [283, 146, 74, 92], 'Bank card': [367, 146, 74, 92] },
  station_done: { Completed: [282, 299, 90, 14] },
  lucky_question: { 'Why?': [354, 203, 140, 26] },
  lucky_fu_reveal: { 'Got it': [370, 237, 108, 16] },
  lucky_fish_reveal: { 'Got it': [370, 243, 108, 16] },
  phrase_xiexie: { Play: [196, 275, 114, 24], 'Got it': [347, 275, 133, 24] },
  reveal_but: { Continue: [337, 293, 108, 16] },
  reveal_false: { Continue: [337, 241, 108, 16] },
  reveal_true: { Continue: [337, 241, 108, 16] },
  news_flash: { 'Got it': [402, 259, 84, 16] },
  badge_collected: { 'Got it': [256, 275, 128, 20] },
  signup: { Verify: [37, 304, 254, 18] },
  signup_ok: { Continue: [47, 286, 234, 22] },
  pay_pay: { Pay: [57, 304, 214, 18] },
  pay_confirm: { 'Confirm payment': [57, 280, 214, 20] },
  pay_paid: { Done: [69, 286, 190, 22] },
  // 上海包（12-10）
  border_check_before: { 'Hand over passport': [494, 313, 120, 16] },
  border_check_stamped: { Continue: [494, 313, 120, 16] },
  wallet_a: { 'Add card': [143, 231, 135, 23], Next: [361, 253, 139, 24] },
  wallet_b: { Verify: [144, 239, 130, 26], OK: [367, 258, 130, 18] },
  news_flash_sh: { 'Got it': [402, 259, 84, 16] },
  tax_shopping: { 'Get tax refund': [253, 288, 137, 18] },
  tax_refund: { Cash: [327, 187, 55, 27], Card: [395, 187, 54, 27], Confirm: [251, 285, 144, 20] },
  service_sh_c1: { save: [391, 317, 106, 16] }
};
// 注册页的姓名栏：[x, y, w, h, 字的 y]
const FIELDS = {
  signup_form: { nationality: [37, 140, 254, 18, 149], surname: [37, 172, 254, 18, 181], given: [37, 204, 254, 18, 213], dob: [37, 268, 254, 18, 277] },
  signup_fail: { nationality: [37, 167, 254, 16, 175], surname: [37, 196, 254, 16, 203], given: [37, 225, 254, 16, 232], dob: [37, 283, 254, 16, 291] }
};
// 揭晓卡上画死的 ✓ / ✗：范围 (84, 192, 22, 16)，TRUE 卡是 ✓、FALSE 卡是 ✗；「有坑」卡的 ✓ 在 y 往上 52 px
const ICON = { x: 84, y: 192, w: 22, h: 16 };
// 咩咩表情：B 的大头像只有 6 种
const MIMI_FACE = { smile: 'smile', curious: 'smile', happy: 'smile', wink: 'wink', deadpan: 'deadpan', surprised: 'surprised', worried: 'worried', bonk: 'bonk' };
// 两部手机并排的界面（钱包）：每部手机的范围
const PHONES = [[101, 40, 212, 280], [327, 40, 212, 280]];
const CITY_LABEL = { shanghai: 'Shanghai', beijing: 'Beijing', chengdu: 'Chengdu', xian: 'Chengdu', chaoshan: 'Chaoshan' };

const en = v => (v == null ? '' : typeof v === 'string' ? v : (v.en ?? v.zh ?? ''));
const zh = v => (v && typeof v === 'object' ? (v.zh ?? '') : '');
const col = c => parseInt(String(c).replace('#', '0x'));
// 对话框：16 px、一页 2 行（B 的设计）。放不下就翻页，但按句子断，不把一句话切在两页中间
const LINE_SIZE = 16, LINE_STEP = 20, LINES = 2;

// 把一句台词分成几页：先按句子，句子太长再按逗号，还不行才按行硬切
function paginate(text, measure, per, cjk) {
  const join = (a, b) => (a ? a + (cjk ? '' : ' ') + b : b);
  const split = (str, re) => str.split(re).map(x => x.trim()).filter(Boolean);
  const sentRe = cjk ? /(?<=[。！？…])/ : /(?<=[.!?…])\s+/;
  const clauseRe = cjk ? /(?<=[，；：、])/ : /(?<=[,;:])\s+/;
  const pages = [];
  const pack = (pieces, fallback) => {
    let cur = '';
    pieces.forEach(pc => {
      const cand = join(cur, pc);
      if (measure(cand).length <= per) { cur = cand; return; }
      if (cur) pages.push(cur);
      cur = '';
      if (measure(pc).length <= per) cur = pc;
      else fallback(pc);
    });
    if (cur) pages.push(cur);
  };
  const hard = pc => {
    const ls = measure(pc);
    for (let i = 0; i < ls.length; i += per) pages.push(ls.slice(i, i + per).join(cjk ? '' : ' '));
  };
  pack(split(text, sentRe), sent => pack(split(sent, clauseRe), hard));
  return pages.length ? pages : [''];
}

// ---------- 读素材（BootScene 调用） ----------
export function loadUi2(scene, json, dir) {
  const files = new Set();
  const walk = v => {
    if (typeof v === 'string') { if (/\.png$/.test(v) && !/[{\s]/.test(v)) files.add(v); }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(json.ui || Object.fromEntries(Object.entries(json).filter(([, v]) => v && v.layer))); walk(json.dialog); walk(json.bonk); walk(json.portraits);
  if (json.dialog && typeof json.dialog === 'object') {   // 徽章、咩咩探头只在北京包里
    ['shanghai', 'beijing', 'chengdu', 'chaoshan'].forEach(c => { files.add(`badges/badge_${c}.png`); files.add(`badges/badge_${c}_locked.png`); });
    ['L', 'R'].forEach(s => ['wink', 'deadpan', 'curious'].forEach(f => ['body', 'hooves'].forEach(p => files.add(`mimi_peek/mimi_peek${s}_${f}_${p}.png`))));
  }
  files.forEach(f => { if (!scene.textures.exists(P + dir + f)) scene.load.image(P + dir + f, dir + f); });
}

// 把几个包的 ui 合在一起：每个界面记住自己的文件夹（_dir）。同名的界面（比如上海和北京都有 pay_pay），
// 后来的包用「包名/界面名」存，例如 shanghai_v1/pay_pay
export function mergeUi2(world, json, dir) {
  const pack = dir.replace(/\/$/, '').split('/').pop();
  world.ui2 = world.ui2 || {};
  // 单独一张卡的文件（比如 service_sh_c1_layout.json）没有 ui 这一层：顶层带 layer 的就当作界面
  const ui = json.ui || Object.fromEntries(Object.entries(json).filter(([, v]) => v && v.layer));
  Object.entries(ui).forEach(([k, v]) => {
    const spec = { ...v, _dir: dir };
    world.ui2[pack + '/' + k] = spec;
    if (!world.ui2[k]) world.ui2[k] = spec;
  });
  // 对话框、顶头特效、徽章、咩咩探头这些公用零件以第一个有它们的包（北京）为准
  if (json.dialog && typeof json.dialog === 'object' && !world.dialog2) { world.dialog2 = json.dialog; world.ui2base = dir; }
  if (json.bonk && !world.bonk2) world.bonk2 = json.bonk;
  world.portraitDir = world.portraitDir || {};
  if (json.portraits && typeof json.portraits === 'object') Object.keys(json.portraits).forEach(n => { if (!world.portraitDir[n]) world.portraitDir[n] = dir; });
}

export const Ui2Mixin = {
  // ---------- 小工具 ----------
  tk(spec, file) { return P + spec._dir + file; },        // 某张界面所在包里的图
  bk(file) { return P + this.W.ui2base + file; },         // 公用零件（北京包）
  u2key(file) { return P + file; },
  // 当前语言：英文模式只显示英文，中文模式显示中文（没有中文就退回英文）
  Lx(v) { return this.S.lang === 'zh' ? (zh(v) || en(v)) : en(v); },
  has2(file) { return this.textures.exists(P + file); },   // file 带包的文件夹

  // 一行字：y 是大写字母的中线；bold = 画两次，第二次 x + 1
  t2(t, over = {}) {
    const o = { ...t, ...over };
    const mk = dx => {
      const tx = this.add.text(o.x + dx, o.y, o.text, { fontFamily: this.FONT, fontSize: o.size + 'px', color: o.color, resolution: this.res() });
      tx.setOrigin(o.anchor === 'mm' ? 0.5 : o.anchor === 'rm' ? 1 : 0, 0.5);
      if (o.rotate) tx.setAngle(o.rotate);
      if (o.alpha != null) tx.setAlpha(o.alpha);
      return tx;
    };
    return o.bold ? [mk(0), mk(1)] : [mk(0)];
  },

  // 一张界面：opts.text = { 序号 或 原文字: 新文字 / {text, x, y, size, color, rotate} / null(不画) }
  screen2(id, opts = {}) {
    const spec = this.W.ui2[id];
    if (!spec) { this.showError('找不到界面', `beijing_v2_layout.json 的 ui 里没有「${id}」。`); return null; }
    const items = [];
    if (opts.dim !== false && this.hud) this.hud.setVisible(false);   // 弹卡片时先藏左上角
    if (opts.dim !== false) {
      if (spec.phone || spec.dim2) items.push(this.add.rectangle(0, 0, 640, 360, 0x180E0A, spec.dim2 || 0.59).setOrigin(0));
      else if (id !== 'chapter_title') items.push(this.add.rectangle(0, 0, 640, 360, 0x000000, 0.28).setOrigin(0));
    }
    const m = opts.mimi === false ? null : spec.mimi;
    if (m) items.push(this.add.image(m.body.x, m.body.y, this.tk(spec, m.body.file)).setOrigin(0));
    items.push(this.add.image(0, 0, this.tk(spec, spec.layer)).setOrigin(0));
    if (m) items.push(this.add.image(m.hooves.x, m.hooves.y, this.tk(spec, m.hooves.file)).setOrigin(0));
    const over = opts.text || {};
    spec.text.forEach((t, i) => {
      let v = i in over ? over[i] : (t.text in over ? over[t.text] : undefined);
      if (v === null) return;
      if (typeof v === 'string') v = { text: v };
      // 揭晓卡、快讯卡的正文两行不加粗（组员反馈粗体糊成一团）
      if (i <= 1 && /^(reveal_|news_flash)/.test(id.split('/').pop())) v = { ...(v || {}), bold: false };
      items.push(...this.t2(t, v || {}));
    });
    if (spec.stamp && opts.stamp !== false) {
      const st = this.add.image(spec.stamp.x + 38, spec.stamp.y + 38, this.tk(spec, spec.stamp.file)).setScale(1.6).setAlpha(0);
      this.tweens.add({ targets: st, scale: 1, alpha: 1, duration: 220, ease: 'Back.out', delay: 150 });
      items.push(st);
    }
    (opts.extra || []).forEach(o => items.push(o));
    if (m && this.mimi) this.mimi.setVisible(false);   // 卡片上有咩咩时，场景里那只先藏起来
    this.ui.add(items);
    return items;
  },

  // 透明的点击区
  hot(r, fn, pad = 2) {
    const z = this.add.rectangle(r[0] - pad, r[1] - pad, r[2] + pad * 2, r[3] + pad * 2, 0, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    z.on('pointerdown', (p, x, y, ev) => { ev && ev.stopPropagation && ev.stopPropagation(); fn(); });
    this.ui.add(z);
    return z;
  },

  // 界面上的主按钮：点它或按空格都行
  primary2(r, fn) {
    this.primary = fn;
    if (r) this.hot(r, fn);
  },

  shake(objs, dx = 2) {
    [].concat(objs).forEach(o => this.tweens.add({ targets: o, x: o.x + dx, duration: 50, yoyo: true, repeat: 2 }));
  },

  // =====================================================================
  // 对话框 v2：宽矮框 + 大头像 + 名牌；中文字幕放在框的上面
  // =====================================================================
  portraitFile(speaker, face, text) {
    if (speaker === 'mimi') return `${this.W.ui2base}portraits/portrait_mimi_${MIMI_FACE[face] || 'smile'}.png`;
    const info = this.W.npcs[speaker] || {};
    if (!info.portrait) return null;
    const expr = face === 'laugh' || face === 'surprised' ? face : (/^(haha|ha!)/i.test(text || '') ? 'laugh' : 'smile');
    return `${(this.W.portraitDir || {})[info.portrait] || this.W.ui2base}portraits/portrait_${info.portrait}_${expr}.png`;
  },

  speakerName(speaker) {
    if (speaker === 'mimi') return { en: 'Mimi', zh: '咩咩' };
    const info = this.W.npcs[speaker];
    if (!info) return null;
    if (speaker === 'player' || !info.name) return { en: this.profile.name };
    return info.name;
  },

  // 画一句话（可以翻页）。right = 打开手机时用右边的小框
  // at = [x, y]：把小框挪到别处（上海钱包页放在左下角）
  drawLine2(line, page, right, at) {
    const D = this.W.dialog2;
    const box = right ? D.right_box : D.bottom_box;
    const [ox, oy, bw, bh] = box.rect;
    const [bx, by] = at || [ox, oy];
    const size = right ? box.text.size : LINE_SIZE;
    const items = [this.add.image(bx - ox, by - oy, this.bk(box.file)).setOrigin(0)];
    // 头像
    const pf = line.speaker ? this.portraitFile(line.speaker, line.face, en(line.text)) : null;
    let colRight = bx + 8;
    if (pf && this.has2(pf)) {
      items.push(this.add.image(bx + 4 + 40, by + bh - 2, P + pf).setOrigin(0.5, 1));
      colRight = bx + 4 + 80;
    } else if (line.speaker && this.W.npcs[line.speaker] && this.W.npcs[line.speaker].sprite && this.textures.exists(this.W.npcs[line.speaker].sprite)) {
      // 没有大头像的 NPC：用小人放大 2 倍
      items.push(this.add.sprite(bx + 4 + 40, by + bh - 2, this.W.npcs[line.speaker].sprite, 0).setOrigin(0.5, 1).setScale(2).setCrop(0, 0, 32, 40));
      colRight = bx + 4 + 80;
    }
    // 名牌
    const nm = line.speaker ? this.speakerName(line.speaker) : null;
    let plateRight = colRight;
    if (nm) {
      const label = this.Lx(nm);
      const probe = this.add.text(0, 0, label, { fontFamily: this.FONT, fontSize: '12px' });
      const w = Math.max(96, Math.ceil(probe.width) + 28);
      probe.destroy();
      const px = colRight + 2, py = by - 10;
      items.push(this.add.nineslice(px, py, this.bk(D.name_plate.file), null, w, 22, 6, 6, 6, 6).setOrigin(0));
      items.push(...this.t2({ text: label, x: px + w / 2, y: py + 11, size: 12, color: D.name_plate.text.color, anchor: 'mm', bold: true }));
      plateRight = px + w;
    }
    // 正文：按行分页，每页 box.lines 行
    const tx = pf || (line.speaker && colRight > bx + 8) ? bx + 94 : bx + 20;
    const ax = right ? bx + bw - 30 : bx + bw - 76, ay = by + bh - 18;   // 翻页箭头的位置，字不能压到它
    const width = (right ? bx + bw - 44 : ax - 12) - tx;
    const per = right ? (box.lines || 2) : LINES;
    const full = this.fill(this.Lx(line.text));
    const cacheKey = `${right}|${width}|${size}|${full}`;
    if (!line._pages || line._pages.key !== cacheKey) {
      const probe = this.add.text(0, 0, '', { fontFamily: this.FONT, fontSize: size + 'px', wordWrap: { width, useAdvancedWrap: true } });
      const measure = str => { probe.setText(str); return probe.getWrappedText(); };
      const list = paginate(full, measure, per, /[\u4e00-\u9fff]/.test(full)).map(measure);
      probe.destroy();
      Object.defineProperty(line, '_pages', { value: { key: cacheKey, list }, writable: true, configurable: true, enumerable: false });
    }
    const pageLines = line._pages.list;
    const pages = pageLines.length;
    const y0 = right ? by + 30 : by + 24, dy = right ? 16 : LINE_STEP;
    (pageLines[page] || []).forEach((s, i) => {
      items.push(...this.t2({ text: s, x: tx, y: y0 + dy * i, size, color: box.text.color, anchor: 'lm' }));
    });
    // 翻页箭头
    const arrow = this.add.image(ax, ay, this.bk(D.bottom_box.next_arrow.file)).setOrigin(0);
    this.tweens.add({ targets: arrow, y: ay + 1, duration: 400, yoyo: true, repeat: -1 });
    items.push(arrow);
    if (pages > 1) items.push(...this.t2({ text: `${page + 1}/${pages}`, x: ax - 6, y: ay + 2, size: 10, color: '#7A4224', anchor: 'rm' }));
    return { items, pages };
  },

  showLine2(line) {
    this.clearUI();
    this.mode = 'line';
    this.lastLine = line;
    let page = 0;
    const show = () => {
      this.ui.removeAll(true);
      const { items, pages } = this.drawLine2(line, page, !!this.phoneOpen);
      this.ui.add(items);
      this.pageNext = page < pages - 1 ? () => { page += 1; show(); } : null;
    };
    show();
  },

  // 手机打开时，流程里插一句咩咩的话（右边小框），说完回到 onDone
  say2(line, onDone) {
    const prevMode = this.mode;
    this.mode = 'subline';
    let page = 0;
    const layer = this.add.container(0, 0);
    this.ui.add(layer);
    const show = () => {
      layer.removeAll(true);
      const { items, pages } = this.drawLine2(line, page, !!this.phoneOpen);
      layer.add(items);
      this.subAdvance = () => {
        if (page < pages - 1) { page += 1; show(); return; }
        layer.destroy();
        this.subAdvance = null;
        this.mode = prevMode;
        if (onDone) onDone();
      };
    };
    show();
  },

  // 选项：按钮叠在对话框右上方
  showChoose2(options) {
    this.clearUI();
    this.mode = 'choice';
    this.choiceGo = [];
    const D = this.W.dialog2, C2 = D.choices;
    const [bx, by] = D.bottom_box.rect;
    const { items } = this.drawLine2({ speaker: 'mimi', face: 'curious', text: { en: 'What will you do?', zh: '你要怎么做？' } }, 0, false);
    this.ui.add(items);
    const n = options.length;
    options.forEach((o, i) => {
      const y = by - 12 - (n - i) * 36;
      const img = this.add.image(C2.x, y, this.bk(C2.off)).setOrigin(0);
      const label = `${i + 1}. ${this.Lx(o.label)}`;
      const t = this.add.text(C2.x + 88, y + 15, label, { fontFamily: this.FONT, fontSize: '12px', color: C2.text.color, resolution: this.res() }).setOrigin(0.5);
      if (t.width > 166) t.setFontSize(10);
      const go = () => {
        if (o.set) [].concat(o.set).forEach(f => { this.S.flags[f] = true; });
        if (o.run) this.play(o.run, this.onDialogueDone);
        else this.next();
      };
      const z = this.add.rectangle(C2.x, y, 176, 30, 0, 0).setOrigin(0).setInteractive({ useHandCursor: true });
      z.on('pointerover', () => img.setTexture(this.bk(C2.on)));
      z.on('pointerout', () => img.setTexture(this.bk(C2.off)));
      z.on('pointerdown', go);
      this.ui.add([img, t, z]);
      this.choiceGo.push(go);
    });
  },

  // =====================================================================
  // 各种卡片
  // =====================================================================
  // 通用：{ screen: id }，有按钮就点按钮，没有就点任意处 / 空格
  showScreen2(s, after) {
    this.clearUI();
    this.mode = 'screen';
    const id = s.screen;
    this.screen2(id, { text: s.screenText });
    const done = after || (() => this.next());
    const spec = this.W.ui2[id];
    const bid = id.split('/').pop();
    const btn = BTN[bid] && Object.values(BTN[bid])[0];
    if (btn) this.primary2(btn, done);
    else {
      this.primary2(null, done);
      const z = this.add.rectangle(0, 0, 640, 360, 0, 0).setOrigin(0).setInteractive();
      z.on('pointerdown', done);
      this.ui.add(z);
      if (spec && !spec.phone) this.ui.add(this.continueHint(624, 352));
    }
  },

  // 章节字幕（B 的全屏图），同时更新左上角日期
  showChapter2(s) {
    const parts = en(s.subtitle).split(' · ');
    if (/\d{4}/.test(parts[0])) { this.S.hud.date = parts.slice(0, 2).join(' · '); this.drawHud(); }
    this.showScreen2(s);
    this.hud.setVisible(false);
  },

  // 题目卡：True / False
  showClaim2(id, q, revealNow) {
    this.clearUI();
    this.mode = 'choice';
    const scr = q.card.claim;
    this.screen2(scr, { text: q.card.claimText });
    const pick = guess => {
      this.S.guesses[id] = guess;
      if (revealNow) return this.showReveal2(id, q);
      this.next();
    };
    this.keyChoice = pick;
    this.hot(BTN.claim.True, () => pick(true));
    this.hot(BTN.claim.False, () => pick(false));
    if (zh(q.question) && this.S.lang === 'zh') {
      this.ui.add(this.add.text(320, 226, zh(q.question), { fontFamily: this.FONT, fontSize: '12px', color: '#7A4224', resolution: this.res() }).setOrigin(0.5));
    }
  },

  // 揭晓卡：TRUE / FALSE / 有坑（officially true, but…）；✓ / ✗ 按玩家猜的对错换
  showReveal2(id, q) {
    this.clearUI();
    this.mode = 'screen';
    const scr = q.card.reveal;
    const spec = this.W.ui2[scr];
    const truth = q.answer === true || q.answer === 'true';
    const guessed = id in this.S.guesses;
    const right = guessed && this.S.guesses[id] === truth;
    const over = { ...(q.card.revealText || {}) };
    spec.text.forEach((t, i) => {
      if (t.text === 'You guessed right!' || t.text === 'Not quite!') {
        over[i] = !guessed ? null : right ? { text: 'You guessed right!', color: '#3A5E38' } : { text: 'Not quite!', color: '#A0461F' };
        this.verdictY = t.y;
      }
    });
    this.screen2(scr, { text: over });
    // 换 ✓ / ✗：从另一张卡上剪下来盖住
    const bakedTick = scr !== 'reveal_false';
    if (guessed && right !== bakedTick) {
      const src = right ? 'ui/reveal_true.png' : 'ui/reveal_false.png';
      const dy = Math.round(this.verdictY - 200);
      this.ui.add(this.add.rectangle(ICON.x, ICON.y + dy, ICON.w, ICON.h, 0xFCE3BC).setOrigin(0));
      this.ui.add(this.add.image(0, dy, this.bk(src)).setOrigin(0).setCrop(ICON.x, ICON.y, ICON.w, ICON.h));
    } else if (!guessed) {
      this.ui.add(this.add.rectangle(ICON.x, ICON.y + Math.round(this.verdictY - 200), ICON.w, ICON.h, 0xFCE3BC).setOrigin(0));
    }
    this.primary2(BTN[scr].Continue, () => this.next());
  },

  // 服务卡
  showCard2(id) {
    if (!this.S.cards.includes(id)) this.S.cards.push(id);
    this.clearUI();
    this.mode = 'screen';
    this.screen2('service_' + id.replace(/-/g, '_'));
    this.primary2(BTN.service.save, () => this.next());
  },

  // 吉祥话卡：问 Why? → 揭晓 → Got it
  showLucky2(l) {
    const cfg = typeof l === 'string' ? { base: l } : l;
    const base = cfg.base || 'fu';
    this.clearUI();
    this.mode = 'screen';
    this.screen2(`lucky_${base}_question`, { text: cfg.question });
    const reveal = () => {
      this.clearUI();
      this.mode = 'screen';
      this.screen2(`lucky_${base}_reveal`, { text: cfg.reveal });
      this.primary2(BTN[`lucky_${base}_reveal`]['Got it'], () => this.next());
    };
    this.primary2(BTN.lucky_question['Why?'], reveal);
  },

  // 拜年话卡（B 的「谢谢」卡版式，字换成剧本里教的那句）
  showTeach2(t) {
    this.clearUI();
    this.mode = 'screen';
    const big = t.zh.length > 2 ? 24 : 36;
    this.screen2('phrase_xiexie', {
      text: {
        'Phrase Card': 'New Year Phrase', '谢谢': { text: t.zh, size: big }, 'xièxie': t.pinyin || '',
        'Thank you': en(t.en || t.meaning), Play: { text: 'Play', alpha: 0.45 }
      }
    });
    this.ui.add(this.t2({ text: '(audio coming soon)', x: 253, y: 310, size: 8, color: '#FCEBC8', anchor: 'mm', alpha: 0.8 }));
    this.primary2(BTN.phrase_xiexie['Got it'], () => this.next());
  },

  // 获得徽章
  showBadge2(city) {
    if (!this.S.badges.includes(city)) this.S.badges.push(city);
    this.drawHud();
    this.clearUI();
    this.mode = 'screen';
    const spec = this.W.ui2.badge_collected;
    const show = c => (c === 'chengdu' ? 'xian' : c);   // 第三站暂用西安的 id
    const label = CITY_LABEL[city] || city;
    const extra = [];
    const bb = spec.badge_big;
    const cityFile = city === 'xian' ? 'chengdu' : city;
    extra.push(this.add.image(bb.x, bb.y, this.bk(`badges/badge_${cityFile}.png`)).setOrigin(0).setScale(bb.scale));
    spec.badge_row.forEach(r => {
      const got = this.S.badges.includes(show(r.city)) || this.S.badges.includes(r.city);
      extra.push(this.add.image(r.x, r.y, this.bk(`badges/badge_${r.city}${got ? '' : '_locked'}.png`)).setOrigin(0).setScale(r.size / 32));
    });
    this.screen2('badge_collected', { text: { 'Beijing badge collected!': `${label} badge collected!`, '2 / 4': `${this.S.badges.length} / 4` }, extra });
    this.primary2(BTN.badge_collected['Got it'], () => this.next());
  },

  // 进站：选证件 → 核验通过
  showStation2() {
    this.clearUI();
    this.mode = 'screen';
    const items = this.screen2('station_select');
    const ask = items.filter(o => o.text === 'ID, please!');
    const done = () => {
      this.clearUI();
      this.mode = 'screen';
      this.screen2('station_done');
      this.primary2(BTN.station_done.Completed, () => this.next());
    };
    const wrong = () => {
      ask.forEach(o => o.setText('Passport, please!'));
      this.shake(ask, 2);
    };
    this.hot(BTN.station_select.Phone, wrong);
    this.hot(BTN.station_select['Bank card'], wrong);
    this.hot(BTN.station_select.Passport, done);
    this.primary2(BTN.station_select.Show, done);
  },

  // =====================================================================
  // 手机：12306 护照注册、扫码付款
  // =====================================================================
  openPhone(id, opts = {}) {
    // 手机放在一个以手机中心为原点的 container 里，顶头时整个手机可以转
    if (this.phoneC) this.phoneC.destroy();
    this.ui.removeAll(true);
    const items = this.screen2(id, { ...opts, dim: false });
    this.ui.remove(items);
    const cx = 164, cy = 180;
    items.forEach(o => { o.x -= cx; o.y -= cy; });
    if (!this.phoneDim) this.phoneDim = this.u(this.add.rectangle(0, 0, 640, 360, 0x180E0A, 0.59).setOrigin(0).setDepth(-1));
    this.phoneDim.setVisible(true);
    this.phoneC = this.u(this.add.container(cx, cy, items).setDepth(-1));
    this.uiLayer.sendToBack(this.phoneC); this.uiLayer.sendToBack(this.phoneDim);
    this.phoneOpen = true;
    if (this.hud) this.hud.setVisible(false);   // 左上角的提示会压在手机顶上
    if (this.mimi) this.mimi.setVisible(true);
    return items;
  },

  closePhone() {
    if (this.phoneC) { this.phoneC.destroy(); this.phoneC = null; }
    if (this.phoneDim) this.phoneDim.setVisible(false);
    this.phoneOpen = false;
    if (this.hud) this.hud.setVisible(true);
  },

  // 入境卡上选的国籍、护照号（打码）。马来西亚护照号是 A 开头，其他国家不写字母
  idInfo() {
    const n = this.profile.nationality;
    return { nation: n && n !== 'Other' ? n : 'Your country', pass: n === 'Malaysia' ? 'A•••••' : '••••••' };
  },

  phoneText(t, over = {}) {
    const objs = this.t2(t, over);
    objs.forEach(o => { o.x -= 164; o.y -= 180; });
    this.phoneC.add(objs);
    return objs;
  },

  // ---- 12306 护照注册（bj-22 / bj-23）----
  phoneSignup(s) {
    this.clearUI();
    this.mode = 'screen';
    // 护照上的名字 = 入境卡上填的姓和名（大写）
    const passportName = { surname: String(this.profile.family || 'TRAVELER').toUpperCase(), given: String(this.profile.name || 'ALEX').toUpperCase() };
    const id = this.idInfo();
    let fixed = false, failed = 0;
    const values = layer => {
      const F = FIELDS[layer];
      const v = fixed ? passportName : { surname: '', given: this.profile.name || 'Alex' };
      const color = '#3B1E14';
      this.phoneText({ text: id.nation, x: 44, y: F.nationality[4], size: 12, color: '#7A4224', anchor: 'lm' });
      if (v.surname) this.phoneText({ text: v.surname, x: 44, y: F.surname[4], size: 12, color, anchor: 'lm' });
      this.phoneText({ text: v.given, x: 44, y: F.given[4], size: 12, color, anchor: 'lm' });
      this.phoneText({ text: '••/••/••••', x: 44, y: F.dob[4], size: 12, color, anchor: 'lm' });
    };
    const fixHot = layer => {
      const F = FIELDS[layer];
      [F.surname, F.given].forEach(r => this.hot(r, () => {
        if (fixed) return;
        fixed = true;
        showForm('signup_fail', true);
      }, 0));
    };
    const showForm = (layer, hint = true) => {
      this.ui.removeAll(true);
      this.openPhone(layer, { text: { 'E••••••••': id.pass } });
      values(layer);
      if (layer === 'signup_fail') {
        fixHot(layer);
        if (!fixed && hint) this.ui.add(this.t2({ text: 'Tap a name field to copy it from your passport.', x: 330, y: 262, size: 12, color: '#FCEBC8', anchor: 'lm' }));
      }
      this.primary2(BTN.signup.Verify, verify);
    };
    const verify = () => {
      if (fixed) return okScreen();
      failed += 1;
      if (failed === 1) {
        showForm('signup_fail', false);
        this.phoneBonk(() => this.say2(s.fail || { speaker: 'mimi', face: 'bonk', text: { en: 'Bonk! Your name has to match your passport exactly.' } }, () => showForm('signup_fail')));
      } else {
        // 第二次再错：不顶头，只把两个名字栏标红
        const F = FIELDS.signup_fail;
        [F.surname, F.given].forEach(r => {
          const g = this.add.rectangle(r[0] - 164, r[1] - 180, r[2], r[3], 0, 0).setOrigin(0).setStrokeStyle(2, 0xC0392B);
          this.phoneC.add(g);
          this.tweens.add({ targets: g, alpha: 0.2, duration: 200, yoyo: true, repeat: 2 });
        });
      }
    };
    const okScreen = () => {
      this.ui.removeAll(true);
      this.openPhone('signup_ok', { text: { 'E••••••••': id.pass } });
      this.primary2(BTN.signup_ok.Continue, () => { this.closePhone(); this.next(); });
    };
    showForm('signup_form');
  },

  // 手机顶头：整台手机转 5°，左右抖，特效按 JSON 的 bonk
  phoneBonk(onDone) {
    const B = this.W.bonk2;
    const ph = this.phoneC;
    this.primary = null;
    this.mode = 'anim2';
    this.tweens.add({ targets: ph, angle: -5, duration: 80, onComplete: () =>
      this.tweens.add({ targets: ph, x: ph.x + 3, yoyo: true, repeat: 2, duration: 50, onComplete: () =>
        this.tweens.add({ targets: ph, angle: 0, duration: 400 }) }) });
    const fx = [];
    const burst = this.add.image(B.burst.x, B.burst.y, this.bk(B.burst.file)).setOrigin(0).setScale(0);
    this.tweens.add({ targets: burst, scale: { from: 0, to: 1.15 }, duration: 140, onComplete: () => this.tweens.add({ targets: burst, scale: 1, duration: 60 }) });
    this.tweens.add({ targets: burst, alpha: 0, delay: 1700, duration: 300 });
    fx.push(burst);
    B.stars.forEach((st, i) => {
      const img = this.add.image(st.x, st.y, this.bk(st.file)).setOrigin(0);
      const t0 = i * 300;
      const ev = this.time.addEvent({ delay: 16, loop: true, callback: () => {
        const a = ((this.time.now + t0) % 600) / 600 * Math.PI * 2;
        img.setPosition(st.x + Math.cos(a) * 3, st.y + Math.sin(a) * 3);
      } });
      img.once('destroy', () => ev.remove());
      fx.push(img);
    });
    const lines = this.add.image(B.motion_lines.x, B.motion_lines.y, this.bk(B.motion_lines.file)).setOrigin(0);
    this.tweens.add({ targets: lines, alpha: 0, duration: 100, yoyo: true, repeat: 1, onComplete: () => lines.setAlpha(0) });
    fx.push(lines);
    this.ui.add(fx);
    this.time.delayedCall(700, () => {
      this.mode = 'screen';
      if (onDone) onDone();
      this.time.delayedCall(1300, () => fx.forEach(f => f.destroy()));
    });
  },

  // ---- 扫码付款（bj-13）----
  phonePay(s) {
    this.clearUI();
    this.mode = 'screen';
    const amount = s.amount || 30;
    const money = `¥${amount.toFixed(2)}`;
    const pk = s.pack ? s.pack + '/' : '';   // 上海用 shanghai_v1/ 那套（便利店）
    const item = en(s.item) || (s.pack ? 'Convenience Store' : 'New Year Couplets');
    const names = n => ({ 'New Year Couplets': n, 'Convenience Store': n, 'Paid to New Year Couplets': 'Paid to ' + n, 'Paid to Convenience Store': 'Paid to ' + n });
    let typed = '';
    // 1. 扫码
    this.openPhone(pk + 'pay_scan');
    const toPay = () => {
      this.ui.removeAll(true);
      this.openPhone(pk + 'pay_pay', { text: { ...names(item), '¥ 30.00': { text: '¥ ' } } });
      const amt = this.phoneC.list.filter(o => o.text === '¥ ');
      const render = () => amt.forEach(o => o.setText('¥ ' + (typed || '0')));
      render();
      const key = d => { if (typed.length < 4) { typed = (typed === '0' ? '' : typed) + d; render(); } };
      const back = () => { typed = typed.slice(0, -1); render(); };
      const rows = [214, 239, 264];
      [[1, 2, 3], [4, 5, 6], [7, 8, 9]].forEach((row, ri) => row.forEach((d, ci) => this.hot([84 + ci * 80 - 36, rows[ri] - 10, 72, 19], () => key(String(d)), 0)));
      this.hot([164 - 36, 289 - 10, 72, 19], () => key('0'), 0);
      this.hot([244 - 36, 289 - 10, 72, 19], back, 0);
      this.onKey = ev => {
        if (/^[0-9]$/.test(ev.key)) key(ev.key);
        else if (ev.key === 'Backspace') back();
      };
      const pay = () => {
        if (Number(typed) !== amount) {
          this.shake(amt, 3);
          return;
        }
        this.onKey = null;
        confirm();
      };
      this.primary2(BTN.pay_pay.Pay, pay);
      if (s.hint) this.say2({ speaker: 'mimi', face: 'smile', text: s.hint }, () => this.primary2(null, pay));
    };
    const confirm = () => {
      this.ui.removeAll(true);
      this.openPhone(pk + 'pay_confirm', { text: { ...names(item), '¥30.00': money, '¥ 30.00': `¥ ${amount.toFixed(2)}` } });
      this.primary2(BTN.pay_confirm['Confirm payment'], paid);
    };
    const paid = () => {
      this.ui.removeAll(true);
      this.openPhone(pk + 'pay_paid', { text: { ...names(item), '¥30.00': money } });
      this.primary2(BTN.pay_paid.Done, () => { this.closePhone(); this.next(); });
    };
    this.primary2(null, toPay);
    const z = this.add.rectangle(24, 4, 280, 352, 0, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    z.on('pointerdown', toPay);
    this.ui.add(z);
    this.ui.add(this.t2({ text: 'Tap the phone to scan', x: 330, y: 330, size: 12, color: '#FCEBC8', anchor: 'lm' }));
  },

  // =====================================================================
  // 上海（shanghai_v1）
  // =====================================================================
  // 玩家自己的半身像（正面待机帧），画到一张小图上：photo = 护照照片，circle = 右边圆框
  playerBust(kind) {
    const key = 'bust_' + kind;
    if (this.textures.exists(key)) this.textures.remove(key);
    const src = this.textures.get('player');
    if (!src || src.key === '__MISSING') return null;
    const fr = src.get(1);
    const img = fr.source.image;
    const k = kind === 'circle' ? 2 : 1;
    const size = kind === 'circle' ? 50 : 30, wd = kind === 'circle' ? 50 : 26;
    const c = this.textures.createCanvas(key, wd, size);
    const ctx = c.getContext();
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    if (kind === 'circle') { ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); ctx.clip(); }
    ctx.fillStyle = kind === 'circle' ? '#CDB9A0' : '#CDB19E';
    ctx.fillRect(0, 0, wd, size);
    // 头顶留 2 px，人物居中；只画到胸口
    const sw = Math.ceil(wd / k), sx = fr.cutX + 16 - sw / 2, sy = fr.cutY + 2;
    ctx.drawImage(img, sx, sy, sw, Math.ceil(size / k), 0, 2, sw * k, Math.ceil(size / k) * k);
    ctx.restore();
    c.refresh();
    return key;
  },

  // 边检：交护照 → 盖章 → Welcome to China!
  showBorder2() {
    this.clearUI();
    this.mode = 'screen';
    const busts = () => {
      const ex = [];
      const ph = this.playerBust('photo'), ci = this.playerBust('circle');
      // 护照照片框是斜的：先用照片底色把图里的灰色占位人像整片盖掉，再放玩家半身像
      const g = this.add.graphics().fillStyle(0xCDB19E, 1)
        .fillPoints([{ x: 241, y: 263 }, { x: 273, y: 265 }, { x: 269, y: 296 }, { x: 235, y: 295 }], true);
      ex.push(g);
      if (ph) ex.push(this.add.image(242, 265, ph).setOrigin(0));
      if (ci) ex.push(this.add.image(506, 240, ci).setOrigin(0.5));
      return ex;
    };
    this.screen2('border_check_before', { extra: busts() });
    this.primary2(BTN.border_check_before['Hand over passport'], () => {
      this.clearUI();
      this.mode = 'screen';
      const items = this.screen2('border_check_stamped', { extra: busts() });
      // 印章已经画进图里：整张卡轻轻一震 + 一道白光，当作「啪」地盖下去
      const flash = this.add.rectangle(0, 0, 640, 360, 0xFFF6E0, 0.7).setOrigin(0);
      this.ui.add(flash);
      this.tweens.add({ targets: flash, alpha: 0, duration: 250 });
      this.cameras.main.shake(150, 0.004);
      this.primary2(BTN.border_check_stamped.Continue, () => this.next());
    });
  },

  // 机场服务台开钱包：左边手机 → 右边手机，没轮到的那部压暗
  showWallet2(s) {
    const dimPhone = i => {
      const r = PHONES[i];
      const d = this.add.rectangle(r[0], r[1], r[2], r[3], 0x180E0A, 0.55).setOrigin(0);
      this.ui.add(d);
      return d;
    };
    const id = this.idInfo();
    const fix = { '•••• •••• •••• 4417': '•••• 4417', 'A••••••••': id.pass, 'Malaysia': id.nation };
    const step = n => {
      this.clearUI();
      this.mode = 'screen';
      if (n < 2) {
        this.screen2('wallet_a', { text: fix });
        dimPhone(n === 0 ? 1 : 0);
        if (n === 0) this.primary2(BTN.wallet_a['Add card'], () => step(1));
        else this.primary2(BTN.wallet_a.Next, () => step(2));
      } else {
        this.screen2('wallet_b', { text: fix });
        if (n === 2) { dimPhone(1); this.primary2(BTN.wallet_b.Verify, () => step(3)); }
        else {
          dimPhone(0);
          // 机场工作人员在左下角的小对话框里说一句
          const line = s.done || { speaker: 'staff', text: { en: 'Your card has been added!', zh: '您的卡已经绑好啦！' } };
          const { items } = this.drawLine2(line, 0, true, [16, 286]);
          this.ui.add(items);
          this.primary2(BTN.wallet_b.OK, () => this.next());
        }
      }
    };
    step(0);
  },

  // 退税单：点 Cash / Card 切换，Confirm 继续；选了什么记在 flag 里
  showTaxRefund2(s) {
    let card = false;
    const amt = s.amount != null ? `¥${Number(s.amount).toFixed(2)}` : null;
    const show = () => {
      this.clearUI();
      this.mode = 'screen';
      const over = { 'A•••••••': this.idInfo().pass };
      if (amt) over['¥76.00'] = amt;
      this.screen2(card ? 'tax_refund_card' : 'tax_refund_cash', { text: over });
      this.hot(BTN.tax_refund.Cash, () => { card = false; show(); });
      this.hot(BTN.tax_refund.Card, () => { card = true; show(); });
      this.keyChoice = v => { card = !v; show(); };
      this.primary2(BTN.tax_refund.Confirm, () => {
        this.S.flags[card ? 'refund-card' : 'refund-cash'] = true;
        this.next();
      });
    };
    show();
  },

  // ---------- 左上角：B 的日期倒计时牌 + 下一步 ----------
  drawHud2() {
    const spec = this.W.ui2.hud_date_countdown;
    const { date, goal } = this.S.hud;
    if (date) {
      // "February 2, 2027 · 3 days to New Year's Eve" → "Feb 2" + "3"
      const m = /^([A-Za-z]{3})[a-z]*\s+(\d+)/.exec(date);
      const n = /(\d+)\s+days?/.exec(date);
      const eve = /New Year's Eve$/.test(date) && !n;
      this.hud.add(this.add.image(0, 0, this.tk(spec, spec.layer)).setOrigin(0));
      this.hud.add(this.t2(spec.text[0], { text: m ? `${m[1]} ${m[2]}` : date })[0]);
      this.hud.add(this.t2(spec.text[1], { text: n ? n[1] : (eve ? '0' : '') })[0]);
    }
    if (goal) {
      const t = this.add.text(14, date ? 50 : 10, '▶ ' + goal, { fontFamily: this.FONT, fontSize: '12px', color: '#FCEBC8', resolution: this.res() });
      this.hud.add(this.add.rectangle(8, t.y - 3, t.width + 12, t.height + 6, 0x2A140C, 0.82).setOrigin(0));
      this.hud.add(t);
    }
  }
};
