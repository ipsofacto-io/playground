import assert from "node:assert/strict";
import test from "node:test";
import worker from "../worker/index.js";

const image = `ipso-tier-a-${"0a".repeat(32)}.erofs`;

function headersOf(response) {
  return {
    status: response.status,
    contentRange: response.headers.get("Content-Range"),
    coop: response.headers.get("Cross-Origin-Opener-Policy"),
  };
}

test("the Worker serves only images named after their hash from R2", async () => {
  const env = {
    IMAGES: {
      async get(key) {
        assert.equal(key, image);
        return {
          body: "image",
          size: 5,
          httpEtag: '"abc"',
          writeHttpMetadata() {},
        };
      },
    },
  };
  const ok = await worker.fetch(new Request(`https://play.ipsoplatform.io/images/${image}`), env);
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
  const full = await worker.fetch(new Request(`https://play.ipsoplatform.io/images/${image}`), unranged);
  assert.equal(full.status, 200);
  assert.equal(full.headers.get("Content-Range"), null);

  for (const name of ["secret.erofs", "ipso-tier-a.erofs", `${image}.bak`, `../${image}`]) {
    const denied = await worker.fetch(new Request(`https://play.ipsoplatform.io/images/${encodeURIComponent(name)}`), env);
    assert.equal(denied.status, 404, name);
  }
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
    new Request(`https://play.ipsoplatform.io/images/${image}`, { headers: { Range: "bytes=2-3" } }),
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
    new Request(`https://play.ipsoplatform.io/images/${image}`, { headers: { Range: "bytes=99-100" } }),
    env,
  );
  assert.equal(response.status, 416);
});
