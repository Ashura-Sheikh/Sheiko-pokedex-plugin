// Unlimited test commands: development builds only (Sheikh, 2026-10-13, 0.9.0).
// main.ts calls registerTestCommands only inside `if (__SHEIKO_DEV__)`. esbuild sets that to false for
// `npm run build` (which releases use), drops the branch, and with it this whole module, so release
// main.js files don't contain these commands. A test builds the production bundle and checks.
// Real users get the one-time Starter pack instead.

import { App, Command, Notice } from 'obsidian';
import { PokedexData, XpGain, testAddPokemon, testGiveEachStone, testGivePartnerXp } from './store';
import { speciesByDex } from './progression';
import { currentLanguage, speciesName } from './i18n';
import { SpeciesSuggestModal } from './ui/partner-suggest';

// Development-only strings live here (not in src/i18n.ts), so release bundles tree-shake them away.
const DEV_ZH: Readonly<Record<string, string>> = {
	'Test tools (development build)': '测试工具（开发版）',
	'Adds unlimited commands to give your partner 500 XP, give one of each stone, and add any Pokémon, so evolution can be tried quickly. Only in development builds; releases do not include them.':
		'添加不限次数的命令：给予伙伴 500 点经验、给予每种进化石各一个、添加任意宝可梦，方便快速测试进化。仅在开发版中提供，正式版不包含。',
	'Test: give partner 500 XP': '测试：给予伙伴 500 点经验',
	'Sheiko Pokedex test: choose a partner first.': 'Sheiko Pokedex 测试：请先选择伙伴。',
	'Sheiko Pokedex test{xp}': 'Sheiko Pokedex 测试{xp}',
	'Test: give one of each stone': '测试：给予每种进化石各一个',
	'Sheiko Pokedex test: added one of each stone.': 'Sheiko Pokedex 测试：已添加每种进化石各一个。',
	'Test: add a Pokémon to the Pokedex': '测试：向图鉴添加一只宝可梦',
	'Test: add which Pokémon?': '测试：要添加哪只宝可梦？',
	'Sheiko Pokedex test: added {name}.': 'Sheiko Pokedex 测试：已添加{name}。',
};

/** Translates a development-only string into the current interface language. */
function dt(template: string, vars?: Record<string, string | number>): string {
	let out = currentLanguage() === 'zh' ? (DEV_ZH[template] ?? template) : template;
	if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
	return out;
}

/** Title and description of the development-only "Test tools" setting. */
export function devToolsSettingText(): { name: string; desc: string } {
	return {
		name: dt('Test tools (development build)'),
		desc: dt(
			'Adds unlimited commands to give your partner 500 XP, give one of each stone, and add any Pokémon, so evolution can be tried quickly. Only in development builds; releases do not include them.',
		),
	};
}

export interface DevToolsHost {
	app: App;
	addCommand(command: Command): Command;
	getData(): PokedexData;
	enqueue(fn: () => Promise<void>): Promise<void>;
	commit(next: PokedexData): Promise<void>;
	xpText(xp: XpGain | null): string;
	maybeAskToEvolve(xp: XpGain | null): void;
}

/** Test commands, shown only while Settings → Test tools (development builds only) is on. */
export function registerTestCommands(host: DevToolsHost): void {
	const on = () => host.getData().settings.testTools;
	host.addCommand({
		id: 'test-give-xp',
		name: dt('Test: give partner 500 XP'),
		checkCallback: (checking) => {
			if (!on()) return false;
			if (!checking) {
				void host.enqueue(async () => {
					const { data, xp } = testGivePartnerXp(host.getData(), 500);
					if (!xp) {
						new Notice(dt('Sheiko Pokedex test: choose a partner first.'));
						return;
					}
					await host.commit(data);
					new Notice(dt('Sheiko Pokedex test{xp}', { xp: host.xpText(xp) }));
					host.maybeAskToEvolve(xp);
				});
			}
			return true;
		},
	});
	host.addCommand({
		id: 'test-give-stones',
		name: dt('Test: give one of each stone'),
		checkCallback: (checking) => {
			if (!on()) return false;
			if (!checking) {
				void host.enqueue(async () => {
					await host.commit(testGiveEachStone(host.getData()));
					new Notice(dt('Sheiko Pokedex test: added one of each stone.'));
				});
			}
			return true;
		},
	});
	host.addCommand({
		id: 'test-add-pokemon',
		name: dt('Test: add a Pokémon to the Pokedex'),
		checkCallback: (checking) => {
			if (!on()) return false;
			if (!checking) {
				new SpeciesSuggestModal(host.app, dt('Test: add which Pokémon?'), null, (dex) =>
					void host.enqueue(async () => {
						await host.commit(testAddPokemon(host.getData(), dex, new Date()));
						const sp = speciesByDex(dex);
						new Notice(dt('Sheiko Pokedex test: added {name}.', { name: sp ? speciesName(sp) : String(dex) }));
					}),
				).open();
			}
			return true;
		},
	});
}
