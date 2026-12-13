export type TaskStatus = 'todo' | 'pending' | 'completed' | 'cancelled';

export type CategoryIconKey =
  | 'none'
  | 'briefcase'
  | 'coffee'
  | 'film'
  | 'book-open'
  | 'code'
  | 'heart'
  | 'shopping-bag'
  | 'sparkles'
  | 'folder';

export interface Category {
  id: string;
  name: string;
  icon?: CategoryIconKey;
  color?: string; // 独特的自定义十六进制色值 (e.g. #4A6B82)
  collapsed: boolean;
  order: number;
  updatedAt?: string;
  revision?: number;
  deviceId?: string;
}

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  note?: string;       // 可选备忘录详细附注/文本记录
  subtasks?: SubtaskItem[]; // 可选子任务步骤清单
  categoryId: string;
  status: TaskStatus;
  plannedDate: string; // YYYY-MM-DD (独立于截止日期)
  dueDate?: string;    // YYYY-MM-DD (可选截止日期 ddl，顺延任务时绝不自动修改)
  startTime?: string;  // HH:mm (可选预计开始时间)
  endTime?: string;    // HH:mm (可选预计结束时间)
  isPriority: boolean; // 当日重点任务（每天最多 3 件）
  isDailyCheckin?: boolean; // 是否为每日打卡任务（如每日上午 9 点『今日桌面整理』）
  isDailyMustDo?: boolean; // 是否为用户自定义的『每日必做』日常循环任务
  dailyMustDoId?: string;  // 关联的每日必做规则 ID
  isWeeklyMission?: boolean; // 是否为每周固定账单/周常任务（如买电话卡话费 / 交水电费）
  weeklyMissionId?: string;  // 关联的每周任务规则 ID
  billAmount?: number;       // 关联的账单金额（完成时可一键同步记入账本）
  tags?: string[];           // 自定义多标签（用于跨分类任务标签云灵活检索）
  isSample?: boolean;  // 是否为清晰标注的示例数据
  isArchived?: boolean; // 是否已移入归档存储（完成超 7 天自动归档或手动归档）
  archivedAt?: string;  // 归档 ISO 时间戳
  postponeCount?: number; // 被顺延/推迟次数（用于「拖延破冰器」智能识别卡壳任务）
  order: number;
  createdAt: string;
  completedAt?: string;
  updatedAt?: string;  // ISO 时间戳，用于跨设备记录级合并与冲突检测
  revision?: number;   // 单调递增版本号 (Lamport revision)
  deviceId?: string;   // 最后修改该记录的客户端标识
}

export type MoneyCategoryKey =
  | 'bills'
  | 'food'
  | 'transport'
  | 'daily'
  | 'subscription'
  | 'investment'
  | 'income'
  | 'other';

export type MoneyAccountType =
  | 'ewallet'
  | 'bank_debit'
  | 'credit_card'
  | 'asnb'
  | 'stocks'
  | 'cash';

export interface MoneyAccount {
  id: string;
  name: string;
  accountType: MoneyAccountType;
  balance: number; // 账户当前余额（若为 credit_card 则代表当前待还账单金额）
  creditLimit?: number; // 信用卡总额度（可选）
  returnRatePct?: number; // 投资/ASNB 收益率百分比（可选，如 5.0 或 11.8）
  color: string; // 饼图与卡片专属色彩 (Hex)
  note?: string;
  updatedAt: string;
  revision: number;
  deviceId: string;
}

export interface MoneyTransaction {
  id: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  category: MoneyCategoryKey;
  accountId?: string; // 关联扣款/入账的账户 ID（如 TNG eWallet / Bank Debit / Credit Card）
  date: string; // YYYY-MM-DD
  linkedTaskId?: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  deviceId: string;
}

export interface WeeklyMissionRule {
  id: string;
  title: string;
  billType: 'sim' | 'water' | 'electricity' | 'internet' | 'other';
  estimatedAmount: number;
  dayOfWeek: number; // 0 (周日) ~ 6 (周六)，默认 1 (周一)
  enabled: boolean;
  updatedAt: string;
  revision: number;
  deviceId: string;
}

export interface DailyMustDoRule {
  id: string;
  title: string;
  categoryId: string;
  startTime?: string; // 可选开始时间 HH:mm
  endTime?: string;   // 可选结束时间 HH:mm
  isPriority?: boolean; // 是否自动标为今日重点
  enabled: boolean;
  updatedAt: string;
  revision: number;
  deviceId: string;
}

export interface SyncTombstone {
  id: string;
  entityType:
    | 'task'
    | 'category'
    | 'review'
    | 'transaction'
    | 'weeklyMission'
    | 'dailyMustDo'
    | 'account';
  deletedAt: string;
  revision: number;
  deviceId: string;
  titleHint?: string;
}

export interface SyncConflictItem {
  id: string;
  entityType: 'task' | 'category';
  recordId: string;
  detectedAt: string;
  localVersion: Partial<Task & Category>;
  remoteVersion: Partial<Task & Category>;
  resolvedWith: 'local' | 'remote' | 'merged';
  summary: string;
}

export interface ReviewTaskSnapshotItem {
  id: string;
  title: string;
  categoryName: string;
  status: TaskStatus;
  plannedDate: string;
  dueDate?: string;
  startTime?: string;
  endTime?: string;
  isPriority: boolean;
}

export interface EveningReviewSnapshot {
  date: string; // YYYY-MM-DD
  savedAt: string; // ISO string
  gains: string; // 收获与进展
  issues: string; // 遇到的问题
  improvements: string; // 改进方向
  freeNotes: string; // 自由总结备注
  completedTasks: ReviewTaskSnapshotItem[];
  uncompletedTasks: ReviewTaskSnapshotItem[];
  deferredTaskIds: string[];
  tomorrowTopThree: ReviewTaskSnapshotItem[];
  updatedAt?: string;
  revision?: number;
  deviceId?: string;
}

export interface EveningReviewDraft {
  date: string;
  gains: string;
  issues: string;
  improvements: string;
  freeNotes: string;
  updatedAt: string;
}

