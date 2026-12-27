import { Menu, Notice, Plugin, PluginSettingTab, SettingDefinitionItem, SettingGroupItem, TFile, App, normalizePath, requestUrl } from 'obsidian';
import { parseContextTypes } from './rarity';
import {
	CloseInput,
	Decision,
	PokedexData,
	XpGain,
	declineEvolution,
	decide,
	evolve,
	formatCount,
	normalizeData,
	STARTER_XP,
	STARTER_XP_USES,
	StarterRefusal,
	StarterResult,
	DEFAULT_SETTINGS,
	OLD_DEFAULT_DAILY_CAP,
	applyUnlock,
	chooseDailyCap,
	claimStarterPokemon,
	markAnnounced,
	unlockToAnnounce,
	claimStarterStones,
	renamePath,
	setPartner,
	starterChoices,
	starterSummary,
	starterXpConfirmText,
	useStarterXp,
} from './store';
import { devToolsSettingText, registerTestCommands } from './dev-tools';
import { ALL_SPECIES, GEN_RANGES, speciesUpTo } from './gens';
import { parseAnimMode } from './partner-anim';
import {
	StatusMove,
	effectiveStatusMode,
	moveFor,
	parseStatusBarMode,
	rewardPartnerView,
	whenToPlay,
} from './statusbar-anim';
import { StatusBarPartner } from './ui/statusbar-anim-ui';
import { ConfirmModal } from './ui/confirm-modal';
import {
	EvolveUse,
	START_LEVEL,
	useLabel,
	learnedText,
	levelEvolutionAvailable,
	readyLevelEvolution,
	speciesByDex,
	xpToNext,
} from './progression';
import {
	joinNames,
	parseLanguage,
	resolveLanguage,
	setLanguage,
	speciesName,
	stoneLabel,
	t,
	tierLabel,
	tradeItemLabel,
} from './i18n';
import { Species, TradeItemKind } from './species';
import { SHEIKO_ID, Watcher, sheikoEnabled } from './watcher';
import { RewardInfo, RewardModal, RewardPartner } from './ui/reward-modal';
import { PokedexView, VIEW_TYPE_POKEDEX } from './ui/pokedex-view';
import { EvolveModal } from './ui/evolve-modal';
import { EvolutionSceneModal } from './ui/evolution-scene-modal';
import { DetailModal } from './ui/detail-modal';
import { PartnerSuggestModal, SpeciesSuggestModal } from './ui/partner-suggest';
import { setSprites, spriteFor } from './ui/art';
import {
	SpriteBucket,
	bucketDexes,
	checkSprite,
	downloadSprites,
	missingDexes,
	releasedBuckets,
	saveSpritesAtomically,
	spriteFileName,
	spriteInfo,
	spritesIntro,
} from './sprites';

export default class SheikoPokedexPlugin extends Plugin {
	data!: PokedexData;
	private watcher!: Watcher;
	/** Serialises every change to `data` so two quick events can't both read stale data. */
	private queue: Promise<void> = Promise.resolve();
	/** Windows waiting to open, one at a time, while no other window is open. */
	private pendingWindows: (() => void)[] = [];
	private windowTimer: number | null = null;
	private warnedNoSheiko = false;
	private statusBar: HTMLElement | null = null;
	/** Mini partner in the status bar (2.1.0, #53). */
	private statusPartner: StatusBarPartner | null = null;
	/** blob: URLs for the downloaded sprites; revoked when replaced or on unload. */
	private spriteUrls: string[] = [];
	/** True while "Download sprites" runs. */
	spriteDownloadRunning = false;
	/** Why the last download failed (shown in settings), or null. Not saved. */
	lastSpriteError: string | null = null;
	private unloading = false;
	private settingTab: PokedexSettingTab | null = null;

	async onload(): Promise<void> {
		this.data = normalizeData(await this.loadData(), new Date());
		setLanguage(this.data.settings.language);
		await this.saveData(this.data);

		this.registerView(
			VIEW_TYPE_POKEDEX,
			(leaf) =>
				new PokedexView(leaf, {
					getData: () => this.data,
					openDetail: (dex) => this.openDetail(dex),
					choosePartner: () => this.choosePartner(),
				}),
		);
		this.addRibbonIcon('circle-dot', t('Open Pokedex'), () => void this.openPokedex());
		this.addCommand({ id: 'open', name: t('Open Pokedex'), callback: () => void this.openPokedex() });
		this.addCommand({ id: 'choose-partner', name: t('Choose partner'), callback: () => this.choosePartner() });
		this.addStarterCommands();
		if (__SHEIKO_DEV__) {
			// Development builds only; esbuild removes this branch (and src/dev-tools.ts) from release builds.
			registerTestCommands({
				app: this.app,
				addCommand: (c) => this.addCommand(c),
				getData: () => this.data,
				enqueue: (fn) => this.enqueue(fn),
				commit: (next) => this.commit(next),
				xpText: (xp) => this.xpText(xp),
				maybeAskToEvolve: (xp) => this.maybeAskToEvolve(xp),
			});
		}
		this.settingTab = new PokedexSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		// Partner in Obsidian's bottom bar (Sheikh, 2026-10-12).
		// Click: Pokedex (or the partner picker when none is set). Right-click: menu. Hover: level and XP.
		this.statusBar = this.addStatusBarItem();
		this.statusBar.addClass('sheiko-pokedex-status', 'mod-clickable');
		this.statusBar.setAttr('data-tooltip-position', 'top');
		this.statusBar.addEventListener('click', () => this.onStatusBarClick());
		this.statusBar.addEventListener('contextmenu', (e) => this.showStatusBarMenu(e));
		this.statusPartner = new StatusBarPartner(this.statusBar);
		this.updateStatusBar();

		// Downloaded sprites, if the user fetched them earlier (DB). Badges until then.
		void this.loadSprites();

		this.watcher = new Watcher({
			app: this.app,
			onClose: (input, file) => this.enqueue(() => this.handleClose(input, file)),
			onPathRenamed: (oldPath, newPath) =>
				this.enqueue(async () => {
					const next = renamePath(this.data, oldPath, newPath);
					if (next !== this.data) await this.commit(next);
				}),
		});

		this.app.workspace.onLayoutReady(async () => {
			this.announceCapUpgrade();
			// 2.0.0: a Gen unlocked on load (existing users on update) gets its notice via commit().
			if (unlockToAnnounce(this.data) !== null) void this.enqueue(() => this.commit(this.data));
			const ok = await this.watcher.start();
			if (!ok) {
				new Notice(t('Sheiko Pokedex: TaskNotes is not installed and enabled, so no tasks are watched.'));
				return;
			}
			if (!sheikoEnabled(this.app)) this.warnNoSheiko();
			this.registerEvent(this.app.metadataCache.on('changed', (f) => this.watcher.onMetadataChanged(f)));
			this.registerEvent(this.app.vault.on('rename', (f, old) => this.watcher.onRename(f, old)));
			this.registerEvent(this.app.vault.on('delete', (f) => this.watcher.onDelete(f)));
		});
	}

