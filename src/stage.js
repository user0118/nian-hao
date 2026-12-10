// 《年好！》· 透视场景（B 的 scenes_v1）
//
// 区域里写 "stage": "bj2_street"，ZoneScene 就不用格子地图，改用这里的规则：
//   · 一张 640×360 的背景，镜头不动
//   · 人物越往下越大：scale(feet) = 3 × (feet − horizon) / (356 − horizon)
//   · 按脚底（feet）排前后，越靠下越在前面
//   · 只能站在 floor_polygon（能站人的地面）里面
//   · 路人按 walkers 的路线走，idlers 站着播待机动画
// 玩家有三种走法（12-08 和 B 定的：多好过少）：
//   1. 方向键 / WASD：左右横走，上下往街里走或往回走，边走边缩放
//   2. 点地面：走到点的位置
//   3. 点 NPC：走到 stops 里的站位，转身，开始对话；咩咩晚 0.3 秒出发
// 坐标、路线、速度都在 assets/scenes/scenes_v1_layout.json（B 维护），这里只读不改。

const ORIGIN_Y = 46 / 48;       // 精灵 32×48，脚底在第 46 行
const PLAYER_SPEED = 34;        // 玩家速度：sprite px / 秒（画面速度 = 这个 × 当前 scale）
const MIMI_SPEED = 34;
const STEP_PX = 3;              // 每走 3 个 sprite px 换一帧脚步
const FOLLOW = 26;              // 咩咩离玩家多远（sprite px）才跟上
const BUMP_X = 8, BUMP_FEET = 4;

// 帧号：玩家、路人同一套（0–3 下、4–7 左、8–11 右、12–15 上，第 2 帧是站立）
const WALK = { down: 0, left: 4, right: 8, up: 12 };
const STAND = { down: 1, left: 5, right: 9, up: 13 };
const MIMI_WALK = { down: 4, left: 8, right: 12, up: 16 };
const MIMI_STAND = { left: 9, right: 13, up: 17 };   // 朝下 = 播 mimi-idle
const FACE_BY_FRAME = { 0: 'down', 1: 'down', 5: 'left', 9: 'right', 13: 'up', 17: 'up' };