export type WidgetSizePreset = 'compact' | 'standard' | 'relaxed';
export type WidgetThemeStyle = 'dark-glass' | 'light-glass';
export type WindowBgMode = 'default' | 'gradient' | 'color' | 'image';
export type WindowTextTone = 'auto' | 'light' | 'dark';
export type WallpaperPreset =
  | 'forest'
  | 'warm-stone'
  | 'slate-night'
  | 'katana-girl'
  | 'racing-helmet'
  | 'aurora-mist'
  | 'custom';
export type AmbientSoundType = 'off' | 'rain' | 'whitenoise' | 'cafe' | 'forest' | 'fireplace';
export type BuoyAvatarMode = 'default' | 'preset' | 'emoji' | 'image';
export type BuoyPresetId =
  | 'cockroach'
  | 'cat'
  | 'frog'
  | 'duck'
  | 'shiba'
  | 'capybara'
  | 'ghost'
  | 'alien'
  | 'flame'
  | 'boba';
export type BuoyShape = 'pill' | 'compact' | 'mascot';
export type BuoyAnimation = 'none' | 'wiggle' | 'float' | 'scurry';

export const BUOY_MASCOT_PRESETS: Array<{
  id: BuoyPresetId;
  label: string;
  enLabel: string;
  emojiFallback: string;
  defaultLabel?: string;
}> = [
  { id: 'cockroach', label: '打不死小强', enLabel: 'Cockroach', emojiFallback: '🪳' },
  { id: 'cat', label: '摸鱼小猫', enLabel: 'Cat', emojiFallback: '🐱' },
  { id: 'frog', label: '发呆青蛙', enLabel: 'Frog', emojiFallback: '🐸' },
  { id: 'capybara', label: '佛系水豚', enLabel: 'Capybara', emojiFallback: '🦫' },
  { id: 'shiba', label: '柴犬监工', enLabel: 'Shiba', emojiFallback: '🐶' },
  { id: 'duck', label: '冲鸭小鸭', enLabel: 'Duck', emojiFallback: '🦆' },
  { id: 'ghost', label: '桌面幽灵', enLabel: 'Ghost', emojiFallback: '👻' },
  { id: 'alien', label: '像素外星人', enLabel: 'Alien', emojiFallback: '👾' },
  { id: 'flame', label: '专注火苗', enLabel: 'Flame', emojiFallback: '🔥' },
  { id: 'boba', label: '续命奶茶', enLabel: 'Boba', emojiFallback: '🧋' },
];

export interface BuoySurpriseCombo {
  id: string;
  name: string;
  buoyAvatarMode: BuoyAvatarMode;
  buoyPresetId?: BuoyPresetId;
  buoyCustomEmoji?: string;
  buoyShape: BuoyShape;
  buoyAnimation: BuoyAnimation;
  buoyCustomLabel: string;
  buoyRoamEnabled: boolean;
  quip: string;
}

export const BUOY_SURPRISE_COMBOS: BuoySurpriseCombo[] = [
  {
    id: 'cockroach-patrol',
    name: '打不死小强巡逻队',
    buoyAvatarMode: 'preset',
    buoyPresetId: 'cockroach',
    buoyShape: 'pill',
    buoyAnimation: 'scurry',
    buoyCustomLabel: '打不死!',
    buoyRoamEnabled: true,
    quip: '小强已就位！今天谁也别想拖延 🪳',
  },
  {
    id: 'cockroach-pet',
    name: '纯桌面散步小强',
    buoyAvatarMode: 'preset',
    buoyPresetId: 'cockroach',
    buoyShape: 'mascot',
    buoyAnimation: 'scurry',
    buoyCustomLabel: '',
    buoyRoamEnabled: true,
    quip: '别拍我，我在帮你巡逻桌面呢 🪳💨',
  },
  {
    id: 'capybara-zen',
    name: '佛系水豚情绪稳定',
    buoyAvatarMode: 'preset',
    buoyPresetId: 'capybara',
    buoyShape: 'pill',
    buoyAnimation: 'float',
    buoyCustomLabel: '情绪稳定',
    buoyRoamEnabled: false,
    quip: '顶着橘子慢慢来，一件一件做 🦫🍊',
  },
  {
    id: 'frog-chill',
    name: '发呆青蛙呱呱',
    buoyAvatarMode: 'preset',
    buoyPresetId: 'frog',
    buoyShape: 'mascot',
    buoyAnimation: 'wiggle',
    buoyCustomLabel: '',
    buoyRoamEnabled: true,
    quip: '呱～ 记得喝口水再继续干活 🐸',
  },
  {
    id: 'cat-boss',
    name: '猫咪监工上线',
    buoyAvatarMode: 'preset',
    buoyPresetId: 'cat',
    buoyShape: 'pill',
    buoyAnimation: 'wiggle',
    buoyCustomLabel: '监工中',
    buoyRoamEnabled: false,
    quip: '喵！本喵盯着你把标 ★ 任务做完 🐱',
  },
  {
    id: 'ghost-midnight',
    name: '桌面小幽灵出没',
    buoyAvatarMode: 'preset',
    buoyPresetId: 'ghost',
    buoyShape: 'mascot',
    buoyAnimation: 'float',
    buoyCustomLabel: '',
    buoyRoamEnabled: true,
    quip: 'Boo! 偷偷帮你赶走拖延症 👻',
  },
  {
    id: 'dino-rawr',
    name: '暴躁小恐龙',
    buoyAvatarMode: 'emoji',
    buoyCustomEmoji: '🦖',
    buoyShape: 'pill',
    buoyAnimation: 'scurry',
    buoyCustomLabel: 'Rawr!',
    buoyRoamEnabled: true,
    quip: '嗷呜！再不写完我就要咬键盘啦 🦖',
  },
  {
    id: 'boba-fuel',
    name: '奶茶续命能量站',
    buoyAvatarMode: 'preset',
    buoyPresetId: 'boba',
    buoyShape: 'compact',
    buoyAnimation: 'float',
    buoyCustomLabel: '',
    buoyRoamEnabled: false,
    quip: '干完这票就奖励自己一杯奶茶 🧋',
  },
];

