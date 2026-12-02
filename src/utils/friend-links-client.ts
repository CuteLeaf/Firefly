import type { FFLink, FriendLink } from "@/types/friendsConfig";
import {
	FFLinkHttpError,
	fetchFFLinks,
	isFFLinkArray,
	toFriendLinks,
} from "./fflink";

type CachedLinks = { version: 1; fetchedAt: number; links: FFLink[] };
type Subscriber = (links: FFLink[]) => void;

const cachePrefix = "firefly:fflink:v1:";
const memoryCache = new Map<string, CachedLinks>();
const memoryRetry = new Map<string, number>();
const pending = new Map<string, Set<Subscriber>>();

function readStorage(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function writeStorage(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		// 存储不可用或已满时，仍可在当前页面的内存中使用数据。
	}
}

function readCache(url: string): CachedLinks | undefined {
	const memory = memoryCache.get(url);
	const stored = readStorage(`${cachePrefix}${url}`);
	if (!stored) return memory;

	try {
		const entry: Partial<CachedLinks> | null = JSON.parse(stored);
		if (
			entry?.version === 1 &&
			typeof entry.fetchedAt === "number" &&
			Number.isFinite(entry.fetchedAt) &&
			entry.fetchedAt > 0 &&
			entry.fetchedAt <= Date.now() &&
			entry.fetchedAt > (memory?.fetchedAt ?? 0) &&
			isFFLinkArray(entry.links)
		) {
			return { version: 1, fetchedAt: entry.fetchedAt, links: entry.links };
		}
	} catch {
		// 损坏的缓存不影响快照和请求。
	}
	return memory;
}

function retryKey(url: string): string {
	return `${cachePrefix}retry:${url}`;
}

function isCoolingDown(url: string, now: number): boolean {
	const stored = Number(readStorage(retryKey(url)));
	return (
		(memoryRetry.get(url) ?? 0) > now ||
		(Number.isFinite(stored) && stored > now)
	);
}

function rememberRetryAfter(url: string, header: string | null): void {
	const now = Date.now();
	const value = header?.trim() ?? "";
	const deadline = /^\d+$/.test(value)
		? now + Number(value) * 1000
		: Date.parse(value);
	const retryAt = Number.isFinite(deadline) ? deadline : now + 30_000;
	memoryRetry.set(url, retryAt);
	writeStorage(retryKey(url), String(retryAt));
}

async function refreshLinks(
	url: string,
	subscribers: Set<Subscriber>,
): Promise<void> {
	try {
		const links = await fetchFFLinks(url);
		const entry: CachedLinks = { version: 1, fetchedAt: Date.now(), links };
		memoryCache.set(url, entry);
		writeStorage(`${cachePrefix}${url}`, JSON.stringify(entry));
		for (const subscriber of subscribers) subscriber(links);
	} catch (error) {
		if (error instanceof FFLinkHttpError && error.status === 429) {
			rememberRetryAfter(url, error.retryAfter);
		}
		// 出错时让正在显示的快照或缓存继续可用。
	} finally {
		pending.delete(url);
	}
}

function subscribe(url: string, subscriber: Subscriber): () => void {
	let subscribers = pending.get(url);
	if (!subscribers) {
		subscribers = new Set();
		pending.set(url, subscribers);
		void refreshLinks(url, subscribers);
	}
	const activeSubscribers = subscribers;
	activeSubscribers.add(subscriber);
	// 离开页面仅取消本实例订阅。短时间返回时可复用同一请求。
	return () => activeSubscribers.delete(subscriber);
}

function readCardTags(card: HTMLElement): string[] {
	return JSON.parse(card.dataset.tags ?? "[]");
}

class FriendFilter extends HTMLElement {
	private selectedTag: string | null = null;

	connectedCallback(): void {
		this.addEventListener("click", this.handleClick);
		this.addEventListener("input", this.handleInput);
	}

	disconnectedCallback(): void {
		this.removeEventListener("click", this.handleClick);
		this.removeEventListener("input", this.handleInput);
	}

	private readonly handleInput = (): void => this.applyFilters();

	private readonly handleClick = (event: Event): void => {
		const target = event.target;
		if (!(target instanceof Element)) return;
		const button = target.closest<HTMLButtonElement>(
			"button[data-tag], button[data-all-tags]",
		);
		if (!button) return;

		this.selectedTag = button.dataset.tag ?? null;
		this.updateActiveTag();
		this.applyFilters();
	};

	private updateActiveTag(): void {
		for (const button of this.querySelectorAll<HTMLButtonElement>(
			"button[data-tag], button[data-all-tags]",
		)) {
			button.toggleAttribute(
				"data-active",
				(button.dataset.tag ?? null) === this.selectedTag,
			);
		}
	}

	updateTags(tags: string[], template: HTMLButtonElement): void {
		const list = this.querySelector("[data-friend-tag-list]");
		const all = list?.querySelector("[data-all-tags]");
		if (!list || !all) return;
		if (this.selectedTag !== null && !tags.includes(this.selectedTag))
			this.selectedTag = null;

		const buttons = tags.map((tag) => {
			const button = template.cloneNode(true) as HTMLButtonElement;
			button.dataset.tag = tag;
			button.textContent = tag;
			return button;
		});
		list.replaceChildren(all, ...buttons);
		this.updateActiveTag();
		this.applyFilters();
	}

