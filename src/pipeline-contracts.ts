import type {ImageGenerator} from "./image-generator.ts";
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
  cover: Buffer;
  publishDate: number;
}
export interface PublicationResult { externalId: string }
export interface Publisher {
  getPublicationDates(): Promise<number[]>;
  schedule(publication: Publication): Promise<PublicationResult>;
}
export type Stage = "scan" | "history" | "schedule-date" | "generate-image" | "render-cover" | "publish" | "save-status";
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
export interface Notifier { failure(notice: FailureNotice): Promise<void> }
export interface PipelineDependencies {
  repository: PostRepository;
  generator: ImageGenerator;
  renderer: CoverStrategy;
  scheduler: PublicationScheduler;
  publisher: Publisher;
  notifier: Notifier;
}
