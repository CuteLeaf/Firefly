import type { CodeHostPlatform } from "../../src/utils/code-host-card/index";
import { cnbCodeHostFetchers } from "./cnb";
import { githubCodeHostFetchers } from "./github";
import type { CodeHostCardFetcherMap } from "./shared";

/**
 * 每个已注册平台都必须在这里提供抓取器；
 * 新增平台时添加对应文件并注册，类型检查会保证平台与抓取器完整对应。
 */
export const CODE_HOST_CARD_FETCHERS: Record<
	CodeHostPlatform,
	CodeHostCardFetcherMap
> = {
	github: githubCodeHostFetchers,
	cnb: cnbCodeHostFetchers,
};
