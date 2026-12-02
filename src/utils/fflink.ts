import type { FFLink, FriendLink } from "@/types/friendsConfig";

export function isHttpUrl(value: unknown): value is string {
	return (
		typeof value === "string" &&
		/^https?:\/\//i.test(value) &&
		URL.canParse(value)
	);
}

function isFFLink(value: unknown): value is FFLink {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return false;
	}

	const link = value as Partial<FFLink>;
	return (
		typeof link.title === "string" &&
		link.title.trim().length > 0 &&
		isHttpUrl(link.imgurl) &&
		typeof link.desc === "string" &&
		link.desc.trim().length > 0 &&
		isHttpUrl(link.siteurl) &&
		(link.tags === undefined ||
			(Array.isArray(link.tags) &&
				link.tags.every((tag) => typeof tag === "string")))
	);
}

export function isFFLinkArray(value: unknown): value is FFLink[] {
	return Array.isArray(value) && value.every(isFFLink);
}

export function toFriendLinks(links: FFLink[]): FriendLink[] {
	return links.map(({ title, imgurl, desc, siteurl, tags }) => ({
		title,
		imgurl,
		desc,
		siteurl,
		tags: tags ?? [],
		weight: 0,
		enabled: true,
	}));
}

export class FFLinkHttpError extends Error {
	constructor(
		readonly status: number,
		readonly retryAfter: string | null,
	) {
		super(`HTTP ${status}`);
	}
}

export async function fetchFFLinks(
	url: string,
	signal?: AbortSignal,
): Promise<FFLink[]> {
	const timeout = AbortSignal.timeout(5000);
	const response = await fetch(url, {
		headers: { Accept: "application/json" },
		credentials: "omit",
		cache: "no-cache",
		signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
	});
	if (!response.ok) {
		throw new FFLinkHttpError(
			response.status,
			response.headers.get("Retry-After"),
		);
	}

	const data: unknown = await response.json();
	// 整批校验，合法的空数组也可用于更新列表。
	if (!isFFLinkArray(data)) throw new Error("Invalid FFLink response");
	return data;
}
