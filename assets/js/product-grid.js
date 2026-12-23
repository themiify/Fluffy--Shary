/**
 * product-grid.js — Glamour Pro v2.5
 *
 * Drives the product-grid section for category and search surfaces.
 * Mirrors the GoSharryTheme Vue component lifecycle but as plain JS:
 *   - Reads surface context from data-* attributes on the section element
 *   - Reads translations from #gl-pg-i18n JSON script block
 *   - Fetches products from /api/products with all active filter/sort params
 *   - Fetches attribute filters from /api/categories/attributes[?category_id=X]
 *   - Fetches price max from /api/categories/max-price/{categoryId}
 *   - Syncs sort + filter state back to the browser URL via history.pushState
 *   - Supports Load More (append) pagination
 *   - Calls storefrontActions.hydrateActionButtons() after each render
 */

import { buildProductCardHtml, hydrateProductCardPrices } from './product-card.js';

// ── Sort option definitions (value matches Bagisto Toolbar param) ──────────

var SORT_OPTIONS = [
  { value: "created_at-desc", i18nKey: "sort_newest" },
  { value: "price-asc", i18nKey: "sort_price_low" },
  { value: "price-desc", i18nKey: "sort_price_high" },
  { value: "name-asc", i18nKey: "sort_name_az" },
];

// ── In-Memory Caches for zero-latency repeats ────────────────────────
var productsCache = new Map();
var cardHtmlCache = new Map();

// ── Public entry point ─────────────────────────────────────────────────────

