import type {PipelineDependencies, PublicationPost, FailureNotice, Stage} from "./pipeline-contracts.ts";

import {CoverError} from "./cover-service.ts";

export class PipelineError extends Error {
  readonly notice: FailureNotice;
  notificationFailed = false;
  constructor(notice: FailureNotice, cause: unknown) {
    super("Publication pipeline failed at " + notice.stage, {cause});
    this.name = "PipelineError";
    this.notice = notice;
  }
}
export class PublicationPipeline {
  private readonly project: string;
  private readonly deps: PipelineDependencies;
  private readonly now: () => number;
  constructor(project: string, deps: PipelineDependencies, now = () => Math.floor(Date.now()/1000)) {
    this.project = project;
    this.deps = deps;
    this.now = now;
  }
  async run(): Promise<number> {
    const d = this.deps;
    let stage: Stage = "scan";
    let posts: PublicationPost[] | undefined;
    let post: PublicationPost | undefined;
    let completed = 0;
    let externalId: string | undefined;
    let publishDate: number | undefined;
    try {
      const queue = await d.repository.pending();
      const ids = new Set<number>();
      for (const item of queue) {
        if (!Number.isSafeInteger(item.id) || item.id <= 0 || ids.has(item.id)) throw Error("Invalid or duplicate post ID: " + item.id);
        ids.add(item.id);
      }
      posts = [...queue].sort((a,b)=>a.id-b.id);
      if (!posts.length) return 0;
      stage = "history";
      const dates = [...await d.publisher.getPublicationDates()];
      for (const item of posts) {
        post = item;
        externalId = undefined;
        publishDate = undefined;
        stage = "schedule-date";
        publishDate = d.scheduler.next(dates);
        if (!Number.isSafeInteger(publishDate) || publishDate <= this.now() || dates.some(date=>date>=publishDate!)) throw Error("Invalid or non-future publication date");
        stage = "render-cover";
        const covers = await d.covers.prepare(item,async reason=>{
          try { await d.notifier.warning({project:this.project,post:{id:item.id,title:item.title},stage:"generate-image",reason}); }
          catch { console.warn("Fallback warning delivery failed for post "+item.id); }
        });
        if (!covers.length) throw Error("No covers prepared");
        stage = "schedule-date";
        if (publishDate <= this.now()) throw Error("Publication date elapsed during rendering");
        stage = "publish";
        const result = await d.publisher.schedule({postId:item.id,message:item.message,covers,publishDate});
        if (typeof result.externalId !== "string" || !result.externalId.trim()) throw Error("Missing publication confirmation ID");
        externalId = result.externalId;
        stage = "save-status";
        await d.repository.markScheduled(item);
        dates.push(publishDate);
        completed++;
      }
      return completed;
    } catch (cause) {
      if (cause instanceof CoverError) stage = cause.stage;
      // Adapter errors must not contain credentials or raw sensitive request data.
      const notice: FailureNotice = {
        project:this.project,stage,post:post && {id:post.id,title:post.title},
        reason:cause instanceof Error ? cause.message : "Unknown failure",
        completed,remaining:posts === undefined ? undefined : posts.length-completed,
        externalId,publishDate,
        retrySafety:!d.publisher.localOnly && (stage==="publish" || stage==="save-status") ? "reconcile-required" : "before-publication",
      };
      const error = new PipelineError(notice,cause);
      try { await d.notifier.failure(notice); } catch { error.notificationFailed = true; }
      throw error;
    }
  }
}
