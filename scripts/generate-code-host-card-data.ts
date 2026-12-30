import fs from "node:fs/promises";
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

const OUTPUT_FILE = "src/constants/code-host-card-data.json";
const LEGACY_GITHUB_CACHE_FILE = "src/constants/github-card-data.json";
const CONTENT_GLOB = "src/content/**/*.{md,mdx}";
const DIRECTIVE_PATTERN = new RegExp(
	`::(${CODE_HOST_PLATFORM_IDS.join("|")})\\s*\\{([^}]*)\\}`,
	"g",
);
const ATTRIBUTE_PATTERN = /([A-Za-z0-9_-]+)\s*=\s*["']([^"']*)["']/g;

type CodeHostCardCache = Record<string, CodeHostCardData>;

function parseAttributes(raw: string): Record<string, string> {
	const attributes: Record<string, string> = {};
	for (const match of raw.matchAll(ATTRIBUTE_PATTERN)) {
		attributes[match[1]] = match[2];
	}
	return attributes;
}

function stripCodeContent(content: string): string {
	return content
		.replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[ \t]*$/gm, "")
		.replace(/`[^`\n]*`/g, "");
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

async function main(): Promise<void> {
	const existingCache = await readCache();
	const targets = await findTargets();
	const nextCache: CodeHostCardCache = {};
	let refreshed = 0;
	let failed = 0;
	for (const [key, entry] of targets) {
		const fetcher = CODE_HOST_CARD_FETCHERS[entry.platform][entry.target.type];
		try {
			nextCache[key] = await fetcher(entry.target);
			refreshed++;
		} catch (error) {
			failed++;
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
		}
	}
	const sortedCache = Object.fromEntries(
		Object.entries(nextCache).sort(([a], [b]) => a.localeCompare(b)),
	);
	await fs.mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
	await fs.writeFile(
		OUTPUT_FILE,
		`${JSON.stringify(sortedCache, null, "\t")}\n`,
	);
	console.log(
		`[CARD] Cached ${Object.keys(sortedCache).length} cards (${refreshed} refreshed, ${failed} failed).`,
	);
}

main().catch((error) => {
	console.error("[CARD] Unexpected failure", error);
	process.exitCode = 1;
});
