import { expect, it } from 'vitest';
import type { CaptionEventDto, SessionListDto } from '@/adapters/api/contracts';
import { causalStreamMapper } from '@/adapters/mappers/causalStreamMapper';
import type { HttpClient } from '@/infrastructure/http/HttpClient';
import { CausalStreamApiRepository } from './CausalStreamApiRepository';

it('requests one model page using its stable model ID', async () => {
  let requestedPath = '';
  const page: SessionListDto = { items: [], total: 12, limit: 5, offset: 5 };
  const http = { request: async (path: string) => { requestedPath = path; return page; } } as HttpClient;
  const result = await new CausalStreamApiRepository(http).listSessions({
    modelId: 'scratch110k', mode: 'LIVE', limit: 5, offset: 5,
  });
  expect(requestedPath).toBe('/api/v1/sessions?limit=5&offset=5&model_id=scratch110k&mode=LIVE');
  expect(result.total).toBe(12);
});

it('retains event type and distinguishes model from step latency', () => {
  const dto: CaptionEventDto = {
    event_id: 'step-1', session_id: 'session-1', event_index: 0,
    timestamp_ms: 1750, start_ms: 0, end_ms: 1750, decision: 'EMIT',
    text: 'Một người đi bộ', model_version: 'scratch110k:cpu',
    model_id: 'scratch110k', is_demo: false, created_at: null,
    event_type: 'micro_step', event_payload: {
      latency_ms: 26.4, model_latency_ms: 11.8, confidence: 0.8,
    },
  };
  const event = causalStreamMapper.captionEvent(dto);
  expect(event.eventType).toBe('micro_step');
  expect(event.modelId).toBe('scratch110k');
  expect(event.inferenceMs).toBe(11.8);
  expect(event.processingDelayMs).toBe(26.4);
  expect(event.confidence).toBe(0.8);
});

it('restores causal-edge person identity from saved event payload', () => {
  const dto: CaptionEventDto = {
    event_id: 'person-1', session_id: 'session-1', event_index: 1,
    timestamp_ms: 1000, start_ms: 0, end_ms: 1000, decision: 'EMIT',
    text: 'A person stands by the counter.', model_version: 'causal_edge_live',
    model_id: 'causal_edge_live', is_demo: false, created_at: null,
    event_type: 'person_caption', event_payload: { track_id: 'E7', action: 'unknown', clarity: 'high' },
  };
  const event = causalStreamMapper.captionEvent(dto);
  expect(event.action).toBe('Mô tả người');
  expect(event.subjectTrackId).toBe('E7');
  expect(event.subjectGeneration).toBe(0);
  expect(event.analysisPayload?.clarity).toBe('high');
});
