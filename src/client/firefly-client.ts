import { logger } from "../logger.js";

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

const MAX_RETRIES = 3;
const RETRY_BASE_MS = 1000;

export class FireflyClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeout: number;
  private readonly maxPageFetch: number;

  constructor(baseUrl: string, token: string, options: FireflyClientOptions = {}) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.token = token;
    this.timeout = options.timeout ?? 30000;
    this.maxPageFetch = options.maxPageFetch ?? 10;
  }

  private buildUrl(path: string, params?: Record<string, string | string[]>): string {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}/api/v1${cleanPath}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (Array.isArray(value)) {
          for (const v of value) {
            url.searchParams.append(key, v);
          }
        } else {
          url.searchParams.set(key, value);
        }
      }
    }
    return url.toString();
  }

  private buildHeaders(includeContentType = false): Record<string, string> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/vnd.api+json",
    };
    if (includeContentType) {
      headers["Content-Type"] = "application/json";
    }
    return headers;
  }

  private async fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      return response;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        logger.error(`Request timeout after ${this.timeout}ms: ${url}`);
        throw new Error(`Request timed out after ${this.timeout}ms: ${url}`);
      }
      const message = error instanceof Error ? error.message : String(error);
      logger.error(`Network error for ${url}: ${message}`);
      throw new Error(`Network error: ${message}`);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private async fetchWithRetry(url: string, init: RequestInit): Promise<Response> {
    let attempt = 0;

    while (true) {
      const response = await this.fetchWithTimeout(url, init);

      if (response.status !== 429 || attempt >= MAX_RETRIES - 1) {
        return response;
      }

      attempt++;
      const retryAfterHeader = response.headers.get("Retry-After");
      const retryAfterMs = retryAfterHeader
        ? parseInt(retryAfterHeader, 10) * 1000
        : RETRY_BASE_MS * Math.pow(2, attempt - 1);

      logger.warn(
        `Rate limit hit (429). Retry ${attempt}/${MAX_RETRIES - 1} in ${retryAfterMs}ms. URL: ${url}`
      );
      await sleep(retryAfterMs);
    }
  }

  private async handleResponse<T>(response: Response, url: string): Promise<T> {
    if (response.ok) {
      if (response.status === 204) {
        return undefined as unknown as T;
      }
      const data = (await response.json()) as T;
      return data;
    }

    let errorBody: unknown;
    try {
      errorBody = await response.json();
    } catch {
      errorBody = await response.text().catch(() => "");
    }

    const status = response.status;
    let errorMessage: string;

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
      errorMessage = `Rate limit exceeded (429) after ${MAX_RETRIES} attempts. URL: ${url}`;
    } else if (status >= 500) {
      errorMessage = `Server error (${status}). URL: ${url}`;
    } else {
      errorMessage = `HTTP error (${status}). URL: ${url}`;
    }

    logger.error(`Firefly API error: ${errorMessage}`);
    throw new Error(errorMessage);
  }

  async get<T>(path: string, params?: Record<string, string | string[]>): Promise<T> {
    const url = this.buildUrl(path, params);
    logger.debug(`Firefly API -> GET ${url}`);
    const start = Date.now();
    const response = await this.fetchWithRetry(url, {
      method: "GET",
      headers: this.buildHeaders(false),
    });
    logger.debug(`Firefly API <- GET ${url} ${response.status} ${Date.now() - start}ms`);
    return this.handleResponse<T>(response, url);
  }

  async post<T>(path: string, body: unknown, queryParams?: Record<string, string | string[]>): Promise<T> {
    const url = this.buildUrl(path, queryParams);
    logger.debug(`Firefly API -> POST ${url}`);
    const start = Date.now();
    const response = await this.fetchWithRetry(url, {
      method: "POST",
      headers: this.buildHeaders(true),
      body: JSON.stringify(body),
    });
    logger.debug(`Firefly API <- POST ${url} ${response.status} ${Date.now() - start}ms`);
    return this.handleResponse<T>(response, url);
  }

  async put<T>(path: string, body: unknown): Promise<T> {
    const url = this.buildUrl(path);
    logger.debug(`Firefly API -> PUT ${url}`);
    const start = Date.now();
    const response = await this.fetchWithRetry(url, {
      method: "PUT",
      headers: this.buildHeaders(true),
      body: JSON.stringify(body),
    });
    logger.debug(`Firefly API <- PUT ${url} ${response.status} ${Date.now() - start}ms`);
    return this.handleResponse<T>(response, url);
  }

  async delete(path: string): Promise<void> {
    const url = this.buildUrl(path);
    logger.debug(`Firefly API -> DELETE ${url}`);
    const start = Date.now();
    const response = await this.fetchWithRetry(url, {
      method: "DELETE",
      headers: this.buildHeaders(false),
    });
    logger.debug(`Firefly API <- DELETE ${url} ${response.status} ${Date.now() - start}ms`);
    await this.handleResponse<void>(response, url);
  }

  async postRaw(path: string, body: Buffer, contentType: string): Promise<void> {
    const url = this.buildUrl(path);
    logger.debug(`Firefly API -> POST (raw) ${url}`);
    const start = Date.now();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/vnd.api+json",
      "Content-Type": contentType,
    };
    const response = await this.fetchWithRetry(url, {
      method: "POST",
      headers,
      body,
    });
    logger.debug(`Firefly API <- POST (raw) ${url} ${response.status} ${Date.now() - start}ms`);
    await this.handleResponse<void>(response, url);
  }

  async getRaw(path: string): Promise<Buffer> {
    const url = this.buildUrl(path);
    logger.debug(`Firefly API -> GET (raw) ${url}`);
    const start = Date.now();
    const response = await this.fetchWithRetry(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: "*/*",
      },
    });
    logger.debug(`Firefly API <- GET (raw) ${url} ${response.status} ${Date.now() - start}ms`);
    if (!response.ok) {
      await this.handleResponse<void>(response, url);
    }
    const arrayBuffer = await response.arrayBuffer();
    return Buffer.from(arrayBuffer);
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
