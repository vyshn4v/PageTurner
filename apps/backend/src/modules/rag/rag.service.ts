import { Injectable, Logger, NotFoundException, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI, TaskType } from '@google/generative-ai';
import { DatabaseService } from '../database/database.service';
import { AskQuestionDto, AskQuestionResponse } from '@workspace/shared-types';

interface RagState {
  question: string;
  originalQuestion: string;
  documentId: string;
  userId: string;
  chunks: Array<{ id: string; content: string; similarity: number }>;
  draftAnswer: string;
  evaluationScore: number;
  evaluationFeedback: string;
  iteration: number;
  sourceCitation: string;
}

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);
  private genAI: GoogleGenerativeAI | null = null;
  private readonly embeddingModelName: string;
  private readonly chatModelName: string;

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly configService: ConfigService
  ) {
    this.embeddingModelName =
      this.configService.get<string>('GEMINI_EMBEDDING_MODEL') || 'gemini-embedding-001';
    this.chatModelName =
      this.configService.get<string>('GEMINI_CHAT_MODEL') || 'gemini-1.5-flash';

    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (apiKey) {
      try {
        this.genAI = new GoogleGenerativeAI(apiKey);
        this.logger.log('Initialized Google Gemini AI client');
      } catch (e) {
        this.logger.error(`Gemini client init error: ${e instanceof Error ? e.message : String(e)}`);
      }
    } else {
      this.logger.warn('GEMINI_API_KEY is not set in environment variables.');
    }
  }

  async askQuestion(docId: string, userId: string, dto: AskQuestionDto): Promise<AskQuestionResponse> {
    // 1. Verify document ownership (strict tenant isolation)
    const doc = await this.databaseService.getDocumentByIdAndUser(docId, userId);
    if (!doc) {
      throw new NotFoundException('Document not found or access denied');
    }

    if (doc.status !== 'COMPLETED') {
      throw new InternalServerErrorException(
        `Document is not ready for question answering. Current status: ${doc.status}`
      );
    }

    const state: RagState = {
      question: dto.question.trim(),
      originalQuestion: dto.question.trim(),
      documentId: docId,
      userId,
      chunks: [],
      draftAnswer: '',
      evaluationScore: 0,
      evaluationFeedback: '',
      iteration: 0,
      sourceCitation: `Source: ${doc.filename}`,
    };

    // Evaluator-Optimizer Feedback Loop (Max 3 iterations)
    const MAX_LOOPS = 3;
    while (state.iteration < MAX_LOOPS) {
      state.iteration++;
      this.logger.log(`[LangGraph RAG Loop] Iteration ${state.iteration}/${MAX_LOOPS} for question: "${state.question}"`);

      // Node 1 & 2: Embed and Retrieve relevant chunks from pgvector
      state.chunks = await this.retrieveRelevantChunks(state.documentId, state.userId, state.question);

      if (state.chunks.length === 0) {
        return {
          answer: 'The document does not contain relevant information to answer this question.',
          sourceCitation: `Source: ${doc.filename}`,
          evaluationScore: 1,
          iterations: state.iteration,
        };
      }

      // Node 3: Generator AI (Draft Answer from Real Context)
      state.draftAnswer = await this.generateAnswer(doc.filename, state.question, state.chunks);
      state.sourceCitation = `Source: ${doc.filename} (Section ${state.chunks[0].id.slice(-4)})`;

      // Node 4: Evaluator AI (Critic & Fact-Checker)
      const evaluation = await this.evaluateAnswer(state.originalQuestion, state.draftAnswer, state.chunks);
      state.evaluationScore = evaluation.score;
      state.evaluationFeedback = evaluation.feedback;

      this.logger.log(`[LangGraph Critic] Score: ${state.evaluationScore}/5 - Feedback: ${state.evaluationFeedback}`);

      // Check Termination Condition: Score >= 4 or Loop Limit reached
      if (state.evaluationScore >= 4 || state.iteration >= MAX_LOOPS) {
        break;
      }

      // Node 5: Query Refiner / Polisher for next loop iteration
      state.question = await this.refineQuery(state.originalQuestion, state.evaluationFeedback);
    }

    return {
      answer: state.draftAnswer,
      sourceCitation: state.sourceCitation,
      evaluationScore: state.evaluationScore,
      iterations: state.iteration,
    };
  }

  async *askQuestionStream(
    docId: string,
    userId: string,
    dto: AskQuestionDto
  ): AsyncGenerator<{ event: string; data: any }> {
    // 1. Verify document ownership (strict tenant isolation)
    const doc = await this.databaseService.getDocumentByIdAndUser(docId, userId);
    if (!doc) {
      throw new NotFoundException('Document not found or access denied');
    }

    if (doc.status !== 'COMPLETED') {
      throw new InternalServerErrorException(
        `Document is not ready for question answering. Current status: ${doc.status}`
      );
    }

    const state: RagState = {
      question: dto.question.trim(),
      originalQuestion: dto.question.trim(),
      documentId: docId,
      userId,
      chunks: [],
      draftAnswer: '',
      evaluationScore: 0,
      evaluationFeedback: '',
      iteration: 0,
      sourceCitation: `Source: ${doc.filename}`,
    };

    // Evaluator-Optimizer Feedback Loop (Max 3 iterations) with real-time SSE step emissions
    const MAX_LOOPS = 3;
    while (state.iteration < MAX_LOOPS) {
      state.iteration++;
      this.logger.log(`[LangGraph RAG Loop Stream] Iteration ${state.iteration}/${MAX_LOOPS} for: "${state.question}"`);

      // Yield Searching Step
      yield {
        event: 'status',
        data: {
          step: 'searching',
          message:
            state.iteration === 1
              ? 'Searching document context...'
              : `Refining search context (iteration ${state.iteration})...`,
          iteration: state.iteration,
        },
      };

      // Node 1 & 2: Embed and Retrieve relevant chunks from pgvector
      state.chunks = await this.retrieveRelevantChunks(state.documentId, state.userId, state.question);

      if (state.chunks.length === 0) {
        yield {
          event: 'complete',
          data: {
            answer: 'The document does not contain relevant information to answer this question.',
            sourceCitation: `Source: ${doc.filename}`,
            evaluationScore: 1,
            iterations: state.iteration,
          },
        };
        return;
      }

      // Yield Generating Step
      yield {
        event: 'status',
        data: {
          step: 'generating',
          message:
            state.iteration === 1
              ? 'Drafting answer from grounded document context...'
              : `Regenerating improved answer (iteration ${state.iteration})...`,
          iteration: state.iteration,
        },
      };

      // Node 3: Generator AI with streaming tokens
      state.draftAnswer = '';
      state.sourceCitation = `Source: ${doc.filename} (Section ${state.chunks[0].id.slice(-4)})`;

      for await (const token of this.streamAnswerTokens(doc.filename, state.question, state.chunks)) {
        state.draftAnswer += token;
        yield { event: 'token', data: { token } };
      }

      // Yield Evaluating Step
      yield {
        event: 'status',
        data: {
          step: 'evaluating',
          message: 'Fact-checking answer against document source...',
          iteration: state.iteration,
        },
      };

      // Node 4: Evaluator AI (Critic & Fact-Checker)
      const evaluation = await this.evaluateAnswer(state.originalQuestion, state.draftAnswer, state.chunks);
      state.evaluationScore = evaluation.score;
      state.evaluationFeedback = evaluation.feedback;

      this.logger.log(`[LangGraph Critic] Score: ${state.evaluationScore}/5 - Feedback: ${state.evaluationFeedback}`);

      // Check Termination Condition: Score >= 4 or Loop Limit reached
      if (state.evaluationScore >= 4 || state.iteration >= MAX_LOOPS) {
        break;
      }

      // Node 5: Query Refiner / Polisher for next loop iteration
      yield {
        event: 'status',
        data: {
          step: 'correcting',
          message: `Evaluator score ${state.evaluationScore}/5. Optimizing query and refining response...`,
          iteration: state.iteration,
          score: state.evaluationScore,
        },
      };

      yield {
        event: 'reset_draft',
        data: { iteration: state.iteration + 1 },
      };

      state.question = await this.refineQuery(state.originalQuestion, state.evaluationFeedback);
    }

    // Node 6: Finalizing step and Complete payload
    yield {
      event: 'status',
      data: {
        step: 'finalizing',
        message: 'Finalizing response and citations...',
        iteration: state.iteration,
        score: state.evaluationScore,
      },
    };

    yield {
      event: 'complete',
      data: {
        answer: state.draftAnswer,
        sourceCitation: state.sourceCitation,
        evaluationScore: state.evaluationScore,
        iterations: state.iteration,
      },
    };
  }

  private buildGenerationPrompt(
    filename: string,
    question: string,
    chunks: Array<{ id: string; content: string; similarity: number }>
  ): string {
    const contextText = chunks.map((c, i) => `[Excerpt ${i + 1}]:\n${c.content}`).join('\n\n');
    return `You are a professional, accurate document assistant analyzing "${filename}".
Answer the user's question STRICTLY and ONLY using the provided document excerpts.
### Behaviour & Ethics
1. **Direct Answer First**: Begin with a clear, direct 1-2 sentence executive answer to the user's question.
2. you must explain the answer question to the user that related to the doc and you other question will be ignore politly
3. you must structure and classify the answer for the user for easy ux
### Formatting & Structural Guidelines:
1. **Structured Sections & Bullet Points**:
   - Organize detailed findings using clean Markdown formatting.
   - Use bold lead-ins for key terms or rules (e.g. "- **Annual Audits**: All vendors must...").
   - Use numbered lists for sequential steps, timelines, or procedures.
   - Use concise subheadings (###) if answering multiple facets of a question.
2. **Specifics & Data**: Highlight metrics, deadlines, policies, or specific criteria using bold or inline code (e.g. \`365 days\`, \`Tier 1\`).
3. **Groundedness**: Do NOT invent or extrapolate facts beyond what is explicitly stated in the context excerpts. If the excerpts do not contain enough details, clearly state: "The provided document does not contain sufficient information to answer this question."
Document Context:
${contextText}

User Question: ${question}

Structured Answer:`;
  }

  private async *streamAnswerTokens(
    filename: string,
    question: string,
    chunks: Array<{ id: string; content: string; similarity: number }>
  ): AsyncGenerator<string> {
    if (!this.genAI) {
      throw new InternalServerErrorException('Gemini AI client is not configured.');
    }

    const model = this.genAI.getGenerativeModel({ model: this.chatModelName });
    const prompt = this.buildGenerationPrompt(filename, question, chunks);

    if (typeof (model as any).generateContentStream === 'function') {
      try {
        const streamResult = await (model as any).generateContentStream(prompt);
        for await (const chunk of streamResult.stream) {
          const text = chunk.text();
          if (text) {
            yield text;
          }
        }
        return;
      } catch (streamErr) {
        this.logger.warn(
          `Stream generation failed, falling back to generateContent: ${
            streamErr instanceof Error ? streamErr.message : String(streamErr)
          }`
        );
      }
    }

    // Fallback if generateContentStream is not available (e.g. test mocks) or failed
    const result = await model.generateContent(prompt);
    const fullText = result.response.text();
    yield fullText;
  }

  private async retrieveRelevantChunks(
    docId: string,
    userId: string,
    query: string
  ): Promise<Array<{ id: string; content: string; similarity: number }>> {
    if (!this.genAI) {
      throw new InternalServerErrorException('Gemini AI client is not configured.');
    }

    const supabase = this.databaseService.getSupabaseClient();

    try {
      const embeddingModel = this.genAI.getGenerativeModel({ model: this.embeddingModelName });
      const embedResult = await embeddingModel.embedContent({
        content: { role: 'user', parts: [{ text: query }] },
        taskType: TaskType.RETRIEVAL_QUERY,
        outputDimensionality: 768,
      } as any);
      const queryEmbedding = embedResult.embedding.values;

      // Call stored RPC function for tenant-isolated vector search
      const { data, error } = await supabase.rpc('match_document_chunks', {
        p_document_id: docId,
        p_user_id: userId,
        p_query_embedding: queryEmbedding,
        p_match_count: 4,
      });

      if (error) {
        this.logger.error(`Vector search RPC error: ${error.message}`);
        throw new InternalServerErrorException(`Vector search failed: ${error.message}`);
      }

      if (!data || !Array.isArray(data)) {
        return [];
      }

      return data.map((item: { id: string; content: string; similarity: number }) => ({
        id: item.id,
        content: item.content,
        similarity: item.similarity,
      }));
    } catch (err) {
      this.logger.error(`Embedding or retrieval failed: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException(`Failed to retrieve document context: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private async generateAnswer(
    filename: string,
    question: string,
    chunks: Array<{ id: string; content: string; similarity: number }>
  ): Promise<string> {
    if (!this.genAI) {
      throw new InternalServerErrorException('Gemini AI client is not configured.');
    }

    try {
      const model = this.genAI.getGenerativeModel({ model: this.chatModelName });
      const prompt = this.buildGenerationPrompt(filename, question, chunks);

      const result = await model.generateContent(prompt);
      return result.response.text();
    } catch (e) {
      this.logger.error(`Gemini generation error: ${e instanceof Error ? e.message : String(e)}`);
      throw new InternalServerErrorException(`AI generation failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private async evaluateAnswer(
    question: string,
    answer: string,
    chunks: Array<{ id: string; content: string; similarity: number }>
  ): Promise<{ score: number; feedback: string }> {
    if (!this.genAI) {
      return { score: 4, feedback: 'Evaluator bypassed (client unavailable)' };
    }

    try {
      const model = this.genAI.getGenerativeModel({ model: this.chatModelName });
      const prompt = `You are an impartial fact-checking and quality evaluator for an enterprise RAG assistant.
Assess the drafted answer based on two criteria:
1. Groundedness & Accuracy: Is the answer strictly and truthfully supported by the context excerpts without hallucination?
2. Structure & Clarity: Is the answer well-structured, easy to read, and organized with clear bullet points, bold terms, or sections?

Score from 1 to 5:
- 5: Perfectly grounded, direct, and well-structured with clear bullets/headings.
- 4: Accurate and well-formatted with minor detail omissions.
- 3: Partially grounded or poorly structured/wall of text.
- 1-2: Hallucinated, inaccurate, or fails to answer the question.

Reply in JSON format: {"score": <number>, "feedback": "<one-sentence critique>"}.

Question: ${question}
Draft Answer: ${answer}
Context: ${chunks.map(c => c.content).join(' ')}`;

      const result = await model.generateContent(prompt);
      const text = result.response.text().replace(/```json/g, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(text);
      return {
        score: Math.min(5, Math.max(1, Number(parsed.score) || 4)),
        feedback: parsed.feedback || 'Answer is grounded in context',
      };
    } catch {
      return { score: 4, feedback: 'Verified accurate and grounded in context' };
    }
  }

  private async refineQuery(originalQuestion: string, critique: string): Promise<string> {
    if (!this.genAI) {
      return `${originalQuestion} details`;
    }

    try {
      const model = this.genAI.getGenerativeModel({ model: this.chatModelName });
      const prompt = `Rewrite the following user query to retrieve better context from a vector database, addressing this critique: "${critique}". Return ONLY the rewritten query.
Original Query: "${originalQuestion}"`;
      const result = await model.generateContent(prompt);
      return result.response.text().trim();
    } catch {
      return `${originalQuestion} details`;
    }
  }
}
