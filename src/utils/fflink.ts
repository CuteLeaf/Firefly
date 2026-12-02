import type { FFLink, FriendLink } from "@/types/friendsConfig";

// 构建和浏览器使用同一组限制，防止响应解码或渲染消耗过多资源。
export const maxFFLinkBodyBytes: number = 1024 * 1024;
const maxItems = 500;
const maxUrlLength = 2048;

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
		link.title.length <= 256 &&
		link.title.trim().length > 0 &&
		isLinkUrl(link.imgurl) &&
		typeof link.desc === "string" &&
		link.desc.length <= 2048 &&
		isLinkUrl(link.siteurl) &&
		(link.tags === undefined ||
			(Array.isArray(link.tags) &&
				link.tags.length <= 32 &&
				link.tags.every((tag) => typeof tag === "string" && tag.length <= 128)))
	);
}

function isLinkUrl(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length <= maxUrlLength &&
		isHttpUrl(value)
	);
}

export function isFFLinkArray(value: unknown): value is FFLink[] {
	return (
		Array.isArray(value) && value.length <= maxItems && value.every(isFFLink)
	);
}

function getAvatarOrigin(url: string): string | undefined {
	if (!isHttpUrl(url)) return undefined;
	const { protocol, hostname, username, password, origin } = new URL(url);
	const host = hostname.replace(/\.$/, "");
	// 仅接受公网 HTTPS 域名形式。域名的 DNS 和重定向仍由可信图片源负责。
	if (
		protocol !== "https:" ||
		username ||
		password ||
		!host.includes(".") ||
		/^[\d.]+$/.test(host) ||
		/[[\]:]/.test(host) ||
		/\.(?:localhost|local|internal|lan|home|arpa|test|invalid|onion)$/i.test(
			host,
		)
	) {
		return undefined;
	}
	return origin;
}

export function normalizeAvatarOrigins(origins: string[]): string[] {
	return [
		...new Set(
			origins.map(getAvatarOrigin).filter((origin) => origin !== undefined),
		),
	];
}

export function toFriendLinks(
	links: FFLink[],
	avatarOrigins: string[],
): FriendLink[] {
	// 由站点配置授权图片源，远程列表本身无法增加可信来源。
	const trustedOrigins = new Set(avatarOrigins);
	return links.map(({ title, imgurl, desc, siteurl, tags }) => {
		const origin = getAvatarOrigin(imgurl);
		return {
			title,
			imgurl: origin && trustedOrigins.has(origin) ? imgurl : "",
			desc,
			siteurl,
			tags: tags ?? [],
			weight: 0,
			enabled: true,
		};
	});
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
		// 构建请求不得被供应商重定向到另一个地址。
		redirect: "error",
		signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
	});
	if (!response.ok) {
		void response.body?.cancel().catch(() => undefined);
		throw new FFLinkHttpError(
			response.status,
			response.headers.get("Retry-After"),
		);
	}

	const data = await readFFLinkBody(response);
	// 整批校验，合法的空数组也可用于更新列表。
	if (!isFFLinkArray(data)) throw new Error("Invalid FFLink response");
	return data;
}

async function readFFLinkBody(response: Response): Promise<unknown> {
	if (!response.body) throw new Error("Missing FFLink response body");
	if (Number(response.headers.get("Content-Length")) > maxFFLinkBodyBytes) {
		void response.body.cancel().catch(() => undefined);
		throw new Error("FFLink response exceeds 1 MiB");
	}

	const reader = response.body.getReader();
	const decoder = new TextDecoder("utf-8", { fatal: true });
	let size = 0;
	let json = "";
	try {
		// 同时限制解压后的字节数，兼容没有 Content-Length 的响应。
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > maxFFLinkBodyBytes)
				throw new Error("FFLink response exceeds 1 MiB");
			json += decoder.decode(value, { stream: true });
		}
		return JSON.parse(json + decoder.decode());
	} catch (error) {
		void reader.cancel().catch(() => undefined);
		throw error;
	} finally {
		reader.releaseLock();
	}
}
