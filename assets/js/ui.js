import { loadStoredCompareItems, storeCompareItems, getStoredCompareMap, storeCompareMap } from './state.js';

console.log("theme ui.js loaded");

// Global locale number formatter
export function formatLocaleNumber(text) {
  if (text == null) return '';
  const lang = document.documentElement.lang || 'en';
  let result = String(text);

  if (lang === 'ar') {
    result = result.replace(/[0-9]/g, function (d) {
      return String.fromCharCode(d.charCodeAt(0) + 1584);
    });
    // Replace dot with Arabic decimal separator only between translated digits
    result = result.replace(/([٠-٩])\.([٠-٩])/g, '$1٫$2');
  } else {
    result = result.replace(/[٠-٩]/g, function (d) {
      return String.fromCharCode(d.charCodeAt(0) - 1584);
    });
    // Replace Arabic decimal separator with dot only between translated digits
    result = result.replace(/([0-9])٫([0-9])/g, '$1.$2');
  }

  return result;
}

export function initThemeUi() {
  var header = document.querySelector(".gl-header");
  var announcementClose = document.querySelector(".gl-announcement-close");
  var menuToggle = document.querySelector(".gl-menu-toggle");
  var mobileMenu = document.querySelector(".gl-mobile-menu");
  var menuClose = document.querySelector(".gl-mobile-menu-close");
  var searchBtn = document.querySelector("[data-search-toggle]");
  var searchOverlay = document.querySelector(".gl-search-overlay");
  var animateElements = document.querySelectorAll(".gl-animate-in");

  // Initialize quick view, compare modals, share events & lightbox
  initQuickViewModal();
  initCompareModal();
  initShareEvents();
  initLightbox();

  var spacer = document.querySelector(".gl-header-spacer");

  if (header) {
    var isTicking = false;
    var wasScrolled = false;

    function handleHeaderScroll() {
      var isSticky = header.classList.contains("gl-header-sticky") || header.getAttribute("data-sticky") === "true";
      if (!isSticky) {
        if (wasScrolled) {
          header.classList.remove("is-scrolled");
          if (spacer) {
            spacer.style.display = "none";
            spacer.style.height = "0px";
          }
          wasScrolled = false;
        }
        isTicking = false;
        return;
      }

      var scrollY = window.scrollY || window.pageYOffset || 0;
      var headerHeight = header.offsetHeight || 80;
      var isAbsolute = header.classList.contains("gl-header-absolute");
      var threshold = isAbsolute ? 50 : Math.max(headerHeight, 60);
      var isScrolled = scrollY > threshold;

      if (isScrolled !== wasScrolled) {
        wasScrolled = isScrolled;
        if (isScrolled) {
          if (spacer && !isAbsolute) {
            spacer.style.height = headerHeight + "px";
            spacer.style.display = "block";
          }
          header.classList.add("is-scrolled");
        } else {
          header.classList.remove("is-scrolled");
          if (spacer) {
            spacer.style.display = "none";
            spacer.style.height = "0px";
          }
        }
      }
      isTicking = false;
    }

    window.addEventListener("scroll", function () {
      if (!isTicking) {
        window.requestAnimationFrame(handleHeaderScroll);
        isTicking = true;
      }
    }, { passive: true });

    // Initial check on load
    handleHeaderScroll();
  }

  if (announcementClose) {
    announcementClose.addEventListener("click", function () {
      var bar = this.closest(".gl-announcement");

      if (bar) {
        bar.style.display = "none";
        sessionStorage.setItem("glamour_announcement_closed", "1");
      }
    });

    if (sessionStorage.getItem("glamour_announcement_closed") === "1") {
      var bar = document.querySelector(".gl-announcement");

      if (bar) {
        bar.style.display = "none";
      }
    }
  }

  // Initialize mobile menu event delegation & handlers
  initMobileMenuEvents();

  if (searchBtn && searchOverlay) {
    searchBtn.addEventListener("click", function () {
      searchOverlay.classList.add("is-active");

      var input = searchOverlay.querySelector("input");

      if (input) {
        input.focus();
      }
    });

    searchOverlay.addEventListener("click", function (event) {
      if (event.target === searchOverlay) {
        searchOverlay.classList.remove("is-active");
      }
    });

    document.addEventListener("keydown", function (event) {
      if (
        event.key === "Escape" &&
        searchOverlay.classList.contains("is-active")
      ) {
        searchOverlay.classList.remove("is-active");
      }
    });
  }

  document.querySelectorAll(".gl-faq-question").forEach(function (button) {
    button.addEventListener("click", function () {
      var item = this.closest(".gl-faq-item");
      var isOpen = item.classList.contains("is-open");

      document
        .querySelectorAll(".gl-faq-item.is-open")
        .forEach(function (openItem) {
          openItem.classList.remove("is-open");
        });

      if (!isOpen) {
        item.classList.add("is-open");
      }
    });
  });

  /* Mobile nav dropdown accordion */
  document.addEventListener("click", function (e) {
    if (window.innerWidth > 767) return;

    var chevron = e.target.closest(".gl-nav-has-children > .gl-nav-link");

    if (!chevron) return;

    var li = chevron.closest(".gl-nav-has-children");

    if (!li) return;

    var href = chevron.getAttribute("href");

    if (!href || href === "#" || href === "") {
      e.preventDefault();
    }

    li.classList.toggle("open");
  });

  if (animateElements.length > 0 && "IntersectionObserver" in window) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 },
    );

    animateElements.forEach(function (element) {
      observer.observe(element);
    });
  }

  // Format product detail numbers based on current locale
  document.querySelectorAll('.product-info .current, .product-info .original, .gl-product-card-rating .count, .gl-product-card-rating .rating-value, .product-meta-detail strong:last-child, .gl-product-card-price .current, .gl-product-card-price .original').forEach(function (el) {
    if (el) {
      el.innerHTML = formatLocaleNumber(el.innerHTML);
    }
  });

  initNavigationOverflow();
}

function initNavigationOverflow() {
  var nav = document.querySelector(".gl-nav");
  var list = nav && nav.querySelector("[data-nav-list]");
  var moreItem = list && list.querySelector("[data-nav-more]");
  var overflowMenu = moreItem && moreItem.querySelector("[data-nav-overflow-menu]");
  var toggle = moreItem && moreItem.querySelector(".gl-nav-more-toggle");

  if (!nav || !list || !moreItem || !overflowMenu || !toggle) {
    return;
  }

  var navItems = Array.prototype.filter.call(list.children, function (item) {
    return item !== moreItem;
  });
  var desktopMedia = window.matchMedia("(min-width: 992px)");
  var isLayoutQueued = false;

  function closeMenu() {
    moreItem.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
  }

  function restoreItems() {
    navItems.forEach(function (item) {
      list.insertBefore(item, moreItem);
    });
  }

  // Outer width (content + margins) of an in-flow element.
  function outerWidth(el) {
    var styles = window.getComputedStyle(el);
    return el.offsetWidth + parseFloat(styles.marginLeft || 0) + parseFloat(styles.marginRight || 0);
  }

  // flex `gap` doesn't show up in offsetWidth/margins, so it has to be read
  // and added separately, once per gap between visible items.
  function getListGap() {
    var styles = window.getComputedStyle(list);
    var gap = styles.columnGap || styles.gap || "0";
    var parsed = parseFloat(gap);
    return isNaN(parsed) ? 0 : parsed;
  }

  function layoutNavigation() {
    isLayoutQueued = false;

    // For split menu with centered logo, items are pre-divided in template (3 before, logo, 2 after, and More)
    if (list.querySelector(".gl-nav-split-logo-item")) {
      return;
    }

    restoreItems();
    overflowMenu.replaceChildren();
    moreItem.hidden = true;
    closeMenu();

    if (!desktopMedia.matches) {
      return;
    }

    var availableWidth = nav.clientWidth;

    // Do not move links when the header is not measurable (for example, while hidden).
    if (!availableWidth) {
      return;
    }

    var gap = getListGap();
    var itemWidths = navItems.map(outerWidth);
    // n items in a row have (n - 1) gaps between them.
    var totalWidth = itemWidths.reduce(function (sum, w) { return sum + w; }, 0)
      + gap * Math.max(navItems.length - 1, 0);

    if (totalWidth <= availableWidth) {
      return; // Everything fits — keep "More" hidden.
    }

    moreItem.hidden = false;

    // Now the toggle itself sits in the row too, adding one more gap.
    var used = outerWidth(toggle) + gap;
    var firstOverflowIndex = navItems.length;

    for (var i = 0; i < navItems.length; i++) {
      used += itemWidths[i];
      if (i > 0) {
        used += gap;
      }
      if (used > availableWidth) {
        firstOverflowIndex = i;
        break;
      }
    }

    for (var j = firstOverflowIndex; j < navItems.length; j++) {
      overflowMenu.appendChild(navItems[j]);
    }

    if (!overflowMenu.children.length) {
      moreItem.hidden = true;
    }
  }

  function queueLayout() {
    if (isLayoutQueued) {
      return;
    }

    isLayoutQueued = true;
    window.requestAnimationFrame(layoutNavigation);
  }

  toggle.addEventListener("click", function (event) {
    event.stopPropagation();
    var isOpen = moreItem.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", String(isOpen));
  });

  document.addEventListener("click", function (event) {
    if (!moreItem.contains(event.target)) {
      closeMenu();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      closeMenu();
    }
  });

  window.addEventListener("resize", queueLayout);
  if (window.ResizeObserver) {
    new ResizeObserver(queueLayout).observe(nav);
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(queueLayout);
  }

  queueLayout();
}

