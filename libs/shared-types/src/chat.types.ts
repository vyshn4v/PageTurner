export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  sourceCitation?: string;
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
