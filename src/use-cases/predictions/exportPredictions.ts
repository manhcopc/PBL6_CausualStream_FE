import type { PredictionEvent } from '@/domain/entities/analysis';

export function exportPredictions(rows: PredictionEvent[], type: 'json' | 'csv'): void {
  const columns: Array<[string, (row: PredictionEvent) => unknown]> = [
    ['session_id', (row) => row.sessionId],
    ['model_id', (row) => row.modelId],
    ['event_type', (row) => row.eventType ?? 'caption'],
    ['start_ms', (row) => row.startMs],
    ['end_ms', (row) => row.endMs],
    ['timestamp', (row) => row.timestamp],
    ['subject_track_id', (row) => row.subjectTrackId],
    ['action', (row) => row.action],
    ['confidence', (row) => row.confidence],
    ['inference_ms', (row) => row.inferenceMs],
    ['processing_delay_ms', (row) => row.processingDelayMs],
    ['decision', (row) => row.captionDecision ?? row.decision],
    ['message', (row) => row.message],
    ['event_payload', (row) => row.analysisPayload],
  ];
  const csvCell = (value: unknown): string => `"${String(
    value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : value,
  ).replace(/"/g, '""')}"`;
  const content = type === 'json'
    ? JSON.stringify(rows, null, 2)
    : [columns.map(([name]) => name).join(','),
      ...rows.map((row) => columns.map(([, getValue]) => csvCell(getValue(row))).join(',')),
    ].join('\n');
  const blob = new Blob([content], { type: type === 'json' ? 'application/json' : 'text/csv' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `causalstream-events.${type}`;
  link.click();
  URL.revokeObjectURL(objectUrl);
}