export function showToast(type, message) {
  if (!message) {
    return;
  }

  var container = document.querySelector(".gl-toast-stack");

  if (!container) {
    container = document.createElement("div");
    container.className = "gl-toast-stack";
    document.body.appendChild(container);
  }

  var toast = document.createElement("div");
  var toastType = type || "info";
  toast.className = "gl-toast gl-toast-" + toastType;
  toast.setAttribute("role", "alert");

  // Icon based on type
  var iconSvg = "";
  if (toastType === "error") {
    iconSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>';
  } else if (toastType === "warning") {
    iconSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>';
  } else if (toastType === "info") {
    iconSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>';
  } else {
    // success
    iconSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
  }

  // Create icon container
  var iconContainer = document.createElement("div");
  iconContainer.className = "gl-toast-icon";
  iconContainer.innerHTML = iconSvg;

  // Create message container
  var messageContainer = document.createElement("div");
  messageContainer.className = "gl-toast-content";
  messageContainer.textContent = message;

  // Create close button
  var closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "gl-toast-close";
  closeBtn.setAttribute("aria-label", "Close");
  closeBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';

  // Create timer progress bar
  var progressBar = document.createElement("div");
  progressBar.className = "gl-toast-progress";
  progressBar.setAttribute("aria-hidden", "true");

  // Assemble toast
  toast.appendChild(iconContainer);
  toast.appendChild(messageContainer);
  toast.appendChild(closeBtn);
  toast.appendChild(progressBar);

  container.appendChild(toast);

  var dismissTimeout = null;
  function dismissToast() {
    if (dismissTimeout) {
      clearTimeout(dismissTimeout);
      dismissTimeout = null;
    }
    toast.classList.remove("is-visible");
    toast.classList.add("is-hiding");
    window.setTimeout(function () {
      toast.remove();
      if (!container.children.length) {
        container.remove();
      }
    }, 250);
  }

  closeBtn.addEventListener("click", dismissToast);

  // Animate in
  requestAnimationFrame(function () {
    toast.classList.add("is-visible");
  });

  // Auto-dismiss after 4 seconds
  dismissTimeout = window.setTimeout(dismissToast, 4000);
}

export function setButtonLoading(button, isLoading) {
  if (!button) {
    return;
  }

  button.disabled = isLoading;
  button.style.pointerEvents = isLoading ? "none" : "";

  var targetEl = button.querySelector('.rt-btn-face') || button;

  if (isLoading) {
    if (!targetEl.hasAttribute('data-original-text')) {
      targetEl.setAttribute('data-original-text', targetEl.innerHTML);
    }

    targetEl.innerHTML = '<span class="gl-spinnerr"></span>';
    button.classList.add('gl-loading');
    button.classList.add('is-loading');
  } else {
    // Restore original content
    var originalText = targetEl.getAttribute('data-original-text');
    if (originalText !== null && originalText !== undefined) {
      targetEl.innerHTML = originalText;
      targetEl.removeAttribute('data-original-text');
    }
    button.classList.remove('gl-loading');
    button.classList.remove('is-loading');
  }
}

export function updateQuantityInput(button) {
  var wrapper = button.closest(".gl-product-quantity");

  if (!wrapper) {
    return;
  }

  var input = wrapper.querySelector('input[type="number"]') || wrapper.querySelector('input');

  if (!input) {
    return;
  }

  var step = parseInt(input.getAttribute("step") || "1", 10) || 1;
  var minAttr = input.getAttribute("min");
  var min = (minAttr !== null && !isNaN(parseInt(minAttr, 10))) ? parseInt(minAttr, 10) : 1;
  var maxAttr = input.getAttribute("max");
  var max = (maxAttr !== null && !isNaN(parseInt(maxAttr, 10))) ? parseInt(maxAttr, 10) : 9999;
  var value = parseInt(input.value, 10);
  if (isNaN(value)) {
    value = min;
  }
  var nextValue = button.hasAttribute("data-qty-minus")
    ? value - step
    : value + step;

  nextValue = Math.min(max, Math.max(min, nextValue));

  input.value = nextValue;

  // Dispatch events to trigger price/total calculations and validation
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export function activateProductTab(button) {
  var nav = button.closest(".gl-product-tabs-nav");
  var tabs = button.closest(".gl-product-tabs");

  if (!nav || !tabs) {
    return;
  }

  nav.querySelectorAll("button").forEach(function (item) {
    item.classList.remove("active");
    item.setAttribute("aria-selected", "false");
  });

  button.classList.add("active");
  button.setAttribute("aria-selected", "true");

  tabs.querySelectorAll(".gl-product-tab-content").forEach(function (panel) {
    panel.hidden = true;
  });

  var targetPanelId =
    button.getAttribute("aria-controls") || button.getAttribute("data-tab");
  var targetPanel = targetPanelId
    ? tabs.querySelector("#" + targetPanelId)
    : null;

  if (targetPanel) {
    targetPanel.hidden = false;
  }
}

export function activateGalleryThumb(thumb) {
  var gallery = thumb.closest(".gl-product-gallery, .rt-product-gallery");

  if (!gallery) {
    return;
  }

  var mainImg = gallery.querySelector("#glMainProductImage, .gl-product-gallery-main img");
  var targetImg = thumb.tagName === 'IMG' ? thumb : thumb.querySelector('img');
  var targetWrapper = thumb.classList.contains('rt-thumb-card-wrapper') ? thumb : thumb.closest('.rt-thumb-card-wrapper');

  if (targetWrapper && targetWrapper.classList.contains('active')) {
    return;
  }
  if (!targetWrapper && targetImg && targetImg.classList.contains('active')) {
    return;
  }

  if (mainImg && targetImg) {
    var fullSrc = targetImg.getAttribute("data-full") || targetImg.src;
    mainImg.style.opacity = '0.35';
    mainImg.style.transform = 'scale(0.96)';
    setTimeout(function () {
      mainImg.src = fullSrc;
      mainImg.setAttribute("data-full", fullSrc);
      mainImg.style.opacity = '1';
      mainImg.style.transform = 'scale(1)';
    }, 120);
  }

  var thumbs = thumb.closest(".gl-product-gallery-thumbs, .rt-gallery-thumbs");

  if (thumbs) {
    thumbs.querySelectorAll("img").forEach(function (image) {
      image.classList.remove("active");
    });
    thumbs.querySelectorAll(".rt-thumb-card-wrapper").forEach(function (wrapper) {
      wrapper.classList.remove("active");
    });
  }

  if (targetImg) {
    targetImg.classList.add("active");
  }
  if (targetWrapper) {
    targetWrapper.classList.add("active");
  }
}

export function updateCartCount(count) {
  document.querySelectorAll('[data-cart-count]').forEach(function (element) {
    element.textContent = String(count);
    element.style.display = count > 0 ? '' : 'none';
  });
}

export function updateWishlistCount(count) {
  document.querySelectorAll('[data-wishlist-count]').forEach(function (element) {
    element.textContent = String(count);
    element.style.display = count > 0 ? "" : "none";
  });
}

export function initQuickViewModal() {
  var modal = document.getElementById("quickViewModal");
  var closeBtn = modal ? modal.querySelector(".gl-quick-view-close") : null;

  if (!modal || !closeBtn) {
    return;
  }

  // Close modal when clicking the close button
  closeBtn.addEventListener("click", function () {
    closeQuickViewModal();
  });

  // Close modal when clicking the overlay background
  modal.addEventListener("click", function (event) {
    if (event.target === modal) {
      closeQuickViewModal();
    }
  });

  // Close modal when pressing Escape key
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && modal.classList.contains("is-active")) {
      closeQuickViewModal();
    }
  });

  // Handle quick view button clicks
  document.addEventListener("click", function (event) {
    var button = event.target.closest('[data-gl-action="quick-view"]');
    if (button) {
      event.preventDefault();
      setButtonLoading(button, true);
      setTimeout(function () {
        openQuickViewModal(button);
        setButtonLoading(button, false);
      }, 250);
    }
  });
}

