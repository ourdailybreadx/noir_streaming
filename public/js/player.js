
(() => {
  "use strict";

  const EMBED = "https://embed.vidrift.net";
  const API = window.NOIR_API || null;

  const params = new URLSearchParams(window.location.search);

  const type = (params.get("type") || "").toLowerCase();
  const id = Number(params.get("id"));

  let seasonNumber = Number(params.get("season") || 1);
  let episodeNumber = Number(params.get("episode") || 1);

  const root = document.querySelector("#player-root");

  if (!root) {
    console.error("NOIR: #player-root not found.");
    return;
  }

  const el = (tag, className, text) => {
    const node = document.createElement(tag);

    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;

    return node;
  };

  function showError(message) {
    root.replaceChildren(
      el("p", "player-error", message)
    );
  }

  // Validate playback parameters independently of the API.
  if (
    !["movie", "tv", "anime"].includes(type) ||
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    console.error("NOIR: Invalid playback parameters:", {
      type,
      id,
      url: window.location.href
    });

    showError("Invalid playback request. Please return to the title page.");
    return;
  }

  if (
    type === "tv" &&
    (
      !Number.isSafeInteger(seasonNumber) ||
      seasonNumber < 0 ||
      !Number.isSafeInteger(episodeNumber) ||
      episodeNumber < 1
    )
  ) {
    showError("Invalid season or episode.");
    return;
  }

  if (
    type === "anime" &&
    (
      !Number.isSafeInteger(episodeNumber) ||
      episodeNumber < 1
    )
  ) {
    showError("Invalid anime episode.");
    return;
  }

  // Player interface
  const player = el("div", "player-screen");
  const iframe = document.createElement("iframe");

  iframe.title = "NOIR Video Player";
  iframe.allow = "autoplay; fullscreen; encrypted-media; picture-in-picture";
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = "strict-origin-when-cross-origin";
  iframe.loading = "eager";

  player.append(iframe);

  const controls = el("section", "player-controls");
  controls.id = "player-controls";

  root.replaceChildren(player, controls);

  // Episode information
  const seasonCache = new Map();

  let seasons = [];
  let episodes = [];
  let animeEpisodeCount = 0;
  let changingSeason = false;

  // Safe local storage helpers
  function saveProgress(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch (err) {
      console.warn("NOIR: Could not save playback progress.", err);
    }
  }

  function getProgress(key) {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  }

  function clearProgress(key) {
    try {
      localStorage.removeItem(key);
    } catch (err) {
      console.warn("NOIR: Could not clear playback progress.", err);
    }
  }

  function progressKey() {
    return [
      "pos",
      id,
      type === "tv" ? seasonNumber : "",
      type === "movie" ? "" : episodeNumber
    ].join(":");
  }

  // Keep the browser URL synchronized with playback.
  function updateURL() {
    const url = new URL(window.location.href);

    url.searchParams.set("type", type);
    url.searchParams.set("id", String(id));

    if (type === "tv") {
      url.searchParams.set("season", String(seasonNumber));
      url.searchParams.set("episode", String(episodeNumber));
    }

    if (type === "anime") {
      url.searchParams.delete("season");
      url.searchParams.set("episode", String(episodeNumber));
    }

    if (type === "movie") {
      url.searchParams.delete("season");
      url.searchParams.delete("episode");
    }

    window.history.replaceState({}, "", url.toString());
  }

  // Build the actual VidRift embed URL.
  function loadEmbed() {
    let embedURL;

    if (type === "movie") {
      embedURL = `${EMBED}/embed/movie/${id}`;
    } else if (type === "tv") {
      embedURL = `${EMBED}/embed/tv/${id}/${seasonNumber}/${episodeNumber}`;
    } else {
      embedURL = `${EMBED}/embed/anilist/${id}/${episodeNumber}`;
    }

    updateURL();

    iframe.src = embedURL;

    renderControls();
  }

  // Restore playback progress when supported by the provider.
  iframe.addEventListener("load", () => {
    const saved = getProgress(progressKey());

    if (saved > 0) {
      try {
        iframe.contentWindow.postMessage(
          {
            type: "vidrift:resume",
            currentTime: saved
          },
          EMBED
        );
      } catch (err) {
        console.warn("NOIR: Could not restore playback progress.", err);
      }
    }
  });

  // Listen only to messages from VidRift.
  window.addEventListener("message", (event) => {
    if (
      event.origin !== EMBED ||
      !event.data ||
      typeof event.data !== "object"
    ) {
      return;
    }

    const data = event.data;

    if (
      data.type === "vidrift:progress" &&
      Number.isFinite(Number(data.currentTime))
    ) {
      saveProgress(progressKey(), Number(data.currentTime));
    }

    if (data.type === "vidrift:ended") {
      clearProgress(progressKey());
    }
  });

  // Render episode and season controls.
  function renderControls() {
    controls.replaceChildren();

    controls.append(
      el(
        "h2",
        "player-controls-heading",
        type === "movie" ? "Now watching" : "Episodes"
      )
    );

    if (type === "movie") {
      controls.append(
        el("p", "player-controls-description", "Enjoy your movie.")
      );
      return;
    }

    if (type === "tv" && !seasons.length) {
      controls.append(
        el(
          "p",
          "player-controls-description",
          "Episode navigation is currently unavailable."
        )
      );
      return;
    }

    if (type === "anime" && animeEpisodeCount < 1) {
      controls.append(
        el(
          "p",
          "player-controls-description",
          "Episode navigation information is unavailable."
        )
      );
      return;
    }

    const selectors = el("div", "episode-selectors");

    // TV season selector
    if (type === "tv") {
      const seasonGroup = el("label", "player-select-group");

      seasonGroup.append(
        el("span", "", "Season")
      );

      const seasonSelect = el("select", "player-select");
      seasonSelect.id = "player-season-select";

      seasons.forEach((season) => {
        const option = el(
          "option",
          "",
          season.name || `Season ${season.season_number}`
        );

        option.value = String(season.season_number);
        option.selected = season.season_number === seasonNumber;

        seasonSelect.append(option);
      });

      seasonSelect.addEventListener("change", async () => {
        const selectedSeason = Number(seasonSelect.value);

        if (Number.isSafeInteger(selectedSeason)) {
          await loadSeason(selectedSeason, true);
        }
      });

      seasonGroup.append(seasonSelect);
      selectors.append(seasonGroup);
    }

    // Episode selector
    const episodeGroup = el("label", "player-select-group");

    episodeGroup.append(
      el("span", "", "Episode")
    );

    const episodeSelect = el("select", "player-select");
    episodeSelect.id = "player-episode-select";

    if (type === "tv") {
      episodes.forEach((episode) => {
        const option = el(
          "option",
          "",
          `Episode ${episode.episode_number} · ${episode.name || "Untitled"}`
        );

        option.value = String(episode.episode_number);
        option.selected = episode.episode_number === episodeNumber;

        episodeSelect.append(option);
      });
    } else {
      for (let number = 1; number <= animeEpisodeCount; number++) {
        const option = el("option", "", `Episode ${number}`);

        option.value = String(number);
        option.selected = number === episodeNumber;

        episodeSelect.append(option);
      }
    }

    episodeSelect.addEventListener("change", () => {
      const selected = Number(episodeSelect.value);

      if (!Number.isSafeInteger(selected) || selected < 1) {
        return;
      }

      episodeNumber = selected;
      loadEmbed();
    });

    episodeGroup.append(episodeSelect);
    selectors.append(episodeGroup);

    controls.append(selectors);

    // Previous and next buttons
    const navigation = el("div", "episode-navigation");

    const previous = el("button", "episode-nav-button", "← Previous");
    const next = el("button", "episode-nav-button", "Next →");

    previous.type = "button";
    next.type = "button";

    previous.addEventListener("click", () => moveEpisode(-1));
    next.addEventListener("click", () => moveEpisode(1));

    navigation.append(previous, next);
    controls.append(navigation);

    updateNavigation();
  }

  function updateNavigation() {
    const buttons = controls.querySelectorAll(".episode-nav-button");

    if (buttons.length !== 2) return;

    const [previous, next] = buttons;

    if (type === "anime") {
      previous.disabled = episodeNumber <= 1;
      next.disabled = episodeNumber >= animeEpisodeCount;
      return;
    }

    if (type === "tv") {
      const index = episodes.findIndex(
        episode => episode.episode_number === episodeNumber
      );

      const seasonIndex = seasons.findIndex(
        season => season.season_number === seasonNumber
      );

      const previousSeason = seasons
        .slice(0, Math.max(0, seasonIndex))
        .some(season => season.episode_count > 0);

      const nextSeason = seasons
        .slice(seasonIndex + 1)
        .some(season => season.episode_count > 0);

      previous.disabled = index <= 0 && !previousSeason;

      next.disabled =
        (index < 0 || index === episodes.length - 1) && !nextSeason;
    }
  }

  // Load a TV season from TMDB.
  async function loadSeason(number, autoplayFirst = false) {
    if (changingSeason || !API?.tmdb?.season) {
      return false;
    }

    changingSeason = true;

    const oldSeason = seasonNumber;
    seasonNumber = number;

    controls.replaceChildren(
      el("h2", "player-controls-heading", "Loading episodes...")
    );

    try {
      let data = seasonCache.get(number);

      if (!data) {
        data = await API.tmdb.season(id, number);
        seasonCache.set(number, data);
      }

      const loadedEpisodes = (data.episodes || []).filter(
        episode =>
          Number.isSafeInteger(Number(episode.episode_number)) &&
          episode.episode_number > 0
      );

      if (!loadedEpisodes.length) {
        seasonNumber = oldSeason;
        renderControls();
        controls.append(
          el("p", "player-controls-description", "No episodes found.")
        );
        return false;
      }

      episodes = loadedEpisodes;

      if (autoplayFirst) {
        episodeNumber = Number(episodes[0].episode_number);
      } else if (
        !episodes.some(
          episode => Number(episode.episode_number) === episodeNumber
        )
      ) {
        episodeNumber = Number(episodes[0].episode_number);
      }

      renderControls();

      if (autoplayFirst) {
        loadEmbed();
      } else {
        updateURL();
      }

      return true;

    } catch (err) {
      console.error("NOIR: Season loading failed.", err);

      seasonNumber = oldSeason;

      renderControls();

      controls.append(
        el(
          "p",
          "player-controls-description",
          "Unable to load episodes. Playback may still be available."
        )
      );

      return false;

    } finally {
      changingSeason = false;
    }
  }

  // Previous / next episode navigation.
  async function moveEpisode(direction) {
    if (type === "anime") {
      const target = episodeNumber + direction;

      if (target < 1 || target > animeEpisodeCount) return;

      episodeNumber = target;
      loadEmbed();
      return;
    }

    if (type !== "tv" || changingSeason) return;

    const index = episodes.findIndex(
      episode => Number(episode.episode_number) === episodeNumber
    );

    const targetIndex = index + direction;

    if (targetIndex >= 0 && targetIndex < episodes.length) {
      episodeNumber = Number(episodes[targetIndex].episode_number);
      loadEmbed();
      return;
    }

    const seasonIndex = seasons.findIndex(
      season => season.season_number === seasonNumber
    );

    const candidates = direction > 0
      ? seasons.slice(seasonIndex + 1)
      : seasons.slice(0, seasonIndex).reverse();

    const targetSeason = candidates.find(
      season => season.episode_count > 0
    );

    if (!targetSeason) return;

    const loaded = await loadSeason(
      targetSeason.season_number,
      false
    );

    if (!loaded || !episodes.length) return;

    episodeNumber = direction > 0
      ? Number(episodes[0].episode_number)
      : Number(episodes[episodes.length - 1].episode_number);

    loadEmbed();
  }

  // Initial setup.
  async function init() {
    // Movies need no metadata API.
    if (type === "movie") {
      loadEmbed();
      return;
    }

    // TV and anime can still play if their metadata API is unavailable.
    if (!API) {
      console.warn("NOIR: API unavailable. Loading embed without episode controls.");

      loadEmbed();

      controls.append(
        el(
          "p",
          "player-controls-description",
          "Episode navigation unavailable. You can still watch using the player."
        )
      );

      return;
    }

    controls.replaceChildren(
      el(
        "p",
        "player-controls-description",
        "Loading episode information..."
      )
    );

    try {
      if (type === "tv") {
        if (!API.tmdb?.tv || !API.tmdb?.season) {
          throw new Error("TMDB TV API functions are unavailable.");
        }

        const show = await API.tmdb.tv(id);

        seasons = (show.seasons || []).filter(
          season =>
            season.season_number >= 0 &&
            season.episode_count > 0
        );

        if (!seasons.length) {
          loadEmbed();
          controls.append(
            el(
              "p",
              "player-controls-description",
              "No season information is available."
            )
          );
          return;
        }

        if (
          !seasons.some(
            season => season.season_number === seasonNumber
          )
        ) {
          seasonNumber = seasons[0].season_number;
        }

        const loaded = await loadSeason(seasonNumber, false);

        if (loaded) {
          loadEmbed();
        } else {
          loadEmbed();
        }

        return;
      }

      if (type === "anime") {
        if (typeof API.animeDetail !== "function") {
          throw new Error("AniList API function is unavailable.");
        }

        const response = await API.animeDetail(id);

        // AniList wraps the anime inside data.Media.
        const anime =
          response?.data?.Media ||
          response?.Media ||
          response?.data ||
          response;

        animeEpisodeCount = Number(anime?.episodes ?? 0);
        if (
          !Number.isSafeInteger(animeEpisodeCount) ||
          animeEpisodeCount < 1
        ) {
          loadEmbed();

          controls.append(
            el(
              "p",
              "player-controls-description",
              "Episode information unavailable. Use the video player."
            )
          );

          return;
        }

        episodeNumber = Math.min(
          Math.max(1, episodeNumber),
          animeEpisodeCount
        );

        loadEmbed();
      }

    } catch (err) {
      console.error("NOIR: Player initialization failed.", err);

      // Do not block playback just because metadata failed.
      loadEmbed();

      controls.append(
        el(
          "p",
          "player-controls-description",
          "Episode navigation could not be loaded. You can still use the video player."
        )
      );
    }
  }

  init();
})();
