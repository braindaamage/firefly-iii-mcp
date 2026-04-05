export interface FireflyClientOptions {
  timeout?: number;
  maxPageFetch?: number;
}

interface PaginatedResponse<T> {
  data: T[];
  meta?: {
    pagination?: {
      total: number;
      count: number;
      per_page: number;
      current_page: number;
      total_pages: number;
    };
  };
}

export class FireflyClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeout: number;
  private readonly maxPageFetch: number;

  constructor(baseUrl: string, token: string, options: FireflyClientOptions = {}) {
    // Remove trailing slash
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.token = token;
    this.timeout = options.timeout ?? 30000;
    this.maxPageFetch = options.maxPageFetch ?? 10;
  }

  private buildUrl(path: string, params?: Record<string, string>): string {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}/api/v1${cleanPath}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
      }
    }
    return url.toString();
  }

  private buildHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/vnd.api+json",
      "Content-Type": "application/json",
    };
  }

  private async fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      return response;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`Request timed out after ${this.timeout}ms: ${url}`);
      }
      throw new Error(`Network error: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private async handleResponse<T>(response: Response, url: string): Promise<T> {
    if (response.ok) {
      if (response.status === 204) {
        return undefined as T;
      }
      const data = await response.json();
      return data as T;
    }

    let errorMessage: string;
    let errorBody: unknown;

    try {
      errorBody = await response.json();
    } catch {
      errorBody = await response.text().catch(() => "");
    }

    const status = response.status;

    if (status === 401) {
      errorMessage = `Authentication failed (401): Invalid or expired token. URL: ${url}`;
    } else if (status === 404) {
      errorMessage = `Not found (404): The requested resource does not exist. URL: ${url}`;
    } else if (status === 422) {
      const detail =
        errorBody && typeof errorBody === "object" && "message" in errorBody
          ? String((errorBody as { message: unknown }).message)
          : JSON.stringify(errorBody);
      errorMessage = `Validation failed (422): ${detail}. URL: ${url}`;
    } else if (status === 429) {
      errorMessage = `Rate limit exceeded (429). URL: ${url}`;
    } else if (status >= 500) {
      errorMessage = `Server error (${status}). URL: ${url}`;
    } else {
      errorMessage = `HTTP error (${status}). URL: ${url}`;
    }

    throw new Error(errorMessage);
  }

  async get<T>(path: string, params?: Record<string, string>): Promise<T> {
    const url = this.buildUrl(path, params);
    const response = await this.fetchWithTimeout(url, {
      method: "GET",
      headers: this.buildHeaders(),
    });
    return this.handleResponse<T>(response, url);
  }

  async post<T>(path: string, body: unknown): Promise<T> {
    const url = this.buildUrl(path);
    const response = await this.fetchWithTimeout(url, {
      method: "POST",
      headers: this.buildHeaders(),
      body: JSON.stringify(body),
    });
    return this.handleResponse<T>(response, url);
  }

  async put<T>(path: string, body: unknown): Promise<T> {
    const url = this.buildUrl(path);
    const response = await this.fetchWithTimeout(url, {
      method: "PUT",
      headers: this.buildHeaders(),
      body: JSON.stringify(body),
    });
    return this.handleResponse<T>(response, url);
  }

  async delete(path: string): Promise<void> {
    const url = this.buildUrl(path);
    const response = await this.fetchWithTimeout(url, {
      method: "DELETE",
      headers: this.buildHeaders(),
    });
    await this.handleResponse<void>(response, url);
  }

  async getAll<T>(path: string, params?: Record<string, string>): Promise<T[]> {
    const allItems: T[] = [];
    let page = 1;

    while (page <= this.maxPageFetch) {
      const pageParams = { ...params, page: String(page) };
      const response = await this.get<PaginatedResponse<T>>(path, pageParams);

      allItems.push(...response.data);

      const pagination = response.meta?.pagination;
      if (!pagination || page >= pagination.total_pages) {
        break;
      }

      page++;
    }

    return allItems;
  }
}
