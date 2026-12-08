export interface VoiceLine {
	id: string;
	text: string;
	/** 相对 manifest 的音频路径，或直接队列中的完整音频地址。 */
	src: string;
	/** random 用于随机播放，其余标签可由 trigger() 匹配。 */
	tags: string[];
	/** 抽取权重。0 表示只允许按 ID 播放。 */
	weight: number;
}

export interface VoiceManifest {
	version: string;
	character: string;
	language: string;
	voices: VoiceLine[];
}

export interface VoiceConfig {
	/** 站长是否提供角色语音功能。 */
	enable: boolean;
	character: { name: string; avatar: string };
	source: { manifest: string } | { voices: VoiceLine[] };
	playback: {
		/** 访客未保存选择时的初始状态。 */
		defaultEnabled: boolean;
		volume: number;
		randomEnabled: boolean;
		/** 每次台词结束后抽取下一次播放间隔，单位秒。 */
		interval: [min: number, max: number];
		avoidRepeat: number;
		/** 每次开启语音后立即尝试播放一句。 */
		playOnEnable: boolean;
		/** 页面隐藏时暂停台词和随机倒计时。 */
		pauseWhenHidden: boolean;
	};
	ducking: {
		enable: boolean;
		multiplier: number;
		fadeDownMs: number;
		fadeUpMs: number;
	};
}

export interface VoiceState {
	initialized: boolean;
	enabled: boolean;
	volume: number;
	randomEnabled: boolean;
	duckingEnabled: boolean;
	isPlaying: boolean;
	waitingForGesture: boolean;
	character: VoiceConfig["character"];
	error: string | null;
	/** 已选中但尚未结束的台词 ID，包括暂停和等待交互时。 */
	currentId: string | null;
}

export interface VoiceManager {
	init(): Promise<void>;
	getState(): VoiceState;
	enable(): void;
	disable(): void;
	toggle(): void;
	/** 随机抽取一条台词，优先避开最近播放过的台词。 */
	playRandom(): Promise<void>;
	/** 等待指定台词开始播放。播放失败通过 fv:error 通知。 */
	playById(id: string): Promise<void>;
	/** 停止当前台词并取消待播放请求。再次主动播放或开启语音、随机播放可恢复调度。 */
	stop(): void;
	setVolume(volume: number): void;
	/** 控制定时随机播放。 */
	setRandomEnabled(enabled: boolean): void;
	setDuckingEnabled(enabled: boolean): void;
	/** 从带有对应事件标签的台词中抽取一条。 */
	trigger(event: string): void;
}

export interface VoiceEvents {
	"fv:init": VoiceState;
	"fv:enabled": { enabled: boolean };
	"fv:play": { id: string; text: string };
	/** 已开始的台词播放完毕，或被停止、替换。 */
	"fv:end": { id: string };
	/** 暂停、恢复或主动停止时同步播放状态。 */
	"fv:playback": Pick<
		VoiceState,
		"currentId" | "isPlaying" | "waitingForGesture"
	>;
	"fv:volume": { volume: number };
	"fv:settings": { randomEnabled: boolean; duckingEnabled: boolean };
	/** 错误未关联具体台词时，id 为 null。 */
	"fv:error": { id: string | null; message: string };
}
