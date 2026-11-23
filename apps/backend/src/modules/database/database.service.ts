import { Injectable, Logger, OnModuleInit, OnModuleDestroy, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import * as bcrypt from 'bcrypt';
import { UserProfile, DocumentItem } from '@workspace/shared-types';

export interface StoredUser extends UserProfile {
  passwordHash?: string;
  googleId?: string;
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private supabase: SupabaseClient | null = null;
  private pgPool: Pool | null = null;

  constructor(private readonly configService: ConfigService) {
    const supabaseUrl = this.configService.get<string>('SUPABASE_URL', '');
    const supabaseKey =
      this.configService.get<string>('SUPABASE_SECRET_KEY') ||
      this.configService.get<string>('SUPABASE_SERVICE_ROLE_KEY') ||
      '';
    const databaseUrl = this.configService.get<string>('DATABASE_URL', '');

    // 1. Supabase SDK Client Initialization (Primary Database Client)
    if (supabaseUrl && supabaseKey) {
      try {
        this.supabase = createClient(supabaseUrl, supabaseKey, {
          auth: { persistSession: false },
        });
        this.logger.log(`Initialized Supabase client for ${supabaseUrl}`);
      } catch (e) {
        this.logger.error(`Failed to initialize Supabase client: ${e instanceof Error ? e.message : String(e)}`);
      }
    } else {
      this.logger.warn('SUPABASE_URL and SUPABASE_SECRET_KEY are required for database connectivity.');
    }

    // 2. Direct PostgreSQL Pool Initialization (Optional Dual-Mode)
    if (databaseUrl && !databaseUrl.includes('yourpassword')) {
      try {
        this.pgPool = new Pool({
          connectionString: databaseUrl,
          ssl: { rejectUnauthorized: false },
          max: 10,
          idleTimeoutMillis: 30000,
        });
        this.logger.log('Initialized direct PostgreSQL connection pool (DATABASE_URL)');
      } catch (e) {
        this.logger.warn(`Failed to init PostgreSQL pool: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  getSupabaseClient(): SupabaseClient {
    if (!this.supabase) {
      throw new InternalServerErrorException('Database connection not established. Please check your Supabase configuration.');
    }
    return this.supabase;
  }

  getPgPool(): Pool | null {
    return this.pgPool;
  }

  async onModuleInit() {
    await this.syncDefaultUser();
  }

  /**
   * Syncs the default user from backend configuration to the database upon server startup.
   * Inserts the user if missing, or updates password hash if credentials change.
   */
  async syncDefaultUser(): Promise<void> {
    const email = (
      this.configService.get<string>('DEMO_USER_EMAIL') ||
      this.configService.get<string>('DEFAULT_USER_EMAIL') ||
      'demo@assistant.local'
    ).toLowerCase().trim();

    const password =
      this.configService.get<string>('DEMO_USER_PASSWORD') ||
      this.configService.get<string>('DEFAULT_USER_PASSWORD') ||
      'DemoPass123!';

    const saltRounds = this.configService.get<number>('BCRYPT_SALT_ROUNDS', 12);

    try {
      if (!this.supabase) {
        this.logger.warn('Supabase client not initialized; skipping default user database sync.');
        return;
      }

      const client = this.supabase;
      const hashedPassword = await bcrypt.hash(password, saltRounds);

      // Check if user already exists in the real Supabase database
      const { data: existingUser, error: checkError } = await client
        .from('users')
        .select('id, email')
        .eq('email', email)
        .maybeSingle();

      if (checkError) {
        this.logger.warn(`Could not verify default user in Supabase: ${checkError.message}`);
        return;
      }

      if (existingUser) {
        // Sync password hash and verification status in real database table
        const { error: updateError } = await client
          .from('users')
          .update({
            password_hash: hashedPassword,
            is_verified: true,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existingUser.id);

        if (updateError) {
          this.logger.error(`Failed to update default user in database: ${updateError.message}`);
        } else {
          this.logger.log(`Synced default user credentials to Supabase database for: ${email}`);
        }
      } else {
        // Insert new user into the real database
        const now = new Date().toISOString();
        const username = email.split('@')[0] || 'demo';
        const { error: insertError } = await client
          .from('users')
          .insert({
            email,
            username,
            password_hash: hashedPassword,
            is_verified: true,
            created_at: now,
            updated_at: now,
          });

        if (insertError) {
          this.logger.error(`Failed to seed default user into Supabase database: ${insertError.message}`);
        } else {
          this.logger.log(`Successfully created default user in Supabase database: ${email}`);
        }
      }
    } catch (err) {
      this.logger.error(`Error syncing default user to database: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  onModuleDestroy() {
    if (this.pgPool) {
      this.pgPool.end().catch((err) => {
        this.logger.warn(`Error closing pg pool: ${err instanceof Error ? err.message : String(err)}`);
      });
    }
  }

  // User Operations (Real PostgreSQL via Supabase)
  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const client = this.getSupabaseClient();
    const normalized = email.toLowerCase().trim();

    const { data, error } = await client
      .from('users')
      .select('*')
      .eq('email', normalized)
      .maybeSingle();

    if (error) {
      this.logger.error(`Error querying user by email: ${error.message}`);
      throw new InternalServerErrorException(`Database query failed: ${error.message}`);
    }

    if (!data) return null;

    return {
      id: data.id,
      email: data.email,
      username: data.username,
      passwordHash: data.password_hash,
      googleId: data.google_id,
      isVerified: Boolean(data.is_verified),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  async findUserById(id: string): Promise<StoredUser | null> {
    const client = this.getSupabaseClient();

    const { data, error } = await client
      .from('users')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      this.logger.error(`Error querying user by ID: ${error.message}`);
      throw new InternalServerErrorException(`Database query failed: ${error.message}`);
    }

    if (!data) return null;

    return {
      id: data.id,
      email: data.email,
      username: data.username,
      passwordHash: data.password_hash,
      googleId: data.google_id,
      isVerified: Boolean(data.is_verified),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  async createUser(userData: {
    email: string;
    username: string;
    passwordHash?: string;
    googleId?: string;
    isVerified?: boolean;
  }): Promise<StoredUser> {
    const client = this.getSupabaseClient();
    const now = new Date().toISOString();

    const { data, error } = await client
      .from('users')
      .insert({
        email: userData.email.toLowerCase().trim(),
        username: userData.username.trim(),
        password_hash: userData.passwordHash,
        google_id: userData.googleId,
        is_verified: userData.isVerified ?? false,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (error || !data) {
      this.logger.error(`Error inserting user: ${error?.message}`);
      throw new InternalServerErrorException(`Failed to create user record: ${error?.message || 'Unknown error'}`);
    }

    return {
      id: data.id,
      email: data.email,
      username: data.username,
      passwordHash: data.password_hash,
      googleId: data.google_id,
      isVerified: Boolean(data.is_verified),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  async updateUser(id: string, updates: Partial<StoredUser>): Promise<StoredUser> {
    const client = this.getSupabaseClient();
    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (updates.username !== undefined) payload.username = updates.username;
    if (updates.passwordHash !== undefined) payload.password_hash = updates.passwordHash;
    if (updates.isVerified !== undefined) payload.is_verified = updates.isVerified;

    const { data, error } = await client
      .from('users')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      this.logger.error(`Error updating user ${id}: ${error?.message}`);
      throw new InternalServerErrorException(`Failed to update user: ${error?.message || 'Unknown error'}`);
    }

    return {
      id: data.id,
      email: data.email,
      username: data.username,
      passwordHash: data.password_hash,
      googleId: data.google_id,
      isVerified: Boolean(data.is_verified),
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  }

  // Documents Operations (Strict Tenant Isolation WHERE user_id = $userId)
  async getUserActiveProcessingDocument(userId: string): Promise<DocumentItem | null> {
    const client = this.getSupabaseClient();
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    const { data, error } = await client
      .from('documents')
      .select('*')
      .eq('user_id', userId)
      .in('status', ['UPLOADING', 'PROCESSING'])
      .gt('updated_at', fiveMinutesAgo)
      .maybeSingle();

    if (error) {
      this.logger.error(`Error checking active processing document: ${error.message}`);
      throw new InternalServerErrorException(`Database query failed: ${error.message}`);
    }

    return data ? this.mapDoc(data) : null;
  }

  async createDocument(doc: Omit<DocumentItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<DocumentItem> {
    const client = this.getSupabaseClient();
    const now = new Date().toISOString();

    const { data, error } = await client
      .from('documents')
      .insert({
        user_id: doc.userId,
        filename: doc.filename,
        file_path: doc.filePath,
        mime_type: doc.mimeType,
        size_bytes: doc.sizeBytes,
        status: doc.status,
        created_at: now,
        updated_at: now,
      })
      .select('*')
      .single();

    if (error || !data) {
      this.logger.error(`Error creating document record: ${error?.message}`);
      throw new InternalServerErrorException(`Failed to create document record: ${error?.message || 'Unknown error'}`);
    }

    return this.mapDoc(data);
  }

  async getDocumentsByUser(
    userId: string,
    search?: string,
    page = 1,
    limit = 5
  ): Promise<{ items: DocumentItem[]; total: number }> {
    const client = this.getSupabaseClient();

    let query = client
      .from('documents')
      .select('*', { count: 'exact' })
      .eq('user_id', userId);

    if (search) {
      query = query.ilike('filename', `%${search.trim()}%`);
    }

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      this.logger.error(`Error querying user documents: ${error.message}`);
      throw new InternalServerErrorException(`Failed to retrieve documents: ${error.message}`);
    }

    return {
      items: (data || []).map(this.mapDoc),
      total: count || 0,
    };
  }

  async getDocumentByIdAndUser(docId: string, userId: string): Promise<DocumentItem | null> {
    const client = this.getSupabaseClient();

    const { data, error } = await client
      .from('documents')
      .select('*')
      .eq('id', docId)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      this.logger.error(`Error querying document ${docId}: ${error.message}`);
      throw new InternalServerErrorException(`Failed to retrieve document: ${error.message}`);
    }

    return data ? this.mapDoc(data) : null;
  }

  async updateDocumentStatus(
    docId: string,
    userId: string,
    status: DocumentItem['status'],
    errorMessage?: string
  ): Promise<DocumentItem> {
    const client = this.getSupabaseClient();
    const payload: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };

    if (errorMessage !== undefined) {
      payload.error_message = errorMessage;
    }

    const { data, error } = await client
      .from('documents')
      .update(payload)
      .eq('id', docId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (error || !data) {
      this.logger.error(`Error updating document ${docId} status: ${error?.message}`);
      throw new InternalServerErrorException(`Failed to update document status: ${error?.message || 'Unknown error'}`);
    }

    return this.mapDoc(data);
  }

  async deleteDocument(docId: string, userId: string): Promise<boolean> {
    const client = this.getSupabaseClient();

    const { error } = await client
      .from('documents')
      .delete()
      .eq('id', docId)
      .eq('user_id', userId);

    if (error) {
      this.logger.error(`Error deleting document ${docId}: ${error.message}`);
      throw new InternalServerErrorException(`Failed to delete document: ${error.message}`);
    }

    return true;
  }

  private mapDoc(record: Record<string, unknown>): DocumentItem {
    return {
      id: record.id as string,
      userId: record.user_id as string,
      filename: record.filename as string,
      filePath: record.file_path as string,
      mimeType: record.mime_type as string,
      sizeBytes: Number(record.size_bytes),
      status: record.status as DocumentItem['status'],
      errorMessage: (record.error_message as string) || null,
      createdAt: record.created_at as string,
      updatedAt: record.updated_at as string,
    };
  }
}
