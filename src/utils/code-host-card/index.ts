import { cnbPlatform } from "./cnb";
import { githubPlatform } from "./github";
import type {
	CodeHostCardData,
	CodeHostCardPlatformDefinition,
	CodeHostCardResolution,
	CodeHostCardTarget,
	CodeHostCardType,
} from "./types";

export type {
	CodeHostCardData,
	CodeHostCardPlatformDefinition,
	CodeHostCardResolution,
	CodeHostCardResolutionFailure,
	CodeHostCardResolutionSuccess,
	CodeHostCardTarget,
	CodeHostCardType,
} from "./types";

/**
 * 代码托管平台注册表。
 * 新增平台：在本目录新增平台定义文件，并在此处注册；
 * 渲染层、指令注册与数据缓存键会自动使用注册表中的平台。
 */
export type CodeHostPlatform = "github" | "cnb";

export const CODE_HOST_PLATFORM_IDS: readonly CodeHostPlatform[] = [
	"github",
	"cnb",
];

export const CODE_HOST_CARD_PLATFORMS: Record<
	CodeHostPlatform,
	CodeHostCardPlatformDefinition
> = {
	github: githubPlatform,
	cnb: cnbPlatform,
};

export const CODE_HOST_CARD_TYPES: readonly CodeHostCardType[] = [
	"repo",
	"issue",
	"pr",
	"release",
	"commit",
	"user",
];

export function getCodeHostCardPlatform(
	platform: CodeHostPlatform,
): CodeHostCardPlatformDefinition {
	return CODE_HOST_CARD_PLATFORMS[platform];
}

export function isCodeHostPlatform(value: unknown): value is CodeHostPlatform {
	return typeof value === "string" && value in CODE_HOST_CARD_PLATFORMS;
}

function getProperty(
	properties: Record<string, unknown>,
	key: string,
): string | undefined {
	const value = properties[key];
	if (typeof value !== "string") return undefined;
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : undefined;
}

export function isValidCodeHostCardRepository(
	platform: CodeHostPlatform,
	repo: unknown,
): repo is string {
	if (typeof repo !== "string") return false;
	return getCodeHostCardPlatform(platform).repositoryPattern.test(repo);
}

export function isValidCodeHostCardUser(
	platform: CodeHostPlatform,
	user: unknown,
): user is string {
	if (typeof user !== "string") return false;
	return getCodeHostCardPlatform(platform).userPattern.test(user);
}

export function resolveCodeHostCardTarget(
	platform: CodeHostPlatform,
	properties: Record<string, unknown>,
): CodeHostCardResolution {
	const definition = getCodeHostCardPlatform(platform);
	const rawType = getProperty(properties, "type");
	const type = (rawType ?? "repo").toLowerCase() as CodeHostCardType;
	if (!CODE_HOST_CARD_TYPES.includes(type)) {
		return {
			ok: false,
			message: `Unsupported card type "${rawType}". Supported types: ${CODE_HOST_CARD_TYPES.join(", ")}.`,
		};
	}

	if (type === "user") {
		const user = getProperty(properties, "user");
		if (!isValidCodeHostCardUser(platform, user)) {
			return {
				ok: false,
				message: `Invalid user. ("user" attribute must be a valid ${definition.label} user or organization.)`,
			};
		}
		return {
			ok: true,
			target: { type, user },
			key: `${platform}:user:${user.toLowerCase()}`,
		};
	}

	const repo = getProperty(properties, "repo");
	if (!isValidCodeHostCardRepository(platform, repo)) {
		return {
			ok: false,
			message: `Invalid repository. ("repo" attribute must be a valid ${definition.label} repository path.)`,
		};
	}

	if (type === "repo") {
		return {
			ok: true,
			target: { type, repo },
			key: `${platform}:repo:${repo.toLowerCase()}`,
		};
	}

	if (type === "issue" || type === "pr") {
		const number = getProperty(properties, "number");
		if (!number || !/^[1-9]\d*$/.test(number)) {
			return {
				ok: false,
				message: `Invalid number. ("number" attribute must be a positive integer for "${type}" cards.)`,
			};
		}
		return {
			ok: true,
			target: { type, repo, number },
			key: `${platform}:${type}:${repo.toLowerCase()}#${number}`,
		};
	}

	if (type === "release") {
		const tag = getProperty(properties, "tag");
		return {
			ok: true,
			target: { type, repo, tag },
			key: `${platform}:release:${repo.toLowerCase()}@${tag === undefined ? "latest" : `tag:${tag}`}`,
		};
	}

	const ref = getProperty(properties, "ref");
	return {
		ok: true,
		target: { type: "commit", repo, ref },
		key: `${platform}:commit:${repo.toLowerCase()}@${ref === undefined ? "HEAD" : `ref:${ref}`}`,
	};
}

export function getCodeHostCardUrl(
	platform: CodeHostPlatform,
	target: CodeHostCardTarget,
	data: CodeHostCardData | null,
): string {
	return getCodeHostCardPlatform(platform).getResourceUrl(target, data);
}

export function getCodeHostCardAvatarUrl(
	platform: CodeHostPlatform,
	target: CodeHostCardTarget,
	data: CodeHostCardData | null,
): string | null {
	return getCodeHostCardPlatform(platform).getAvatarUrl(target, data);
}

/** 紧凑计数（如 1.2K / 3.4M），去掉英文字符计数里的窄不换行空格 */
export function formatCount(value: number): string {
	return Intl.NumberFormat("en-us", {
		notation: "compact",
		maximumFractionDigits: 1,
	})
		.format(value)
		.replaceAll("\u202f", "");
}

export function formatCardDate(value: unknown): string {
	if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(value))
		return "—";
	return value.slice(0, 10);
}
