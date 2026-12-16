// 头像：用 emoji + 渐变色圆底表示六位 UP 主；被罚「半头染发」时头像上半部覆盖染发色

import { CHARACTERS, DYE_COLORS } from '../data/characters.js';

export function avatarHTML(charId, { dye = null, size = 'md', crown = false } = {}) {
  const c = CHARACTERS[charId];
  if (!c) return '';
  const dyeHex = dye && dye.hex ? dye.hex : null;
  return `<span class="avatar avatar-${size}${dyeHex ? ' dyed' : ''}" style="--c1:${c.color};--c2:${c.color2 || c.color};${dyeHex ? `--dye:${dyeHex}` : ''}" title="${c.name}${dyeHex ? ' · 半头' + dye.name : ''}">
    ${crown ? '<span class="avatar-crown">👑</span>' : ''}
    <span class="avatar-face">${c.emoji}</span>
    ${dyeHex ? '<span class="avatar-hair"></span><span class="avatar-hair-sheen"></span>' : ''}
  </span>`;
}

// 队伍双人头像；dyes 可为 { [charId]: dye } 或整队同一个 dye
export function teamPairHTML(members, { dye = null, size = 'md' } = {}) {
  return `<span class="avatar-pair">${members
    .map((m) => avatarHTML(m, { dye: dye && dye.hex ? dye : null, size }))
    .join('')}</span>`;
}

export function dyeLabel(dye) {
  if (!dye) return '';
  return `半头染发 · ${dye.name}`;
}

export function randomDyeKey(rng = Math.random) {
  return DYE_COLORS[Math.floor(rng() * DYE_COLORS.length)].key;
}
