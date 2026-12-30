export type CodeHostCardType =
	| "repo"
	| "issue"
	| "pr"
	| "release"
	| "commit"
	| "user";

export interface CodeHostCardTarget {
	type: CodeHostCardType;
	repo?: string;
	number?: string;
	tag?: string;
	ref?: string;
	user?: string;
}

export interface CodeHostCardData {
	description?: string | null;
	language?: string | null;
	avatarUrl?: string | null;
	license?: string | null;
	stars?: number | null;
	forks?: number | null;
	title?: string | null;
	state?: string | null;
	author?: string | null;
	comments?: number | null;
	number?: string | null;
	headRef?: string | null;
	baseRef?: string | null;
	tag?: string | null;
	sha?: string | null;
	shortSha?: string | null;
	message?: string | null;
	date?: string | null;
	prerelease?: boolean | null;
	url?: string | null;
	name?: string | null;
	repos?: number | null;
	followers?: number | null;
}

/** 一个代码托管平台需要提供给卡片渲染层的全部信息 */
export interface CodeHostCardPlatformDefinition {
	/** 平台显示名，用于错误提示与日志 */
	label: string;
	/** 卡片右上角平台标识的 CSS 类名 */
	logoClass: string;
	/** 可选的文本标识；未提供时由 logoClass 对应的 CSS 图标呈现 */
	logoText?: string;
	/** 仓库路径校验正则（允许包含多级组织命名空间） */
	repositoryPattern: RegExp;
	/** 用户 / 组织命名空间校验正则 */
	userPattern: RegExp;
	/** 根据资源类型生成目标页 URL；data 可提供已解析的 url（如 release tag、commit sha） */
	getResourceUrl(
		target: CodeHostCardTarget,
		data: CodeHostCardData | null,
	): string;
	/** 生成头像 URL；无头像时返回 null */
	getAvatarUrl(
		target: CodeHostCardTarget,
		data: CodeHostCardData | null,
	): string | null;
}

export interface CodeHostCardResolutionSuccess {
	ok: true;
	key: string;
	target: CodeHostCardTarget;
}

export interface CodeHostCardResolutionFailure {
	ok: false;
	message: string;
}

export type CodeHostCardResolution =
	| CodeHostCardResolutionSuccess
	| CodeHostCardResolutionFailure;
