(function () {
  "use strict";

  const data = window.SUIYU_DATA;
  if (!data) return;

  const DIMS = data.dimensions;
  const CITIES = data.cities;
  const ATLAS_CONTINENTS = ["中国", "亚洲", "欧洲", "北美洲", "南美洲", "非洲", "大洋洲"];
  const ATLAS_FILTERS = [
    { key: "all", label: "全部" },
    { key: "china", label: "中国" },
    { key: "asia", label: "亚洲" },
    { key: "europe", label: "欧洲" },
    { key: "north-america", label: "北美洲" },
    { key: "south-america", label: "南美洲" },
    { key: "africa", label: "非洲" },
    { key: "oceania", label: "大洋洲" }
  ];

  // data.js is the single city table: every ranking, atlas, detail and roll
  // reads the same city records.
  const ATLAS_LIST = CITIES.slice().sort(function (a, b) {
    const ai = ATLAS_CONTINENTS.indexOf(a.continent);
    const bi = ATLAS_CONTINENTS.indexOf(b.continent);
    return ai - bi || CITIES.indexOf(a) - CITIES.indexOf(b);
  });
  const ATLAS_NUMBER = new Map(ATLAS_LIST.map(function (city, index) { return [city.id, index + 1]; }));
  const BY_ID = new Map(CITIES.map(function (city) { return [city.id, city]; }));
  // The roll pool is the unique key of every atlas entry (all destinations),
  // ordered by the atlas list. Keep IDs as the pool so the last result can be
  // excluded unambiguously.
  const ROLL_IDS = ATLAS_LIST.map(function (city) { return city.id; });
  const SHORT_COUNTRY = {
    "印度尼西亚": "印尼",
    "澳大利亚": "澳洲"
  };
  const SCOPE_LABEL = { china: "中国", asia: "亚洲", world: "全球" };

  const $ = function (selector, root) { return (root || document).querySelector(selector); };
  const $$ = function (selector, root) { return Array.from((root || document).querySelectorAll(selector)); };
  const pad = function (number) { return String(number).padStart(2, "0"); };
  const scoreText = function (number) { return Number(number).toFixed(1); };
  const esc = function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  };
  const reduceMotion = function () {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  };
  const averageScore = function (city) {
    if (!city.scores) return null;
    const total = DIMS.reduce(function (sum, dim) { return sum + city.scores[dim.key]; }, 0);
    return total / DIMS.length;
  };
  const inScope = function (city, scope) {
    if (scope === "china") return city.group === "china";
    if (scope === "asia") return city.group === "china" || city.group === "asia";
    return true;
  };
  const atlasNumber = function (city) {
    return pad(ATLAS_NUMBER.get(city.id) || 0);
  };
  const formatCoords = function (lat, lng) {
    return Math.abs(lat).toFixed(2) + "° " + (lat >= 0 ? "N" : "S") + " · " +
      Math.abs(lng).toFixed(2) + "° " + (lng >= 0 ? "E" : "W");
  };
  const icon = function (name, className) {
    return '<svg class="icon ' + (className || "") + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  };

  const state = {
    slide: 0,
    slideTimer: null,
    scope: "china",
    rankToken: 0,
    rolling: false,
    lastCity: null,
    currentCity: null,
    returnFocus: null,
    atlasFilter: "all",
    atlasQuery: "",
    atlasScrollTop: 0,
    returnToAtlas: false,
    saved: loadSaved(),
    rollTriggerToken: 0,
    cityCloseTimer: null
  };

  function loadSaved() {
    try {
      const raw = window.localStorage.getItem("suiyu-saved");
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch (error) {
      return new Set();
    }
  }

  function persistSaved() {
    try {
      window.localStorage.setItem("suiyu-saved", JSON.stringify(Array.from(state.saved)));
    } catch (error) {
      /* localStorage is unavailable in file previews on some browsers. */
    }
  }

  /* ── Hero carousel ─────────────────────────────────────── */

  function heroSlidesData() {
    return data.carousel.map(function (id, index) {
      return { city: BY_ID.get(id), index: index };
    }).filter(function (item) { return Boolean(item.city); });
  }

  function renderHero() {
    const slides = heroSlidesData();
    const heroSlides = $("#heroSlides");
    const pager = $("#heroPager");
    const indexBar = $("#heroIndex");

    heroSlides.innerHTML = slides.map(function (item, index) {
      const city = item.city;
      return [
        '<article class="hero-slide ' + (index === 0 ? "is-active" : "") + '" data-slide="' + index + '" aria-hidden="' + (index === 0 ? "false" : "true") + '">',
        '  <div class="hero-media"><img src="' + esc(city.img) + '" alt="' + esc(city.name) + '城市风光" loading="eager" decoding="async"></div>',
        '  <div class="hero-copy wrap">',
        '    <p class="hero-kicker"><span>' + pad(index + 1) + '</span> / ' + pad(slides.length) + ' · ' + esc(city.heroKicker) + '</p>',
        '    <div class="hero-title-wrap"><h2 class="hero-title">' + esc(city.name) + '</h2><span class="hero-en" aria-hidden="true">' + esc(city.en) + '</span></div>',
        '    <p class="hero-tagline">' + esc(city.heroTitle) + '</p>',
        '    <p class="hero-sub">' + esc(city.heroSub) + '</p>',
        '    <div class="hero-actions">',
        '      <button class="btn btn--light" type="button" data-open-city="' + esc(city.id) + '">打开城市手册' + icon("arrow-right", "icon--arrow") + '</button>',
        '      <button class="btn btn--ghost-light" type="button" data-roll-trigger>' + icon("dice") + '摇一个别的</button>',
        '    </div>',
        '  </div>',
        '</article>'
      ].join("");
    }).join("");

    pager.innerHTML = slides.map(function (item, index) {
      return '<button type="button" class="' + (index === 0 ? "is-active" : "") + '" data-slide-to="' + index + '" aria-label="查看第 ' + (index + 1) + ' 张：' + esc(item.city.name) + '">' +
        '<span>' + pad(index + 1) + '</span><i aria-hidden="true"></i></button>';
    }).join("");

    indexBar.innerHTML = slides.map(function (item, index) {
      return '<button type="button" class="' + (index === 0 ? "is-active" : "") + '" data-slide-to="' + index + '" aria-label="查看' + esc(item.city.name) + '">' +
        '<span>' + pad(index + 1) + '</span><strong>' + esc(item.city.name) + '</strong></button>';
    }).join("");
  }

  function showSlide(nextIndex) {
    const slides = $$(".hero-slide");
    const total = slides.length;
    if (!total) return;
    state.slide = (nextIndex + total) % total;
    slides.forEach(function (slide, index) {
      const active = index === state.slide;
      slide.classList.toggle("is-active", active);
      slide.setAttribute("aria-hidden", active ? "false" : "true");
    });
    $$("[data-slide-to]").forEach(function (button) {
      const active = Number(button.dataset.slideTo) === state.slide;
      button.classList.toggle("is-active", active);
      if (button.closest(".hero-pager")) button.setAttribute("aria-current", active ? "true" : "false");
    });
    restartHeroTimer();
  }

  function stopHeroTimer() {
    if (state.slideTimer) {
      window.clearInterval(state.slideTimer);
      state.slideTimer = null;
    }
  }

  function startHeroTimer() {
    stopHeroTimer();
    if (reduceMotion() || document.body.classList.contains("overlay-open")) return;
    if (document.body.classList.contains("menu-open")) return;
    state.slideTimer = window.setInterval(function () {
      showSlide(state.slide + 1);
    }, 7000);
  }

  function restartHeroTimer() {
    startHeroTimer();
  }

  function bindHero() {
    const hero = $("#discover");
    hero.addEventListener("click", function (event) {
      const button = event.target.closest("[data-slide-to]");
      if (!button) return;
      showSlide(Number(button.dataset.slideTo));
    });
    $("#heroPrev").addEventListener("click", function () { showSlide(state.slide - 1); });
    $("#heroNext").addEventListener("click", function () { showSlide(state.slide + 1); });

    hero.addEventListener("mouseenter", stopHeroTimer);
    hero.addEventListener("mouseleave", startHeroTimer);
    hero.addEventListener("focusin", stopHeroTimer);
    hero.addEventListener("focusout", function () {
      window.setTimeout(function () {
        if (!hero.contains(document.activeElement)) startHeroTimer();
      }, 0);
    });

    let touchStartX = 0;
    let touchStartY = 0;
    hero.addEventListener("touchstart", function (event) {
      const touch = event.changedTouches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
    }, { passive: true });
    hero.addEventListener("touchend", function (event) {
      const touch = event.changedTouches[0];
      const dx = touch.clientX - touchStartX;
      const dy = touch.clientY - touchStartY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        showSlide(state.slide + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stopHeroTimer();
      else startHeroTimer();
    });
  }

  /* ── Random slot roller ───────────────────────────────── */

  function shortCountry(country) {
    return SHORT_COUNTRY[country] || country;
  }

  function setReelStatic(reelElement, text, className) {
    const track = $(".reel-track", reelElement);
    track.style.transition = "none";
    track.style.transform = "translateY(0)";
    track.innerHTML = '<div class="reel-item ' + (className || "") + '">' + esc(text) + "</div>";
  }

  function resetReelsIdle() {
    const reels = $$(".slot-reel");
    if (reels.length < 3) return;
    setReelStatic(reels[0], "下一站", "");
    setReelStatic(reels[1], "世界", "is-sub");
    setReelStatic(reels[2], "随遇", "is-sub");
    const status = $("#slotStatus");
    const button = $("#rollBtn");
    const label = $("#rollBtnLabel");
    if (status) status.textContent = "READY";
    if (button) button.disabled = false;
    if (label) label.textContent = "摇一次";
    const machine = $("#slotMachine");
    if (machine) machine.classList.remove("is-rolling");
  }

  function randomPick(list) {
    const array = new Uint32Array(1);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(array);
      return list[array[0] % list.length];
    }
    return list[Math.floor(Math.random() * list.length)];
  }

  function pickRandomRollId(excludeId) {
    const pool = excludeId && ROLL_IDS.length > 1
      ? ROLL_IDS.filter(function (id) { return id !== excludeId; })
      : ROLL_IDS;
    return randomPick(pool);
  }

  function makeReelSequence(pool, finalText, className) {
    const sequence = [];
    for (let index = 0; index < 8; index += 1) {
      sequence.push({ text: randomPick(pool), className: className });
    }
    sequence.push({ text: finalText, className: className });
    return sequence;
  }

  function animateReel(reelElement, sequence, finalText, className, duration) {
    return new Promise(function (resolve) {
      const track = $(".reel-track", reelElement);
      const itemHeight = reelElement.clientHeight || 148;
      track.style.transition = "none";
      track.style.transform = "translateY(0)";
      track.innerHTML = sequence.map(function (item) {
        return '<div class="reel-item ' + (item.className || "") + '">' + esc(item.text) + "</div>";
      }).join("");
      void track.offsetHeight;

      if (reduceMotion() || !track.animate) {
        setReelStatic(reelElement, finalText, className);
        window.setTimeout(resolve, 40);
        return;
      }

      const distance = (sequence.length - 1) * itemHeight;
      const animation = track.animate(
        [
          { transform: "translateY(0)" },
          { transform: "translateY(-" + distance + "px)" }
        ],
        { duration: duration, easing: "cubic-bezier(0.14, 0.76, 0.16, 1)", fill: "forwards" }
      );
      animation.finished.then(function () {
        track.style.transform = "translateY(-" + distance + "px)";
        animation.cancel();
        resolve();
      }).catch(function () {
        animation.cancel();
        setReelStatic(reelElement, finalText, className);
        resolve();
      });
    });
  }

  function renderRollResult(city) {
    const result = $("#rollResult");
    if (!result) return;
    result.innerHTML = [
      '<div class="roll-result__media"><img src="' + esc(city.img) + '" alt="' + esc(city.name) + '城市风光"></div>',
      '<div class="roll-result__body">',
      '  <span class="roll-result__eyebrow">DESTINATION DRAWN · 你抽中了</span>',
      '  <div class="roll-result__title"><strong>' + esc(city.name) + '</strong><em>' + esc(city.en) + ' · ' + esc(city.country) + '</em></div>',
      '  <p class="roll-result__tagline">' + esc(city.tagline) + '</p>',
      '  <div class="roll-result__chips">',
      '    <span><b>随遇指数</b> ' + scoreText(averageScore(city)) + '</span>',
      '    <span><b>最佳季节</b> ' + esc(city.bestTime) + '</span>',
      '    <span><b>建议停留</b> ' + esc(city.days) + '</span>',
      '    <span><b>城市气质</b> ' + esc(city.vibe) + '</span>',
      '  </div>',
      '  <div class="roll-result__actions">',
      '    <button class="btn btn--primary" type="button" data-open-city="' + esc(city.id) + '">打开城市手册 ' + icon("arrow-right") + '</button>',
      '    <button class="btn btn--ghost" type="button" data-roll-again>' + icon("refresh") + '再摇一次</button>',
      '  </div>',
      '  <span class="roll-result__stamp" aria-hidden="true">随遇<br>中签</span>',
      '</div>'
    ].join("");
    result.hidden = false;
  }

  function revealRollStage() {
    const stage = $("#slotStage");
    const result = $("#rollResult");
    if (!stage || !result || result.hidden) return;

    const header = $("#siteHeader");
    const dock = $(".mobile-dock");
    const headerHeight = header ? header.getBoundingClientRect().height : 0;
    const dockHeight = dock && window.getComputedStyle(dock).display !== "none"
      ? dock.getBoundingClientRect().height
      : 0;
    const safeTop = headerHeight + 12;
    const safeBottom = window.innerHeight - dockHeight - 12;
    const available = safeBottom - safeTop;

    // Mobile / short side panels: shrink the ticket photo just enough that the
    // whole result (including the action buttons) stays above the fixed dock.
    if (window.innerWidth <= 800) {
      result.style.removeProperty("--roll-media-h");
      let measured = stage.getBoundingClientRect().height;
      if (measured > available) {
        const media = $(".roll-result__media", result);
        if (media) {
          const mediaHeight = media.getBoundingClientRect().height;
          const next = Math.max(0, mediaHeight - (measured - available));
          result.style.setProperty("--roll-media-h", next + "px");
        }
      }
    }

    const stageRect = stage.getBoundingClientRect();
    const stageHeight = stageRect.height;
    const stageTopDocument = window.scrollY + stageRect.top;
    let targetTop = null;

    if (stageHeight <= available) {
      // The whole machine + ticket fits: frame both when either edge is clipped.
      if (stageRect.top < safeTop || stageRect.bottom > safeBottom) {
        targetTop = stageTopDocument - safeTop;
      }
    } else {
      // After shrinking the photo to zero, very short viewports may still not
      // fit. Put the bottom of the ticket just above the dock so the actions
      // are never covered by the fixed mobile bar.
      targetTop = stageTopDocument - safeTop + (stageHeight - available);
    }

    if (targetTop === null) return;
    window.scrollTo({
      top: Math.max(0, targetTop),
      behavior: reduceMotion() ? "auto" : "smooth"
    });
  }

  function startSpin(forcedCityId) {
    if (state.rolling) return;
    const reels = $$(".slot-reel");
    if (reels.length < 3) return;
    const pickedId = forcedCityId && BY_ID.has(forcedCityId)
      ? forcedCityId
      : pickRandomRollId(state.lastCity && state.lastCity.id);
    const city = BY_ID.get(pickedId);
    const machine = $("#slotMachine");
    const status = $("#slotStatus");
    const button = $("#rollBtn");
    const label = $("#rollBtnLabel");
    const result = $("#rollResult");
    const announce = $("#rollAnnounce");

    // Re-rolling from a visible ticket on a short screen: bring the stage back
    // into view before collapsing the ticket, so the reels are not spinning off-screen.
    if (result && !result.hidden) revealRollStage();

    state.rolling = true;
    state.lastCity = city;
    if (result) result.hidden = true;
    if (button) button.disabled = true;
    if (label) label.textContent = "正在摇…";
    if (status) status.textContent = "ROLLING";
    if (machine) machine.classList.add("is-rolling");
    if (announce) announce.textContent = "正在从 " + ATLAS_LIST.length + " 个目的地中抽取一座。";

    const cityPool = ATLAS_LIST.map(function (item) { return item.name; });
    const countryPool = ATLAS_LIST.map(function (item) { return shortCountry(item.country); });
    const vibePool = ATLAS_LIST.map(function (item) { return item.vibe; });
    const sequences = [
      makeReelSequence(cityPool, city.name, ""),
      makeReelSequence(countryPool, shortCountry(city.country), "is-sub"),
      makeReelSequence(vibePool, city.vibe, "is-sub")
    ];
    const wait = reduceMotion() ? 30 : 1650;

    Promise.all([
      animateReel(reels[0], sequences[0], city.name, "", wait),
      animateReel(reels[1], sequences[1], shortCountry(city.country), "is-sub", wait + 120),
      animateReel(reels[2], sequences[2], city.vibe, "is-sub", wait + 240)
    ]).then(function () {
      setReelStatic(reels[0], city.name, "");
      setReelStatic(reels[1], shortCountry(city.country), "is-sub");
      setReelStatic(reels[2], city.vibe, "is-sub");
      state.rolling = false;
      if (button) button.disabled = false;
      if (label) label.textContent = "再摇一次";
      if (status) status.textContent = "LOCKED";
      if (machine) machine.classList.remove("is-rolling");
      const slotWindow = $("#slotWindow");
      if (slotWindow) slotWindow.setAttribute("aria-label", "抽中城市：" + city.name + "，" + city.country + "，城市气质" + city.vibe);
      renderRollResult(city);
      if (announce) announce.textContent = "抽中了" + city.name + "，" + city.country + "。";
      window.setTimeout(function () {
        revealRollStage();
      }, 120);
    });
  }

  function handleRollTrigger(forcedCityId) {
    closeMobileMenu();
    if (atlasDialog.open) atlasDialog.close();
    if (!cityView.hidden) {
      state.returnToAtlas = false;
      hideCityView(true);
      try { window.history.replaceState(null, "", window.location.pathname + window.location.search); } catch (error) { /* file preview */ }
    }
    const roller = $("#roll");
    const target = Math.max(0, roller.getBoundingClientRect().top + window.scrollY - 54);
    const token = ++state.rollTriggerToken;
    window.scrollTo({ top: target, behavior: reduceMotion() ? "auto" : "smooth" });

    // Wait for the smooth scroll to settle before the reels start, so the
    // animation begins with the stage fully in view instead of mid-scroll.
    const begin = function () {
      if (token !== state.rollTriggerToken) return;
      startSpin(forcedCityId);
    };
    if (reduceMotion()) {
      window.requestAnimationFrame(begin);
      return;
    }
    const startedAt = performance.now();
    const poll = function () {
      if (token !== state.rollTriggerToken) return;
      const settled = Math.abs(window.scrollY - target) <= 2;
      if (settled || performance.now() - startedAt > 2600) {
        window.setTimeout(begin, 80);
        return;
      }
      window.requestAnimationFrame(poll);
    };
    window.requestAnimationFrame(poll);
  }

  /* ── Rankings ─────────────────────────────────────────── */

  function rankRows(scope, dimensionKey) {
    const scoped = CITIES.filter(function (city) { return inScope(city, scope); });
    return scoped.map(function (city) {
      return { city: city, score: city.scores[dimensionKey], avg: averageScore(city) };
    }).sort(function (a, b) {
      return b.score - a.score || b.avg - a.avg || a.city.name.localeCompare(b.city.name, "zh-Hans-CN");
    }).slice(0, 5);
  }

  function renderRankings(scope) {
    const grid = $("#rankGrid");
    const scopedCount = CITIES.filter(function (city) { return inScope(city, scope); }).length;
    grid.innerHTML = DIMS.map(function (dimension, index) {
      const rows = rankRows(scope, dimension.key);
      return [
        '<article class="rank-card ' + (index === 0 ? "rank-card--lead" : "") + '" data-dim="' + dimension.key + '">',
        '  <div class="rank-card__top"><span class="rank-card__no" aria-hidden="true">' + dimension.no + '</span><span class="rank-card__en">' + dimension.listEn + '</span></div>',
        '  <h3>' + dimension.listZh + '</h3>',
        '  <p class="rank-card__criteria">' + dimension.criteria + '</p>',
        '  <ol class="rank-list">',
        rows.map(function (row, rowIndex) {
          return '<li><button class="rank-row ' + (rowIndex === 0 ? "is-top" : "") + '" type="button" data-open-city="' + row.city.id + '" aria-label="查看' + row.city.name + '城市手册，' + dimension.zh + '评分' + scoreText(row.score) + '">' +
            '<span class="rank-pos">' + pad(rowIndex + 1) + '</span>' +
            '<span class="rank-city"><strong>' + row.city.name + '</strong><span>' + row.city.country + ' · ' + row.city.region + '</span></span>' +
            '<span class="rank-score">' + scoreText(row.score) + '</span>' +
            '</button></li>';
        }).join(""),
        '  </ol>',
        '  <div class="rank-card__foot"><span>TOP 5 / ' + pad(scopedCount) + ' 城</span><span>随遇编辑部</span></div>',
        '</article>'
      ].join("");
    }).join("");
  }

  function updateScopeUI(scope) {
    state.scope = scope;
    $$(".rank-tab").forEach(function (tab) {
      const active = tab.dataset.scope === scope;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
    });
    const count = CITIES.filter(function (city) { return inScope(city, scope); }).length;
    const note = $("#scopeNote");
    if (note) note.textContent = "范围 · " + SCOPE_LABEL[scope] + " · " + count + " 座城市 · 7 个维度";
  }

  function switchScope(scope) {
    if (scope === state.scope) return;
    updateScopeUI(scope);
    const grid = $("#rankGrid");
    const token = ++state.rankToken;
    grid.classList.add("is-switching");
    window.setTimeout(function () {
      if (token !== state.rankToken) return;
      renderRankings(scope);
      grid.scrollLeft = 0;
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () { grid.classList.remove("is-switching"); });
      });
    }, reduceMotion() ? 0 : 160);
  }

  function bindRankTabs() {
    const tabs = $$(".rank-tab");
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () { switchScope(tab.dataset.scope); });
      tab.addEventListener("keydown", function (event) {
        const currentIndex = tabs.indexOf(tab);
        let nextIndex = currentIndex;
        if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
        else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") nextIndex = 0;
        else if (event.key === "End") nextIndex = tabs.length - 1;
        else return;
        event.preventDefault();
        tabs[nextIndex].focus();
        switchScope(tabs[nextIndex].dataset.scope);
      });
    });
  }

  /* ── Atlas strip + directory dialog ───────────────────── */

  function renderAtlasStrip() {
    const grid = $("#atlasGrid");
    if (!grid) return;
    const ids = data.atlasFeatured;
    grid.innerHTML = ids.map(function (id, index) {
      const city = BY_ID.get(id);
      if (!city) return "";
      return [
        '<button class="atlas-card" type="button" data-open-city="' + city.id + '" aria-label="查看' + city.name + '城市手册">',
        '  <div class="atlas-img">',
        '    <img src="' + city.img + '" alt="' + city.name + '城市风光" loading="eager" decoding="async">',
        '    <span class="atlas-no" aria-hidden="true">' + pad(index + 1) + '</span>',
        '    <span class="atlas-country">' + city.country + ' · ' + city.en + '</span>',
        '  </div>',
        '  <div class="atlas-body">',
        '    <div><h3>' + city.name + ' <span>' + city.vibe + '</span></h3><p>' + city.tagline + '</p></div>',
        '    <span class="atlas-go" aria-hidden="true">↗</span>',
        '  </div>',
        '</button>'
      ].join("");
    }).join("");
  }

  function atlasCountFor(filterKey) {
    if (filterKey === "all") return ATLAS_LIST.length;
    if (filterKey === "china") return ATLAS_LIST.filter(function (city) { return city.group === "china"; }).length;
    const meta = ATLAS_FILTERS.find(function (item) { return item.key === filterKey; });
    return meta ? ATLAS_LIST.filter(function (city) { return city.continent === meta.label; }).length : 0;
  }

  function renderAtlasFilters() {
    const wrap = $(".atlas-filters");
    if (!wrap) return;
    wrap.innerHTML = ATLAS_FILTERS.map(function (item) {
      return '<button class="atlas-filter ' + (state.atlasFilter === item.key ? "is-active" : "") + '" type="button" data-atlas-filter="' + item.key + '">' +
        item.label + ' <span>' + atlasCountFor(item.key) + '</span></button>';
    }).join("");
  }

  function atlasFilteredCities() {
    const query = state.atlasQuery.trim().toLowerCase();
    const meta = ATLAS_FILTERS.find(function (item) { return item.key === state.atlasFilter; });
    return ATLAS_LIST.filter(function (city) {
      let scopeOk = state.atlasFilter === "all";
      if (state.atlasFilter === "china") scopeOk = city.group === "china";
      else if (meta && state.atlasFilter !== "all") scopeOk = city.continent === meta.label;
      if (!scopeOk) return false;
      if (!query) return true;
      const haystack = [city.name, city.en, city.country, city.region, city.vibe, (city.tags || []).join(" "), (city.aliases || []).join(" ")]
        .join(" ").toLowerCase();
      return haystack.indexOf(query) !== -1;
    });
  }

  function renderAtlasDialog() {
    const grid = $("#atlasDialogGrid");
    const count = $("#atlasCount");
    if (!grid) return;
    const list = atlasFilteredCities();
    if (count) count.textContent = String(list.length).padStart(3, "0") + " / " + String(ATLAS_LIST.length).padStart(3, "0");
    if (!list.length) {
      grid.innerHTML = '<p class="atlas-empty">没有找到匹配的城市，换个关键词试试。</p>';
      return;
    }
    grid.innerHTML = list.map(function (city) {
      const hasScore = Boolean(city.scores);
      const thumb = city.thumb || ("assets/img/thumbs/" + city.id + ".jpg");
      return [
        '<button class="atlas-mini" type="button" data-open-city="' + city.id + '" data-from-atlas="1" aria-label="查看' + city.name + '城市手册">',
        '  <img src="' + thumb + '" alt="' + city.name + '城市风光" loading="lazy" decoding="async">',
        '  <div class="atlas-mini__body">',
        '    <div><strong>' + city.name + '</strong><span>' + city.country + ' · ' + city.region + '</span></div>',
        '    <span class="atlas-mini__score ' + (hasScore ? "" : "is-vibe") + '">' + (hasScore ? scoreText(averageScore(city)) : esc(city.vibe)) + '</span>',
        '  </div>',
        '</button>'
      ].join("");
    }).join("");
  }

  function openAtlasDialog(options) {
    const opts = options || {};
    const dialog = $("#atlasDialog");
    if (!dialog || dialog.open) return;
    renderAtlasDialog();
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    syncBodyLock();
    window.requestAnimationFrame(function () {
      const body = $(".atlas-dialog__body");
      if (body) body.scrollTop = opts.restoreScroll ? state.atlasScrollTop : 0;
    });
  }

  function bindAtlasDialog() {
    const dialog = $("#atlasDialog");
    const close = $("#atlasDialogClose");
    const search = $("#atlasSearch");
    if (!dialog) return;

    close.addEventListener("click", function () { dialog.close(); });
    dialog.addEventListener("close", function () {
      syncBodyLock();
      startHeroTimer();
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dialog.close();
    });
    const filters = $(".atlas-filters");
    if (filters) {
      filters.addEventListener("click", function (event) {
        const button = event.target.closest(".atlas-filter");
        if (!button) return;
        state.atlasFilter = button.dataset.atlasFilter;
        $$(".atlas-filter", filters).forEach(function (item) { item.classList.toggle("is-active", item === button); });
        renderAtlasDialog();
        const body = $(".atlas-dialog__body");
        if (body) body.scrollTop = 0;
      });
    }
    if (search) {
      search.addEventListener("input", function () {
        state.atlasQuery = search.value;
        renderAtlasDialog();
      });
    }
  }

  /* ── City detail overlay ──────────────────────────────── */

  function cityIdFromHash() {
    const match = window.location.hash.match(/^#city=([a-z0-9-]+)$/i);
    return match ? match[1].toLowerCase() : null;
  }

  function renderPicks(items) {
    if (!items || !items.length) return "";
    return '<ul class="picks">' + items.map(function (item) { return "<li>" + esc(item) + "</li>"; }).join("") + "</ul>";
  }

  function renderMapSection(city) {
    const stars = city.stars || [];
    if (!stars.length || !city.mapImg) return "";
    return [
      '<section class="city-map-section" id="city-map" aria-labelledby="cityMapTitle">',
      '  <div class="map-head">',
      '    <div><span class="section-index">02 / MAP &amp; HIGHLIGHTS</span><h3 id="cityMapTitle">重点区域地图</h3></div>',
      '    <span class="map-head__meta">' + stars.length + ' 个星标 · OpenStreetMap</span>',
      '  </div>',
      '  <p class="map-lead">星标是编辑部按当地实际情况选出的重点停留点（2–5 个），不凑数、不限类型。点击星标可看提示。</p>',
      '  <div class="city-map">',
      '    <img src="' + city.mapImg + '" alt="' + esc(city.name) + '重点区域地图" loading="lazy" decoding="async">',
      '    <a class="city-map__attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>',
      stars.map(function (star, index) {
        return '<button class="city-map__star" type="button" style="--x:' + star.x + '%;--y:' + star.y + '%" data-map-star="' + index + '" aria-label="重点区域 ' + pad(index + 1) + '：' + esc(star.name) + '，' + esc(star.note) + '">' +
          '<span class="city-map__pin">' + icon("star", "icon--fill") + '<b>' + pad(index + 1) + '</b></span>' +
          '<span class="city-map__tip"><strong>' + esc(star.name) + '</strong><em>' + esc(star.time) + '</em><span>' + esc(star.note) + '</span></span>' +
          '</button>';
      }).join(""),
      '  </div>',
      '  <ol class="map-legend">',
      stars.map(function (star, index) {
        return '<li><span class="map-legend__no">' + pad(index + 1) + '</span><div><strong>' + esc(star.name) + '</strong></div><time>' + esc(star.time) + '</time></li>';
      }).join(""),
      '  </ol>',
      '</section>'
    ].join("");
  }

  function renderGuideSection(city) {
    const guide = city.guide || {};
    const stars = city.stars || [];
    if (!stars.length) return "";
    return [
      '<section class="city-guide-section" id="city-guide" aria-labelledby="cityGuideTitle">',
      '  <div class="map-head">',
      '    <div><span class="section-index">03 / QUICK GUIDE</span><h3 id="cityGuideTitle">简要旅行攻略</h3></div>',
      '    <span class="map-head__meta">出发时间 · 路线 · 体验时间点</span>',
      '  </div>',
      '  <div class="guide-cards">',
      '    <article class="guide-card"><span>建议出发时间</span><strong class="guide-card__time">' + esc(guide.start || stars[0].time) + '</strong><p>' + esc(guide.depart || "") + '</p></article>',
      '    <article class="guide-card"><span>推荐路线</span><strong class="guide-card__route">' + esc(guide.route || stars.map(function (star) { return star.name; }).join(" → ")) + '</strong><p>按时间顺序走，减少折返。</p></article>',
      '    <article class="guide-card"><span>个性化提示</span><strong class="guide-card__tip-title">给下一次出发</strong><p>' + esc(guide.tip || "") + '</p></article>',
      '  </div>',
      '  <ol class="guide-timeline" style="--guide-cols:' + stars.length + '">',
      stars.map(function (star) {
        return '<li><time>' + esc(star.time) + '</time><div><strong>' + esc(star.name) + '</strong><p>' + esc(star.note) + '</p></div></li>';
      }).join(""),
      '  </ol>',
      '</section>'
    ].join("");
  }

  function renderCityDetail(city) {
    const isSaved = state.saved.has(city.id);
    const average = scoreText(averageScore(city));
    const backLabel = state.returnToAtlas ? "返回图鉴" : "返回发现";

    const rows = DIMS.map(function (dimension) {
      const item = city.handbook[dimension.key] || {};
      let picks = renderPicks(item.picks);
      if (dimension.key === "climate" && !picks) {
        picks = '<ul class="picks"><li>最佳时间 ' + esc(city.bestTime) + '</li><li>建议停留 ' + esc(city.days) + '</li></ul>';
      }
      return [
        '<article class="handbook-row" id="city-' + dimension.key + '">',
        '  <span class="handbook-num" aria-hidden="true">' + dimension.no + '</span>',
        '  <div class="handbook-title"><h3>' + dimension.zh + '</h3><span>' + dimension.en + '</span></div>',
        '  <div class="handbook-content"><p>' + esc(item.text || "") + '</p>' + picks + '</div>',
        '  <div class="handbook-score"><strong>' + scoreText(city.scores[dimension.key]) + '</strong><span>/ 10</span></div>',
        '</article>'
      ].join("");
    }).join("");

    const secondImage = city.img2
      ? '<figure class="city-figure"><img src="' + city.img2 + '" alt="' + esc(city.name) + '旅行影像" loading="lazy" decoding="async"><figcaption><span>' + esc(city.name) + ' · 城市切片</span><span>IMAGE ' + atlasNumber(city) + ' / WIKIMEDIA COMMONS</span></figcaption></figure>'
      : "";

    const handbookSection = [
      secondImage,
      '    <section class="handbook" aria-label="城市旅行手册">',
      '      <div class="handbook-head"><div><span class="section-index">04 / TRAVEL HANDBOOK</span><h3>城市旅行手册</h3></div><p>七个维度，读懂' + esc(city.name) + '</p></div>',
      '      ' + rows,
      '    </section>'
    ].join("");

    const jumpDefs = (city.mapImg ? [["map", "地图"]] : []).concat([["guide", "攻略"]], DIMS.map(function (d) { return [d.key, d.zh]; }));
    const jumpButtons = jumpDefs.map(function (item) {
      return '<button type="button" data-jump="' + item[0] + '">' + item[1] + '</button>';
    }).join("");

    const heroMarkup = [
      '<div class="city-hero">',
      '  <img src="' + city.img + '" alt="' + esc(city.name) + '城市风光">',
      '  <div class="city-hero__copy">',
      '    <p class="hero-kicker"><span>' + atlasNumber(city) + '</span> / ' + pad(ATLAS_LIST.length) + ' · ' + esc(city.country) + ' · ' + esc(city.region) + '</p>',
      '    <h2>' + esc(city.name) + '<span class="city-en">' + esc(city.en) + '</span></h2>',
      '    <p class="city-quote">「' + esc(city.tagline) + '」</p>',
      '    <ul class="city-tags">' + (city.tags || []).map(function (tag) { return '<li>' + esc(tag) + '</li>'; }).join("") + '</ul>',
      '  </div>',
      '  <div class="city-stamp" aria-label="随遇指数 ' + average + '，满分 10 分"><span>随遇指数</span><strong>' + average + '</strong><small>/ 10</small></div>',
      '</div>'
    ].join("");

    const overallMarkup = '<div class="city-overall"><span>城市综合<br>旅行指数</span><span><strong>' + average + '</strong><small>/ 10</small></span></div>';

    const factsMarkup = [
      '<div class="city-fact"><dt>最佳时间</dt><dd>' + esc(city.bestTime) + '</dd></div>',
      '<div class="city-fact"><dt>建议停留</dt><dd>' + esc(city.days) + '</dd></div>',
      '<div class="city-fact"><dt>日均预算</dt><dd>' + esc(city.budget) + '</dd></div>',
      '<div class="city-fact"><dt>语言</dt><dd>' + esc(city.language) + '</dd></div>',
      '<div class="city-fact"><dt>货币</dt><dd>' + esc(city.currency) + '</dd></div>',
      '<div class="city-fact"><dt>时区</dt><dd>' + esc(city.timezone) + '</dd></div>',
      city.coords ? '<div class="city-fact"><dt>坐标</dt><dd>' + esc(city.coords) + '</dd></div>' : ''
    ].join("");

    const asideNote = '旅行档案由「随遇」编辑部整理。<br>评分与文案为概念设计示意。<br>地图底图 © OpenStreetMap contributors。';

    return [
      '<div class="city-topbar">',
      '  <button class="city-back" type="button" data-city-back>' + icon("arrow-left") + backLabel + '</button>',
      '  <span class="brand" aria-hidden="true"><span class="brand-seal">遇</span><span class="brand-word">随遇</span><span class="brand-sub">SUIYU</span></span>',
      '  <div class="city-top-actions">',
      '    <button class="city-save ' + (isSaved ? "is-saved" : "") + '" type="button" data-save-city aria-pressed="' + (isSaved ? "true" : "false") + '">' + icon("bookmark") + '<span class="label">' + (isSaved ? "已收藏" : "收藏") + '</span></button>',
      '    <button class="city-next" type="button" data-roll-trigger>' + icon("dice") + '换一个城市</button>',
      '  </div>',
      '</div>',
      heroMarkup,
      '<div class="city-body wrap">',
      '  <aside class="city-aside">',
      '    <div class="city-facts">',
      '      <p class="city-facts__micro">TRAVEL DOSSIER / 旅行档案</p>',
      '      ' + overallMarkup,
      '      <dl>' + factsMarkup + '</dl>',
      '      <button class="btn btn--primary" type="button" data-roll-trigger>' + icon("dice") + '摇下一个城市</button>',
      '    </div>',
      '    <p class="city-aside-note">' + asideNote + '</p>',
      '  </aside>',
      '  <div class="city-main">',
      '    <section class="city-intro"><span class="section-index">01 / 城市速写</span><p class="lead">' + city.intro + '</p></section>',
      '    <div class="city-jump"><span>直接看</span>' + jumpButtons + '</div>',
      '    ' + renderMapSection(city),
      '    ' + renderGuideSection(city),
      '    ' + handbookSection,
      '    <div class="city-next-section">',
      '      <p>下一站，交给偶然。</p>',
      '      <button class="btn btn--light" type="button" data-roll-trigger>' + icon("dice") + '再摇一个城市</button>',
      '    </div>',
      '  </div>',
      '</div>',
      '<div class="city-mobile-bar">',
      '  <button class="btn btn--ghost city-save ' + (isSaved ? "is-saved" : "") + '" type="button" data-save-city aria-pressed="' + (isSaved ? "true" : "false") + '">' + icon("bookmark") + '<span class="label">' + (isSaved ? "已收藏" : "收藏") + '</span></button>',
      '  <button class="btn btn--primary" type="button" data-roll-trigger>' + icon("dice") + '摇下一个城市</button>',
      '</div>'
    ].join("");
  }

  function openCityById(id, options) {
    const city = BY_ID.get(id);
    if (!city) return;
    const opts = options || {};
    const fromAtlas = Boolean(opts.fromAtlas) ||
      Boolean(opts.fromHistory && window.history.state && window.history.state.fromAtlas);
    state.returnToAtlas = fromAtlas;
    const dialog = $("#atlasDialog");
    if (dialog && dialog.open) {
      const atlasBody = $(".atlas-dialog__body");
      if (fromAtlas && atlasBody) state.atlasScrollTop = atlasBody.scrollTop;
      dialog.close();
    }

    if (cityView.hidden) state.returnFocus = document.activeElement;
    window.clearTimeout(state.cityCloseTimer);
    state.currentCity = id;
    cityView.innerHTML = renderCityDetail(city);
    cityView.hidden = false;
    cityView.scrollTop = 0;
    window.requestAnimationFrame(function () {
      cityView.classList.add("is-open");
      const back = $("[data-city-back]", cityView);
      if (back) back.focus({ preventScroll: true });
    });
    syncBodyLock();
    stopHeroTimer();
    if (!opts.fromHistory) {
      try { window.history.pushState({ city: id, fromAtlas: fromAtlas }, "", window.location.pathname + window.location.search + "#city=" + id); } catch (error) { /* file preview */ }
    }
  }

  function hideCityView(immediate) {
    if (cityView.hidden) return;
    cityView.classList.remove("is-open");
    const finish = function () {
      const reopenAtlas = state.returnToAtlas;
      state.returnToAtlas = false;
      cityView.hidden = true;
      cityView.innerHTML = "";
      state.currentCity = null;
      syncBodyLock();
      if (reopenAtlas) {
        state.returnFocus = null;
        openAtlasDialog({ restoreScroll: true });
        return;
      }
      startHeroTimer();
      if (state.returnFocus && document.contains(state.returnFocus)) {
        state.returnFocus.focus({ preventScroll: true });
      }
      state.returnFocus = null;
    };
    window.clearTimeout(state.cityCloseTimer);
    if (immediate || reduceMotion()) finish();
    else state.cityCloseTimer = window.setTimeout(finish, 360);
  }

  function closeCityFromButton() {
    if (cityView.hidden) return;
    if (window.history.state && window.history.state.city) {
      window.history.back();
    } else {
      hideCityView(false);
      try { window.history.replaceState(null, "", window.location.pathname + window.location.search); } catch (error) { /* file preview */ }
    }
  }

  function toggleSaved(id) {
    const city = BY_ID.get(id);
    if (!city) return;
    const next = !state.saved.has(id);
    if (next) state.saved.add(id);
    else state.saved.delete(id);
    persistSaved();
    $$("[data-save-city]", cityView).forEach(function (button) {
      button.classList.toggle("is-saved", next);
      button.setAttribute("aria-pressed", next ? "true" : "false");
      const label = $(".label", button);
      if (label) label.textContent = next ? "已收藏" : "收藏";
    });
    showToast(next ? "已收藏「" + city.name + "」，稍后可以在图鉴里再找到它。" : "已取消收藏「" + city.name + "」。");
  }

  function jumpToCitySection(key) {
    const target = document.getElementById("city-" + key);
    if (!target) return;
    target.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
  }

  /* ── Global chrome helpers ────────────────────────────── */

  let toastTimer = null;
  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-on");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.classList.remove("is-on"); }, 2600);
  }

  function syncBodyLock() {
    const cityOpen = !cityView.hidden;
    const dialogOpen = Boolean(atlasDialog && atlasDialog.open);
    document.body.classList.toggle("overlay-open", cityOpen || dialogOpen);
    document.body.classList.toggle("city-open", cityOpen);
  }

  function updateHeader() {
    const solid = window.scrollY > 44;
    siteHeader.classList.toggle("is-solid", solid && !siteHeader.classList.contains("is-menu-open"));
  }

  function updateDockActive() {
    const rankings = $("#rankings");
    if (!rankings) return;
    const marker = window.scrollY + window.innerHeight * 0.42;
    const inRankings = marker >= rankings.offsetTop - 40;
    $$(".dock-link").forEach(function (link) {
      const active = inRankings ? link.dataset.dock === "rankings" : link.dataset.dock === "discover";
      link.classList.toggle("is-active", active);
    });
  }

  function closeMobileMenu() {
    if (mobileMenu.hidden) return;
    mobileMenu.hidden = true;
    siteHeader.classList.remove("is-menu-open");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.setAttribute("aria-label", "打开菜单");
    document.body.classList.remove("menu-open");
    updateHeader();
    startHeroTimer();
  }

  function openMobileMenu() {
    mobileMenu.hidden = false;
    siteHeader.classList.add("is-menu-open");
    menuBtn.setAttribute("aria-expanded", "true");
    menuBtn.setAttribute("aria-label", "关闭菜单");
    document.body.classList.add("menu-open");
    stopHeroTimer();
  }

  /* ── Event wiring ─────────────────────────────────────── */

  function bindGlobalEvents() {
    document.addEventListener("click", function (event) {
      const rollButton = event.target.closest("#rollBtn");
      if (rollButton) {
        event.preventDefault();
        startSpin();
        return;
      }

      const rollTrigger = event.target.closest("[data-roll-trigger]");
      if (rollTrigger) {
        event.preventDefault();
        handleRollTrigger();
        return;
      }

      const openCityButton = event.target.closest("[data-open-city]");
      if (openCityButton) {
        event.preventDefault();
        closeMobileMenu();
        openCityById(openCityButton.dataset.openCity, { fromAtlas: Boolean(openCityButton.closest("#atlasDialog")) });
        return;
      }

      const atlasButton = event.target.closest("[data-open-atlas], #openAtlas");
      if (atlasButton) {
        event.preventDefault();
        closeMobileMenu();
        openAtlasDialog();
        return;
      }

      const rollAgain = event.target.closest("[data-roll-again]");
      if (rollAgain) {
        event.preventDefault();
        startSpin();
        return;
      }

      const backButton = event.target.closest("[data-city-back]");
      if (backButton) {
        event.preventDefault();
        closeCityFromButton();
        return;
      }

      const saveButton = event.target.closest("[data-save-city]");
      if (saveButton) {
        event.preventDefault();
        toggleSaved(state.currentCity);
        return;
      }

      const mapStar = event.target.closest(".city-map__star");
      if (mapStar) {
        event.preventDefault();
        const wasActive = mapStar.classList.contains("is-active");
        $$(".city-map__star", cityView).forEach(function (button) { button.classList.remove("is-active"); });
        if (!wasActive) mapStar.classList.add("is-active");
        return;
      }

      const jumpButton = event.target.closest("[data-jump]");
      if (jumpButton) {
        event.preventDefault();
        jumpToCitySection(jumpButton.dataset.jump);
        return;
      }

      const dialog = $("#atlasDialog");
      if (dialog && event.target === dialog) dialog.close();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (!mobileMenu.hidden) {
        closeMobileMenu();
        return;
      }
      const dialog = $("#atlasDialog");
      if (dialog && dialog.open) return;
      if (!cityView.hidden) {
        event.preventDefault();
        closeCityFromButton();
      }
    });

    window.addEventListener("popstate", function () {
      const id = cityIdFromHash();
      if (id && BY_ID.has(id)) {
        if (state.currentCity !== id || cityView.hidden) openCityById(id, { fromHistory: true });
      } else if (!cityView.hidden) {
        hideCityView(false);
      }
    });
    // Older links may still point at #rankings; land on the range tabs rather
    // than the section heading so the first card is not cut off on mobile.
    window.addEventListener("hashchange", function () {
      if (window.location.hash === "#rankings") {
        const tabs = $(".rank-tabs-wrap");
        if (tabs) tabs.scrollIntoView();
      }
    });

    window.addEventListener("scroll", function () {
      updateHeader();
      updateDockActive();
    }, { passive: true });
    window.addEventListener("resize", updateDockActive);
  }

  function bindMenu() {
    menuBtn.addEventListener("click", function () {
      if (mobileMenu.hidden) openMobileMenu();
      else closeMobileMenu();
    });
    $$("a", mobileMenu).forEach(function (link) {
      link.addEventListener("click", function () { closeMobileMenu(); });
    });
  }

  function init() {
    heroSlides = $("#heroSlides");
    heroPager = $("#heroPager");
    heroIndex = $("#heroIndex");
    siteHeader = $("#siteHeader");
    mobileMenu = $("#mobileMenu");
    menuBtn = $("#menuBtn");
    cityView = $("#cityView");
    atlasDialog = $("#atlasDialog");

    renderHero();
    resetReelsIdle();
    updateScopeUI("china");
    renderRankings("china");
    renderAtlasStrip();
    renderAtlasFilters();
    renderAtlasDialog();
    bindHero();
    bindRankTabs();
    bindAtlasDialog();
    bindMenu();
    bindGlobalEvents();

    updateHeader();
    updateDockActive();
    startHeroTimer();

    const initialCity = cityIdFromHash();
    if (initialCity && BY_ID.has(initialCity)) openCityById(initialCity, { fromHistory: true });
    if (window.location.hash === "#rankings") {
      window.requestAnimationFrame(function () {
        const tabs = $(".rank-tabs-wrap");
        if (tabs) tabs.scrollIntoView();
      });
    }
  }

  let heroSlides;
  let heroPager;
  let heroIndex;
  let siteHeader;
  let mobileMenu;
  let menuBtn;
  let cityView;
  let atlasDialog;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.SUIYU = {
    openCity: function (id) { openCityById(id); },
    closeCity: function () { closeCityFromButton(); },
    roll: function () { handleRollTrigger(); },
    rollTo: function (id) { handleRollTrigger(id); },
    setScope: function (scope) { switchScope(scope); },
    openAtlas: function () { openAtlasDialog(); },
    data: data
  };
})();
