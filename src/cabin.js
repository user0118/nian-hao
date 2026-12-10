// 《年好！》· 序章最后一段：机舱醒来（B 的 prologue_v1）
//
// 区域写 { "cabin": true, "enter": "对话 id" }。对话步骤里可以用：
//   { "announce": {en, zh} }   顶部广播字幕条：逐字打出来，停 1.8 秒收起
//   { "attendant": true }      空乘从布帘那里沿过道走过来，停在玩家旁边
//   { "arrival": true }        入境卡：填姓、名、生日（名字和生日在这里输入，只存在浏览器里）
//   { "zodiacCard": true }     生肖卡：按生日（以春节为界）算生肖
// 坐标都在 assets/prologue_v1/prologue_v1_layout.json。
import { zodiacOf, SPRING_FESTIVAL } from './cny.js';

const PRO = 'assets/prologue_v1/';
const P = 'u2:';
const C = { text: '#4A2414', grey: '#8C7A68', cream: '#FCEBC8', red: 0xC0392B };
// 入境卡上的输入框（量自 B 的预览图）
const NATIONS = ['Malaysia', 'Singapore', 'Indonesia', 'Thailand', 'Vietnam', 'Philippines', 'Japan', 'South Korea',
  'India', 'Australia', 'New Zealand', 'United Kingdom', 'Ireland', 'France', 'Germany', 'Italy', 'Spain',
  'Netherlands', 'Russia', 'United States', 'Canada', 'Mexico', 'Brazil', 'Other'];
const FIELD = {
  family: [268, 91, 194, 22], given: [268, 137, 194, 22],
  dd: [268, 182, 58, 20], mm: [335, 182, 58, 20], yyyy: [402, 182, 60, 20],
  nationality: [268, 227, 194, 18], flight: [268, 268, 194, 16]
};
const DONE = [382, 292, 84, 22];
const GOT_IT = [268, 288, 106, 22];

export function sitFile(look) {
  const color = look.hair === 'hijab' ? 'none' : look.hairColor;
  return `${PRO}sprites/player_sit/player_sit_${look.hair}_${color}_${look.skin}_${look.coat}.png`;
}

// BootScene 调用：机舱、入境卡、生肖卡要用的图
export function loadCabin(scene, layout, world) {
  const img = (k, f) => { if (!scene.textures.exists(k)) scene.load.image(k, f); };
  ['cabin_bg', 'cabin_fg_armrests', 'belt_player', 'belt_mimi', 'icon_speaker', 'announce_bar_9slice'].forEach(n => img('pr_' + n, PRO + 'cabin/' + n + '.png'));
  img('pr_mimi_sit', PRO + 'sprites/mimi_sit.png');
  img('pr_att_stop', PRO + 'sprites/npc/npc_cabin_attendant_idle_stop.png');
  if (!scene.textures.exists('pr_att_walk')) scene.load.spritesheet('pr_att_walk', PRO + 'sprites/npc/npc_cabin_attendant_walk_down.png', { frameWidth: 32, frameHeight: 48 });
  img('pr_arrival', PRO + 'ui/arrival_card.png');
  img('pr_zodiac', PRO + 'ui/zodiac_card.png');
  img('pr_mimi_body', PRO + 'ui/layers/mimi_happy_body_clean.png');
  img('pr_mimi_hooves', PRO + 'ui/layers/mimi_happy_hooves.png');
  (layout.ui.zodiac_card.animals || []).forEach(a => {
    img('pr_ribbon_' + a, `${PRO}ui/zodiac_ribbon/zodiac_ribbon_${a}.png`);
    img('pr_zodiac_' + a, `assets/ui/zodiac/zodiac_${a.toLowerCase()}.png`);
  });
  // 空乘的大头像：对话框按 portraitDir 找
  world.portraitDir = world.portraitDir || {};
  world.portraitDir.pr_cabin_attendant = PRO;
  ['smile', 'laugh', 'surprised'].forEach(e => {
    const f = `portraits/portrait_pr_cabin_attendant_${e}.png`;
    if (!scene.textures.exists(P + PRO + f)) scene.load.image(P + PRO + f, PRO + f);
  });
}

