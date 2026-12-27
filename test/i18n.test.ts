// Chinese support: language resolution, localized strings and complete name coverage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	LANGUAGES,
	currentLanguage,
	joinNames,
	moveName,
	parseLanguage,
	resolveLanguage,
	setLanguage,
	speciesName,
	stoneLabel,
	t,
	tierLabel,
	tradeItemLabel,
	typeName,
} from '../src/i18n';
import { SPECIES_ZH } from '../src/data/zh-names';
import { ALL_SPECIES, speciesUpTo } from '../src/gens';
import { evolutionHint, learnedText, newMon, noStones, noTradeItems, useLabel } from '../src/progression';
import { DEFAULT_SETTINGS, freshData, normalizeData, starterSummary, starterXpConfirmText } from '../src/store';
import { SPRITES_INTRO, spriteInfo, spritesIntro } from '../src/sprites';
import { evolutionText } from '../src/evolution-anim';
import { STONE_KINDS, TRADE_ITEM_KINDS } from '../src/species';

const GEN1 = speciesUpTo(1);

test('language setting: Automatic follows Obsidian; explicit choices always win', () => {
	assert.deepEqual([...LANGUAGES], ['auto', 'en', 'zh']);
	assert.equal(parseLanguage('zh'), 'zh');
	assert.equal(parseLanguage('en'), 'en');
	assert.equal(parseLanguage('auto'), 'auto');
	for (const bad of [undefined, null, '', 'fr', 'ZH', 1, true]) assert.equal(parseLanguage(bad), 'auto', String(bad));
	// The test mock reports Obsidian's language as English, so Automatic resolves to English.
	assert.equal(resolveLanguage('auto'), 'en');
	assert.equal(resolveLanguage('en'), 'en');
	assert.equal(resolveLanguage('zh'), 'zh');
	setLanguage('zh');
	assert.equal(currentLanguage(), 'zh');
	setLanguage('en');
	assert.equal(currentLanguage(), 'en');
	setLanguage('auto');
	assert.equal(currentLanguage(), 'en', 'mock Obsidian is English');
});

test('saved data: language defaults to Automatic and keeps a saved choice', () => {
	assert.equal(DEFAULT_SETTINGS.language, 'auto');
	const fresh = freshData(new Date());
	assert.equal(fresh.settings.language, 'auto');
	const fromOld = normalizeData({ version: 3, settings: { dailyCap: 5 }, capUpgrade: 'done' }, new Date());
	assert.equal(fromOld.settings.language, 'auto', 'data from before this feature');
	const zh = normalizeData({ version: 3, settings: { language: 'zh' }, capUpgrade: 'done' }, new Date());
	assert.equal(zh.settings.language, 'zh');
	const bad = normalizeData({ version: 3, settings: { language: 'fr' }, capUpgrade: 'done' }, new Date());
	assert.equal(bad.settings.language, 'auto', 'unknown language falls back to Automatic');
});

test('names: all 1025 species, all bundled moves and all 18 types have Chinese names', () => {
	assert.equal(SPECIES_ZH.length, 1025);
	for (let i = 0; i < SPECIES_ZH.length; i++) assert.ok((SPECIES_ZH[i] ?? '').length > 0, `species #${i + 1}`);
	setLanguage('zh');
	assert.equal(speciesName(ALL_SPECIES[0]!), '妙蛙种子');
	assert.equal(speciesName(ALL_SPECIES[24]!), '皮卡丘');
	assert.equal(speciesName(ALL_SPECIES[150]!), '梦幻');
	assert.equal(speciesName(ALL_SPECIES[250]!), '时拉比');
	for (const s of ALL_SPECIES) {
		const zh = speciesName(s);
		assert.ok(zh.length > 0 && /[\u4e00-\u9fff]/.test(zh), `no Chinese name for #${s.dex} ${s.name}`);
		for (const type of s.types) assert.ok(/[\u4e00-\u9fff]/.test(typeName(type)), `type ${type}`);
		assert.ok(/[\u4e00-\u9fff]/.test(tierLabel(s.tier)), `tier ${s.tier}`);
		for (const m of s.moves) {
			const name = moveName(m);
			assert.ok(name.length > 0 && /[\u4e00-\u9fff]/.test(name), `move ${m.name} of #${s.dex} has no Chinese name`);
		}
	}
	// "Vise Grip" is the bundled data's spelling of PokeAPI's Vice Grip.
	const move = GEN1.find((s) => s.dex === 98)?.moves.find((m) => m.name === 'Vise Grip');
	assert.ok(move, 'Vise Grip in the data');
	assert.equal(moveName(move!), '夹住');
	for (const kind of STONE_KINDS) assert.ok(/[\u4e00-\u9fff]/.test(stoneLabel(kind)), `stone ${kind}`);
	for (const kind of TRADE_ITEM_KINDS) assert.ok(/[\u4e00-\u9fff]/.test(tradeItemLabel(kind)), `item ${kind}`);
});

