import { ItemView, WorkspaceLeaf, setIcon } from 'obsidian';
import {
	GEN_RANGES,
	UNLOCK_CATCHES,
	UNLOCK_LEVELS,
	speciesUpTo,
	stonesUpTo,
	tradeItemsUpTo,
	unlockProgress,
} from '../gens';
import { PokedexData, formatCount, localDate } from '../store';
import { Species, TIERS, Tier } from '../species';
import { BrowseControls, SCOPES, SORT_KEYS, Scope, SortKey, allTypes, browse, defaultControls } from '../browse';
import { START_LEVEL, currentMoves, evolutionHint, nextMove, speciesByDex, xpToNext } from '../progression';
import { currentLanguage, moveName, speciesName, stoneLabel, t, tradeItemLabel, typeName } from '../i18n';
import { dexLabel, renderBadge, renderTypes, tierLabel, typeColour } from './art';
import { renderXpBar } from './detail-modal';
import { PartnerAnimator } from './partner-anim-ui';

export const VIEW_TYPE_POKEDEX = 'sheiko-pokedex-view';

export interface PokedexViewHost {
	getData(): PokedexData;
	openDetail(dex: number): void;
	choosePartner(): void;
}

export class PokedexView extends ItemView {
	constructor(
		leaf: WorkspaceLeaf,
		private host: PokedexViewHost,
	) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE_POKEDEX;
	}

	getDisplayText(): string {
		return t('Pokedex');
	}

	getIcon(): string {
		return 'circle-dot';
	}

	async onOpen(): Promise<void> {
		this.render();
	}

	/** 1.5.0 (#31): the partner animation's listeners, timers and particles go with the view. */
	async onClose(): Promise<void> {
		this.animator?.destroy();
		this.animator = null;
	}

	/** The hero card's animator (1.5.0, #31); replaced on every redraw of the header. */
	private animator: PartnerAnimator | null = null;

	// 1.3.0 (#25): the toolbar's controls live here, on the open view only. They survive
	// refreshes (a catch while the view is open) and are never saved to data.json.
	private controls: BrowseControls = defaultControls();
	private headEl: HTMLElement | null = null;
	private toolbarEl: HTMLElement | null = null;
	private countEl: HTMLElement | null = null;
	private resultsEl: HTMLElement | null = null;
	/** Interface language the toolbar was built in; a language switch rebuilds it. */
	private toolbarLanguage: string | null = null;

	/**
	 * Redraws the header and the grid. The toolbar is built once and left alone, so a
	 * refresh doesn't reset the controls or take focus away from the search box.
	 */
	render(): void {
		const el = this.contentEl;
		const language = currentLanguage();
		if (this.toolbarLanguage !== null && this.toolbarLanguage !== language) {
			// Language changed while this view is open: rebuild the toolbar and header in the new language.
			// Browse controls stay as they are.
			this.headEl = null;
			this.toolbarEl = null;
			this.countEl = null;
			this.resultsEl = null;
		}
		this.toolbarLanguage = language;
		if (!this.headEl || !this.toolbarEl || !this.resultsEl || !el.contains(this.toolbarEl)) {
			el.empty();
			el.addClass('sheiko-pokedex-view');
			this.headEl = el.createDiv({ cls: 'sheiko-pokedex-head' });
			this.toolbarEl = el.createDiv({ cls: 'sheiko-pokedex-toolbar' });
			// Kept between redraws so screen readers announce the new count.
			this.countEl = el.createDiv({ cls: 'sheiko-pokedex-count-line' });
			this.countEl.setAttr('aria-live', 'polite');
			this.resultsEl = el.createDiv({ cls: 'sheiko-pokedex-results' });
			this.buildToolbar(this.toolbarEl);
		}
		this.renderHead(this.headEl);
		this.renderResults();
	}

	private buildToolbar(bar: HTMLElement): void {
		const scopeGroup = bar.createDiv({ cls: 'sheiko-pokedex-scope' });
		scopeGroup.setAttr('role', 'group');
		scopeGroup.setAttr('aria-label', t('Show'));
		const labels: Record<Scope, string> = { all: t('All'), caught: t('Caught'), uncaught: t('Uncaught') };
		const buttons = new Map<Scope, HTMLButtonElement>();
		const sync = () => {
			for (const [s, b] of buttons) {
				const on = this.controls.scope === s;
				b.toggleClass('is-active', on);
				b.setAttr('aria-pressed', on ? 'true' : 'false');
			}
		};
		for (const s of SCOPES) {
			const b = scopeGroup.createEl('button', { text: labels[s] });
			b.addEventListener('click', () => {
				this.controls = { ...this.controls, scope: s };
				sync();
				this.renderResults();
			});
			buttons.set(s, b);
		}
		sync();

		const search = bar.createEl('input', {
			cls: 'sheiko-pokedex-search',
			type: 'search',
			placeholder: t('Search caught by name, or #number'),
		});
		search.setAttr('aria-label', t('Search caught Pokémon by name, or any Pokémon by number'));
		search.value = this.controls.search;
		search.addEventListener('input', () => {
			this.controls = { ...this.controls, search: search.value };
			this.renderResults();
		});

		// Type and rarity: with either on, only caught Pokémon that match are shown (#28).
		const typeSelect = this.select(bar, t('Type'), [
			['', t('Any type')],
			...allTypes().map((ty): [string, string] => [ty, typeName(ty)]),
		]);
		typeSelect.value = this.controls.type ?? '';
		typeSelect.addEventListener('change', () => {
			this.controls = { ...this.controls, type: typeSelect.value || null };
			this.renderResults();
		});
		const tierSelect = this.select(bar, t('Rarity'), [
			['', t('Any rarity')],
			...TIERS.map((tier): [string, string] => [tier, tierLabel(tier)]),
		]);
		tierSelect.value = this.controls.tier ?? '';
		tierSelect.addEventListener('change', () => {
			const v = tierSelect.value;
			this.controls = { ...this.controls, tier: (TIERS as readonly string[]).includes(v) ? (v as Tier) : null };
			this.renderResults();
		});

		// Gen filter (2.0.0, #46). Locked Gens can be picked; their cards show locked.
		const gens = Object.keys(GEN_RANGES).map(Number);
		const genSelect = this.select(bar, t('Generation'), [
			['', t('All Gens')],
			...gens.map((g): [string, string] => [String(g), t('Gen {gen}', { gen: g })]),
		]);
		genSelect.value = this.controls.gen === null ? '' : String(this.controls.gen);
		genSelect.addEventListener('change', () => {
			const g = Number(genSelect.value);
			this.controls = { ...this.controls, gen: gens.includes(g) ? g : null };
			this.renderResults();
		});

		// Sort (#29). In All, caught Pokémon come first in this order, then unseen in dex order.
		const sortLabels: Record<SortKey, string> = {
			number: t('Sort: Pokedex number'),
			name: t('Sort: name'),
			level: t('Sort: level (highest)'),
			catches: t('Sort: catches (most)'),
			newest: t('Sort: date added (newest)'),
			oldest: t('Sort: date added (oldest)'),
		};
		const sortSelect = this.select(bar, t('Sort'), SORT_KEYS.map((k): [string, string] => [k, sortLabels[k]]));
		sortSelect.value = this.controls.sort;
		sortSelect.addEventListener('change', () => {
			const v = sortSelect.value;
			this.controls = { ...this.controls, sort: (SORT_KEYS as readonly string[]).includes(v) ? (v as SortKey) : 'number' };
			this.renderResults();
		});

		// Clear (#30): back to All, empty search, Any type, Any rarity, All Gens, Pokedex number.
		const clear = bar.createEl('button', { text: t('Clear') });
		clear.setAttr('aria-label', t('Clear search, filters and sort'));
		clear.addEventListener('click', () => this.setControls(defaultControls()));
	}

	private select(parent: HTMLElement, label: string, options: [string, string][]): HTMLSelectElement {
		const sel = parent.createEl('select', { cls: 'dropdown sheiko-pokedex-select' });
		sel.setAttr('aria-label', label);
		for (const [value, text] of options) sel.createEl('option', { value, text });
		return sel;
	}

	private renderResults(): void {
		const el = this.resultsEl;
		if (!el) return;
		el.empty();
		const data = this.host.getData();
		const result = browse(data, this.controls);

		// The count is the number of cards shown. With a filter or name search on, only
		// caught cards are shown, so it never counts unseen Pokémon by type or rarity.
		this.countEl?.setText(t('{count} shown', { count: result.cells.length }));

		if (result.state === 'nothing-caught') {
			this.emptyState(el, t("You haven't caught any Pokémon yet."), t('Show all Pokémon'), () =>
				this.setControls({ ...this.controls, scope: 'all' }),
			);
			return;
		}
		if (result.state === 'no-results') {
			this.emptyState(el, t('No Pokémon match these filters.'), t('Clear filters'), () => this.setControls(defaultControls()));
			return;
		}
		const grid = el.createDiv({ cls: 'sheiko-pokedex-grid' });
		for (const cell of result.cells) {
			const p = speciesByDex(cell.dex);
			if (p) this.renderCell(grid, p, cell.seen, cell.locked, data);
		}
	}

	private emptyState(parent: HTMLElement, message: string, action: string, onClick: () => void): void {
		const box = parent.createDiv({ cls: 'sheiko-pokedex-empty' });
		box.createDiv({ text: message });
		const b = box.createEl('button', { cls: 'mod-cta', text: action });
		b.addEventListener('click', onClick);
	}

	/** Sets every control at once (Clear, recovery actions) and rebuilds the toolbar to match. */
	private setControls(next: BrowseControls): void {
		this.controls = next;
		if (this.toolbarEl) {
			this.toolbarEl.empty();
			this.buildToolbar(this.toolbarEl);
		}
		this.renderResults();
	}

	private renderHead(head: HTMLElement): void {
		// The header is rebuilt on every catch or close; end the old card's animation first.
		this.animator?.destroy();
		this.animator = null;
		head.empty();
		const data = this.host.getData();
		const caughtDex = new Set(Object.keys(data.caught).map(Number));
		const unlocked = speciesUpTo(data.unlockedGen);
		const total = Object.values(data.caught).reduce((n, c) => n + c.count, 0);
		const isToday = data.daily.date === localDate(new Date());
		const catchesToday = isToday ? data.daily.catches : 0;
		const closesToday = isToday ? data.daily.closes : 0;

		head.createEl('h2', { text: t('Pokedex') });

		this.renderPartner(head, data);
		this.renderUnlock(head, data);

		const stats = head.createDiv({ cls: 'sheiko-pokedex-stats' });
		const stat = (label: string, value: string) => {
			const s = stats.createDiv({ cls: 'sheiko-pokedex-stat' });
			s.createDiv({ cls: 'sheiko-pokedex-stat-value', text: value });
			s.createDiv({ cls: 'sheiko-pokedex-stat-label', text: label });
		};
		stat(t('Species caught'), `${unlocked.filter((p) => caughtDex.has(p.dex)).length} / ${unlocked.length}`);
		// Per Gen (2.0.0): a locked Gen shows "Locked", not a count of its unseen species.
		for (const [g, r] of Object.entries(GEN_RANGES)) {
			const gen = Number(g);
			const n = r.last - r.first + 1;
			const got = unlocked.filter((p) => p.gen === gen && caughtDex.has(p.dex)).length;
			stat(t('Gen {gen}', { gen }), gen <= data.unlockedGen ? `${got} / ${n}` : t('Locked'));
		}
		stat(t('Total catches'), String(total));
		stat(t('Catches today'), `${catchesToday} / ${data.settings.dailyCap}`);
		stat(t('Closes today'), formatCount(closesToday));
		stat(t('Toward next catch'), formatCount(data.progress.closes));
		for (const t of TIERS) {
			const all = unlocked.filter((p) => p.tier === t);
			stat(tierLabel(t), `${all.filter((p) => caughtDex.has(p.dex)).length} / ${all.length}`);
		}

		// Stones and Trade Items of the unlocked Gens only (2.0.0).
		const stones = head.createDiv({ cls: 'sheiko-pokedex-stones' });
		for (const k of stonesUpTo(data.unlockedGen)) {
			const chip = stones.createSpan({ cls: `sheiko-pokedex-stone stone-${k}`, text: `${stoneLabel(k)} × ${data.stones[k]}` });
			if (data.stones[k] === 0) chip.addClass('is-empty');
		}
		const items = tradeItemsUpTo(data.unlockedGen);
		if (items.length) {
			const row = head.createDiv({ cls: 'sheiko-pokedex-stones sheiko-pokedex-items' });
			for (const k of items) {
				const chip = row.createSpan({ cls: 'sheiko-pokedex-stone sheiko-pokedex-item', text: `${tradeItemLabel(k)} × ${data.tradeItems[k]}` });
				if (data.tradeItems[k] === 0) chip.addClass('is-empty');
			}
		}
	}

	/** Progress toward the next Gen (2.0.0, #46), until every released Gen is unlocked. */
	private renderUnlock(parent: HTMLElement, data: PokedexData): void {
		const p = unlockProgress(data);
		if (p.next === null) return;
		const box = parent.createDiv({ cls: 'sheiko-pokedex-unlock' });
		const title = box.createDiv({ cls: 'sheiko-pokedex-unlock-title' });
		setIcon(title.createSpan({ cls: 'sheiko-pokedex-unlock-icon' }), 'lock');
		title.createSpan({ text: t('Unlock Gen {gen}', { gen: p.next }) });
		const c = Math.min(p.catches, UNLOCK_CATCHES);
		const l = Math.min(p.levels, UNLOCK_LEVELS);
		box.createDiv({
			cls: 'sheiko-pokedex-unlock-progress',
			text: t('Catch {catches} Pokémon ({c}/{catches}) and level one up by {levels} ({l}/{levels}), or evolve any Pokémon.', {
				catches: UNLOCK_CATCHES,
				c,
				levels: UNLOCK_LEVELS,
				l,
			}),
		});
	}

	private renderCell(grid: HTMLElement, p: Species, seen: boolean, locked: boolean, data: PokedexData): void {
		if (locked) {
			// 2.0.0 (#46): a locked Gen's card is the number and a lock only. Like an unseen card it has
			// no name, types, rarity, label or art (not even a silhouette), and it isn't clickable.
			const cell = grid.createDiv({ cls: 'sheiko-pokedex-cell is-unseen is-locked' });
			const badge = cell.createDiv({ cls: 'sheiko-pokedex-badge sheiko-pokedex-badge-small is-unseen sheiko-pokedex-lock' });
			setIcon(badge, 'lock');
			cell.createDiv({ cls: 'sheiko-pokedex-num', text: dexLabel(p.dex) });
			cell.createDiv({ cls: 'sheiko-pokedex-name', text: t('Locked') });
			return;
		}
		const cell = grid.createDiv({ cls: `sheiko-pokedex-cell${seen ? ' is-caught' : ' is-unseen'}` });
		if (data.partner === p.dex) cell.addClass('is-partner');
		renderBadge(cell, p, seen, 'small');
		cell.createDiv({ cls: 'sheiko-pokedex-num', text: dexLabel(p.dex) });
		if (!seen) {
			// Unseen: the number only. No name, types, tier or label (#25's no-leak rule).
			cell.createDiv({ cls: 'sheiko-pokedex-name', text: '???' });
			return;
		}
		const c = data.caught[String(p.dex)];
		const lv = data.mons[String(p.dex)]?.level ?? START_LEVEL;
		cell.createDiv({ cls: 'sheiko-pokedex-name', text: speciesName(p) });
		cell.createDiv({ cls: 'sheiko-pokedex-cell-level', text: t('Lv {level}', { level: lv }) });
		renderTypes(cell, p);
		// Current moves under the card: the last 4 learned by this level (Sheikh, 2026-10-12).
		const moves = cell.createEl('ul', { cls: 'sheiko-pokedex-moves' });
		for (const m of currentMoves(p, lv)) moves.createEl('li', { text: moveName(m) });
		if (c && c.count > 1) cell.createDiv({ cls: 'sheiko-pokedex-count', text: `×${c.count}` });
		cell.setAttr('aria-label', t('{name}, level {lv}, {tier}. Click for details.', { name: speciesName(p), lv, tier: tierLabel(p.tier) }));
		cell.setAttr('role', 'button');
		cell.tabIndex = 0;
		const open = () => this.host.openDetail(p.dex);
		cell.addEventListener('click', open);
		cell.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				open();
			}
		});
	}

	/**
	 * The partner is the main visual (Sheikh, 2026-10-12): a large card with a 2× sprite,
	 * level and XP, current moves, the next move and what it evolves into.
	 */
	private renderPartner(parent: HTMLElement, data: PokedexData): void {
		const p = data.partner !== null ? speciesByDex(data.partner) : undefined;
		const hasCaught = Object.keys(data.caught).length > 0;
		const panel = parent.createDiv({ cls: `sheiko-pokedex-partner${p ? ' is-hero' : ''}` });
		if (!p) {
			panel.createDiv({
				cls: 'sheiko-pokedex-partner-empty',
				text: hasCaught
					? t('No partner yet. Choose one to start earning XP from your closes.')
					: t('Catch your first Pokémon, then choose it as your partner to earn XP.'),
			});
			if (hasCaught) {
				const b = panel.createEl('button', { cls: 'mod-cta', text: t('Choose partner') });
				b.addEventListener('click', () => this.host.choosePartner());
			}
			return;
		}

		const mon = data.mons[String(p.dex)] ?? { level: START_LEVEL, xp: 0 };
		const art = panel.createDiv({ cls: 'sheiko-pokedex-hero-art' });
		renderBadge(art, p, true, 'hero');

		const info = panel.createDiv({ cls: 'sheiko-pokedex-hero-info' });
		info.createDiv({ cls: 'sheiko-pokedex-hero-label', text: t('Your partner') });
		const title = info.createDiv({ cls: 'sheiko-pokedex-hero-title' });
		title.createSpan({ cls: 'sheiko-pokedex-hero-name', text: speciesName(p) });
		title.createSpan({ cls: 'sheiko-pokedex-hero-level', text: t('Lv {level}', { level: mon.level }) });
		info.createDiv({ cls: `sheiko-pokedex-tier tier-${p.tier}`, text: `${dexLabel(p.dex)} · ${tierLabel(p.tier)}` });
		renderTypes(info, p);
		renderXpBar(info, mon.xp, xpToNext(mon.level));

		const moves = info.createDiv({ cls: 'sheiko-pokedex-hero-moves' });
		for (const m of currentMoves(p, mon.level)) moves.createSpan({ cls: 'sheiko-pokedex-hero-move', text: moveName(m) });
		const next = nextMove(p, mon.level);
		const facts: string[] = [
			next ? t('Next move: {name} at Lv {level}', { name: moveName(next), level: next.level }) : t('All moves learned'),
		];
		facts.push(evolutionHint(p.dex, mon, data.stones, data.tradeItems, speciesUpTo(data.unlockedGen)));
		info.createDiv({ cls: 'sheiko-pokedex-hero-facts', text: facts.join(' · ') });

		const buttons = info.createDiv({ cls: 'sheiko-pokedex-hero-buttons' });
		const details = buttons.createEl('button', { text: t('Details') });
		details.addEventListener('click', () => this.host.openDetail(p.dex));
		const change = buttons.createEl('button', { text: t('Change partner') });
		change.addEventListener('click', () => this.host.choosePartner());

		// 1.5.0 (#31): hover or keyboard focus on the card plays a short animation.
		this.animator = new PartnerAnimator({
			panel,
			art,
			types: p.types,
			colour: typeColour(p.types[0] ?? 'normal'),
			getMode: () => this.host.getData().settings.partnerAnimation,
		});
	}
}