export const CabinMixin = {
  cabinBuild() {
    const L = this.W.prologue.cabin;
    this.cabin = L;
    this.mapW = 640; this.mapH = 360;
    this.w(this.add.image(0, 0, 'pr_cabin_bg').setOrigin(0).setDepth(0));
    // 玩家、咩咩坐着：完整画一次 → 扶手 → 只画上半身再画一次（手臂和头回到扶手前面）
    const ps = this.textures.exists('player_sit') ? this.textures.get('player_sit').getSourceImage() : null;
    if (ps) {
      const x = Math.floor(428 - ps.width / 2), y = 342 - ps.height;
      this.w(this.add.image(x, y, 'player_sit').setOrigin(0).setDepth(1));
      this.player = this.w(this.add.sprite(x, y, 'player_sit').setOrigin(0).setDepth(3).setCrop(0, 0, ps.width, L.player_sit.keep_rows));
    }
    const [mx, my] = L.mimi_sit.top_left;
    const m1 = this.w(this.add.image(mx, my, 'pr_mimi_sit').setOrigin(0).setDepth(1));
    const m2 = this.w(this.add.image(mx, my, 'pr_mimi_sit').setOrigin(0).setDepth(3).setCrop(0, 0, 80, L.mimi_sit.keep_rows));
    this.mimi = { setVisible: v => { m1.setVisible(v); m2.setVisible(v); return this.mimi; } };
    this.w(this.add.image(0, 0, 'pr_cabin_fg_armrests').setOrigin(0).setDepth(2));
    this.w(this.add.image(0, 0, 'pr_belt_player').setOrigin(0).setDepth(4));
    this.w(this.add.image(0, 0, 'pr_belt_mimi').setOrigin(0).setDepth(4));
    this.npcs = [];
    this.trail = [];
    if (!this.anims.exists('pr-att-walk')) this.anims.create({ key: 'pr-att-walk', repeat: -1, frameRate: 1000 / L.attendant.ms_per_frame, frames: this.anims.generateFrameNumbers('pr_att_walk', { start: 0, end: 3 }) });
  },

  // 顶部广播字幕条
  showAnnounce(s) {
    this.clearUI();
    this.mode = 'anim2';
    const A = this.cabin.announce;
    const text = this.fill(this.Lx(s.announce));
    const probe = this.add.text(0, 0, text, { fontFamily: this.FONT, fontSize: A.text.size + 'px' });
    const w = Math.ceil(24 + probe.width + 12);
    probe.destroy();
    const x = Math.round(A.centre_x - w / 2);
    const c = this.add.container(0, -30);
    c.add(this.add.nineslice(x, A.y, 'pr_announce_bar_9slice', null, w, A.h, 12, 12, 12, 12).setOrigin(0));
    c.add(this.add.image(x + A.icon.dx, A.y + A.icon.dy, 'pr_icon_speaker').setOrigin(0));
    const t = this.add.text(x + A.text.dx, A.text.cy, '', { fontFamily: this.FONT, fontSize: A.text.size + 'px', color: A.text.color, resolution: this.res() }).setOrigin(0, 0.5);
    c.add(t);
    this.ui.add(c);
    this.tweens.add({ targets: c, y: 0, duration: A.in_out_ms });
    let n = 0;
    const ev = this.time.addEvent({ delay: A.text.type_ms_per_char, repeat: text.length - 1, callback: () => { n += 1; t.setText(text.slice(0, n)); } });
    this.time.delayedCall(A.in_out_ms + text.length * A.text.type_ms_per_char + A.show_ms, () => {
      ev.remove();
      this.tweens.add({ targets: c, y: -30, duration: A.in_out_ms, onComplete: () => { c.destroy(); this.mode = null; this.next(); } });
    });
  },

  // 空乘沿过道走过来：边走边放大，走完换成停下的图
  attendantWalk() {
    this.clearUI();
    this.mode = 'anim2';
    const A = this.cabin.attendant;
    const scaleAt = f => 3.5 * (f - 135) / (354 - 135);
    const spr = this.w(this.add.sprite(A.from.x, A.from.feet, 'pr_att_walk', 0).setOrigin(0.5, 46 / 48).setDepth(5).play('pr-att-walk'));
    spr.setScale(scaleAt(A.from.feet));
    const o = { t: 0 };
    this.tweens.add({
      targets: o, t: 1, duration: A.ms,
      onUpdate: () => {
        const t = o.t, e = 0.65 * t + 0.35 * t * t * (3 - 2 * t);
        const f = A.from.feet + (A.to.feet - A.from.feet) * e;
        spr.setPosition(A.from.x + (A.to.x - A.from.x) * e, f).setScale(scaleAt(f));
      },
      onComplete: () => {
        spr.destroy();
        const [sx, sy] = A.stop_frame.top_left;
        this.attendant = this.w(this.add.image(sx, sy, 'pr_att_stop').setOrigin(0).setDepth(5));
        this.mode = null;
        this.next();
      }
    });
  },

  // 卡片后面压暗 35%
  cabinDim() {
    if (this.hud) this.hud.setVisible(false);
    this.ui.add(this.add.rectangle(0, 0, 640, 360, 0x000000, this.W.prologue.ui.dim.alpha).setOrigin(0));
  },

  // 透明的网页输入框盖在卡上的格子上：手机上点格子也会弹出键盘
  domOver(r, el) {
    const place = () => {
      const c = this.game.canvas.getBoundingClientRect();
      const k = c.width / 640;
      Object.assign(el.style, { position: 'fixed', left: c.left + r[0] * k + 'px', top: c.top + r[1] * k + 'px', width: r[2] * k + 'px', height: r[3] * k + 'px' });
    };
    Object.assign(el.style, { opacity: 0, zIndex: 4, border: 0, padding: 0, margin: 0, cursor: 'text', fontSize: '16px' });
    place();
    document.body.appendChild(el);
    window.addEventListener('resize', place);
    const kb = this.input.keyboard.manager;
    el.addEventListener('focus', () => { kb.enabled = false; this.focusField = el.dataset.f; });
    el.addEventListener('blur', () => { kb.enabled = true; if (this.focusField === el.dataset.f) this.focusField = null; });
    this.domEls = this.domEls || [];
    this.domEls.push({ el, place });
    return el;
  },

  clearDom() {
    (this.domEls || []).forEach(({ el, place }) => { el.remove(); window.removeEventListener('resize', place); });
    this.domEls = [];
    if (this.input.keyboard) this.input.keyboard.manager.enabled = true;
  },

  // 入境卡
  showArrival() {
    this.clearUI();
    this.mode = 'screen';
    const U = this.W.prologue.ui.arrival_card;
    this.cabinDim();
    const m = U.slots.mimi;
    this.ui.add(this.add.image(m.x, m.y, 'pr_mimi_body').setOrigin(0));
    this.ui.add(this.add.image(0, 0, 'pr_arrival').setOrigin(0));
    this.ui.add(this.add.image(m.x, m.y, 'pr_mimi_hooves').setOrigin(0));
    const val = { family: '', given: '', dd: '', mm: '', yyyy: '', nationality: '' };
    const vt = {};
    U.texts.forEach(t => {
      const objs = this.t2({ ...t, bold: t.text === 'Done' });
      this.ui.add(objs);
      if (t.text === 'DD') vt.dd = objs[0]; if (t.text === 'MM') vt.mm = objs[0]; if (t.text === 'YYYY') vt.yyyy = objs[0];
    });
    const line = (k, s, color = C.text) => {
      const r = FIELD[k];
      const o = this.add.text(r[0] + 7, r[1] + r[3] / 2, s, { fontFamily: this.FONT, fontSize: '12px', color, resolution: this.res() }).setOrigin(0, 0.5);
      this.ui.add(o);
      return o;
    };
    vt.family = line('family', '');
    vt.given = line('given', '');
    vt.nationality = line('nationality', 'Choose ▾', C.grey);
    line('flight', 'FL 0201', C.grey);
    // 闪烁的光标
    const cur = this.add.rectangle(0, 0, 2, 14, 0x4A2414).setOrigin(0, 0.5).setVisible(false);
    this.ui.add(cur);
    this.time.addEvent({ delay: 500, loop: true, callback: () => {
      const f = this.focusField;
      if (f !== 'family' && f !== 'given') return cur.setVisible(false);
      const r = FIELD[f];
      cur.setPosition(r[0] + 7 + vt[f].width + 1, r[1] + r[3] / 2).setVisible(!cur.visible);
    } });
    // 姓、名：文字输入框
    ['family', 'given'].forEach((k, i) => {
      const el = document.createElement('input');
      el.type = 'text'; el.maxLength = 16; el.autocomplete = 'off'; el.dataset.f = k;
      el.setAttribute('aria-label', k === 'family' ? 'Family name' : 'Given name');
      this.domOver(FIELD[k], el);
      el.addEventListener('input', () => { val[k] = el.value.replace(/[\r\n]/g, ''); vt[k].setText(val[k]); });
      el.addEventListener('keydown', ev => {
        if (ev.key === 'Enter' || ev.key === 'Tab') { ev.preventDefault(); (i === 0 ? this.domEls[1].el : this.domEls[2].el).focus(); }
      });
      if (i === 0) this.time.delayedCall(100, () => el.focus());
    });
    // 生日：三个下拉框（日 / 月 / 年）
    const years = Object.keys(SPRING_FESTIVAL).map(Number).filter(y => y <= 2015).sort((a, b) => b - a);
    const opts = { dd: Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')), mm: Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')), yyyy: years.map(String) };
    ['dd', 'mm', 'yyyy'].forEach(k => {
      const el = document.createElement('select');
      el.dataset.f = k;
      el.setAttribute('aria-label', { dd: 'Day', mm: 'Month', yyyy: 'Year' }[k]);
      el.innerHTML = `<option value="">${k.toUpperCase()}</option>` + opts[k].map(v => `<option>${v}</option>`).join('');
      this.domOver(FIELD[k], el);
      el.style.cursor = 'pointer';
      el.addEventListener('change', () => { val[k] = el.value; vt[k].setText(el.value || k.toUpperCase()); });
    });
    // 国籍：下拉框（常见来华游客的国家 + Other），不再写死 Malaysia
    {
      const el = document.createElement('select');
      el.dataset.f = 'nationality';
      el.setAttribute('aria-label', 'Nationality');
      el.innerHTML = '<option value="">Choose</option>' + NATIONS.map(v => `<option>${v}</option>`).join('');
      this.domOver(FIELD.nationality, el);
      el.style.cursor = 'pointer';
      el.addEventListener('change', () => {
        val.nationality = el.value;
        vt.nationality.setText(el.value || 'Choose ▾').setColor(el.value ? C.text : C.grey);
      });
    }
    const outline = (r) => {
      const g = this.add.rectangle(r[0], r[1], r[2], r[3], 0, 0).setOrigin(0).setStrokeStyle(2, C.red);
      this.ui.add(g);
      this.tweens.add({ targets: g, alpha: 0, delay: 900, duration: 300, onComplete: () => g.destroy() });
    };
    const done = () => {
      const date = `${val.yyyy}-${val.mm}-${val.dd}`;
      // 按年、月、日直接比（不经过时区换算），排除 2 月 30 日这种日子
      const ok = () => { const t = new Date(+val.yyyy, +val.mm - 1, +val.dd); return t.getFullYear() === +val.yyyy && t.getMonth() === +val.mm - 1 && t.getDate() === +val.dd; };
      const z = val.yyyy && val.mm && val.dd && ok(date) ? zodiacOf(date) : null;
      if (!val.given.trim() || !z || !val.nationality) {
        if (!val.given.trim()) outline(FIELD.given);
        if (!val.nationality) outline(FIELD.nationality);
        if (!z) ['dd', 'mm', 'yyyy'].forEach(k => outline(FIELD[k]));
        return;
      }
      // 名字和生日只放在这次游戏的内存里，不上传、不保存
      this.profile.name = val.given.trim();
      this.profile.family = val.family.trim();
      this.profile.zodiac = z;
      this.profile.nationality = val.nationality;
      this.registry.set('profile', this.profile);
      if (z.en === 'Sheep') this.S.flags.benming = true;   // 2027 是羊年：本命年
      this.clearDom();
      this.next();
    };
    this.hot(DONE, done);
    this.primary = null;   // 空格是在打字，不当作「Done」
    this.events.once('shutdown', () => this.clearDom());
  },

  // 生肖卡
  showZodiacCard() {
    this.clearUI();
    this.mode = 'screen';
    const U = this.W.prologue.ui.zodiac_card;
    const z = this.profile.zodiac || { en: 'Sheep', zh: '羊' };
    this.cabinDim();
    this.ui.add(this.add.image(0, 0, 'pr_zodiac').setOrigin(0));
    const zc = U.slots.zodiac_circle;
    if (this.textures.exists('pr_zodiac_' + z.en)) this.ui.add(this.add.image(zc.cx, zc.cy, 'pr_zodiac_' + z.en).setOrigin(0.5).setScale(4));
    const rb = U.slots.ribbon;
    if (this.textures.exists('pr_ribbon_' + z.en)) this.ui.add(this.add.image(rb.x, rb.y, 'pr_ribbon_' + z.en).setOrigin(0));
    U.texts.forEach(t => this.ui.add(this.t2(t)));
    this.primary2(GOT_IT, () => this.next());
  }
};