export function getBuoyMascotQuip(
  settings: WidgetSettings,
  uncompletedCount: number
): string {
  if (uncompletedCount === 0) {
    if (settings.buoyAvatarMode === 'preset' && settings.buoyPresetId === 'cockroach') {
      return '今日清零！小强为你献上热舞 🪳✨';
    }
    if (settings.buoyAvatarMode === 'preset' && settings.buoyPresetId === 'capybara') {
      return '今日清空，水豚陪你发呆晒太阳 🦫☀️';
    }
    return '今日待办全清！好好享受自由时间 🎉';
  }

  const mode = settings.buoyAvatarMode ?? 'default';
  const preset = settings.buoyPresetId ?? 'cockroach';
  const poolByPreset: Record<BuoyPresetId, string[]> = {
    cockroach: [
      `还有 ${uncompletedCount} 件事，小强抗压陪你干！🪳`,
      '别拿拖鞋拍我，我在帮你看着任务呢！',
      '左探探、右探探，待办还没清完哦 🪳',
    ],
    cat: [
      `喵~ 还有 ${uncompletedCount} 件任务等铲屎官处理`,
      '做完一件事就摸摸猫头 🐱',
    ],
    frog: [
      `呱！还剩 ${uncompletedCount} 项，不急，先做第一件 🐸`,
      '青蛙给你加油呱～',
    ],
    capybara: [
      `情绪稳定，还剩 ${uncompletedCount} 项慢慢来 🦫`,
      '头顶橘子保佑你一次过 🍊',
    ],
    shiba: [
      `汪！柴犬督促你完成剩下 ${uncompletedCount} 项 🐶`,
      '今天也要元气满满哦！',
    ],
    duck: [
      `冲鸭！还有 ${uncompletedCount} 个目标 🦆`,
      '嘎嘎！马上就能清零了！',
    ],
    ghost: [
      `Boo~ 还有 ${uncompletedCount} 件事躲在清单里 👻`,
      '小幽灵帮你把干扰都吓跑～',
    ],
    alien: [
      `收到地球信号：待办剩余 ${uncompletedCount} 项 👾`,
      'Bleep Bloop! 启动专注光束 ⚡',
    ],
    flame: [
      `火力全开！还剩 ${uncompletedCount} 项就能通关 🔥`,
      '保持这股干劲，冲！',
    ],
    boba: [
      `做完这 ${uncompletedCount} 件事就去喝奶茶 🧋`,
      '全糖去冰效率翻倍中…',
    ],
  };

  if (mode === 'preset' && poolByPreset[preset]) {
    const arr = poolByPreset[preset];
    return arr[Math.floor(Math.random() * arr.length)];
  }
  if (mode === 'emoji') {
    const sym = settings.buoyCustomEmoji || '🪳';
    return `${sym} 正在盯着剩下的 ${uncompletedCount} 项任务哦！`;
  }
  if (mode === 'image') {
    return `你的专属小挂件正在加油：还剩 ${uncompletedCount} 项 ✨`;
  }
  return `今天还有 ${uncompletedCount} 项待办，点我展开处理吧！`;
}

export interface WindowGradientPreset {
  id: string;
  label: string;
  subtitle: string;
  from: string;
  to: string;
  angle: number;
  isDark: boolean;
}

export const WINDOW_BG_GRADIENT_PRESETS: WindowGradientPreset[] = [
  {
    id: 'sage-mist',
    label: '森野青雾',
    subtitle: '护眼松石暗绿渐变',
    from: '#1D332B',
    to: '#2F5243',
    angle: 145,
    isDark: true,
  },
  {
    id: 'twilight-indigo',
    label: '极光暮蓝',
    subtitle: '深靛蓝与暮紫流光',
    from: '#1B2644',
    to: '#392B58',
    angle: 140,
    isDark: true,
  },
  {
    id: 'plum-velvet',
    label: '玫瑰暮绒',
    subtitle: '低饱和梅子粉夜色',
    from: '#3C1E2E',
    to: '#5B2B3C',
    angle: 150,
    isDark: true,
  },
  {
    id: 'amber-espresso',
    label: '琥珀胡桃',
    subtitle: '温润木质书桌氛围',
    from: '#352419',
    to: '#523622',
    angle: 145,
    isDark: true,
  },
  {
    id: 'matcha-milk',
    label: '抹茶轻乳',
    subtitle: '清新浅绿纸感玻璃',
    from: '#EDF6EF',
    to: '#D7ECDC',
    angle: 145,
    isDark: false,
  },
  {
    id: 'peach-sunset',
    label: '暖阳杏桃',
    subtitle: '柔和奶油蜜桃渐变',
    from: '#FFF3E8',
    to: '#FADAD0',
    angle: 145,
    isDark: false,
  },
  {
    id: 'sky-glacier',
    label: '海盐晴空',
    subtitle: '通透淡蓝晨雾微风',
    from: '#E8F4FD',
    to: '#DCE6FA',
    angle: 145,
    isDark: false,
  },
  {
    id: 'lavender-cloud',
    label: '薰衣草雾',
    subtitle: '轻盈浅紫云朵微光',
    from: '#F2EEFD',
    to: '#E3DAF9',
    angle: 145,
    isDark: false,
  },
];

export const WINDOW_BG_COLOR_PRESETS: Array<{
  label: string;
  color: string;
}> = [
  { label: '松林墨绿', color: '#243B34' },
  { label: '群青夜蓝', color: '#1F2F4A' },
  { label: '暮色酒红', color: '#452432' },
  { label: '焦糖暖棕', color: '#432D22' },
  { label: '薄荷奶霜', color: '#E3F0E8' },
  { label: '晴空淡蓝', color: '#E4EFFA' },
  { label: '蜜桃浅粉', color: '#FCECE8' },
  { label: '柔雾香芋', color: '#ECE8F8' },
];