export function openQuickViewModal(button) {
  var modal = document.getElementById("quickViewModal");
  if (!modal || !button) {
    return;
  }

  const lang = document.documentElement.lang || 'en';

  // Get product data from button attributes
  var productName = button.getAttribute("data-product-name") || "";
  var productUrl = button.getAttribute("data-product-url") || "";
  var productImage = button.getAttribute("data-product-image") || "";
  var productPrice = formatLocaleNumber(button.getAttribute("data-product-price") || "");
  var productSpecialPrice =
    formatLocaleNumber(button.getAttribute("data-product-special-price") || "");
  var productImages = button.getAttribute("data-product-images") || "";
  var productVideos = button.getAttribute("data-product-videos") || "";
  var currentProductId = button.getAttribute("data-product-id") || "";
  modal.setAttribute("data-current-product-id", String(currentProductId));
  var productSku = formatLocaleNumber(button.getAttribute("data-product-sku") || "");
  var productStock = button.getAttribute("data-product-stock") || "";
  var productRating =
    parseFloat(button.getAttribute("data-product-rating")) || 0;
  var productReviews =
    parseInt(button.getAttribute("data-product-reviews")) || 0;
  var productDescription =
    button.getAttribute("data-product-description") || "";
  var productShortDescription =
    button.getAttribute("data-product-short-description") || "";
  var productCategory = button.getAttribute("data-product-category-name") || "";
  var productAddToCartUrl =
    button.getAttribute("data-product-add-to-cart-url") || "";
  var productType = button.getAttribute("data-product-type") || "";
  var productHasOptions = button.getAttribute("data-product-has-options") === "true" ||
    (parseInt(button.getAttribute("data-product-options-count")) > 0) ||
    productType === "booking" || productType === "event" || productType === "donating";

  // Update modal content
  var titleEl = modal.querySelector("#quickViewTitle");
  var categoryEl = modal.querySelector("#quickViewCategory");
  var imageEl = modal.querySelector("#quickViewImage");
  var videoEl = modal.querySelector("#quickViewVideo");
  var priceEl = modal.querySelector("#quickViewPrice");
  var originalPriceEl = modal.querySelector("#quickViewOriginalPrice");
  var linkEl = modal.querySelector("#quickViewLink");
  var thumbnailsEl = modal.querySelector("#quickViewThumbnails");
  var skuEl = modal.querySelector("#quickViewSku strong");
  var stockEl = modal.querySelector("#quickViewStock strong");
  var ratingEl = modal.querySelector("#quickViewRating");
  var descriptionEl = modal.querySelector("#quickViewDescription p");
  var descriptionContainer = modal.querySelector("#quickViewDescription");

  if (titleEl) titleEl.textContent = productName;
  if (categoryEl) categoryEl.textContent = productCategory;
  if (priceEl) priceEl.textContent = productPrice;
  if (originalPriceEl) {
    if (productSpecialPrice) {
      originalPriceEl.textContent = productSpecialPrice;
      originalPriceEl.style.display = "inline";
    } else {
      originalPriceEl.style.display = "none";
    }
  }
  if (linkEl) linkEl.href = productUrl;

  // Update Meta Info (Stock and SKU on one line)
  var metaInfoEl = modal.querySelector("#quickViewMetaInfo");
  if (metaInfoEl) {
    var metaInfo = [];

    // Add stock info
    if (productStock) {
      var stockText = productStock === "in-stock" ? (lang === 'ar' ? "متوفر" : "In Stock") : (lang === 'ar' ? "نفد من المخزون" : "Out of Stock");
      metaInfo.push(
        '<div>' + (lang === 'ar' ? 'التوفر:' : 'Availability:') + ' <strong class="' +
        productStock +
        '">' +
        stockText +
        "<div></strong>",
      );
    }

    // Add SKU info
    if (productSku) {
      var skuLabel = lang === 'ar' ? 'رمز المنتج' : 'SKU';
      metaInfo.push("<div class='sku-wrapper mt-4'> " + skuLabel + ": <strong>" + productSku + "</strong><div>");
    }

    // Display meta info on one line
    if (metaInfo.length > 0) {
      metaInfoEl.innerHTML = metaInfo.join("  ");
      metaInfoEl.style.display = "block";
    } else {
      metaInfoEl.style.display = "none";
    }
  }

  // Update Rating
  var starsContainer = ratingEl.querySelector(".gl-stars");
  var reviewsLink = ratingEl.querySelector(".gl-quick-view-reviews-link");

  if (starsContainer) {
    starsContainer.innerHTML = "";
    for (var i = 1; i <= 5; i++) {
      var star = document.createElement("span");
      star.className = i <= productRating ? "gl-star filled" : "gl-star";
      star.textContent = i <= productRating ? "★" : "☆";
      starsContainer.appendChild(star);
    }
  }

  var reviewsText = lang === 'ar' ? 'تقييمات' : 'Reviews';
  reviewsLink.textContent =
    "(" +
    formatLocaleNumber(productReviews) +
    " " + reviewsText + ")";
  reviewsLink.href = productUrl + "#product-reviews";
  reviewsLink.style.display = "inline";

  ratingEl.style.display = "block";


  // Update Description
  var productDescriptionText = [productShortDescription, productDescription]
    .filter(Boolean)
    .join("\n\n");
  if (descriptionContainer && descriptionEl && productDescriptionText) {
    descriptionEl.textContent = productDescriptionText;
    descriptionContainer.style.display = "block";
  } else if (descriptionContainer) {
    descriptionContainer.style.display = "none";
  }

  // Update Share Links & Floating Share Trigger
  var shareTriggerBtn = modal.querySelector(".rt-floating-share-btn.share-trigger");
  var floatingShareDropdown = modal.querySelector(".rt-share-dropdown");
  if (shareTriggerBtn) {
    shareTriggerBtn.setAttribute("data-share-url", productUrl);
    shareTriggerBtn.setAttribute("aria-expanded", "false");
  }
  if (floatingShareDropdown) {
    floatingShareDropdown.classList.remove("active");
  }

  var facebookLink = modal.querySelector(".gl-share-facebook");
  var twitterLink = modal.querySelector(".gl-share-twitter");
  var whatsappLink = modal.querySelector(".gl-share-whatsapp");

  if (facebookLink) {
    facebookLink.href =
      "https://www.facebook.com/sharer/sharer.php?u=" +
      encodeURIComponent(productUrl);
  }
  if (twitterLink) {
    twitterLink.href =
      "https://twitter.com/intent/tweet?url=" +
      encodeURIComponent(productUrl) +
      "&text=" +
      encodeURIComponent(productName);
  }
  if (whatsappLink) {
    whatsappLink.href =
      "https://wa.me/?text=" +
      encodeURIComponent(productName + " " + productUrl);
  }

  // Handle images & videos
  function parseMediaAttr(rawVal, isVideo) {
    var list = [];
    if (rawVal) {
      try {
        list = JSON.parse(rawVal);
      } catch (e) {
        try {
          var fixed = rawVal.replace(/'/g, '"').replace(/&quot;/g, '"');
          list = JSON.parse(fixed);
        } catch (e2) {
          list = rawVal ? [rawVal] : [];
        }
      }
    }
    if (!Array.isArray(list)) {
      list = list ? [list] : [];
    }
    return list
      .map(function (item) {
        if (!item) return "";
        if (typeof item === "string") return item.trim();
        return isVideo
          ? (item.url || item.video_url || item.src || "")
          : (item.large_url || item.url || item.small_url || item.src || "");
      })
      .filter(Boolean);
  }

  var images = parseMediaAttr(productImages, false);
  var videos = parseMediaAttr(productVideos, true);

  // Add main image if no other images provided
  if (images.length === 0 && productImage) {
    images = [productImage];
  } else if (productImage && images.indexOf(productImage) === -1) {
    images.unshift(productImage);
  }

  // Use placeholder if no media at all
  if (images.length === 0 && videos.length === 0) {
    images = ["https://azzrk.dev.gosharry.com/themes/shop/default/build/assets/medium-product-placeholder-INODB-G2.webp"];
  }

  function renderQuickViewGallery(imgList, vidList) {
    var mediaItems = [];
    imgList.forEach(function (src) {
      if (src) mediaItems.push({ type: "image", src: src });
    });
    vidList.forEach(function (src) {
      if (src) mediaItems.push({ type: "video", src: src });
    });

    if (videoEl) {
      videoEl.pause();
      videoEl.removeAttribute("src");
      videoEl.style.display = "none";
    }
    if (imageEl) {
      imageEl.style.display = "block";
    }

    if (mediaItems.length > 0) {
      var first = mediaItems[0];
      if (first.type === "video" && videoEl) {
        if (imageEl) imageEl.style.display = "none";
        videoEl.src = first.src;
        videoEl.style.display = "block";
      } else if (imageEl) {
        imageEl.src = first.src;
        imageEl.alt = productName;
      }
    }

    if (thumbnailsEl) {
      thumbnailsEl.innerHTML = "";
      thumbnailsEl.classList.toggle("rt-thumbs-scrollable", mediaItems.length > 4);

      mediaItems.forEach(function (item, index) {
        var wrapper = document.createElement("div");
        wrapper.className =
          "rt-thumb-card-wrapper" +
          (item.type === "video" ? " rt-thumb-video-wrapper" : "") +
          (index === 0 ? " active" : "");

        var shadow = document.createElement("div");
        shadow.className = "rt-thumb-shadow";

        var face = document.createElement("div");
        face.className =
          "rt-thumb-face" +
          (item.type === "video" ? " rt-thumb-video-face" : "");

        if (item.type === "video") {
          face.style.position = "relative";
          face.style.background = "#160803";

          var vThumb = document.createElement("video");
          vThumb.src = item.src + "#t=0.5";
          vThumb.muted = true;
          vThumb.playsInline = true;
          vThumb.preload = "metadata";
          vThumb.style.width = "100%";
          vThumb.style.height = "100%";
          vThumb.style.objectFit = "cover";
          vThumb.style.display = "block";
          vThumb.style.pointerEvents = "none";

          var playBadge = document.createElement("span");
          playBadge.style.cssText =
            "position:absolute;inset:0;margin:auto;width:28px;height:28px;border-radius:50%;background:rgba(213,70,18,0.92);color:#fff;border:2px solid #160803;display:flex;align-items:center;justify-content:center;pointer-events:none;";
          playBadge.innerHTML =
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';

          face.appendChild(vThumb);
          face.appendChild(playBadge);
        } else {
          var thumb = document.createElement("img");
          thumb.src = item.src;
          thumb.alt = productName + " " + (index + 1);
          thumb.className =
            "gl-quick-view-thumbnail" + (index === 0 ? " active" : "");
          face.appendChild(thumb);
        }

        wrapper.appendChild(shadow);
        wrapper.appendChild(face);

        wrapper.addEventListener("click", function () {
          if (item.type === "video" && videoEl) {
            if (imageEl) imageEl.style.display = "none";
            if (videoEl.getAttribute("src") !== item.src) {
              videoEl.setAttribute("src", item.src);
              videoEl.load();
            }
            videoEl.style.display = "block";
            var playPromise = videoEl.play();
            if (playPromise && typeof playPromise.catch === "function") {
              playPromise.catch(function () {
                videoEl.muted = true;
                videoEl.play().catch(function () {});
              });
            }
          } else if (imageEl) {
            if (videoEl) {
              videoEl.pause();
              videoEl.style.display = "none";
            }
            imageEl.style.display = "block";
            imageEl.src = item.src;
            imageEl.alt = productName + " " + (index + 1);
          }

          var allWrappers = thumbnailsEl.querySelectorAll(".rt-thumb-card-wrapper");
          allWrappers.forEach(function (w) {
            w.classList.remove("active");
            var tImg = w.querySelector(".gl-quick-view-thumbnail");
            if (tImg) tImg.classList.remove("active");
          });
          wrapper.classList.add("active");
          var activeImg = wrapper.querySelector(".gl-quick-view-thumbnail");
          if (activeImg) activeImg.classList.add("active");
        });

        thumbnailsEl.appendChild(wrapper);
      });
    }
  }

  renderQuickViewGallery(images, videos);

  // Fallback: fetch full product details if videos or extra images are missing on button
  if (
    currentProductId &&
    !/^(fb|demo)-/.test(String(currentProductId)) &&
    (videos.length === 0 || images.length <= 1)
  ) {
    fetch("/api/products/" + encodeURIComponent(currentProductId))
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (payload) {
        if (!payload) return;
        if (
          !modal.classList.contains("is-active") ||
          modal.getAttribute("data-current-product-id") !== String(currentProductId)
        ) {
          return;
        }
        var pData = payload.data || payload.product || payload;
        if (!pData || typeof pData !== "object") return;

        var apiImages = Array.isArray(pData.images)
          ? pData.images
              .map(function (im) {
                return im && (im.large_url || im.url || im.small_url || im);
              })
              .filter(Boolean)
          : [];
        var apiVideos = Array.isArray(pData.videos)
          ? pData.videos
              .map(function (vd) {
                return vd && (vd.url || vd.video_url || vd.src || vd);
              })
              .filter(Boolean)
          : [];

        var mergedImages = images.slice();
        apiImages.forEach(function (src) {
          if (mergedImages.indexOf(src) === -1) mergedImages.push(src);
        });
        var mergedVideos = videos.slice();
        apiVideos.forEach(function (src) {
          if (mergedVideos.indexOf(src) === -1) mergedVideos.push(src);
        });

        if (
          mergedImages.length > images.length ||
          mergedVideos.length > videos.length
        ) {
          renderQuickViewGallery(mergedImages, mergedVideos);
        }
      })
      .catch(function () {});
  }

  // Setup quick-add button, wishlist button, and quantity controls
  var quickAddBtn = modal.querySelector("#quickViewQuickAdd");
  var quickViewWishlistBtn = modal.querySelector("#quickViewWishlist");
  var quantityInput = modal.querySelector('input[name="quantity"]');
  var minusBtn = modal.querySelector("[data-qty-minus]");
  var plusBtn = modal.querySelector("[data-qty-plus]");

  // Sync wishlist button state for the selected product
  if (quickViewWishlistBtn) {
    var prodId = button.getAttribute("data-product-id") || "";
    var sourceCard = button.closest(".rt-product-card, .gl-product-card, .rt-offer-card");
    var sourceWishBtn = sourceCard ? sourceCard.querySelector('[data-gl-action="wishlist-toggle"]') : null;
    quickViewWishlistBtn.setAttribute("data-product-id", prodId);
    if (sourceWishBtn) {
      var wUrl = sourceWishBtn.getAttribute("data-wishlist-url");
      if (wUrl) quickViewWishlistBtn.setAttribute("data-wishlist-url", wUrl);
      var isActive = sourceWishBtn.classList.contains("is-active") || sourceWishBtn.getAttribute("aria-pressed") === "true";
      quickViewWishlistBtn.classList.toggle("is-active", isActive);
      quickViewWishlistBtn.setAttribute("aria-pressed", isActive ? "true" : "false");
    } else {
      quickViewWishlistBtn.classList.remove("is-active");
      quickViewWishlistBtn.setAttribute("aria-pressed", "false");
    }
    if (window.glamourTheme && window.glamourTheme.actions && typeof window.glamourTheme.actions.loadWishlistState === "function") {
      window.glamourTheme.actions.loadWishlistState();
    }
  }

  // Set quick-add data attributes
  if (quickAddBtn) {
    var quickAddFace = quickAddBtn.querySelector(".rt-btn-face") || quickAddBtn;
    if (productStock !== "in-stock") {
      quickAddBtn.disabled = true;
      quickAddBtn.removeAttribute("href");
      quickAddBtn.removeAttribute("data-gl-action");
      quickAddBtn.onclick = null;
      quickAddFace.innerHTML =
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg> <span>' + (lang === 'ar' ? "نفد من المخزون" : "Out of Stock") + '</span>';
    } else if (productHasOptions) {
      // If product has options/variants, link directly to product page
      quickAddBtn.disabled = false;
      quickAddBtn.setAttribute("href", productUrl);
      quickAddBtn.removeAttribute("data-gl-action");
      quickAddFace.innerHTML =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg> <span>' + (lang === 'ar' ? "اختر الخيارات" : "Select Options") + '</span>';
      quickAddBtn.onclick = function () {
        window.location.href = productUrl;
      };
    } else {
      quickAddBtn.disabled = false;
      quickAddBtn.removeAttribute("href");
      quickAddBtn.setAttribute("data-gl-action", "quick-add");
      quickAddBtn.setAttribute("data-product-id", button.getAttribute("data-product-id"));
      quickAddBtn.setAttribute("data-add-to-cart-url", productAddToCartUrl);
      quickAddBtn.onclick = null;
      quickAddFace.innerHTML =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg> <span>' + (lang === 'ar' ? "أضف للسلة" : "Add to Cart") + '</span>';
    }
  }

  // Store base prices and bind live quantity -> price multiplication once
  modal.dataset.basePrice = productPrice || "";
  modal.dataset.baseOriginalPrice = productSpecialPrice || "";

  function multiplyFormattedPrice(baseText, qty) {
    if (!baseText || qty <= 1) return baseText;
    var ascii = baseText
      .replace(/[٠-٩]/g, function (d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); })
      .replace(/٫/g, ".");
    var match = ascii.match(/[\d,]+(?:\.\d+)?/);
    if (!match) return baseText;
    var rawNumStr = match[0].replace(/,/g, "");
    var unitVal = parseFloat(rawNumStr);
    if (isNaN(unitVal)) return baseText;
    var decimals = rawNumStr.indexOf(".") !== -1 ? rawNumStr.split(".")[1].length : 0;
    var totalVal = unitVal * qty;
    var formattedNum = decimals > 0
      ? totalVal.toFixed(decimals)
      : (Number.isInteger(totalVal) ? String(totalVal) : totalVal.toFixed(2));
    var updated = baseText.replace(/[0-9٠-٩,]+(?:[\.٫][0-9٠-٩]+)?/, formattedNum);
    return formatLocaleNumber(updated);
  }

  function updateQuickViewPriceForQty() {
    if (!quantityInput) return;
    var qty = Math.max(1, parseInt(quantityInput.value, 10) || 1);
    if (priceEl && modal.dataset.basePrice) {
      priceEl.textContent = multiplyFormattedPrice(modal.dataset.basePrice, qty);
    }
    if (originalPriceEl && modal.dataset.baseOriginalPrice) {
      originalPriceEl.textContent = multiplyFormattedPrice(modal.dataset.baseOriginalPrice, qty);
    }
  }

  // Reset quantity to 1 when modal opens
  if (quantityInput) {
    quantityInput.value = 1;
    if (!modal.dataset.qtyPriceBound) {
      modal.dataset.qtyPriceBound = "true";
      quantityInput.addEventListener("input", updateQuickViewPriceForQty);
      quantityInput.addEventListener("change", updateQuickViewPriceForQty);
    }
  }

  // Update quick-add button to use quantity from input when clicked
  if (quickAddBtn && quantityInput) {
    quickAddBtn.addEventListener("click", function (e) {
      // Store the current quantity in a data attribute
      var currentQuantity = quantityInput.value || "1";
      quickAddBtn.setAttribute("data-quantity", currentQuantity);
    });
  }

  // Setup share dropdown functionality
  var shareTrigger = modal.querySelector(".gl-share-trigger");
  var shareDropdown = modal.querySelector(".gl-share-dropdown");

  if (shareTrigger && shareDropdown) {
    // امسح كل الـ listeners القديمة بـ cloneNode
    var newTrigger = shareTrigger.cloneNode(true);
    shareTrigger.parentNode.replaceChild(newTrigger, shareTrigger);
    shareTrigger = newTrigger;

    shareTrigger.addEventListener("click", function (e) {
      e.stopPropagation();
      shareDropdown.classList.toggle("is-active");
      shareTrigger.classList.toggle("is-active");
    });
  }

  // Close dropdown when clicking modal content (but not on the dropdown itself)
  modal.addEventListener("click", function (e) {
    var shareDropdown = modal.querySelector(".gl-share-dropdown");
    var shareTrigger = modal.querySelector(".gl-share-trigger");

    if (shareDropdown && shareDropdown.classList.contains("is-active")) {
      if (
        !shareDropdown.contains(e.target) &&
        !shareTrigger.contains(e.target)
      ) {
        shareDropdown.classList.remove("is-active");
        shareTrigger.classList.remove("is-active");
      }
    }
  });

  // Show modal
  modal.classList.add("is-active");
  document.body.style.overflow = "hidden";
}

