
const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-store"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: JSON_HEADERS
  });
}

function allowedPath(path) {
  const fixed = new Set([
    "trending/movie/day",
    "trending/tv/week",
    "movie/popular",
    "movie/top_rated",
    "tv/popular"
  ]);

  if (fixed.has(path)) return true;

  if (/^movie\/[1-9]\d*$/.test(path)) return true;
  if (/^tv\/[1-9]\d*$/.test(path)) return true;
  if (/^tv\/[1-9]\d*\/season\/\d+$/.test(path)) return true;

  if (path === "search/multi") return true;

  return false;
}

function validQuery(path, search) {
  const allowed = new Set(["page"]);

  if (path === "search/multi") {
    allowed.add("query");
    allowed.add("include_adult");
  }

  if (/^movie\/[1-9]\d*$/.test(path) ||
      /^tv\/[1-9]\d*$/.test(path)) {
    allowed.add("append_to_response");
  }

  for (const [key, value] of search.entries()) {
    if (!allowed.has(key)) return false;

    if (key === "page") {
      if (!/^[1-9]\d{0,2}$/.test(value)) return false;
    }

    if (key === "query") {
      if (value.length < 2 || value.length > 100) return false;
    }

    if (key === "include_adult" && value !== "false") return false;

    if (key === "append_to_response") {
      const permitted = new Set([
        "credits",
        "videos",
        "similar",
        "recommendations"
      ]);

      const parts = value.split(",");

      if (parts.length > 4 || parts.some(part => !permitted.has(part))) {
        return false;
      }
    }
  }

  if (path === "search/multi" && !search.has("query")) return false;

  return true;
}

export async function onRequest({ request, env, params }) {
  if (request.method !== "GET") {
    return json({ error: "Method not allowed" }, 405);
  }

  if (!env.TMDB_READ_TOKEN) {
    return json({ error: "Service is not configured" }, 503);
  }

  const rawPath = Array.isArray(params.path)
    ? params.path.join("/")
    : params.path || "";

  const path = rawPath.replace(/^\/+|\/+$/g, "");

  if (!allowedPath(path)) {
    return json({ error: "Endpoint not permitted" }, 404);
  }

  const incoming = new URL(request.url);

  if (!validQuery(path, incoming.searchParams)) {
    return json({ error: "Invalid query parameters" }, 400);
  }

  const target = new URL(
    `https://api.themoviedb.org/3/${path}`
  );

  incoming.searchParams.forEach((value, key) => {
    target.searchParams.set(key, value);
  });

  if (path === "search/multi") {
    target.searchParams.set("include_adult", "false");
  }

  try {
    const upstream = await fetch(target.toString(), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${env.TMDB_READ_TOKEN}`,
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!upstream.ok) {
      return json({ error: "Catalogue provider request failed" }, 502);
    }

    const data = await upstream.json();

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        ...JSON_HEADERS,
        "Cache-Control": "public, max-age=180"
      }
    });

  } catch {
    return json({ error: "Catalogue provider unavailable" }, 502);
  }
}
