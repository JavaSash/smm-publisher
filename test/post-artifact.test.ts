import { test } from "node:test";
import assert from "node:assert/strict";
import { readDraft, markScheduled } from "../src/post-artifact.ts";

const filename = "001_new_agent_roles.yaml";
const draft = `version: "1.2"
id: 1
channel: "Код и кошелёк"
category: AI
size: S
status: DRAFT # keep comment
title: "🤖 Пополнение в отделе разработки"
content: |-
  Текст поста.

  #Кик_ИИ
platform_adaptation:
  vk:
    context_intro: Контекст
image_prompt: Editorial illustration
`;
test("reads existing SMM format and assembles VK body without title", () => {
  const post = readDraft(draft, filename)!;
  assert.equal(post.id, 1);
  assert.equal(post.title, "🤖 Пополнение в отделе разработки");
  assert.equal(post.imagePrompt, "Editorial illustration");
  assert.deepEqual(post.hashtags, ["#Кик_ИИ"]);
  assert.equal(post.vkMessage, "Контекст\n\nТекст поста.\n\n#Кик_ИИ");
});
test("only DRAFT is eligible", () => {
  for (const status of ["APPROVED", "SCHEDULED", "POSTED", "REJECTED"]) {
    assert.equal(readDraft(draft.replace("DRAFT", status), "legacy.yaml"), null);
  }
});
test("rejects unknown status", () => assert.throws(() => readDraft(draft.replace("DRAFT", "OTHER"), filename), /status/));
test("rejects mismatched or missing id", () => {
  assert.throws(() => readDraft(draft, "002_other.yaml"), /ID/);
  assert.throws(() => readDraft(draft.replace("id: 1\n", ""), filename), /ID/);
});
test("requires category hashtag in content", () => assert.throws(() => readDraft(draft.replace("#Кик_ИИ", "#other"), filename), /hashtag/));
test("requires image prompt for automated generation", () => assert.throws(() => readDraft(draft.replace("image_prompt: Editorial illustration", ""), filename), /image_prompt/));
test("rejects malformed and duplicate YAML keys", () => {
  assert.throws(() => readDraft("status: [", filename), /YAML/);
  assert.throws(() => readDraft(draft + "id: 1\n", filename), /YAML/);
});
test("supports absent VK context", () => {
  assert.equal(readDraft(draft.replace("platform_adaptation:\n  vk:\n    context_intro: Контекст\n", ""), filename)?.vkMessage, "Текст поста.\n\n#Кик_ИИ");
});
test("changes only status preserving comments, quotes and CRLF", () => {
  for (const scalar of ["DRAFT", '"DRAFT"', "'DRAFT'"]) {
    const source = draft.replace("DRAFT", scalar).replaceAll("\n", "\r\n");
    assert.equal(markScheduled(source, filename), source.replace("DRAFT", "SCHEDULED"));
  }
});
test("rejects repeated transition", () => assert.throws(() => markScheduled(markScheduled(draft, filename), filename), /Only DRAFT/));
