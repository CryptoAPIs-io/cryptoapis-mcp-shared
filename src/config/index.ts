/**
 * Crypto APIs base URL - static constant
 */
export const CRYPTOAPIS_BASE_URL = "https://rest.cryptoapis.io";

/**
 * AML product host - static constant. AML is billed separately (in checks) and
 * served from its own host, not rest.cryptoapis.io.
 */
export const CRYPTOAPIS_AML_BASE_URL = "https://aml.cryptoapis.io";

/**
 * Crypto APIs version - static constant
 * Sent as x-api-version header with every request
 */
export const CRYPTOAPIS_VERSION = "2024-12-12";

/**
 * MCP package identifier sent as User-Agent header to identify MCP traffic.
 */
export const MCP_USER_AGENT = "cryptoapis-mcp/0.6.0";

/**
 * Environment variable that holds the startup API key (the `--api-key` argument takes precedence).
 */
export const API_KEY_ENV = "CRYPTOAPIS_API_KEY";

export type SharedConfig = {
    baseUrl: string;
    amlBaseUrl?: string;
    apiKey: string;
    timeoutMs: number;
};

export type ConfigOverrides = {
    apiKey?: string;
    allowMissingApiKey?: boolean;
};

export function loadSharedConfig(
    overrides?: ConfigOverrides,
    env: NodeJS.ProcessEnv = process.env
): SharedConfig {
    const apiKey = overrides?.apiKey?.trim() || env[API_KEY_ENV]?.trim();
    if (!apiKey && !overrides?.allowMissingApiKey) {
        throw new Error(`Missing ${API_KEY_ENV}. Provide via --api-key argument or ${API_KEY_ENV} environment variable.`);
    }

    return {
        baseUrl: CRYPTOAPIS_BASE_URL,
        amlBaseUrl: resolveAmlBaseUrl(env),
        apiKey: apiKey || "",
        timeoutMs: Number(env.CRYPTOAPIS_TIMEOUT_MS || "20000"),
    };
}

const CREDENTIALS_ERROR = "Invalid CRYPTOAPIS_AML_BASE_URL: credentials (user:password@) are not allowed.";

/**
 * Describes the raw value for an error message without ever echoing it if it
 * contains "@": such a value may carry credentials that assertNoCredentials
 * did not catch (e.g. an "@" placed after the first "?"/"#").
 */
function describeInvalidAmlBaseUrl(raw: string): string {
    return raw.includes("@") ? "the value" : `"${raw}"`;
}

function resolveAmlBaseUrl(env: NodeJS.ProcessEnv): string {
    const raw = env.CRYPTOAPIS_AML_BASE_URL?.trim();
    if (!raw) return CRYPTOAPIS_AML_BASE_URL;

    assertNoCredentials(raw);

    const value = raw.replace(/\/+$/, "");
    if (!/^https?:\/\//i.test(value)) {
        throw new Error(`Invalid CRYPTOAPIS_AML_BASE_URL: ${describeInvalidAmlBaseUrl(raw)} is not an absolute http(s) URL.`);
    }

    let url: URL;
    try {
        url = new URL(value);
    } catch {
        throw new Error(`Invalid CRYPTOAPIS_AML_BASE_URL: ${describeInvalidAmlBaseUrl(raw)} is not an absolute http(s) URL.`);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error(`Invalid CRYPTOAPIS_AML_BASE_URL: ${describeInvalidAmlBaseUrl(raw)} is not an absolute http(s) URL.`);
    }
    // The parsed URL's username/password are unreachable here: assertNoCredentials
    // already rejects any "@" before the first "?"/"#", and the URL parser only
    // takes userinfo from an "@" before the query. Kept as defence in depth in
    // case that check changes.
    if (url.username || url.password) {
        throw new Error(CREDENTIALS_ERROR);
    }
    if (value.includes("?") || value.includes("#")) {
        throw new Error(`Invalid CRYPTOAPIS_AML_BASE_URL: ${describeInvalidAmlBaseUrl(raw)} must be a bare host, not a URL with a query string or fragment.`);
    }
    return value;
}

/**
 * Checked on the raw string before any other parsing, so a credential-bearing
 * value never reaches an error message that echoes it. Any "@" before the first
 * "?" or "#" is rejected: URL parsers skip extra or backslash slashes after the
 * scheme (e.g. "https:///user:pass@host"), so locating the authority by hand is
 * not reliable.
 */
function assertNoCredentials(raw: string): void {
    const queryOrFragment = raw.search(/[?#]/);
    const beforeQuery = queryOrFragment === -1 ? raw : raw.slice(0, queryOrFragment);
    if (beforeQuery.includes("@")) {
        throw new Error(CREDENTIALS_ERROR);
    }
}