	onunload(): void {
		this.unloading = true;
		this.statusPartner?.destroy();
		this.statusPartner = null;
		this.clearSpriteUrls();
		this.watcher?.stop();
		if (this.windowTimer !== null) window.clearInterval(this.windowTimer);
	}

	private enqueue(fn: () => Promise<void>): Promise<void> {
		this.queue = this.queue.then(fn).catch((e) => console.error('[Sheiko Pokedex]', e));
		return this.queue;
	}

	/** Saves new data and refreshes every place it shows. */
	private async commit(next: PokedexData): Promise<void> {
		// 2.0.0 (#45): every change goes through here, so this is where a Gen unlocks.
		this.data = applyUnlock(next);
		this.announceUnlock();
		await this.saveData(this.data);
		this.refreshViews();
		this.updateStatusBar();
	}

	/** One notice per unlocked Gen, including Gen 2 unlocked on the 2.0.0 update. Marks it shown. */
	private announceUnlock(): void {
		const gen = unlockToAnnounce(this.data);
		if (gen === null) return;
		const r = GEN_RANGES[gen];
		const detail = r
			? t(' Pokémon #{first}–{last} can now be caught, and new evolutions and items are open.', { first: r.first, last: r.last })
			: '';
		new Notice(t('Sheiko Pokedex: Gen {gen} unlocked!{detail}', { gen, detail }), 12000);
		this.data = markAnnounced(this.data);
	}

	/** 1.4.0 (#39): tells users still on the old limit of 3, once, that the default is now 5. */
	private announceCapUpgrade(): void {
		if (this.data.capUpgrade !== 'new') return;
		new Notice(
			t(
				'Sheiko Pokedex: the default daily catch limit is now {now}; yours is {yours}. Choose Move to {now} or Keep {old} in Settings → Sheiko Pokedex.',
				{ now: DEFAULT_SETTINGS.dailyCap, yours: this.data.settings.dailyCap, old: OLD_DEFAULT_DAILY_CAP },
			),
			15000,
		);
		void this.enqueue(async () => {
			if (this.data.capUpgrade === 'new') await this.commit({ ...this.data, capUpgrade: 'asked' });
		});
	}

	/** Answers the 1.4.0 question from the Settings box (#39). */
	async answerCapUpgrade(cap: number): Promise<void> {
		await this.enqueue(async () => {
			await this.commit(chooseDailyCap(this.data, cap));
		});
		this.settingTab?.refreshIfOpen();
	}

	private warnNoSheiko(): void {
		if (this.warnedNoSheiko) return;
		this.warnedNoSheiko = true;
		new Notice(t("Sheiko Pokedex needs Sheiko Task Lifecycle ({id}) enabled. Closes won't earn Pokémon until it is.", { id: SHEIKO_ID }), 10000);
	}

	private async handleClose(input: CloseInput, file: TFile): Promise<void> {
		// Checked per close, so turning Sheiko on later works without a restart.
		if (!sheikoEnabled(this.app)) {
			this.warnNoSheiko();
			return;
		}
		const map = parseContextTypes(this.data.settings.contextTypes);
		const { data, decision } = decide(input, this.data, map, new Date());
		if (data !== this.data) await this.commit(data);
		this.announce(decision, file);
	}

	private xpText(xp: XpGain | null): string {
		if (!xp) return t(' · choose a partner to earn XP');
		const sp = speciesByDex(xp.dex);
		const name = sp ? speciesName(sp) : t('your partner');
		const up = xp.toLevel > xp.fromLevel ? t(' {name} grew to Lv {level}!', { name, level: xp.toLevel }) : '';
		return t(' · +{gain} XP to {name}.{up}{learned}', { gain: xp.gained, name, up, learned: learnedText(xp) });
	}

	/** " Found a Metal Coat!" for Trade Items a close found (2.0.0), or "". */
	private itemsText(items: TradeItemKind[] | undefined): string {
		if (!items?.length) return '';
		const names = items.map((k) => tradeItemLabel(k));
		return names.length === 1
			? t(' Found a {item}!', { item: names[0]! })
			: t(' Found {count} Trade Items: {items}!', { count: names.length, items: joinNames(names) });
	}

	/** The close's notice or reward window, then the status bar move (2.1.0, #53). */
	private announce(decision: Decision, file: TFile): void {
		this.announceClose(decision, file);
		const move = moveFor(decision.kind);
		// A catch with the reward window on plays when the window closes (see announceClose).
		if (move && whenToPlay(move, this.data.settings.showRewardWindow) === 'now') this.playStatusMove(move);
	}

