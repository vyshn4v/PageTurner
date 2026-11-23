import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RagService } from './rag.service';
import { DatabaseService } from '../database/database.service';
import { DocumentItem } from '@workspace/shared-types';

describe('RagService (LangGraph Evaluator-Optimizer Loop)', () => {
  let ragService: RagService;

  const mockDocs = new Map<string, DocumentItem>();

  beforeEach(async () => {
    mockDocs.clear();

    const mockDbService = {
      getDocumentByIdAndUser: jest.fn(async (id: string, userId: string) => {
        const doc = mockDocs.get(id);
        if (doc && doc.userId === userId) return doc;
        return null;
      }),
      createDocument: jest.fn(async (doc: DocumentItem) => {
        mockDocs.set(doc.id, doc);
        return doc;
      }),
      getSupabaseClient: jest.fn(() => ({
        rpc: jest.fn(async () => ({
          data: [
            {
              id: 'chunk_1234',
              content: 'Security Policy states vendor management must be audited annually and logs retained 365 days.',
              similarity: 0.94,
            },
          ],
          error: null,
        })),
      })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RagService,
        {
          provide: DatabaseService,
          useValue: mockDbService,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'GEMINI_API_KEY') return 'test_gemini_api_key';
              return null;
            }),
          },
        },
      ],
    }).compile();

    ragService = module.get<RagService>(RagService);

    // Mock internal Gemini AI client on ragService
    const mockModel = {
      embedContent: jest.fn(async () => ({
        embedding: { values: new Array(768).fill(0.01) },
      })),
      generateContent: jest.fn(async (prompt: string) => {
        if (prompt.includes('impartial fact-checking evaluator')) {
          return {
            response: {
              text: () => JSON.stringify({ score: 5, feedback: 'Accurately grounded in context' }),
            },
          };
        }
        return {
          response: {
            text: () => 'Vendor management must be audited annually and system logs must be retained for 365 days.',
          },
        };
      }),
    };

    (ragService as unknown as { genAI: { getGenerativeModel: () => typeof mockModel } }).genAI = {
      getGenerativeModel: () => mockModel,
    };
  });

  it('should run Evaluator-Optimizer loop and return grounded answer with source citation', async () => {
    const userId = 'tenant_user_rag_1';
    const docId = 'doc_security_001';

    mockDocs.set(docId, {
      id: docId,
      userId,
      filename: 'Security Policy.pdf',
      filePath: `${userId}/123_Security_Policy.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 1024 * 1024,
      status: 'COMPLETED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const response = await ragService.askQuestion(docId, userId, {
      question: 'What are the vendor management and logging retention rules?',
    });

    expect(response.answer).toBeDefined();
    expect(response.answer).toContain('Vendor management must be audited annually');
    expect(response.sourceCitation).toContain('Security Policy.pdf');
    expect(response.evaluationScore).toBeGreaterThanOrEqual(4);
    expect(response.iterations).toBeGreaterThanOrEqual(1);
  });

  it('should strictly isolate documents and reject questions for non-owned documents', async () => {
    const ownerUserId = 'owner_user_abc';
    const unauthorizedUserId = 'unauthorized_user_xyz';
    const docId = 'doc_strategy_002';

    mockDocs.set(docId, {
      id: docId,
      userId: ownerUserId,
      filename: 'Confidential Strategy.pdf',
      filePath: `${ownerUserId}/strategy.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 500 * 1024,
      status: 'COMPLETED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    await expect(
      ragService.askQuestion(docId, unauthorizedUserId, {
        question: 'What is the confidential strategy?',
      })
    ).rejects.toThrow();
  });

  it('should stream real-time events (searching, generating, evaluating, finalizing, complete) via SSE generator', async () => {
    const userId = 'tenant_user_rag_stream';
    const docId = 'doc_security_stream_001';

    mockDocs.set(docId, {
      id: docId,
      userId,
      filename: 'Security Policy.pdf',
      filePath: `${userId}/123_Security_Policy.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 1024 * 1024,
      status: 'COMPLETED',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const events: Array<{ event: string; data: any }> = [];
    for await (const chunk of ragService.askQuestionStream(docId, userId, {
      question: 'What are the retention rules?',
    })) {
      events.push(chunk);
    }

    const eventNames = events.map((e) => e.event);
    expect(eventNames).toContain('status');
    expect(eventNames).toContain('token');
    expect(eventNames).toContain('complete');

    const statusSteps = events.filter((e) => e.event === 'status').map((e) => e.data.step);
    expect(statusSteps).toContain('searching');
    expect(statusSteps).toContain('generating');
    expect(statusSteps).toContain('evaluating');
    expect(statusSteps).toContain('finalizing');

    const completeEvent = events.find((e) => e.event === 'complete');
    expect(completeEvent).toBeDefined();
    expect(completeEvent?.data.answer).toContain('Vendor management must be audited annually');
    expect(completeEvent?.data.evaluationScore).toBeGreaterThanOrEqual(4);
  });
});
