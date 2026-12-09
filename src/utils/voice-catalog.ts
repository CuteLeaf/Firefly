import type {
	VoiceCharacter,
	VoiceCharacterLoadStatus,
	VoiceConfig,
	VoiceLineIdentity,
} from "@/types/voiceConfig";
import { fetchVoiceManifest, type LoadedVoiceLine } from "./voice-manifest";

export interface CharacterVoiceLine extends LoadedVoiceLine, VoiceLineIdentity {
	requiresCors: boolean;
}

export interface CharacterRuntime {
	config: VoiceCharacter;
	enabled: boolean;
	lines: CharacterVoiceLine[];
	randomLines: CharacterVoiceLine[];
	loadStatus: VoiceCharacterLoadStatus;
	manifestRequest?: Promise<boolean>;
	error: string | null;
}

export function getVoiceCharacters(config: VoiceConfig): VoiceCharacter[] {
	if (!config.characters) {
		return [
			{
				id: "default",
				...config.character,
				defaultEnabled: true,
				source: config.source,
			},
		];
	}
	const characters = new Map<string, VoiceCharacter>();
	for (const character of config.characters) {
		if (character.id.trim() && !characters.has(character.id)) {
			// 兼容早期省略角色默认开关的配置。
			characters.set(character.id, {
				...character,
				defaultEnabled: character.defaultEnabled !== false,
			});
		}
	}
	return [...characters.values()];
}

function identifyLine(
	line: LoadedVoiceLine,
	characterId: string,
	requiresCors: boolean,
): CharacterVoiceLine {
	// 编码两段 ID，避免任意一段包含冒号或引号时发生碰撞。
	return {
		...line,
		characterId,
		key: JSON.stringify([characterId, line.id]),
		requiresCors,
	};
}

function setReadyLines(runtime: CharacterRuntime, lines: CharacterVoiceLine[]) {
	// 每次资源就绪时一起更新完整队列及随机候选，播放时可以直接使用。
	runtime.lines = lines;
	runtime.randomLines = lines.filter(
		(line) => line.weight > 0 && line.tags.includes("random"),
	);
	runtime.loadStatus = "ready";
}

export function createCharacterRuntime(
	config: VoiceCharacter,
	enabled: boolean,
): CharacterRuntime {
	const { id, source } = config;
	const runtime: CharacterRuntime = {
		config,
		enabled,
		lines: [],
		randomLines: [],
		loadStatus: "idle",
		error: null,
	};
	if ("voices" in source) {
		const byId = new Map<string, CharacterVoiceLine>();
		// 直链队列与 manifest 一样保留同 ID 的第一条台词。
		for (const line of source.voices) {
			if (!byId.has(line.id)) {
				byId.set(line.id, identifyLine({ ...line, url: line.src }, id, false));
			}
		}
		setReadyLines(runtime, [...byId.values()]);
	}
	return runtime;
}

export function loadCharacterManifest(
	runtime: CharacterRuntime,
): Promise<boolean> | undefined {
	const { id, source } = runtime.config;
	if (runtime.loadStatus === "ready" || !("manifest" in source))
		return undefined;
	if (!runtime.manifestRequest) {
		runtime.loadStatus = "loading";
		runtime.error = null;
		// 同一角色的并发调用复用这个请求，失败后才允许发起新的加载。
		runtime.manifestRequest = fetchVoiceManifest(source.manifest)
			.then((lines) => {
				setReadyLines(
					runtime,
					lines.map((line) => identifyLine(line, id, true)),
				);
				return true;
			})
			.catch((error: unknown) => {
				runtime.loadStatus = "error";
				runtime.error = error instanceof Error ? error.message : String(error);
				return false;
			})
			.finally(() => {
				runtime.manifestRequest = undefined;
			});
	}
	return runtime.manifestRequest;
}