test('English mode keeps the English names and labels unchanged', () => {
	setLanguage('en');
	assert.equal(speciesName(GEN1[0]!), 'Bulbasaur');
	assert.equal(typeName('fire'), 'Fire');
	assert.equal(tierLabel('legendary'), 'Legendary');
	assert.equal(stoneLabel('thunder'), 'Thunder Stone');
	assert.equal(tradeItemLabel('metal-coat'), 'Metal Coat');
	assert.equal(t('Cancel'), 'Cancel');
});

test('Chinese strings: placeholders fill, names localize inside sentences', () => {
	setLanguage('zh');
	assert.equal(t('Cancel'), '取消');
	assert.equal(t('Open Pokedex'), '打开图鉴');
	assert.equal(t('You caught {name}!', { name: '皮卡丘' }), '你捕获了皮卡丘！');
	assert.equal(t('{count} shown', { count: 3 }), '显示 3 张');
	assert.equal(t('unknown key stays as is'), 'unknown key stays as is', 'missing translations fall back to English');
	assert.equal(joinNames(['妙蛙种子', '小火龙', '杰尼龟']), '妙蛙种子、小火龙、杰尼龟');
	assert.equal(joinNames(['妙蛙种子', '小火龙', '杰尼龟'], true), '妙蛙种子、小火龙和杰尼龟');
	setLanguage('en');
	assert.equal(joinNames(['Bulbasaur', 'Charmander', 'Squirtle'], true), 'Bulbasaur, Charmander and Squirtle');
	setLanguage('zh');
});

test('Chinese progression text: evolution hints and learned moves', () => {
	setLanguage('zh');
	const stones = { ...noStones(), thunder: 1 };
	assert.equal(evolutionHint(4, { level: 12, xp: 0 }, stones, noTradeItems(), GEN1), '将在 16 级进化成火恐龙');
	assert.equal(evolutionHint(4, { level: 18, xp: 0 }, stones, noTradeItems(), GEN1), '可以进化成火恐龙');
	assert.equal(evolutionHint(25, newMon(), stones, noTradeItems(), GEN1), '雷之石 → 雷丘（持有 1）');
	assert.equal(evolutionHint(6, newMon(), stones, noTradeItems(), GEN1), '已完全进化');
	assert.equal(useLabel({ stone: 'sun' }), '日之石');
	assert.equal(useLabel({ item: 'kings-rock' }), '王者之证');
	// Charmander learns Ember at Lv 9 and Leer + Rage by Lv 22 in Red/Blue.
	assert.equal(learnedText({ dex: 4, fromLevel: 8, toLevel: 9 }), '学会了火花！');
	assert.equal(learnedText({ dex: 4, fromLevel: 8, toLevel: 22 }), '学会了火花、瞪眼和愤怒！');
	// The same calls stay English when English is selected.
	setLanguage('en');
	assert.equal(learnedText({ dex: 4, fromLevel: 8, toLevel: 9 }), ' Learned Ember!');
	assert.equal(learnedText({ dex: 4, fromLevel: 8, toLevel: 22 }), ' Learned Ember, Leer and Rage!');
	assert.equal(evolutionHint(4, { level: 18, xp: 0 }, stones, noTradeItems(), GEN1), 'Ready to evolve into Charmeleon');
});

test('Chinese evolution scene text, starter pack text and sprite info', () => {
	setLanguage('zh');
	assert.equal(evolutionText.start('妙蛙种子'), '什么？妙蛙种子\n正在进化！');
	assert.equal(evolutionText.done('妙蛙种子', '妙蛙草'), '妙蛙种子 进化成了\n妙蛙草！');
	assert.equal(evolutionText.stopped('妙蛙种子'), '咦？妙蛙种子\n停止进化了！');
	assert.equal(starterSummary(freshData(new Date()).starter), '进化石 · 1 只宝可梦 · 经验 3/3');
	assert.equal(starterXpConfirmText(3), '将使用剩余 3 个中的 1 个。每个只能使用一次。现在使用吗？');
	assert.equal(starterXpConfirmText(1), '这是最后一个了。每个只能使用一次。现在使用吗？');
	const intro = spritesIntro();
	assert.match(intro, /可选的|像素图/);
	assert.ok(intro !== SPRITES_INTRO, 'Chinese intro differs from English');
	const rows = spriteInfo('.obsidian/plugins/sheiko-pokedex/sprites');
	assert.deepEqual(
		rows.map((r) => r.name),
		['你将获得', '来源', '校验', '保存位置', '版权归属'],
	);
	const text = rows.map((r) => `${r.name}: ${r.desc}`).join('\n');
	for (const must of ['github.com/PokeAPI/sprites', 'raw.githubusercontent.com', '96×96', '64 KB', '.gitignore', 'Nintendo / Game Freak']) {
		assert.ok(text.includes(must), `Chinese sprite info should keep the literal: ${must}`);
	}
	setLanguage('en');
	assert.equal(starterSummary(freshData(new Date()).starter), 'stones · 1 Pokémon · XP 3 of 3');
	assert.deepEqual(
		spriteInfo('x').map((r) => r.name),
		['What you get', 'Where they come from', 'Checks', 'Where they are saved', 'Who owns them'],
	);
});
