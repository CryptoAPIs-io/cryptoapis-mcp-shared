// Tests for the AML host config/client support: separate base URL, checks response headers.
// Run: pnpm --filter @cryptoapis-io/mcp-shared test   (needs a build: tests import dist/)

import { test } from "node:test";
import assert from "node:assert/strict";
import { CRYPTOAPIS_AML_BASE_URL, CryptoApisHttpClient, formatChecksForDescription, loadSharedConfig } from "../dist/index.js";

test("loadSharedConfig defaults amlBaseUrl to the AML host", () => {
    const cfg = loadSharedConfig({ apiKey: "k" }, {});
    assert.equal(cfg.amlBaseUrl, "https://aml.cryptoapis.io");
    assert.equal(CRYPTOAPIS_AML_BASE_URL, "https://aml.cryptoapis.io");
});

test("CRYPTOAPIS_AML_BASE_URL env var overrides amlBaseUrl, trailing slash removed", () => {
    const cfg = loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml-host.example/" });
    assert.equal(cfg.amlBaseUrl, "https://aml-host.example");
});

test("CRYPTOAPIS_AML_BASE_URL with multiple trailing slashes is stripped down to none", () => {
    const cfg = loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml-host.example//" });
    assert.equal(cfg.amlBaseUrl, "https://aml-host.example");
});

test("empty or whitespace-only CRYPTOAPIS_AML_BASE_URL falls back to the default", () => {
    assert.equal(loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "" }).amlBaseUrl, "https://aml.cryptoapis.io");
    assert.equal(loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "   " }).amlBaseUrl, "https://aml.cryptoapis.io");
});

test("an invalid CRYPTOAPIS_AML_BASE_URL throws naming the variable, not falling back", () => {
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "not-a-url" }),
        /CRYPTOAPIS_AML_BASE_URL/
    );
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "ftp://aml-host.example" }),
        /CRYPTOAPIS_AML_BASE_URL/
    );
});

test("a CRYPTOAPIS_AML_BASE_URL with a query string or fragment is rejected", () => {
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml-host.example?x=1" }),
        /CRYPTOAPIS_AML_BASE_URL/
    );
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml-host.example#frag" }),
        /CRYPTOAPIS_AML_BASE_URL/
    );
});

test("a CRYPTOAPIS_AML_BASE_URL ending in a bare '?' or '#' is rejected (empty search/hash still means a literal ?/# in the string)", () => {
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml.example?" }),
        /CRYPTOAPIS_AML_BASE_URL/
    );
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml.example#" }),
        /CRYPTOAPIS_AML_BASE_URL/
    );
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml.example/?" }),
        /CRYPTOAPIS_AML_BASE_URL/
    );
});

test("a CRYPTOAPIS_AML_BASE_URL without a literal http(s):// prefix throws naming the variable", () => {
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "http:aml.example" }),
        /CRYPTOAPIS_AML_BASE_URL/
    );
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https:aml.example" }),
        /CRYPTOAPIS_AML_BASE_URL/
    );
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https:/aml.example" }),
        /CRYPTOAPIS_AML_BASE_URL/
    );
});

test("a CRYPTOAPIS_AML_BASE_URL containing credentials is rejected without echoing the value", () => {
    for (const value of [
        "https://user:pass@aml.example",
        "https://user@aml.example",
        "https://:pass@aml.example",
        "https://@aml.example",
    ]) {
        assert.throws(
            () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: value }),
            (err) => {
                assert.equal(
                    err.message,
                    "Invalid CRYPTOAPIS_AML_BASE_URL: credentials (user:password@) are not allowed."
                );
                assert.ok(!err.message.includes(value));
                return true;
            }
        );
    }
});

test("the credentials check runs before the prefix/parse/scheme checks, so it never echoes the value", () => {
    for (const value of [
        "https://user:pass@host:99999",
        "https://user:pass@ho st",
        "ftp://user:pass@host",
        "http:user:pass@host",
    ]) {
        assert.throws(
            () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: value }),
            (err) => {
                assert.equal(
                    err.message,
                    "Invalid CRYPTOAPIS_AML_BASE_URL: credentials (user:password@) are not allowed."
                );
                assert.ok(!err.message.includes(value));
                return true;
            }
        );
    }
});

