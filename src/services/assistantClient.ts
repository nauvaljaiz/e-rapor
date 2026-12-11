import type {
  AssistantApiResponse,
  AssistantChatTurn,
  AssistantContext,
} from '../utils/assistantKnowledge';

export async function sendAssistantChatMessage(
  messages: AssistantChatTurn[],
  context: AssistantContext,
  signal?: AbortSignal,
): Promise<AssistantApiResponse> {
  const response = await fetch('/api/assistant/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ messages, context }),
    signal,
  });

  const data = (await response.json().catch(() => null)) as
    | (Partial<AssistantApiResponse> & { error?: string })
    | null;

  if (!response.ok) {
    throw new Error(
      data?.error ||
        'Maaf, Asisten sedang tidak dapat dihubungi. Silakan coba beberapa saat lagi.',
    );
  }

  return {
    reply: typeof data?.reply === 'string' ? data.reply : '',
    suggestedActions: Array.isArray(data?.suggestedActions) ? data.suggestedActions : [],
    followUpQuestions: Array.isArray(data?.followUpQuestions) ? data.followUpQuestions : [],
  };
}
