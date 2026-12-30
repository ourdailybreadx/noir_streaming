
const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

const ANILIST_URL = "https://graphql.anilist.co";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: HEADERS
  });
}

const QUERIES = {
  trending: `
    query ($page: Int!) {
      Page(page: $page, perPage: 24) {
        media(
          type: ANIME,
          sort: TRENDING_DESC,
          isAdult: false
        ) {
          id
          title { romaji english }
          description(asHtml: false)
          coverImage { large }
          bannerImage
          averageScore
          episodes
          seasonYear
          genres
          format
        }
      }
    }
  `,

  search: `
    query ($search: String!, $page: Int!) {
      Page(page: $page, perPage: 20) {
        media(
          search: $search,
          type: ANIME,
          isAdult: false
        ) {
          id
          title { romaji english }
          description(asHtml: false)
          coverImage { large }
          bannerImage
          averageScore
          episodes
          seasonYear
          genres
          format
        }
      }
    }
  `,

  detail: `
    query ($id: Int!) {
      Media(id: $id, type: ANIME) {
        id
        title { romaji english }
        description(asHtml: false)
        coverImage { large }
        bannerImage
        averageScore
        episodes
        seasonYear
        genres
        format
        status
      }
    }
  `
};

async function readLimitedBody(request, maxBytes = 4096) {
  const reader = request.body?.getReader();

  if (!reader) {
    throw new Error("Missing request body");
  }

  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();

    if (done) break;

    total += value.byteLength;

    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("Request too large");
    }

    chunks.push(value);
  }

  const combined = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }

  return new TextDecoder().decode(combined);
}

async function fetchAniList(query, variables) {
  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 12000);

    try {
      const response = await fetch(ANILIST_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "User-Agent": "NOIR-Streaming/1.0"
        },
        body: JSON.stringify({
          query,
          variables
        }),
        signal: controller.signal
      });

      if (response.ok) {
        const data = await response.json();

        if (data && data.data && !data.errors?.length) {
          return data;
        }

        console.error("AniList GraphQL response error:", data.errors);

        throw new Error("Invalid AniList GraphQL response");
      }

      const status = response.status;
      const details = await response.text();

      console.error(
        `AniList upstream returned HTTP ${status}:`,
        details.slice(0, 500)
      );

      lastError = new Error(`AniList HTTP ${status}`);

      // Retry only temporary upstream failures.
      if (status !== 429 && status < 500) {
        break;
      }

    } catch (error) {
      lastError = error;

      console.error(
        `AniList attempt ${attempt} failed:`,
        error.message
      );

    } finally {
      clearTimeout(timeout);
    }

    if (attempt < 3) {
      await new Promise(resolve => setTimeout(resolve, attempt * 700));
    }
  }

  throw lastError || new Error("AniList unavailable");
}

export async function onRequest({ request }) {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const contentType = request.headers.get("content-type") || "";

  if (!contentType.toLowerCase().includes("application/json")) {
    return json({ error: "JSON required" }, 415);
  }

  try {
    const raw = await readLimitedBody(request);
    const body = JSON.parse(raw);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "Invalid request body" }, 400);
    }

    const operation = body.operation;
    const variables = body.variables || {};

    if (
      typeof operation !== "string" ||
      !Object.prototype.hasOwnProperty.call(QUERIES, operation)
    ) {
      return json({ error: "Operation not permitted" }, 400);
    }

    if (
      !variables ||
      typeof variables !== "object" ||
      Array.isArray(variables)
    ) {
      return json({ error: "Invalid variables" }, 400);
    }

    let safeVariables = {};

    if (operation === "trending" || operation === "search") {
      const page = Number(variables.page ?? 1);

      if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        page > 100
      ) {
        return json({ error: "Invalid page" }, 400);
      }

      safeVariables.page = page;
    }

    if (operation === "search") {
      if (
        typeof variables.search !== "string" ||
        variables.search.trim().length < 2 ||
        variables.search.length > 80
      ) {
        return json({ error: "Invalid search query" }, 400);
      }

      safeVariables.search = variables.search.trim();
    }

    if (operation === "detail") {
      const id = Number(variables.id);

      if (!Number.isSafeInteger(id) || id <= 0) {
        return json({ error: "Invalid anime ID" }, 400);
      }

      safeVariables = { id };
    }

    const data = await fetchAniList(
      QUERIES[operation],
      safeVariables
    );

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        ...HEADERS,
        "Cache-Control": "public, max-age=180"
      }
    });

  } catch (error) {
    console.error("NOIR AniList function error:", error);

    if (error.message === "Request too large") {
      return json({ error: "Request too large" }, 413);
    }

    if (error instanceof SyntaxError) {
      return json({ error: "Invalid JSON" }, 400);
    }

    return json({
      error: "Anime catalogue temporarily unavailable"
    }, 502);
  }
}
