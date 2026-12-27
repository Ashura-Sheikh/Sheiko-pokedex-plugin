import { App, Modal } from 'obsidian';
import { Draw } from '../rarity';
import { XpGain, formatCount } from '../store';
import { learnedText, speciesByDex } from '../progression';
import { Species, StoneKind, TradeItemKind } from '../species';
import { speciesName, stoneLabel, t, tradeItemLabel } from '../i18n';
import { dexLabel, renderBadge, renderTypes, tierLabel } from './art';

export interface RewardInfo {
	draw: Draw;
	duplicate: boolean;
	count: number;
	taskName: string;
	xp: XpGain | null;
	stone: StoneKind | null;
	/** Trade Items this close found (2.0.0). */
	items: TradeItemKind[];
}

/** The partner shown by the caught Pokémon (2.1.0, #56): a mini sprite that hops once, or stays still. */
export interface RewardPartner {
	species: Species;
	view: 'still' | 'hop';
}

export class RewardModal extends Modal {
	constructor(
		app: App,
		private info: RewardInfo,
		private openPokedex: () => void,
		/** null: no partner, or the Status bar partner setting is Hidden. */
		private partner: RewardPartner | null = null,
		/** Called once when the window closes (2.1.0: the status bar move waits for this). */
		private onClosed: (() => void) | null = null,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		const { draw, duplicate, count, taskName, xp, stone, items } = this.info;
		const s = draw.species;
		contentEl.addClass('sheiko-pokedex-reward');
		contentEl.createEl('p', { cls: 'sheiko-pokedex-reward-task', text: t('Closed: {task}', { task: taskName }) });
		const art = contentEl.createDiv({ cls: 'sheiko-pokedex-reward-art' });
		renderBadge(art, s, true, 'large');
		if (this.partner) {
			const p = this.partner;
			const mini = art.createDiv({ cls: `sheiko-pokedex-reward-partner${p.view === 'hop' ? ' is-hop' : ''}` });
			mini.setAttr('aria-label', t('Your partner, {name}', { name: speciesName(p.species) }));
			renderBadge(mini, p.species, true, 'mini');
		}
		contentEl.createEl('h2', { text: t('You caught {name}!', { name: speciesName(s) }) });
		contentEl.createEl('p', {
			cls: `sheiko-pokedex-tier tier-${draw.tier}`,
			text: `${dexLabel(s.dex)} · ${tierLabel(draw.tier)}`,
		});
		renderTypes(contentEl, s);
		const avg = Math.round(draw.average * 10) / 10;
		const why = [t('{closes} closes, average {avg}', { closes: formatCount(draw.closes), avg })];
		if (draw.boost > 0) why.push(t('daily boost +{boost}', { boost: draw.boost }));
		why.push(t('score {score}/8', { score: draw.score }));
		contentEl.createEl('p', { cls: 'sheiko-pokedex-why', text: why.join(' · ') });
		if (duplicate) {
			contentEl.createEl('p', {
				cls: 'sheiko-pokedex-dup',
				text: xp
					? t('Already caught: you now have {count}. Bonus XP for your partner.', { count })
					: t('Already caught: you now have {count}.', { count }),
			});
		}
		if (xp) {
			const partnerSpecies = speciesByDex(xp.dex);
			const name = partnerSpecies ? speciesName(partnerSpecies) : t('Your partner');
			const up = xp.toLevel > xp.fromLevel ? t(' · grew to Lv {level}!', { level: xp.toLevel }) : '';
			contentEl.createEl('p', {
				cls: 'sheiko-pokedex-xp-line',
				text: t('{name} +{gain} XP{up}{learned}', { name, gain: xp.gained, up, learned: learnedText(xp) }),
			});
		} else {
			contentEl.createEl('p', { cls: 'sheiko-pokedex-why', text: t('Choose a partner in the Pokedex to earn XP from your closes.') });
		}
		if (stone) {
			contentEl.createEl('p', { cls: 'sheiko-pokedex-stone-found', text: t('You found a {item}!', { item: stoneLabel(stone) }) });
		}
		for (const k of items) {
			contentEl.createEl('p', { cls: 'sheiko-pokedex-stone-found', text: t('You found a {item}!', { item: tradeItemLabel(k) }) });
		}
		const buttons = contentEl.createDiv({ cls: 'modal-button-container' });
		buttons.createEl('button', { text: t('Open Pokedex') }).addEventListener('click', () => {
			this.close();
			this.openPokedex();
		});
		const ok = buttons.createEl('button', { cls: 'mod-cta', text: t('Nice') });
		ok.addEventListener('click', () => this.close());
		window.setTimeout(() => ok.focus(), 0);
	}

	onClose(): void {
		this.contentEl.empty();
		const done = this.onClosed;
		this.onClosed = null;
		done?.();
	}
}
