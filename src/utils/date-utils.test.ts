import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	formatDateToYYYYMMDD,
	formatDynamicDate,
	formatTimezoneOffset,
	isDateOnly,
} from "./date-utils";

// 断言只走与运行时区无关的分支（UTC 取值 / 显式 timeZone），保证 CI 结果稳定。
describe("isDateOnly", () => {
	it("识别 YAML 纯日期字符串", () => {
		assert.equal(isDateOnly("2026-11-29"), true);
		assert.equal(isDateOnly(" 2026-11-29 "), true);
		assert.equal(isDateOnly("2026-11-29T08:00:00+08:00"), false);
	});

	it("识别解析为 UTC 午夜的 Date", () => {
		assert.equal(isDateOnly(new Date("2026-11-29")), true);
		assert.equal(isDateOnly(new Date("2026-11-29T00:00:01Z")), false);
	});
});

describe("formatDateToYYYYMMDD", () => {
	it("纯日期不随运行时区倒退一天", () => {
		assert.equal(formatDateToYYYYMMDD("2026-11-29"), "2026-11-29");
		assert.equal(formatDateToYYYYMMDD(new Date("2026-11-29")), "2026-11-29");
	});

	it("空值与非法日期返回空串", () => {
		assert.equal(formatDateToYYYYMMDD(""), "");
		assert.equal(formatDateToYYYYMMDD("not-a-date"), "");
	});
});

describe("formatDynamicDate", () => {
	it("纯日期补零点，带时间的值按 UTC 输出", () => {
		assert.equal(formatDynamicDate("2026-11-29"), "2026-11-29 00:00:00");
		assert.equal(
			formatDynamicDate(new Date("2026-11-29T13:45:00Z")),
			"2026-11-29 13:45:00",
		);
		assert.equal(formatDynamicDate(""), "");
	});
});

describe("formatTimezoneOffset", () => {
	it("归一化 GMT 前缀与前导零", () => {
		assert.equal(formatTimezoneOffset("Asia/Shanghai", "2026-06-01"), "UTC+8");
		assert.equal(formatTimezoneOffset("Asia/Kolkata", "2026-06-01"), "UTC+5:30");
	});
});