export function closeQuickViewModal() {
  var modal = document.getElementById("quickViewModal");
  if (!modal) {
    return;
  }

  var videoEl = modal.querySelector("#quickViewVideo");
  if (videoEl) {
    videoEl.pause();
    videoEl.style.display = "none";
  }
  modal.removeAttribute("data-current-product-id");
  modal.classList.remove("is-active");
  document.body.style.overflow = "";
}

export function hidePageLoader() {
  var loader = document.getElementById('gl-page-loader');
  if (!loader) return;

  loader.classList.add('gl-hidden');
  loader.setAttribute('aria-hidden', 'true');
  loader.style.visibility = 'hidden';
  loader.style.opacity = '0';
  loader.style.pointerEvents = 'none';
  loader.style.display = 'none';
}

export function initPageLoader() {
  if (!document || !window) return;

  if (document.readyState === 'interactive' || document.readyState === 'complete') {
    hidePageLoader();
    return;
  }

  document.addEventListener('DOMContentLoaded', hidePageLoader, { once: true });
  window.addEventListener('load', hidePageLoader, { once: true });
  window.setTimeout(hidePageLoader, 1200);
}

initPageLoader();

export function updateCompareUI(compareItemsSet) {
  var count = 0;
  if (compareItemsSet && typeof compareItemsSet.size === "number") {
    count = compareItemsSet.size;
  } else if (compareItemsSet && Array.isArray(compareItemsSet)) {
    count = new Set(compareItemsSet.map(Number).filter(Boolean)).size;
  } else {
    var stored = loadStoredCompareItems();
    count = stored.length;
  }

  var floatBtns = document.querySelectorAll(".open-compare-modal, #compareFloatBtn");
  var badge1 = document.getElementById("compare-count");
  var badge2 = document.getElementById("compareFloatCount");

  if (badge1) badge1.textContent = String(count);
  if (badge2) badge2.textContent = String(count);

  floatBtns.forEach(function (btn) {
    if (count > 0) {
      btn.classList.add("is-visible", "active");
    } else {
      btn.classList.remove("is-visible", "active");
    }
  });

  var modal = document.getElementById("compare-modal") || document.getElementById("compareModal");
  if (modal && (modal.classList.contains("active") || modal.classList.contains("is-active") || !modal.classList.contains("hidden"))) {
    renderCompareModal();
  }
}

