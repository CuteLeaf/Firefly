// 图标「自包含」渲染：直接拿到 SVG 片段，供常驻界面（导航栏、下拉菜单、移动抽屉）使用。
//
// astro-icon 的 <Icon> 对每个图标名全页只输出一次 <symbol id="ai:…">，其余位置写
// <use href="#ai:…">；symbol 落在哪由组件渲染顺序决定。导航栏、下拉、抽屉在 Swup 换页时
// 不重建，正文却会整体替换，一旦 symbol 落在正文里，切页后 <use> 就成了空引用
// （导航图标的典型表现：留白一格、图标不见了）。
// 所以常驻界面改用这里的片段直接内联，不再依赖页面级 symbol。
//
// 未收录的图标集返回 null，调用方回退到 <Icon>：这类图标不会同时出现在正文里，
// symbol 自然落在常驻节点内，不存在换页失效的问题。

// 只取原始文本再解析，避免让 tsc 去推断整份图标清单的类型
import fa7BrandsRaw from "@iconify-json/fa7-brands/icons.json?raw";
import fa7RegularRaw from "@iconify-json/fa7-regular/icons.json?raw";
import fa7SolidRaw from "@iconify-json/fa7-solid/icons.json?raw";
import materialSymbolsRaw from "@iconify-json/material-symbols/icons.json?raw";

type IconifyIconData = {
	body: string;
	left?: number;
	top?: number;
	width?: number;
	height?: number;
};

type IconifySet = {
	width?: number;
	height?: number;
	icons: Record<string, IconifyIconData>;
	aliases?: Record<string, { parent: string }>;
};

export type InlineIcon = {
	body: string;
	viewBox: string;
};

/** 图标数据按需解析：只有真的用到该图标集时才解析那一份 JSON */
function createSetLoader(raw: string): () => IconifySet {
	let parsed: IconifySet | null = null;
	return () => {
		parsed ??= JSON.parse(raw) as IconifySet;
		return parsed;
	};
}

const iconSets: Record<string, () => IconifySet> = {
	"material-symbols": createSetLoader(materialSymbolsRaw),
	"fa7-solid": createSetLoader(fa7SolidRaw),
	"fa7-regular": createSetLoader(fa7RegularRaw),
	"fa7-brands": createSetLoader(fa7BrandsRaw),
};

export function getInlineIcon(name: string): InlineIcon | null {
	const [setName, iconName] = name.split(":");
	if (!setName || !iconName) return null;

	const load = iconSets[setName];
	if (!load) return null;

	const set = load();
	const alias = set.aliases?.[iconName];
	const data =
		set.icons[iconName] ?? (alias ? set.icons[alias.parent] : undefined);
	if (!data) return null;

	return {
		body: data.body,
		viewBox: `${data.left ?? 0} ${data.top ?? 0} ${data.width ?? set.width ?? 24} ${data.height ?? set.height ?? 24}`,
	};
}
