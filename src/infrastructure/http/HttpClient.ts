import { getAccessToken } from '@/infrastructure/auth/supabaseAuth';
import { authMode } from '@/infrastructure/auth/supabaseAuth';
import { getLocalCsrfToken } from '@/infrastructure/auth/localAuth';

export class ApiError extends Error {
  public constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details: unknown = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ErrorEnvelope {
  error?: { code?: string; message?: string; details?: unknown };
}

export class HttpClient {
  public constructor(
    private readonly baseUrl: string,
    private readonly timeoutMs: number,
  ) {}

  public async request<T>(path: string, init: RequestInit = {}, timeoutMs = this.timeoutMs): Promise<T> {
    return this.fetchPayload<T>(path, init, timeoutMs, (response) => this.parseBody(response));
  }

  public requestBlob(path: string, init: RequestInit = {}): Promise<Blob> {
    return this.fetchPayload(path, init, this.timeoutMs, (response) => response.blob());
  }

  private async fetchPayload<T>(
    path: string, init: RequestInit, timeoutMs: number,
    read: (response: Response) => Promise<unknown>,
  ): Promise<T> {
    const timeoutController = new AbortController();
    const timeoutId = window.setTimeout(() => timeoutController.abort(), timeoutMs);
    const signal = init.signal
      ? AbortSignal.any([init.signal, timeoutController.signal])
      : timeoutController.signal;

    try {
      const token = await getAccessToken();
      const local = authMode === 'local';
      const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes((init.method ?? 'GET').toUpperCase());
      const csrf = local && unsafe ? getLocalCsrfToken() : null;
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        signal,
        credentials: local ? 'include' : init.credentials,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}), ...init.headers },
      });
      const payload = response.ok ? await read(response) : await this.parseBody(response);
      if (!response.ok) {
        if (local && response.status === 401) window.dispatchEvent(new Event('causalstream:auth-expired'));
        const envelope = payload as ErrorEnvelope;
        throw new ApiError(
          envelope.error?.code ?? 'HTTP_ERROR',
          envelope.error?.message ?? `Request failed with status ${response.status}.`,
          response.status,
          envelope.error?.details,
        );
      }
      return payload as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new ApiError('REQUEST_ABORTED', 'Yêu cầu đã bị hủy hoặc quá thời gian chờ.', 0);
      }
      throw new ApiError('NETWORK_ERROR', 'Không thể kết nối tới CausalStream Backend.', 0, error);
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  private async parseBody(response: Response): Promise<unknown> {
    if (response.status === 204) return null;
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new ApiError('INVALID_RESPONSE', 'Backend trả về dữ liệu không hợp lệ.', response.status);
    }
  }
}