export function formatComparePrice(val, defaultCurrency) {
  if (val == null || val === '') return '-';
  var str = String(val).trim();
  if (!str) return '-';
  if (defaultCurrency && !str.includes(defaultCurrency)) {
    return str + ' ' + defaultCurrency;
  }
  return str;
}

export function initCompareModal() {
  updateCompareUI();

  // Close on backdrop click & ESC key
  var modal = document.getElementById("compare-modal") || document.getElementById("compareModal");
  if (modal && !modal.dataset.compareBound) {
    modal.dataset.compareBound = "true";
    modal.addEventListener("click", function (e) {
      if (e.target === modal) {
        closeCompareModal();
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && (modal.classList.contains("active") || modal.classList.contains("is-active"))) {
        closeCompareModal();
      }
    });
  }
}

export function openCompareModal() {
  var modal = document.getElementById("compare-modal") || document.getElementById("compareModal");
  if (!modal) return;

  // Prune any orphaned keys from compare_products_map that are no longer in compare_items
  var storedIds = loadStoredCompareItems();
  var idSet = new Set(storedIds);
  var map = getStoredCompareMap();
  var mapChanged = false;
  Object.keys(map).forEach(function (k) {
    if (!idSet.has(parseInt(k, 10))) {
      delete map[k];
      mapChanged = true;
    }
  });
  if (mapChanged) {
    storeCompareMap(map);
  }

  // Refresh live compare state from server if authenticated
  if (window.glamourTheme && window.glamourTheme.state && window.glamourTheme.state.auth && window.glamourTheme.state.auth.is_logged_in) {
    if (window.glamourTheme.actions && window.glamourTheme.actions.loadCompareState) {
      window.glamourTheme.actions.loadCompareState(true);
    }
  }

  renderCompareModal();
  modal.classList.remove("hidden");
  modal.style.display = "flex";
  requestAnimationFrame(function () {
    modal.classList.add("active", "is-active");
  });
  document.body.style.overflow = "hidden";
}

export function closeCompareModal() {
  var modal = document.getElementById("compare-modal") || document.getElementById("compareModal");
  if (!modal) return;
  modal.classList.remove("active", "is-active");
  setTimeout(function () {
    if (!modal.classList.contains("active") && !modal.classList.contains("is-active")) {
      modal.classList.add("hidden");
      modal.style.display = "none";
    }
  }, 250);
  document.body.style.overflow = "";
}

function getProductActionLabel(product, isRtl) {
  var type = (product.type || "").toLowerCase();
  var status = (product.status || "").toLowerCase();

  // Out of stock check: in_stock === false / 0 / "false" or status === "out_of_stock"
  if (product.in_stock === false || product.in_stock === 0 || product.in_stock === "false" || status === "out_of_stock" || status === "outofstock" || product.is_out_of_stock) {
    return isRtl ? "نفدت الكمية" : "Out of Stock";
  }

  // Booking / Appointment products (type === "booking" or product.booking truthy)
  if (type === "booking" || type === "appointment" || product.booking) {
    return isRtl ? "احجز الآن" : "Book Now";
  }

  // Donating / Donation products
  if (type === "donating" || type === "donation") {
    return isRtl ? "تبرّع الآن" : "Donate Now";
  }

  // Configurable / Variant / Grouped products (type === "configurable" or product.configurable truthy)
  if (type === "configurable" || type === "variants" || type === "variants_product" || product.configurable || (Array.isArray(product.grouped_products) && product.grouped_products.length > 0)) {
    return isRtl ? "تحديد الخيارات" : "Select Options";
  }

  // Digital / Code / Downloadable products
  if (type === "digital" || type === "codes" || product.downloadable) {
    return isRtl ? "شراء الآن" : "Buy Now";
  }

  // Preorder products
  if (type === "preorder") {
    return isRtl ? "طلب مسبق" : "Pre-order";
  }

  // Custom label if available and specific
  if (product.label && product.label.trim() && !/عرض|view|quick/i.test(product.label)) {
    return product.label.trim();
  }

  // Standard ordinary product
  return isRtl ? "أضف للسلة" : "Add To Cart";
}