	private applyFilters(): void {
		const container = this.closest("[data-friends-list]");
		if (!container) return;

		const input = this.querySelector<HTMLInputElement>("[data-search]");
		const query = (input?.value || "").toLowerCase().trim();
		const cards = container.querySelectorAll<HTMLElement>(".friend-card");
		let hasVisible = false;

		for (const card of cards) {
			const tags = readCardTags(card);
			const name = (
				card.querySelector("[data-friend-title]")?.textContent || ""
			).toLowerCase();
			const desc = (
				card.querySelector("[data-friend-desc]")?.textContent || ""
			).toLowerCase();
			const tagMatch =
				this.selectedTag === null || tags.includes(this.selectedTag);
			const searchMatch =
				!query ||
				name.includes(query) ||
				desc.includes(query) ||
				tags.some((tag) => tag.toLowerCase().includes(query));
			const visible = tagMatch && searchMatch;
			card.style.display = visible ? "" : "none";
			card.classList.toggle("animate-fade-in-up", visible);
			hasVisible ||= visible;
		}

		const empty = container.querySelector(".friends-empty");
		const noMatches = cards.length > 0 && !hasVisible;
		empty?.classList.toggle("hidden", !noMatches);
		empty?.classList.toggle("flex", noMatches);
	}
}

function renderCard(
	item: FriendLink,
	template: HTMLAnchorElement,
): HTMLAnchorElement {
	const card = template.cloneNode(true) as HTMLAnchorElement;
	const avatar = card.querySelector<HTMLImageElement>("[data-friend-avatar]");
	const title = card.querySelector("[data-friend-title]");
	const desc = card.querySelector<HTMLElement>("[data-friend-desc]");
	const badges = card.querySelector("[data-friend-badges]");
	const badgeTemplate = badges?.firstElementChild;
	const tags = item.tags ?? [];

	card.href = item.siteurl;
	card.dataset.tags = JSON.stringify(tags);
	if (avatar) {
		avatar.src = item.imgurl;
		avatar.alt = item.title;
	}
	if (title) title.textContent = item.title;
	if (desc) {
		desc.textContent = item.desc;
		desc.title = item.desc;
	}
	if (badges && badgeTemplate) {
		badges.replaceChildren(
			...tags.slice(0, 3).map((tag) => {
				const badge = badgeTemplate.cloneNode(true);
				badge.textContent = tag;
				return badge;
			}),
		);
	}
	return card;
}

function sameCards(
	grid: HTMLElement,
	items: FriendLink[],
	randomize: boolean,
): boolean {
	const cards = Array.from(
		grid.querySelectorAll<HTMLElement>(".friend-card"),
		(card) =>
			JSON.stringify([
				card.getAttribute("href"),
				card.querySelector("img")?.getAttribute("src"),
				card.querySelector("[data-friend-title]")?.textContent,
				card.querySelector("[data-friend-desc]")?.getAttribute("title"),
				readCardTags(card),
			]),
	);
	const updated = items.map(({ siteurl, imgurl, title, desc, tags }) =>
		JSON.stringify([siteurl, imgurl, title, desc, tags]),
	);
	// 随机排序只在数据发生变化时运行，避免每次刷新打乱原有卡片。
	if (randomize) {
		cards.sort();
		updated.sort();
	}
	return (
		cards.length === updated.length &&
		cards.every((card, index) => card === updated[index])
	);
}

class RemoteFriends extends HTMLElement {
	private unsubscribe?: () => void;

	connectedCallback(): void {
		// Swup 插入缓存页面时，子元素可能尚未完成自定义元素升级。
		queueMicrotask(() => {
			if (this.isConnected) this.refresh();
		});
	}

	disconnectedCallback(): void {
		this.unsubscribe?.();
		this.unsubscribe = undefined;
	}

	private refresh(): void {
		const url = this.dataset.remoteUrl;
		if (!url || this.unsubscribe) return;

		const now = Date.now();
		const snapshotAt = Number(this.dataset.snapshotAt) || 0;
		const cacheTTL = Number(this.dataset.cacheTtl) * 1000;
		const cached = readCache(url);
		if (cached && cached.fetchedAt > snapshotAt) {
			this.renderLinks(cached.links);
			if (now - cached.fetchedAt < cacheTTL) return;
		}
		if (isCoolingDown(url, now)) return;
		this.unsubscribe = subscribe(url, (links) => this.renderLinks(links));
	}

	private renderLinks(links: FFLink[]): void {
		const grid = this.querySelector<HTMLElement>("[data-friend-grid]");
		const empty = this.querySelector<HTMLElement>("[data-friend-list-empty]");
		const filter = this.querySelector<FriendFilter>("friend-filter");
		const cardTemplate = this.querySelector<HTMLTemplateElement>(
			"[data-friend-card-template]",
		)?.content.firstElementChild;
		const tagTemplate = this.querySelector<HTMLTemplateElement>(
			"[data-friend-tag-template]",
		)?.content.firstElementChild;
		if (
			!grid ||
			!empty ||
			!filter ||
			!(cardTemplate instanceof HTMLAnchorElement) ||
			!(tagTemplate instanceof HTMLButtonElement)
		)
			return;

		const randomize = this.hasAttribute("data-randomize-sort");
		const items = toFriendLinks(links);
		if (sameCards(grid, items, randomize)) return;
		if (randomize) items.sort(() => Math.random() - 0.5);

		grid.replaceChildren(
			empty,
			...items.map((item) => renderCard(item, cardTemplate)),
		);
		empty.hidden = items.length > 0;
		filter.hidden = items.length === 0;
		const tags = [...new Set(links.flatMap((link) => link.tags ?? []))].sort();
		filter.updateTags(tags, tagTemplate);
	}
}

if (!customElements.get("friend-filter"))
	customElements.define("friend-filter", FriendFilter);
if (!customElements.get("remote-friends"))
	customElements.define("remote-friends", RemoteFriends);
