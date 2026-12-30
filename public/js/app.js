
(() => {
  "use strict";

  const $ = selector => document.querySelector(selector);
  const API = window.NOIR_API;

  const fallbackPoster =
    "data:image/svg+xml," +
    encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="300" height="450">
        <rect width="100%" height="100%" fill="#17181c"/>
        <text x="50%" y="50%" fill="#c6a875"
          font-family="Georgia" font-size="34"
          text-anchor="middle">NOIR</text>
      </svg>
    `);

  const state = { searchTimer: null };

  function titleOf(item) {
    return item.title?.english ||
      item.title?.romaji ||
      item.title ||
      item.name ||
      "Untitled";
  }

  function yearOf(item) {
    return String(
      item.release_date ||
      item.first_air_date ||
      item.seasonYear ||
      ""
    ).slice(0, 4) || "—";
  }

  function posterOf(item) {
    return API.tmdb.image(item.poster_path) ||
      item.coverImage?.large ||
      fallbackPoster;
  }

  function scoreOf(item) {
    if (item.vote_average) return Number(item.vote_average).toFixed(1);
    if (item.averageScore) return (item.averageScore / 10).toFixed(1);
    return "NEW";
  }

  function detailURL(item, type) {
    const id = type === "ANIME" ? item.id : item.id;
    const page = {
      MOVIE: "movie.html",
      SERIES: "series-detail.html",
      ANIME: "anime-detail.html"
    }[type];

    return `${page}?id=${encodeURIComponent(id)}`;
  }

  function createCard(item, type) {
    const article = document.createElement("article");
    article.className = "poster-card";
    article.tabIndex = 0;
    article.setAttribute("role", "link");
    article.setAttribute("aria-label", `View ${titleOf(item)}`);

    const image = document.createElement("div");
    image.className = "poster-image";

    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = titleOf(item);
    img.src = posterOf(item);
    img.onerror = () => { img.src = fallbackPoster; };

    const rating = document.createElement("span");
    rating.className = "poster-rating";
    rating.textContent = `★ ${scoreOf(item)}`;

    const tag = document.createElement("span");
    tag.className = "poster-type";
    tag.textContent = type;

    image.append(img, rating, tag);

    const info = document.createElement("div");
    info.className = "poster-info";

    const name = document.createElement("div");
    name.className = "poster-title";
    name.textContent = titleOf(item);

    const sub = document.createElement("div");
    sub.className = "poster-sub";
    sub.textContent = `${yearOf(item)} · ${type}`;

    info.append(name, sub);
    article.append(image, info);

    const navigate = () => {
      window.location.href = detailURL(item, type);
    };

    article.addEventListener("click", navigate);
    article.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        navigate();
      }
    });

    return article;
  }

  function renderRow(id, items, type) {
    const row = document.getElementById(id);
    if (!row) return;

    row.replaceChildren();

    if (!items?.length) {
      row.textContent = "No titles available right now.";
      return;
    }

    items.forEach(item => row.append(createCard(item, type)));
  }

  function setHero(item) {
    if (!item) return;

    const backdrop = API.tmdb.image(item.backdrop_path, "original");

    if (backdrop) {
      $("#hero-backdrop").style.backgroundImage = `
        linear-gradient(90deg,#08090b 0%,rgba(8,9,11,.75) 40%,rgba(8,9,11,.2)),
        linear-gradient(0deg,#08090b 0%,transparent 45%),
        url("${backdrop}")
      `;
    }

    const title = document.createElement("span");
    title.textContent = titleOf(item);

    const subtitle = document.createElement("em");
    subtitle.textContent = "The story starts here.";

    $("#hero-title").replaceChildren(
      title,
      document.createElement("br"),
      subtitle
    );

    $("#hero-copy").textContent = item.overview || "";
    $("#hero-meta").textContent =
      `${yearOf(item)} · ★ ${scoreOf(item)} / 10 · FEATURED`;

    $("#hero-explore").onclick = () => {
      window.location.href = detailURL(item, "MOVIE");
    };
  }

  async function loadCatalogue() {
    const jobs = [
      ["trending-movies", API.tmdb.trendingMovies(), "MOVIE"],
      ["popular-series", API.tmdb.popularTV(), "SERIES"],
      ["top-movies", API.tmdb.topMovies(), "MOVIE"]
    ];

    await Promise.all(jobs.map(async ([id, promise, type]) => {
      try {
        const data = await promise;
        const items = data.results || [];
        renderRow(id, items, type);

        if (id === "trending-movies" && items[0]) {
          setHero(items[0]);
        }
      } catch (error) {
        console.error(error);
        const row = document.getElementById(id);
        if (row) row.textContent = "Catalogue temporarily unavailable.";
      }
    }));

    try {
      const response = await API.animeTrending();

      const anime =
        response?.data?.Page?.media ||
        response?.Page?.media ||
        [];

      renderRow("trending-anime", anime, "ANIME");

    } catch (error) {
      console.error("NOIR: Anime Spotlight failed to load:", error);

      const row = $("#trending-anime");

      if (row) {
        row.textContent = "Anime catalogue temporarily unavailable.";
      }
    }
  }

  function openSearch() {
    $("#search-overlay").classList.add("open");
    $("#search-overlay").setAttribute("aria-hidden", "false");
    setTimeout(() => $("#search-input").focus(), 100);
  }

  function closeSearch() {
    $("#search-overlay").classList.remove("open");
    $("#search-overlay").setAttribute("aria-hidden", "true");
  }

  async function search(query) {
    const results = $("#search-results");
    results.replaceChildren();

    if (query.length < 2) {
      $("#search-hint").textContent = "SEARCH THE NOIR COLLECTION";
      return;
    }

    $("#search-hint").textContent = "SEARCHING...";

    const [movies, anime] = await Promise.allSettled([
      API.tmdb.search(query),
      API.animeSearch(query)
    ]);

    const entries = [];

    if (movies.status === "fulfilled") {
      (movies.value.results || [])
        .filter(item => ["movie", "tv"].includes(item.media_type))
        .slice(0, 12)
        .forEach(item => entries.push({
          item,
          type: item.media_type === "tv" ? "SERIES" : "MOVIE"
        }));
    }

    if (anime.status === "fulfilled") {
      (anime.value.Page?.media || []).slice(0, 8)
        .forEach(item => entries.push({ item, type: "ANIME" }));
    }

    $("#search-hint").textContent =
      entries.length ? `${entries.length} RESULTS` : "NO RESULTS FOUND";

    entries.forEach(({ item, type }) => {
      const button = document.createElement("button");
      button.className = "search-result";

      const img = document.createElement("img");
      img.src = posterOf(item);
      img.alt = "";
      img.onerror = () => { img.src = fallbackPoster; };

      const text = document.createElement("span");
      const strong = document.createElement("strong");
      strong.textContent = titleOf(item);

      const small = document.createElement("small");
      small.textContent = `${type} · ${yearOf(item)}`;

      text.append(strong, small);
      button.append(img, text);

      button.addEventListener("click", () => {
        window.location.href = detailURL(item, type);
      });

      results.append(button);
    });
  }

  $("#search-open")?.addEventListener("click", openSearch);
  $("#search-close")?.addEventListener("click", closeSearch);

  $("#search-overlay")?.addEventListener("click", event => {
    if (event.target === $("#search-overlay")) closeSearch();
  });

  $("#search-input")?.addEventListener("input", event => {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(
      () => search(event.target.value.trim()),
      350
    );
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeSearch();

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openSearch();
    }
  });

  $("#hero-info")?.addEventListener("click", () => {
    window.location.href = "#movies";
  });

  $("#year").textContent = new Date().getFullYear();

  loadCatalogue();
})();