export function renderCompareModal() {
  var container = document.getElementById("compare-list-container");
  var mobileContainer = document.getElementById("mobile-compare");
  var clearBtn = document.getElementById("compareClearBtn");

  var items = loadStoredCompareItems();
  var map = getStoredCompareMap();
  var mapModified = false;

  // Grab or repair metadata from DOM if missing in map or if stored entry lacks price/name
  items.forEach(function (id) {
    var item = map[id];
    var missingData = !item || !item.price || !item.name || item.name.indexOf("Product #") === 0;
    if (missingData) {
      var btn = document.querySelector('[data-gl-action="compare-toggle"][data-product-id="' + id + '"]') ||
        document.querySelector('[data-gl-action="quick-view"][data-product-id="' + id + '"]') ||
        document.querySelector('[data-product-id="' + id + '"]');
      var card = btn ? (btn.closest('.gl-product-card') || btn.closest('.gl-product-card-vertical-custom') || btn.closest('.gl-product-card-horizontal-custom') || btn.closest('.product-card') || btn.closest('.product-single')) : null;
      if (!card) {
        var cardLink = document.querySelector('a[href*="/products/"][data-product-id="' + id + '"]') || document.querySelector('.gl-product-card[data-product-id="' + id + '"]');
        if (cardLink) card = cardLink.closest('.gl-product-card') || cardLink;
      }
      var pPrice = (btn && btn.getAttribute("data-product-price")) || "";
      if (!pPrice && card) {
        var priceEl = card.querySelector('.gl-product-card-price .current, [data-product-price-current], .price, [data-product-price]');
        if (priceEl) pPrice = priceEl.textContent.trim();
      }
      var pName = (btn && btn.getAttribute("data-product-name")) || (card && card.querySelector('.gl-product-card-title a, .product-title, h1, h2, h3') ? card.querySelector('.gl-product-card-title a, .product-title, h1, h2, h3').textContent.trim() : "");
      var pImg = (btn && btn.getAttribute("data-product-image")) || (card && card.querySelector('.gl-product-card-image img, img') ? card.querySelector('.gl-product-card-image img, img').getAttribute('src') : "");
      var pUrl = (btn && btn.getAttribute("data-product-url")) || (card && card.querySelector('a[href]') ? card.querySelector('a[href]').getAttribute('href') : "");

      map[id] = {
        id: id,
        name: pName || (item && item.name) || "Product #" + id,
        url: pUrl || (item && item.url) || "#",
        image: pImg || (item && item.image) || "",
        price: pPrice || (item && item.price) || "",
        rating: (btn && btn.getAttribute("data-product-rating")) || (item && item.rating) || "0",
        label: (btn && btn.getAttribute("data-product-label")) || (item && item.label) || "",
        type: (btn && btn.getAttribute("data-product-type")) || (item && item.type) || "",
        status: (btn && btn.getAttribute("data-product-status")) || (item && item.status) || "",
        in_stock: (btn && btn.getAttribute("data-product-in-stock") !== "false") || (item && item.in_stock !== false)
      };
      mapModified = true;
    }
  });

  if (mapModified) {
    storeCompareMap(map);
  }

  var compareList = items.map(function (id) {
    return map[id] || { id: id, name: "Product #" + id, url: "#", image: "", price: "", rating: "0", in_stock: true };
  });

  var isRtl = document.documentElement.dir === "rtl" || document.body.dir === "rtl" || document.documentElement.lang === "ar";
  var placeholder = "https://azzrk.dev.gosharry.com/themes/shop/default/build/assets/medium-product-placeholder-INODB-G2.webp";

  var emptyStateEl = document.getElementById("compare-empty-state");
  var contentWrapEl = document.getElementById("compare-content-wrap");

  // Toggle Clear All button visibility
  if (clearBtn) {
    clearBtn.style.display = compareList.length > 0 ? "inline-flex" : "none";
  }

  // Empty state handling
  if (compareList.length === 0) {
    if (emptyStateEl) {
      emptyStateEl.classList.remove("hidden");
      emptyStateEl.style.display = "flex";
    }
    if (contentWrapEl) {
      contentWrapEl.classList.add("hidden");
      contentWrapEl.style.display = "none";
    }
    if (container) {
      container.innerHTML = "";
    }
    if (mobileContainer) {
      mobileContainer.innerHTML = "";
    }

    // Bind empty state CTA click to close modal
    var emptyCta = document.getElementById("compareEmptyCta");
    if (emptyCta) {
      emptyCta.onclick = function () {
        closeCompareModal();
      };
    }
    return;
  }

  // Active items present: show content, hide empty state
  if (emptyStateEl) {
    emptyStateEl.classList.add("hidden");
    emptyStateEl.style.display = "none";
  }
  if (contentWrapEl) {
    contentWrapEl.classList.remove("hidden");
    contentWrapEl.style.display = "block";
  }

  // ========= DESKTOP TABLE (Food Theme Structure) =============
  if (container) {
    container.innerHTML = "";
    var headerPct = 16;
    var prodPct = compareList.length > 0 ? ((100 - headerPct) / compareList.length) : 0;

    var table = container.closest("table") || document.getElementById("compare-table");
    if (table) {
      var oldColgroup = table.querySelector("colgroup");
      if (oldColgroup) {
        oldColgroup.remove();
      }
      var colgroup = document.createElement("colgroup");
      var headerCol = document.createElement("col");
      headerCol.style.width = headerPct + "%";
      colgroup.appendChild(headerCol);

      compareList.forEach(function () {
        var prodCol = document.createElement("col");
        prodCol.style.width = prodPct + "%";
        colgroup.appendChild(prodCol);
      });
      table.insertBefore(colgroup, table.firstChild);
    }

    var labels = {
      ar: {
        product: "الصنف",
        price: "السعر",
        rating: "التقييم",
        status: "حالة التوفر",
        action: "الطلب"
      },
      en: {
        product: "Item / Dish",
        price: "Price",
        rating: "Rating",
        status: "Availability",
        action: "Order"
      }
    };

    var selected = isRtl ? labels.ar : labels.en;
    var rows = [
      { key: "product", label: selected.product },
      { key: "price", label: selected.price },
      { key: "rating", label: selected.rating },
      { key: "status", label: selected.status },
      { key: "action", label: selected.action }
    ];

    rows.forEach(function (row) {
      var tr = document.createElement("tr");
      tr.className = "compare-table-row compare-row-" + row.key;

      var labelCell = document.createElement("th");
      labelCell.className = "compare-row-header";
      labelCell.scope = "row";
      labelCell.textContent = row.label;
      labelCell.style.width = headerPct + "%";
      tr.appendChild(labelCell);

      compareList.forEach(function (product) {
        var td = document.createElement("td");
        td.className = "compare-table-cell compare-cell-" + row.key;
        td.style.width = prodPct + "%";
        var pid = product.id;
        var imgSrc = product.image || placeholder;
        var ratingNum = parseFloat(product.rating || "0");
        var isOutOfStock = (product.status || "").toLowerCase() === "out_of_stock" || product.status === "outofstock" || product.in_stock === false || product.in_stock === 0 || product.in_stock === "false" || product.is_out_of_stock;
        var actLabel = getProductActionLabel(product, isRtl);
        var isSimple = !product.type || product.type === "simple" || product.type === "virtual";

        switch (row.key) {
          case "product":
            td.innerHTML =
              '<div class="compare-product-showcase">' +
                '<div class="compare-product-img-box">' +
                  '<a href="' + (product.url || "#") + '" class="compare-img-link">' +
                    '<img src="' + imgSrc + '" alt="' + (product.name || "") + '" class="compare-product-img" loading="lazy" />' +
                  '</a>' +
                  '<button type="button" class="remove-product compare-delete-btn" data-id="' + pid + '" title="' + (isRtl ? 'إزالة من المقارنة' : 'Remove item') + '">' +
                    '<i class="fa-solid fa-trash-can"></i>' +
                  '</button>' +
                '</div>' +
                '<a href="' + (product.url || "#") + '" class="compare-title-link">' +
                  '<h4 class="compare-product-name">' + (product.name || "Product") + '</h4>' +
                '</a>' +
              '</div>';
            break;

          case "price":
            td.innerHTML = '<div class="gl-compare-price">' + formatComparePrice(product.price || "") + '</div>';
            break;

          case "rating":
            if (ratingNum > 0) {
              td.innerHTML =
                '<div class="compare-rating-badge">' +
                  '<i class="fa-solid fa-star text-amber-400"></i>' +
                  '<span class="compare-rating-val">' + formatLocaleNumber(product.rating || "0") + '</span>' +
                '</div>';
            } else {
              td.innerHTML = '<span class="compare-no-rating">' + (isRtl ? 'لا توجد تقييمات' : 'No ratings yet') + '</span>';
            }
            break;

          case "status":
            if (isOutOfStock) {
              td.innerHTML =
                '<span class="compare-stock-badge out-of-stock">' +
                  '<i class="fa-solid fa-circle-xmark"></i> ' +
                  '<span>' + (isRtl ? 'غير متوفر' : 'Out of Stock') + '</span>' +
                '</span>';
            } else {
              td.innerHTML =
                '<span class="compare-stock-badge in-stock">' +
                  '<i class="fa-solid fa-circle-check"></i> ' +
                  '<span>' + (isRtl ? 'متوفر' : 'In Stock') + '</span>' +
                '</span>';
            }
            break;

          case "action":
            if (isOutOfStock) {
              td.innerHTML =
                '<span class="compare-cta-btn disabled cursor-not-allowed">' +
                  actLabel +
                '</span>';
            } else if (isSimple) {
              td.innerHTML =
                '<a href="' + (product.url || "#") + '" class="compare-cta-btn primary">' +
                  '<i class="fa-solid fa-bag-shopping"></i> ' +
                  '<span>' + actLabel + '</span>' +
                '</a>';
            } else {
              td.innerHTML =
                '<a href="' + (product.url || "#") + '" class="compare-cta-btn secondary">' +
                  '<span>' + actLabel + '</span> ' +
                  '<i class="fa-solid fa-chevron-left rtl:rotate-0 ltr:rotate-180 text-xs"></i>' +
                '</a>';
            }
            break;
        }

        tr.appendChild(td);
      });

      container.appendChild(tr);
    });
  }

  // =============== MOBILE VIEW (Food Card Grid) ================
  if (mobileContainer) {
    mobileContainer.innerHTML = "";

    compareList.forEach(function (product) {
      var pid = product.id;
      var imgSrc = product.image || placeholder;
      var actLabelMobile = getProductActionLabel(product, isRtl);
      var isOutOfStockMobile = (product.status || "").toLowerCase() === "out_of_stock" || product.status === "outofstock" || product.in_stock === false || product.in_stock === 0 || product.in_stock === "false" || product.is_out_of_stock;
      var ratingNumMobile = parseFloat(product.rating || "0");
      var isSimpleMobile = !product.type || product.type === "simple" || product.type === "virtual";

      var actionBtnHtml = isOutOfStockMobile
        ? '<span class="compare-cta-btn disabled w-full text-center">' + actLabelMobile + '</span>'
        : (isSimpleMobile
          ? '<a href="' + (product.url || "#") + '" class="compare-cta-btn primary w-full"><i class="fa-solid fa-bag-shopping"></i> <span>' + actLabelMobile + '</span></a>'
          : '<a href="' + (product.url || "#") + '" class="compare-cta-btn secondary w-full"><span>' + actLabelMobile + '</span> <i class="fa-solid fa-chevron-left rtl:rotate-0 ltr:rotate-180 text-xs"></i></a>');

      var stockBadgeHtml = isOutOfStockMobile
        ? '<span class="compare-stock-badge out-of-stock text-xs"><i class="fa-solid fa-circle-xmark"></i> ' + (isRtl ? 'غير متوفر' : 'Out of Stock') + '</span>'
        : '<span class="compare-stock-badge in-stock text-xs"><i class="fa-solid fa-circle-check"></i> ' + (isRtl ? 'متوفر' : 'In Stock') + '</span>';

      var ratingHtml = ratingNumMobile > 0
        ? '<div class="compare-rating-badge text-xs"><i class="fa-solid fa-star text-amber-400"></i><span>' + formatLocaleNumber(product.rating || "0") + '</span></div>'
        : '';

      var card =
        '<div class="compare-mobile-card">' +
          '<div class="compare-mobile-card-top">' +
            '<div class="compare-mobile-img-wrap">' +
              '<a href="' + (product.url || "#") + '">' +
                '<img src="' + imgSrc + '" alt="' + (product.name || "") + '" class="compare-mobile-img" loading="lazy" />' +
              '</a>' +
            '</div>' +
            '<div class="compare-mobile-content">' +
              '<div class="compare-mobile-header-row">' +
                stockBadgeHtml +
                '<button type="button" class="remove-product compare-mobile-delete-btn" data-id="' + pid + '" title="' + (isRtl ? 'إزالة' : 'Remove') + '">' +
                  '<i class="fa-solid fa-trash-can"></i>' +
                '</button>' +
              '</div>' +
              '<a href="' + (product.url || "#") + '" class="compare-title-link">' +
                '<h4 class="compare-mobile-name">' + (product.name || "Product") + '</h4>' +
              '</a>' +
              '<div class="compare-mobile-meta-row">' +
                '<div class="gl-compare-price">' + formatComparePrice(product.price || "") + '</div>' +
                ratingHtml +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="compare-mobile-card-bottom">' +
            actionBtnHtml +
          '</div>' +
        '</div>';

      mobileContainer.insertAdjacentHTML("beforeend", card);
    });
  }

  // Bind remove handlers for both desktop & mobile views
  document.querySelectorAll(".remove-product, [data-compare-remove-id]").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var id = parseInt(btn.getAttribute("data-id") || btn.getAttribute("data-compare-remove-id"), 10);
      if (id) {
        removeCompareItem(id);
      }
    });
  });
}

