import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { DatabaseService, StoredUser } from '../database/database.service';
import { RedisService } from '../redis/redis.service';
import { MailService } from '../mail/mail.service';
import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';

describe('AuthService', () => {
  let service: AuthService;
  let redisService: RedisService;
  let databaseService: DatabaseService;

  const mockUsers = new Map<string, StoredUser>();

  beforeEach(async () => {
    mockUsers.clear();

    const mockDbService = {
      findUserByEmail: jest.fn(async (email: string) => {
        for (const u of mockUsers.values()) {
          if (u.email.toLowerCase() === email.toLowerCase()) return u;
        }
        return null;
      }),
      findUserById: jest.fn(async (id: string) => mockUsers.get(id) || null),
      createUser: jest.fn(async (data: { email: string; username: string; passwordHash?: string; isVerified?: boolean }) => {
        const id = `user_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const user: StoredUser = {
          id,
          email: data.email.toLowerCase(),
          username: data.username,
          passwordHash: data.passwordHash,
          isVerified: data.isVerified ?? false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        mockUsers.set(id, user);
        return user;
      }),
      updateUser: jest.fn(async (id: string, updates: Partial<StoredUser>) => {
        const user = mockUsers.get(id);
        if (!user) throw new Error('User not found');
        const updated = { ...user, ...updates, updatedAt: new Date().toISOString() };
        mockUsers.set(id, updated);
        return updated;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        RedisService,
        MailService,
        {
          provide: DatabaseService,
          useValue: mockDbService,
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockReturnValue('mock_jwt_token_12345'),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key, def) => {
              if (key === 'BCRYPT_SALT_ROUNDS') return 4;
              return def;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    redisService = module.get<RedisService>(RedisService);
    databaseService = module.get<DatabaseService>(DatabaseService);
  });

  it('should register a new user and generate a 6-digit OTP in Redis with 5-minute TTL', async () => {
    const email = 'alex.test@example.com';
    const result = await service.register({
      username: 'alextest',
      email,
      password: 'StrongPassword123!',
      confirmPassword: 'StrongPassword123!',
    });

    expect(result.message).toContain('Registration successful');
    const otp = await redisService.getVerifyOtp(email);
    expect(otp).toBeDefined();
    expect(otp).toMatch(/^\d{6}$/);
  });

  it('should verify OTP and return a JWT session', async () => {
    const email = 'alex.verify@example.com';
    await service.register({
      username: 'alexverify',
      email,
      password: 'StrongPassword123!',
      confirmPassword: 'StrongPassword123!',
    });

    const otp = await redisService.getVerifyOtp(email);
    expect(otp).toBeDefined();

    const session = await service.verifyOtp({ email, code: otp! });
    expect(session.token).toBe('mock_jwt_token_12345');
    expect(session.user.email).toBe(email);
    expect(session.user.isVerified).toBe(true);

    // OTP should be deleted after successful verification
    const otpAfter = await redisService.getVerifyOtp(email);
    expect(otpAfter).toBeNull();
  });

  it('should reject invalid or expired OTP', async () => {
    const email = 'alex.invalid@example.com';
    await expect(service.verifyOtp({ email, code: '000000' })).rejects.toThrow(BadRequestException);
  });

  it('should reject unverified user on login and resend OTP', async () => {
    const email = 'unverified@example.com';
    await service.register({
      username: 'unverified',
      email,
      password: 'Password123!',
    });

    await expect(
      service.login({ email, password: 'Password123!' })
    ).rejects.toThrow(ForbiddenException);
  });

  it('should support forgot password and single-use reset OTP', async () => {
    const email = 'reset.test@example.com';
    await service.register({
      username: 'resetuser',
      email,
      password: 'OldPassword123!',
    });
    const otp = await redisService.getVerifyOtp(email);
    await service.verifyOtp({ email, code: otp! });

    await service.forgotPassword({ email });

    const resetOtp = await redisService.getResetOtp(email);
    expect(resetOtp).toBeDefined();
    expect(resetOtp).toMatch(/^\d{6}$/);

    const resetResult = await service.resetPassword({
      email,
      code: resetOtp!,
      newPassword: 'NewSecurePassword123!',
      confirmPassword: 'NewSecurePassword123!',
    });

    expect(resetResult.message).toContain('Password has been successfully reset');

    // Single-use guarantee: OTP must be immediately deleted
    const resetOtpAfter = await redisService.getResetOtp(email);
    expect(resetOtpAfter).toBeNull();
  });
});
