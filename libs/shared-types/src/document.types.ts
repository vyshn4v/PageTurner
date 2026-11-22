export type DocumentStatus = 'PENDING_UPLOAD' | 'UPLOADING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export type AllowedMimeType = 
  | 'application/pdf'
  | 'application/msword'
  | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  | 'text/plain';

export interface DocumentItem {
  id: string;
  userId: string;
  filename: string;
  filePath: string;
  mimeType: string;
  sizeBytes: number;
  status: DocumentStatus;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RequestUploadDto {
  filename: string;
  mimeType: AllowedMimeType;
  sizeBytes: number;
}

export interface RequestUploadResponse {
  documentId: string;
  filePath: string;
  signedUrl: string;
  token?: string;
}

export interface DocumentListQuery {
  page?: number;
  limit?: number;
  search?: string;
}

export interface PaginatedDocumentsResponse {
  items: DocumentItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
