export interface ApiErrorResponse {
  status: 'error';
  message: string;
  errors?: Record<string, string>;
}

export interface ApiSuccessResponse<T> {
  status: 'ok';
  data: T;
}

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export async function apiRequest<T>(input: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(input, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      ...init,
    });
  } catch {
    throw new ApiError(0, 'تعذر الاتصال بالخادم. تأكد من تشغيل خدمة الخلفية.');
  }

  let body: ApiSuccessResponse<T> | ApiErrorResponse | null = null;
  try {
    body = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errorBody = body as ApiErrorResponse | null;
    throw new ApiError(
      response.status,
      errorBody?.message || `خطأ غير متوقع من الخادم (${response.status})`,
      errorBody?.errors
    );
  }

  if (!body || body.status !== 'ok') {
    throw new ApiError(response.status, 'استجابة غير صالحة من الخادم.');
  }

  return body.data;
}
