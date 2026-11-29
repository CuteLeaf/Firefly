// LQIP 方案来源: https://blog.cosine.ren/post/astro-lqip-implementation

import fs from "node:fs/promises";
import path from "node:path";
import { glob } from "glob";
import sharp from "sharp";

const SRC_DIR = "src";
const PUBLIC_DIR = "public";
const OUTPUT_FILE = "src/constants/lqips.json";
// 需要忽略的目录（相对于项目根目录）
const IGNORE_DIRS = [
	"public/favicon/**",
	"public/pio/**",
	"public/assets/images/effects/**",
	"public/assets/music/**",
	"public/vndb-covers/**",
];

interface RgbColor {
	r: number;
	g: number;
	b: number;
}

type LqipMap = Record<string, string>;

function rgbToHex(color: RgbColor): string {
	const hex = (n: number) => n.toString(16).padStart(2, "0");
	return `#${hex(color.r)}${hex(color.g)}${hex(color.b)}`;
}

async function processImage(imagePath: string): Promise<string | null> {
	try {
		const { data, info } = await sharp(imagePath)
			.resize(2, 2, { fit: "fill" })
			.raw()
			.toBuffer({ resolveWithObject: true });

		const channels = info.channels;
		const colors: RgbColor[] = [];

		for (let i = 0; i < 4; i++) {
			const offset = i * channels;
			colors.push({
				r: data[offset],
				g: data[offset + 1],
				b: data[offset + 2],
			});
		}

		// 使用 corners[0], [1], [3] 生成 135deg 斜向渐变
		const compact = `${rgbToHex(colors[0]).slice(1)}${rgbToHex(colors[1]).slice(1)}${rgbToHex(colors[3]).slice(1)}`;
		return compact;
	} catch (error) {
		console.error(`Error processing ${imagePath}:`, error);
		return null;
	}
}

function filePathToKey(filePath: string): string {
	if (filePath.startsWith(PUBLIC_DIR)) {
		return `public:${path.relative(PUBLIC_DIR, filePath).replace(/\\/g, "/")}`;
	}
	return `src:${path.relative(SRC_DIR, filePath).replace(/\\/g, "/")}`;
}

async function main() {
	const files = await glob("{src,public}/**/*.{png,jpg,jpeg,webp,avif}", {
		ignore: IGNORE_DIRS,
	});

	if (files.length === 0) {
		console.log("No image files found.");
		return;
	}

	const snapshot = async (file: string): Promise<string> => {
		try {
			const stat = await fs.stat(file);
			return `${stat.size}:${stat.mtimeMs}`;
		} catch {
			return "missing";
		}
	};
	const inputsBefore = await Promise.all(files.map(snapshot));

	// 每次全量重算：仅 2×2 缩放，代价很小；避免原位换图后沿用旧占位色。
	// 以旧表为底，单张图片失败时保留旧值；只删除已不存在的图片键。
	let existing: LqipMap = {};
	try {
		existing = JSON.parse(await fs.readFile(OUTPUT_FILE, "utf-8")) as LqipMap;
	} catch {
		// 首次生成或旧文件损坏时从空表开始
	}
	const lqips: LqipMap = { ...existing };
	const seen = new Set<string>();
	let processed = 0;
	for (const file of files) {
		const filePath = path.resolve(file);
		const key = filePathToKey(file);
		seen.add(key);
		process.stdout.write(`\rProcessing ${processed + 1}/${files.length}...`);
		const compact = await processImage(filePath);
		if (compact !== null) {
			lqips[key] = compact;
			processed++;
		}
	}
	for (const key of Object.keys(lqips)) {
		if (!seen.has(key)) delete lqips[key];
	}

	const inputsAfter = await Promise.all(files.map(snapshot));
	if (inputsAfter.some((value, index) => value !== inputsBefore[index])) {
		console.error(
			"Images changed during LQIP generation; skipping write so the next run can recompute.",
		);
		return;
	}

	const dir = path.dirname(OUTPUT_FILE);
	await fs.mkdir(dir, { recursive: true });
	await fs.writeFile(OUTPUT_FILE, JSON.stringify(lqips, null, 2), "utf-8");

	console.log(
		`\nDone! Processed ${processed}/${files.length} images. Total: ${Object.keys(lqips).length}. Output: ${OUTPUT_FILE}`,
	);
}

main();
