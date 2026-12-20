import { API_BASE_URL } from "./config.js";

export class ApiError extends Error {
  constructor(message, { status = null, code = null, cause } = {}) {
    super(message, { cause });
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function createApiClient(baseUrl = API_BASE_URL, fetcher = (...args) => fetch(...args)) {
  const base = baseUrl.replace(/\/+$/, "");

  async function request(method, path, body) {
    const url = `${base}/${path.replace(/^\/+/, "")}`;
const options = {
  method,
  headers: { Accept: "application/json" },
  credentials: "include"
};    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }
    let response;
    try {
      response = await fetcher(url, options);
    } catch (cause) {
      throw new ApiError("Unable to reach the API. Check your connection and try again.", { code: "NETWORK_ERROR", cause });
    }
    if (response.status === 204) return null;
    let data;
    try {
      const text = await response.text();
      data = text ? JSON.parse(text) : null;
    } catch (cause) {
      throw new ApiError(response.ok ? "The API returned invalid JSON." : `Request failed (${response.status}).`, {
        status: response.status, code: "INVALID_RESPONSE", cause
      });
    }
    if (!response.ok) {
      throw new ApiError(data?.error?.message || `Request failed (${response.status}).`, {
        status: response.status, code: data?.error?.code || null
      });
    }
    return data;
  }

  return {
    get: (path) => request("GET", path),
    post: (path, body) => request("POST", path, body),
    put: (path, body) => request("PUT", path, body),
    patch: (path, body) => request("PATCH", path, body),
    delete: (path) => request("DELETE", path)
  };
}

export const api = createApiClient();