export function parseHexRgb(rawHex: string): [number, number, number] {
  const cleaned = (rawHex || '').trim().replace(/^#/, '');
  let full = '1A1F2A';
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    full = cleaned
      .split('')
      .map((c) => c + c)
      .join('');
  } else if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    full = cleaned;
  }
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

export function getHexLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function getWindowEffectiveIsDarkGlass(settings: WidgetSettings): boolean {
  const mode = settings.windowBgMode ?? 'default';
  const tone = settings.windowTextTone ?? 'auto';
  if (mode !== 'default') {
    if (tone === 'light') return true;
    if (tone === 'dark') return false;
  }

  if (mode === 'color') {
    return getHexLuminance(settings.windowBgColor || '#243B34') < 0.52;
  }

  if (mode === 'gradient') {
    if (settings.windowBgGradientId && settings.windowBgGradientId !== 'custom') {
      const preset = WINDOW_BG_GRADIENT_PRESETS.find(
        (p) => p.id === settings.windowBgGradientId
      );
      if (preset) return preset.isDark;
    }
    const fromLum = getHexLuminance(settings.windowBgGradientFrom || '#1D332B');
    const toLum = getHexLuminance(settings.windowBgGradientTo || '#2F5243');
    return (fromLum + toLum) / 2 < 0.52;
  }

  return (settings.themeStyle ?? 'dark-glass') === 'dark-glass';
}

export interface WallpaperPresetItem {
  key: WallpaperPreset;
  label: string;
  subtitle: string;
  badge?: string;
  category: 'illustration' | 'minimal' | 'custom';
  imageUrl?: string;
  previewClass?: string;
}

export const WALLPAPER_PRESET_ITEMS: WallpaperPresetItem[] = [
  {
    key: 'katana-girl',
    label: '深山 · 墨绿',
    subtitle: '安静的暗绿抽象背景',
    badge: '精选插画',
    category: 'illustration',
    imageUrl: '/assets/quietdesk-forest.svg',
  },
  {
    key: 'racing-helmet',
    label: '柔雾 · 霞光',
    subtitle: '柔和的粉紫抽象背景',
    badge: '潮流视觉',
    category: 'illustration',
    imageUrl: '/assets/quietdesk-dawn.svg',
  },
  {
    key: 'forest',
    label: '林间深森',
    subtitle: '护眼松石暗绿渐变，沉浸专注',
    badge: '极简呼吸',
    category: 'minimal',
    previewClass: 'bg-[radial-gradient(ellipse_at_top_left,_#354238_0%,_#242c26_52%,_#1b211d_100%)]',
  },
  {
    key: 'warm-stone',
    label: '浅暖灰岩',
    subtitle: '纸感温润亚麻浅灰，明亮柔和',
    badge: '纸感杂志',
    category: 'minimal',
    previewClass: 'bg-[radial-gradient(ellipse_at_top,_#d8d4cc_0%,_#c6c1b7_55%,_#b5afa4_100%)]',
  },
  {
    key: 'slate-night',
    label: '静谧暗夜',
    subtitle: '深灰岩蓝午夜桌面，低眩光护眼',
    badge: '夜间护眼',
    category: 'minimal',
    previewClass: 'bg-[radial-gradient(ellipse_at_top,_#262c36_0%,_#1d2129_60%,_#181a1f_100%)]',
  },
  {
    key: 'aurora-mist',
    label: '极光暮霭',
    subtitle: '流光紫青动态感流体渐变背景',
    badge: '流体氛围',
    category: 'minimal',
    previewClass: 'bg-[radial-gradient(ellipse_at_top_right,_#3b2d54_0%,_#1f2937_50%,_#0f172a_100%)]',
  },
  {
    key: 'custom',
    label: '自定义壁纸',
    subtitle: '支持本地上传图片或输入壁纸直链',
    badge: 'DIY 上传',
    category: 'custom',
  },
];

export const AMBIENT_SOUND_OPTIONS: Array<{
  key: AmbientSoundType;
  label: string;
  shortLabel: string;
  desc: string;
}> = [
  { key: 'off', label: '关闭环境音', shortLabel: '环境音', desc: '专注时保持纯静音' },
  { key: 'rain', label: '窗外细雨', shortLabel: '雨声', desc: '温润绵密的雨滴白噪音' },
  { key: 'forest', label: '林间溪流', shortLabel: '溪流', desc: '清澈山涧流水与微风松涛' },
  { key: 'fireplace', label: '壁炉篝火', shortLabel: '篝火', desc: '温暖松木噼啪声与低频炉火' },
  { key: 'whitenoise', label: '柔和白噪', shortLabel: '白噪音', desc: '平缓屏蔽外界干扰频段' },
  { key: 'cafe', label: '午后咖啡馆', shortLabel: '咖啡馆', desc: '温暖低语与书页微响' },
];

