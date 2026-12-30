/// <reference types="mdast" />
import { h } from "hastscript";
import codeHostCardData from "../constants/code-host-card-data.json" with {
	type: "json",
};
import {
	formatCardDate,
	formatCount,
	getCodeHostCardAvatarUrl,
	getCodeHostCardPlatform,
	getCodeHostCardUrl,
	resolveCodeHostCardTarget,
} from "../utils/code-host-card/index.ts";

function hidden(message) {
	return h("div", { class: "hidden" }, message);
}

function asText(value, fallback) {
	return typeof value === "string" && value.trim().length > 0
		? value
		: fallback;
}

function countText(value) {
	return typeof value === "number" && Number.isFinite(value)
		? formatCount(value)
		: "—";
}

function splitRepo(repo) {
	const index = repo.lastIndexOf("/");
	return {
		owner: index === -1 ? repo : repo.slice(0, index),
		name: index === -1 ? repo : repo.slice(index + 1),
	};
}

function platformLogo(platform) {
	const definition = getCodeHostCardPlatform(platform);
	return definition.logoText
		? h("div", { class: definition.logoClass }, definition.logoText)
		: h("div", { class: definition.logoClass });
}

function avatarNode(avatarUrl) {
	if (!avatarUrl) return h("div", { class: "gc-avatar" });
	const safeUrl = avatarUrl.replaceAll('"', "%22").replaceAll("\\", "%5C");
	return h("div", {
		class: "gc-avatar",
		style: `background-image: url("${safeUrl}"); background-color: transparent;`,
	});
}

function buildTitlebar(platform, target, data) {
	const leftChildren = [];
	if (target.type === "user") {
		const user = target.user ?? "";
		leftChildren.push(
			h("div", { class: "gc-owner" }, [
				avatarNode(getCodeHostCardAvatarUrl(platform, target, data)),
				h("div", { class: "gc-user" }, asText(data?.name, user)),
			]),
		);
	} else {
		const { owner, name } = splitRepo(target.repo ?? "");
		const ownerChildren = [];
		if (target.type === "repo") {
			ownerChildren.push(
				avatarNode(getCodeHostCardAvatarUrl(platform, target, data)),
			);
		}
		ownerChildren.push(h("div", { class: "gc-user" }, owner));
		leftChildren.push(h("div", { class: "gc-owner" }, ownerChildren));
		leftChildren.push(h("div", { class: "gc-divider" }, "/"));
		leftChildren.push(h("div", { class: "gc-repo" }, name));
		let subject = null;
		if (target.type === "issue" || target.type === "pr") {
			subject = `#${target.number ?? ""}`;
		} else if (target.type === "release") {
			subject = data?.tag ?? target.tag ?? null;
		} else if (target.type === "commit") {
			subject =
				data?.shortSha ??
				(typeof data?.sha === "string" ? data.sha.slice(0, 7) : null) ??
				target.ref ??
				null;
		}
		if (subject) {
			leftChildren.push(h("div", { class: "gc-subject" }, subject));
		}
	}
	return h("div", { class: "gc-titlebar" }, [
		h("div", { class: "gc-titlebar-left" }, leftChildren),
		platformLogo(platform),
	]);
}

function buildDescription(target, data) {
	const hasData = data !== null;
	switch (target.type) {
		case "repo":
			if (!hasData) return "Repository details unavailable";
			return asText(data.description, "Description not set");
		case "issue":
			return hasData
				? asText(data.title, "Issue details unavailable")
				: "Issue details unavailable";
		case "pr":
			return hasData
				? asText(data.title, "Pull request details unavailable")
				: "Pull request details unavailable";
		case "release":
			if (!hasData) return "Release details unavailable";
			return asText(
				data.title,
				asText(data.tag, asText(target.tag, "Release details unavailable")),
			);
		case "commit":
			if (!hasData) return "Commit details unavailable";
			return asText(data.message, "Commit details unavailable");
		case "user":
			if (!hasData) return "User details unavailable";
			return asText(data.description, "No description");
		default:
			return "";
	}
}

function stateMeta(data) {
	const state = asText(data?.state, null);
	const normalized =
		typeof state === "string" ? state.toLowerCase().replace(/[^a-z]/g, "") : "";
	const extra = ["open", "closed", "merged"].includes(normalized)
		? `is-${normalized}`
		: undefined;
	return h(
		"div",
		{ class: extra ? `gc-state ${extra}` : "gc-state" },
		state ?? "—",
	);
}

function buildInfobar(target, data) {
	const hasData = data !== null;
	const meta = (className, text) => h("div", { class: className }, text);
	if (target.type === "repo") {
		return h("div", { class: "gc-infobar" }, [
			meta("gc-stars", countText(data?.stars)),
			meta("gc-forks", countText(data?.forks)),
			meta("gc-license", hasData ? asText(data?.license, "no-license") : "—"),
			h(
				"span",
				{ class: "gc-language" },
				hasData ? asText(data?.language, "Unavailable") : "—",
			),
		]);
	}
	if (target.type === "issue" || target.type === "pr") {
		const items = [
			stateMeta(data),
			meta("gc-author", hasData ? asText(data?.author, "—") : "—"),
		];
		if (target.type === "issue") {
			items.push(meta("gc-comments", countText(data?.comments)));
		} else {
			const branches =
				hasData && data?.headRef && data?.baseRef
					? `${data.headRef} → ${data.baseRef}`
					: "—";
			items.push(meta("gc-branches", branches));
		}
		return h("div", { class: "gc-infobar" }, items);
	}
	if (target.type === "release") {
		const items = [
			meta("gc-author", hasData ? asText(data?.author, "—") : "—"),
			meta("gc-date", hasData ? formatCardDate(data?.date) : "—"),
		];
		if (hasData && data?.prerelease === true) {
			items.push(meta("gc-prerelease", "pre-release"));
		}
		return h("div", { class: "gc-infobar" }, items);
	}
	if (target.type === "commit") {
		return h("div", { class: "gc-infobar" }, [
			meta("gc-author", hasData ? asText(data?.author, "—") : "—"),
			meta("gc-date", hasData ? formatCardDate(data?.date) : "—"),
		]);
	}
	return h("div", { class: "gc-infobar" }, [
		meta("gc-repos", countText(data?.repos)),
		meta("gc-followers", countText(data?.followers)),
	]);
}

function buildCard(platform, target, data) {
	const cardUuid = `PC${Math.random().toString(36).slice(-6)}`;
	const properties = {
		class: `card-github card-${target.type} card-host-${platform} no-styling`,
		href: getCodeHostCardUrl(platform, target, data),
		target: "_blank",
		rel: "noopener noreferrer",
		"data-platform": platform,
		"data-type": target.type,
	};
	if (target.repo) properties.repo = target.repo;
	if (target.user) properties.user = target.user;
	return h(`a#${cardUuid}-card`, properties, [
		buildTitlebar(platform, target, data),
		h("div", { class: "gc-description" }, buildDescription(target, data)),
		buildInfobar(target, data),
	]);
}

export function createCodeHostCardComponent(platform) {
	return function CodeHostCardComponent(properties, children) {
		if (Array.isArray(children) && children.length !== 0) {
			return hidden(
				`Invalid directive. ("${platform}" directive must be a leaf directive, e.g. "::${platform}{repo="owner/repo"}")`,
			);
		}
		const resolution = resolveCodeHostCardTarget(platform, properties ?? {});
		if (!resolution.ok) return hidden(resolution.message);
		const data = codeHostCardData[resolution.key] ?? null;
		return buildCard(platform, resolution.target, data);
	};
}
