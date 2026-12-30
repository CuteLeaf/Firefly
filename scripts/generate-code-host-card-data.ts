import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { glob } from "glob";
import {
	CODE_HOST_PLATFORM_IDS,
	type CodeHostCardData,
	type CodeHostCardTarget,
	type CodeHostPlatform,
	isCodeHostPlatform,
	resolveCodeHostCardTarget,
} from "../src/utils/code-host-card/index";
import { CODE_HOST_CARD_FETCHERS } from "./code-host-card-fetchers/index";
import { NonPublicRepositoryError } from "./code-host-card-fetchers/shared";

const OUTPUT_FILE = "src/constants/code-host-card-data.json";
const LEGACY_GITHUB_CACHE_FILE = "src/constants/github-card-data.json";
const CONTENT_GLOB = "src/content/**/*.{md,mdx}";
const DIRECTIVE_PATTERN = new RegExp(
	`::(${CODE_HOST_PLATFORM_IDS.join("|")})\\s*\\{([^}]*)\\}`,
	"g",
);
const ATTRIBUTE_PATTERN = /([A-Za-z0-9_-]+)\s*=\s*["']([^"']*)["']/g;
const LOCK_FILE = path.join(
	os.tmpdir(),
	`firefly-code-host-cards-${createHash("sha256").update(path.resolve(OUTPUT_FILE)).digest("hex").slice(0, 12)}.lock`,
);
const LOCK_STALE_MS = 5 * 60 * 1000;
const LOCK_RETRY_MS = 200;
const LOCK_TIMEOUT_MS = 2 * 60 * 1000;
const MAX_CONSECUTIVE_TRANSIENT_FAILURES = 3;

type CodeHostCardCache = Record<string, CodeHostCardData>;

function parseAttributes(raw: string): Record<string, string> {
	const attributes: Record<string, string> = {};
	for (const match of raw.matchAll(ATTRIBUTE_PATTERN)) {
		attributes[match[1]] = match[2];
	}
	return attributes;
}

function stripInlineCode(line: string): string {
	let result = "";
	let index = 0;
	while (index < line.length) {
		if (line[index] !== "`") {
			result += line[index];
			index++;
			continue;
		}
		let run = 1;
		while (line[index + run] === "`") run++;
		const ticks = "`".repeat(run);
		const close = line.indexOf(ticks, index + run);
		if (close === -1) {
			result += line.slice(index, index + run);
			index += run;
			continue;
		}
		index = close + run;
	}
	return result;
}

/**
 * 移除围栏代码块（支持更长关闭围栏与 CRLF）、缩进代码块和行内代码，
 * 避免示例指令触发抓取。
 */
function stripCodeContent(content: string): string {
	const lines = content.replace(/\r\n?/g, "\n").split("\n");
	const kept: string[] = [];
	let fenceChar = "";
	let fenceLength = 0;
	let previousBlank = true;
	let inIndentedCode = false;
	for (const line of lines) {
		if (fenceChar) {
			const closing = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
			if (
				closing &&
				closing[1][0] === fenceChar &&
				closing[1].length >= fenceLength
			) {
				fenceChar = "";
				fenceLength = 0;
				previousBlank = true;
				inIndentedCode = false;
			}
			continue;
		}
		const opening = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
		if (opening) {
			const char = opening[1][0];
			if (!(char === "`" && opening[2].includes("`"))) {
				fenceChar = char;
				fenceLength = opening[1].length;
				previousBlank = false;
				inIndentedCode = false;
				continue;
			}
		}
		const blank = /^[ \t]*$/.test(line);
		const indented = /^(?: {4}|\t)/.test(line);
		if (indented && (previousBlank || inIndentedCode)) {
			inIndentedCode = true;
			previousBlank = false;
			continue;
		}
		if (blank) {
			previousBlank = true;
			inIndentedCode = false;
			kept.push("");
			continue;
		}
		if (!indented) inIndentedCode = false;
		previousBlank = false;
		kept.push(stripInlineCode(line));
	}
	return kept.join("\n");
}

interface CardEntry {
	platform: CodeHostPlatform;
	target: CodeHostCardTarget;
}

async function findTargets(): Promise<Map<string, CardEntry>> {
	const entries = new Map<string, CardEntry>();
	const contentFiles = await glob(CONTENT_GLOB);
	for (const file of contentFiles) {
		const content = stripCodeContent(await fs.readFile(file, "utf-8"));
		for (const match of content.matchAll(DIRECTIVE_PATTERN)) {
			const platform = match[1];
			if (!isCodeHostPlatform(platform)) continue;
			const resolution = resolveCodeHostCardTarget(
				platform,
				parseAttributes(match[2]),
			);
			if (resolution.ok) {
				entries.set(resolution.key, {
					platform,
					target: resolution.target,
				});
			}
		}
	}
	return entries;
}

async function readJsonFile<T>(file: string): Promise<T | null> {
	try {
		return JSON.parse(await fs.readFile(file, "utf-8")) as T;
	} catch {
		return null;
	}
}

