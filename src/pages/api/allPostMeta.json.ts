import { getSortedPosts } from "@/utils/content-utils";
import { formatDateToYYYYMMDD } from "@/utils/date-utils";

export async function GET(): Promise<Response> {
	const posts = await getSortedPosts();

	const allPostsData = posts
		.map((post) => ({
			id: post.id,
			title: post.data.title,
			// 加密文章只暴露标题：日历只用日期，推荐位客户端也已按 password 过滤
			description: post.data.password ? "" : post.data.description,
			published: post.data.published.getTime(),
			publishedDate: formatDateToYYYYMMDD(post.data.published),
			category: post.data.category || "",
			password: !!post.data.password,
		}))
		// 日历按纯日期排序，忽略置顶
		.sort((a, b) => b.published - a.published);

	return new Response(JSON.stringify(allPostsData));
}
