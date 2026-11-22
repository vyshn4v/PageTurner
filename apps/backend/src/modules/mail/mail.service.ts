import { Injectable, Logger } from '@nestjs/common';

export interface EmailJobData {
  to: string;
  subject: string;
  type: 'WELCOME_EMAIL' | 'VERIFY_OTP_EMAIL' | 'FORGOT_PASSWORD_EMAIL';
  payload: {
    username?: string;
    code?: string;
  };
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor() {}

  async sendVerifyOtpEmail(to: string, code: string): Promise<void> {
    this.logger.log(`[Email Queue - VERIFY_OTP_EMAIL] Sending 6-digit OTP ${code} to ${to} (TTL: 5 mins)`);
    // In production with BullMQ worker:
    // await this.emailQueue.add('verify-otp', { to, code }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 } });
  }

  async sendForgotPasswordEmail(to: string, code: string): Promise<void> {
    this.logger.log(`[Email Queue - FORGOT_PASSWORD_EMAIL] Sending reset code ${code} to ${to} (TTL: 15 mins)`);
  }

  async sendWelcomeEmail(to: string, username: string): Promise<void> {
    this.logger.log(`[Email Queue - WELCOME_EMAIL] Welcome to Private Document Assistant, ${username} (${to})!`);
  }
}