async function readCache(): Promise<CodeHostCardCache> {
	const current = await readJsonFile<CodeHostCardCache>(OUTPUT_FILE);
	if (current) return current;
	const legacy = await readJsonFile<Record<string, CodeHostCardData>>(
		LEGACY_GITHUB_CACHE_FILE,
	);
	if (!legacy) return {};
	const migrated: CodeHostCardCache = {};
	for (const [repo, data] of Object.entries(legacy)) {
		migrated[`github:repo:${repo.toLowerCase()}`] = data;
	}
	return migrated;
}

async function isLockStale(): Promise<boolean> {
	try {
		const stats = await fs.stat(LOCK_FILE);
		if (Date.now() - stats.mtimeMs > LOCK_STALE_MS) return true;
	} catch {
		return false;
	}
	try {
		const raw = await fs.readFile(LOCK_FILE, "utf-8");
		const data = JSON.parse(raw) as { pid?: unknown };
		if (typeof data.pid === "number" && data.pid > 0) {
			try {
				process.kill(data.pid, 0);
				return false;
			} catch (error) {
				return (error as NodeJS.ErrnoException).code === "ESRCH";
			}
		}
	} catch {
		return true;
	}
	return false;
}

async function acquireLock(): Promise<() => Promise<void>> {
	const startedAt = Date.now();
	while (true) {
		try {
			await fs.writeFile(
				LOCK_FILE,
				JSON.stringify({ pid: process.pid, createdAt: Date.now() }),
				{ flag: "wx" },
			);
			return async () => {
				await fs.rm(LOCK_FILE, { force: true });
			};
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
			if (await isLockStale()) {
				await fs.rm(LOCK_FILE, { force: true });
				continue;
			}
			if (Date.now() - startedAt > LOCK_TIMEOUT_MS) {
				throw new Error(`Timed out waiting for card data lock: ${LOCK_FILE}`);
			}
			await new Promise((resolve) => setTimeout(resolve, LOCK_RETRY_MS));
		}
	}
}

function isTransientFetchError(error: unknown): boolean {
	if (!(error instanceof Error)) return false;
	if (error.name === "TimeoutError" || error.name === "AbortError") return true;
	if (error instanceof TypeError) return true;
	return /returned (?:429|5\d\d)\b/i.test(error.message);
}

async function publishCache(cache: CodeHostCardCache): Promise<void> {
	const sortedCache = Object.fromEntries(
		Object.entries(cache).sort(([a], [b]) => a.localeCompare(b)),
	);
	await fs.mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
	const tempFile = `${OUTPUT_FILE}.${process.pid}.${Date.now()}.tmp`;
	try {
		await fs.writeFile(
			tempFile,
			`${JSON.stringify(sortedCache, null, "\t")}\n`,
			"utf-8",
		);
		await fs.rename(tempFile, OUTPUT_FILE);
	} catch (error) {
		await fs.rm(tempFile, { force: true });
		throw error;
	}
}

async function run(): Promise<void> {
	const existingCache = await readCache();
	const targets = await findTargets();
	const nextCache: CodeHostCardCache = {};
	const transientFailures = new Map<CodeHostPlatform, number>();
	const disabledPlatforms = new Set<CodeHostPlatform>();
	let refreshed = 0;
	let failed = 0;
	let skipped = 0;
	for (const [key, entry] of targets) {
		const { platform } = entry;
		if (disabledPlatforms.has(platform)) {
			skipped++;
			if (existingCache[key]) nextCache[key] = existingCache[key];
			continue;
		}
		const fetcher = CODE_HOST_CARD_FETCHERS[platform][entry.target.type];
		try {
			nextCache[key] = await fetcher(entry.target);
			refreshed++;
			transientFailures.set(platform, 0);
		} catch (error) {
			failed++;
			if (error instanceof NonPublicRepositoryError) {
				console.warn(`[CARD] Refusing to cache ${key}: ${error.message}`);
				continue;
			}
			if (existingCache[key]) {
				nextCache[key] = existingCache[key];
				console.warn(
					`[CARD] Failed to refresh ${key}; keeping cached data.`,
					error,
				);
			} else {
				console.warn(
					`[CARD] Failed to load ${key}; the card will use its fallback state.`,
					error,
				);
			}
			if (isTransientFetchError(error)) {
				const failures = (transientFailures.get(platform) ?? 0) + 1;
				transientFailures.set(platform, failures);
				if (
					failures >= MAX_CONSECUTIVE_TRANSIENT_FAILURES &&
					!disabledPlatforms.has(platform)
				) {
					disabledPlatforms.add(platform);
					console.warn(
						`[CARD] Skipping remaining ${platform} cards after ${failures} consecutive transient failures.`,
					);
				}
			} else {
				transientFailures.set(platform, 0);
			}
		}
	}
	await publishCache(nextCache);
	console.log(
		`[CARD] Cached ${Object.keys(nextCache).length} cards (${refreshed} refreshed, ${failed} failed, ${skipped} skipped).`,
	);
}

async function main(): Promise<void> {
	const releaseLock = await acquireLock();
	try {
		await run();
	} finally {
		await releaseLock();
	}
}

main().catch((error) => {
	console.error("[CARD] Unexpected failure", error);
	process.exitCode = 1;
});
