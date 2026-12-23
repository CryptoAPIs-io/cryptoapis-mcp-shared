// Tests for the startup API key environment variable: one exported name, used by the config
// loader and named in every message that tells the operator how to supply a key.
// Run: pnpm --filter @cryptoapis-io/mcp-shared test   (needs a build: tests import dist/)

import { test } from "node:test";
import assert from "node:assert/strict";
import { API_KEY_ENV, CryptoApisError, CryptoApisHttpClient, loadSharedConfig } from "../dist/index.js";

test("API_KEY_ENV is CRYPTOAPIS_API_KEY", () => {
    assert.equal(API_KEY_ENV, "CRYPTOAPIS_API_KEY");
});

test("loadSharedConfig reads the key from API_KEY_ENV, trimmed", () => {
    assert.equal(loadSharedConfig(undefined, { [API_KEY_ENV]: "  env-key  " }).apiKey, "env-key");
});

test("an --api-key override wins over API_KEY_ENV", () => {
    assert.equal(loadSharedConfig({ apiKey: "arg-key" }, { [API_KEY_ENV]: "env-key" }).apiKey, "arg-key");
});

test("a missing key throws naming API_KEY_ENV and --api-key", () => {
    assert.throws(() => loadSharedConfig(undefined, {}), {
        message: "Missing CRYPTOAPIS_API_KEY. Provide via --api-key argument or CRYPTOAPIS_API_KEY environment variable.",
    });
});

test("a whitespace-only API_KEY_ENV counts as missing", () => {
    assert.throws(() => loadSharedConfig(undefined, { [API_KEY_ENV]: "   " }), /Missing CRYPTOAPIS_API_KEY/);
});

test("allowMissingApiKey returns an empty key instead of throwing", () => {
    assert.equal(loadSharedConfig({ allowMissingApiKey: true }, {}).apiKey, "");
});

test("a request with no key at all fails naming API_KEY_ENV, before any network call", async () => {
    const client = new CryptoApisHttpClient(loadSharedConfig({ allowMissingApiKey: true }, {}));
    await assert.rejects(
        () => client.request("GET", "/some/path", {}),
        (err) => {
            assert.ok(err instanceof CryptoApisError);
            assert.equal(
                err.message,
                "No API key available. Provide via --api-key argument, CRYPTOAPIS_API_KEY environment variable, or x-api-key request header.",
            );
            return true;
        },
    );
});
