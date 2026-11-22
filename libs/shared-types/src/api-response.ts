export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    statusCode: number;
    code: string;
    message: string;
  };
  timestamp: string;
}