	/** Plays a status bar move, unless the setting, reduced motion or the cooldown says no. */
	private playStatusMove(move: StatusMove): void {
		if (this.unloading) return;
		this.statusPartner?.play(move, effectiveStatusMode(this.data.settings.statusBarPartner, this.reducedMotion()));
	}

	private reducedMotion(): boolean {
		return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	/** The partner for the reward window (2.1.0, #56), or null when none is shown. */
	private rewardPartner(): RewardPartner | null {
		const dex = this.data.partner;
		const species = dex !== null ? speciesByDex(dex) : undefined;
		const view = rewardPartnerView(!!species, this.data.settings.statusBarPartner, this.reducedMotion());
		return species && view !== 'none' ? { species, view } : null;
	}

	private announceClose(decision: Decision, file: TFile): void {
		switch (decision.kind) {
			case 'already':
				return;
			case 'excluded':
				new Notice(t('Sheiko Pokedex: no catch, "{name}" was closed as {reason}.', { name: file.basename, reason: decision.reason }));
				return;
			case 'capped':
				// 1.2.0 (#26): no catch progress over the limit, but the partner still earns XP.
				new Notice(
					t('Sheiko Pokedex: today\'s limit of {cap} catches is reached. No catch progress from "{name}"{xp}{items}', {
						cap: decision.cap,
						name: file.basename,
						xp: this.xpText(decision.xp),
						items: this.itemsText(decision.items),
					}),
				);
				this.maybeAskToEvolve(decision.xp);
				return;
			case 'counted':
				// The target stays hidden (Sheikh, 2026-10-12): show progress, not the goal.
				new Notice(
					t('Sheiko Pokedex: close {closes} toward your next catch{bulk}{xp}{items}', {
						closes: formatCount(decision.closes),
						bulk: decision.bulk ? t(' (bulk close: half credit)') : '',
						xp: this.xpText(decision.xp),
						items: this.itemsText(decision.items),
					}),
				);
				this.maybeAskToEvolve(decision.xp);
				return;
			case 'caught': {
				const info: RewardInfo = {
					draw: decision.draw,
					duplicate: decision.duplicate,
					count: decision.count,
					taskName: file.basename,
					xp: decision.xp,
					stone: decision.stone,
					items: decision.items ?? [],
				};
				if (!this.data.settings.showRewardWindow) {
					const stone = decision.stone ? t(' Found a {item}!', { item: stoneLabel(decision.stone) }) : '';
					const tier =
						resolveLanguage() === 'zh' ? tierLabel(decision.draw.tier) : decision.draw.tier;
					new Notice(
						t('You caught {name}! ({tier}){xp}{stone}{items}', {
							name: speciesName(decision.draw.species),
							tier,
							xp: this.xpText(decision.xp),
							stone,
							items: this.itemsText(decision.items),
						}),
					);
				} else {
					const partner = this.rewardPartner();
					this.showWindow(() =>
						new RewardModal(this.app, info, () => void this.openPokedex(), partner, () => this.playStatusMove('catch')).open(),
					);
				}
				this.maybeAskToEvolve(decision.xp);
			}
		}
	}

	/** After a level-up, ask whether the partner should evolve (never automatic). */
	private maybeAskToEvolve(xp: XpGain | null): void {
		if (!xp || xp.toLevel <= xp.fromLevel) return;
		this.askLevelEvolution(xp.dex, false);
	}

	/**
	 * Shows the Evolve / Cancel window. `manual` is "Evolve now" from the status-bar menu:
	 * it also offers an evolution that was cancelled earlier at this level.
	 */
	private askLevelEvolution(dex: number, manual: boolean): void {
		const check = manual ? levelEvolutionAvailable : readyLevelEvolution;
		const mon = this.data.mons[String(dex)];
		const from = speciesByDex(dex);
		const to = mon ? check(dex, mon, this.unlocked()) : null;
		if (!from || !to) return;
		// Evolution scene flow (Sheikh, 2026-10-12, option B): the scene starts straight away with
		// "What? X is evolving!"; B, Stop or closing the window stops it.
		this.showWindow(() =>
			new EvolutionSceneModal(this.app, from, to, {
				cancellable: true,
				calm: this.calmEvolution(),
				onResult: (outcome) => void this.enqueue(async () => {
					const yes = outcome === 'evolved';
					// Re-check against current data: it may have changed while the window was waiting.
					const now = this.data.mons[String(from.dex)];
					if (!now || check(from.dex, now, this.unlocked())?.dex !== to.dex) return;
					if (yes) {
						const next = evolve(this.data, from.dex, to.dex, new Date());
						if (next) {
							await this.commit(next);
							new Notice(t('{from} evolved into {to}!', { from: speciesName(from), to: speciesName(to) }));
						}
					} else {
						await this.commit(declineEvolution(this.data, from.dex));
						new Notice(
							t("{name} stopped evolving. You'll be asked again at the next level.", {
								name: speciesName(from),
							}),
						);
					}
				}),
			}).open(),
		);
	}

	/** Calm evolution scene: the plugin setting, or the system's reduced-motion setting. */
	/** The species of the unlocked Gens (2.0.0): what can be caught, evolved into or hinted. */
	private unlocked(): readonly Species[] {
		return speciesUpTo(this.data.unlockedGen);
	}

	private calmEvolution(): boolean {
		return this.data.settings.calmEvolution || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	/** Opens windows one at a time, waiting while any other window (such as Sheiko's sign-off) is open. */
	private showWindow(open: () => void): void {
		this.pendingWindows.push(open);
		if (this.windowTimer !== null) return;
		const tick = () => {
			if (document.querySelector('.modal-container')) return;
			const next = this.pendingWindows.shift();
			if (!next) {
				if (this.windowTimer !== null) window.clearInterval(this.windowTimer);
				this.windowTimer = null;
				return;
			}
			next();
		};
		this.windowTimer = window.setInterval(tick, 500);
		this.registerInterval(this.windowTimer);
		tick();
	}

	// --- Starter pack (Sheikh, 2026-10-13, 0.9.0): one-time per install, never refilled. ---

	/** Commands for each gift; each one is hidden from the command list once it's used up. */
	private addStarterCommands(): void {
		this.addCommand({
			id: 'starter-stones',
			name: t('Starter pack: one of each stone'),
			checkCallback: (checking) => {
				if (!this.data.starter.stones) return false;
				if (!checking) void this.starterStones();
				return true;
			},
		});
		this.addCommand({
			id: 'starter-pokemon',
			name: t('Starter pack: choose a Pokémon'),
			checkCallback: (checking) => {
				if (!this.data.starter.pokemon) return false;
				if (!checking) void this.starterPokemon();
				return true;
			},
		});
		this.addCommand({
			id: 'starter-xp',
			name: t('Starter pack: give partner {xp} XP', { xp: STARTER_XP }),
			checkCallback: (checking) => {
				if (this.data.starter.xpLeft <= 0) return false;
				if (!checking) void this.starterXp();
				return true;
			},
		});
	}

	/** Asks "can only be used once" first. Resolves to true only if the user confirmed. */
	private confirmOnce(heading: string, message: string, confirmText: string): Promise<boolean> {
		return new Promise((resolve) => new ConfirmModal(this.app, heading, message, confirmText, resolve).open());
	}

	private starterRefusalText(reason: StarterRefusal): string {
		switch (reason) {
			case 'used':
				return t('Sheiko Pokedex: that part of the Starter pack is already used.');
			case 'no-partner':
				return t('Sheiko Pokedex: choose a partner first. Nothing was used.');
			case 'max-level':
				return t('Sheiko Pokedex: your partner is already at the top level, so the XP would be lost. Nothing was used.');
			case 'already-caught':
				return t('Sheiko Pokedex: you already have that Pokémon. Nothing was used.');
			case 'unknown':
				return t('Sheiko Pokedex: unknown Pokémon. Nothing was used.');
		}
	}

	/** Re-checks inside the queue, so a double click can't use a gift twice. */
	private async applyStarter(run: () => StarterResult, done: (r: StarterResult & { ok: true }) => void): Promise<void> {
		await this.enqueue(async () => {
			const r = run();
			if (!r.ok) {
				new Notice(this.starterRefusalText(r.reason));
				return;
			}
			await this.commit(r.data);
			this.settingTab?.refreshIfOpen();
			done(r);
		});
	}

	async starterStones(): Promise<void> {
		if (!this.data.starter.stones) return void new Notice(this.starterRefusalText('used'));
		const yes = await this.confirmOnce(
			t('Starter pack: one of each stone'),
			t('Adds a Fire, Water, Thunder, Leaf, Moon and Trade Stone. This can only be used once. Use it now?'),
			t('Use it now'),
		);
		if (!yes) return;
		await this.applyStarter(
			() => claimStarterStones(this.data),
			() => new Notice(t('Sheiko Pokedex: Starter pack used. You got one of each stone.')),
		);
	}

	async starterPokemon(): Promise<void> {
		if (!this.data.starter.pokemon) return void new Notice(this.starterRefusalText('used'));
		const choices = starterChoices(this.data);
		if (!choices.length) return void new Notice(t('Sheiko Pokedex: you have every Pokémon already. Nothing was used.'));
		// Closing the picker without choosing simply ends here: nothing is used.
		new SpeciesSuggestModal(this.app, t('Starter pack: choose a Pokémon you have not caught'), choices, (dex) =>
			void this.starterPokemonConfirm(dex),
		).open();
	}

	private async starterPokemonConfirm(dex: number): Promise<void> {
		const sp = speciesByDex(dex);
		const name = sp ? speciesName(sp) : `#${dex}`;
		const yes = await this.confirmOnce(
			t('Starter pack: add {name}?', { name }),
			t('{name} joins your Pokedex at Lv {level}. This can only be used once. Use it now?', { name, level: START_LEVEL }),
			t('Use it now'),
		);
		if (!yes) return;
		await this.applyStarter(
			() => claimStarterPokemon(this.data, dex, new Date()),
			() => new Notice(t('Sheiko Pokedex: Starter pack used. {name} joined your Pokedex.', { name })),
		);
	}

	async starterXp(): Promise<void> {
		const pre = useStarterXp(this.data);
		if (!pre.ok) return void new Notice(this.starterRefusalText(pre.reason));
		const partner = speciesByDex(this.data.partner ?? 0);
		const name = partner ? speciesName(partner) : t('your partner');
		const left = this.data.starter.xpLeft;
		const yes = await this.confirmOnce(
			t('Starter pack: {xp} XP for {name}?', { xp: STARTER_XP, name }),
			starterXpConfirmText(left),
			t('Use it now'),
		);
		if (!yes) return;
		await this.applyStarter(
			() => useStarterXp(this.data),
			(r) => {
				const rest = this.data.starter.xpLeft;
				new Notice(
					t('Sheiko Pokedex: Starter pack{xp} {rest} of {total} left.', {
						xp: this.xpText(r.xp ?? null),
						rest,
						total: STARTER_XP_USES,
					}),
				);
				this.maybeAskToEvolve(r.xp ?? null);
			},
		);
	}

	choosePartner(): void {
		if (!Object.keys(this.data.caught).length) {
			new Notice(t('Sheiko Pokedex: catch a Pokémon first, then choose it as your partner.'));
			return;
		}
		new PartnerSuggestModal(this.app, this.data, (dex) => this.makePartner(dex)).open();
	}

	private makePartner(dex: number): void {
		void this.enqueue(async () => {
			const next = setPartner(this.data, dex);
			if (next === this.data) return;
			await this.commit(next);
			const sp = speciesByDex(dex);
			new Notice(t('{name} is now your partner.', { name: sp ? speciesName(sp) : t('Your Pokémon') }));
		});
	}

	private openDetail(dex: number): void {
		new DetailModal(this.app, dex, this.data, this.unlocked(), {
			makePartner: (d) => this.makePartner(d),
			useItem: (from, to, use) => this.askItemEvolution(from, to, use),
		}).open();
	}

	private askItemEvolution(fromDex: number, toDex: number, use: EvolveUse): void {
		const from = speciesByDex(fromDex);
		const to = speciesByDex(toDex);
		if (!from || !to) return;
		this.showWindow(() =>
			new EvolveModal(this.app, from, to, use, (yes) => {
				if (!yes) return;
				// Confirmed: play the Evolution scene. Stone and item evolutions can't be stopped, as in the game.
				this.showWindow(() =>
					new EvolutionSceneModal(this.app, from, to, {
						cancellable: false,
						calm: this.calmEvolution(),
						onResult: () =>
							void this.enqueue(async () => {
								const next =
									'stone' in use
										? evolve(this.data, fromDex, toDex, new Date(), use.stone)
										: evolve(this.data, fromDex, toDex, new Date(), undefined, use.item);
								if (!next) {
									new Notice(t('Sheiko Pokedex: no {item} left.', { item: useLabel(use) }));
									return;
								}
								await this.commit(next);
								new Notice(t('{from} evolved into {to}!', { from: speciesName(from), to: speciesName(to) }));
							}),
					}).open(),
				);
			}).open(),
		);
	}

	private updateStatusBar(): void {
		if (!this.statusBar) return;
		const dex = this.data.partner;
		const p = dex !== null ? speciesByDex(dex) : undefined;
		if (!p || dex === null) {
			this.statusPartner?.render(t('Pokedex: choose a partner'), null);
			const hasCaught = Object.keys(this.data.caught).length > 0;
			this.statusBar.setAttr(
				'aria-label',
				hasCaught ? t('Choose a partner to earn XP. Click to choose.') : t('Catch a Pokémon first. Click to open the Pokedex.'),
			);
			return;
		}
		const mon = this.data.mons[String(dex)] ?? { level: START_LEVEL, xp: 0 };
		// 2.1.0 (#54): the mini sprite unless the setting is Hidden. Updated in place, so a redraw
		// during a move doesn't end it.
		const mini = this.data.settings.statusBarPartner === 'hidden' ? null : p;
		this.statusPartner?.render(t('{name} Lv {level}', { name: speciesName(p), level: mon.level }), mini);
		const waiting = levelEvolutionAvailable(dex, mon, this.unlocked());
		const evo = waiting ? t(' · can evolve into {name}', { name: speciesName(waiting) }) : '';
		this.statusBar.setAttr(
			'aria-label',
			t('{name} · Lv {level} · {xp} / {needed} XP{evo}. Click to open the Pokedex, right-click for more.', {
				name: speciesName(p),
				level: mon.level,
				xp: mon.xp,
				needed: xpToNext(mon.level),
				evo,
			}),
		);
	}

	private onStatusBarClick(): void {
		if (this.data.partner === null && Object.keys(this.data.caught).length > 0) this.choosePartner();
		else void this.openPokedex();
	}

	private showStatusBarMenu(e: MouseEvent): void {
		e.preventDefault();
		const menu = new Menu();
		menu.addItem((i) => i.setTitle(t('Open Pokedex')).setIcon('circle-dot').onClick(() => void this.openPokedex()));
		menu.addItem((i) => i.setTitle(t('Choose partner')).setIcon('user').onClick(() => this.choosePartner()));
		const dex = this.data.partner;
		const mon = dex !== null ? this.data.mons[String(dex)] : undefined;
		const to = dex !== null && mon ? levelEvolutionAvailable(dex, mon, this.unlocked()) : null;
		if (dex !== null && to) {
			menu.addItem((i) =>
				i
					.setTitle(t('Evolve now: {name}', { name: speciesName(to) }))
					.setIcon('sparkles')
					.onClick(() => this.askLevelEvolution(dex, true)),
			);
		}
		menu.showAtMouseEvent(e);
	}

	refreshViews(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_POKEDEX)) {
			if (leaf.view instanceof PokedexView) leaf.view.render();
		}
	}

