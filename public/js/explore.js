
(() => {
  "use strict";

  const API = window.NOIR_API;

  const $ = selector => document.querySelector(selector);

  const params = new URLSearchParams(window.location.search);

  const validTypes = ["all", "movie", "series", "anime"];

  const state = {
    type: validTypes.includes(params.get("type"))
      ? params.get("type")
      : "all",

    sort: "trending",
    genre: "all",
    query: "",
    searchPage: 1,
    pages: {
      movie: 1,
      series: 1,
      anime: 1
    },
    catalogue: {
      movie: [],
      series: [],
      anime: []
    },
    searchResults: [],
    loading: false,
    timer: null,
    requestId: 0
  };

  const genreMap = {
    28: "Action",
    12: "Adventure",
    16: "Animation",
    35: "Comedy",
    80: "Crime",
    99: "Documentary",
    18: "Drama",
    10751: "Family",
    14: "Fantasy",
    36: "History",
    27: "Horror",
    10402: "Music",
    9648: "Mystery",
    10749: "Romance",
    878: "Science Fiction",
    10770: "TV Movie",
    53: "Thriller",
    10752: "War",
    37: "Western",
    10759: "Action & Adventure",
    10762: "Kids",
    10763: "News",
    10764: "Reality",
    10765: "Sci-Fi & Fantasy",
    10766: "Soap",
    10767: "Talk",
    10768: "War & Politics"
  };

  const fallbackPoster =
    "data:image/svg+xml," +
    encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg"
        width="300" height="450">
        <rect width="100%" height="100%" fill="#17181c"/>
        <text x="50%" y="50%" fill="#c6a875"
          font-family="Georgia" font-size="34"
          text-anchor="middle">NOIR</text>
      </svg>
    `);

  function titleOf(item) {
    return (
      item.title?.english ||
      item.title?.romaji ||
      item.title ||
      item.name ||
      "Untitled"
    );
  }

  function yearOf(item) {
    return String(
      item.release_date ||
      item.first_air_date ||
      item.seasonYear ||
      ""
    ).slice(0, 4);
  }

  function posterOf(item) {
    if (item.type === "anime") {
      return item.coverImage?.large || fallbackPoster;
    }

    return API.tmdb.image(item.poster_path) || fallbackPoster;
  }

  function scoreOf(item) {
    if (typeof item.vote_average === "number") {
      return item.vote_average;
    }

    if (typeof item.averageScore === "number") {
      return item.averageScore / 10;
    }

    return 0;
  }

  function genresOf(item) {
    if (Array.isArray(item.genres)) {
      return item.genres.map(genre =>
        typeof genre === "string" ? genre : genre.name
      ).filter(Boolean);
    }

    if (Array.isArray(item.genre_ids)) {
      return item.genre_ids.map(id => genreMap[id]).filter(Boolean);
    }

    return [];
  }

  function normaliseTMDB(items, type) {
    return (items || [])
      .filter(item => item && item.id)
      .map(item => ({
        ...item,
        type,
        genres: genresOf(item),
        _key: `${type}-${item.id}`
      }));
  }

  function normaliseAnime(items) {
    return (items || [])
      .filter(item => item && item.id)
      .map(item => ({
        ...item,
        type: "anime",
        genres: genresOf(item),
        _key: `anime-${item.id}`
      }));
  }

  function mergeItems(existing, incoming) {
    const map = new Map();

    [...existing, ...incoming].forEach(item => {
      if (!map.has(item._key)) {
        map.set(item._key, item);
      }
    });

    return [...map.values()];
  }

  async function safeResults(promise) {
    try {
      const result = await promise;
      return result?.results || [];
    } catch (error) {
      console.error(error);
      return [];
    }
  }

  async function fetchMovies(page) {
    const [popular, trending, top] = await Promise.all([
      safeResults(API.tmdb.popularMovies(page)),
      page === 1
        ? safeResults(API.tmdb.trendingMovies())
        : Promise.resolve([]),
      page === 1
        ? safeResults(API.tmdb.topMovies())
        : Promise.resolve([])
    ]);

    const items = [
      ...normaliseTMDB(trending, "movie"),
      ...normaliseTMDB(popular, "movie"),
      ...normaliseTMDB(top, "movie")
    ];

    state.catalogue.movie = mergeItems(
      state.catalogue.movie,
      items
    );

    state.pages.movie = page;
  }

  async function fetchSeries(page) {
    const [popular, trending] = await Promise.all([
      safeResults(API.tmdb.popularTV(page)),
      page === 1
        ? safeResults(API.tmdb.trendingTV())
        : Promise.resolve([])
    ]);

    const items = [
      ...normaliseTMDB(trending, "series"),
      ...normaliseTMDB(popular, "series")
    ];

    state.catalogue.series = mergeItems(
      state.catalogue.series,
      items
    );

    state.pages.series = page;
  }

  async function fetchAnime(page) {
    try {
      const data = await API.animeTrending(page);

      const items = normaliseAnime(
        data?.data?.Page?.media ||
        data?.Page?.media ||
        []
      );

      state.catalogue.anime = mergeItems(
        state.catalogue.anime,
        items
      );

      state.pages.anime = page;

    } catch (error) {
      console.error(error);
    }
  }

  function allCatalogueItems() {
    return [
      ...state.catalogue.movie,
      ...state.catalogue.series,
      ...state.catalogue.anime
    ];
  }

  function updateGenreOptions() {
    const select = $("#explore-genre");
    const previous = state.genre;

    const genres = new Set();

    allCatalogueItems().forEach(item => {
      genresOf(item).forEach(genre => genres.add(genre));
    });

    select.replaceChildren();

    const all = document.createElement("option");
    all.value = "all";
    all.textContent = "All genres";
    select.append(all);

    [...genres]
      .sort((a, b) => a.localeCompare(b))
      .forEach(genre => {
        const option = document.createElement("option");
        option.value = genre;
        option.textContent = genre;
        select.append(option);
      });

    if ([...genres].includes(previous)) {
      select.value = previous;
    } else {
      state.genre = "all";
      select.value = "all";
    }
  }

  function detailURL(item) {
    const pages = {
      movie: "movie.html",
      series: "series-detail.html",
      anime: "anime-detail.html"
    };

    return `/${pages[item.type]}?id=${encodeURIComponent(item.id)}`;
  }

  function createCard(item) {
    const link = document.createElement("a");

    link.className = "poster-card";
    link.href = detailURL(item);
    link.setAttribute(
      "aria-label",
      `View ${titleOf(item)}`
    );

    const image = document.createElement("div");
    image.className = "poster-image";

    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = titleOf(item);
    img.src = posterOf(item);

    img.onerror = () => {
      img.onerror = null;
      img.src = fallbackPoster;
    };

    const rating = document.createElement("span");
    rating.className = "poster-rating";

    rating.textContent = scoreOf(item)
      ? `★ ${scoreOf(item).toFixed(1)}`
      : "NEW";

    const tag = document.createElement("span");
    tag.className = "poster-type";
    tag.textContent = item.type.toUpperCase();

    image.append(img, rating, tag);

    const info = document.createElement("div");
    info.className = "poster-info";

    const name = document.createElement("div");
    name.className = "poster-title";
    name.textContent = titleOf(item);

    const sub = document.createElement("div");
    sub.className = "poster-sub";

    sub.textContent =
      `${yearOf(item) || "—"} · ${item.type.toUpperCase()}`;

    info.append(name, sub);
    link.append(image, info);

    return link;
  }

  function sortItems(items) {
    const sorted = [...items];

    if (state.sort === "popular") {
      sorted.sort((a, b) =>
        (b.popularity || 0) - (a.popularity || 0)
      );
    }

    if (state.sort === "top-rated") {
      sorted.sort((a, b) =>
        scoreOf(b) - scoreOf(a)
      );
    }

    if (state.sort === "recent") {
      sorted.sort((a, b) =>
        yearOf(b).localeCompare(yearOf(a))
      );
    }

    return sorted;
  }

  function visibleItems() {
    let items = state.query.length >= 2
      ? [...state.searchResults]
      : allCatalogueItems();

    if (state.type !== "all") {
      items = items.filter(item => item.type === state.type);
    }

    if (state.genre !== "all") {
      items = items.filter(item =>
        genresOf(item).includes(state.genre)
      );
    }

    return sortItems(items);
  }

  function render() {
    const grid = $("#explore-grid");
    const empty = $("#explore-empty");
    const items = visibleItems();

    grid.replaceChildren();

    $("#explore-count").textContent =
      `${items.length} TITLES`;

    const headings = {
      all: "The collection",
      movie: "Movies",
      series: "Series",
      anime: "Anime"
    };

    $("#explore-heading").textContent =
      headings[state.type];

    empty.hidden = items.length !== 0;

    if (!items.length) {
      $("#explore-load").disabled = false;
      return;
    }

    const fragment = document.createDocumentFragment();

    items.forEach(item => {
      fragment.append(createCard(item));
    });

    grid.append(fragment);
    $("#explore-load").disabled = state.loading;
  }

  async function loadInitial() {
    state.loading = true;

    $("#explore-grid").innerHTML = `
      <div class="explore-loading">
        <span class="loading-mark">N.</span>
        <p>Curating the collection...</p>
      </div>
    `;

    await Promise.all([
      fetchMovies(1),
      fetchSeries(1),
      fetchAnime(1)
    ]);

    state.loading = false;

    updateGenreOptions();
    render();
  }

  async function performSearch(page = 1) {
    const requestId = ++state.requestId;

    state.loading = true;
    $("#explore-load").disabled = true;

    if (page === 1) {
      $("#explore-grid").innerHTML = `
        <div class="explore-loading">
          <span class="loading-mark">N.</span>
          <p>Searching the collection...</p>
        </div>
      `;
    }

    const [tmdbResult, animeResult] = await Promise.allSettled([
      API.tmdb.search(state.query, page),
      API.animeSearch(state.query, page)
    ]);

    if (requestId !== state.requestId) return;

    const results = [];

    if (tmdbResult.status === "fulfilled") {
      const entries = tmdbResult.value.results || [];

      entries.forEach(item => {
        if (item.media_type === "movie") {
          results.push(
            ...normaliseTMDB([item], "movie")
          );
        }

        if (item.media_type === "tv") {
          results.push(
            ...normaliseTMDB([item], "series")
          );
        }
      });
    }

    if (animeResult.status === "fulfilled") {
      results.push(
        ...normaliseAnime(
          animeResult.value?.data?.Page?.media ||
          animeResult.value?.Page?.media ||
          []
        )
      );
    }

    state.searchResults = page === 1
      ? results
      : mergeItems(state.searchResults, results);

    state.searchPage = page;
    state.loading = false;

    updateGenreOptions();
    render();
  }

  async function loadMore() {
    if (state.loading) return;

    state.loading = true;
    $("#explore-load").disabled = true;

    try {
      if (state.query.length >= 2) {
        await performSearch(state.searchPage + 1);
        return;
      }

      const types = state.type === "all"
        ? ["movie", "series", "anime"]
        : [state.type];

      await Promise.all(
        types.map(type => {
          const nextPage = state.pages[type] + 1;

          if (type === "movie") {
            return fetchMovies(nextPage);
          }

          if (type === "series") {
            return fetchSeries(nextPage);
          }

          return fetchAnime(nextPage);
        })
      );

      updateGenreOptions();
      render();

    } catch (error) {
      console.error(error);
    } finally {
      state.loading = false;
      $("#explore-load").disabled = false;
    }
  }

  function setType(type) {
    if (!validTypes.includes(type)) return;

    state.type = type;

    document.querySelectorAll(".explore-tab").forEach(tab => {
      tab.classList.toggle(
        "active",
        tab.dataset.type === type
      );
    });

    const url = new URL(window.location.href);
    url.searchParams.set("type", type);

    window.history.replaceState({}, "", url);

    render();
  }

  function bindEvents() {
    document.querySelectorAll(".explore-tab").forEach(tab => {
      tab.addEventListener("click", () => {
        setType(tab.dataset.type);
      });
    });

    $("#explore-sort").addEventListener("change", event => {
      state.sort = event.target.value;
      render();
    });

    $("#explore-genre").addEventListener("change", event => {
      state.genre = event.target.value;
      render();
    });

    $("#explore-search").addEventListener("input", event => {
      clearTimeout(state.timer);

      state.query = event.target.value.trim();

      if (state.query.length < 2) {
        state.requestId++;
        state.searchResults = [];
        state.searchPage = 1;
        state.loading = false;
        render();
        return;
      }

      state.timer = setTimeout(() => {
        state.searchPage = 1;
        performSearch(1);
      }, 400);
    });

    $("#explore-load").addEventListener("click", loadMore);
  }

  function initialise() {
    $("#year").textContent = new Date().getFullYear();

    $("#explore-sort").value = state.sort;

    setType(state.type);
    bindEvents();

    loadInitial();
  }

  initialise();

})();
