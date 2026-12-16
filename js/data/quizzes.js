// 脑力关题库：《爱莲说》默写填空 + 你画我猜简笔画

const SVG_OPEN = '<svg viewBox="0 0 200 140" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="队友的灵魂画作">';

const PAPER = '<rect width="200" height="140" rx="10" fill="#fff8e7"/>';

export const QUIZ_SETS = {
  ailianshuo: {
    title: '《爱莲说》默写',
    hint: '选出一字不差的下一句',
    questions: [
      {
        prompt: '予独爱莲之出淤泥而不染，________，中通外直，不蔓不枝……',
        options: ['濯清涟而不妖', '映日荷花别样红', '香远益清', '亭亭净植'],
        answer: '濯清涟而不妖',
      },
      {
        prompt: '中通外直，________，香远益清，亭亭净植……',
        options: ['不蔓不枝', '不枝不蔓', '枝繁叶茂', '外直中通'],
        answer: '不蔓不枝',
      },
      {
        prompt: '香远益清，________，可远观而不可亵玩焉。',
        options: ['亭亭净植', '亭亭玉立', '净植亭亭', '出水芙蓉'],
        answer: '亭亭净植',
      },
      {
        prompt: '予谓菊，花之隐逸者也；牡丹，花之富贵者也；莲，________。',
        options: ['花之君子者也', '花之隐逸者也', '花之富贵者也', '花中四君子也'],
        answer: '花之君子者也',
      },
      {
        prompt: '噫！菊之爱，________。',
        options: ['陶后鲜有闻', '陶后鲜有文', '菊后鲜有闻', '世人甚爱之'],
        answer: '陶后鲜有闻',
      },
      {
        prompt: '莲之爱，________？',
        options: ['同予者何人', '同予者谁人', '同我者何人', '何人同予者'],
        answer: '同予者何人',
      },
      {
        prompt: '牡丹之爱，________。',
        options: ['宜乎众矣', '宜乎众也', '亦乎众矣', '宜乎多矣'],
        answer: '宜乎众矣',
      },
      {
        prompt: '水陆草木之花，________。',
        options: ['可爱者甚蕃', '可爱者甚繁', '可赏者甚蕃', '可爱者不多'],
        answer: '可爱者甚蕃',
      },
      {
        prompt: '晋陶渊明独爱菊。自李唐来，________。',
        options: ['世人甚爱牡丹', '世人独爱牡丹', '世人甚爱莲花', '唐人甚爱牡丹'],
        answer: '世人甚爱牡丹',
      },
      {
        prompt: '予谓菊，________。',
        options: ['花之隐逸者也', '花之隐士者也', '花之隐者也', '花之隐逸者矣'],
        answer: '花之隐逸者也',
      },
    ],
  },

  drawguess: {
    title: '你画我猜',
    hint: '看队友的灵魂画作，猜中裁判给的词',
    questions: [
      {
        prompt: '队友画了这幅画，他画的是什么？',
        answer: '波涛汹涌',
        options: ['波涛汹涌', '风平浪静', '山清水秀', '鸟语花香'],
        svg: `${SVG_OPEN}${PAPER}
          <circle cx="34" cy="28" r="11" fill="#fbbf24"/>
          <path d="M10 96 Q 30 66 50 96 T 90 96 T 130 96 T 170 96 T 210 96" fill="none" stroke="#2563eb" stroke-width="6" stroke-linecap="round"/>
          <path d="M10 116 Q 30 86 50 116 T 90 116 T 130 116 T 170 116 T 210 116" fill="none" stroke="#38bdf8" stroke-width="5" stroke-linecap="round"/>
          <path d="M70 76 L132 76 L120 92 L82 92 Z" fill="#f59e0b" stroke="#92400e" stroke-width="4" stroke-linejoin="round"/>
          <path d="M101 76 L101 36" stroke="#7c2d12" stroke-width="4"/>
          <path d="M101 40 L128 66 L101 66 Z" fill="#fde68a" stroke="#7c2d12" stroke-width="4" stroke-linejoin="round"/>
          <path d="M52 58 Q 62 46 74 58 M58 70 Q 66 60 76 70" fill="none" stroke="#60a5fa" stroke-width="4" stroke-linecap="round"/>
        </svg>`,
      },
      {
        prompt: '队友画了这幅画，他画的是什么？',
        answer: '掩耳盗铃',
        options: ['掩耳盗铃', '画蛇添足', '守株待兔', '对牛弹琴'],
        svg: `${SVG_OPEN}${PAPER}
          <line x1="152" y1="4" x2="152" y2="20" stroke="#92400e" stroke-width="4"/>
          <path d="M136 26 Q136 16 152 16 Q168 16 168 26 L173 58 L131 58 Z" fill="#fbbf24" stroke="#92400e" stroke-width="4" stroke-linejoin="round"/>
          <circle cx="152" cy="66" r="6" fill="#92400e"/>
          <circle cx="68" cy="44" r="17" fill="#fde68a" stroke="#1f2937" stroke-width="4"/>
          <path d="M38 46 Q 44 30 58 38" fill="none" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
          <path d="M98 46 Q 92 30 78 38" fill="none" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
          <path d="M50 30 L46 42 M86 30 L90 42" fill="none" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
          <line x1="68" y1="61" x2="68" y2="100" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
          <line x1="68" y1="100" x2="50" y2="128" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
          <line x1="68" y1="100" x2="86" y2="128" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
          <line x1="68" y1="74" x2="44" y2="88" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
          <line x1="68" y1="74" x2="92" y2="88" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
          <path d="M120 112 l8 -8 M128 112 l-8 -8 M142 118 l6 -6 M148 118 l-6 -6" stroke="#ef4444" stroke-width="4" stroke-linecap="round"/>
        </svg>`,
      },
      {
        prompt: '队友画了这幅画，他画的是什么？',
        answer: '画蛇添足',
        options: ['画蛇添足', '杯弓蛇影', '龙飞凤舞', '打草惊蛇'],
        svg: `${SVG_OPEN}${PAPER}
          <path d="M16 96 Q 36 62 72 80 Q 98 94 128 80 Q 150 70 166 80" fill="none" stroke="#16a34a" stroke-width="7" stroke-linecap="round"/>
          <circle cx="174" cy="74" r="11" fill="#16a34a"/>
          <circle cx="178" cy="70" r="2.5" fill="#111"/>
          <path d="M184 80 L196 86 L184 88" fill="#ef4444" stroke="#ef4444" stroke-width="2" stroke-linejoin="round"/>
          <path d="M64 86 L58 108 M92 90 L96 110 M122 84 L126 104 M144 78 L149 98" fill="none" stroke="#16a34a" stroke-width="5" stroke-linecap="round"/>
          <path d="M66 106 l8 4 M104 108 l8 4 M134 102 l8 4 M156 96 l8 4" stroke="#f59e0b" stroke-width="5" stroke-linecap="round"/>
          <line x1="26" y1="26" x2="52" y2="52" stroke="#92400e" stroke-width="5" stroke-linecap="round"/>
          <path d="M52 52 L64 64 L50 62 Z" fill="#ef4444" stroke="#ef4444" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="30" cy="34" r="4" fill="#38bdf8"/>
        </svg>`,
      },
      {
        prompt: '队友画了这幅画，他画的是什么？',
        answer: '守株待兔',
        options: ['守株待兔', '狡兔三窟', '动如脱兔', '拔苗助长'],
        svg: `${SVG_OPEN}${PAPER}
          <rect x="34" y="72" width="52" height="46" rx="6" fill="#b45309" stroke="#78350f" stroke-width="4"/>
          <ellipse cx="60" cy="72" rx="26" ry="9" fill="#fde68a" stroke="#78350f" stroke-width="4"/>
          <path d="M48 92 h10 M62 106 h12 M44 108 h8" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>
          <ellipse cx="140" cy="100" rx="24" ry="18" fill="#f9fafb" stroke="#1f2937" stroke-width="4"/>
          <circle cx="162" cy="80" r="13" fill="#f9fafb" stroke="#1f2937" stroke-width="4"/>
          <path d="M154 70 L150 44 L163 68 M164 68 L171 44 L172 70" fill="#f9fafb" stroke="#1f2937" stroke-width="4" stroke-linejoin="round"/>
          <circle cx="167" cy="78" r="2.6" fill="#1f2937"/>
          <circle cx="122" cy="98" r="6" fill="#f9fafb" stroke="#1f2937" stroke-width="3"/>
          <path d="M88 126 l6 -10 M102 128 l4 -10 M160 126 l6 -10" stroke="#22c55e" stroke-width="4" stroke-linecap="round"/>
          <path d="M100 40 q 10 -10 20 0 M126 32 q 8 -8 16 0" fill="none" stroke="#9ca3af" stroke-width="4" stroke-linecap="round"/>
        </svg>`,
      },
      {
        prompt: '队友画了这幅画，他画的是什么？',
        answer: '井底之蛙',
        options: ['井底之蛙', '坐井观天', '蛙鸣蝉噪', '滴水穿石'],
        svg: `${SVG_OPEN}${PAPER}
          <path d="M52 52 L148 52 L139 128 L61 128 Z" fill="#cbd5e1" stroke="#374151" stroke-width="5" stroke-linejoin="round"/>
          <path d="M60 72 H140 M64 92 H136 M66 112 H134 M100 52 V128 M80 62 V74 M120 62 V74 M84 84 V96 M116 84 V96 M86 104 V116 M114 104 V116" stroke="#64748b" stroke-width="3"/>
          <ellipse cx="100" cy="52" rx="48" ry="13" fill="#1e3a8a" stroke="#374151" stroke-width="5"/>
          <circle cx="100" cy="42" r="15" fill="#22c55e" stroke="#15803d" stroke-width="4"/>
          <circle cx="93" cy="34" r="5" fill="#fff"/><circle cx="107" cy="34" r="5" fill="#fff"/>
          <circle cx="93" cy="35" r="2.4" fill="#111"/><circle cx="107" cy="35" r="2.4" fill="#111"/>
          <path d="M92 46 Q 100 54 108 46" fill="none" stroke="#15803d" stroke-width="4" stroke-linecap="round"/>
          <circle cx="30" cy="24" r="10" fill="#fbbf24"/>
        </svg>`,
      },
      {
        prompt: '队友画了这幅画，他画的是什么？',
        answer: '对牛弹琴',
        options: ['对牛弹琴', '鸡同鸭讲', '琴瑟和鸣', '闻鸡起舞'],
        svg: `${SVG_OPEN}${PAPER}
          <rect x="100" y="58" width="76" height="46" rx="14" fill="#f9fafb" stroke="#1f2937" stroke-width="4"/>
          <circle cx="128" cy="78" r="9" fill="#1f2937"/><circle cx="158" cy="88" r="7" fill="#1f2937"/>
          <rect x="58" y="52" width="46" height="38" rx="12" fill="#f9fafb" stroke="#1f2937" stroke-width="4"/>
          <circle cx="72" cy="68" r="3" fill="#1f2937"/>
          <circle cx="88" cy="82" r="5" fill="#fca5a5"/>
          <path d="M62 52 Q 56 36 70 40 M100 52 Q 106 36 92 40" fill="none" stroke="#78350f" stroke-width="4" stroke-linecap="round"/>
          <path d="M112 104 V126 M128 104 V126 M150 104 V126 M166 104 V126" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
          <circle cx="26" cy="42" r="12" fill="#fde68a" stroke="#1f2937" stroke-width="4"/>
          <path d="M26 54 V84 M12 70 Q 26 62 42 72 M12 88 Q 26 66 44 86" fill="none" stroke="#1f2937" stroke-width="5" stroke-linecap="round"/>
          <ellipse cx="30" cy="90" rx="18" ry="12" fill="#f59e0b" stroke="#92400e" stroke-width="4"/>
          <circle cx="30" cy="90" r="4" fill="#7c2d12"/>
          <text x="44" y="34" font-size="24" fill="#7c3aed">♪</text>
          <text x="52" y="22" font-size="18" fill="#ec4899">♫</text>
        </svg>`,
      },
    ],
  },
};

export function getQuizSet(key) {
  return QUIZ_SETS[key];
}