export interface WidgetSettings {
  size: WidgetSizePreset;
  themeStyle?: WidgetThemeStyle; // 磨砂玻璃风格：'dark-glass' (暗调通透毛玻璃) | 'light-glass' (轻暖纸感玻璃)
  autoTheme?: boolean; // 自动日夜主题：18:00~06:00 自动切换为 'dark-glass'，06:00~18:00 自动恢复为 'light-glass'
  circadianAtmosphere?: boolean; // 昼夜氛围联动：随晨雾/午后/暮色/深夜微调环境氛围色调
  windowBgMode?: WindowBgMode; // 窗口背景模式：default(黑白玻璃) | gradient(渐变) | color(纯色) | image(自定义图片)
  windowBgColor?: string; // 窗口自定义纯色背景 Hex
  windowBgGradientId?: string; // 窗口渐变预设 ID 或 'custom'
  windowBgGradientFrom?: string; // 自定义渐变起始色
  windowBgGradientTo?: string; // 自定义渐变结束色
  windowBgGradientAngle?: number; // 自定义渐变角度 (0 ~ 360)
  windowBgImageUrl?: string; // 窗口自定义背景图片 URL / DataURL
  windowBgBlur?: number; // 窗口背景图高斯模糊 (0 ~ 20 px)
  windowBgDim?: number; // 窗口背景图文字保护遮罩浓度 (0 ~ 0.75)
  windowTextTone?: WindowTextTone; // 窗口文字配色对比：auto | light | dark
  buoyAvatarMode?: BuoyAvatarMode; // 悬浮浮标图标模式：default | preset | emoji | image
  buoyPresetId?: BuoyPresetId; // 内置萌宠/小强预设 ID
  buoyCustomEmoji?: string; // 自定义 Emoji 或颜文字/符号
  buoyCustomImageUrl?: string; // 自定义上传贴纸/GIF/图片 URL
  buoyShape?: BuoyShape; // 浮标外观形态：pill(胶囊) | compact(紧凑徽章) | mascot(纯挂件宠物)
  buoyCustomLabel?: string; // 自定义浮标文字（留空显示 Done / To-do）
  buoyAnimation?: BuoyAnimation; // 浮标形象动效：none | wiggle | float | scurry
  buoyAvatarSize?: number; // 浮标形象尺寸 (20 ~ 42 px)
  buoyRoamEnabled?: boolean; // 桌面巡逻漫步模式：收起为浮标时会在桌面自由走动，鼠标悬停自动停下
  buoySpeechEnabled?: boolean; // 浮标趣味互动台词气泡开关
  customWidth?: number;  // 自定义组件宽度 (px)
  customHeight?: number; // 自定义组件高度 (px)
  cardBorderRadius?: number; // 组件圆角 (12 ~ 36 px)
  opacity: number; // 0.20 ~ 0.98 (玻璃通透度)
  showClock: boolean;
  clockFontFamily?: 'JetBrains Mono' | 'Inter' | 'Serif';
  clockFormat24h?: boolean; // true = 24小时制, false = 12小时制
  clockShowSeconds?: boolean; // true = 时分秒, false = 时分
  clockShowYear?: boolean;
  clockShowDate?: boolean;
  clockShowWeekday?: boolean;
  clockFontSize?: number; // 20 ~ 48 (默认 32)
  dateFontSize?: number; // 9 ~ 16 (默认 11)
  clockColor?: string; // 自定义时钟与日期颜色
  autoStartTodoOnBoot?: boolean; // 开机自动开启 To-Do List 组件（后台静默，不自动弹设置 App）
  bootAutoMinimizeToBuoy?: boolean; // 系统启动触发时：自动隐藏主展开窗口并以待办浮标（Buoy）形式驻留，直至快捷键或菜单点击完全展开
  autoCollapse: boolean;
  pinned: boolean;
  autoSort: boolean; // 自动排序：按重点与截止时间排序
  soundEnabled: boolean; // 安静触觉音效开关
  ambientSound?: AmbientSoundType; // 专注倒计时环境音类型 (HTML5 Audio)
  ambientVolume?: number; // 专注环境音音量 (0 ~ 1)
  wallpaper: WallpaperPreset;
  customWallpaperUrl?: string; // 用户自定义上传或粘贴的壁纸 URL / Base64
  wallpaperBlur?: number; // 壁纸高斯模糊度 (0 ~ 20 px)
  wallpaperDim?: number; // 壁纸暗化遮罩浓度 (0 ~ 0.75)
  showArchivedTasks?: boolean; // 是否在已完成列表中显示完成超 7 天的归档任务
  pinSearch?: boolean; // 是否固定搜索栏并在切换标签时保持关键词与展开状态
  dailyCheckinEnabled?: boolean; // 每日打卡：是否在每天上午 9 点自动生成『今日桌面整理』任务
  dailyCheckinTime?: string; // 每日打卡时间（默认 '09:00'）
  weeklyMissionsEnabled?: boolean; // 每周固定账单/周常任务开关（如买电话卡话费 / 交水费）
  monthlyBudget?: number; // 每月预算上限（用于极简账本进度显示）
  currencySymbol?: string; // 货币符号（默认 '$' 或 'RM' / '¥'）
  position: {
    x: number;
    y: number;
  };
}

export interface StudioGoalMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface StudioGoalItem {
  id: string;
  title: string;
  targetDate: string;
  categoryLabel: string;
  milestones: StudioGoalMilestone[];
  createdAt: string;
}

export type StudioNoteTone = 'neutral' | 'amber' | 'emerald' | 'sky' | 'rose';

export interface StudioNoteItem {
  id: string;
  title: string;
  content: string;
  tone: StudioNoteTone;
  pinned: boolean;
  updatedAt: string;
}

export interface StudioCountdownItem {
  id: string;
  title: string;
  targetDate: string; // YYYY-MM-DD
  kind: 'exam' | 'trip' | 'bill' | 'celebration' | 'milestone';
}

export interface MascotPetState {
  level: number;
  xp: number;
  hunger: number; // 0..100
  mood: number; // 0..100
  bestGameScore: number;
  totalFeeds: number;
  lastInteractedAt: string;
}

export interface RoutinePackTaskTemplate {
  id: string;
  title: string;
  categoryId?: string;
  isPriority?: boolean;
  startTime?: string;
  endTime?: string;
  tags?: string[];
  subtasks?: string[];
  note?: string;
}

export interface RoutinePackTemplate {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  badge: string;
  tasks: RoutinePackTaskTemplate[];
  isBuiltIn?: boolean;
  createdAt: string;
}

