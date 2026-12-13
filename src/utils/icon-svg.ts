// 图标「自包含」渲染：直接拿到 SVG 片段，供常驻界面（导航栏、下拉菜单、移动抽屉）使用。
//
// astro-icon 的 <Icon> 对每个图标名全页只输出一次 <symbol id="ai:…">，其余位置写
// <use href="#ai:…">；symbol 落在哪由组件渲染顺序决定。导航栏、下拉、抽屉在 Swup 换页时
// 不重建，正文却会整体替换，一旦 symbol 落在正文里，切页后 <use> 就成了空引用
// （导航图标的典型表现：留白一格、图标不见了）。
// 所以常驻界面改为直接内联 SVG，不再依赖页面级 symbol。
//
// 图标数据取自 astro-icon 的虚拟模块（它本来就要打包全部已配置图标集与 src/icons），
// 不额外引入副本；别名、翻转、旋转、偏移交给 @iconify/utils 处理，与 <Icon> 语义一致。

// @ts-expect-error astro-icon 的虚拟模块没有声明默认导出（它自己的 Icon.astro 也是这么引的）
import icons from "virtual:astro-icon";
import type { IconifyJSON } from "@iconify/types";
import { getIconData, iconToSVG, replaceIDs } from "@iconify/utils";

export type InlineIcon = {
	body: string;
	viewBox: string;
};

const collections = icons as Record<string, IconifyJSON>;

export function getInlineIcon(name: string): InlineIcon | null {
	// 与 astro-icon 一致：不带冒号时按 src/icons 的本地图标处理
	const [setName, iconName] = name.split(":");
	const collection = collections[iconName ? setName : "local"];
	const target = iconName ?? setName;
	if (!collection || !target) return null;

	// getIconData 会解析 aliases 并合并别名上的翻转/旋转/尺寸覆盖
	const data = getIconData(collection, target);
	if (!data) return null;

	const rendered = iconToSVG(data);
	return {
		body: replaceIDs(rendered.body),
		viewBox: rendered.attributes.viewBox ?? `0 0 ${data.width} ${data.height}`,
	};
}
