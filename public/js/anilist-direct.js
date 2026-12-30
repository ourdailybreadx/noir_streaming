
(() => {
  "use strict";

  const API = window.NOIR_API;

  if (!API) {
    console.error("NOIR_API must load before anilist-direct.js");
    return;
  }

  const ENDPOINT = "https://graphql.anilist.co";

  const TRENDING_QUERY = `
    query ($page: Int) {
      Page(page: $page, perPage: 30) {
        media(
          type: ANIME,
          sort: TRENDING_DESC,
          isAdult: false
        ) {
          id
          title {
            romaji
            english
          }
          description(asHtml: false)
          coverImage {
            large
          }
          bannerImage
          averageScore
          episodes
          seasonYear
          genres
          format
          popularity
        }
      }
    }
  `;

  const SEARCH_QUERY = `
    query ($search: String, $page: Int) {
      Page(page: $page, perPage: 30) {
        media(
          search: $search,
          type: ANIME,
          sort: SEARCH_MATCH,
          isAdult: false
        ) {
          id
          title {
            romaji
            english
          }
          description(asHtml: false)
          coverImage {
            large
          }
          bannerImage
          averageScore
          episodes
          seasonYear
          genres
          format
          popularity
        }
      }
    }
  `;

  const DETAIL_QUERY = `
    query ($id: Int) {
      Media(id: $id, type: ANIME) {
        id
        title {
          romaji
          english
        }
        description(asHtml: false)
        coverImage {
          large
          extraLarge
        }
        bannerImage
        averageScore
        episodes
        seasonYear
        genres
        format
        status
        popularity
        startDate {
          year
          month
          day
        }
        endDate {
          year
          month
          day
        }
        studios {
          nodes {
            name
          }
        }
      }
    }
  `;

  async function request(query, variables = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({
          query,
          variables
        }),
        signal: controller.signal
      });

      const data = await response.json();

      if (!response.ok || data.errors?.length) {
        const message =
          data.errors?.[0]?.message ||
          `AniList returned HTTP ${response.status}`;

        throw new Error(message);
      }

      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  API.animeTrending = function (page = 1) {
    return request(TRENDING_QUERY, {
      page: Math.max(1, Number(page) || 1)
    });
  };

  API.animeSearch = function (search, page = 1) {
    const term = String(search || "").trim();

    if (term.length < 2) {
      return Promise.resolve({
        data: {
          Page: {
            media: []
          }
        }
      });
    }

    return request(SEARCH_QUERY, {
      search: term.slice(0, 80),
      page: Math.max(1, Number(page) || 1)
    });
  };

  API.animeDetail = function (id) {
    const animeId = Number(id);

    if (!Number.isInteger(animeId) || animeId <= 0) {
      return Promise.reject(new Error("Invalid AniList ID"));
    }

    return request(DETAIL_QUERY, {
      id: animeId
    });
  };

  console.info("NOIR: Direct AniList connection enabled.");
})();