export function createDefaultRoutinePacks(): RoutinePackTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'pack-morning-launch',
      name: '晨间启动流',
      description: '20 分钟唤醒大脑，锁定今天最重要的 3 件事',
      accentColor: '#D97706',
      badge: '每日推荐',
      isBuiltIn: true,
      createdAt: now,
      tasks: [
        {
          id: 'tpl-ml-1',
          title: '喝一杯温水并拉伸肩颈 5 分钟',
          categoryId: 'cat-life',
          startTime: '08:30',
          endTime: '08:40',
          tags: ['晨间', '精力'],
        },
        {
          id: 'tpl-ml-2',
          title: '挑选并标星今日 Top 3 重点任务',
          categoryId: 'cat-work',
          isPriority: true,
          startTime: '08:45',
          endTime: '09:00',
          tags: ['规划'],
          subtasks: ['检查昨日遗留待办', '确认今日重要会议/截止项', '为第 1 件硬骨头安排专注块'],
        },
        {
          id: 'tpl-ml-3',
          title: '清空重要邮件与即时消息（限 15 分钟）',
          categoryId: 'cat-work',
          startTime: '09:00',
          endTime: '09:15',
          tags: ['沟通'],
        },
      ],
    },
    {
      id: 'pack-weekly-reset',
      name: '每周日大扫除与复盘',
      description: '清空杂物与未决事项，轻盈开启下一周',
      accentColor: '#10B981',
      badge: '周末仪式',
      isBuiltIn: true,
      createdAt: now,
      tasks: [
        {
          id: 'tpl-wr-1',
          title: '整理书桌与电脑桌面下载文件夹',
          categoryId: 'cat-life',
          startTime: '15:00',
          endTime: '15:30',
          tags: ['整理'],
          subtasks: ['归位水杯与线材', '清理桌面截图与临时文件', '擦拭键盘屏幕'],
        },
        {
          id: 'tpl-wr-2',
          title: '归档本周已完成事项并梳理遗留任务',
          categoryId: 'cat-life',
          startTime: '16:00',
          endTime: '16:20',
          tags: ['整理', '复盘'],
        },
        {
          id: 'tpl-wr-3',
          title: '查看下周日历与关键节点，预排周一日程',
          categoryId: 'cat-work',
          isPriority: true,
          startTime: '16:30',
          endTime: '17:00',
          tags: ['周复盘'],
        },
      ],
    },
    {
      id: 'pack-travel-prep',
      name: '出差 / 旅行打包清单',
      description: '出发前零遗漏检查，证件、数码与衣物一次搞定',
      accentColor: '#3B82F6',
      badge: '出行必备',
      isBuiltIn: true,
      createdAt: now,
      tasks: [
        {
          id: 'tpl-tp-1',
          title: '核验身份证/护照、车票与酒店订单',
          categoryId: 'cat-life',
          isPriority: true,
          tags: ['出行', '证件'],
          subtasks: ['检查身份证/护照有效期', '截屏保存登机牌与酒店地址', '确认接送交通'],
        },
        {
          id: 'tpl-tp-2',
          title: '收纳数码配件（充电器、充电宝、耳机、转接头）',
          categoryId: 'cat-life',
          tags: ['出行', '数码'],
          subtasks: ['充满充电宝', '打包电脑与手机快充头', '装好降噪耳机'],
        },
        {
          id: 'tpl-tp-3',
          title: '打包换洗衣物、洗漱包与常用应急药品',
          categoryId: 'cat-life',
          tags: ['出行'],
        },
      ],
    },
  ];
}

export interface AppDataState {
  version: number;
  categories: Category[];
  tasks: Task[];
  archivedTasks?: Task[]; // 独立归档存储备份
  accounts?: MoneyAccount[]; // 资产与钱包账户（TNG eWallet、银行/Debit、信用卡、ASNB、股票 Stocks、现金）
  transactions?: MoneyTransaction[]; // 极简收支账本流水（支持 PC 与手机端双向同步）
  weeklyMissions?: WeeklyMissionRule[]; // 每周固定账单任务规则（SIM 卡话费、水电费等）
  dailyMustDos?: DailyMustDoRule[]; // 用户自定义的每日必做固定日常任务规则
  routinePacks?: RoutinePackTemplate[]; // 可复用场景任务包（一键模板）
  studioGoals?: StudioGoalItem[]; // 十维工坊：阶段目标与里程碑
  studioNotes?: StudioNoteItem[]; // 十维工坊：灵感便签墙
  studioCountdowns?: StudioCountdownItem[]; // 十维工坊：自定义重要倒数日
  mascotPet?: MascotPetState; // 十维工坊：桌面宠养成进度
  reviews: Record<string, EveningReviewSnapshot>;
  drafts: Record<string, EveningReviewDraft>;
  settings: WidgetSettings;
  tombstones?: Record<string, SyncTombstone>;
}

// 检查已完成任务是否完成已超过 7 天（用于自动归档与保持界面整洁）
export function isCompletedTaskOlderThan7Days(task: Task, refDate = new Date()): boolean {
  if (task.status !== 'completed') return false;
  if (task.isArchived) return true;
  const completedTimestamp = task.completedAt
    ? Date.parse(task.completedAt)
    : task.plannedDate
    ? Date.parse(task.plannedDate)
    : 0;
  if (!completedTimestamp || isNaN(completedTimestamp)) return false;
  const diffMs = refDate.getTime() - completedTimestamp;
  return diffMs >= 7 * 24 * 60 * 60 * 1000;
}

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: '待办',
  pending: '暂缓',
  completed: '已完成',
  cancelled: '已取消',
};

export const WIDGET_WIDTH_MAP: Record<WidgetSizePreset, number> = {
  compact: 336,
  standard: 364,
  relaxed: 400,
};

export interface CategoryAccentStyle {
  dotColor: string;
  bgColor: string;
  textColor: string;
  borderColor: string;
}

const CATEGORY_ACCENT_PALETTES: Record<string, CategoryAccentStyle> = {
  work: {
    dotColor: '#4A6B82',
    bgColor: 'rgba(74, 107, 130, 0.11)',
    textColor: '#355266',
    borderColor: 'rgba(74, 107, 130, 0.24)',
  },
  life: {
    dotColor: '#4A6B53',
    bgColor: 'rgba(74, 107, 83, 0.11)',
    textColor: '#36523E',
    borderColor: 'rgba(74, 107, 83, 0.24)',
  },
  content: {
    dotColor: '#A65D47',
    bgColor: 'rgba(166, 93, 71, 0.11)',
    textColor: '#824331',
    borderColor: 'rgba(166, 93, 71, 0.24)',
  },
  study: {
    dotColor: '#6D597A',
    bgColor: 'rgba(109, 89, 122, 0.11)',
    textColor: '#52415E',
    borderColor: 'rgba(109, 89, 122, 0.24)',
  },
};