export function removeCompareItem(id) {
  var numericId = parseInt(id, 10);
  if (!numericId) return;

  var currentItems = loadStoredCompareItems().filter(function (itemId) {
    return itemId !== numericId;
  });
  var map = getStoredCompareMap();
  delete map[numericId];

  storeCompareItems(currentItems, map);

  if (window.glamourTheme && window.glamourTheme.state && window.glamourTheme.state.compareItems) {
    window.glamourTheme.state.compareItems.delete(numericId);
  }

  updateCompareUI(currentItems);

  if (window.glamourTheme && window.glamourTheme.actions) {
    if (window.glamourTheme.actions.hydrateActionButtons) {
      window.glamourTheme.actions.hydrateActionButtons();
    }
    if (window.glamourTheme.actions.deleteCompareItemFromServer) {
      window.glamourTheme.actions.deleteCompareItemFromServer(numericId);
    }
  }

  renderCompareModal();
}

export function openMobileMenu() {
  var mobileMenu = document.querySelector(".gl-mobile-menu") || document.getElementById("mobileMenu");
  var overlay = document.querySelector(".gl-mobile-overlay") || document.getElementById("mobileOverlay");

  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "gl-mobile-overlay";
    overlay.id = "mobileOverlay";
    document.body.appendChild(overlay);
  }

  if (mobileMenu) {
    mobileMenu.classList.add("is-active");
    mobileMenu.setAttribute("aria-hidden", "false");
  }

  if (overlay) {
    overlay.classList.add("is-active");
  }

  document.querySelectorAll(".gl-menu-toggle").forEach(function (btn) {
    btn.setAttribute("aria-expanded", "true");
  });

  document.body.style.overflow = "hidden";
}

export function closeMobileMenu() {
  var mobileMenu = document.querySelector(".gl-mobile-menu") || document.getElementById("mobileMenu");
  var overlay = document.querySelector(".gl-mobile-overlay") || document.getElementById("mobileOverlay");

  if (mobileMenu) {
    mobileMenu.classList.remove("is-active");
    mobileMenu.setAttribute("aria-hidden", "true");
  }

  if (overlay) {
    overlay.classList.remove("is-active");
  }

  document.querySelectorAll(".gl-menu-toggle").forEach(function (btn) {
    btn.setAttribute("aria-expanded", "false");
  });

  document.body.style.overflow = "";
}

export function toggleMobileMenu() {
  var mobileMenu = document.querySelector(".gl-mobile-menu") || document.getElementById("mobileMenu");
  if (mobileMenu && mobileMenu.classList.contains("is-active")) {
    closeMobileMenu();
  } else {
    openMobileMenu();
  }
}

