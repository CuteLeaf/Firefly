import type {
	CodeHostCardData,
	CodeHostCardTarget,
	CodeHostCardType,
} from "../../src/utils/code-host-card/index";

export type CodeHostCardFetcher = (
	target: CodeHostCardTarget,
) => Promise<CodeHostCardData>;

export type CodeHostCardFetcherMap = Record<
	CodeHostCardType,
	CodeHostCardFetcher
>;

export class NonPublicRepositoryError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "NonPublicRepositoryError";
	}
}

export function normalizeText(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const normalized = value.replace(/\s+/g, " ").trim();
	return normalized.length > 0 ? normalized : null;
}

export function firstLine(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const line = value.split(/\r?\n/)[0] ?? "";
	return normalizeText(line);
}

export function toNumber(value: unknown): number | null {
	return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function toNumberString(value: unknown): string | null {
	if (typeof value === "number" && Number.isFinite(value)) return String(value);
	if (typeof value === "string") return normalizeText(value);
	return null;
}

export function requireRepo(target: CodeHostCardTarget): string {
	if (!target.repo) throw new Error("Missing repository target");
	return target.repo;
}

export function requireNumber(target: CodeHostCardTarget): string {
	if (!target.number) throw new Error("Missing number target");
	return target.number;
}

export function requireUser(target: CodeHostCardTarget): string {
	if (!target.user) throw new Error("Missing user target");
	return target.user;
}

export function stripRefsHeads(value: unknown): string | null {
	const text = normalizeText(value);
	if (!text) return null;
	return text.replace(/^refs\/heads\//, "");
}

export function shortSha(sha: string | null): string | null {
	return sha ? sha.slice(0, 7) : null;
}
