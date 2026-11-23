import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  RequestUploadDto,
  RequestUploadResponse,
  DocumentItem,
  DocumentListQuery,
  PaginatedDocumentsResponse,
} from '@workspace/shared-types';

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
];

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // Strictly < 5 MB
const BUSY_MSG = 'Another document is currently being processed. Please wait for it to complete.';

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async requestUpload(userId: string, dto: RequestUploadDto): Promise<RequestUploadResponse> {
    // 1. File size validation (< 5 MB)
    if (!dto.sizeBytes || dto.sizeBytes <= 0 || dto.sizeBytes >= MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException('File size must be strictly less than 5 MB (5,242,880 bytes).');
    }

    // 2. MIME type validation
    if (!ALLOWED_MIME_TYPES.includes(dto.mimeType)) {
      throw new BadRequestException(
        `Invalid file type. Allowed formats: PDF, DOCX, and TXT. Received: ${dto.mimeType}`
      );
    }

    // 3. User Concurrency Limit (1 active process at a time)
    const activeDoc = await this.databaseService.getUserActiveProcessingDocument(userId);
    if (activeDoc) {
      throw new ConflictException(BUSY_MSG);
    }

    const cleanFilename = dto.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `${userId}/${Date.now()}_${cleanFilename}`;

    const supabase = this.databaseService.getSupabaseClient();
    const { data, error } = await supabase.storage
      .from('documents')
      .createSignedUploadUrl(filePath);

    if (error || !data) {
      this.logger.error(`Supabase createSignedUploadUrl error: ${error?.message}`);
      throw new InternalServerErrorException(
        `Failed to generate upload URL: ${error?.message || 'Storage service error'}`
      );
    }

    // 4. Create initial document record with status = 'PENDING_UPLOAD'
    const newDoc = await this.databaseService.createDocument({
      userId,
      filename: dto.filename,
      filePath,
      mimeType: dto.mimeType,
      sizeBytes: dto.sizeBytes,
      status: 'PENDING_UPLOAD',
    });

    return {
      documentId: newDoc.id,
      filePath,
      signedUrl: data.signedUrl,
      token: data.token,
    };
  }

  async listDocuments(userId: string, query: DocumentListQuery): Promise<PaginatedDocumentsResponse> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(50, Number(query.limit) || 5));
    const search = query.search?.trim();

    const { items, total } = await this.databaseService.getDocumentsByUser(userId, search, page, limit);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    return {
      items,
      total,
      page,
      limit,
      totalPages,
    };
  }

  async getDocumentUrl(docId: string, userId: string): Promise<{ url: string; filename: string; mimeType: string }> {
    const doc = await this.databaseService.getDocumentByIdAndUser(docId, userId);
    if (!doc) {
      throw new NotFoundException('Document not found');
    }

    const supabase = this.databaseService.getSupabaseClient();
    const { data, error } = await supabase.storage
      .from('documents')
      .createSignedUrl(doc.filePath, 300);

    if (error || !data?.signedUrl) {
      this.logger.error(`Failed to generate signed download URL for ${doc.filePath}: ${error?.message}`);
      throw new InternalServerErrorException(
        `Failed to generate document download URL: ${error?.message || 'Storage error'}`
      );
    }

    return {
      url: data.signedUrl,
      filename: doc.filename,
      mimeType: doc.mimeType,
    };
  }

  async updateStatus(
    docId: string,
    userId: string,
    status: DocumentItem['status'],
    errorMessage?: string
  ): Promise<DocumentItem> {
    const updated = await this.databaseService.updateDocumentStatus(docId, userId, status, errorMessage);
    if (!updated) {
      throw new NotFoundException('Document not found');
    }

    // When status transitions to PROCESSING, trigger serverless Edge Function ingestion
    if (status === 'PROCESSING') {
      const doc = await this.databaseService.getDocumentByIdAndUser(docId, userId);
      if (doc) {
        this.triggerServerlessIngestion(doc).catch((err) => {
          this.logger.error(`Error invoking edge function: ${err.message}`);
        });
      }
    }

    return updated;
  }

  async retryProcessing(docId: string, userId: string): Promise<DocumentItem> {
    const active = await this.databaseService.getUserActiveProcessingDocument(userId);
    if (active && active.id !== docId) {
      throw new ConflictException(BUSY_MSG);
    }

    const doc = await this.databaseService.getDocumentByIdAndUser(docId, userId);
    if (!doc) {
      throw new NotFoundException('Document not found');
    }

    // Set to PROCESSING and trigger serverless Edge Function ingestion
    const updated = await this.databaseService.updateDocumentStatus(docId, userId, 'PROCESSING');
    this.triggerServerlessIngestion(doc, true).catch((err) => {
      this.logger.error(`Error invoking edge function on retry: ${err.message}`);
    });

    return updated;
  }

  async deleteDocument(docId: string, userId: string): Promise<{ success: boolean }> {
    const doc = await this.databaseService.getDocumentByIdAndUser(docId, userId);
    if (!doc) {
      throw new NotFoundException('Document not found');
    }

    const supabase = this.databaseService.getSupabaseClient();
    await supabase.storage.from('documents').remove([doc.filePath]);

    const deleted = await this.databaseService.deleteDocument(docId, userId);
    return { success: deleted };
  }

  private async triggerServerlessIngestion(doc: DocumentItem, isRetry = false): Promise<void> {
    try {
      const supabase = this.databaseService.getSupabaseClient();
      const pathTokens = doc.filePath ? doc.filePath.split('/') : [];

      // Structure payload matching Supabase Storage objects webhook format
      const storagePayload = {
        type: isRetry ? 'RETRY' : 'INSERT',
        table: 'objects',
        schema: 'storage',
        record: {
          id: doc.id,
          name: doc.filePath,
          bucket_id: 'documents',
          metadata: {
            size: doc.sizeBytes,
            mimetype: doc.mimeType,
          },
          path_tokens: pathTokens,
        },
        old_record: null,
        // Also provide top-level properties and retry flag
        documentId: doc.id,
        filePath: doc.filePath,
        mimeType: doc.mimeType,
        isRetry,
      };

      const { error } = await supabase.functions.invoke('ingest-document', {
        body: storagePayload,
      });

      if (error) {
        this.logger.error(`Edge function ingestion failed for doc ${doc.id}: ${error.message}`);
        await this.databaseService.updateDocumentStatus(
          doc.id,
          doc.userId,
          'FAILED',
          `Ingestion failed: ${error.message}`
        );
      }
    } catch (err) {
      this.logger.error(`Failed to invoke ingestion function: ${err instanceof Error ? err.message : String(err)}`);
      await this.databaseService.updateDocumentStatus(
        doc.id,
        doc.userId,
        'FAILED',
        err instanceof Error ? err.message : 'Edge function invocation error'
      );
    }
  }
}