export function initMobileMenuEvents() {
  if (document.documentElement.dataset.mobileMenuInitialized) {
    return;
  }
  document.documentElement.dataset.mobileMenuInitialized = "true";

  document.addEventListener("click", function (event) {
    // Menu toggle button
    var toggleBtn = event.target.closest(".gl-menu-toggle, [data-menu-toggle], [aria-controls='mobileMenu']");
    if (toggleBtn) {
      event.preventDefault();
      event.stopPropagation();
      toggleMobileMenu();
      return;
    }

    // Menu close button
    var closeBtn = event.target.closest(".gl-mobile-menu-close, [data-menu-close]");
    if (closeBtn) {
      event.preventDefault();
      event.stopPropagation();
      closeMobileMenu();
      return;
    }

    // If clicking a sub-link inside dropdown, let standard navigation happen
    if (event.target.closest(".gl-mobile-nav-dropdown-link, .gl-mobile-nav-dropdown a")) {
      return;
    }

    // Mobile submenu toggle: clicking chevron button, parent nav link, or parent nav row
    var mobileParentTrigger = event.target.closest(
      ".gl-mobile-nav-toggle, " +
      ".gl-mobile-has-children > .gl-mobile-nav-row, " +
      ".gl-mobile-has-children > .gl-mobile-nav-row > .gl-mobile-nav-link, " +
      ".gl-mobile-has-children > .gl-mobile-nav-link, " +
      ".gl-mobile-has-children"
    );

    if (mobileParentTrigger) {
      event.preventDefault();
      event.stopPropagation();
      var item = mobileParentTrigger.closest(".gl-mobile-nav-item, .gl-mobile-has-children");
      if (item) {
        var isOpen = item.classList.toggle("is-open");
        item.classList.toggle("open", isOpen);
        var toggleBtnChild = item.querySelector(".gl-mobile-nav-toggle");
        if (toggleBtnChild) {
          toggleBtnChild.setAttribute("aria-expanded", String(isOpen));
        }
      }
      return;
    }

    // Overlay click
    var overlay = event.target.closest(".gl-mobile-overlay");
    if (overlay) {
      event.preventDefault();
      event.stopPropagation();
      closeMobileMenu();
      return;
    }

    // Click outside open mobile menu
    var activeMenu = document.querySelector(".gl-mobile-menu.is-active");
    if (activeMenu && !activeMenu.contains(event.target)) {
      closeMobileMenu();
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      var activeMenu = document.querySelector(".gl-mobile-menu.is-active");
      if (activeMenu) {
        closeMobileMenu();
      }
    }
  });
}

export function initShareEvents() {
  if (document.documentElement.dataset.shareEventsInitialized === "true") {
    return;
  }
  document.documentElement.dataset.shareEventsInitialized = "true";

  document.addEventListener("click", function (event) {
    // 1. Share Button Click (e.g. .share-trigger, .gl-gallery-share-btn)
    var shareBtn = event.target.closest(".share-trigger, .gl-gallery-share-btn");
    if (shareBtn) {
      event.preventDefault();
      event.stopPropagation();

      var wrapper = shareBtn.closest(".gl-floating-share-wrapper, .rt-floating-share-wrap");
      var dropdown = wrapper ? wrapper.querySelector(".share-dropdown") : null;
      var shareUrl = shareBtn.getAttribute("data-share-url") || window.location.href;
      var shareTitle = document.title;

      // Native Web Share API on mobile devices
      if (navigator.share && /mobile|android|iphone|ipad/i.test(navigator.userAgent)) {
        navigator.share({
          title: shareTitle,
          url: shareUrl
        }).catch(function () {});
        return;
      }

      // Fallback: Toggle share-dropdown menu
      if (dropdown) {
        var isOpen = dropdown.classList.toggle("active");
        shareBtn.setAttribute("aria-expanded", String(isOpen));
      }
      return;
    }

    // 2. Copy Link Button inside Share Dropdown
    var copyBtn = event.target.closest(".gl-share-copy-link-btn, [data-share-copy-url]");
    if (copyBtn) {
      event.preventDefault();
      event.stopPropagation();

      var copyUrl = copyBtn.getAttribute("data-share-copy-url") || window.location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(copyUrl).then(function () {
          var isAr = document.documentElement.dir === 'rtl' || document.documentElement.lang === 'ar';
          showToast('success', isAr ? 'تم نسخ الرابط إلى الحافظة' : 'Link copied to clipboard');
        }).catch(function () {});
      } else {
        var tempInput = document.createElement("input");
        tempInput.value = copyUrl;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand("copy");
        document.body.removeChild(tempInput);
        var isAr = document.documentElement.dir === 'rtl' || document.documentElement.lang === 'ar';
        showToast('success', isAr ? 'تم نسخ الرابط إلى الحافظة' : 'Link copied to clipboard');
      }

      var dropdown = copyBtn.closest(".share-dropdown");
      if (dropdown) {
        dropdown.classList.remove("active");
      }
      return;
    }

    // 3. Click outside to close open share dropdowns
    var activeDropdowns = document.querySelectorAll(".gl-floating-share-wrapper .share-dropdown.active, .rt-floating-share-wrap .share-dropdown.active");
    if (activeDropdowns.length > 0) {
      var isInsideWrapper = event.target.closest(".gl-floating-share-wrapper");
      if (!isInsideWrapper) {
        activeDropdowns.forEach(function (d) {
          d.classList.remove("active");
        });
      }
    }
  });
}

export function initLightbox() {
  if (document.documentElement.dataset.lightboxInitialized === "true") {
    return;
  }
  document.documentElement.dataset.lightboxInitialized = "true";

  var lightbox = document.getElementById("glLightbox");
  if (!lightbox) {
    lightbox = document.createElement("div");
    lightbox.id = "glLightbox";
    lightbox.className = "gl-lightbox";
    lightbox.setAttribute("aria-hidden", "true");
    lightbox.setAttribute("role", "dialog");
    lightbox.innerHTML =
      '<button type="button" class="gl-lightbox__close" aria-label="Close Lightbox">&times;</button>' +
      '<button type="button" class="gl-lightbox__prev" aria-label="Previous Image">' +
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>' +
      '</button>' +
      '<img src="" alt="" class="gl-lightbox__img">' +
      '<button type="button" class="gl-lightbox__next" aria-label="Next Image">' +
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"></polyline></svg>' +
      '</button>';
    document.body.appendChild(lightbox);
  }

  var lightboxImg = lightbox.querySelector(".gl-lightbox__img");
  var prevBtn = lightbox.querySelector(".gl-lightbox__prev");
  var nextBtn = lightbox.querySelector(".gl-lightbox__next");

  var images = [];
  var currentIndex = 0;

  function updateLightboxState() {
    if (!images.length || currentIndex < 0 || currentIndex >= images.length) return;
    lightboxImg.src = images[currentIndex];
    if (prevBtn) prevBtn.style.display = images.length > 1 ? "flex" : "none";
    if (nextBtn) nextBtn.style.display = images.length > 1 ? "flex" : "none";
  }

  function openLightbox(urlList, index) {
    images = urlList && urlList.length ? urlList : [];
    currentIndex = index || 0;
    if (!images.length) return;

    updateLightboxState();
    lightbox.classList.add("active", "is-active");
    lightbox.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    lightbox.classList.remove("active", "is-active");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function nextImage() {
    if (!images.length) return;
    currentIndex = (currentIndex + 1) % images.length;
    updateLightboxState();
  }

  function prevImage() {
    if (!images.length) return;
    currentIndex = (currentIndex - 1 + images.length) % images.length;
    updateLightboxState();
  }

  document.addEventListener("click", function (event) {
    var mainImg = event.target.closest("#glMainProductImage, .gl-product-gallery-main img, [data-lightbox-trigger]");
    if (mainImg) {
      event.preventDefault();
      var galleryContainer = mainImg.closest(".gl-product-gallery") || document.body;
      var imgEls = Array.from(galleryContainer.querySelectorAll("#glMainProductImage, .gl-product-gallery-main img, .gl-product-gallery-thumbs img, [data-lightbox-trigger]"));

      var urlList = [];
      imgEls.forEach(function (el) {
        var url = el.getAttribute("data-full") || el.getAttribute("data-src") || el.src;
        if (url && urlList.indexOf(url) === -1) {
          urlList.push(url);
        }
      });

      var currentUrl = mainImg.getAttribute("data-full") || mainImg.getAttribute("data-src") || mainImg.src;
      var activeIdx = urlList.indexOf(currentUrl);
      if (activeIdx === -1) activeIdx = 0;

      openLightbox(urlList, activeIdx);
      return;
    }

    if (event.target.closest(".gl-lightbox__close")) {
      event.preventDefault();
      closeLightbox();
      return;
    }

    if (event.target.closest(".gl-lightbox__prev")) {
      event.preventDefault();
      event.stopPropagation();
      prevImage();
      return;
    }

    if (event.target.closest(".gl-lightbox__next")) {
      event.preventDefault();
      event.stopPropagation();
      nextImage();
      return;
    }

    if (event.target === lightbox) {
      closeLightbox();
      return;
    }
  });

  document.addEventListener("keydown", function (event) {
    if (!lightbox.classList.contains("active")) return;
    if (event.key === "Escape") {
      closeLightbox();
    } else if (event.key === "ArrowRight") {
      if (document.documentElement.dir === "rtl") prevImage();
      else nextImage();
    } else if (event.key === "ArrowLeft") {
      if (document.documentElement.dir === "rtl") nextImage();
      else prevImage();
    }
  });
}