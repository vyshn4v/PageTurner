import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentsService } from './documents.service';
import { DatabaseService } from '../database/database.service';
import { DocumentItem } from '@workspace/shared-types';

describe('DocumentsService', () => {
  let service: DocumentsService;
  const mockDocs = new Map<string, DocumentItem>();

  beforeEach(async () => {
    mockDocs.clear();

    const mockDbService = {
      getUserActiveProcessingDocument: jest.fn(async (userId: string) => {
        for (const d of mockDocs.values()) {
          if (d.userId === userId && (d.status === 'PROCESSING' || d.status === 'UPLOADING')) {
            return d;
          }
        }
        return null;
      }),
      createDocument: jest.fn(async (doc: Omit<DocumentItem, 'id' | 'createdAt' | 'updatedAt'>) => {
        const id = `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const item: DocumentItem = {
          ...doc,
          id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        mockDocs.set(id, item);
        return item;
      }),
      getDocumentByIdAndUser: jest.fn(async (id: string, userId: string) => {
        const doc = mockDocs.get(id);
        if (doc && doc.userId === userId) return doc;
        return null;
      }),
      updateDocumentStatus: jest.fn(async (id: string, userId: string, status: DocumentItem['status']) => {
        const doc = mockDocs.get(id);
        if (doc && doc.userId === userId) {
          doc.status = status;
          doc.updatedAt = new Date().toISOString();
          mockDocs.set(id, doc);
          return doc;
        }
        return null;
      }),
      getSupabaseClient: jest.fn(() => ({
        storage: {
          from: jest.fn(() => ({
            createSignedUploadUrl: jest.fn(async (filePath: string) => ({
              data: {
                signedUrl: `https://storage.supabase.co/upload/${filePath}?token=valid_token`,
                token: 'valid_token',
              },
              error: null,
            })),
            createSignedUrl: jest.fn(async (filePath: string) => ({
              data: {
                signedUrl: `https://storage.supabase.co/download/${filePath}?token=valid_token`,
              },
              error: null,
            })),
            remove: jest.fn(async () => ({ error: null })),
          })),
        },
        functions: {
          invoke: jest.fn(async () => ({ data: null, error: null })),
        },
      })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsService,
        {
          provide: DatabaseService,
          useValue: mockDbService,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((_, def) => def),
          },
        },
      ],
    }).compile();

    service = module.get<DocumentsService>(DocumentsService);
  });

  it('should reject file sizes >= 5 MB', async () => {
    await expect(
      service.requestUpload('user_123', {
        filename: 'large_file.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 5.1 * 1024 * 1024, // 5.1 MB
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject disallowed MIME types', async () => {
    await expect(
      service.requestUpload('user_123', {
        filename: 'malicious.exe',
        mimeType: 'application/x-msdownload' as unknown as 'application/pdf',
        sizeBytes: 1024,
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('should enforce single concurrency limit (1 process at a time)', async () => {
    const userId = 'tenant_user_456';

    // 1. First upload request succeeds
    const upload = await service.requestUpload(userId, {
      filename: 'first_file.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1.2 * 1024 * 1024,
    });
    expect(upload.documentId).toBeDefined();

    // Set first document to PROCESSING
    await service.updateStatus(upload.documentId, userId, 'PROCESSING');

    // 2. Second upload request during processing must be rejected with 409 Conflict
    await expect(
      service.requestUpload(userId, {
        filename: 'second_file.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: 500 * 1024,
      })
    ).rejects.toThrow(ConflictException);

    // 3. Once first completes, second upload is allowed
    await service.updateStatus(upload.documentId, userId, 'COMPLETED');
    const secondUpload = await service.requestUpload(userId, {
      filename: 'second_file.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: 500 * 1024,
    });
    expect(secondUpload.documentId).toBeDefined();
  });
});