const FALLBACK_ACCENT_LIST: CategoryAccentStyle[] = [
  CATEGORY_ACCENT_PALETTES.work,
  CATEGORY_ACCENT_PALETTES.life,
  CATEGORY_ACCENT_PALETTES.content,
  CATEGORY_ACCENT_PALETTES.study,
  {
    dotColor: '#9A6B32',
    bgColor: 'rgba(154, 107, 50, 0.11)',
    textColor: '#754F21',
    borderColor: 'rgba(154, 107, 50, 0.24)',
  },
  {
    dotColor: '#4F6D7A',
    bgColor: 'rgba(79, 109, 122, 0.11)',
    textColor: '#3B545F',
    borderColor: 'rgba(79, 109, 122, 0.24)',
  },
];

export const CATEGORY_COLOR_PRESETS: Array<{
  label: string;
  color: string;
  darkColor: string;
}> = [
  { label: '石青黛蓝', color: '#4A6B82', darkColor: '#93C5E8' },
  { label: '深森绿', color: '#3C493F', darkColor: '#8AD4A6' },
  { label: '鼠尾草绿', color: '#4A6B53', darkColor: '#8FD4A9' },
  { label: '石黛青', color: '#4F6D7A', darkColor: '#8EC8DD' },
  { label: '薰衣草紫', color: '#6D597A', darkColor: '#C9B2E3' },
  { label: '陶土红褐', color: '#A65D47', darkColor: '#F2A991' },
  { label: '琥珀暖金', color: '#B45309', darkColor: '#F8BD68' },
  { label: '赭石暖棕', color: '#854D0E', darkColor: '#E8C17B' },
  { label: '灰绿橄榄', color: '#6B7A68', darkColor: '#B0CCA9' },
  { label: '暖岩灰', color: '#78716C', darkColor: '#C5BFB9' },
  { label: '炭石黑', color: '#44403C', darkColor: '#BEB8B3' },
  { label: '莓果酒红', color: '#7C3A4D', darkColor: '#EE9DB4' },
];

// Curated dark-mode color map — every pairing is verified ≥ 6.1:1 WCAG AA contrast on #2D3340
export const CATEGORY_DARK_COLOR_MAP: Record<string, string> = {
  '#4a6b82': '#93C5E8',
  '#355266': '#93C5E8',
  '#3c493f': '#8AD4A6',
  '#4a6b53': '#8FD4A9',
  '#36523e': '#8FD4A9',
  '#4f6d7a': '#8EC8DD',
  '#3b545f': '#8EC8DD',
  '#6d597a': '#C9B2E3',
  '#52415e': '#C9B2E3',
  '#a65d47': '#F2A991',
  '#824331': '#F2A991',
  '#b45309': '#F8BD68',
  '#854d0e': '#E8C17B',
  '#9a6b32': '#E8C17B',
  '#754f21': '#E8C17B',
  '#6b7a68': '#B0CCA9',
  '#78716c': '#C5BFB9',
  '#44403c': '#BEB8B3',
  '#7c3a4d': '#EE9DB4',
};

/** WCAG 2.1 relative luminance (0.0 – 1.0) */
export function getRelativeLuminance(hex: string): number {
  const [r8, g8, b8] = parseHexRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);
}

