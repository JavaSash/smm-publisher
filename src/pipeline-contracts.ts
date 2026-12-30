export interface PublicationPost {
  id: number;
  category: string;
  title: string;
  imagePrompt: string;
  message: string;
}
export interface PostRepository {
  pending(): Promise<PublicationPost[]>;
  markScheduled(post: PublicationPost): Promise<void>;
}
export interface CoverStrategy {
  render(post: PublicationPost, image: Buffer): Promise<Buffer>;
}
export interface PublicationScheduler {
  next(dates: readonly number[]): number;
}
export interface Publication {
  postId: number;
  message: string;
  covers: Buffer[];
  publishDate: number;
}
export interface PublicationResult { externalId: string }
export interface Publisher {
  readonly localOnly?: boolean;
  getPublicationDates(): Promise<number[]>;
  schedule(publication: Publication): Promise<PublicationResult>;
}
export type Stage = "scan" | "history" | "schedule-date" | "generate-image" | "load-background" | "render-cover" | "publish" | "save-status";
export interface FailureNotice {
  project: string;
  stage: Stage;
  post?: {id: number; title: string};
  reason: string;
  completed: number;
  remaining?: number;
  externalId?: string;
  publishDate?: number;
  retrySafety: "before-publication" | "reconcile-required";
}
export interface WarningNotice { project: string; post: {id:number;title:string}; stage: "generate-image"; reason: string }
export interface Notifier { failure(notice: FailureNotice): Promise<void>; warning(notice: WarningNotice): Promise<void> }
export interface CoverPreparation { prepare(post: PublicationPost, warn: (reason:string)=>Promise<void>): Promise<Buffer[]> }
export interface PipelineDependencies {
  repository: PostRepository;
  covers: CoverPreparation;
  scheduler: PublicationScheduler;
  publisher: Publisher;
  notifier: Notifier;
}
