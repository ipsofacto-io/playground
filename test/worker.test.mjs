import assert from "node:assert/strict";
import test from "node:test";
import worker from "../worker/index.js";

function headersOf(response) {
  return {
    status: response.status,
    contentRange: response.headers.get("Content-Range"),
    coop: response.headers.get("Cross-Origin-Opener-Policy"),
  };
}

test("the Worker serves only the pinned image key from R2", async () => {
  const env = {
    IMAGES: {
      async get(key) {
        assert.equal(key, "ipso-tier-a.erofs");
        return {
          body: "image",
          size: 5,
          httpEtag: '"abc"',
          writeHttpMetadata() {},
        };
      },
    },
  };
  const ok = await worker.fetch(new Request("https://play.ipsoplatform.io/images/ipso-tier-a.erofs"), env);
  assert.deepEqual(headersOf(ok), { status: 200, contentRange: null, coop: "same-origin" });

  const unranged = {
    IMAGES: {
      async get(_key, options) {
        assert.equal(options.range, undefined);
        return {
          body: "image",
          size: 5,
          range: { offset: 0, length: 5 },
          httpEtag: '"abc"',
          writeHttpMetadata() {},
        };
      },
    },
  };
  const full = await worker.fetch(new Request("https://play.ipsoplatform.io/images/ipso-tier-a.erofs"), unranged);
  assert.equal(full.status, 200);
  assert.equal(full.headers.get("Content-Range"), null);

  const denied = await worker.fetch(new Request("https://play.ipsoplatform.io/images/secret.erofs"), env);
  assert.equal(denied.status, 404);
});

test("a ranged R2 read returns 206 and Content-Range", async () => {
  const env = {
    IMAGES: {
      async get() {
        return {
          body: "ab",
          size: 10,
          range: { offset: 2, length: 2 },
          httpEtag: '"abc"',
          writeHttpMetadata() {},
        };
      },
    },
  };
  const response = await worker.fetch(
    new Request("https://play.ipsoplatform.io/images/ipso-tier-a.erofs", { headers: { Range: "bytes=2-3" } }),
    env,
  );
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("Content-Range"), "bytes 2-3/10");
});

test("an unsatisfiable R2 range returns 416", async () => {
  const env = {
    IMAGES: {
      async get() {
        throw new Error("get: The requested range is not satisfiable (10039)");
      },
    },
  };
  const response = await worker.fetch(
    new Request("https://play.ipsoplatform.io/images/ipso-tier-a.erofs", { headers: { Range: "bytes=99-100" } }),
    env,
  );
  assert.equal(response.status, 416);
});