test("credentials behind extra or backslash slashes are never accepted and never echoed", () => {
    for (const value of [
        "https:///user:pass@host",
        "https:////user:pass@host",
        "http:/user:pass@host",
        "https:/\\user:pass@host",
    ]) {
        assert.throws(
            () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: value }),
            (err) => {
                assert.equal(
                    err.message,
                    "Invalid CRYPTOAPIS_AML_BASE_URL: credentials (user:password@) are not allowed."
                );
                assert.ok(!err.message.includes("pass@host"), `password echoed for ${value}`);
                return true;
            },
            `expected ${value} to be rejected`
        );
    }
});

test("CRYPTOAPIS_AML_BASE_URL is case-insensitive on the scheme", () => {
    assert.equal(
        loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "HTTPS://AML-HOST.EXAMPLE" }).amlBaseUrl,
        "HTTPS://AML-HOST.EXAMPLE"
    );
});

test("an @ anywhere before ? or # is rejected as credentials, even in the path", () => {
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml-host.example/p@th" }),
        /credentials \(user:password@\) are not allowed/
    );
});

function assertNeverEchoed(value) {
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: value }),
        (err) => {
            assert.match(err.message, /CRYPTOAPIS_AML_BASE_URL/);
            for (const forbidden of ["p?ss", "p#ss", "ss@", "user"]) {
                assert.ok(!err.message.includes(forbidden), `message leaked "${forbidden}" for ${value}: ${err.message}`);
            }
            return true;
        }
    );
}

test("a CRYPTOAPIS_AML_BASE_URL with '@' after a '?' is never echoed (parse error)", () => {
    assertNeverEchoed("https://user:p?ss@host");
});

test("a CRYPTOAPIS_AML_BASE_URL with '@' after a '#' is never echoed (parse error)", () => {
    assertNeverEchoed("https://user:p#ss@host");
});

test("a CRYPTOAPIS_AML_BASE_URL with '@' after a '?' and a space in the host is never echoed", () => {
    assertNeverEchoed("https://user:p?ss@ho st");
});

test("a CRYPTOAPIS_AML_BASE_URL with an unsupported scheme and '@' after a '?' is never echoed", () => {
    assertNeverEchoed("ftp://x?user:pass@host");
});

test("a CRYPTOAPIS_AML_BASE_URL with '@' inside the query string reaches the query/fragment error, redacted", () => {
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml.example?u=user:p?ss@x" }),
        (err) => {
            assert.equal(
                err.message,
                "Invalid CRYPTOAPIS_AML_BASE_URL: the value must be a bare host, not a URL with a query string or fragment."
            );
            for (const forbidden of ["p?ss", "p#ss", "ss@", "user"]) {
                assert.ok(!err.message.includes(forbidden), `message leaked "${forbidden}": ${err.message}`);
            }
            return true;
        }
    );
});

test("a CRYPTOAPIS_AML_BASE_URL without '@' still echoes the quoted value", () => {
    assert.throws(
        () => loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml.example?x=1" }),
        (err) => {
            assert.equal(
                err.message,
                'Invalid CRYPTOAPIS_AML_BASE_URL: "https://aml.example?x=1" must be a bare host, not a URL with a query string or fragment.'
            );
            return true;
        }
    );
});

function stubFetch(t, response) {
    const calls = [];
    if (!t.__originalFetch) {
        t.__originalFetch = global.fetch;
        t.after(() => {
            global.fetch = t.__originalFetch;
        });
    }
    global.fetch = async (url, init) => {
        calls.push({ url: String(url), init });
        return response;
    };
    return calls;
}

function jsonResponse(body, headers = {}) {
    return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify(body),
        headers: { get: (name) => headers[name.toLowerCase()] ?? null },
    };
}