/** WCAG 2.1 contrast ratio (1.0 – 21.0) */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function rgbToHsl(r8: number, g8: number, b8: number): [number, number, number] {
  const r = r8 / 255;
  const g = g8 / 255;
  const b = b8 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toByte = (v: number) =>
    Math.min(255, Math.max(0, Math.round((v + m) * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`.toUpperCase();
}

/**
 * Returns the dark-mode accessible variant for any category or accent hex color.
 * Uses hand-tuned dark pairings for presets and dynamically lifts custom colors
 * to guaranteed ≥ 4.8:1 WCAG AA contrast on elevated dark cards (#2D3340).
 */
export function resolveCategoryColor(
  rawHex: string | undefined,
  isDarkGlass: boolean,
  surfaceHex = '#2D3340'
): string {
  const fallback = isDarkGlass ? '#93C5E8' : '#4A6B82';
  const clean = (rawHex || '').trim();
  if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(clean)) {
    return fallback;
  }
  if (!isDarkGlass) return clean;

  const fullHex =
    clean.length === 4
      ? `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`.toLowerCase()
      : clean.toLowerCase();

  const curated = CATEGORY_DARK_COLOR_MAP[fullHex];
  if (curated) return curated;

  if (getContrastRatio(fullHex, surfaceHex) >= 4.8) {
    return fullHex.toUpperCase();
  }

  const [r, g, b] = parseHexRgb(fullHex);
  const [h, rawS, rawL] = rgbToHsl(r, g, b);
  // Keep saturation refined in dark mode to avoid harsh neon vibration
  const s = Math.min(rawS, 0.72);
  let l = Math.max(rawL, 0.56);
  let candidate = hslToHex(h, s, l);
  while (l < 0.88 && getContrastRatio(candidate, surfaceHex) < 4.8) {
    l = Math.min(0.88, l + 0.035);
    candidate = hslToHex(h, s, l);
  }
  return candidate;
}

export function hexToRgba(hex: string, alpha: number): string {
  let c = hex.replace('#', '').trim();
  if (c.length === 3) {
    c = c.split('').map((char) => char + char).join('');
  }
  const num = parseInt(c, 16);
  if (isNaN(num)) return `rgba(74, 107, 130, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getCategoryAccentStyle(
  categoryId: string,
  categoryName?: string,
  customColor?: string,
  isDarkGlass = false
): CategoryAccentStyle {
  if (customColor && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(customColor.trim())) {
    const resolvedHex = resolveCategoryColor(customColor.trim(), isDarkGlass);
    return {
      dotColor: resolvedHex,
      bgColor: hexToRgba(resolvedHex, isDarkGlass ? 0.16 : 0.12),
      textColor: resolvedHex,
      borderColor: hexToRgba(resolvedHex, isDarkGlass ? 0.34 : 0.28),
    };
  }

  const cleanName = (categoryName || '').trim().toLowerCase();
  const cleanId = categoryId.replace(/^cat-/, '').toLowerCase();
  let base: CategoryAccentStyle | undefined =
    CATEGORY_ACCENT_PALETTES[cleanName] || CATEGORY_ACCENT_PALETTES[cleanId];
  if (!base) {
    let hash = 0;
    const seed = cleanName || cleanId || 'default';
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
    }
    base = FALLBACK_ACCENT_LIST[hash % FALLBACK_ACCENT_LIST.length];
  }

  if (!isDarkGlass) return base;

  const darkHex = resolveCategoryColor(base.dotColor, true);
  return {
    dotColor: darkHex,
    bgColor: hexToRgba(darkHex, 0.16),
    textColor: darkHex,
    borderColor: hexToRgba(darkHex, 0.34),
  };
}

// 获取本地 YYYY-MM-DD
export function getLocalTodayStr(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatShortDdl(dateStr?: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

export function formatHeaderDateEn(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'long' });
  const month = dt.toLocaleDateString('en-US', { month: 'long' });
  return `${weekday}, ${month} ${d}`;
}

export function formatClockSubDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
  const month = dt.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  return `${weekday}  ${month} ${d}`;
}

export function isTaskOverdue(task: Task, todayStr: string): boolean {
  if (!task.dueDate) return false;
  if (task.status === 'completed' || task.status === 'cancelled') return false;
  return task.dueDate < todayStr;
}

export function createDefaultCategories(): Category[] {
  return [
    { id: 'cat-work', name: 'work', icon: 'briefcase', color: '#4A6B82', collapsed: false, order: 0 },
    { id: 'cat-life', name: 'life', icon: 'coffee', color: '#4A6B53', collapsed: false, order: 1 },
    { id: 'cat-content', name: 'content', icon: 'film', color: '#A65D47', collapsed: false, order: 2 },
    { id: 'cat-study', name: 'study', icon: 'book-open', color: '#6D597A', collapsed: false, order: 3 },
  ];
}

export function createSampleTasks(todayStr: string): Task[] {
  return [];
}

export function createDefaultWeeklyMissions(nowIso = new Date().toISOString()): WeeklyMissionRule[] {
  return [];
}

export function createDefaultAccounts(nowIso = new Date().toISOString()): MoneyAccount[] {
  return [];
}

export function createDefaultTransactions(todayStr: string, nowIso = new Date().toISOString()): MoneyTransaction[] {
  return [];
}

export function createInitialAppState(): AppDataState {
  const todayStr = getLocalTodayStr();
  const nowIso = new Date().toISOString();
  return {
    version: 1,
    categories: createDefaultCategories(),
    tasks: createSampleTasks(todayStr),
    accounts: createDefaultAccounts(nowIso),
    transactions: createDefaultTransactions(todayStr, nowIso),
    weeklyMissions: createDefaultWeeklyMissions(nowIso),
    dailyMustDos: [],
    routinePacks: createDefaultRoutinePacks(),
    reviews: {},
    drafts: {},
    settings: {
      size: 'standard',
      themeStyle: 'dark-glass', // 默认参考图 4 的现代暗调通透毛玻璃风格
      windowBgMode: 'default',
      windowBgColor: '#243B34',
      windowBgGradientId: 'sage-mist',
      windowBgGradientFrom: '#1D332B',
      windowBgGradientTo: '#2F5243',
      windowBgGradientAngle: 145,
      windowBgBlur: 4,
      windowBgDim: 0.30,
      windowTextTone: 'auto',
      buoyAvatarMode: 'default',
      buoyPresetId: 'cockroach',
      buoyCustomEmoji: '🪳',
      buoyShape: 'pill',
      buoyCustomLabel: '',
      buoyAnimation: 'wiggle',
      buoyAvatarSize: 24,
      buoyRoamEnabled: false,
      buoySpeechEnabled: true,
      cardBorderRadius: 28,
      opacity: 0.60, // 60% 推荐玻璃感，自然折射背景壁纸
      showClock: true,
      clockFontFamily: 'JetBrains Mono',
      clockFormat24h: true,
      clockShowSeconds: false,
      clockShowYear: false,
      clockShowDate: true,
      clockShowWeekday: true,
      clockFontSize: 32,
      dateFontSize: 11,
      autoTheme: false,
      circadianAtmosphere: false,
      autoStartTodoOnBoot: true, // 开机默认仅开启 To-Do List 组件，不自动弹出设置 App
      bootAutoMinimizeToBuoy: false, // 可开启：系统启动时自动收起为待办浮标（Buoy）驻留后台
      autoCollapse: true,
      pinned: true,
      autoSort: false,
      soundEnabled: true,
      ambientSound: 'off',
      ambientVolume: 0.55,
      wallpaper: 'katana-girl',
      wallpaperBlur: 0,
      wallpaperDim: 0.12,
      dailyCheckinEnabled: true,
      dailyCheckinTime: '09:00',
      weeklyMissionsEnabled: true,
      monthlyBudget: 0,
      currencySymbol: '$',
      position: { x: 48, y: 44 },
    },
  };
}

export interface CategoryConfigFile {
  version: number;
  type: 'quietdesk-category-config';
  exportedAt: string;
  categories: Array<{
    id: string;
    name: string;
    icon: CategoryIconKey;
    color: string;
    order: number;
  }>;
}

export function exportCategoriesConfig(categories: Category[]) {
  const exportData: CategoryConfigFile = {
    version: 1,
    type: 'quietdesk-category-config',
    exportedAt: new Date().toISOString(),
    categories: categories.map((c, idx) => ({
      id: c.id,
      name: c.name,
      icon: (c.icon || 'none') as CategoryIconKey,
      color: c.color || '#4A6B82',
      order: c.order ?? idx,
    })),
  };
  const dataStr = JSON.stringify(exportData, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `quietdesk-categories-config-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

