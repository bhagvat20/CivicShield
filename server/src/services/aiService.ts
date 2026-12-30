import { env } from '../config/env';

/**
 * Replaceable AI Service Layer.
 *
 * CivicShield does NOT claim to use an AI model unless an external provider
 * and API key are explicitly configured and verified. By default this adapter
 * transparently reports `mode: 'deterministic-rules-only'`.
 */
export interface AIAnalysisResult {
  available: boolean;
  provider: string;
  mode: 'deterministic-rules-only' | 'external-ai';
  suggestedCategorySlug?: string;
  summary?: string;
  note: string;
}

export interface ICivicAIService {
  getStatus(): { configured: boolean; provider: string; model: string | null };
  analyzeComplaintText(title: string, description: string): Promise<AIAnalysisResult>;
}

class DefaultRuleBasedFallbackAI implements ICivicAIService {
  getStatus() {
    return {
      configured: false,
      provider: 'none',
      model: null,
    };
  }

  async analyzeComplaintText(_title: string, _description: string): Promise<AIAnalysisResult> {
    return {
      available: false,
      provider: 'none',
      mode: 'deterministic-rules-only',
      note: 'No external AI model is configured. CivicShield uses the transparent deterministic risk-scoring and duplicate-detection rules engines.',
    };
  }
}

let activeService: ICivicAIService = new DefaultRuleBasedFallbackAI();

export function registerAIService(service: ICivicAIService): void {
  activeService = service;
}

export function getAIService(): ICivicAIService {
  if (env.ai.provider === 'none' || !env.ai.apiKey) {
    return activeService;
  }
  return activeService;
}
