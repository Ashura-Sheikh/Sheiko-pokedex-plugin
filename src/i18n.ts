// Interface translation and localized names (English / Simplified Chinese).
//
// No Obsidian or DOM code beyond reading Obsidian's UI language, so the rules can be tested.
// English is the source language: `t('English text', vars)` returns that text unchanged in
// English and looks the same string up in ZH for Chinese. Keys are the English templates,
// with `{name}`-style placeholders filled from `vars`.

import { getLanguage } from 'obsidian';
import { MOVE_ZH, SPECIES_ZH, TYPE_ZH } from './data/zh-names';
import type { Move, Species, StoneKind, Tier, TradeItemKind } from './species';

export type Language = 'auto' | 'en' | 'zh';
export const LANGUAGES: readonly Language[] = ['auto', 'en', 'zh'];
export type UiLanguage = 'en' | 'zh';

let preferred: Language = 'auto';

/** Reads a saved language setting; anything unknown becomes Automatic. */
export function parseLanguage(v: unknown): Language {
	return v === 'en' || v === 'zh' ? v : 'auto';
}

/** Sets the plugin's chosen language ('auto' follows Obsidian). */
export function setLanguage(v: unknown): void {
	preferred = parseLanguage(v);
}

/** The chosen language before resolving Automatic. */
export function languagePreference(): Language {
	return preferred;
}

/** Obsidian's UI language (`zh`, `zh-CN`, `zh-TW`…); empty when it cannot be read. */
export function appLanguage(): string {
	try {
		const l = getLanguage();
		return typeof l === 'string' ? l : '';
	} catch {
		// Older Obsidian without getLanguage: English.
		return '';
	}
}

/** Which strings to show: explicit English/Chinese, or Automatic following Obsidian (`zh*` → Chinese). */
export function resolveLanguage(pref: Language = preferred): UiLanguage {
	if (pref === 'en') return 'en';
	if (pref === 'zh') return 'zh';
	return appLanguage().toLowerCase().trim().startsWith('zh') ? 'zh' : 'en';
}

/** The language in use right now. */
export function currentLanguage(): UiLanguage {
	return resolveLanguage(preferred);
}

