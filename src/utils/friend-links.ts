import { friendsPageConfig, getEnabledFriends } from "@/config";
import type { FriendLink } from "@/types/friendsConfig";
import {
	fetchFFLinks,
	isHttpUrl,
	normalizeAvatarOrigins,
	toFriendLinks,
} from "./fflink";

type FriendsSnapshot = {
	items: FriendLink[];
	fetchedAt?: number;
	refresh?: {
		url: string;
		cacheTTL: number;
		randomizeSort: boolean;
		avatarOrigins: string[];
	};
};

function getRemoteFriendsUrl(): string {
	const remote = friendsPageConfig.remote;
	// 开发时可覆盖构建快照的地址，供本地联调使用。
	const devUrl = import.meta.env.DEV
		? import.meta.env.REMOTE_FRIEND_LINKS_URL?.trim()
		: undefined;
	return devUrl || (remote?.enable ? remote.url.trim() : "");
}

export async function resolveFriendsSnapshot(): Promise<FriendsSnapshot> {
	const remote = friendsPageConfig.remote;
	const url = getRemoteFriendsUrl();
	if (!url) return { items: getEnabledFriends() };

	const avatarOrigins = normalizeAvatarOrigins(remote?.avatarOrigins ?? []);
	let refresh: FriendsSnapshot["refresh"];
	if (remote?.enable && remote.dynamic && isHttpUrl(url)) {
		const endpoint = new URL(url);
		// 查询串或片段可能包含凭据。保留完整构建请求，不将其写入 HTML。
		if (
			!endpoint.username &&
			!endpoint.password &&
			!endpoint.search &&
			!endpoint.hash
		) {
			const ttl = remote.cacheTTL;
			refresh = {
				url: endpoint.href,
				cacheTTL:
					typeof ttl === "number" && Number.isFinite(ttl) && ttl > 0
						? ttl
						: 300,
				randomizeSort: friendsPageConfig.randomizeSort === true,
				avatarOrigins,
			};
		}
	}

	try {
		const links = await fetchFFLinks(url);
		return {
			items: getEnabledFriends(toFriendLinks(links, avatarOrigins)),
			fetchedAt: Date.now(),
			refresh,
		};
	} catch (error) {
		console.warn("[Remote Friends] Failed to fetch remote links:", error);
		return { items: getEnabledFriends(), refresh };
	}
}

// 保留只需要友链列表的原有调用方式。
export async function resolveFriends(): Promise<FriendLink[]> {
	return (await resolveFriendsSnapshot()).items;
}
