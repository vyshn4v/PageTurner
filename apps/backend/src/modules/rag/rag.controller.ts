import {
  Controller,
  Post,
  Param,
  Body,
  UseGuards,
  Request,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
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
    @Body() dto: AskQuestionDto,
    @Res() res: Response
  ) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    try {
      for await (const event of this.ragService.askQuestionStream(docId, req.user.id, dto)) {
        res.write(`event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`);
        if (typeof (res as any).flush === 'function') {
          (res as any).flush();
        }
      }
      res.end();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      res.write(`event: error\ndata: ${JSON.stringify({ message: errorMessage })}\n\n`);
      res.end();
    }
  }
}
