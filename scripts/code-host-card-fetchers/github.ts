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
	toNumber,
	toNumberString,
} from "./shared";

const GITHUB_API_URL = "https://api.github.com";

function getGithubHeaders(): Record<string, string> {
	const headers: Record<string, string> = {
		Accept: "application/vnd.github+json",
		"X-GitHub-Api-Version": "2022-11-28",
		"User-Agent": "Firefly-CodeHost-Cards",
	};
	const token = process.env.GITHUB_TOKEN?.trim();
	if (token) headers.Authorization = `Bearer ${token}`;
	return headers;
}

async function fetchGithubJson(pathname: string): Promise<any> {
	const response = await fetch(`${GITHUB_API_URL}${pathname}`, {
		headers: getGithubHeaders(),
		signal: AbortSignal.timeout(8000),
	});
	if (!response.ok) {
		throw new Error(
			`GitHub API returned ${response.status}${response.statusText ? ` ${response.statusText}` : ""}`,
		);
	}
	return response.json();
}

const publicRepoCache = new Map<string, Promise<any>>();

async function getPublicGithubRepo(owner: string, name: string): Promise<any> {
	const key = `${owner}/${name}`.toLowerCase();
	let pending = publicRepoCache.get(key);
	if (!pending) {
		pending = fetchGithubJson(
			`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
		).then((data) => {
			if (
				data.private === true ||
				(typeof data.visibility === "string" && data.visibility !== "public")
			) {
				throw new NonPublicRepositoryError(
					`GitHub repository ${owner}/${name} is not public; refusing to cache card data`,
				);
			}
			return data;
		});
		publicRepoCache.set(key, pending);
	}
	return pending;
}

function stripEmojiShortcodes(value: string): string | null {
	return normalizeText(value.replace(/:[a-zA-Z0-9_]+:/g, ""));
}

async function fetchRepo(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const repo = requireRepo(target);
	const [owner, name] = repo.split("/");
	const data = await getPublicGithubRepo(owner, name);
	return {
		description:
			typeof data.description === "string"
				? stripEmojiShortcodes(data.description)
				: null,
		language: normalizeText(data.language),
		avatarUrl:
			typeof data.owner?.avatar_url === "string" ? data.owner.avatar_url : null,
		license:
			typeof data.license?.spdx_id === "string" ? data.license.spdx_id : null,
		stars: toNumber(data.stargazers_count),
		forks: toNumber(data.forks_count),
	};
}

async function fetchIssue(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const repo = requireRepo(target);
	const number = requireNumber(target);
	const [owner, name] = repo.split("/");
	await getPublicGithubRepo(owner, name);
	const data = await fetchGithubJson(
		`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/issues/${encodeURIComponent(number)}`,
	);
	return {
		title: normalizeText(data.title),
		state: normalizeText(data.state),
		author: normalizeText(data.user?.login),
		comments: toNumber(data.comments),
		number: toNumberString(data.number) ?? number,
		date: normalizeText(data.created_at),
	};
}

async function fetchPullRequest(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const repo = requireRepo(target);
	const number = requireNumber(target);
	const [owner, name] = repo.split("/");
	await getPublicGithubRepo(owner, name);
	const data = await fetchGithubJson(
		`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/pulls/${encodeURIComponent(number)}`,
	);
	const merged = Boolean(data.merged_at || data.merged);
	return {
		title: normalizeText(data.title),
		state: merged ? "merged" : normalizeText(data.state),
		author: normalizeText(data.user?.login),
		number: toNumberString(data.number) ?? number,
		headRef: normalizeText(data.head?.ref),
		baseRef: normalizeText(data.base?.ref),
		date: normalizeText(data.created_at),
	};
}

async function fetchRelease(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const repo = requireRepo(target);
	const [owner, name] = repo.split("/");
	await getPublicGithubRepo(owner, name);
	const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/releases`;
	const data = await fetchGithubJson(
		target.tag
			? `${base}/tags/${encodeURIComponent(target.tag)}`
			: `${base}/latest`,
	);
	const tagName = normalizeText(data.tag_name);
	return {
		title: normalizeText(data.name) ?? tagName,
		tag: tagName,
		author: normalizeText(data.author?.login),
		date: normalizeText(data.published_at),
		prerelease: data.prerelease === true,
		url: normalizeText(data.html_url),
	};
}

async function fetchCommit(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const repo = requireRepo(target);
	const [owner, name] = repo.split("/");
	await getPublicGithubRepo(owner, name);
	const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/commits`;
	let data: any;
	if (target.ref) {
		data = await fetchGithubJson(`${base}/${encodeURIComponent(target.ref)}`);
	} else {
		const list = await fetchGithubJson(`${base}?per_page=1`);
		if (!Array.isArray(list) || list.length === 0) {
			throw new Error("No commits found");
		}
		data = list[0];
	}
	const sha = normalizeText(data.sha);
	return {
		sha,
		shortSha: shortSha(sha),
		message: firstLine(data.commit?.message),
		author:
			normalizeText(data.author?.login) ??
			normalizeText(data.commit?.author?.name),
		date:
			normalizeText(data.commit?.author?.date) ??
			normalizeText(data.commit?.committer?.date),
		url: normalizeText(data.html_url),
	};
}

async function fetchUser(
	target: CodeHostCardTarget,
): Promise<CodeHostCardData> {
	const user = requireUser(target);
	const data = await fetchGithubJson(`/users/${encodeURIComponent(user)}`);
	return {
		name: normalizeText(data.name) ?? normalizeText(data.login) ?? user,
		avatarUrl: normalizeText(data.avatar_url),
		description: normalizeText(data.bio),
		repos: toNumber(data.public_repos),
		followers: toNumber(data.followers),
	};
}

export const githubCodeHostFetchers: CodeHostCardFetcherMap = {
	repo: fetchRepo,
	issue: fetchIssue,
	pr: fetchPullRequest,
	release: fetchRelease,
	commit: fetchCommit,
	user: fetchUser,
};
