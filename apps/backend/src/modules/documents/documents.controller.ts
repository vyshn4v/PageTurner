import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  RequestUploadDto,
  DocumentListQuery,
  UserProfile,
  DocumentItem,
} from '@workspace/shared-types';

interface AuthenticatedRequest {
  user: UserProfile;
}

@UseGuards(JwtAuthGuard)
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post('request-upload')
  async requestUpload(
    @Request() req: AuthenticatedRequest,
    @Body() dto: RequestUploadDto
  ) {
    return this.documentsService.requestUpload(req.user.id, dto);
  }

  @Get()
  async listDocuments(
    @Request() req: AuthenticatedRequest,
    @Query() query: DocumentListQuery
  ) {
    return this.documentsService.listDocuments(req.user.id, query);
  }

  @Get(':id/url')
  async getDocumentUrl(
    @Request() req: AuthenticatedRequest,
    @Param('id') docId: string
  ) {
    return this.documentsService.getDocumentUrl(docId, req.user.id);
  }

  @Post(':id/status')
  async updateStatus(
    @Request() req: AuthenticatedRequest,
    @Param('id') docId: string,
    @Body() body: { status: DocumentItem['status']; errorMessage?: string }
  ) {
    return this.documentsService.updateStatus(docId, req.user.id, body.status, body.errorMessage);
  }

  @Post(':id/retry')
  async retry(
    @Request() req: AuthenticatedRequest,
    @Param('id') docId: string
  ) {
    return this.documentsService.retryProcessing(docId, req.user.id);
  }

  @Delete(':id')
  async deleteDocument(
    @Request() req: AuthenticatedRequest,
    @Param('id') docId: string
  ) {
    return this.documentsService.deleteDocument(docId, req.user.id);
  }
}