test("a request with host: 'aml' goes to amlBaseUrl + path", async (t) => {
    const calls = stubFetch(t, jsonResponse({ ok: true }));
    const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
    await client.request("GET", "/addresses/0xabc", { host: "aml" });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://aml.cryptoapis.io/addresses/0xabc");
});

test("a request without host option goes to baseUrl + path", async (t) => {
    const calls = stubFetch(t, jsonResponse({ ok: true }));
    const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
    await client.request("GET", "/some/path", {});
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://rest.cryptoapis.io/some/path");
});

test("with CRYPTOAPIS_AML_BASE_URL set, a request WITHOUT the aml host option still goes to rest.cryptoapis.io", async (t) => {
    const calls = stubFetch(t, jsonResponse({ ok: true }));
    const cfg = loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml-host.example" });
    const client = new CryptoApisHttpClient(cfg);
    await client.request("GET", "/some/path", {});
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://rest.cryptoapis.io/some/path");
});

test("a request with host: 'aml' honours CRYPTOAPIS_AML_BASE_URL set through loadSharedConfig's env argument", async (t) => {
    const calls = stubFetch(t, jsonResponse({ ok: true }));
    const cfg = loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml-host.example" });
    const client = new CryptoApisHttpClient(cfg);
    await client.request("GET", "/addresses/0xabc", { host: "aml" });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://aml-host.example/addresses/0xabc");
});

test("a request with host: 'aml' honours a path-only CRYPTOAPIS_AML_BASE_URL override", async (t) => {
    const calls = stubFetch(t, jsonResponse({ ok: true }));
    const cfg = loadSharedConfig({ apiKey: "k" }, { CRYPTOAPIS_AML_BASE_URL: "https://aml-host.example/prefix/" });
    const client = new CryptoApisHttpClient(cfg);
    await client.request("GET", "/addresses/0xabc", { host: "aml" });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://aml-host.example/prefix/addresses/0xabc");
});

test("supportsHost('aml') reports true", () => {
    const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
    assert.equal(client.supportsHost("aml"), true);
});

test("X-Checks-Consumed/X-Checks-Available are parsed as numbers keeping decimals", async (t) => {
    stubFetch(
        t,
        jsonResponse({ ok: true }, { "x-checks-consumed": "0.5", "x-checks-available": "99.5" })
    );
    const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
    const result = await client.request("GET", "/addresses/0xabc", { host: "aml" });
    assert.equal(result.checksConsumed, 0.5);
    assert.equal(result.checksAvailable, 99.5);
});

test("X-Checks-Consumed '2' parses to 2, absent headers are undefined", async (t) => {
    stubFetch(t, jsonResponse({ ok: true }, { "x-checks-consumed": "2" }));
    const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
    const result = await client.request("GET", "/addresses/0xabc", { host: "aml" });
    assert.equal(result.checksConsumed, 2);
    assert.equal(result.checksAvailable, undefined);
});

test("X-Checks-Consumed '', 'abc', 'Infinity' and non-plain-decimal strings all parse to undefined", async (t) => {
    for (const headerValue of ["", "abc", "Infinity", "0x10", "1e3", "+1", ".5", "1.", "1_000", "NaN"]) {
        stubFetch(t, jsonResponse({ ok: true }, { "x-checks-consumed": headerValue }));
        const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
        const result = await client.request("GET", "/addresses/0xabc", { host: "aml" });
        assert.equal(result.checksConsumed, undefined, `expected undefined for "${headerValue}"`);
    }
});

test("X-Checks-Consumed accepts only a plain decimal, a leading minus stays allowed", async (t) => {
    for (const [headerValue, expected] of [["0", 0], ["2", 2], ["0.5", 0.5], ["99.5", 99.5], ["-1.5", -1.5]]) {
        stubFetch(t, jsonResponse({ ok: true }, { "x-checks-consumed": headerValue }));
        const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
        const result = await client.request("GET", "/addresses/0xabc", { host: "aml" });
        assert.equal(result.checksConsumed, expected, `expected ${expected} for "${headerValue}"`);
    }
});

