import type {
	CodeHostCardData,
	CodeHostCardPlatformDefinition,
	CodeHostCardTarget,
} from "./types";

const BASE_URL = "https://cnb.cool";

function encodePath(value: string): string {
	return value.split("/").map(encodeURIComponent).join("/");
}

function getOwnerNamespace(repo: string): string {
	const index = repo.lastIndexOf("/");
	return index === -1 ? repo : repo.slice(0, index);
}

function getResourceUrl(
	target: CodeHostCardTarget,
	data: CodeHostCardData | null,
): string {
	const repo = target.repo ? encodePath(target.repo) : "";
	switch (target.type) {
		case "repo":
			return `${BASE_URL}/${repo}`;
		case "user":
			return `${BASE_URL}/${encodePath(target.user ?? "")}`;
		case "issue":
			return `${BASE_URL}/${repo}/-/issues/${target.number ?? ""}`;
		case "pr":
			return `${BASE_URL}/${repo}/-/pulls/${target.number ?? ""}`;
		case "release": {
			if (typeof data?.url === "string" && data.url.length > 0) return data.url;
			const tagPath = target.tag
				? `/tag/${encodeURIComponent(target.tag)}`
				: "";
			return `${BASE_URL}/${repo}/-/releases${tagPath}`;
		}
		case "commit": {
			if (typeof data?.url === "string" && data.url.length > 0) return data.url;
			if (target.ref) {
				return `${BASE_URL}/${repo}/-/commit/${encodeURIComponent(target.ref)}`;
			}
			return `${BASE_URL}/${repo}/-/commits`;
		}
	}
}

function getAvatarUrl(
	target: CodeHostCardTarget,
	data: CodeHostCardData | null,
): string | null {
	if (typeof data?.avatarUrl === "string" && data.avatarUrl.length > 0) {
		return data.avatarUrl;
	}
	if (target.type === "repo" && target.repo) {
		return `${BASE_URL}/${encodePath(getOwnerNamespace(target.repo))}/-/logos/s`;
	}
	if (target.type === "user" && target.user) {
		return `${BASE_URL}/${encodePath(target.user)}/-/logos/s`;
	}
	return null;
}

export const cnbPlatform: CodeHostCardPlatformDefinition = {
	label: "CNB",
	logoClass: "cnb-logo",
	repositoryPattern: /^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)+$/,
	userPattern: /^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/,
	getResourceUrl,
	getAvatarUrl,
};
