import {
  Controller,
  Post,
  Param,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { RagService } from './rag.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AskQuestionDto, UserProfile } from '@workspace/shared-types';

interface AuthenticatedRequest {
  user: UserProfile;
}

@UseGuards(JwtAuthGuard)
@Controller('documents')
export class RagController {
  constructor(private readonly ragService: RagService) {}

  @Post(':id/chat')
  async askQuestion(
    @Request() req: AuthenticatedRequest,
    @Param('id') docId: string,
    @Body() dto: AskQuestionDto
  ) {
    return this.ragService.askQuestion(docId, req.user.id, dto);
  }
}
