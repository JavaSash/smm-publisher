import { readFile, mkdir, writeFile, access } from "node:fs/promises";
import { dirname } from "node:path";
import { CloudflareImageGenerator } from "./image-generator.ts";

async function main() {
  const [input, output, ...extra] = process.argv.slice(2);
  if (!input || !output || extra.length || !/\.jpe?g$/i.test(output)) {
    throw new Error("Usage: npm run generate -- prompt.txt output/image.jpg");
  }
  try {
    await access(output);
    throw new Error("Output already exists");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const generator = new CloudflareImageGenerator(
    process.env.CLOUDFLARE_ACCOUNT_ID ?? "",
    process.env.CLOUDFLARE_API_TOKEN ?? "",
  );
  const image = await generator.generate(await readFile(input, "utf8"));
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, image, { flag: "wx" });
  console.log(`Saved JPEG (${image.length} bytes): ${output}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Generation failed");
  process.exitCode = 1;
});
