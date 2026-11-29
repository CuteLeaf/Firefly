import { h } from "hastscript";
import { visit } from "unist-util-visit";
import plantumlThemeScript from "./plantuml-theme-switch.js?raw";
import {
	DIAGRAM_CONTAINER,
	DIAGRAM_WRAPPER,
	PLANTUML_CONTAINER,
	PLANTUML_IMAGE,
	PLANTUML_WRAPPER,
} from "./utils/diagramConstants.js";
import { extractText } from "./utils/extractText.js";

/** 已注入客户端脚本的 tree 集合，用于避免同一 tree 多次注入 */
const scriptInjectedTrees = new WeakSet();

/**
 * rehype 插件：把 `div.plantuml-container`（由 remark-plantuml 标记）改写为
 * 可交互的 `.plantuml-diagram-container`，并在每棵 tree 末尾注入一次客户端
 * 渲染脚本，负责主题切换、加载失败降级与缩放/全屏控制。
 *
 * @returns {(tree: import('hast').Root) => void} rehype transformer
 */
export function rehypePlantuml() {
	return (tree) => {
		let foundAny = false;
		let diagramIndex = 0;
		const usedIds = new Set();
		visit(tree, "element", (node) => {
			const id = node.properties?.id;
			if (typeof id === "string") usedIds.add(id);
		});
		visit(tree, "element", (node) => {
			if (node.tagName !== "div" || !node.properties) {
				return;
			}
			const classProp = node.properties.className;
			const hasMarker = Array.isArray(classProp)
				? classProp.includes("plantuml-container")
				: typeof classProp === "string"
					? classProp.split(/\s+/).includes("plantuml-container")
					: false;
			if (!hasMarker) {
				return;
			}

			const lightSrc =
				node.properties["data-plantuml-light"] ||
				node.properties.dataPlantumlLight ||
				"";
			const darkSrc =
				node.properties["data-plantuml-dark"] ||
				node.properties.dataPlantumlDark ||
				lightSrc;
			let altText =
				node.properties["data-plantuml-alt"] ||
				node.properties.dataPlantumlAlt ||
				"";
			if (!altText) {
				altText = extractText(node).trim().slice(0, 200);
			}

			if (!lightSrc) {
				return;
			}

			let diagramId = `plantuml-${diagramIndex++}`;
			while (usedIds.has(diagramId)) {
				diagramId = `plantuml-${diagramIndex++}`;
			}
			usedIds.add(diagramId);

			const img = h("img", {
				class: PLANTUML_IMAGE,
				alt: altText || "PlantUML diagram",
				src: lightSrc,
				"data-light-src": lightSrc,
				"data-dark-src": darkSrc,
				loading: "lazy",
				decoding: "async",
			});

			const wrapper = h(
				"div",
				{
					class: `${DIAGRAM_WRAPPER} ${PLANTUML_WRAPPER}`,
					id: diagramId,
				},
				[img],
			);

			node.properties = {
				class: `${DIAGRAM_CONTAINER} ${PLANTUML_CONTAINER}`,
			};
			node.children = [wrapper];

			foundAny = true;
		});

		if (foundAny && !scriptInjectedTrees.has(tree)) {
			scriptInjectedTrees.add(tree);
			const script = h(
				"script",
				{ type: "text/javascript" },
				plantumlThemeScript,
			);
			tree.children = [...(tree.children || []), script];
		}
	};
}
