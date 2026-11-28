import type { AnalysisSession, ModelCatalogItem, ModelInfo, PredictionEvent, SessionPage, SessionQuery, SystemStatus } from '@/domain/entities/analysis';

export interface CausalStreamRepository {
  createDemoSession(scenarioId: string, signal?: AbortSignal): Promise<AnalysisSession>;
  createLiveSession(source: 'CAMERA' | 'VIDEO', modelId?: string, signal?: AbortSignal): Promise<AnalysisSession>;
  listModels(signal?: AbortSignal): Promise<ModelCatalogItem[]>;
  getSession(sessionId: string, signal?: AbortSignal): Promise<AnalysisSession>;
  advanceDemo(sessionId: string, expectedCursor: number, signal?: AbortSignal): Promise<PredictionEvent>;
  pauseSession(sessionId: string, signal?: AbortSignal): Promise<AnalysisSession>;
  resumeSession(sessionId: string, signal?: AbortSignal): Promise<AnalysisSession>;
  completeSession(sessionId: string, signal?: AbortSignal): Promise<{ finalizationPending: boolean }>;
  listSessions(query?: SessionQuery, signal?: AbortSignal): Promise<SessionPage>;
  listSessionEvents(sessionId: string, signal?: AbortSignal): Promise<PredictionEvent[]>;
  getModelInfo(signal?: AbortSignal): Promise<ModelInfo>;
  getSystemStatus(signal?: AbortSignal): Promise<SystemStatus>;
}
