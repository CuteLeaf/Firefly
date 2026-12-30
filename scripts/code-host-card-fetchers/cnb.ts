import type {
	CodeHostCardData,
	CodeHostCardTarget,
} from "../../src/utils/code-host-card/index";
import {
	type CodeHostCardFetcherMap,
	firstLine,
	NonPublicRepositoryError,
	normalizeText,
	requireNumber,
	requireRepo,
	requireUser,
	shortSha,
	stripRefsHeads,
	toNumber,
	toNumberString,
} from "./shared";

const CNB_BASE_URL = "https://cnb.cool";

function encodePath(value: string): string {
	return value.split("/").map(encodeURIComponent).join("/");
}

function getOwnerNamespace(repo: string): string {
	const index = repo.lastIndexOf("/");
	return index === -1 ? repo : repo.slice(0, index);
}

async function fetchCnbJson<T = unknown>(pathname: string): Promise<T> {
	const response = await fetch(`${CNB_BASE_URL}${pathname}`, {
		headers: {
			Accept: "application/json",
			"User-Agent": "Firefly-CodeHost-Cards",
		},
		signal: AbortSignal.timeout(10000),
	});
	if (!response.ok) {
		throw new Error(
			`CNB returned ${response.status}${response.statusText ? ` ${response.statusText}` : ""}`,
		);
	}
	return (await response.json()) as T;
}

async function fetchRepo(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const repo = requireRepo(target);
	const data = await fetchCnbJson<Record<string, any>>(`/${encodePath(repo)}`);
	if (
		typeof data.visibility_level === "string" &&
		data.visibility_level.toLowerCase() !== "public"
	) {
		throw new NonPublicRepositoryError(
			`CNB repository ${repo} is not public; refusing to cache card data`,
		);
	}
	return {
		description: normalizeText(data.description),
		language:
			normalizeText(data.languages?.language) ?? normalizeText(data.language),
		license: normalizeText(data.license),
		stars: toNumber(data.star_count),
		forks: toNumber(data.fork_count),
		avatarUrl: `${CNB_BASE_URL}/${encodePath(getOwnerNamespace(repo))}/-/logos/s`,
	};
}

async function fetchIssue(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const repo = requireRepo(target);
	const number = requireNumber(target);
	const data = await fetchCnbJson<Record<string, any>>(
		`/${encodePath(repo)}/-/issues/${encodeURIComponent(number)}`,
	);
	return {
		title: normalizeText(data.title),
		state: normalizeText(data.state),
		author:
			normalizeText(data.author?.username) ??
			normalizeText(data.author?.nickname),
		comments: toNumber(data.comment_count),
		number: toNumberString(data.number) ?? number,
		date: normalizeText(data.created_at),
	};
}

async function fetchPullRequest(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const repo = requireRepo(target);
	const number = requireNumber(target);
	const data = await fetchCnbJson<Record<string, any>>(
		`/${encodePath(repo)}/-/pulls/${encodeURIComponent(number)}`,
	);
	const merged = data.is_merged === true || data.is_force_merged === true;
	return {
		title: normalizeText(data.title),
		state: merged ? "merged" : normalizeText(data.state),
		author:
			normalizeText(data.author?.username) ??
			normalizeText(data.author?.nickname),
		number: toNumberString(data.number) ?? number,
		headRef: stripRefsHeads(data.head?.ref),
		baseRef: stripRefsHeads(data.base?.ref),
		date: normalizeText(data.created_at),
	};
}

async function fetchRelease(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const repo = requireRepo(target);
	const releases = await fetchCnbJson<unknown>(
		`/${encodePath(repo)}/-/releases`,
	);
	if (!Array.isArray(releases)) {
		throw new Error("CNB releases response is not an array");
	}
	const list = releases as Array<Record<string, any>>;
	const release = target.tag
		? list.find((item) => normalizeText(item.tag_name) === target.tag)
		: (list.find((item) => item.is_latest === true) ?? list[0]);
	if (!release) {
		throw new Error(
			`CNB release not found${target.tag ? ` for tag ${target.tag}` : ""}`,
		);
	}
	const tag = normalizeText(release.tag_name);
	if (!tag) throw new Error("CNB release has no tag_name");
	return {
		title: normalizeText(release.name) ?? tag,
		tag,
		author:
			normalizeText(release.author?.username) ??
			normalizeText(release.author?.nickname),
		date: normalizeText(release.published_at),
		prerelease: release.prerelease === true,
		url: `${CNB_BASE_URL}/${encodePath(repo)}/-/releases/tag/${encodeURIComponent(tag)}`,
	};
}

async function fetchCommit(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const repo = requireRepo(target);
	const data = await fetchCnbJson<Record<string, any>>(
		`/${encodePath(repo)}/-/git/commits/${encodeURIComponent(target.ref ?? "HEAD")}`,
	);
	const sha = normalizeText(data.sha);
	return {
		sha,
		shortSha: shortSha(sha),
		message: firstLine(data.commit?.message),
		author:
			normalizeText(data.author?.nickname) ??
			normalizeText(data.author?.username) ??
			normalizeText(data.commit?.author?.name),
		date: normalizeText(data.commit?.author?.date),
		url: sha ? `${CNB_BASE_URL}/${encodePath(repo)}/-/commit/${sha}` : null,
	};
}

async function fetchUser(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const user = requireUser(target);
	const data = await fetchCnbJson<Record<string, any>>(`/${encodePath(user)}`);
	return {
		name: normalizeText(data.remark) ?? normalizeText(data.name) ?? user,
		avatarUrl: `${CNB_BASE_URL}/${encodePath(user)}/-/logos/s`,
		description: normalizeText(data.description),
		repos: toNumber(data.all_sub_repo_count) ?? toNumber(data.sub_repo_count),
		followers: toNumber(data.follow_count),
	};
}

export const cnbCodeHostFetchers: CodeHostCardFetcherMap = {
	repo: fetchRepo,
	issue: fetchIssue,
	pr: fetchPullRequest,
	release: fetchRelease,
	commit: fetchCommit,
	user: fetchUser,
};
