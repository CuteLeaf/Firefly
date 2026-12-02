// 友链配置
export type FriendLink = {
	title: string; // 友链标题
	imgurl: string; // 头像图片URL
	desc: string; // 友链描述
	siteurl: string; // 友链地址
	tags?: string[]; // 标签数组
	weight: number; // 权重，数字越大排序越靠前
	enabled: boolean; // 是否启用
};

// FFLink 供应商返回的友链数据，不包含页面排序和启用状态
export type FFLink = Omit<FriendLink, "weight" | "enabled">;

export type RemoteFriendsConfig = {
	enable: boolean; // 是否在页面渲染时请求远程友链
	url: string; // 返回 FFLink 数组的完整接口地址
	dynamic?: boolean; // 是否在浏览器中按需更新，默认 false
	cacheTTL?: number; // 浏览器缓存有效期（秒），默认 300
	avatarOrigins?: string[]; // 信任的公网 HTTPS 头像源，默认使用占位图
};

export type FriendsPageConfig = {
	title?: string; // 页面标题，留空则使用 i18n 中的翻译
	description?: string; // 页面描述，留空则使用 i18n 中的翻译
	showCustomContent?: boolean; // 是否显示自定义内容（friends.mdx）
	showComment?: boolean; // 是否显示评论区，默认 true
	randomizeSort?: boolean; // 是否打乱排序，如果为 true，将忽略 weight，随机排序
	remote?: RemoteFriendsConfig; // 远程友链配置
};
