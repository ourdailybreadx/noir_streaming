
(() => {
  "use strict";

  const BASE = "/api/tmdb";
  const cache = new Map();

  async function request(url, options = {}) {
    if (cache.has(url)) return cache.get(url);

    const promise = fetch(url, {
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.headers || {})
      }
    }).then(async response => {
      if (!response.ok) {
        throw new Error(`API request failed: ${response.status}`);
      }
      return response.json();
    });

    cache.set(url, promise);

    try {
      return await promise;
    } catch (error) {
      cache.delete(url);
      throw error;
    }
  }

  const tmdb = {
    trendingMovies: () => request(`${BASE}/trending/movie/day`),
    popularMovies: page => request(`${BASE}/movie/popular?page=${page || 1}`),
    topMovies: () => request(`${BASE}/movie/top_rated`),
    popularTV: page => request(`${BASE}/tv/popular?page=${page || 1}`),
    trendingTV: () => request(`${BASE}/trending/tv/week`),

    search: query => request(
      `${BASE}/search/multi?query=${encodeURIComponent(query)}&include_adult=false`
    ),

    movie: id => request(`${BASE}/movie/${Number(id)}?append_to_response=credits,videos,similar,recommendations`),

    tv: id => request(`${BASE}/tv/${Number(id)}?append_to_response=credits,videos,similar,recommendations`),

    season: (id, season) => request(
      `${BASE}/tv/${Number(id)}/season/${Number(season)}`
    ),

    image: (path, size = "w500") => {
      if (!path || typeof path !== "string" || !path.startsWith("/")) {
        return "";
      }
      return `https://image.tmdb.org/t/p/${size}${path}`;
    }
  };

  async function aniList(query, variables = {}) {
    const response = await fetch("/api/anilist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ operation: query, variables })
    });

    if (!response.ok) {
      throw new Error(`AniList request failed: ${response.status}`);
    }

    const result = await response.json();

    if (result.errors?.length) {
      throw new Error("AniList returned an error.");
    }

    return result.data;
  }

  const animeOperations = {
    trending: {
      query: `
        query {
          Page(page: 1, perPage: 24) {
            media(type: ANIME, sort: TRENDING_DESC, isAdult: false) {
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
      `
    },

    search: {
      query: `
        query ($search: String!) {
          Page(page: 1, perPage: 20) {
            media(search: $search, type: ANIME, isAdult: false) {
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
      `
    },

    detail: {
      query: `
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
    }
  };

  window.NOIR_API = {
    tmdb,
    animeTrending: () => aniList("trending"),
    animeSearch: query => aniList("search", { search: query }),
    animeDetail: id => aniList("detail", { id: Number(id) })
  };
})();
