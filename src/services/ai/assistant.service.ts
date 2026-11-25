import {
  AssistantRequestSchema,
  AssistantStructuredResponseSchema,
  type AssistantRequest,
  type AssistantStructuredResponse,
} from '@/types';
import { apiFetch } from '../http';

export async function askAssistant(
  payload: AssistantRequest,
  signal?: AbortSignal
): Promise<AssistantStructuredResponse> {
  const validatedRequest = AssistantRequestSchema.parse(payload);

  return apiFetch({
    url: '/api/assistant',
    method: 'POST',
    body: validatedRequest,
    schema: AssistantStructuredResponseSchema,
    signal,
    timeoutMs: 20_000,
  });
}
