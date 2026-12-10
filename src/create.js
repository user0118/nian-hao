// 开始前先填名字和生日（算生肖）；外观、护照这些在游戏里的 Create my traveler 画面选
// 页面元素写在 index.html 的 #create 里；这里只负责交互。
import { zodiacOf } from './cny.js';

// 选项与 B 的素材文件名一一对应：player_发型_发色_肤色_外套.png
const HAIR = [
  { id: 'short', en: 'Short', zh: '短发' }, { id: 'long', en: 'Long', zh: '长发' },
  { id: 'curly', en: 'Curly', zh: '卷发' }, { id: 'bun', en: 'Bun', zh: '丸子头' },
  { id: 'sidepart', en: 'Side part', zh: '侧分' }, { id: 'buzz', en: 'Buzz', zh: '寸头' },
  { id: 'locs', en: 'Locs', zh: '编发' }, { id: 'hijab', en: 'Hijab', zh: '头巾' }
];
const HAIR_COLOR = [
  { id: 'black', en: 'Black', zh: '黑', swatch: '#2B2220' },
  { id: 'darkbrown', en: 'Dark brown', zh: '深棕', swatch: '#4E3226' },
  { id: 'goldbrown', en: 'Golden brown', zh: '金棕', swatch: '#8A5A2E' },
  { id: 'auburn', en: 'Auburn', zh: '红棕', swatch: '#7A3A26' }
];
const SKIN = [
  { id: 'light', en: 'Light', zh: '浅', swatch: '#F2D3B8' },
  { id: 'light_medium', en: 'Light medium', zh: '浅中', swatch: '#E5BC96' },
  { id: 'medium', en: 'Medium', zh: '中', swatch: '#D6A07A' },
  { id: 'tan', en: 'Tan', zh: '小麦', swatch: '#B07850' },
  { id: 'deep', en: 'Deep', zh: '深', swatch: '#8A5A3C' }
];
const COAT = [
  { id: 'coral', en: 'Coral', zh: '珊瑚', swatch: '#D9845F' },
  { id: 'rose', en: 'Dusty rose', zh: '灰玫瑰', swatch: '#C27F79' },
  { id: 'lavender', en: 'Lavender', zh: '薰衣草紫', swatch: '#9A88B4' }
];

export function playerFile(look) {
  const color = look.hair === 'hijab' ? 'none' : look.hairColor; // 头巾没有发色
  return `assets/player/player_${look.hair}_${color}_${look.skin}_${look.coat}.png`;
}

export function setupCreate(onDone) {
  const $ = id => document.getElementById(id);

  // 生肖：按春节计算；生日只在浏览器里用，不上传、不保存
  function validate() {
    const name = $('in-name').value.trim();
    const z = zodiacOf($('in-birth').value);
    const out = $('zodiac');
    if (z) {
      out.innerHTML = `<img class="zimg" src="assets/ui/zodiac/zodiac_${z.en.toLowerCase()}.png" alt=""> Your zodiac · 你的生肖：<b>${z.en} ${z.zh}</b>`;
      $('benming').hidden = z.zh !== '羊';
    } else {
      out.textContent = 'Enter your birthday to see your zodiac · 输入生日查看生肖';
      $('benming').hidden = true;
    }
    $('go').disabled = !(name && z);
  }
  $('in-name').addEventListener('input', validate);
  $('in-birth').addEventListener('input', validate);

  $('create-form').addEventListener('submit', e => {
    e.preventDefault();
    const z = zodiacOf($('in-birth').value);
    const name = $('in-name').value.trim();
    if (!name || !z) return;
    $('create').hidden = true;
    // 外观和处境在游戏里的「Create my traveler」画面选（B 的序章界面）
    onDone({ name, zodiac: z, look: null });
  });

  validate();
}
