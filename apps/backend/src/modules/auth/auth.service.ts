import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { DatabaseService, StoredUser } from '../database/database.service';
import { RedisService } from '../redis/redis.service';
import { MailService } from '../mail/mail.service';
import {
  RegisterDto,
  VerifyOtpDto,
  ResendOtpDto,
  LoginDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ChangePasswordDto,
  UpdateProfileDto,
  UserProfile,
  AuthSessionResponse,
} from '@workspace/shared-types';

@Injectable()
export class AuthService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly redisService: RedisService,
    private readonly mailService: MailService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService
  ) {}

  async register(dto: RegisterDto): Promise<{ message: string; email: string }> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.databaseService.findUserByEmail(email);

    if (existing) {
      if (existing.isVerified) {
        throw new ConflictException('An account with this email already exists');
      }
      // If unverified, re-issue OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      await this.redisService.setVerifyOtp(email, otp);
      await this.mailService.sendVerifyOtpEmail(email, otp);
      return {
        message: 'Account already created but not verified. A new 6-digit OTP has been sent.',
        email,
      };
    }

    const saltRounds = this.configService.get<number>('BCRYPT_SALT_ROUNDS', 12);
    const passwordHash = await bcrypt.hash(dto.password, saltRounds);

    await this.databaseService.createUser({
      email,
      username: dto.username.trim(),
      passwordHash,
      isVerified: false,
    });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await this.redisService.setVerifyOtp(email, otp); // 5 min TTL
    await this.mailService.sendVerifyOtpEmail(email, otp);

    return {
      message: 'Registration successful. Please verify your email with the 6-digit OTP.',
      email,
    };
  }

  async verifyOtp(dto: VerifyOtpDto): Promise<AuthSessionResponse> {
    const email = dto.email.trim().toLowerCase();
    const storedOtp = await this.redisService.getVerifyOtp(email);

    if (!storedOtp) {
      throw new BadRequestException('Verification code expired or not found. Please request a new one.');
    }

    if (storedOtp !== dto.code.trim()) {
      throw new BadRequestException('Invalid verification code.');
    }

    const user = await this.databaseService.findUserByEmail(email);
    if (!user) {
      throw new BadRequestException('User not found.');
    }

    await this.databaseService.updateUser(user.id, { isVerified: true });
    await this.redisService.deleteVerifyOtp(email);

    const updatedUser: StoredUser = { ...user, isVerified: true };
    const token = this.generateToken(updatedUser);

    return {
      token,
      user: this.sanitizeUser(updatedUser),
    };
  }

  async resendOtp(dto: ResendOtpDto): Promise<{ message: string }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.databaseService.findUserByEmail(email);

    if (!user) {
      throw new BadRequestException('No account found with this email.');
    }

    if (user.isVerified) {
      throw new BadRequestException('Email is already verified.');
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    await this.redisService.setVerifyOtp(email, otp);
    await this.mailService.sendVerifyOtpEmail(email, otp);

    return { message: 'A new 6-digit verification code has been sent to your email.' };
  }

  async login(dto: LoginDto): Promise<AuthSessionResponse> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.databaseService.findUserByEmail(email);

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (!user.isVerified) {
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      await this.redisService.setVerifyOtp(email, otp);
      await this.mailService.sendVerifyOtpEmail(email, otp);
      throw new ForbiddenException('Email not verified. A new verification code has been sent.');
    }

    const token = this.generateToken(user);
    return { token, user: this.sanitizeUser(user) };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string; email: string }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.databaseService.findUserByEmail(email);

    if (user) {
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      await this.redisService.setResetOtp(email, otp); // 15 min TTL
      await this.mailService.sendForgotPasswordEmail(email, otp);
    }

    return {
      message: 'If an account exists with this email, a reset code was sent',
      email,
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const email = dto.email.trim().toLowerCase();
    const storedOtp = await this.redisService.getResetOtp(email);

    if (!storedOtp) {
      throw new BadRequestException('Reset code expired or invalid.');
    }

    if (storedOtp !== dto.code.trim()) {
      throw new BadRequestException('Invalid reset code.');
    }

    const user = await this.databaseService.findUserByEmail(email);
    if (!user) {
      throw new BadRequestException('User not found.');
    }

    const saltRounds = this.configService.get<number>('BCRYPT_SALT_ROUNDS', 12);
    const passwordHash = await bcrypt.hash(dto.newPassword, saltRounds);

    await this.databaseService.updateUser(user.id, { passwordHash });
    await this.redisService.deleteResetOtp(email);

    return { message: 'Password has been successfully reset. You may now log in.' };
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<{ message: string }> {
    const user = await this.databaseService.findUserById(userId);
    if (!user || !user.passwordHash) {
      throw new BadRequestException('User not found or using OAuth');
    }

    const isMatch = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!isMatch) {
      throw new BadRequestException('Current password does not match');
    }

    const saltRounds = this.configService.get<number>('BCRYPT_SALT_ROUNDS', 12);
    const passwordHash = await bcrypt.hash(dto.newPassword, saltRounds);

    await this.databaseService.updateUser(userId, { passwordHash });
    return { message: 'Password successfully changed' };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<UserProfile> {
    const updated = await this.databaseService.updateUser(userId, {
      username: dto.username.trim(),
    });
    return this.sanitizeUser(updated);
  }

  async getProfile(userId: string): Promise<UserProfile> {
    const user = await this.databaseService.findUserById(userId);
    if (!user) throw new BadRequestException('User not found');
    return this.sanitizeUser(user);
  }

  async validateOAuthUser(profile: { email: string; username: string; googleId: string }): Promise<AuthSessionResponse> {
    const email = profile.email.toLowerCase().trim();
    let user = await this.databaseService.findUserByEmail(email);

    if (!user) {
      user = await this.databaseService.createUser({
        email,
        username: profile.username,
        googleId: profile.googleId,
        isVerified: true,
      });
    }

    const token = this.generateToken(user);
    return { token, user: this.sanitizeUser(user) };
  }

  private generateToken(user: StoredUser): string {
    return this.jwtService.sign({
      sub: user.id,
      email: user.email,
      username: user.username,
    });
  }

  private sanitizeUser(user: StoredUser): UserProfile {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      isVerified: user.isVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
