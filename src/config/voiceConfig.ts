import type { VoiceConfig, VoiceLine } from "@/types/voiceConfig";

// 直链语音包沿用角色 ID 加两位编号的文件名。
function numberedVoices(characterId: string, count: number): VoiceLine[] {
	return Array.from({ length: count }, (_, index) => {
		const id = String(index + 1).padStart(2, "0");
		return {
			id,
			text: "",
			src: `https://audio.fft.tf/voice/${characterId}${id}.mp3`,
			tags: ["random"],
			weight: 1,
		};
	});
}

export const voiceConfig: VoiceConfig = {
	// 站点是否显示角色语音入口，访客总开关的默认值在 playback 中配置。
	enable: true,
	characters: [
		{
			// 保存访客偏好时使用此 ID，改名或调整角色顺序时保留它。
			id: "furina",
			name: "芙宁娜",
			avatar: "/assets/voice/furina-avatar.png",
			defaultEnabled: true,
			source: { voices: numberedVoices("furina", 5) },
		},
		{
			id: "firefly",
			name: "流萤",
			avatar: "",
			defaultEnabled: true,
			source: { voices: numberedVoices("firefly", 7) },
		},
		{
			id: "columbina",
			name: "哥伦比娅",
			avatar: "",
			defaultEnabled: true,
			source: { voices: numberedVoices("columbina", 5) },
		},
	],
	playback: {
		defaultEnabled: false,
		volume: 0.8,
		randomEnabled: true,
		interval: [180, 300],
		avoidRepeat: 10,
		playOnEnable: true,
		pauseWhenHidden: true,
	},
	ducking: {
		enable: true,
		multiplier: 0.3,
		fadeDownMs: 300,
		fadeUpMs: 800,
	},
};
