import { h } from "hastscript";
import { visit } from "unist-util-visit";
import { shouldAddNoReferrer } from "../utils/image-utils.ts";

/**
 * 将带有 alt 文本的图片转换为包含 figcaption 的 figure 元素的 rehype 插件
 *
 * @returns {Function} A transformer function for the rehype plugin
 */
export default function rehypeFigure() {
	const createFigure = (imgProps) =>
		h("figure", [h("img", { ...imgProps }), h("figcaption", imgProps.alt)]);

	return (tree) => {
		const inlineParents = new Set([
			"a",
			"span",
			"em",
			"strong",
			"b",
			"i",
			"code",
			"small",
			"sub",
			"sup",
			"del",
			"ins",
			"mark",
			"label",
		]);
		// 行内图片也可能需要 referrerpolicy，但不转换成 figure
		visit(tree, "element", (node) => {
			if (node.tagName !== "img") {
				return;
			}
			const imgProps = { ...node.properties };
			if (imgProps.src && shouldAddNoReferrer(imgProps.src)) {
				imgProps.referrerpolicy = "no-referrer";
			}
			node.properties = imgProps;
		});

		// 只转换独占段落的图片，避免 <p> 被 <center>/<figure> 劈开
		visit(tree, "element", (node, index, parent) => {
			if (!parent || typeof index !== "number") {
				return;
			}
			let imgNode;
			if (node.tagName === "p" && node.children.length === 1) {
				const child = node.children[0];
				if (child?.type === "element" && child.tagName === "img") {
					imgNode = child;
				}
			} else if (
				node.tagName === "img" &&
				parent.tagName !== "p" &&
				parent.tagName !== "figure" &&
				!inlineParents.has(parent.tagName)
			) {
				imgNode = node;
			}
			if (!imgNode) {
				return;
			}
			const classRaw = imgNode.properties?.className;
			const classNames = Array.isArray(classRaw)
				? classRaw
				: typeof classRaw === "string"
					? classRaw.split(/\s+/)
					: [];
			if (classNames.includes("plantuml-image")) {
				return;
			}
			const alt = imgNode.properties?.alt;
			if (!alt || !String(alt).trim()) {
				return;
			}
			parent.children[index] = createFigure(imgNode.properties);
		});
	};
}
