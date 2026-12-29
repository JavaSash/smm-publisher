import { parseDocument, isMap, isScalar } from "yaml";
import { basename } from "node:path";

const tags = {
  DEV_DIARY: "#КиК_Wimme",
  PERSONAL_FINANCE: "#КиК_финансы",
  TECH: "#Кик_разработка",
  AI: "#Кик_ИИ",
} as const;
type Category = keyof typeof tags;
const statuses = ["DRAFT", "APPROVED", "SCHEDULED", "POSTED", "REJECTED"];

export interface Post {
  id: number;
  category: Category;
  title: string;
  content: string;
  imagePrompt: string;
  hashtags: string[];
  vkMessage: string;
}

function document(source: string) {
  const doc = parseDocument(source);
  if (doc.errors.length || !isMap(doc.contents)) throw new Error("Invalid YAML artifact");
  if (doc.warnings.length) throw new Error("Unsupported YAML artifact");
  return doc;
}

function required(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error("Missing or invalid " + field);
  return value;
}

// Caller supplies only human-approved files from posted/, never draft/.
export function readDraft(source: string, filename: string): Post | null {
  const doc = document(source);
  const status = doc.get("status");
  if (typeof status !== "string" || !statuses.includes(status)) throw new Error("Invalid status");
  if (status !== "DRAFT") return null;
  const match = /^(\d+)_.+\.yaml$/.exec(basename(filename));
  const id = doc.get("id");
  if (!match || typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 || id !== Number(match[1])) {
    throw new Error("ID must match filename prefix");
  }
  const category = required(doc.get("category"), "category");
  if (!Object.hasOwn(tags, category)) throw new Error("Unknown category");
  const title = required(doc.get("title"), "title");
  const content = required(doc.get("content"), "content");
  const imagePrompt = required(doc.get("image_prompt"), "image_prompt");
  const hashtags = content.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  if (!hashtags.includes(tags[category as Category])) throw new Error("Missing category hashtag in content");
  const intro = doc.getIn(["platform_adaptation", "vk", "context_intro"]);
  if (intro !== undefined && intro !== null && typeof intro !== "string") throw new Error("Invalid VK context_intro");
  return { id, category: category as Category, title, content, imagePrompt, hashtags,
    vkMessage: [typeof intro === "string" ? intro.trim() : "", content].filter(Boolean).join("\n\n") };
}

// Call only after successful remote scheduling. Replace just the scalar,
// retaining comments, quoting, whitespace and all other source bytes.
export function markScheduled(source: string, filename: string): string {
  if (!readDraft(source, filename)) throw new Error("Only DRAFT can become SCHEDULED");
  const node = document(source).get("status", true);
  if (!isScalar(node) || !node.range) throw new Error("Missing status range");
  const [start, end] = node.range;
  const original = source.slice(start, end);
  const replacement = original === "DRAFT" ? "SCHEDULED" :
    original === '"DRAFT"' ? '"SCHEDULED"' :
    original === "'DRAFT'" ? "'SCHEDULED'" : null;
  if (replacement === null) throw new Error("Unsupported status scalar style");
  return source.slice(0, start) + replacement + source.slice(end);
}
