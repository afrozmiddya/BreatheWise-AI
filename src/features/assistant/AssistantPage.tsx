import { ModuleFoundationView } from '@/components/ui/ModuleFoundationView';

export function AssistantPage() {
  return (
    <ModuleFoundationView
      title="Gemini AI Assistant"
      subtitle="Context-aware environmental advisor powered by server-side @google/genai, grounded strictly in retrieved data."
      phaseLabel="Phase 5 Target"
      emptyTitle="Server-side Gemini endpoint scheduled for Phase 5"
      emptyDescription="Questions will be sent to /api/assistant along with retrieved Open-Meteo readings, returning Zod-validated structured JSON separating facts, recommendations, and assumptions."
      capabilities={[
        'Server-only GEMINI_API_KEY handling with rate limiting and request validation',
        'Structured JSON schema separating factual readings from AI recommendations',
        'Explicit assumptions, limitations, and deterministic fallback if AI is unavailable',
      ]}
      dataBoundaryNote="The assistant will never invent AQI values or override deterministic safety calculations."
    />
  );
}
