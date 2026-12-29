/** A post waiting in the cloud. Shared by the worker and the app. */
export type Status = 'scheduled' | 'creating' | 'processing' | 'publishing' | 'commenting' | 'published' | 'failed' | 'cancelled';
export type Post = {
  id: string;
  /** The video's name in the app. */
  run: string;
  userId: string;
  username: string;
  caption: string;
  comment: string;
  shareToFeed: boolean;
  coverMs?: number;
  /** When it should be public. */
  at: number;
  /** This worker's own address, where Instagram fetches the video. */
  origin: string;
  status: Status;
  /** When it took its present status. */
  since: number;
  /** Tries that have failed. */
  attempts: number;
  nextTry?: number;
  containerId?: string;
  mediaId?: string;
  permalink?: string | null;
  commentId?: string;
  commentError?: string;
  finishedAt?: number;
  error?: string;
};

/** Instagram takes a minute or two to process a video, so it is handed over this long before its time. */
export const LEAD = 10 * 60_000;