test("X-Checks-Consumed with 400 nines (overflows to Infinity) parses to undefined", async (t) => {
    stubFetch(t, jsonResponse({ ok: true }, { "x-checks-consumed": "9".repeat(400) }));
    const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
    const result = await client.request("GET", "/addresses/0xabc", { host: "aml" });
    assert.equal(result.checksConsumed, undefined);
});

test("X-Checks-Available '', 'abc', 'Infinity' and non-plain-decimal strings all parse to undefined", async (t) => {
    for (const headerValue of ["", "abc", "Infinity", "0x10", "1e3", "+1", ".5", "1.", "1_000", "NaN"]) {
        stubFetch(t, jsonResponse({ ok: true }, { "x-checks-available": headerValue }));
        const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
        const result = await client.request("GET", "/addresses/0xabc", { host: "aml" });
        assert.equal(result.checksAvailable, undefined, `expected undefined for "${headerValue}"`);
    }
});

test("X-Checks-Available accepts only a plain decimal, a leading minus stays allowed", async (t) => {
    for (const [headerValue, expected] of [["0", 0], ["2", 2], ["0.5", 0.5], ["99.5", 99.5], ["-1.5", -1.5]]) {
        stubFetch(t, jsonResponse({ ok: true }, { "x-checks-available": headerValue }));
        const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
        const result = await client.request("GET", "/addresses/0xabc", { host: "aml" });
        assert.equal(result.checksAvailable, expected, `expected ${expected} for "${headerValue}"`);
    }
});

test("X-Checks-Available with 400 nines (overflows to Infinity) parses to undefined", async (t) => {
    stubFetch(t, jsonResponse({ ok: true }, { "x-checks-available": "9".repeat(400) }));
    const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
    const result = await client.request("GET", "/addresses/0xabc", { host: "aml" });
    assert.equal(result.checksAvailable, undefined);
});

test("stubFetch restores the real global.fetch after a looped subtest", async (t) => {
    const originalFetch = global.fetch;
    await t.test("looped subtest that stubs fetch multiple times", async (st) => {
        for (const headerValue of ["0.5", "2"]) {
            stubFetch(st, jsonResponse({ ok: true }, { "x-checks-consumed": headerValue }));
            const client = new CryptoApisHttpClient(loadSharedConfig({ apiKey: "k" }, {}));
            await client.request("GET", "/addresses/0xabc", { host: "aml" });
        }
    });
    assert.equal(global.fetch, originalFetch);
});

test("a SharedConfig without amlBaseUrl (optional field) sends AML requests to the default AML host", async (t) => {
    const calls = stubFetch(t, jsonResponse({ ok: true }));
    const cfg = { baseUrl: "https://rest.cryptoapis.io", apiKey: "k", timeoutMs: 1000 };
    const client = new CryptoApisHttpClient(cfg);
    await client.request("GET", "/addresses/0xabc", { host: "aml" });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://aml.cryptoapis.io/addresses/0xabc");
});

test("formatChecksForDescription renders each action, singular/plural and per-unit, with a checks disclaimer", () => {
    const text = formatChecksForDescription(
        {
            "verify-address": 1,
            "get-address-exposure": 1,
            "list-address-exposure-paths": 0.5,
            "screen-transaction": 2,
        },
        { "list-address-exposure-paths": "page" }
    );
    assert.match(text, /• get-address-exposure: 1 check per call/);
    assert.match(text, /• list-address-exposure-paths: 0\.5 checks per page/);
    assert.match(text, /• screen-transaction: 2 checks per call/);
    assert.match(text, /• verify-address: 1 check per call/);
    assert.match(text, /X-Checks-Consumed/);
});

test("formatChecksForDescription called with one argument uses 'per call' for every action", () => {
    const text = formatChecksForDescription({ a: 1, b: 2 });
    assert.match(text, /^• a: 1 check per call$/m);
    assert.match(text, /^• b: 2 checks per call$/m);
});
