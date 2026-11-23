import { ApiResponse } from '@workspace/shared-types';
import { useAuthStore } from '../stores/auth.store';

const API_BASE = '/api';

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = useAuthStore.getState().token;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const json: ApiResponse<T> = await res.json();

  if (!res.ok || !json.success) {
    const errorMessage = json.error?.message || json.message || 'Request failed';
    throw new Error(errorMessage);
  }

  return json.data as T;
}

export interface StreamEvent<T = any> {
  event: string;
  data: T;
}

export async function* apiStream<T = any>(
  endpoint: string,
  options: RequestInit = {}
): AsyncGenerator<StreamEvent<T>> {
  const token = useAuthStore.getState().token;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errorMessage = `Request failed (${res.status})`;
    try {
      const errJson = await res.json();
      errorMessage = errJson.message || errJson.error?.message || errorMessage;
    } catch {
      // ignore non-json
    }
    throw new Error(errorMessage);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response body is not readable');
  }

  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';

    for (const block of blocks) {
      if (!block.trim()) continue;
      let eventType = 'message';
      let dataStr = '';

      for (const line of block.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.startsWith('event:')) {
          eventType = trimmed.slice(6).trim();
        } else if (trimmed.startsWith('data:')) {
          dataStr = trimmed.slice(5).trim();
        }
      }

      if (dataStr) {
        try {
          const parsed = JSON.parse(dataStr);
          yield { event: eventType, data: parsed };
        } catch {
          yield { event: eventType, data: dataStr as any };
        }
      }
    }
  }
}
