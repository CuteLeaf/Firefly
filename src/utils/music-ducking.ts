import type { VoiceConfig } from "@/types/voiceConfig";

export function createMusicDucking(
	config: Omit<VoiceConfig["ducking"], "enable">,
): (active: boolean) => void {
	const multiplier = Number.isFinite(config.multiplier)
		? Math.max(0, Math.min(1, config.multiplier))
		: 1;
	let applied = 1;
	let target = 1;
	let animation: number | undefined;

	return (active) => {
		const music = window.__fireflyMusic;
		if (!music) return;
		const next = active ? multiplier : 1;
		if (next === target && !document.hidden) return;
		if (animation !== undefined) {
			cancelAnimationFrame(animation);
			animation = undefined;
		}
		target = next;
		const from = applied;
		const duration = active ? config.fadeDownMs : config.fadeUpMs;
		if (
			document.hidden ||
			!Number.isFinite(duration) ||
			duration <= 0 ||
			from === target
		) {
			applied = target;
			music.setOutputVolumeMultiplier(applied);
			return;
		}

		const started = performance.now();
		// 连续播放或中途停止时，从当前倍率开始反向淡变。
		function fade(now: number) {
			const progress = Math.min(1, (now - started) / duration);
			applied = from + (next - from) * progress;
			music?.setOutputVolumeMultiplier(applied);
			animation = progress < 1 ? requestAnimationFrame(fade) : undefined;
		}
		animation = requestAnimationFrame(fade);
	};
}
