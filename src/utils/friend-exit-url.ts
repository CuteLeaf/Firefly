import { url } from "./url-utils";

export function getFriendExitUrl(destination: string): string {
	const query = new URLSearchParams({ url: destination });
	return `${url("/friends/leave/")}?${query}`;
}

export function parseFriendExitDestination(search: string): URL | null {
	const destination = new URLSearchParams(search).get("url");
	if (
		!destination ||
		!/^https?:\/\//i.test(destination) ||
		!URL.canParse(destination)
	) {
		return null;
	}

	const target = new URL(destination);
	// 拒绝包含登录凭据的网址，避免用户名被误认为目标站点。
	return target.username || target.password ? null : target;
}