	async openPokedex(): Promise<void> {
		const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_POKEDEX)[0];
		const leaf = existing ?? this.app.workspace.getLeaf('tab');
		if (!existing) await leaf.setViewState({ type: VIEW_TYPE_POKEDEX, active: true });
		this.app.workspace.setActiveLeaf(leaf, { focus: true });
	}

	async saveSettings(): Promise<void> {
		setLanguage(this.data.settings.language);
		await this.saveData(this.data);
		this.refreshViews();
		// The Status bar partner setting (2.1.0) shows or hides the mini sprite straight away.
		this.updateStatusBar();
	}

	// --- Sprites (DB, Sheikh 2026-10-13). Off by default; downloaded only when the user asks. ---

	/** This plugin's own folder: <config>/plugins/<id>/sprites. Never part of the repo or a release. */
	spritesDir(): string {
		const pluginDir = this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`;
		return normalizePath(`${pluginDir}/sprites`);
	}

	/** How many sprites are loaded right now (0 = badges). */
	spritesLoaded(): number {
		return this.spriteUrls.length;
	}

	private clearSpriteUrls(): void {
		setSprites(new Map());
		for (const url of this.spriteUrls) URL.revokeObjectURL(url);
		this.spriteUrls = [];
	}

	/** Reads the saved sprites that pass the checks. Missing or bad files are left out. */
	private async readSavedSprites(): Promise<Map<number, Uint8Array>> {
		const adapter = this.app.vault.adapter;
		const dir = this.spritesDir();
		const out = new Map<number, Uint8Array>();
		if (!(await adapter.exists(dir))) return out;
		for (const s of ALL_SPECIES) {
			const path = `${dir}/${spriteFileName(s.dex)}`;
			if (!(await adapter.exists(path))) continue;
			const bytes = new Uint8Array(await adapter.readBinary(path));
			if (!checkSprite(bytes)) out.set(s.dex, bytes);
		}
		return out;
	}

	/**
	 * Loads the saved sprites, one bucket at a time (2.0.0): a bucket is used only if every sprite
	 * in it is there and passes the checks; otherwise that bucket stays on badges.
	 */
	async loadSprites(): Promise<boolean> {
		this.clearSpriteUrls();
		try {
			const saved = await this.readSavedSprites();
			const urls = new Map<number, string>();
			for (const b of releasedBuckets()) {
				const dexes = bucketDexes(b);
				if (!dexes.every((d) => saved.has(d))) {
					if (dexes.some((d) => saved.has(d))) console.warn(`[Sheiko Pokedex] ${b.label} sprites incomplete, showing badges for them.`);
					continue;
				}
				for (const d of dexes) urls.set(d, URL.createObjectURL(new Blob([saved.get(d)!.slice()], { type: 'image/png' })));
			}
			if (this.unloading) {
				for (const url of urls.values()) URL.revokeObjectURL(url);
				return false;
			}
			this.spriteUrls = [...urls.values()];
			setSprites(urls);
			return urls.size > 0;
		} catch (e) {
			console.warn('[Sheiko Pokedex] Saved sprites not used, showing badges:', e);
			this.clearSpriteUrls();
			return false;
		} finally {
			this.refreshViews();
			this.updateStatusBar();
		}
	}

	/** Dex numbers whose sprite is loaded now. */
	loadedSpriteDexes(): Set<number> {
		const out = new Set<number>();
		for (const s of ALL_SPECIES) if (spriteFor(s.dex)) out.add(s.dex);
		return out;
	}

	/**
	 * Downloads one bucket's missing sprites, checks them, then saves them with the ones already
	 * saved (2.0.0, #47). On any failure nothing is saved and nothing already saved changes.
	 */
	async downloadAndSaveSprites(bucket: SpriteBucket, onProgress: (done: number, total: number) => void): Promise<void> {
		if (this.spriteDownloadRunning) return;
		this.spriteDownloadRunning = true;
		try {
			const saved = await this.readSavedSprites();
			const missing = missingDexes(bucket, new Set(saved.keys()));
			if (missing.length) {
				const result = await downloadSprites(
					{
						fetchBytes: async (url) => (await requestUrl({ url, throw: true })).arrayBuffer,
						sleep: (ms) => new Promise((r) => window.setTimeout(r, ms)),
						onProgress,
						cancelled: () => this.unloading,
					},
					missing,
				);
				if (!result.ok) {
					this.lastSpriteError = result.error;
					new Notice(t('Sheiko Pokedex: sprites not downloaded. {error} Placeholder badges stay.', { error: result.error }), 10000);
					return;
				}
				// All-or-nothing (0.9.1): the saved sprites plus the new ones go into a temp folder, which is
				// swapped in only when every file is written; on failure nothing changes.
				for (const [d, bytes] of result.sprites) saved.set(d, bytes);
				await saveSpritesAtomically(this.app.vault.adapter, this.spritesDir(), saved);
			}
			const ok = await this.loadSprites();
			const all = bucketDexes(bucket).every((d) => this.loadedSpriteDexes().has(d));
			this.lastSpriteError = ok && all ? null : t('Saved but could not be loaded. See the developer console.');
			new Notice(
				ok && all
					? t('Sheiko Pokedex: {bucket} sprites ready ({count} downloaded).', {
							bucket: t(bucket.label),
							count: missing.length,
						})
					: t('Sheiko Pokedex: sprites saved but could not be loaded. See the console.'),
			);
		} catch (e) {
			console.error('[Sheiko Pokedex] Sprite download failed:', e);
			this.lastSpriteError = t('Could not save the sprites: {error}', {
				error: e instanceof Error ? e.message : String(e),
			});
			new Notice(t('Sheiko Pokedex: sprites not downloaded. Placeholder badges stay.'), 10000);
		} finally {
			this.spriteDownloadRunning = false;
		}
	}

	/** Deletes the sprite folder and goes back to badges. */
	async removeSprites(): Promise<void> {
		const adapter = this.app.vault.adapter;
		const dir = this.spritesDir();
		this.clearSpriteUrls();
		if (await adapter.exists(dir)) await adapter.rmdir(dir, true);
		this.refreshViews();
		this.updateStatusBar();
		new Notice(t('Sheiko Pokedex: sprites removed. Placeholder badges are back.'));
	}
}

/** Settings keys shown as declarative controls (1.1.0, Obsidian 1.13 settings API). */
type ControlKey =
	| 'language'
	| 'dailyCap'
	| 'showRewardWindow'
	| 'bulkThreshold'
	| 'bulkWindowMinutes'
	| 'calmEvolution'
	| 'partnerAnimation'
	| 'statusBarPartner'
	| 'contextTypes'
	| 'testTools';

/**
 * Settings tab, declarative since 1.1.0 (Obsidian 1.13's getSettingDefinitions, so settings appear
 * in Obsidian's settings search; minAppVersion 1.13.0). Plain settings are controls; the Sprites and
 * Starter pack rows keep their buttons as `render` rows. `update()` redraws (display() is gone).
 */
class PokedexSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: SheikoPokedexPlugin,
	) {
		super(app, plugin);
	}

	getControlValue(key: string): unknown {
		return (this.plugin.data.settings as unknown as Record<string, unknown>)[key];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const s = this.plugin.data.settings;
		switch (key as ControlKey) {
			case 'language':
				s.language = parseLanguage(value);
				break;
			case 'dailyCap':
				s.dailyCap = Math.floor(Number(value));
				// Typing a limit answers the 1.4.0 question too (#39). Not redrawn now, so typing keeps
				// focus; the box is gone the next time this tab opens.
				this.plugin.data.capUpgrade = 'done';
				break;
			case 'bulkThreshold':
				s.bulkThreshold = Math.floor(Number(value));
				break;
			case 'bulkWindowMinutes':
				s.bulkWindowMinutes = Number(value);
				break;
			case 'showRewardWindow':
				s.showRewardWindow = value === true;
				break;
			case 'calmEvolution':
				s.calmEvolution = value === true;
				break;
			case 'partnerAnimation':
				s.partnerAnimation = parseAnimMode(value);
				break;
			case 'statusBarPartner':
				s.statusBarPartner = parseStatusBarMode(value);
				break;
			case 'testTools':
				s.testTools = value === true;
				break;
			case 'contextTypes':
				s.contextTypes = typeof value === 'string' ? value : s.contextTypes;
				break;
			default:
				return;
		}
		await this.plugin.saveSettings();
		// Redraw this tab in the newly chosen language.
		if (key === 'language') this.update();
	}

	getSettingDefinitions(): SettingDefinitionItem<ControlKey>[] {
		const sheiko = sheikoEnabled(this.app);
		const items: SettingDefinitionItem<ControlKey>[] = [
			{
				name: t('Language'),
				desc: t("Interface, Pokémon names and moves. Automatic follows Obsidian's language."),
				control: {
					type: 'dropdown',
					key: 'language',
					options: { auto: t('Automatic (follow Obsidian)'), en: 'English', zh: '简体中文' },
				},
			},
			{
				name: sheiko ? t('Sheiko Task Lifecycle is enabled') : t('Sheiko Task Lifecycle is not enabled'),
				desc: sheiko ? t('Task closes earn Pokémon.') : t('Closes will not earn Pokémon until it is.'),
			},
			...this.capUpgradeItems(),
			{
				name: t('Daily catch limit'),
				desc: t(
					'Catches per day. Once reached, further closes that day give your partner XP but no catch progress, and never count toward a catch later.',
				),
				control: {
					type: 'number',
					key: 'dailyCap',
					min: 0,
					step: 1,
					validate: (v) => (Number.isInteger(v) && v >= 0 ? undefined : t('Enter a whole number, 0 or more.')),
				},
			},
			{
				name: t('Show reward window'),
				desc: t('Off: a short notice instead of a window.'),
				control: { type: 'toggle', key: 'showRewardWindow' },
			},
			{
				name: t('Bulk closes'),
				desc: t(
					'Closes beyond this many within the window below count as half a close toward your next catch and the daily boost. This does not change XP.',
				),
				control: {
					type: 'number',
					key: 'bulkThreshold',
					min: 1,
					step: 1,
					validate: (v) => (Number.isInteger(v) && v >= 1 ? undefined : t('Enter a whole number, 1 or more.')),
				},
			},
			{
				name: t('Bulk window (minutes)'),
				desc: t('How far back closes are counted for the bulk rule.'),
				control: {
					type: 'number',
					key: 'bulkWindowMinutes',
					step: 'any',
					validate: (v) => (Number.isFinite(v) && v > 0 ? undefined : t('Enter a number greater than 0.')),
				},
			},
			{
				name: t('Calm evolution scene'),
				desc: t(
					'Replaces the fast flicker of the evolution scene with a slow fade. Turned on automatically when your system asks for reduced motion.',
				),
				control: { type: 'toggle', key: 'calmEvolution' },
			},
			{
				name: t('Partner animation'),
				desc: t(
					"Hovering or tabbing to your partner's card in the Pokedex plays a short animation. Full adds movement and an effect for its type (flames for Fire, a splash for Water). Calm is a soft glow in its type colour. Calm is used instead of Full when your system asks for reduced motion.",
				),
				control: {
					type: 'dropdown',
					key: 'partnerAnimation',
					options: {
						full: t('Full: movement and a type effect'),
						calm: t('Calm: a soft glow, no movement'),
						off: t('Off'),
					},
				},
			},
			{
				name: t('Status bar partner'),
				desc: t(
					"Your partner as a small picture next to its name in the status bar. Animated: it hops when a closed task counts toward a catch, and hops higher with a few small dots when you catch a Pokémon (after you close the reward window). Still: shown without moving. Hidden: name and level only. Also sets your partner in the reward window: it hops there when Animated, stays still when Still, and isn't shown when Hidden. Still is used instead of Animated when your system asks for reduced motion.",
				),
				control: {
					type: 'dropdown',
					key: 'statusBarPartner',
					options: {
						animated: t('Animated: hops when a close counts'),
						still: t('Still: shown, no movement'),
						hidden: t('Hidden: text only'),
					},
				},
			},
			this.spritesGroup(),
			this.starterGroup(),
		];
		if (__SHEIKO_DEV__) {
			// Development builds only (npm run dev). Release builds have the Starter pack instead.
			items.push({
				...devToolsSettingText(),
				control: { type: 'toggle', key: 'testTools' },
			});
		}
		items.push({
			type: 'group',
			cls: 'sheiko-pokedex-context-group',
			items: [
				{
					name: t('Context to type'),
					desc: t(
						'One per line, "context: type, type". A task\'s contexts narrow which types can appear. Unknown contexts allow any type.',
					),
					control: { type: 'textarea', key: 'contextTypes', rows: 10 },
				},
			],
		});
		return items;
	}

	/** Redraws the tab if it's on screen (after a Starter pack gift is used, which finishes after a dialog). */
	refreshIfOpen(): void {
		if (this.containerEl.isConnected) this.update();
	}

	/** 1.4.0 (#39): "Move to 5 or Keep 3", shown above the limit until answered. */
	private capUpgradeItems(): SettingDefinitionItem<ControlKey>[] {
		if (this.plugin.data.capUpgrade === 'done') return [];
		const next = DEFAULT_SETTINGS.dailyCap;
		return [
			{
				name: t('New default: {next} catches a day', { next }),
				render: (setting) => {
					setting
						.setDesc(
							t('Since 1.4.0 the default daily catch limit is {next}. Yours is still {old}. Choose one; you can change it again below at any time.', {
								next,
								old: OLD_DEFAULT_DAILY_CAP,
							}),
						)
						.addButton((b) =>
							b
								.setButtonText(t('Move to {next}', { next }))
								.setCta()
								.onClick(() => void this.plugin.answerCapUpgrade(next)),
						)
						.addButton((b) =>
							b
								.setButtonText(t('Keep {old}', { old: OLD_DEFAULT_DAILY_CAP }))
								.onClick(() => void this.plugin.answerCapUpgrade(OLD_DEFAULT_DAILY_CAP)),
						);
				},
			},
		];
	}

	/** Starter pack (Sheikh, 2026-10-13, 0.9.0): always shown; each gift once per install, asked first. */
	private starterGroup(): SettingDefinitionItem<ControlKey> {
		const p = this.plugin.data.starter;
		return {
			type: 'group',
			heading: t('Starter pack'),
			items: [
				{
					name: t('Once per install'),
					desc: t(
						"A one-time boost to get you started. Each part can be used once, ever, for this install, and nothing refills it. You're asked to confirm before anything is used. Left: {left}.",
						{ left: starterSummary(p) },
					),
				},
				{
					name: t('One of each stone'),
					render: (setting) => {
						setting
							.setDesc(
								p.stones
									? t('A Fire, Water, Thunder, Leaf, Moon and Trade Stone.')
									: t('Used.'),
							)
							.addButton((b) =>
								b
									.setButtonText(p.stones ? t('Use') : t('Used'))
									.setDisabled(!p.stones)
									.onClick(() => void this.plugin.starterStones()),
							);
					},
				},
				{
					name: t('Choose a Pokémon'),
					render: (setting) => {
						setting
							.setDesc(
								p.pokemon
									? t("Any Pokémon you haven't caught yet, legendaries included. It joins at Lv {level}.", {
											level: START_LEVEL,
										})
									: t('Used.'),
							)
							.addButton((b) =>
								b
									.setButtonText(p.pokemon ? t('Choose') : t('Used'))
									.setDisabled(!p.pokemon)
									.onClick(() => void this.plugin.starterPokemon()),
							);
					},
				},
				{
					name: t('{xp} XP for your partner', { xp: STARTER_XP }),
					render: (setting) => {
						setting
							.setDesc(
								p.xpLeft > 0
									? t('{left} of {total} left. Goes to whoever is your partner when you use it.', {
											left: p.xpLeft,
											total: STARTER_XP_USES,
										})
									: t('All used.'),
							)
							.addButton((b) =>
								b
									.setButtonText(p.xpLeft > 0 ? t('Give XP') : t('Used'))
									.setDisabled(p.xpLeft <= 0)
									.onClick(() => void this.plugin.starterXp()),
							);
					},
				},
			],
		};
	}

	/** Sprites (DB): states the network call, the source and the rules before anything is fetched. */
	private spritesGroup(): SettingDefinitionItem<ControlKey> {
		const loadedSet = this.plugin.loadedSpriteDexes();
		const loaded = loadedSet.size;
		const error = this.plugin.lastSpriteError;
		const running = this.plugin.spriteDownloadRunning;
		// 2.0.0 (#47): one row per released bucket (Gen 1; Gens 2–4), each fetching only what's missing.
		const bucketRows = releasedBuckets().map((b): SettingGroupItem<ControlKey> => {
			const total = bucketDexes(b).length;
			const missing = missingDexes(b, loadedSet).length;
			const bucketName = t(b.label);
			return {
				name:
					missing === 0
						? t('{bucket}: all {total} sprites', { bucket: bucketName, total })
						: t('{bucket}: {have} of {total} sprites', { bucket: bucketName, have: total - missing, total }),
				render: (setting) => {
					setting.setDesc(
						missing === 0
							? t('Downloaded.')
							: t("Downloads the {missing} you don't have. Keep this window open until it finishes.", { missing }),
					);
					if (missing > 0) {
						setting.addButton((btn) => {
							btn.setButtonText(running ? t('Downloading…') : t('Download {bucket}', { bucket: bucketName }))
								.setCta()
								.setDisabled(running)
								.onClick(() => {
									btn.setDisabled(true);
									void this.plugin
										.downloadAndSaveSprites(b, (done, n) => {
											btn.setButtonText(t('Downloading {done}/{total}…', { done, total: n }));
										})
										.then(() => this.update());
								});
						});
					}
				},
			};
		});
		return {
			type: 'group',
			heading: t('Sprites'),
			items: [
				{ name: t('Optional sprites'), desc: spritesIntro() },
				...spriteInfo(this.plugin.spritesDir()).map((info) => ({ name: info.name, desc: info.desc })),
				...bucketRows,
				{
					name: loaded ? t('Downloaded: {count} sprites', { count: loaded }) : t('Not downloaded: showing placeholder badges'),
					render: (setting) => {
						setting.setDesc(
							loaded
								? t('Remove deletes the sprites folder and brings the badges back. You can download again at any time.')
								: error
									? t('Last download failed, nothing was saved: {error}', { error })
									: t('Nothing is downloaded until you press a Download button above.'),
						);
						if (loaded) {
							setting.addButton((b) =>
								b.setButtonText(t('Remove sprites')).onClick(() => {
									void this.plugin.removeSprites().then(() => this.update());
								}),
							);
						}
					},
				},
			],
		};
	}
}
