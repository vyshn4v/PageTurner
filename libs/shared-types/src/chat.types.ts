export type ChatStreamStep = 'searching' | 'generating' | 'evaluating' | 'correcting' | 'finalizing';

export interface ChatStreamStatusEvent {
  step: ChatStreamStep;
  message: string;
  iteration?: number;
  score?: number;
}

export interface ChatStreamTokenEvent {
  token: string;
}

export interface ChatStreamCompleteEvent {
  answer: string;
  sourceCitation?: string;
  evaluationScore?: number;
  iterations?: number;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  sourceCitation?: string;
  evaluationScore?: number;
  status?: string;
  step?: ChatStreamStep;
  isStreaming?: boolean;
  iterations?: number;
  timestamp: string;
}

export interface AskQuestionDto {
  question: string;
}

export interface AskQuestionResponse {
  answer: string;
  sourceCitation?: string;
  evaluationScore?: number;
  iterations?: number;
}

