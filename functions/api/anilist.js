
const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff"
};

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

  if (!reader) throw new Error("Missing request body");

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

    const operation = body.operation;
    const variables = body.variables || {};

    if (
      typeof operation !== "string" ||
      !Object.prototype.hasOwnProperty.call(QUERIES, operation)
    ) {
      return json({ error: "Operation not permitted" }, 400);
    }

    let safeVariables = {};

    if (operation === "trending" || operation === "search") {
      const page = Number(variables.page ?? 1);

      if (!Number.isSafeInteger(page) || page < 1 || page > 100) {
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

    let upstream;

    try {
      upstream = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({
          query: QUERIES[operation],
          variables: safeVariables
        }),
        signal: AbortSignal.timeout(15000)
      });
    } catch (error) {
      console.error("AniList fetch failure:", error);

      return json({
        error: "Could not connect to AniList",
        details: error.message,
        errorType: error.name
      }, 502);
    }

    const responseText = await upstream.text();

    if (!upstream.ok) {
      console.error(
        "AniList HTTP error:",
        upstream.status,
        responseText.slice(0, 1000)
      );

      return json({
        error: "AniList upstream HTTP error",
        upstreamStatus: upstream.status,
        details: responseText.slice(0, 1000)
      }, 502);
    }

    let data;

    try {
      data = JSON.parse(responseText);
    } catch {
      return json({
        error: "Invalid AniList JSON response"
      }, 502);
    }

    if (data.errors?.length) {
      console.error("AniList GraphQL errors:", data.errors);

      return json({
        error: "AniList GraphQL error",
        details: data.errors
      }, 502);
    }

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        ...HEADERS,
        "Cache-Control": "public, max-age=180"
      }
    });

  } catch (error) {
    console.error("AniList function error:", error);

    if (error.message === "Request too large") {
      return json({ error: "Request too large" }, 413);
    }

    return json({
      error: "Anime catalogue request failed",
      details: error.message,
      errorType: error.name
    }, 502);
  }
}
