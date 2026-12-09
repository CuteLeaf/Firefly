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

export interface VoiceLineIdentity {
	characterId: string;
	/** 资源中的原始台词 ID，仅在所属角色内唯一。 */
	id: string;
	/** 角色 ID 与原始台词 ID 组成的 JSON 元组。 */
	key: string;
}

export interface VoiceManifest {
	version: string;
	character: string;
	language: string;
	voices: VoiceLine[];
}

export type VoiceSource = { manifest: string } | { voices: VoiceLine[] };

export interface VoiceCharacter {
	/** 站点内唯一的稳定 ID，用于保存访客选择。改名或调整顺序时保留此 ID。 */
	id: string;
	name: string;
	avatar: string;
	/** 访客尚未保存选择时，该角色是否加入语音池。 */
	defaultEnabled: boolean;
	source: VoiceSource;
}

export type VoiceCharacterProfile = Pick<
	VoiceCharacter,
	"id" | "name" | "avatar"
>;

export type VoiceCharacterLoadStatus = "idle" | "loading" | "ready" | "error";

export interface VoiceCharacterState extends VoiceCharacterProfile {
	/** 访客当前是否启用该角色，独立于语音总开关。 */
	enabled: boolean;
	/** 去重后的台词条数。资源未就绪时为 null，就绪但为空时为 0。 */
	voiceCount: number | null;
	loadStatus: VoiceCharacterLoadStatus;
}

interface VoiceSettings {
	/** 站长是否提供角色语音功能。 */
	enable: boolean;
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

export type VoiceConfig = VoiceSettings &
	(
		| { characters: VoiceCharacter[]; character?: never; source?: never }
		| {
				characters?: never;
				/** 兼容原有单角色配置。 */
				character: Omit<VoiceCharacterProfile, "id">;
				source: VoiceSource;
		  }
	);

export interface VoiceState {
	initialized: boolean;
	/** 访客当前的语音总开关状态。 */
	enabled: boolean;
	volume: number;
	randomEnabled: boolean;
	duckingEnabled: boolean;
	isPlaying: boolean;
	waitingForGesture: boolean;
	characters: VoiceCharacterState[];
	error: string | null;
	/** 当前台词的原始 ID，包括暂停和等待交互时。 */
	currentId: string | null;
	/** 当前台词所属角色，没有当前台词时为 null。 */
	currentCharacterId: string | null;
	/** 当前台词的复合键，没有当前台词时为 null。 */
	currentKey: string | null;
}

export interface VoiceManager {
	init(): Promise<void>;
	getState(): VoiceState;
	enable(): void;
	disable(): void;
	toggle(): void;
	/** 从已启用角色中随机抽取台词，也可以限定一个角色。 */
	playRandom(characterId?: string): Promise<void>;
	/** 等待指定角色的台词开始播放。 */
	playById(characterId: string, lineId: string): Promise<void>;
	/** 兼容只配置一个角色的站点。 */
	playById(lineId: string): Promise<void>;
	/** 停止当前台词并取消待播放请求。再次主动播放或开启语音、随机播放可恢复调度。 */
	stop(): void;
	setVolume(volume: number): void;
	/** 控制定时随机播放。 */
	setRandomEnabled(enabled: boolean): void;
	setDuckingEnabled(enabled: boolean): void;
	/** 控制角色是否加入语音池，并保存访客偏好。 */
	setCharacterEnabled(characterId: string, enabled: boolean): void;
	/** 切换角色当前的启用状态，并保存访客偏好。 */
	toggleCharacter(characterId: string): void;
	/** 从带有对应事件标签的台词中抽取一条。 */
	trigger(event: string, characterId?: string): void;
}

export interface VoiceEvents {
	"fv:init": VoiceState;
	"fv:enabled": { enabled: boolean };
	"fv:play": VoiceLineIdentity & { text: string };
	/** 已开始的台词播放完毕，或被停止、替换。 */
	"fv:end": VoiceLineIdentity;
	/** 暂停、恢复或主动停止时同步播放状态。 */
	"fv:playback": Pick<
		VoiceState,
		| "currentId"
		| "currentCharacterId"
		| "currentKey"
		| "isPlaying"
		| "waitingForGesture"
	>;
	"fv:volume": { volume: number };
	"fv:settings": { randomEnabled: boolean; duckingEnabled: boolean };
	/** 角色开关发生变化。 */
	"fv:character": { characterId: string; enabled: boolean };
	/** 角色资源的加载状态发生变化。 */
	"fv:characters": { characters: VoiceCharacterState[] };
	"fv:error": {
		characterId: string | null;
		/** 资源中的原始台词 ID，或无法匹配时请求的 ID。 */
		id: string | null;
		/** 仅在错误关联到已找到的台词时提供复合键。 */
		key: string | null;
		message: string;
	};
}