/** Joins names with commas, or `、` in Chinese. `last` adds "and"/"和" before the final item. */
export function joinNames(names: readonly string[], last = false): string {
	if (names.length <= 1) return names.join('');
	const zh = currentLanguage() === 'zh';
	if (!last) return names.join(zh ? '、' : ', ');
	return zh
		? `${names.slice(0, -1).join('、')}和${names[names.length - 1]!}`
		: `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
}

/** Translates an English template into the current interface language and fills `{placeholders}`. */
export function t(template: string, vars?: Record<string, string | number>): string {
	let out = currentLanguage() === 'zh' ? (ZH[template] ?? template) : template;
	if (vars) {
		for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
	}
	return out;
}

// ---------- Localized names from the bundled data ----------

/** Species name in the current language (Chinese from PokeAPI zh-Hans; English as in the data). */
export function speciesName(s: Species): string {
	return currentLanguage() === 'zh' ? (SPECIES_ZH[s.dex - 1] ?? s.name) : s.name;
}

/** Move name in the current language. */
export function moveName(m: Move): string {
	return currentLanguage() === 'zh' ? (MOVE_ZH[m.name] ?? m.name) : m.name;
}

/** Type name as shown in the UI: `Fire` in English, `火` in Chinese. */
export function typeName(type: string): string {
	if (currentLanguage() === 'zh') return TYPE_ZH[type] ?? type;
	return type.charAt(0).toUpperCase() + type.slice(1);
}

/** Rarity tier label: Common / Uncommon / Rare / Legendary. */
export function tierLabel(tier: Tier): string {
	if (currentLanguage() === 'zh') {
		const zh: Record<Tier, string> = { common: '常见', uncommon: '少见', rare: '稀有', legendary: '传说' };
		return zh[tier] ?? tier;
	}
	return tier.charAt(0).toUpperCase() + tier.slice(1);
}

const STONE_EN: Record<StoneKind, string> = {
	fire: 'Fire Stone',
	water: 'Water Stone',
	thunder: 'Thunder Stone',
	leaf: 'Leaf Stone',
	moon: 'Moon Stone',
	trade: 'Trade Stone',
	sun: 'Sun Stone',
};

const STONE_NAMES_ZH: Record<StoneKind, string> = {
	fire: '火之石',
	water: '水之石',
	thunder: '雷之石',
	leaf: '叶之石',
	moon: '月之石',
	trade: '通信石',
	sun: '日之石',
};

/** Label of an evolution stone (Fire Stone → 火之石). */
export function stoneLabel(kind: StoneKind): string {
	return currentLanguage() === 'zh' ? (STONE_NAMES_ZH[kind] ?? kind) : STONE_EN[kind];
}

const TRADE_ITEM_EN: Record<TradeItemKind, string> = {
	'kings-rock': "King's Rock",
	'metal-coat': 'Metal Coat',
	'dragon-scale': 'Dragon Scale',
	'up-grade': 'Up-Grade',
	friendship: 'Friendship Charm',
	general: 'Trade Item',
};

const TRADE_ITEM_NAMES_ZH: Record<TradeItemKind, string> = {
	'kings-rock': '王者之证',
	'metal-coat': '金属膜',
	'dragon-scale': '龙之鳞片',
	'up-grade': '升级数据',
	friendship: '友情之证',
	general: '贸易道具',
};

/** Label of a Trade Item (Metal Coat → 金属膜). */
export function tradeItemLabel(kind: TradeItemKind): string {
	return currentLanguage() === 'zh' ? (TRADE_ITEM_NAMES_ZH[kind] ?? kind) : TRADE_ITEM_EN[kind];
}

// ---------- Chinese dictionary (keyed by the English template) ----------

const ZH: Readonly<Record<string, string>> = {
	// Shared / common buttons and labels
	Pokedex: '宝可梦图鉴',
	'Open Pokedex': '打开图鉴',
	'Choose partner': '选择伙伴',
	Cancel: '取消',
	'Use it now': '立即使用',
	'Unknown Pokémon': '未知的宝可梦',
	'Lv {level}': 'Lv {level}',
	'{xp} / {needed} XP': '{xp} / {needed} 经验',
	' · your partner': ' · 你的伙伴',
	'Show': '显示范围',
	'All': '全部',
	'Caught': '已捕获',
	'Uncaught': '未捕获',
	'Type': '属性',
	'Any type': '任意属性',
	'Rarity': '稀有度',
	'Any rarity': '任意稀有度',
	'Generation': '世代',
	'All Gens': '全部世代',
	'Gen {gen}': '第 {gen} 世代',
	'Locked': '未解锁',
	'Sort': '排序',
	'Clear': '清除',

	// Type, tier and item names used through templates
	'stone': '进化石',
	'item': '道具',

	// Animation mode labels in settings (src/partner-anim.ts, src/statusbar-anim.ts)
	'Full: movement and a type effect': '完整：有移动和属性特效',
	'Calm: a soft glow, no movement': '柔和：柔光，不移动',
	'Off': '关闭',
	'Animated: hops when a close counts': '动画：计入进度时跳一下',
	'Still: shown, no movement': '静止：显示，不移动',
	'Hidden: text only': '隐藏：仅文字',

	// progress / evolution hint (src/progression.ts)
	'Ready to evolve into {name}': '可以进化成{name}',
	'Evolves into {name} at Lv {level}': '将在 {level} 级进化成{name}',
	'{item} → {name} (have {count})': '{item} → {name}（持有 {count}）',
	'Fully evolved': '已完全进化',
	' Learned {list}!': '学会了{list}！',

	// Starter pack (src/store.ts)
	'stones': '进化石',
	'1 Pokémon': '1 只宝可梦',
	'XP {left} of {total}': '经验 {left}/{total}',
	'nothing, all used': '无，已全部使用',
	'This is your last one.': '这是最后一个了。',
	'Uses 1 of the {left} you have left.': '将使用剩余 {left} 个中的 1 个。',
	'{which} Each can only be used once. Use it now?': '{which}每个只能使用一次。现在使用吗？',

	// Evolution scene (src/evolution-anim.ts)
	'What? {name}\nis evolving!': '什么？{name}\n正在进化！',
	'{from} evolved\ninto {to}!': '{from} 进化成了\n{to}！',
	'Huh? {name}\nstopped evolving!': '咦？{name}\n停止进化了！',
	'Press B (or Stop) to stop the evolution.': '按 B（或“停止”）可中止进化。',
	Stop: '停止',

	// Progression notices (src/main.ts)
	' · choose a partner to earn XP': ' · 选择伙伴后可获得经验',
	'your partner': '你的伙伴',
	'Your Pokémon': '你的宝可梦',
	' {name} grew to Lv {level}!': ' {name} 升到了 {level} 级！',
	' · +{gain} XP to {name}.{up}{learned}': ' · {name} 获得 {gain} 点经验。{up}{learned}',
	' Found a {item}!': ' 找到了{item}！',
	' Found {count} Trade Items: {items}!': ' 找到了 {count} 个贸易道具：{items}！',
	'{from} evolved into {to}!': '{from} 进化成了 {to}！',
	"{name} stopped evolving. You'll be asked again at the next level.": '{name} 停止进化了。下次升级时会再次询问你。',
	'{name} is now your partner.': '{name} 现在是你的伙伴了。',
	'{name} Lv {level}': '{name} Lv {level}',
	' · can evolve into {name}': ' · 可以进化成 {name}',
	'Pokedex: choose a partner': '图鉴：请选择伙伴',
	'Choose a partner to earn XP. Click to choose.': '选择一只伙伴来获得经验。点击选择。',
	'Catch a Pokémon first. Click to open the Pokedex.': '先捕获一只宝可梦。点击打开图鉴。',
	'{name} · Lv {level} · {xp} / {needed} XP{evo}. Click to open the Pokedex, right-click for more.': '{name} · Lv {level} · {xp}/{needed} 经验{evo}。点击打开图鉴，右键查看更多。',
	'Evolve now: {name}': '立即进化：{name}',

	// Notices and menus (src/main.ts)
	'Sheiko Pokedex: TaskNotes is not installed and enabled, so no tasks are watched.': 'Sheiko Pokedex：未安装或未启用 TaskNotes，因此不会监视任务。',
	'Sheiko Pokedex: Gen {gen} unlocked!{detail}': 'Sheiko Pokedex：第 {gen} 世代已解锁！{detail}',
	' Pokémon #{first}–{last} can now be caught, and new evolutions and items are open.': ' 现在可以捕获 #{first}–{last} 的宝可梦，新的进化和道具也已开放。',
	'Sheiko Pokedex: the default daily catch limit is now {now}; yours is {yours}. Choose Move to {now} or Keep {old} in Settings → Sheiko Pokedex.': 'Sheiko Pokedex：默认每日捕获上限现在是 {now}；你的是 {yours}。请在“设置 → Sheiko Pokedex”中选择“改为 {now}”或“保持 {old}”。',
	'Sheiko Pokedex needs Sheiko Task Lifecycle ({id}) enabled. Closes won\'t earn Pokémon until it is.': 'Sheiko Pokedex 需要启用 Sheiko Task Lifecycle（{id}）。启用前，关闭任务不会获得宝可梦。',
	'Sheiko Pokedex: no catch, "{name}" was closed as {reason}.': 'Sheiko Pokedex：未捕获，“{name}”以 {reason} 状态关闭。',
	'Sheiko Pokedex: today\'s limit of {cap} catches is reached. No catch progress from "{name}"{xp}{items}': 'Sheiko Pokedex：今日的 {cap} 次捕获上限已达。本次关闭“{name}”不会推进捕获进度{xp}{items}',
	' (bulk close: half credit)': '（批量关闭：计半次）',
	'Sheiko Pokedex: close {closes} toward your next catch{bulk}{xp}{items}': 'Sheiko Pokedex：已计入 {closes} 次关闭，距离下次捕获更近了{bulk}{xp}{items}',
	'You caught {name}! ({tier}){xp}{stone}{items}': '你捕获了{name}！（{tier}）{xp}{stone}{items}',
	'Sheiko Pokedex: that part of the Starter pack is already used.': 'Sheiko Pokedex：新手礼包的这项内容已经使用过了。',
	'Sheiko Pokedex: choose a partner first. Nothing was used.': 'Sheiko Pokedex：请先选择伙伴。未使用任何内容。',
	'Sheiko Pokedex: your partner is already at the top level, so the XP would be lost. Nothing was used.': 'Sheiko Pokedex：你的伙伴已满级，经验会浪费掉。未使用任何内容。',
	'Sheiko Pokedex: you already have that Pokémon. Nothing was used.': 'Sheiko Pokedex：你已经拥有那只宝可梦了。未使用任何内容。',
	'Sheiko Pokedex: unknown Pokémon. Nothing was used.': 'Sheiko Pokedex：未知的宝可梦。未使用任何内容。',
	'Starter pack: one of each stone': '新手礼包：每种进化石各一个',
	'Starter pack: choose a Pokémon': '新手礼包：选择一只宝可梦',
	'Starter pack: give partner {xp} XP': '新手礼包：给予伙伴 {xp} 点经验',
	'Starter pack: add {name}?': '新手礼包：添加 {name}？',
	'Starter pack: {xp} XP for {name}?': '新手礼包：给予 {name} {xp} 点经验？',
	'Adds a Fire, Water, Thunder, Leaf, Moon and Trade Stone. This can only be used once. Use it now?': '将获得火之石、水之石、雷之石、叶之石、月之石和通信石各一个。只能使用一次。现在使用吗？',
	'Sheiko Pokedex: Starter pack used. You got one of each stone.': 'Sheiko Pokedex：新手礼包已使用。你获得了每种进化石各一个。',
	'Sheiko Pokedex: you have every Pokémon already. Nothing was used.': 'Sheiko Pokedex：你已经拥有全部宝可梦了。未使用任何内容。',
	'Starter pack: choose a Pokémon you have not caught': '新手礼包：选择一只尚未捕获的宝可梦',
	'{name} joins your Pokedex at Lv {level}. This can only be used once. Use it now?': '{name} 将以 Lv {level} 加入你的图鉴。只能使用一次。现在使用吗？',
	'Sheiko Pokedex: Starter pack used. {name} joined your Pokedex.': 'Sheiko Pokedex：新手礼包已使用。{name} 加入了你的图鉴。',
	'Sheiko Pokedex: Starter pack{xp} {rest} of {total} left.': 'Sheiko Pokedex：新手礼包{xp}，还剩 {rest}/{total} 次。',
	'Sheiko Pokedex: catch a Pokémon first, then choose it as your partner.': 'Sheiko Pokedex：请先捕获一只宝可梦，再把它设为伙伴。',
	'Sheiko Pokedex: no {item} left.': 'Sheiko Pokedex：没有剩余的{item}了。',

	// Sprites (src/main.ts, src/sprites.ts)
	'Sheiko Pokedex: sprites not downloaded. {error} Placeholder badges stay.': 'Sheiko Pokedex：像素图未能下载。{error} 将继续使用占位徽标。',
	'Saved but could not be loaded. See the developer console.': '已保存但无法加载，请查看开发者控制台。',
	'Sheiko Pokedex: {bucket} sprites ready ({count} downloaded).': 'Sheiko Pokedex：{bucket}像素图已就绪（下载了 {count} 张）。',
	'Sheiko Pokedex: sprites saved but could not be loaded. See the console.': 'Sheiko Pokedex：像素图已保存但无法加载，请查看控制台。',
	'Could not save the sprites: {error}': '无法保存像素图：{error}',
	'Sheiko Pokedex: sprites not downloaded. Placeholder badges stay.': 'Sheiko Pokedex：像素图未能下载。将继续使用占位徽标。',
	'Sheiko Pokedex: sprites removed. Placeholder badges are back.': 'Sheiko Pokedex：像素图已移除，占位徽标已恢复。',
	'Gen 1': '第 1 世代',
	'Gens 2–4': '第 2–4 世代',
	'Gens 5–6': '第 5–6 世代',
	'not a PNG': '不是 PNG 文件',
	'{bytes} bytes is over the {limit} limit': '{bytes} 字节，超过 {limit} 字节上限',
	'{w}×{h}, expected {size}×{size}': '{w}×{h}，应为 {size}×{size}',
	'Download stopped.': '下载已停止。',
	'Couldn\'t reach the sprite source (#{dex}): {error}': '无法连接到像素图来源（#{dex}）：{error}',
	'Sprite #{dex} failed the checks: {problem}.': '第 #{dex} 号像素图未通过检查：{problem}。',
	'Optional pixel sprites for every Pokémon, in place of the coloured badges. Nothing is downloaded unless you press a Download button below.': '为每只宝可梦提供可选的像素图，用来替代彩色徽标。除非点击下方的下载按钮，否则不会下载任何内容。',
	'What you get': '你将获得',
	'Pixel sprites for each Pokémon, downloaded in groups ({buckets}): {size}×{size} PNG files of about 1 KB each. Unseen Pokémon show as black silhouettes; locked ones show a lock.': '每只宝可梦的像素图，按批次下载（{buckets}）：每张约 1 KB 的 {size}×{size} PNG 文件。未发现的宝可梦显示为黑色剪影，未解锁的显示锁。',
	'Where they come from': '来源',
	'PokeAPI\'s sprite repository on GitHub (github.com/PokeAPI/sprites). Each download makes one request per sprite you don\'t have yet to raw.githubusercontent.com, one at a time with a short pause (Gen 1 takes about 30 seconds). The plugin makes no other network requests.': '来自 GitHub 上的 PokeAPI 像素图仓库（github.com/PokeAPI/sprites）。每次下载会为每个尚无的像素图向 raw.githubusercontent.com 发起一次请求，逐个进行并短暂停顿（第 1 世代约需 30 秒）。插件不会发起其他网络请求。',
	'Checks': '校验',
	'Each image must be a PNG, {size}×{size} and under {kb} KB. A group is downloaded and checked in full before anything is saved. If the source cannot be reached or any image fails a check, nothing is saved and the badges stay. Saved sprites are checked again each time Obsidian starts.': '每个图片必须是 {size}×{size} 且小于 {kb} KB 的 PNG。一批图片会完整下载并校验后才会保存。如果来源无法访问或任一图片未通过校验，则不会保存任何内容，并继续使用徽标。每次启动 Obsidian 时会重新校验已保存的像素图。',
	'Where they are saved': '保存位置',
	'{dir}, as 001.png to {last}. The folder has its own .gitignore, so a vault kept in git won\'t commit them.': '{dir}，文件名从 001.png 到 {last}。该文件夹有自己的 .gitignore，因此用 git 管理的仓库不会提交它们。',
	'Who owns them': '版权归属',
	'The artwork belongs to Nintendo / Game Freak. It is not part of this plugin or its licence. Keep it for your own use: do not commit, share or redistribute it.': '美术素材归 Nintendo / Game Freak 所有，不属于本插件及其许可。仅供你个人使用：请勿提交、分享或再分发。',

	// Pokedex view (src/ui/pokedex-view.ts)
	'Search caught by name, or #number': '按名称搜索已捕获的宝可梦，或输入 #编号',
	'Search caught Pokémon by name, or any Pokémon by number': '按名称搜索已捕获的宝可梦，或按编号搜索任意宝可梦',
	'Sort: Pokedex number': '排序：图鉴编号',
	'Sort: name': '排序：名称',
	'Sort: level (highest)': '排序：等级（最高优先）',
	'Sort: catches (most)': '排序：捕获次数（最多优先）',
	'Sort: date added (newest)': '排序：加入日期（最新优先）',
	'Sort: date added (oldest)': '排序：加入日期（最早优先）',
	'Clear search, filters and sort': '清除搜索、筛选和排序',
	'{count} shown': '显示 {count} 张',
	"You haven't caught any Pokémon yet.": '你还没有捕获任何宝可梦。',
	'Show all Pokémon': '显示全部宝可梦',
	'No Pokémon match these filters.': '没有符合当前筛选条件的宝可梦。',
	'Clear filters': '清除筛选',
	'Species caught': '已捕获种类',
	'Total catches': '捕获总数',
	'Catches today': '今日捕获',
	'Closes today': '今日关闭任务',
	'Toward next catch': '距离下次捕获',
	'Unlock Gen {gen}': '解锁第 {gen} 世代',
	'Catch {catches} Pokémon ({c}/{catches}) and level one up by {levels} ({l}/{levels}), or evolve any Pokémon.': '捕获 {catches} 只宝可梦（{c}/{catches}）并将任意一只提升 {levels} 级（{l}/{levels}），或让任意宝可梦进化。',
	'{name}, level {lv}, {tier}. Click for details.': '{name}，等级 {lv}，{tier}。点击查看详情。',
	'No partner yet. Choose one to start earning XP from your closes.': '还没有伙伴。选择一只伙伴，开始通过关闭任务获得经验。',
	'Catch your first Pokémon, then choose it as your partner to earn XP.': '先捕获第一只宝可梦，再把它设为伙伴来获得经验。',
	'Your partner': '你的伙伴',
	'Next move: {name} at Lv {level}': '下一个招式：{name}（{level} 级）',
	'All moves learned': '已学会全部招式',
	Details: '详情',
	'Change partner': '更换伙伴',

	// Detail modal (src/ui/detail-modal.ts)
	'Moves · next: {name} at Lv {level}': '招式 · 下一个：{name}（{level} 级）',
	'Moves · all learned': '招式 · 已全部学会',
	Start: '初始',
	'Knows this move': '已学会此招式',
	'Learned earlier, replaced by a newer move': '之前学会，已被新招式替换',
	'Next move': '下一个招式',
	'Learned later': '之后才会学会',
	'Caught {count}× · first on {date}{partner}': '已捕获 {count} 次 · 首次于 {date}{partner}',
	'No {item} yet': '还没有{item}',
	Partner: '伙伴',
	'Make partner': '设为伙伴',

	// Reward modal (src/ui/reward-modal.ts)
	'Closed: {task}': '已关闭：{task}',
	'Your partner, {name}': '你的伙伴，{name}',
	'You caught {name}!': '你捕获了{name}！',
	'{closes} closes, average {avg}': '{closes} 次关闭，平均 {avg}',
	'daily boost +{boost}': '每日加成 +{boost}',
	'score {score}/8': '得分 {score}/8',
	'Already caught: you now have {count}. Bonus XP for your partner.': '已经捕获过：你现在拥有 {count} 只。伙伴获得额外经验。',
	'Already caught: you now have {count}.': '已经捕获过：你现在拥有 {count} 只。',
	' · grew to Lv {level}!': ' · 升到了 {level} 级！',
	'{name} +{gain} XP{up}{learned}': '{name} 获得 {gain} 点经验{up}{learned}',
	'You found a {item}!': '你找到了{item}！',
	'Choose a partner in the Pokedex to earn XP from your closes.': '在图鉴中选择伙伴，即可通过关闭任务获得经验。',
	'Nice': '太棒了',

	// Evolve modal (src/ui/evolve-modal.ts)
	'Use a {item} on {name}?': '对{name}使用{item}？',
	'What? {name} is evolving!': '什么？{name}正在进化！',
	'The {kind} is used up. Both forms stay in your Pokedex.': '{kind}会被消耗。两种形态都会保留在你的图鉴中。',
	'Cancel to stay as you are. You will be asked again at the next level. Both forms stay in your Pokedex.': '取消则保持原样，下一次升级时会再次询问。两种形态都会保留在你的图鉴中。',
	Evolve: '进化',

	// Partner / species pickers (src/ui/partner-suggest.ts)
	'Choose a partner from your caught Pokémon': '从已捕获的宝可梦中选一只伙伴',
	' (partner)': '（伙伴）',

	// Settings tab (src/main.ts)
	'Language': '语言',
	'Interface, Pokémon names and moves. Automatic follows Obsidian\'s language.': '界面、宝可梦名称与招式。自动模式跟随 Obsidian 的语言。',
	'Automatic (follow Obsidian)': '自动（跟随 Obsidian 语言）',
	'Sheiko Task Lifecycle is enabled': '已启用 Sheiko Task Lifecycle',
	'Sheiko Task Lifecycle is not enabled': '未启用 Sheiko Task Lifecycle',
	'Task closes earn Pokémon.': '关闭任务即可获得宝可梦。',
	'Closes will not earn Pokémon until it is.': '启用前，关闭任务不会获得宝可梦。',
	'Daily catch limit': '每日捕获上限',
	'Catches per day. Once reached, further closes that day give your partner XP but no catch progress, and never count toward a catch later.': '每天可捕获的数量。达到上限后，当天再关闭任务只会让伙伴获得经验，不会推进捕获进度，也不会累计到之后的捕获。',
	'Enter a whole number, 0 or more.': '请输入 0 或更大的整数。',
	'Show reward window': '显示奖励窗口',
	'Off: a short notice instead of a window.': '关闭：只显示简短通知，不弹出窗口。',
	'Bulk closes': '批量关闭',
	'Closes beyond this many within the window below count as half a close toward your next catch and the daily boost. This does not change XP.': '在下方时间窗口内，超过此次数的关闭会按半次计入下次捕获进度和每日加成。不影响经验值。',
	'Enter a whole number, 1 or more.': '请输入 1 或更大的整数。',
	'Bulk window (minutes)': '批量窗口（分钟）',
	'How far back closes are counted for the bulk rule.': '计算批量关闭规则时回溯的分钟数。',
	'Enter a number greater than 0.': '请输入大于 0 的数字。',
	'Calm evolution scene': '平缓进化动画',
	'Replaces the fast flicker of the evolution scene with a slow fade. Turned on automatically when your system asks for reduced motion.': '用缓慢淡入淡出替代进化动画中快速的闪烁。当系统要求减少动态效果时会自动开启。',
	'Partner animation': '伙伴动画',
	'Hovering or tabbing to your partner\'s card in the Pokedex plays a short animation. Full adds movement and an effect for its type (flames for Fire, a splash for Water). Calm is a soft glow in its type colour. Calm is used instead of Full when your system asks for reduced motion.': '鼠标悬停或将焦点移到图鉴中的伙伴卡片时，会播放一小段动画。“完整”会加入位移和属性特效（火属性为火焰、水属性为水花）。“柔和”是伙伴属性颜色的柔和光辉。当系统要求减少动态效果时，会用“柔和”代替“完整”。',
	'Status bar partner': '状态栏伙伴',
	'Your partner as a small picture next to its name in the status bar. Animated: it hops when a closed task counts toward a catch, and hops higher with a few small dots when you catch a Pokémon (after you close the reward window). Still: shown without moving. Hidden: name and level only. Also sets your partner in the reward window: it hops there when Animated, stays still when Still, and isn\'t shown when Hidden. Still is used instead of Animated when your system asks for reduced motion.': '在状态栏中把伙伴显示为名字旁边的小图标。“动画”：关闭任务计入捕获进度时会跳一下，捕获宝可梦时会跳得更高并带几个小点（在你关闭奖励窗口后）。“静止”：显示但不移动。“隐藏”：只显示名字和等级。它也决定奖励窗口中的伙伴：动画时跳一下，静止时不动，隐藏时不显示。当系统要求减少动态效果时，会用“静止”代替“动画”。',
	'Context to type': '上下文映射',
	'One per line, "context: type, type". A task\'s contexts narrow which types can appear. Unknown contexts allow any type.': '每行一条，格式为“上下文: 属性, 属性”。任务的上下文会缩小可能出现的属性范围。未知上下文允许任意属性。',
	'New default: {next} catches a day': '新默认值：每天捕获 {next} 次',
	'Since 1.4.0 the default daily catch limit is {next}. Yours is still {old}. Choose one; you can change it again below at any time.': '从 1.4.0 起，默认每日捕获上限为 {next}。你的设置仍是 {old}。请选择其一；之后随时可以在下方再次修改。',
	'Move to {next}': '改为 {next}',
	'Keep {old}': '保持 {old}',
	'Starter pack': '新手礼包',
	'Once per install': '每个安装仅一次',
	'A one-time boost to get you started. Each part can be used once, ever, for this install, and nothing refills it. You\'re asked to confirm before anything is used. Left: {left}.': '帮助你起步的一次性奖励。每个部分在此安装中只能使用一次，且不会补充。使用前会先请你确认。剩余：{left}。',
	'One of each stone': '每种进化石各一个',
	'A Fire, Water, Thunder, Leaf, Moon and Trade Stone.': '火之石、水之石、雷之石、叶之石、月之石和通信石各一个。',
	'Used.': '已使用。',
	'Use': '使用',
	'Used': '已使用',
	'Choose a Pokémon': '选择宝可梦',
	'Any Pokémon you haven\'t caught yet, legendaries included. It joins at Lv {level}.': '任意一只你尚未捕获的宝可梦（包括传说的宝可梦）。它会以 Lv {level} 加入。',
	'Choose': '选择',
	'{xp} XP for your partner': '伙伴获得 {xp} 点经验',
	'{left} of {total} left. Goes to whoever is your partner when you use it.': '还剩 {left}/{total} 次。使用时给予当时的伙伴。',
	'All used.': '已全部使用。',
	'Give XP': '给予经验',
	'Sprites': '像素图',
	'Optional sprites': '可选像素图',
	'{bucket}: all {total} sprites': '{bucket}：全部 {total} 张像素图',
	'{bucket}: {have} of {total} sprites': '{bucket}：{have}/{total} 张像素图',
	'Downloaded.': '已下载。',
	'Downloads the {missing} you don\'t have. Keep this window open until it finishes.': '下载你尚未拥有的 {missing} 张。下载完成前请保持此窗口打开。',
	'Downloading…': '下载中…',
	'Download {bucket}': '下载{bucket}',
	'Downloading {done}/{total}…': '下载中 {done}/{total}…',
	'Downloaded: {count} sprites': '已下载：{count} 张像素图',
	'Not downloaded: showing placeholder badges': '未下载：正在显示占位徽标',
	'Remove deletes the sprites folder and brings the badges back. You can download again at any time.': '移除会删除像素图文件夹并恢复徽标。你随时可以重新下载。',
	'Last download failed, nothing was saved: {error}': '上次下载失败，未保存任何内容：{error}',
	'Nothing is downloaded until you press a Download button above.': '在你点击上方下载按钮之前，不会下载任何内容。',
	'Remove sprites': '移除像素图',

};