const dirOf = (dx, dy) => (Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'));
const hex = c => (c ? parseInt(String(c).replace('#', '0x')) : null);

// 点在不在多边形里（射线法）
function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const StageMixin = {
  scaleAt(feet) {
    const h = this.stage.horizon;
    return Math.max(0.2, 3 * (feet - h) / (356 - h));
  },

  // 能站人的地面：B 的布局里有就用；没有就用区域里写的 floor；都没有就整片画面都能走（不会卡住）
  onFloor(x, feet) {
    const poly = this.stage.floor_polygon || (this.zone && this.zone.floor);
    if (!poly) return feet > this.stage.horizon + 20 && feet <= 360 && x >= 0 && x <= 640;
    return inPoly(x, feet, poly);
  },

  // ---------- 建场景 ----------
  stageBuild() {
    const st = this.stage, zone = this.zone;
    this.tint = hex(st.tint);
    this.mapW = (st.size || [640, 360])[0];
    this.mapH = (st.size || [640, 360])[1];
    this.w(this.add.image(0, 0, this.zoneId + '_bg').setOrigin(0).setDepth(0));
    if (this.textures.exists('stage_shadow')) this.hasShadow = true;

    const actor = (key, frame, x, feet, kind) => {
      const spr = this.w(this.add.sprite(x, feet, key, frame).setOrigin(0.5, ORIGIN_Y));
      if (this.tint) spr.setTint(this.tint);
      const shadow = this.hasShadow ? this.w(this.add.image(x, feet, 'stage_shadow').setOrigin(0.5, 0.5)) : null;
      const a = { spr, shadow, x, feet, dist: 0, dir: 'down', moving: false, kind };
      this.renderActor(a);
      return a;
    };
    this.actor = actor;

    // 玩家：进场景时面朝镜头（B 的建议 2）
    const sp = st.start.player, sm = st.start.mimi;
    this.pA = actor('player', STAND.down, sp.x, sp.feet, 'player');
    this.player = this.pA.spr;
    this.facing = 'down';
    // 咩咩：先在原地等，玩家走开了才跟上
    this.mA = actor('mimi', 0, sm.x, sm.feet, 'mimi');
    this.mimi = this.mA.spr;
    this.mA.parkedAt = { x: sp.x, feet: sp.feet };
    this.trail = [];

    // NPC：B 的 npcs 按精灵图对上区域里的 npcs（谁说什么话写在城市文件里）
    this.npcs = [];
    this.npcBubbles = [];
    st.npcs.forEach(sn => {
      const z = (zone.npcs || []).find(z => (z.sprite || (this.W.npcs[z.id] || {}).sprite) === sn.sprite);
      const a = actor(sn.sprite, 0, sn.x, sn.feet, 'npc');
      if (sn.scale) { a.fixedScale = sn.scale; this.renderActor(a); }
      if (this.anims.exists(sn.sprite + '-idle')) a.spr.play(sn.sprite + '-idle');
      if (sn.behind_counter) this.behindCounter(a, sn.behind_counter);
      const stop = sn.stop && st.stops[sn.stop];
      const n = {
        id: z ? z.id : null, body: a.spr, actor: a, talk: z ? (z.talk || []) : [], solid: false,
        click: sn.click ? { x: sn.click[0], y: sn.click[1], w: sn.click[2], h: sn.click[3] } : null,
        stop, talkAt: stop ? { x: stop.player[0], y: stop.player[1] } : null,
        head: () => 46 * a.spr.scaleY + 4
      };
      if (n.id && sn.bubble !== false) {
        n.bubbleSpr = this.w(this.add.sprite(sn.x, sn.feet - 46 * a.spr.scaleY - 2, 'emotes', 3).setOrigin(0.5, 1).setDepth(6000));
        this.tweens.add({ targets: n.bubbleSpr, y: n.bubbleSpr.y - 3, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      }
      this.npcs.push(n);
    });

    // 站着的路人
    (st.idlers || []).forEach(id => {
      const a = actor(id.sheet, id.start_frame || 0, id.x, id.feet, 'idler');
      if (this.anims.exists(id.sheet + '-idle')) a.spr.play({ key: id.sheet + '-idle', startFrame: id.start_frame || 0 });
      this.npcs.push({ id: null, body: a.spr, actor: a, talk: [], solid: false, head: () => 46 * a.spr.scaleY + 4 });
    });

    // 走动的路人
    this.walkers = [];
    (st.walkers || []).forEach(wk => {
      // follow：跟着上一个路人走同一条路，错开一点（上海退税点的母子）
      if (wk.mode === 'follow') {
        const leader = this.walkers[this.walkers.length - 1];
        if (!leader) return;
        const a = actor(wk.sheet, STAND.down, leader.x, leader.feet, 'walker');
        Object.assign(a, { leader, size: wk.size || 1, mode: 'follow', pts: [] });
        this.followStep(a);
        this.walkers.push(a);
        this.npcs.push({ id: null, body: a.spr, actor: a, talk: [], solid: false, head: () => 46 * a.spr.scaleY + 4 });
        return;
      }
      let pts;
      if (wk.mode === 'waypoints') pts = wk.points.map(p => ({ x: p.x, feet: p.feet, pause: p.pause_ms || 0, face: p.face }));
      else pts = [{ x: wk.from.x, feet: wk.from.feet, pause: wk.pause_ms || 0 }, { x: wk.to.x, feet: wk.to.feet, pause: wk.pause_ms || 0 }];
      const a = actor(wk.sheet, STAND.down, pts[0].x, pts[0].feet, 'walker');
      Object.assign(a, { pts, i: 1, pause: pts[0].pause, face: pts[0].face, mode: wk.mode, speed: wk.speed, fade: !!wk.fade_ends, size: wk.size || 1 });
      if (wk.mode === 'loop') a.pause = 0;
      // start_offset_ms：先在后台快进这么久，开场时每个人已经走在自己的节奏上
      for (let t = 0; t < (wk.start_offset_ms || 0); t += 50) this.stepWalker(a, 0.05);
      this.renderActor(a);
      this.npcs.push({ id: null, body: a.spr, actor: a, talk: [], solid: false, head: () => 46 * a.spr.scaleY + 4 });
      this.walkers.push(a);
    });

    // 可以点的物件（大门、公告栏）：区域里的 objects 写点了以后放哪段对话
    // 区域里也可以自己写物件（B 的布局里没有的，比如豫园天上的羊灯笼）：带 click: [x, y, w, h]
    const own = (zone.objects || []).filter(z => z.click && !(st.objects || []).some(o => o.id === z.id));
    this.objs = [...(st.objects || []), ...own].map(o => {
      const z = (zone.objects || []).find(z => z.id === o.id) || {};
      const stop = o.stop && st.stops[o.stop];
      return { id: o.id, obj: true, talk: z.talk || (z.dialogue ? [{ ...z, dialogue: z.dialogue }] : []),
        click: { x: o.click[0], y: o.click[1], w: o.click[2], h: o.click[3] }, stop, talkAt: stop ? { x: stop.player[0], y: stop.player[1] } : null };
    });
    this.clearZones = null;

    // 鼠标移到能对话的人身上：变成小手
    this.input.on('pointermove', pointer => {
      if (!this.stage) return;
      const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const hit = !this.busy && this.npcAtPoint(p.x, p.y);
      this.input.setDefaultCursor(hit ? 'pointer' : 'default');
    });
  },

  // ---------- 画一个人：缩放、脚步帧、影子、前后 ----------
  renderActor(a) {
    const s = a.fixedScale || this.scaleAt(a.feet) * (a.size || 1);   // 小孩 size 0.82；柜台后的人固定 scale
    const spr = a.spr;
    spr.setScale(s);
    let dip = 0;
    if (a.kind === 'player' || a.kind === 'walker' || a.kind === 'mimi') {
      if (a.moving) {
        const idx = Math.floor(a.dist / STEP_PX) % 4;
        if (spr.anims.isPlaying) spr.anims.stop();
        spr.setFrame((a.kind === 'mimi' ? MIMI_WALK : WALK)[a.dir] + idx);
        if (idx % 2 === 0) dip = s;   // 第 0、2 帧脚着地，整个人往下 1 sprite px
      } else if (a.kind === 'mimi') {
        if (a.dir === 'down') { if (spr.anims.currentAnim?.key !== 'mimi-idle' || !spr.anims.isPlaying) spr.play('mimi-idle'); }
        else { spr.anims.stop(); spr.setFrame(MIMI_STAND[a.dir]); }
      } else {
        spr.setFrame(STAND[a.face && a.kind === 'walker' ? a.face : a.dir] ?? STAND.down);
      }
    }
    spr.setPosition(a.x, a.feet + dip).setDepth(a.feet);
    if (a.shadow) {
      const w = 18 * s * 0.85;
      a.shadow.setPosition(a.x, a.feet).setDisplaySize(w, w * 14 / 64).setDepth(a.feet - 0.5).setAlpha(spr.alpha);
    }
  },

  // ---------- 路人走一步 ----------
  followStep(a) {
    const l = a.leader, s = this.scaleAt(l.feet);
    a.x = l.x + 11 * s; a.feet = l.feet + 2;
    a.dir = l.dir; a.moving = l.moving; a.dist = l.dist; a.face = l.face;
    a.spr.setAlpha(l.spr.alpha);
    this.renderActor(a);
  },

  stepWalker(a, dt) {
    if (a.mode === 'follow') return this.followStep(a);
    if (a.pause > 0) { a.pause -= dt * 1000; a.moving = false; return; }
    const tgt = a.pts[a.i];
    const dx = tgt.x - a.x, dy = tgt.feet - a.feet, len = Math.hypot(dx, dy);
    const s = this.scaleAt(a.feet);
    const v = a.speed * s * dt;
    // keep_clear：玩家上前说话时，要穿过站位附近的路人先停下，等对话结束再走
    if (this.clearZones && len > 0.01) {
      const nx = a.x + dx / len * Math.min(v, len), nf = a.feet + dy / len * Math.min(v, len);
      const blocked = this.clearZones.some(c => {
        const dNew = Math.hypot(nx - c.x, nf - c.feet), dOld = Math.hypot(a.x - c.x, a.feet - c.feet);
        return dNew < c.r && dNew < dOld;
      });
      if (blocked) { a.moving = false; return; }
    }
    a.face = null;
    if (len <= v || len < 0.01) {
      a.x = tgt.x; a.feet = tgt.feet; a.dist += len / s;
      if (a.mode === 'loop') {
        const from = a.pts[0];
        a.x = from.x; a.feet = from.feet;
      } else {
        a.pause = tgt.pause;
        a.face = tgt.face || null;
        a.moving = false;
        a.i = (a.i + 1) % a.pts.length;
      }
    } else {
      a.x += dx / len * v; a.feet += dy / len * v; a.dist += a.speed * dt;
      a.dir = dirOf(dx, dy);
      a.moving = true;
    }
    if (a.mode === 'loop' && a.fade) {
      const from = a.pts[0], to = a.pts[1];
      const total = Math.hypot(to.x - from.x, to.feet - from.feet) || 1;
      const p = Math.hypot(a.x - from.x, a.feet - from.feet) / total;
      a.spr.setAlpha(Phaser.Math.Clamp(Math.min(p, 1 - p) / 0.1, 0, 1));
    }
  },

  // ---------- 点哪里 ----------
  npcAtPoint(x, y) {
    return this.npcs.find(n => n.id && this.talkRule(n) && n.click && this.inRect(x, y, n.click))
      || (this.objs || []).find(o => this.talkRule(o) && this.inRect(x, y, o.click));
  },

  // 柜台后的人（丰台站窗口）：先画人，再把背景里柜台的像素盖回去挡住下半身，玻璃以 72/255 叠在他身上
  behindCounter(a, bc) {
    const key = this.zoneId + '_bg';
    const src = this.textures.get(key).getSourceImage();
    const clipTex = (name, poly) => {
      const k = `${key}_${name}`;
      if (!this.textures.exists(k)) {
        const c = this.textures.createCanvas(k, src.width, src.height);
        const ctx = c.getContext();
        ctx.beginPath();
        poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(src, 0, 0);
        c.refresh();
      }
      return k;
    };
    const d = a.feet;
    this.w(this.add.image(0, 0, clipTex('counter', bc.counter_polygon)).setOrigin(0).setDepth(d + 0.6));
    if (bc.glass_polygon) this.w(this.add.image(0, 0, clipTex('glass', bc.glass_polygon)).setOrigin(0).setDepth(d + 0.7).setAlpha((bc.glass_alpha || 72) / 255));
    if (a.shadow) a.shadow.setVisible(false);
  },

  stageClick(pointer) {
    const p = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const n = this.npcAtPoint(p.x, p.y);
    if (n) return this.approach(n);
    if (this.onFloor(p.x, p.y)) {
      this.pA.goal = { x: p.x, feet: p.y };
      this.pA.onArrive = null;
      this.flashClick(p.x, p.y);
    }
  },

  // 点地面时脚下闪一个小圈，让玩家知道点到了
  flashClick(x, feet) {
    const s = this.scaleAt(feet);
    const g = this.w(this.add.ellipse(x, feet, 16 * s, 6 * s).setStrokeStyle(1, 0xF1E8D8).setDepth(feet - 1));
    this.tweens.add({ targets: g, scale: 1.6, alpha: 0, duration: 450, onComplete: () => g.destroy() });
  },

  // 走到 NPC 的站位 → 转身 → 对话；咩咩晚 0.3 秒走到她的站位
  approach(n) {
    const rule = this.talkRule(n);
    if (!rule) return;
    const stop = n.stop;
    if (stop) {
      const near = (x, f) => (this.stage.keep_clear || []).filter(c => Math.hypot(c.x - x, c.feet - f) < 2);
      this.clearZones = [...near(stop.player[0], stop.player[1]), ...(stop.mimi ? near(stop.mimi[0], stop.mimi[1]) : [])];
      if (!this.clearZones.length) this.clearZones = null;
    }
    const talk = () => {
      if (stop) this.pA.dir = FACE_BY_FRAME[stop.player_face] || this.pA.dir;
      this.renderActor(this.pA);
      this.play(rule.dialogue);
    };
    if (!stop) return talk();
    this.pA.goal = { x: stop.player[0], feet: stop.player[1] };
    this.pA.onArrive = talk;
    this.time.delayedCall(300, () => {
      if (!stop.mimi) return;
      this.mA.target = { x: stop.mimi[0], feet: stop.mimi[1], face: FACE_BY_FRAME[stop.mimi_face ?? 0] || 'down' };
    });
  },

  // ---------- 每一帧 ----------
  stageUpdate(time, delta) {
    const dt = Math.min(delta, 50) / 1000;
    this.walkers.forEach(a => { this.stepWalker(a, dt); this.renderActor(a); });
    this.npcs.forEach(n => {
      if (n.actor && n.actor.kind !== 'walker') n.body.setDepth(n.actor.feet);
      if (n.bubbleSpr) n.bubbleSpr.setVisible(!this.busy && !!this.talkRule(n));
    });
    if (this.leaving || this.mode === 'anim') return;   // 顶头动画自己摆人，这里不要动

    const pA = this.pA;
    let moved = false;
    if (!this.busy || pA.scripted) moved = this.movePlayer(time, dt);
    else pA.moving = false;
    this.followMimiStage(dt, moved);
    this.renderActor(pA);
    this.renderActor(this.mA);
    if (moved) this.checkSpots();
  },

  movePlayer(time, dt) {
    const pA = this.pA, k = this.keys;
    let dx = 0, dy = 0;
    if (k.LEFT.isDown || k.A.isDown) dx = -1; else if (k.RIGHT.isDown || k.D.isDown) dx = 1;
    if (k.UP.isDown || k.W.isDown) dy = -1; else if (k.DOWN.isDown || k.S.isDown) dy = 1;
    if (pA.scripted) { dx = 0; dy = 0; }   // 剧情在带着走，方向键先不管用
    if (dx || dy) { pA.goal = null; pA.onArrive = null; }

    const s = this.scaleAt(pA.feet);
    const v = PLAYER_SPEED * s * dt;
    let nx = pA.x, nf = pA.feet;
    if (dx || dy) {
      const len = Math.hypot(dx, dy);
      nx += dx / len * v; nf += dy / len * v;
      pA.dir = dirOf(dx, dy);
    } else if (pA.goal) {
      const gx = pA.goal.x - pA.x, gy = pA.goal.feet - pA.feet, len = Math.hypot(gx, gy);
      if (len <= v) {
        nx = pA.goal.x; nf = pA.goal.feet;
        const cb = pA.onArrive;
        pA.goal = null; pA.onArrive = null;
        this.commitMove(nx, nf, len / s);
        pA.moving = false;
        if (cb) cb();
        return len > 0;
      }
      nx += gx / len * v; nf += gy / len * v;
      pA.dir = dirOf(gx, gy);
    } else { pA.moving = false; return false; }

    // 走出地面就沿着边滑；点 NPC 的路线不受地面限制（站位是 B 摆好的）
    const free = pA.onArrive != null;
    if (!free && !this.onFloor(nx, nf)) {
      if (this.onFloor(nx, pA.feet)) nf = pA.feet;
      else if (this.onFloor(pA.x, nf)) nx = pA.x;
      else { pA.moving = false; pA.goal = null; return false; }
    }
    const step = Math.hypot(nx - pA.x, nf - pA.feet);
    if (step < 0.001) { pA.moving = false; pA.goal = null; return false; }
    this.commitMove(nx, nf, step / s);
    pA.moving = true;

    // 撞到路人：冒一句「嘿，小心点！」（不挡路）
    const hit = this.npcs.find(n => !n.id && n.actor && Math.abs(n.actor.x - nx) < BUMP_X * s && Math.abs(n.actor.feet - nf) < BUMP_FEET);
    if (hit) this.bumpNpc(hit, time);
    return true;
  },

  commitMove(x, feet, spriteDist) {
    const pA = this.pA;
    pA.x = x; pA.feet = feet; pA.dist += spriteDist;
    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(last.x - x, last.feet - feet) >= 2) {
      this.trail.push({ x, feet });
      if (this.trail.length > 300) this.trail.shift();
    }
  },

  // ---------- 咩咩 ----------
  followMimiStage(dt, playerMoved) {
    const m = this.mA, p = this.pA;
    const walkTo = (tx, tf, speedMul) => {
      const dx = tx - m.x, dy = tf - m.feet, len = Math.hypot(dx, dy);
      const s = this.scaleAt(m.feet);
      const v = MIMI_SPEED * s * speedMul * dt;
      if (len <= v) { m.x = tx; m.feet = tf; m.dist += len / s; return true; }
      m.x += dx / len * v; m.feet += dy / len * v; m.dist += MIMI_SPEED * speedMul * dt;
      m.dir = dirOf(dx, dy); m.moving = true;
      return false;
    };
    // 1. 被叫去站位（点了 NPC）
    if (m.target) {
      if (walkTo(m.target.x, m.target.feet, 1.2)) {
        m.moving = false; m.dir = m.target.face;
        m.parkedAt = { x: p.goal ? p.goal.x : p.x, feet: p.goal ? p.goal.feet : p.feet };
        m.target = null; this.trail = [];
      }
      return;
    }
    // 2. 原地等：玩家走开 12 px 以上才跟
    if (m.parkedAt) {
      if (Math.hypot(p.x - m.parkedAt.x, p.feet - m.parkedAt.feet) < 12) { m.moving = false; return; }
      m.parkedAt = null;
    }
    // 3. 跟着玩家的脚印走
    const s = this.scaleAt(p.feet);
    const dist = Math.hypot(p.x - m.x, p.feet - m.feet);
    if (dist <= FOLLOW * s) {
      m.moving = false;
      this.trail = this.trail.filter(t => Math.hypot(t.x - p.x, t.feet - p.feet) < 2);
      if (!playerMoved) m.dir = dirOf(p.x - m.x, p.feet - m.feet);
      return;
    }
    const t = this.trail[0] || { x: p.x, feet: p.feet };
    if (walkTo(t.x, t.feet, dist > FOLLOW * s * 2 ? 1.4 : 1)) this.trail.shift();
  },

  // 对话结束：玩家转回正面（B 的建议 2）
  // 剧情让主角自己走到某个站位（比如 exit_right 走出画面），走到了再继续下一步
  stageWalkTo(id) {
    const stop = this.stage.stops[id];
    if (!stop) return this.next();
    this.clearUI();
    this.mode = 'walk';
    const pA = this.pA;
    pA.goal = { x: stop.player[0], feet: stop.player[1] };
    pA.scripted = true;
    pA.onArrive = () => { pA.scripted = false; this.next(); };
    if (stop.mimi) this.mA.target = { x: stop.mimi[0], feet: stop.mimi[1], face: FACE_BY_FRAME[stop.mimi_face ?? 0] || 'down' };
  },

  stageAfterTalk() {
    if (this.pA) { this.pA.dir = 'down'; this.pA.moving = false; }
    this.clearZones = null;
  },

  // 按空格：附近有能说话的人，就走到站位再说
  stageTalkNearby() {
    let n = this.nearestNpc();
    if (!n) n = (this.objs || []).find(o => o.talkAt && this.talkRule(o) && Math.hypot(o.talkAt.x - this.pA.x, o.talkAt.y - this.pA.feet) < 44);
    if (n) this.approach(n);
  },

  // 调试（G）：绿 = 能站人的地面，蓝 = NPC 点击区，金点 = 站位，黄 = 触发点
  stageDebug(g) {
    const st = this.stage;
    const fp = st.floor_polygon || this.zone.floor;
    if (fp) g.lineStyle(1, 0x00ff66, 1).strokePoints(fp.map(([x, y]) => ({ x, y })), true);
    [...this.npcs, ...(this.objs || [])].forEach(n => { if (n.click) { g.lineStyle(1, n.obj ? 0xff9900 : 0x3399ff, 1).strokeRect(n.click.x, n.click.y, n.click.w, n.click.h); } });
    (st.keep_clear || []).forEach(c => g.lineStyle(1, 0xff66cc, 0.5).strokeCircle(c.x, c.feet, c.r));
    Object.values(st.stops || {}).forEach(sp => {
      g.fillStyle(0xffcc00, 1).fillCircle(sp.player[0], sp.player[1], 2);
      if (sp.mimi) g.fillStyle(0xff66cc, 1).fillCircle(sp.mimi[0], sp.mimi[1], 2);
    });
  }
};

// =====================================================================
// 地铁过场（scenes_v1 的 metro）：隧道层往后滑，车厢和车里的人每 1.8 秒晃一下
// 区域写 { "metro": true, "night": false, "enter": "对话 id" }，对话最后用 goto 去下一个区域
// =====================================================================
export const MetroMixin = {
  metroBuild() {
    const m = this.W.metro;
    this.metro = m;
    this.mapW = 640; this.mapH = 360;
    const tint = hex(m.tint);
    this.tunnel = this.w(this.add.tileSprite(0, 0, 640, 360, 'metro_tunnel').setOrigin(0).setDepth(0));
    if (this.zone.night) this.tunnel.setTint(0x5a5a78);
    const car = this.w(this.add.image(0, 0, this.zoneId + '_bg').setOrigin(0).setDepth(1));
    this.swayers = [car];
    const S = m.scale || 2;
    const put = o => { if (tint) o.setTint(tint); this.swayers.push(o); o.baseY = o.y; return o; };
    m.seated.forEach(se => put(this.w(this.add.sprite(se.x, m.seat_feet, se.sheet, 0).setOrigin(0.5, 1).setScale(S).setDepth(2).play(se.sheet + '-idle'))));
    this.mimi = put(this.w(this.add.sprite(m.mimi_seat.x, m.seat_feet, m.mimi_seat.sheet, 0).setOrigin(0.5, 1).setScale(S).setDepth(2).play(m.mimi_seat.sheet + '-idle')));
    // 玩家坐姿：正面待机帧上半身（第 0–38 行）+ 小腿和鞋（第 41–44 行）
    const key = 'player_seated';
    if (!this.textures.exists(key)) {
      const src = this.textures.get('player').getSourceImage();
      const c = this.textures.createCanvas(key, 32, 43);
      const ctx = c.getContext();
      ctx.drawImage(src, 32, 0, 32, 39, 0, 0, 32, 39);
      ctx.drawImage(src, 32, 41, 32, 4, 0, 39, 32, 4);
      c.refresh();
    }
    this.player = put(this.w(this.add.sprite(m.player_seat.x, m.seat_feet, key).setOrigin(0.5, 1).setScale(S).setDepth(2)));
    (m.standing || []).forEach(sd => put(this.w(this.add.sprite(sd.x, sd.feet, sd.sheet, sd.frame).setOrigin(0.5, ORIGIN_Y).setScale(S).setDepth(3))));
    this.npcs = [];
    this.trail = [];
  },

  metroUpdate(time, delta) {
    const m = this.metro;
    const L = m.layers && m.layers[0];
    this.tunnel.tilePositionX += ((L && L.scroll_px_per_sec) || 186.7) * delta / 1000;
    const sw = m.sway || { dy: 1, every_ms: 1800, hold_ms: 450 };
    const dy = (time % sw.every_ms) < sw.hold_ms ? sw.dy : 0;
    this.swayers.forEach(o => { o.y = (o.baseY || 0) + dy; });
  }
};
