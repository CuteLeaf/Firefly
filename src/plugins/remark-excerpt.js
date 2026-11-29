// biome-ignore lint/suspicious/noShadowRestrictedNames: <toString from mdast-util-to-string>
import { toString } from "mdast-util-to-string";
import { visit } from "unist-util-visit";

/* Use the post's first paragraph as the excerpt */
export function remarkExcerpt() {
	return (tree, { data }) => {
		let excerpt = "";
		for (const node of tree.children) {
			if (node.type !== "paragraph" || node.data?.hName) {
				continue;
			}
			let hasImage = false;
			visit(node, ["image", "imageReference"], () => {
				hasImage = true;
				return false;
			});
			if (hasImage) {
				continue;
			}
			excerpt = toString(node);
			break;
		}
		data.astro.frontmatter.excerpt = excerpt;
	};
}
