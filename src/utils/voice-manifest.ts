import type { VoiceLine, VoiceManifest } from "@/types/voiceConfig";

export type LoadedVoiceLine = VoiceLine & { url: string };

export async function fetchVoiceManifest(
	address: string,
): Promise<LoadedVoiceLine[]> {
	const manifestUrl = new URL(address, window.location.href);
	if (!["http:", "https:"].includes(manifestUrl.protocol)) {
		throw new Error("The voice manifest must use HTTP or HTTPS");
	}
	const response = await fetch(manifestUrl, {
		credentials: "omit",
		redirect: "error",
		signal: AbortSignal.timeout(10_000),
	});
	if (!response.ok) {
		throw new Error(`Voice manifest request failed (HTTP ${response.status})`);
	}
	const manifest: Partial<VoiceManifest> | null = await response.json();
	if (
		!manifest ||
		typeof manifest.version !== "string" ||
		typeof manifest.character !== "string" ||
		typeof manifest.language !== "string" ||
		!Array.isArray(manifest.voices)
	) {
		throw new Error("Invalid voice manifest");
	}

	const lines = new Map<string, LoadedVoiceLine>();
	for (const line of manifest.voices) {
		if (
			!line ||
			typeof line.id !== "string" ||
			!line.id.trim() ||
			lines.has(line.id) ||
			typeof line.text !== "string" ||
			typeof line.src !== "string" ||
			!line.src.trim() ||
			!Array.isArray(line.tags) ||
			line.tags.some((tag) => typeof tag !== "string") ||
			!Number.isFinite(line.weight) ||
			line.weight < 0
		) {
			continue;
		}

		// 以 manifest 为基准解析相对路径，只接受同一 R2 自定义域名上的音频。
		try {
			const audioUrl = new URL(line.src, manifestUrl);
			if (
				audioUrl.protocol === manifestUrl.protocol &&
				audioUrl.origin === manifestUrl.origin
			) {
				lines.set(line.id, { ...line, url: audioUrl.href });
			}
		} catch {
			// 跳过无效路径，其余台词仍可播放。
		}
	}

	return [...lines.values()];
}