export function initProductGrid(apiClient, showToast, storefrontActions) {
  function start() {
    var section = document.querySelector("[data-gl-product-grid]");
    if (!section) {
      return;
    }

    // Guard against double-init (called from both sync + dynamic event)
    if (section.dataset.productGridInitialized === "true") {
      return;
    }
    section.dataset.productGridInitialized = "true";

    // Ensure category description HTML tags are parsed if received encoded
    section.querySelectorAll(".gl-category-header__description, .ta-category-header__description").forEach(function(d) {
      if (d && d.innerHTML.indexOf("&lt;") !== -1) {
        d.innerHTML = d.textContent;
      }
    });

    // ── Read config from DOM ───────────────────────────────────────────────

    var surface = section.dataset.surface || "category"; // 'category' | 'search'
    var categoryId = section.dataset.categoryId || "";
    var rawSearch = section.dataset.searchQuery || "";
    var searchQuery = "";
    try {
      searchQuery = decodeURIComponent(rawSearch);
    } catch (e) {
      searchQuery = rawSearch;
    }

    var apiProducts = section.dataset.apiProducts || "/api/products";
    var apiProductCardHtml = section.dataset.apiProductCardHtml || "";
    var apiAttributes = section.dataset.apiAttributes || "/api/categories/attributes";
    var apiMaxPrice = section.dataset.apiMaxPrice || "/api/categories/max-price";
    var productCardOrientation =
      section.dataset.productCardOrientation === "horizontal"
        ? "horizontal"
        : "vertical";
    var productCardActions =
      section.dataset.productCardActions !== undefined
        ? section.dataset.productCardActions
        : "view,addToCart,wishlist,compare";
    var showQuickAdd = section.dataset.showQuickAdd !== "false";
    var showWishlist = section.dataset.showWishlist !== "false";
    if (!showQuickAdd || !showWishlist) {
      productCardActions = productCardActions
        .split(",")
        .filter(function (act) {
          if (!showQuickAdd && act === "addToCart") return false;
          if (!showWishlist && act === "wishlist") return false;
          return act !== "";
        })
        .join(",");
    }
    var productCardImageFit =
      section.dataset.imageFit || section.dataset.productImageFit || "cover";
    var productCardBgStyle =
      section.dataset.bgStyle || section.dataset.productCardBgStyle || "partial";

    // ── Read i18n strings from embedded JSON block ─────────────────────────

    var i18n = {};
    var i18nScript = document.getElementById("gl-pg-i18n");
    if (i18nScript) {
      try {
        i18n = JSON.parse(i18nScript.textContent);
      } catch (e) {
        console.warn("product-grid: failed to parse i18n JSON", e);
      }
    }

    function t(key, fallback) {
      return i18n[key] || fallback || key;
    }

    // ── DOM references ─────────────────────────────────────────────────────

    function dom(id) {
      return document.getElementById(id);
    }

    // ── State ──────────────────────────────────────────────────────────────

    var state = {
      sort: "", // e.g. 'created_at-desc'
      limit: 12,
      filters: {}, // { color: [11, 12], size: [5] }
      searchQuery: searchQuery,
      priceMin: 0,
      priceMax: 0, // 0 = unrestricted until fetched
      priceMinCap: 0, // min from products shown
      priceMaxCap: 0, // absolute max from API or products shown
      productsPriceMin: 0,
      productsPriceMax: 0,
      nextUrl: null,
      totalCount: 0,
      loadedCount: 0,
      isLoading: false,
    };

    // Debounce timer for price slider
    var priceDebounceTimer = null;
    var searchDebounceTimer = null;

    // Incremented on every replace-mode fetch so stale responses are discarded.
    var fetchSeq = 0;
    var lastSearchQuery = String(searchQuery || "").trim();

    console.log(
      "%c[ProductGrid:init]",
      "background:#e85d8a;color:white;font-weight:bold;padding:2px 6px;border-radius:4px;",
      {
        surface: surface,
        categoryId: categoryId,
        searchQuery: searchQuery,
        apiProducts: apiProducts,
        apiProductCardHtml: apiProductCardHtml,
        apiAttributes: apiAttributes,
        apiMaxPrice: apiMaxPrice,
        productCardOrientation: productCardOrientation,
        sectionFound: !!section,
        gridElFound: !!dom("gl-products-grid"),
      }
    );

    try {
      initFromUrlParams();
      populateSortSelect();
      fetchFilters();
      fetchProducts(false); // initial replace-mode fetch
      wireSortSelect();
      wireProductSearch();
      wireLoadMore();
      wireClearFilters();
      wireMobileFilter();
      wireOrientationToggle();

      // Set initial grid orientation attribute
      var grid = dom("gl-products-grid");
      if (grid) {
        grid.dataset.orientation = productCardOrientation;
      }
    } catch (e) {
      console.error("%c[ProductGrid:BootstrapError]", "background:red;color:white;font-weight:bold;", e);
    }

  // ──────────────────────────────────────────────────────────────────────
  // URL param helpers
  // ──────────────────────────────────────────────────────────────────────

  function initFromUrlParams() {
    var params = new URLSearchParams(window.location.search);

    if (params.get("sort")) {
      state.sort = params.get("sort");
    }

    if (params.get("limit")) {
      var lim = parseInt(params.get("limit"), 10);
      if (!isNaN(lim) && lim > 0) {
        state.limit = lim;
      }
    }

    if (params.get("query")) {
      state.searchQuery = params.get("query");
    } else if (params.get("search")) {
      state.searchQuery = params.get("search");
    }

    if (params.get("orientation")) {
      productCardOrientation =
        params.get("orientation") === "horizontal" ? "horizontal" : "vertical";
    }

    if (params.get("price")) {
      var priceParts = params.get("price").split(",");
      if (priceParts.length === 2) {
        state.priceMin = parseFloat(priceParts[0]) || 0;
        state.priceMax = parseFloat(priceParts[1]) || 0;
      }
    }

    // Attribute filters — any key that isn't a reserved param
    var reserved = [
      "sort",
      "limit",
      "price",
      "query",
      "search",
      "orientation",
      "new",
      "featured",
      "mode",
      "page",
      "locale",
      "suggest",
      "image-search",
    ];
    params.forEach(function (value, key) {
      // Strip brackets if present (e.g. "color[]" -> "color")
      var cleanKey = key.endsWith("[]") ? key.slice(0, -2) : key;

      if (cleanKey && reserved.indexOf(cleanKey) === -1 && value) {
        var vals = value
          .split(",")
          .map(function (v) {
            return parseInt(v, 10);
          })
          .filter(function (v) {
            return !isNaN(v);
          });

        if (!state.filters[cleanKey]) {
          state.filters[cleanKey] = [];
        }

        vals.forEach(function (v) {
          if (state.filters[cleanKey].indexOf(v) === -1) {
            state.filters[cleanKey].push(v);
          }
        });
      }
    });
  }

  function buildQueryParams(append) {
    var params = new URLSearchParams();

    // Preserve existing non-filter URL keys (e.g. new=1, featured=1, locale)
    var existing = new URLSearchParams(window.location.search);
    var filterKeys = Object.keys(state.filters);
    
    var reserved = [
      "sort",
      "limit",
      "price",
      "query",
      "search",
      "orientation",
      "new",
      "featured",
      "mode",
      "page",
      "locale",
      "suggest",
      "image-search",
    ];

    existing.forEach(function (value, key) {
      // Keep structural params that aren't filter/sort/search overrides
      var cleanKey = key.endsWith("[]") ? key.slice(0, -2) : key;
      if (
        reserved.indexOf(cleanKey) !== -1 &&
        cleanKey !== "sort" &&
        cleanKey !== "limit" &&
        cleanKey !== "price" &&
        cleanKey !== "query" &&
        cleanKey !== "search"
      ) {
        params.set(key, value);
      }
    });

    // Surface context
    if (categoryId) {
      params.set("category_id", categoryId);
    }

    if (state.searchQuery) {
      params.set("query", state.searchQuery);
      params.set("search", state.searchQuery);
    }

    // Orientation
    if (productCardOrientation) {
      params.set("orientation", productCardOrientation);
    }

    // Sort & Order (Bagisto requires separate 'sort' and 'order' params)
    if (state.sort) {
      if (state.sort.indexOf("-") !== -1) {
        var sortParts = state.sort.split("-");
        params.set("sort", sortParts[0]);
        params.set("order", sortParts[1]);
      } else {
        params.set("sort", state.sort);
      }
    }

    // Limit
    params.set("limit", String(state.limit));

    // Price range
    var isPriceFilterActive = (state.priceMin > (state.priceMinCap || 0)) || (state.priceMaxCap > 0 && state.priceMax < state.priceMaxCap);
    if (isPriceFilterActive) {
      params.set("price", state.priceMin + "," + state.priceMax);
    }

    // Attribute filters (comma-separated list, required by mock API and Bagisto backend)
    Object.keys(state.filters).forEach(function (code) {
      var ids = state.filters[code];
      if (ids && ids.length > 0) {
        params.set(code, ids.join(","));
      }
    });

    return params;
  }

  function syncUrl() {
    var params = buildQueryParamsForUrl();
    history.pushState(
      {},
      "",
      window.location.pathname +
        (params.toString() ? "?" + params.toString() : ""),
    );
  }

  function buildQueryParamsForUrl() {
    // URL-facing params (no category_id — that comes from the route slug)
    // Also strip params injected by GoSharryTheme's v-toolbar (mode, limit)
    // so they don't pollute our URL after Vue mounts on the same page.
    var params = new URLSearchParams();
    var existing = new URLSearchParams(window.location.search);
    var filterKeys = Object.keys(state.filters);
    
    var reserved = [
      "sort",
      "limit",
      "price",
      "query",
      "search",
      "orientation",
      "new",
      "featured",
      "mode",
      "page",
      "locale",
      "suggest",
      "image-search",
    ];

    existing.forEach(function (value, key) {
      var cleanKey = key.endsWith("[]") ? key.slice(0, -2) : key;
      if (
        reserved.indexOf(cleanKey) !== -1 &&
        cleanKey !== "sort" &&
        cleanKey !== "limit" &&
        cleanKey !== "price" &&
        cleanKey !== "query" &&
        cleanKey !== "search"
      ) {
        params.set(key, value);
      }
    });

    if (state.sort) {
      params.set("sort", state.sort);
    }

    if (state.searchQuery) {
      params.set("query", state.searchQuery);
      params.set("search", state.searchQuery);
    }

    if (productCardOrientation) {
      params.set("orientation", productCardOrientation);
    }

    var isPriceFilterActive = (state.priceMin > (state.priceMinCap || 0)) || (state.priceMaxCap > 0 && state.priceMax < state.priceMaxCap);
    if (isPriceFilterActive) {
      params.set("price", state.priceMin + "," + state.priceMax);
    }

    filterKeys.forEach(function (code) {
      var ids = state.filters[code];
      if (ids && ids.length > 0) {
        params.set(code, ids.join(","));
      }
    });

    return params;
  }

  // ──────────────────────────────────────────────────────────────────────
  // Sort select
  // ──────────────────────────────────────────────────────────────────────

  function populateSortSelect() {
    var sortSelect = dom("gl-sort-select");
    if (!sortSelect) {
      return;
    }

    sortSelect.innerHTML = "";
    SORT_OPTIONS.forEach(function (opt) {
      var el = document.createElement("option");
      el.value = opt.value;
      el.textContent = t(opt.i18nKey, opt.value);
      if (state.sort === opt.value) {
        el.selected = true;
      }
      sortSelect.appendChild(el);
    });

    // Default to first option if no sort in URL
    if (!state.sort && SORT_OPTIONS.length > 0) {
      state.sort = SORT_OPTIONS[0].value;
      sortSelect.value = state.sort;
    }
  }

  function wireSortSelect() {
    var sortSelect = dom("gl-sort-select");
    if (!sortSelect) {
      return;
    }

    sortSelect.addEventListener("change", function () {
      state.sort = this.value;
      syncUrl();
      fetchProducts(false);
    });
  }

  function getSkeletonCardHtml(orientation) {
    var orient = orientation === "horizontal" ? "horizontal" : "vertical";
    return (
      '<div class="gl-product-card rounded-3xl gl-product-card-custom gl-product-card--' +
      orient +
      ' gl-product-card-' +
      orient +
      '-custom gl-product-card--loading" aria-hidden="true">' +
      '<div class="gl-product-card-image">' +
      '<div class="gl-product-placeholder gl-skeleton"></div>' +
      '</div>' +
      '<div class="gl-product-card-body">' +
      '<div class="gl-product-card-header flex items-center justify-start gap-2">' +
      '<div class="gl-skeleton-rating">' +
      '<div class="gl-skeleton gl-skeleton-star"></div>' +
      '<div class="gl-skeleton gl-skeleton-star"></div>' +
      '<div class="gl-skeleton gl-skeleton-star"></div>' +
      '<div class="gl-skeleton gl-skeleton-star"></div>' +
      '<div class="gl-skeleton gl-skeleton-star"></div>' +
      '</div>' +
      '</div>' +
      '<div class="gl-skeleton gl-skeleton-title"></div>' +
      '<div class="gl-skeleton gl-skeleton-description"></div>' +
      '<div class="button-price-wrap flex items-center justify-between gap-2 w-full flex-wrap">' +
      '<div class="gl-skeleton gl-skeleton-button"></div>' +
      '<div class="gl-product-card-price vertical-price gl-product-card-price-skeleton">' +
      '<div class="gl-skeleton gl-skeleton-price"></div>' +
      '<div class="gl-skeleton gl-skeleton-price-original"></div>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>'
    );
  }

  function renderSkeletonGrid(gridEl, count, orientation) {
    if (!gridEl) {
      return;
    }
    var skeletonCount = count && count > 0 ? Math.min(count, 12) : 8;
    var html = "";
    var singleCard = getSkeletonCardHtml(orientation);
    for (var i = 0; i < skeletonCount; i++) {
      html += singleCard;
    }
    gridEl.innerHTML = html;
  }

  function wireProductSearch() {
    var searchForm = dom("gl-catalog-search-form");
    var searchInput = dom("gl-catalog-search");
    if (!searchInput) {
      return;
    }

    searchInput.value = state.searchQuery || "";
    lastSearchQuery = String(searchInput.value || "").trim();

    if (searchForm) {
      searchForm.addEventListener("submit", function (event) {
        event.preventDefault();
        clearTimeout(searchDebounceTimer);
        var val = String(searchInput.value || "").trim();
        if (val !== lastSearchQuery) {
          applySearchQuery(val);
        }
      });
    }

    // Native clear button (x) or search event
    searchInput.addEventListener("search", function () {
      clearTimeout(searchDebounceTimer);
      var val = String(this.value || "").trim();
      if (val !== lastSearchQuery) {
        applySearchQuery(val);
      }
    });

    searchInput.addEventListener("input", function () {
      clearTimeout(searchDebounceTimer);
      var val = String(this.value || "").trim();

      // Don't trigger if query hasn't changed
      if (val === lastSearchQuery) {
        return;
      }

      // Avoid single-character query spam; search when cleared (0) or >= 2 chars
      if (val.length === 1) {
        return;
      }

      searchDebounceTimer = setTimeout(function () {
        applySearchQuery(val);
      }, 400);
    });
  }

  function applySearchQuery(value) {
    var val = String(value || "").trim();
    if (val === lastSearchQuery) {
      return;
    }
    lastSearchQuery = val;
    state.searchQuery = val;
    state.nextUrl = null;
    syncUrl();
    fetchProducts(false);
  }

  // ──────────────────────────────────────────────────────────────────────
  // Fetch products
  // ──────────────────────────────────────────────────────────────────────

  function fetchProducts(append) {
    console.log("%c[ProductGrid:fetchProducts:INVOKED]", "color:#8b5cf6;font-weight:bold;", {
      append: append,
      isLoading: state.isLoading,
      fetchSeq: fetchSeq,
    });

    // Append (Load More) blocks if already loading; replace always proceeds.
    if (append && state.isLoading) {
      return;
    }

    var mySeq = append ? fetchSeq : ++fetchSeq;
    state.isLoading = true;
    setGridLoading(true);

    var loadMoreBtn = dom("gl-load-more");
    if (append && loadMoreBtn) {
      loadMoreBtn.disabled = true;
      loadMoreBtn.setAttribute("aria-busy", "true");
      loadMoreBtn.dataset.loading = "true";
    }

    var gridEl = dom("gl-products-grid");
    if (!append && gridEl) {
      renderSkeletonGrid(gridEl, state.limit || 8, productCardOrientation);
    }

    var targetUrl = append && state.nextUrl ? state.nextUrl : null;
    var params = append && state.nextUrl ? null : buildQueryParams(append);
    var cacheKey = targetUrl || (apiProducts + "?" + (params ? params.toString() : ""));

    console.log(
      "%c[ProductGrid:fetchProducts:start]",
      "color:#0284c7;font-weight:bold;",
      {
        append: append,
        url: targetUrl || apiProducts,
        params: params ? paramsToObject(params) : null,
        cacheKey: cacheKey,
        isCached: productsCache.has(cacheKey),
      }
    );

    var fetchPromise;
    if (!append && productsCache.has(cacheKey)) {
      fetchPromise = Promise.resolve(productsCache.get(cacheKey));
    } else {
      fetchPromise = targetUrl
        ? apiClient.get(targetUrl)
        : apiClient.get(apiProducts, paramsToObject(params));
    }

    fetchPromise
      .then(function (response) {
        if (!append && mySeq !== fetchSeq) {
          return;
        } // stale — discard

        // Cache successful response in memory (cap cache size)
        if (!append && response && response.data && productsCache.size < 50) {
          productsCache.set(cacheKey, response);
        }

        var products = [];
        if (Array.isArray(response)) {
          products = response;
        } else if (response && Array.isArray(response.data)) {
          products = response.data;
        } else if (response && response.data && Array.isArray(response.data.data)) {
          products = response.data.data;
        }

        var links = (response && response.links) || (response && response.data && response.data.links) || {};
        var meta = (response && response.meta) || (response && response.data && response.data.meta) || {};

        console.log(
          "%c[ProductGrid:fetchProducts:success]",
          "color:#16a34a;font-weight:bold;",
          {
            rawResponse: response,
            normalizedProductsCount: products.length,
            productsList: products,
            links: links,
            meta: meta,
          }
        );

        state.nextUrl = links.next || null;
        state.totalCount = meta.total !== undefined ? meta.total : products.length;

        syncPriceRangeFromProducts(products, append);

        var isPriceActive = state.priceMin > 0 || (state.priceMaxCap > 0 && state.priceMax < state.priceMaxCap);
        var displayProducts = products;
        if (isPriceActive && Array.isArray(products)) {
          displayProducts = products.filter(function (p) {
            var pv = extractProductPrice(p);
            if (isNaN(pv)) return true;
            if (state.priceMin > 0 && pv < state.priceMin) return false;
            if (state.priceMax > 0 && pv > state.priceMax) return false;
            return true;
          });
          if (!append) {
            state.totalCount = displayProducts.length;
          }
        }

        if (append) {
          state.loadedCount += displayProducts.length;
          return appendProductCards(displayProducts);
        } else {
          state.loadedCount = displayProducts.length;
          return replaceProductCards(displayProducts);
        }
      })
      .then(function () {
        if (!append && mySeq !== fetchSeq) {
          return;
        }

        updateToolbarCount();
        updateLoadMoreBtn();
      })
      .catch(function (err) {
        if (!append && mySeq !== fetchSeq) {
          return;
        }
        console.error("%c[ProductGrid:fetchProducts:ERROR]", "background:red;color:white;font-weight:bold;padding:2px 6px;border-radius:4px;", err);
        if (!append) {
          showEmptyState();
        }
      })
      .finally(function () {
        if (!append && mySeq !== fetchSeq) {
          return;
        }
        state.isLoading = false;
        setGridLoading(false);
        if (loadMoreBtn) {
          loadMoreBtn.disabled = false;
          loadMoreBtn.removeAttribute("aria-busy");
          loadMoreBtn.dataset.loading = "false";
        }
        if (storefrontActions && storefrontActions.hydrateActionButtons) {
          storefrontActions.hydrateActionButtons();
        }
        if (storefrontActions && storefrontActions.loadWishlistState) {
          storefrontActions.loadWishlistState();
        }
        if (storefrontActions && storefrontActions.loadCompareState) {
          storefrontActions.loadCompareState();
        }
        console.log(
          "%c[ProductGrid:fetchProducts:finally]",
          "color:#6b7280;",
          {
            isLoading: state.isLoading,
            loadedCount: state.loadedCount,
            totalCount: state.totalCount,
            gridLoadingAttr: dom("gl-products-grid") ? dom("gl-products-grid").dataset.loading : null,
          }
        );
      });
  }

  function paramsToObject(urlSearchParams) {
    if (!urlSearchParams) {
      return {};
    }
    var obj = {};
    urlSearchParams.forEach(function (value, key) {
      obj[key] = value;
    });
    return obj;
  }

  function setGridLoading(loading) {
    var gridEl = dom("gl-products-grid");
    if (!gridEl) {
      return;
    }
    gridEl.dataset.loading = loading ? "true" : "false";
    gridEl.setAttribute("aria-busy", loading ? "true" : "false");
  }

  function replaceProductCards(products) {
    var gridEl = dom("gl-products-grid");
    if (!gridEl) {
      console.warn("[ProductGrid:replaceProductCards] gridEl #gl-products-grid NOT found!");
      return Promise.resolve();
    }

    console.log(
      "%c[ProductGrid:replaceProductCards]",
      "color:#9333ea;font-weight:bold;",
      {
        productsCount: products ? products.length : 0,
        gridEl: gridEl,
      }
    );

    if (!products || products.length === 0) {
      console.log("[ProductGrid:replaceProductCards] Zero products -> showEmptyState()");
      showEmptyState();
      return Promise.resolve();
    }

    return fetchProductCardHtml(products).then(function (htmlList) {
      console.log(
        "%c[ProductGrid:replaceProductCards:rendered]",
        "color:#16a34a;font-weight:bold;",
        {
          cardsHtmlCount: htmlList ? htmlList.length : 0,
        }
      );
      if (!htmlList || htmlList.length === 0) {
        var fallbackHtml = products.map(buildClientCardFallback).filter(Boolean).join("");
        if (fallbackHtml) {
          gridEl.innerHTML = fallbackHtml;
          hydrateProductCardPrices(gridEl);
          return;
        }
        showEmptyState();
        return;
      }
      gridEl.innerHTML = htmlList.join("");
      hydrateProductCardPrices(gridEl);
    }).catch(function(err) {
      console.warn("[ProductGrid:replaceProductCards:CATCH]", err);
      var fallbackHtml = products.map(buildClientCardFallback).filter(Boolean).join("");
      if (fallbackHtml) {
        gridEl.innerHTML = fallbackHtml;
        hydrateProductCardPrices(gridEl);
      } else {
        showEmptyState();
      }
    });
  }

  function appendProductCards(products) {
    var gridEl = dom("gl-products-grid");
    if (!gridEl || !products || products.length === 0) {
      return Promise.resolve();
    }

    return fetchProductCardHtml(products).then(function (htmlList) {
      htmlList.forEach(function (html) {
        var div = document.createElement("div");
        div.innerHTML = html;
        var card = div.firstElementChild;
        if (card) {
          gridEl.appendChild(card);
        }
      });
      hydrateProductCardPrices(gridEl);
    });
  }

  function buildClientCardFallback(p) {
    if (!p) return "";
    return buildProductCardHtml(p, {
      addToCartUrl: section.dataset.apiCart || "/api/checkout/cart",
      wishlistUrl: section.dataset.apiWishlistStore || "/api/customers/account/wishlist",
      wishlistIndexUrl: section.dataset.apiWishlistIndex || "/api/customers/account/wishlist",
      compareUrl: section.dataset.apiCompareStore || "/api/compare",
      compareIndexUrl: section.dataset.apiCompareIndex || "/api/compare",
      compareDestroyUrl: section.dataset.apiCompareDestroy || "/api/compare",
      addToCartLabel: t("add_to_cart", "Add to Cart"),
      addToWishlistLabel: t("add_to_wishlist", "Add to Wishlist"),
      removeFromWishlistLabel: t("remove_from_wishlist", "Remove from Wishlist"),
      addToCompareLabel: t("add_to_compare", "Add to Compare"),
      removeFromCompareLabel: t("remove_from_compare", "Remove from Compare"),
      saleLabel: t("sale", "Sale"),
      newLabel: t("new", "New"),
      quickViewLabel: t("quick_view", "Quick View"),
      cardClass: productCardOrientation === "horizontal" ? "gl-product-card-horizontal-custom" : "gl-product-card-vertical-custom",
      imageFit: productCardImageFit,
      bgStyle: productCardBgStyle,
      showActions: true,
    });
  }

  function fetchProductCardHtml(products) {
    if (!products || products.length === 0) {
      return Promise.resolve([]);
    }

    var orientationKey = (productCardOrientation || "vertical") + "_" + (productCardImageFit || "cover") + "_" + (productCardBgStyle || "partial");
    var missingIds = [];

    products.forEach(function (p) {
      var id = p && (p.id || p.product_id);
      if (id) {
        var key = id + "_" + orientationKey;
        if (!cardHtmlCache.has(key)) {
          missingIds.push(id);
        }
      }
    });

    // If all cards are already cached, return immediately with zero network delay
    if (missingIds.length === 0) {
      console.log("[ProductGrid:fetchProductCardHtml] All cards cached in memory. Serving instantly.");
      var cachedList = products
        .map(function (p) {
          var id = p && (p.id || p.product_id);
          return cardHtmlCache.get(id + "_" + orientationKey) || buildClientCardFallback(p);
        })
        .filter(function (html) {
          return html && html.trim();
        });
      return Promise.resolve(cachedList);
    }

    // If no server-side HTML batch endpoint is provided, use high-speed client card builder
    if (!apiProductCardHtml) {
      console.log("[ProductGrid:fetchProductCardHtml] No apiProductCardHtml endpoint. Using client card builder fallback.");
      var clientCards = products.map(function (p) {
        var id = p && (p.id || p.product_id);
        var html = buildClientCardFallback(p);
        if (id && html) {
          cardHtmlCache.set(id + "_" + orientationKey, html);
        }
        return html;
      }).filter(Boolean);
      return Promise.resolve(clientCards);
    }

    var query = {};
    missingIds.forEach(function (id, index) {
      query["ids[" + index + "]"] = id;
    });
    query.orientation = productCardOrientation;
    query.actions = productCardActions;
    if (productCardImageFit) {
      query.image_fit = productCardImageFit;
    }
    if (productCardBgStyle) {
      query.bg_style = productCardBgStyle;
    }

    console.log("[ProductGrid:fetchProductCardHtml] Fetching batch HTML from:", apiProductCardHtml, query);

    return apiClient
      .get(apiProductCardHtml, query)
      .then(function (response) {
        var map = response && response.data ? response.data : {};
        console.log("[ProductGrid:fetchProductCardHtml] Batch response map keys:", Object.keys(map));

        Object.keys(map).forEach(function (idStr) {
          if (map[idStr]) {
            cardHtmlCache.set(idStr + "_" + orientationKey, map[idStr]);
          }
        });

        return products
          .map(function (p) {
            var id = p && (p.id || p.product_id);
            return cardHtmlCache.get(id + "_" + orientationKey) || map[String(id)] || buildClientCardFallback(p);
          })
          .filter(function (html) {
            return html && html.trim();
          });
      })
      .catch(function (err) {
        console.warn("[ProductGrid:fetchProductCardHtml] Batch HTML fetch failed, falling back to client builder:", err);
        return products.map(buildClientCardFallback).filter(Boolean);
      });
  }

  function showEmptyState() {
    var gridEl = dom("gl-products-grid");
    if (!gridEl) {
      return;
    }

    var rootEl = document.querySelector("[data-gl-product-grid]");
    var customImage = rootEl
      ? (rootEl.getAttribute("data-no-products-image") || rootEl.getAttribute("data-empty-image"))
      : null;

    var iconHtml = "";
    if (customImage && customImage.trim() !== "") {
      iconHtml =
        '<img src="' +
        escHtml(customImage.trim()) +
        '" alt="' +
        escHtml(t("no_products", "No products found.")) +
        '" class="gl-no-products-img" style="max-width: clamp(17.5rem, 13.2908rem + 17.9592vw, 31.25rem); height: auto; margin: 0 auto 1.25rem auto; display: block; object-fit: contain;" />';
    } else {
      iconHtml =
        '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">' +
        '<path d="M20 7H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/>' +
        '<path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>' +
        '</svg>';
    }

    gridEl.innerHTML =
      '<div class="gl-no-products">' +
      iconHtml +
      "<p style='font-size: clamp(1.125rem, 1.0102rem + 0.4898vw, 1.5rem);'>" +
      t("no_products", "No products found.") +
      "</p>" +
      "</div>";
  }

  function updateToolbarCount() {
    var toolbarCount = dom("gl-toolbar-count");
    if (!toolbarCount) {
      return;
    }
    var showing = t("showing", "Showing");
    var of = t("of", "of");
    var products = t("products", "Products");
    toolbarCount.textContent =
      showing +
      " " +
      state.loadedCount +
      " " +
      of +
      " " +
      state.totalCount +
      " " +
      products;
    toolbarCount.style.visibility = "visible";
  }

  function updateLoadMoreBtn() {
    var loadMoreBtn = dom("gl-load-more");
    if (!loadMoreBtn) {
      return;
    }
    if (state.nextUrl && state.loadedCount < state.totalCount) {
      loadMoreBtn.style.display = "inline-flex";
      loadMoreBtn.disabled = false;
    } else {
      loadMoreBtn.style.display = "none";
    }
  }

  // ──────────────────────────────────────────────────────────────────────
  // Fetch filters
  // ──────────────────────────────────────────────────────────────────────

  function fetchFilters() {
    console.log("%c[ProductGrid:fetchFilters:start]", "color:#0284c7;font-weight:bold;", {
      hasFilterGroupsDom: !!dom("gl-filter-groups"),
      apiAttributes: apiAttributes,
      apiMaxPrice: apiMaxPrice,
    });

    if (!dom("gl-filter-groups") || !apiAttributes) {
      return;
    }

    // Fetch filter attributes for the current category
    var filterParams = {};

    apiClient
      .get(apiAttributes, filterParams)
      .then(function (response) {
        var attributes = response && response.data ? response.data : [];
        console.log("[ProductGrid:fetchFilters] Attributes received:", attributes);

        // Check if price filter attribute is actually active and configured for this category in the dashboard
        var priceAttrFromApi = attributes.find(function (attr) {
          return attr.type === "price" || attr.code === "price";
        });

        var pricePromise = (priceAttrFromApi && apiMaxPrice)
          ? fetchPriceMax(priceAttrFromApi)
          : Promise.resolve({
              attr: priceAttrFromApi || { id: "price", code: "price", type: "price" },
              minPrice: state.productsPriceMin || 0,
              maxPrice: state.priceMaxCap || state.productsPriceMax || 0,
              type: "price",
            });

        // Exclude price attribute from options fetching since price uses range slider
        var nonPriceAttributes = attributes.filter(function (attr) {
          return attr.type !== "price" && attr.code !== "price";
        });

        var attrPromises = nonPriceAttributes.map(function (attr) {
          return fetchAttributeOptions(attr);
        });

        return Promise.all([pricePromise, Promise.all(attrPromises)]);
      })
      .then(function (results) {
        var priceResult = results[0];
        var attrResults = results[1] || [];
        var allGroups = [];

        if (priceResult) {
          if (priceResult.maxPrice <= 0) {
            priceResult.maxPrice = state.productsPriceMax > 0 ? state.productsPriceMax : 500;
            priceResult.minPrice = state.productsPriceMin >= 0 ? state.productsPriceMin : 0;
          }
          if (state.priceMaxCap === 0) {
            state.priceMaxCap = priceResult.maxPrice;
          }
          if (state.priceMax === 0) {
            state.priceMax = state.priceMaxCap;
          }
          allGroups.push(priceResult);
        }

        attrResults.forEach(function (group) {
          if (group && group.options && group.options.length > 0) {
            allGroups.push(group);
          }
        });

        console.log("[ProductGrid:fetchFilters:done] Filter groups ready:", allGroups);

        if (allGroups.length === 0) {
          renderNoFilters();
        } else {
          renderFilterGroups(allGroups);
        }
      })
      .catch(function (err) {
        console.warn("[ProductGrid:fetchFilters:error]", err);
        var fallbackMax = state.priceMaxCap || state.productsPriceMax || 500;
        var fallbackMin = state.productsPriceMin >= 0 ? state.productsPriceMin : 0;
        if (state.priceMaxCap === 0) state.priceMaxCap = fallbackMax;
        if (state.priceMax === 0) state.priceMax = state.priceMaxCap;
        renderFilterGroups([
          {
            attr: { id: "price", code: "price", type: "price" },
            minPrice: fallbackMin,
            maxPrice: fallbackMax,
            type: "price",
          },
        ]);
      });
  }

  function fetchAttributeOptions(attr) {
    var optionsUrl = apiAttributes + "/" + attr.id + "/options";
    return apiClient
      .get(optionsUrl, { page: 1 })
      .then(function (response) {
        var options = response && response.data ? response.data : [];
        var meta = response && response.meta ? response.meta : {};
        return {
          attr: attr,
          options: options,
          hasMore: meta.last_page && meta.last_page > 1,
          nextPage: 2,
          type: "select",
        };
      })
      .catch(function () {
        return { attr: attr, options: [], hasMore: false, type: "select" };
      });
  }

  function fetchPriceMax(attr) {
    var maxUrl = apiMaxPrice + (categoryId ? "/" + categoryId : "");
    return apiClient
      .get(maxUrl)
      .then(function (response) {
        var maxPrice =
          response && response.data && response.data.max_price
            ? parseFloat(response.data.max_price)
            : 0;
        state.priceMaxCap = maxPrice;

        // If no price filter in URL yet, set max from API
        if (state.priceMax === 0 && maxPrice > 0) {
          state.priceMax = maxPrice;
        }

        return {
          attr: attr,
          maxPrice: maxPrice,
          type: "price",
        };
      })
      .catch(function () {
        return { attr: attr, maxPrice: 0, type: "price" };
      });
  }

  function renderFilterGroups(groups) {
    var filterGroups = dom("gl-filter-groups");
    if (!filterGroups) {
      return;
    }

    filterGroups.innerHTML = "";

    groups.forEach(function (group) {
      if (!group || !group.attr) {
        return;
      }

      var groupEl = document.createElement("div");
      groupEl.className = "gl-filter-group all-group";

      if (group.type === "price") {
        groupEl.innerHTML = renderPriceFilterGroup(group);
        filterGroups.appendChild(groupEl);
        wirePriceSlider(groupEl, group);
      } else {
        groupEl.innerHTML = renderCheckboxFilterGroup(group);
        filterGroups.appendChild(groupEl);
        wireCheckboxGroup(groupEl, group);
        wireShowMore(groupEl, group);
      }

      // Wire toggle functionality for all filter groups
      wireFilterToggle(groupEl);
    });
  }

  function renderNoFilters() {
    var filterGroups = dom("gl-filter-groups");
    if (!filterGroups) {
      return;
    }
    filterGroups.innerHTML =
      '<div class="gl-filter-empty"><p>' +
      escHtml(t("no_filters", "No filters available.")) +
      "</p></div>";
  }

  // ── Checkbox filter group ──────────────────────────────────────────────

  function renderCheckboxFilterGroup(group) {
    var attr = group.attr;
    var options = group.options || [];
    var activeIds = state.filters[attr.code] || [];

    var isColor = attr.swatch_type === "color" || attr.code === "color";
    var isSize = attr.swatch_type === "text" || attr.code === "size";

    var optionsHtml = options
      .map(function (opt) {
        var checked = activeIds.indexOf(opt.id) !== -1 ? " checked" : "";
        var countHtml = opt.count !== undefined ? ' <span class="gl-filter-count">(' + opt.count + ')</span>' : "";
        var optName = getOptionName(opt);

        if (isColor) {
          var swatchStyle = getSwatchStyle(opt);
          var titleText = optName + (opt.count !== undefined ? ' (' + opt.count + ')' : '');
          return (
            '<li class="gl-filter-option gl-filter-option-swatch" title="' + escHtml(titleText) + '">' +
            '<label class="gl-filter-swatch-label">' +
            '<input type="checkbox" class="gl-filter-checkbox sr-only"' +
            ' data-attr-code="' + escHtml(attr.code) + '"' +
            ' data-option-id="' + opt.id + '"' +
            checked + '>' +
            '<span class="gl-swatch-color" style="' + swatchStyle + '"></span>' +
            '</label>' +
            '</li>'
          );
        } else if (isSize) {
          var titleText = optName + (opt.count !== undefined ? ' (' + opt.count + ')' : '');
          return (
            '<li class="gl-filter-option gl-filter-option-chip" title="' + escHtml(titleText) + '">' +
            '<label class="gl-filter-chip-label">' +
            '<input type="checkbox" class="gl-filter-checkbox sr-only"' +
            ' data-attr-code="' + escHtml(attr.code) + '"' +
            ' data-option-id="' + opt.id + '"' +
            checked + '>' +
            '<span class="gl-filter-chip-text">' + escHtml(optName) + '</span>' +
            '</label>' +
            '</li>'
          );
        } else {
          return (
            '<li class="gl-filter-option">' +
            '<label class="gl-filter-label">' +
            '<input type="checkbox" class="gl-filter-checkbox"' +
            ' data-attr-code="' + escHtml(attr.code) + '"' +
            ' data-option-id="' + opt.id + '"' +
            checked + '>' +
            '<span>' + escHtml(optName) + '</span>' +
            countHtml +
            '</label>' +
            '</li>'
          );
        }
      })
      .join("");

    var showMoreHtml = group.hasMore
      ? '<button type="button" class="gl-filter-show-more" data-attr-id="' +
        attr.id +
        '" data-next-page="2">' +
        escHtml(t("show_more_options", "Show more")) +
        "</button>"
      : "";

    var groupClasses = "gl-filter-group";
    if (isColor) {
      groupClasses += " gl-filter-group-swatches";
    } else if (isSize) {
      groupClasses += " gl-filter-group-chips";
    }

    var listClasses = "gl-filter-group-list";
    if (isColor) {
      listClasses += " gl-filter-group-list-swatches";
    } else if (isSize) {
      listClasses += " gl-filter-group-list-chips";
    }

    return (
      '<div class="gl-filter-group-header">' +
      '<h3 class="gl-filter-group-title">' +
      escHtml(attr.name) +
      "</h3>" +
      '<button type="button" class="gl-filter-toggle" aria-label="Toggle filter group">' +
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
      '<path d="M6 9l6 6 6-6"></path>' +
      "</svg>" +
      "</button>" +
      "</div>" +
      '<ul class="' + listClasses + '">' +
      optionsHtml +
      "</ul>" +
      showMoreHtml
    );
  }

  function wireCheckboxGroup(groupEl, group) {
    groupEl
      .querySelectorAll(".gl-filter-checkbox")
      .forEach(function (checkbox) {
        checkbox.addEventListener("change", function () {
          var code = this.dataset.attrCode;
          var optionId = parseInt(this.dataset.optionId, 10);
          var current = state.filters[code] ? state.filters[code].slice() : [];

          if (this.checked) {
            if (current.indexOf(optionId) === -1) {
              current.push(optionId);
            }
          } else {
            current = current.filter(function (id) {
              return id !== optionId;
            });
          }

          if (current.length > 0) {
            state.filters[code] = current;
          } else {
            delete state.filters[code];
          }

          updateClearFiltersVisibility();
          syncUrl();
          fetchProducts(false);
        });
      });
  }

  function wireShowMore(groupEl, group) {
    var btn = groupEl.querySelector(".gl-filter-show-more");
    if (!btn) {
      return;
    }

    btn.addEventListener("click", function () {
      var attrId = this.dataset.attrId;
      var nextPage = parseInt(this.dataset.nextPage, 10) || 2;
      var btnEl = this;

      var optionsUrl = apiAttributes + "/" + attrId + "/options";
      apiClient
        .get(optionsUrl, { page: nextPage })
        .then(function (response) {
          var newOptions = response && response.data ? response.data : [];
          var meta = response && response.meta ? response.meta : {};
          var activeIds = state.filters[group.attr.code] || [];
          var list = groupEl.querySelector(".gl-filter-group-list");

          var isColor = group.attr.swatch_type === "color" || group.attr.code === "color";
          var isSize = group.attr.swatch_type === "text" || group.attr.code === "size";

          newOptions.forEach(function (opt) {
            var checked = activeIds.indexOf(opt.id) !== -1 ? " checked" : "";
            var li = document.createElement("li");
            var countHtml = opt.count !== undefined ? ' <span class="gl-filter-count">(' + opt.count + ')</span>' : "";
            var optName = getOptionName(opt);

            if (isColor) {
              li.className = "gl-filter-option gl-filter-option-swatch";
              var titleText = optName + (opt.count !== undefined ? ' (' + opt.count + ')' : '');
              li.title = titleText;
              var swatchStyle = getSwatchStyle(opt);
              li.innerHTML =
                '<label class="gl-filter-swatch-label">' +
                '<input type="checkbox" class="gl-filter-checkbox sr-only"' +
                ' data-attr-code="' + escHtml(group.attr.code) + '"' +
                ' data-option-id="' + opt.id + '"' +
                checked + '>' +
                '<span class="gl-swatch-color" style="' + swatchStyle + '"></span>' +
                '</label>';
            } else if (isSize) {
              li.className = "gl-filter-option gl-filter-option-chip";
              var titleText = optName + (opt.count !== undefined ? ' (' + opt.count + ')' : '');
              li.title = titleText;
              li.innerHTML =
                '<label class="gl-filter-chip-label">' +
                '<input type="checkbox" class="gl-filter-checkbox sr-only"' +
                ' data-attr-code="' + escHtml(group.attr.code) + '"' +
                ' data-option-id="' + opt.id + '"' +
                checked + '>' +
                '<span class="gl-filter-chip-text">' + escHtml(optName) + '</span>' +
                '</label>';
            } else {
              li.className = "gl-filter-option";
              li.innerHTML =
                '<label class="gl-filter-label">' +
                '<input type="checkbox" class="gl-filter-checkbox"' +
                ' data-attr-code="' + escHtml(group.attr.code) + '"' +
                ' data-option-id="' + opt.id + '"' +
                checked + '>' +
                '<span>' + escHtml(optName) + '</span>' +
                countHtml +
                '</label>';
            }
            wireCheckboxGroup(li, group);
            if (list) {
              list.appendChild(li);
            }
          });

          var hasMore = meta.last_page && nextPage < meta.last_page;
          if (hasMore) {
            btnEl.dataset.nextPage = String(nextPage + 1);
          } else {
            btnEl.remove();
          }
        })
        .catch(function () {
          btnEl.remove();
        });
    });
  }
function wireFilterToggle(groupEl) {
  var toggleBtn = groupEl.querySelector(".gl-filter-toggle");
  if (!toggleBtn) {
    return;
  }

  // Ensure an explicit initial state so the first click behaves correctly
  if (!groupEl.classList.contains("expanded") && !groupEl.classList.contains("collapsed")) {
    groupEl.classList.add("expanded"); // or "collapsed", matching your default CSS
  }

  toggleBtn.addEventListener("click", function () {
    var isExpanded = groupEl.classList.contains("expanded");
    var list = groupEl.querySelector(".gl-filter-group-list");
    var priceWrap = groupEl.querySelector(".gl-price-slider-wrap");
    var showMoreBtn = groupEl.querySelector(".gl-filter-show-more");
    var arrow = toggleBtn.querySelector("svg");

    if (isExpanded) {
      groupEl.classList.remove("expanded");
      groupEl.classList.add("collapsed");
      if (list) list.style.display = "none";
      if (priceWrap) priceWrap.style.display = "none";
      if (showMoreBtn) showMoreBtn.style.display = "none";
      if (arrow) arrow.style.transform = "rotate(0deg)";
    } else {
      groupEl.classList.remove("collapsed");
      groupEl.classList.add("expanded");
      if (list) list.style.display = "block";
      if (priceWrap) priceWrap.style.display = "block";
      if (showMoreBtn) showMoreBtn.style.display = "inline-block";
      if (arrow) arrow.style.transform = "rotate(180deg)";
    }
  });
}

  // ── Price range filter ─────────────────────────────────────────────────

  function extractProductPrice(p) {
    if (!p || typeof p !== "object") return NaN;
    var candidates = [p.sale_price, p.special_price, p.final_price, p.price, p.min_price];
    for (var i = 0; i < candidates.length; i++) {
      var v = candidates[i];
      if (v !== null && v !== undefined && v !== "") {
        var n = typeof v === "number" ? v : parseFloat(String(v).replace(/[^\d.]/g, ""));
        if (!isNaN(n) && n > 0) return n;
      }
    }
    if (p.formatted_price) {
      var fn = parseFloat(String(p.formatted_price).replace(/[^\d.]/g, ""));
      if (!isNaN(fn) && fn > 0) return fn;
    }
    return NaN;
  }

  function getPriceCurrency() {
    var isRtl = document.documentElement.dir === "rtl" || document.body.dir === "rtl";
    return t("currency", isRtl ? "ر.س" : "SAR");
  }

  function syncPriceRangeFromProducts(products, append) {
    if (!Array.isArray(products) || products.length === 0) return;
    var prices = products.map(extractProductPrice).filter(function (n) {
      return !isNaN(n) && n > 0;
    });
    if (prices.length === 0) return;

    var pMin = Math.floor(Math.min.apply(null, prices));
    var pMax = Math.ceil(Math.max.apply(null, prices));

    if (append && state.productsPriceMax > 0) {
      pMin = Math.min(state.productsPriceMin, pMin);
      pMax = Math.max(state.productsPriceMax, pMax);
    }

    state.productsPriceMin = pMin;
    state.productsPriceMax = pMax;

    // Only auto-adjust slider bounds when user hasn't actively filtered by price
    var isPriceActive = state.priceMin > 0 || (state.priceMaxCap > 0 && state.priceMax < state.priceMaxCap);
    if (!isPriceActive && pMax > 0) {
      state.priceMinCap = 0;
      state.priceMaxCap = pMax;
      state.priceMin = 0;
      state.priceMax = pMax;

      var sliderEl = document.getElementById("gl-price-slider");
      var rangeMin = document.getElementById("gl-range-min");
      var rangeMax = document.getElementById("gl-range-max");
      if (sliderEl && rangeMin && rangeMax) {
        sliderEl.dataset.minCap = "0";
        sliderEl.dataset.cap = String(pMax);
        rangeMin.min = "0";
        rangeMin.max = String(pMax);
        rangeMin.value = "0";
        rangeMax.min = "0";
        rangeMax.max = String(pMax);
        rangeMax.value = String(pMax);
        if (typeof sliderEl._refreshFill === "function") {
          sliderEl._refreshFill();
        }
      }
    }
  }

  function renderPriceFilterGroup(group) {
    var minCap = 0;
    var cap = group.maxPrice || state.priceMaxCap || 500;
    if (cap <= 0) cap = 500;
    var cMin = state.priceMin > 0 ? state.priceMin : 0;
    var cMax = state.priceMax > 0 && state.priceMax <= cap ? state.priceMax : cap;
    var currency = getPriceCurrency();
    var titleText = t("price_range", "") || t("price_range_fallback", document.documentElement.dir === "rtl" ? "حدود التكلفة" : "Price Range");

    return (
      '<div class="gl-filter-group-header">' +
      '<h3 class="gl-filter-group-title">' +
      escHtml(titleText) +
      "</h3>" +
      '<button type="button" class="gl-filter-toggle" aria-label="Toggle filter group">' +
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
      '<path d="M6 9l6 6 6-6"></path>' +
      "</svg>" +
      "</button>" +
      "</div>" +
      '<div class="gl-price-slider-wrap">' +
      '<div class="gl-price-slider" id="gl-price-slider"' +
      ' data-min-cap="' +
      minCap +
      '" data-cap="' +
      cap +
      '">' +
      '<div class="gl-price-slider-track">' +
      '<div class="gl-price-slider-fill" id="gl-price-slider-fill"></div>' +
      "</div>" +
      '<input type="range" id="gl-range-min" min="' +
      minCap +
      '" max="' +
      cap +
      '" value="' +
      cMin +
      '" step="1" aria-label="Min price range">' +
      '<input type="range" id="gl-range-max" min="' +
      minCap +
      '" max="' +
      cap +
      '" value="' +
      cMax +
      '" step="1" aria-label="Max price range">' +
      "</div>" +
      '<div class="gl-price-slider-values">' +
      '<span class="gl-price-val" id="gl-price-val-min">' + Math.round(cMin) + ' ' + escHtml(currency) + '</span>' +
      '<span class="gl-price-val" id="gl-price-val-max">' + Math.round(cMax) + ' ' + escHtml(currency) + '</span>' +
      '</div>' +
      '</div>'
    );
  }

  function formatPrice(val) {
    // Simple formatting — mirrors formatted_price from the API (no currency symbol here)
    return Math.round(val);
  }

  function wirePriceSlider(groupEl, group) {
    var sliderEl = groupEl.querySelector("#gl-price-slider");
    var rangeMin = groupEl.querySelector("#gl-range-min");
    var rangeMax = groupEl.querySelector("#gl-range-max");
    var fillEl = groupEl.querySelector("#gl-price-slider-fill");
    
    var valMin = groupEl.querySelector("#gl-price-val-min");
    var valMax = groupEl.querySelector("#gl-price-val-max");

    if (!rangeMin || !rangeMax || !sliderEl) {
      return;
    }

    function updateFill() {
      var minCap = parseFloat(sliderEl.dataset.minCap) || 0;
      var cap = parseFloat(sliderEl.dataset.cap) || 500;
      var span = Math.max(1, cap - minCap);
      var lo = parseFloat(rangeMin.value);
      var hi = parseFloat(rangeMax.value);
      var pctLo = ((lo - minCap) / span) * 100;
      var pctHi = ((hi - minCap) / span) * 100;
      var isRtl = document.documentElement.dir === "rtl" || document.body.dir === "rtl" || getComputedStyle(sliderEl).direction === "rtl";
      if (fillEl) {
        var clampedLo = Math.max(0, Math.min(100, pctLo));
        var clampedWidth = Math.max(0, Math.min(100, pctHi - pctLo));
        if (isRtl) {
          fillEl.style.left = "auto";
          fillEl.style.right = clampedLo + "%";
        } else {
          fillEl.style.right = "auto";
          fillEl.style.left = clampedLo + "%";
        }
        fillEl.style.width = clampedWidth + "%";
      }
      var currency = getPriceCurrency();
      if (valMin) {
        valMin.textContent = Math.round(lo) + " " + currency;
      }
      if (valMax) {
        valMax.textContent = Math.round(hi) + " " + currency;
      }
    }

    sliderEl._refreshFill = updateFill;
    updateFill();

    rangeMin.addEventListener("input", function () {
      var lo = parseFloat(rangeMin.value);
      var hi = parseFloat(rangeMax.value);
      if (lo > hi) {
        rangeMin.value = hi;
        lo = hi;
      }
      updateFill();
      debouncePriceChange(lo, hi);
    });

    rangeMax.addEventListener("input", function () {
      var lo = parseFloat(rangeMin.value);
      var hi = parseFloat(rangeMax.value);
      if (hi < lo) {
        rangeMax.value = lo;
        hi = lo;
      }
      updateFill();
      debouncePriceChange(lo, hi);
    });
  }

  function debouncePriceChange(priceMin, priceMax) {
    clearTimeout(priceDebounceTimer);
    priceDebounceTimer = setTimeout(function () {
      state.priceMin = priceMin;
      state.priceMax = priceMax;
      updateClearFiltersVisibility();
      syncUrl();
      fetchProducts(false);
    }, 400);
  }

  // ── Clear filters ──────────────────────────────────────────────────────

  function wireClearFilters() {
    var clearFiltersBtnBottom = document.getElementById("gl-clear-filters-bottom");

    function clearAll() {
      // Reset filter state
      state.filters = {};
      state.priceMin = state.priceMinCap || 0;
      state.priceMax = state.priceMaxCap;

      // Uncheck all checkboxes
      var filterGroups = dom("gl-filter-groups");
      if (filterGroups) {
        filterGroups
          .querySelectorAll(".gl-filter-checkbox")
          .forEach(function (cb) {
            cb.checked = false;
          });
      }

      // Reset price slider
      var rangeMin = document.getElementById("gl-range-min");
      var rangeMax = document.getElementById("gl-range-max");
      var sliderEl = document.getElementById("gl-price-slider");
      var minCap = sliderEl
        ? parseFloat(sliderEl.dataset.minCap) || state.priceMinCap || 0
        : state.priceMinCap || 0;
      var cap = sliderEl
        ? parseFloat(sliderEl.dataset.cap) || state.priceMaxCap
        : state.priceMaxCap;

      if (rangeMin) {
        rangeMin.value = String(minCap);
      }
      if (rangeMax) {
        rangeMax.value = String(cap);
      }

      var currency = getPriceCurrency();
      var valMin = document.getElementById("gl-price-val-min");
      var valMax = document.getElementById("gl-price-val-max");
      if (valMin) {
        valMin.textContent = Math.round(minCap) + " " + currency;
      }
      if (valMax) {
        valMax.textContent = Math.round(cap) + " " + currency;
      }

      if (sliderEl && typeof sliderEl._refreshFill === "function") {
        sliderEl._refreshFill();
      }

      updateClearFiltersVisibility();
      syncUrl();
      fetchProducts(false);
    }

    if (clearFiltersBtnBottom) {
      clearFiltersBtnBottom.addEventListener("click", clearAll);
    }
  }

  function wireLoadMore() {
    var loadMoreBtn = dom("gl-load-more");
    if (!loadMoreBtn) {
      return;
    }

    loadMoreBtn.addEventListener("click", function () {
      if (state.isLoading || !state.nextUrl) {
        return;
      }
      fetchProducts(true);
    });
  }

  // ── Mobile Filter ──────────────────────────────────────────────────────

  function wireMobileFilter() {
    var mobileFilterToggle = dom("gl-mobile-filter-toggle");
    var mobileClose = dom("gl-mobile-close");
    var filterOverlay = dom("gl-filter-overlay");
    var filterSidebar = dom("gl-filter-sidebar");

    if (
      !mobileFilterToggle ||
      !mobileClose ||
      !filterOverlay ||
      !filterSidebar
    ) {
      return;
    }

    // Open mobile filter
    mobileFilterToggle.addEventListener("click", function () {
      openMobileFilter();
    });

    // Close mobile filter
    mobileClose.addEventListener("click", function () {
      closeMobileFilter();
    });

    // Close on overlay click
    filterOverlay.addEventListener("click", function () {
      closeMobileFilter();
    });

    // Close on escape key
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && filterSidebar.classList.contains("active")) {
        closeMobileFilter();
      }
    });
  }

  var filterSidebarPlaceholder = null;

  function openMobileFilter() {
    var filterSidebar = dom("gl-filter-sidebar");
    var filterOverlay = dom("gl-filter-overlay");
    var body = document.body;

    if (filterSidebar && filterOverlay) {
      if (!filterSidebarPlaceholder && filterSidebar.parentNode && filterSidebar.parentNode !== body) {
        filterSidebarPlaceholder = document.createComment("gl-filter-sidebar-placeholder");
        filterSidebar.parentNode.insertBefore(filterSidebarPlaceholder, filterSidebar);
        body.appendChild(filterOverlay);
        body.appendChild(filterSidebar);
      }
      requestAnimationFrame(function () {
        filterSidebar.classList.add("active");
        filterOverlay.classList.add("active");
      });
      body.style.overflow = "hidden"; // Prevent body scroll
    }
  }

  function closeMobileFilter() {
    var filterSidebar = dom("gl-filter-sidebar");
    var filterOverlay = dom("gl-filter-overlay");
    var body = document.body;

    if (filterSidebar && filterOverlay) {
      filterSidebar.classList.remove("active");
      filterOverlay.classList.remove("active");
      body.style.overflow = ""; // Restore body scroll
      setTimeout(function () {
        if (!filterSidebar.classList.contains("active") && filterSidebarPlaceholder && filterSidebarPlaceholder.parentNode) {
          filterSidebarPlaceholder.parentNode.insertBefore(filterSidebar, filterSidebarPlaceholder);
          filterSidebarPlaceholder.parentNode.insertBefore(filterOverlay, filterSidebarPlaceholder);
          filterSidebarPlaceholder.parentNode.removeChild(filterSidebarPlaceholder);
          filterSidebarPlaceholder = null;
        }
      }, 280);
    }
  }

  function updateClearFiltersVisibility() {
    var clearBtnBottom = document.getElementById("gl-clear-filters-bottom");
    if (clearBtnBottom) {
      clearBtnBottom.style.display = "block";
    }
  }

  // ──────────────────────────────────────────────────────────────────────
  // Helpers
  // ──────────────────────────────────────────────────────────────────────

  function wireOrientationToggle() {
    var verticalBtn = dom("gl-orientation-vertical");
    var horizontalBtn = dom("gl-orientation-horizontal");

    if (!verticalBtn || !horizontalBtn) {
      return;
    }

    verticalBtn.addEventListener("click", function () {
      setOrientation("vertical");
    });

    horizontalBtn.addEventListener("click", function () {
      setOrientation("horizontal");
    });
  }

  function setOrientation(orientation) {
    if (productCardOrientation === orientation) {
      return;
    }

    productCardOrientation = orientation;

    // Update button states
    var verticalBtn = dom("gl-orientation-vertical");
    var horizontalBtn = dom("gl-orientation-horizontal");

    if (verticalBtn && horizontalBtn) {
      if (orientation === "vertical") {
        verticalBtn.classList.add("active");
        horizontalBtn.classList.remove("active");
      } else {
        horizontalBtn.classList.add("active");
        verticalBtn.classList.remove("active");
      }
    }

    // Update section data attribute
    var section = document.querySelector("[data-gl-product-grid]");
    if (section) {
      section.dataset.productCardOrientation = orientation;
    }

    // Update grid data attribute (for CSS selector)
    var grid = dom("gl-products-grid");
    if (grid) {
      grid.dataset.orientation = orientation;
    }

    // Sync URL and refetch products
    syncUrl();
    fetchProducts(false);
  }

  function getOptionName(opt) {
    if (!opt) return "";
    return opt.name || opt.label || "";
  }

  function getSwatchStyle(opt) {
    if (!opt || !opt.swatch_value) {
      return "background-color: #ccc";
    }
    var val = opt.swatch_value.trim();
    if (val.indexOf('#') === 0 || val.indexOf('rgb') === 0) {
      return 'background-color: ' + val;
    } else if (/^[0-9a-fA-F]{3,6}$/.test(val)) {
      return 'background-color: #' + val;
    } else if (/^[a-zA-Z]+$/.test(val)) {
      return 'background-color: ' + val;
    } else {
      // Image URL
      return 'background-image: url(' + val + '); background-size: cover; background-position: center;';
    }
  }

  function escHtml(str) {
    if (str === null || str === undefined) {
      return "";
    }
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
}