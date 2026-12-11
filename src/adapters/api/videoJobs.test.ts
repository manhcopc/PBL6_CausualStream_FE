import { beforeEach, describe, expect, it, vi } from 'vitest';

const request = vi.hoisted(() => vi.fn());
vi.mock('@/infrastructure/http/HttpClient', () => ({
  ApiError: class ApiError extends Error {
    constructor(public code: string, message: string, public status: number) { super(message); }
  },
  HttpClient: class HttpClient { request = request; },
}));

import { queueVideoJob, uploadVideo, type VideoJob } from './videoJobs';

const job = (uploaded_bytes: number): VideoJob => ({
  id: 'job-1', session_id: 'session-1', status: 'UPLOADING', total_bytes: 3,
  uploaded_bytes, duration_ms: null, progress_ms: 0, error: null,
  can_retry: false, file_deleted_at: null,
});

const file = new Blob(['abc'], { type: 'video/mp4' }) as File;

describe('video upload and analysis start', () => {
  beforeEach(() => request.mockReset());

  it('keeps a completed upload unqueued until the user starts analysis', async () => {
    request.mockResolvedValueOnce(job(0)).mockResolvedValueOnce(job(3)).mockResolvedValueOnce({ ...job(3), status: 'QUEUED' });
    const progress = vi.fn();
    const uploaded = await uploadVideo(file, 'scratch110k', new AbortController().signal, progress);

    expect(uploaded.status).toBe('UPLOADING');
    expect(uploaded.uploaded_bytes).toBe(3);
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      '/api/v1/video-jobs', '/api/v1/video-jobs/job-1/chunk?offset=0',
    ]);
    expect(progress).toHaveBeenCalledTimes(2);

    await queueVideoJob(uploaded.id);
    expect(request.mock.calls[2][0]).toBe('/api/v1/video-jobs/job-1/queue');
  });

  it('resumes the saved upload at the server offset', async () => {
    request.mockResolvedValueOnce(job(3));
    const uploaded = await uploadVideo(file, 'scratch110k', new AbortController().signal, vi.fn(), job(1));
    expect(uploaded.uploaded_bytes).toBe(3);
    expect(request.mock.calls.map(([path]) => path)).toEqual(['/api/v1/video-jobs/job-1/chunk?offset=1']);
    expect((request.mock.calls[0][1].body as Blob).size).toBe(2);
  });
});
