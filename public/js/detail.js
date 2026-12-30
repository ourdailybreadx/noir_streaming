
(() => {
  "use strict";

  const API = window.NOIR_API;
  const params = new URLSearchParams(location.search);
  const id = Number(params.get("id"));
  const path = location.pathname.toLowerCase();

  const TYPE = path.includes("anime-detail")
    ? "anime"
    : path.includes("series-detail")
      ? "tv"
      : "movie";

  const root = document.querySelector("#detail-root");

  if (!root) return;

  if (!API || !Number.isSafeInteger(id) || id <= 0) {
    root.textContent = "Unable to load this title.";
    return;
  }

  let currentItem;
  let selectedSeason;
  let selectedEpisode;
  let seasonData = null;
  let requestNumber = 0;

  const $ = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const tmdbImage = (path, size = "w500") =>
    path ? API.tmdb.image(path, size) : "";

  const animeImage = (path) => path || "";

  function image(src, className, alt) {
    const img = $("img", className);
    img.src = src || "";
    img.alt = alt || "";
    img.loading = "lazy";
    img.onerror = () => {
      img.style.visibility = "hidden";
    };
    return img;
  }

  function heading(text, className = "noir-section-title") {
    return $("h2", className, text);
  }

  function button(text, className, callback) {
    const btn = $("button", className, text);
    btn.type = "button";
    btn.addEventListener("click", callback);
    return btn;
  }

  function formatRuntime(minutes) {
    if (!minutes) return "";
    const hours = Math.floor(minutes / 60);
    const remaining = minutes % 60;
    return hours ? `${hours}h ${remaining}m` : `${remaining}m`;
  }

  function play(type, season, episode) {
    const url = new URL("/watch.html", location.origin);
    url.searchParams.set("type", type);
    url.searchParams.set("id", id);

    if (season !== undefined && season !== null) {
      url.searchParams.set("season", season);
    }

    if (episode !== undefined && episode !== null) {
      url.searchParams.set("episode", episode);
    }

    location.href = url.toString();
  }

  function renderLoading() {
    root.replaceChildren(
      $("div", "noir-detail-loading", "Loading your title...")
    );
  }

  function renderError(message) {
    root.replaceChildren(
      $("div", "noir-detail-error", message)
    );
  }

  function createHero(item) {
    const isAnime = TYPE === "anime";

    const title = isAnime
      ? item.title?.english || item.title?.romaji || "Untitled"
      : item.title || item.name || "Untitled";

    const overview = isAnime
      ? item.description || ""
      : item.overview || "";

    const backdrop = isAnime
      ? item.bannerImage || item.coverImage?.extraLarge
      : tmdbImage(item.backdrop_path, "original");

    const poster = isAnime
      ? animeImage(item.coverImage?.extraLarge || item.coverImage?.large)
      : tmdbImage(item.poster_path, "w500");

    const hero = $("section", "noir-detail-hero");

    if (backdrop) {
      hero.style.setProperty("--detail-backdrop", `url("${backdrop}")`);
      hero.classList.add("has-backdrop");
    }

    const inner = $("div", "noir-detail-hero-inner");

    const posterWrap = $("div", "noir-detail-poster-wrap");
    posterWrap.append(image(poster, "noir-detail-poster", title));

    const information = $("div", "noir-detail-information");

    const eyebrow = $("div", "noir-detail-eyebrow");
    eyebrow.append(
      $("span", "noir-detail-type",
        TYPE === "movie" ? "FILM" : TYPE === "tv" ? "SERIES" : "ANIME"
      ),
      $("span", "noir-detail-dot", "•"),
      $("span", "noir-detail-year",
        isAnime
          ? String(item.seasonYear || item.startDate?.year || "Anime")
          : String((item.release_date || item.first_air_date || "").slice(0, 4) || "Unknown year")
      )
    );

    const titleNode = $("h1", "noir-detail-title", title);

    const subtitle = $("p", "noir-detail-subtitle", overview);
    subtitle.textContent = overview || "Discover this title on NOIR.";

    const facts = $("div", "noir-detail-facts");

    const rating = isAnime
      ? item.averageScore
        ? (item.averageScore / 10).toFixed(1)
        : null
      : item.vote_average
        ? Number(item.vote_average).toFixed(1)
        : null;

    if (rating) {
      const ratingNode = $("span", "noir-detail-rating");
      ratingNode.append(
        $("span", "noir-rating-star", "★"),
        document.createTextNode(` ${rating}/10`)
      );
      facts.append(ratingNode);
    }

    if (isAnime) {
      if (item.format) facts.append($("span", "", item.format));
      if (item.episodes) facts.append($("span", "", `${item.episodes} episodes`));
      if (item.status) facts.append($("span", "", item.status));
      if (item.seasonYear) facts.append($("span", "", String(item.seasonYear)));
    } else {
      if (TYPE === "movie" && item.runtime) {
        facts.append($("span", "", formatRuntime(item.runtime)));
      }

      if (TYPE === "tv" && item.number_of_seasons) {
        facts.append($("span", "", `${item.number_of_seasons} seasons`));
      }

      if (TYPE === "tv" && item.number_of_episodes) {
        facts.append($("span", "", `${item.number_of_episodes} episodes`));
      }

      if (item.status) facts.append($("span", "", item.status));
    }

    const genres = $("div", "noir-detail-genres");
    (item.genres || []).forEach((genre) => {
      genres.append($("span", "noir-genre", genre.name || genre));
    });

    const actions = $("div", "noir-detail-actions");

    const primary = button(
      TYPE === "movie" ? "▶  Watch now" : "▶  Watch",
      "noir-primary-button",
      () => {
        if (TYPE === "movie") {
          play("movie");
        } else if (TYPE === "tv") {
          const first = (item.seasons || []).find(
            season => season.season_number > 0 && season.episode_count > 0
          );
          if (first) {
            selectedSeason = first.season_number;
            loadSeason(first.season_number, true);
            document.querySelector("#noir-episodes")?.scrollIntoView({
              behavior: "smooth"
            });
          } else {
            document.querySelector("#noir-episodes")?.scrollIntoView({
              behavior: "smooth"
            });
          }
        } else {
          play("anime", null, 1);
        }
      }
    );

    actions.append(primary);

    information.append(
      eyebrow,
      titleNode,
      facts,
      subtitle,
      genres,
      actions
    );

    inner.append(posterWrap, information);
    hero.append(inner);

    return hero;
  }

  function renderMovie(item) {
    root.replaceChildren(createHero(item));

    if (item.credits?.cast) renderCast(item.credits.cast);
    if (item.recommendations?.results?.length) {
      renderRecommendations(item.recommendations.results);
    } else if (item.similar?.results?.length) {
      renderRecommendations(item.similar.results);
    }

    renderAdditionalInfo(item);
  }

  function renderSeries(item) {
    root.replaceChildren(createHero(item));

    renderEpisodesSection(item);

    if (item.credits?.cast) renderCast(item.credits.cast);

    if (item.recommendations?.results?.length) {
      renderRecommendations(item.recommendations.results);
    } else if (item.similar?.results?.length) {
      renderRecommendations(item.similar.results);
    }

    renderAdditionalInfo(item);
  }

  function renderAnime(item) {
    root.replaceChildren(createHero(item));

    renderAnimeEpisodes(item);

    if (item.relations?.edges?.length) {
      renderAnimeRelations(item.relations.edges);
    }

    renderAdditionalInfo(item);
  }

  function renderEpisodesSection(item) {
    const section = $("section", "noir-episodes-section");
    section.id = "noir-episodes";

    const top = $("div", "noir-section-header");

    const titleBlock = $("div", "noir-section-heading-block");
    titleBlock.append(
      heading("Episodes"),
      $("p", "noir-section-description", "Choose a season and continue watching.")
    );

    const seasonSelect = $("select", "noir-season-select");
    seasonSelect.id = "noir-season-select";

    const seasons = (item.seasons || []).filter(
      season => season.season_number >= 0 && season.episode_count > 0
    );

    seasons.forEach((season) => {
      const option = $("option", "", season.name || `Season ${season.season_number}`);
      option.value = season.season_number;
      seasonSelect.append(option);
    });

    const firstSeason = seasons.find(season => season.season_number > 0) || seasons[0];

    if (!firstSeason) {
      section.append(heading("No episodes available"));
      root.append(section);
      return;
    }

    selectedSeason = firstSeason.season_number;
    seasonSelect.value = String(selectedSeason);

    top.append(titleBlock, seasonSelect);

    const list = $("div", "noir-episode-grid");
    list.id = "noir-episode-grid";

    seasonSelect.addEventListener("change", () => {
      selectedSeason = Number(seasonSelect.value);
      loadSeason(selectedSeason, false);
    });

    section.append(top, list);
    root.append(section);

    loadSeason(selectedSeason, false);
  }

  async function loadSeason(seasonNumber, autoplay) {
    const list = document.querySelector("#noir-episode-grid");
    if (!list) return;

    const currentRequest = ++requestNumber;

    list.replaceChildren(
      $("p", "noir-loading-inline", "Loading episodes...")
    );

    try {
      const data = await API.tmdb.season(id, seasonNumber);

      if (currentRequest !== requestNumber) return;

      seasonData = data;
      const episodes = data.episodes || [];

      list.replaceChildren();

      if (!episodes.length) {
        list.append($("p", "noir-empty-state", "No episodes available."));
        return;
      }

      episodes.forEach((episode) => {
        const card = button("", "noir-episode-card", () => {
          selectedEpisode = episode.episode_number;
          play("tv", seasonNumber, episode.episode_number);
        });

        const still = image(
          tmdbImage(episode.still_path, "w500"),
          "noir-episode-still",
          episode.name || "Episode"
        );

        const playIcon = $("span", "noir-episode-play", "▶");
        const info = $("div", "noir-episode-info");

        info.append(
          $("span", "noir-episode-number", `EPISODE ${episode.episode_number}`),
          $("h3", "noir-episode-name", episode.name || "Untitled"),
          $("p", "noir-episode-overview",
            episode.overview || "No description available.")
        );

        card.append(still, playIcon, info);
        list.append(card);
      });

      if (autoplay && episodes.length) {
        const first = episodes[0];
        play("tv", seasonNumber, first.episode_number);
      }

    } catch (error) {
      if (currentRequest !== requestNumber) return;
      console.error("NOIR episode loading error:", error);
      list.replaceChildren(
        $("p", "noir-empty-state", "Unable to load episodes.")
      );
    }
  }

  function renderAnimeEpisodes(item) {
    const count = Number(item.episodes || 0);

    const section = $("section", "noir-episodes-section");
    section.id = "noir-episodes";

    const top = $("div", "noir-section-header");

    const titleBlock = $("div", "noir-section-heading-block");
    titleBlock.append(
      heading("Episodes"),
      $("p", "noir-section-description",
        `${count ? count + " episodes" : "Episode information unavailable"} · Select an episode to watch.`)
    );

    top.append(titleBlock);

    const grid = $("div", "noir-anime-episode-grid");

    if (count > 0 && count <= 500) {
      for (let number = 1; number <= count; number++) {
        const card = button(
          "",
          "noir-anime-episode-card",
          () => play("anime", null, number)
        );

        card.append(
          $("span", "noir-anime-episode-number",
            String(number).padStart(2, "0")),
          $("span", "noir-anime-episode-label", `Episode ${number}`),
          $("span", "noir-anime-episode-icon", "▶")
        );

        grid.append(card);
      }
    } else {
      grid.append(
        $("p", "noir-empty-state", "Episode list unavailable.")
      );
    }

    section.append(top, grid);
    root.append(section);
  }

  function renderCast(cast) {
    if (!Array.isArray(cast) || !cast.length) return;

    const section = $("section", "noir-content-section");
    section.append(heading("Cast & crew"));

    const grid = $("div", "noir-cast-grid");

    cast.slice(0, 12).forEach((person) => {
      const card = $("article", "noir-cast-card");

      card.append(
        image(
          tmdbImage(person.profile_path, "w185"),
          "noir-cast-photo",
          person.name
        ),
        $("h3", "noir-cast-name", person.name || "Unknown"),
        $("p", "noir-cast-role", person.character || person.known_for_department || "")
      );

      grid.append(card);
    });

    section.append(grid);
    root.append(section);
  }

  function renderRecommendations(items) {
    if (!Array.isArray(items) || !items.length) return;

    const section = $("section", "noir-content-section");
    section.append(heading("You might also like"));

    const grid = $("div", "noir-recommendation-grid");

    items.slice(0, 12).forEach((item) => {
      const mediaType = item.media_type ||
        (TYPE === "tv" ? "tv" : "movie");

      const card = button(
        "",
        "noir-recommendation-card",
        () => {
          const target = mediaType === "tv"
            ? "/series-detail.html"
            : "/movie.html";

          const url = new URL(target, location.origin);
          url.searchParams.set("id", item.id);
          location.href = url.toString();
        }
      );

      card.append(
        image(
          tmdbImage(item.poster_path, "w342"),
          "noir-recommendation-poster",
          item.title || item.name
        ),
        $("h3", "noir-recommendation-name", item.title || item.name || "Untitled"),
        $("span", "noir-recommendation-rating",
          item.vote_average ? `★ ${Number(item.vote_average).toFixed(1)}` : "")
      );

      grid.append(card);
    });

    section.append(grid);
    root.append(section);
  }

  function renderAnimeRelations(edges) {
    const related = edges
      .filter(edge => edge.node && edge.node.id !== id)
      .slice(0, 8);

    if (!related.length) return;

    const section = $("section", "noir-content-section");
    section.append(heading("Related anime"));

    const grid = $("div", "noir-recommendation-grid");

    related.forEach(({ node }) => {
      const card = button("", "noir-recommendation-card", () => {
        const url = new URL("/anime-detail.html", location.origin);
        url.searchParams.set("id", node.id);
        location.href = url.toString();
      });

      card.append(
        image(
          animeImage(node.coverImage?.large),
          "noir-recommendation-poster",
          node.title?.english || node.title?.romaji
        ),
        $("h3", "noir-recommendation-name",
          node.title?.english || node.title?.romaji || "Anime")
      );

      grid.append(card);
    });

    section.append(grid);
    root.append(section);
  }

  function renderAdditionalInfo(item) {
    const entries = [];

    if (TYPE !== "anime") {
      if (item.original_title && item.original_title !== item.title) {
        entries.push(["Original title", item.original_title]);
      }

      if (item.production_countries?.length) {
        entries.push([
          "Country",
          item.production_countries.map(country => country.name).join(", ")
        ]);
      }

      if (item.spoken_languages?.length) {
        entries.push([
          "Language",
          item.spoken_languages.map(language => language.english_name).join(", ")
        ]);
      }

      if (item.status) entries.push(["Status", item.status]);
      if (item.tagline) entries.push(["Tagline", item.tagline]);
    } else {
      if (item.studios?.nodes?.length) {
        entries.push([
          "Studio",
          item.studios.nodes.map(studio => studio.name).join(", ")
        ]);
      }

      if (item.source) entries.push(["Source", item.source]);
      if (item.format) entries.push(["Format", item.format]);
      if (item.status) entries.push(["Status", item.status]);
    }

    if (!entries.length) return;

    const section = $("section", "noir-content-section noir-additional-info");
    section.append(heading("More information"));

    const grid = $("div", "noir-additional-grid");

    entries.forEach(([label, value]) => {
      const entry = $("div", "noir-additional-entry");
      entry.append(
        $("span", "noir-additional-label", label),
        $("span", "noir-additional-value", value)
      );
      grid.append(entry);
    });

    section.append(grid);
    root.append(section);
  }

  async function init() {
    renderLoading();

    try {
      if (TYPE === "movie") {
        currentItem = await API.tmdb.movie(id);
        renderMovie(currentItem);
      } else if (TYPE === "tv") {
        currentItem = await API.tmdb.tv(id);
        renderSeries(currentItem);
      } else {
      const response = await API.animeDetail(id);

      // AniList returns the Media object inside its GraphQL response.
      currentItem =
        response?.data?.Media ||
        response?.Media ||
        response?.data ||
        response;

      if (!currentItem || !currentItem.id) {
        throw new Error("Invalid AniList anime response");
      }

      renderAnime(currentItem);
    }
    } catch (error) {
      console.error("NOIR detail page error:", error);
      renderError("This title could not be loaded. Please try again.");
    }
  }

  init();
})();
