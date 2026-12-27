import { applyPlaygroundHeaders } from "./headers.js";

const IMAGE_KEY = /^ipso-tier-a-[0-9a-f]{64}\.erofs$/;

function contentRange(range, size) {
  if (range.suffix != null) {
    const length = Math.min(range.suffix, size);
    const start = size - length;
    return `bytes ${start}-${size - 1}/${size}`;
  }
  const start = range.offset ?? 0;
  const length = range.length ?? size - start;
  const end = start + length - 1;
  return `bytes ${start}-${end}/${size}`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/images/") && env.IMAGES) {
      const key = url.pathname.slice("/images/".length);
      if (!IMAGE_KEY.test(key)) {
        return new Response("not found", { status: 404, headers: applyPlaygroundHeaders(new Headers()) });
      }
      const wantsRange = request.headers.has("Range");
      let object;
      try {
        object = await env.IMAGES.get(
          key,
          wantsRange
            ? { range: request.headers, onlyIf: request.headers }
            : { onlyIf: request.headers },
        );
      } catch (error) {
        const message = String(error && error.message ? error.message : error);
        if (!message.includes("10039") && !/range is not satisfiable/i.test(message)) {
          throw error;
        }
        const headers = applyPlaygroundHeaders(new Headers());
        headers.set("Accept-Ranges", "bytes");
        return new Response("range not satisfiable", { status: 416, headers });
      }
      if (object === null) {
        return new Response("not found", { status: 404, headers: applyPlaygroundHeaders(new Headers()) });
      }
      const headers = applyPlaygroundHeaders(new Headers());
      object.writeHttpMetadata(headers);
      headers.set("Accept-Ranges", "bytes");
      headers.set("etag", object.httpEtag);
      if (wantsRange && object.range) {
        headers.set("Content-Range", contentRange(object.range, object.size));
        return new Response(object.body, { status: 206, headers });
      }
      return new Response(object.body, { status: 200, headers });
    }

    const asset = env.ASSETS ? await env.ASSETS.fetch(request) : new Response("missing assets", { status: 500 });
    const headers = applyPlaygroundHeaders(new Headers(asset.headers));
    return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
  },
};
