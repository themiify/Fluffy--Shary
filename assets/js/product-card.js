(function countdownOfferTimers() {
    if (typeof document === 'undefined') return;
    function parseDate(str) {
        if (!str) return null;
        var parts = str.split('-');
        if (parts.length !== 3) return null;
        return new Date(parts[0] + '-' + parts[1].padStart(2, '0') + '-' + parts[2].padStart(2, '0') + 'T23:59:59');
    }
    function pad(n) { return n < 10 ? '0' + n : n; }
    function updateAll() {
        document.querySelectorAll('.offer-timer').forEach(function(timer) {
            var end = timer.dataset.end;
            var endDate = parseDate(end);
            
            // لو مفيش تاريخ للعرض، اخفي العداد خالص
            if (!endDate) {
                timer.style.display = 'none';
                return;
            }
            
            // لو فيه تاريخ، تأكد إن العداد ظاهر
            timer.style.display = 'flex';
            
            var now = new Date();
            var diff = endDate - now;
            var days = 0, hours = 0, minutes = 0, seconds = 0;
            if (diff > 0) {
                days = Math.floor(diff / (1000 * 60 * 60 * 24));
                hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
                minutes = Math.floor((diff / (1000 * 60)) % 60);
                seconds = Math.floor((diff / 1000) % 60);
            }
            var d = timer.querySelector('.countdown-days');
            var h = timer.querySelector('.countdown-hours');
            var m = timer.querySelector('.countdown-minutes');
            var s = timer.querySelector('.countdown-seconds');
            if (d) d.textContent = pad(days);
            if (h) h.textContent = pad(hours);
            if (m) m.textContent = pad(minutes);
            if (s) s.textContent = pad(seconds);
            
            // إذا انتهى العرض
            if (diff <= 0) {
                if (d) d.textContent = '00';
                if (h) h.textContent = '00';
                if (m) m.textContent = '00';
                if (s) s.textContent = '00';
                var label = timer.querySelector('.offer-timer-label');
                if (label) label.textContent = 'انتهاء العرض';
                
                // إخفاء العداد وتاريخ النهاية
                var timerValues = timer.querySelector('.offer-timer-values');
                var timerEnd = timer.querySelector('.offer-timer-end');
                
                if (timerValues) timerValues.style.display = 'none';
                if (timerEnd) timerEnd.style.display = 'none';
            } else {
                // إذا العرض لسه شغال، تأكد إن كل حاجة ظاهرة
                var timerValues = timer.querySelector('.offer-timer-values');
                var timerEnd = timer.querySelector('.offer-timer-end');
                
                if (timerValues) timerValues.style.display = 'flex';
                if (timerEnd) timerEnd.style.display = 'block';
            }
        });
    }
    updateAll();
    setInterval(updateAll, 1000);
})();
'use strict';

/**
 * product-card.js
 *
 * Shared product card HTML builder used by all sections that render product
 * cards (category-carousel, product-spotlight, etc.).
 *
 * Liquid sections pre-bake all action URLs + i18n labels into data-* attrs on
 * the section element.  Buttons use data-gl-action so glamour-pro.js event
 * delegation handles cart / wishlist / compare with no extra wiring here.
 *
 * Usage:
 *   import { buildProductCardHtml } from './product-card.js';
 *
 *   const html = buildProductCardHtml(product, {
 *     addToCartUrl,
 *     wishlistUrl,
 *     wishlistIndexUrl,
 *     compareUrl,
 *     compareIndexUrl,
 *     compareDestroyUrl,
 *     loginUrl,
 *     addToCartLabel,
 *     addToWishlistLabel,
 *     removeFromWishlistLabel,
 *     addToCompareLabel,
 *     removeFromCompareLabel,
 *     saleLabel,
 *     newLabel,
 *     quickViewLabel,
 *     cardClass,        // extra CSS class string (optional)
 *     showActions,      // bool — default true
 *   });
 */

const SVG_CART = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>';
const SVG_WISHLIST = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>';
const SVG_COMPARE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line></svg>';
const SVG_EYE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>';

/**
 * Resolve image URL from a Bagisto product object (handles multiple shapes).
 *
 * @param {object} p
 * @returns {string}
 */
export function getProductImageUrl(p) {
    if (!p) return '';
    return p.image
        || (p.base_image && (p.base_image.medium_image_url || p.base_image.small_image_url || p.base_image.url || p.base_image.original_image_url))
        || (p.images && p.images[0] && (p.images[0].url || p.images[0].medium_image_url || p.images[0].small_image_url))
        || '';
}

export function formatCardPrice(val, defaultCurrency) {
    if (val == null || val === '') return '';
    var str = String(val).trim();
    if (defaultCurrency && !str.includes(defaultCurrency)) {
        return str + ' ' + defaultCurrency;
    }
    return str;
}

export function hydrateProductCardPrices(root) {
    // Intentionally no-op: price and currency are displayed as they are from the backend
}

/**
 * Build the full product card HTML string.
 *
 * @param {object} p      - Product object from Bagisto shop API
 * @param {object} opts   - Label + URL options (all optional with empty fallbacks)
 * @returns {string}
 */
export function buildProductCardHtml(p, opts) {
    if (!p) return '';
    opts = opts || {};

    var cardClass = opts.cardClass || '';
    var showActions = opts.showActions !== false;
    var imageFit = opts.imageFit || 'cover';
    var bgStyle = opts.bgStyle || opts.productCardBgStyle || 'partial';
    var bgClass = 'gl-product-card-bg-' + bgStyle;
    var finalCardClass = [cardClass, bgClass].filter(Boolean).join(' ');

    var addToCartUrl = opts.addToCartUrl || '';
    var wishlistUrl = opts.wishlistUrl || '';
    var wishlistIndexUrl = opts.wishlistIndexUrl || '';
    var compareUrl = opts.compareUrl || '';
    var compareIndexUrl = opts.compareIndexUrl || '';
    var compareDestroyUrl = opts.compareDestroyUrl || '';
    var loginUrl = opts.loginUrl || '';

    var addToCartLabel = opts.addToCartLabel || 'Add to Cart';
    var addToWishlistLabel = opts.addToWishlistLabel || 'Add to Wishlist';
    var removeFromWishlistLabel = opts.removeFromWishlistLabel || 'Remove from Wishlist';
    var addToCompareLabel = opts.addToCompareLabel || 'Add to Compare';
    var removeFromCompareLabel = opts.removeFromCompareLabel || 'Remove from Compare';
    var saleLabel = opts.saleLabel || 'Sale';
    var newLabel = opts.newLabel || 'New';
    var quickViewLabel = opts.quickViewLabel || 'Quick View';

    var isSimple = !p.type || p.type === 'simple' || p.type === 'virtual';
    var productUrl = p.url || (p.url_key ? ('/products/' + p.url_key) : '') || (p.slug ? ('/products/' + p.slug) : '') || '#';
    var productName = p.name || p.title || p.name_ar || p.title_ar || (p.ar && (p.ar.name || p.ar.title)) || p.name_default || (p.translations && p.translations.ar && (p.translations.ar.name || p.translations.ar.title)) || '';
    var imageUrl = getProductImageUrl(p);
    var imageHtml = imageUrl
        ? '<a href="' + productUrl + '"><img src="' + imageUrl + '" alt="' + _esc(productName) + '" loading="lazy" style="object-fit:' + imageFit + ';" onerror="this.style.display=\'none\'"></a>'
        : '<div class="gl-product-placeholder"></div>';

    var badges = (p.is_new ? '<span class="gl-badge gl-badge-accent">' + newLabel + '</span>' : '')
        + ((p.special_price || p.on_sale) ? '<span class="gl-badge gl-badge-hot">' + saleLabel + '</span>' : '');

    var currentPrice = p.formated_price || p.formatted_price || (p.prices && p.prices.final && p.prices.final.formatted_price) || p.price || '';
    var regularPrice = p.formated_regular_price || p.formatted_regular_price || (p.prices && p.prices.regular && p.prices.regular.formatted_price) || '';

    var currentPriceHtml = formatCardPrice(currentPrice);
    var regularPriceHtml = regularPrice ? formatCardPrice(regularPrice) : '';

    var priceHtml = '<div class="gl-product-card-price' + ((p.special_price || p.on_sale || regularPrice) ? ' has-discount' : '') + '">'
        + '<span class="current">' + currentPriceHtml + '</span>'
        + ((p.special_price || p.on_sale || regularPrice)
            ? '<span class="original">' + regularPriceHtml + '</span>'
            : '')
        + '</div>';

    var actionsHtml = '';
    if (showActions) {
        var cartBtn = isSimple
            ? '<button type="button" class="gl-product-card-action-btn" aria-label="' + addToCartLabel + '"'
                + ' data-gl-action="quick-add"'
                + ' data-product-id="' + p.id + '"'
                + ' data-add-to-cart-url="' + addToCartUrl + '">'
                + SVG_CART + '</button>'
            : '<a href="' + productUrl + '" class="gl-product-card-action-btn" aria-label="' + addToCartLabel + '">' + SVG_CART + '</a>';

        var wishBtn = '<button class="gl-product-card-action-btn" type="button"'
            + ' data-gl-action="wishlist-toggle"'
            + ' data-product-id="' + p.id + '"'
            + ' data-wishlist-url="' + wishlistUrl + '"'
            + ' data-wishlist-index-url="' + wishlistIndexUrl + '"'
            + ' data-login-url="' + loginUrl + '"'
            + ' data-active-label="' + removeFromWishlistLabel + '"'
            + ' data-inactive-label="' + addToWishlistLabel + '"'
            + ' aria-pressed="false"'
            + ' aria-label="' + addToWishlistLabel + '">'
            + SVG_WISHLIST + '</button>';

        var compareBtn = compareUrl
            ? '<button class="gl-product-card-action-btn" type="button"'
                + ' data-gl-action="compare-toggle"'
                + ' data-product-id="' + p.id + '"'
                + ' data-product-name="' + _esc(productName) + '"'
                + ' data-product-url="' + productUrl + '"'
                + ' data-product-image="' + imageUrl + '"'
                + ' data-product-price="' + _esc(currentPrice) + '"'
                + ' data-product-rating="' + (p.avg_rating || p.rating || '0') + '"'
                + ' data-product-label="' + _esc(addToCartLabel) + '"'
                + ' data-product-type="' + _esc(p.type || '') + '"'
                + ' data-product-status="' + _esc(p.status || '') + '"'
                + ' data-product-in-stock="' + (p.in_stock !== false && p.in_stock !== 0 && p.in_stock !== 'false' && p.status !== 'out_of_stock') + '"'
                + ' data-compare-url="' + compareUrl + '"'
                + ' data-compare-index-url="' + compareIndexUrl + '"'
                + ' data-compare-destroy-url="' + (compareDestroyUrl || compareUrl) + '"'
                + ' data-login-url="' + loginUrl + '"'
                + ' data-added-message="' + addToCompareLabel + '"'
                + ' data-removed-message="' + removeFromCompareLabel + '"'
                + ' aria-pressed="false"'
                + ' aria-label="' + addToCompareLabel + '">'
                + SVG_COMPARE + '</button>'
            : '';

        var viewBtn = '<a href="' + productUrl + '" class="gl-product-card-action-btn" aria-label="' + quickViewLabel + '">'
            + SVG_EYE + '</a>';

        actionsHtml = '<div class="gl-product-card-actions">' + viewBtn + cartBtn + wishBtn + compareBtn + '</div>';
    }

    return '<div class="gl-product-card' + (finalCardClass ? ' ' + finalCardClass : '') + '" data-image-fit="' + imageFit + '" data-bg-style="' + bgStyle + '">'
        + '<div class="gl-product-card-image">'
        + imageHtml
        + (badges ? '<div class="gl-product-card-badges">' + badges + '</div>' : '')
        + actionsHtml
        + '</div>'
        + '<div class="gl-product-card-body">'
        + '<h3 class="gl-product-card-title line-clamp-2"><a href="' + productUrl + '" class="line-clamp-2">' + _esc(productName) + '</a></h3>'
        + priceHtml
        + '</div>'
        + '</div>';
}

function _esc(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Batch-hydrates every `[data-gl-hydrate-product-id]` skeleton on the page.
 *
 * Algorithm:
 *   1. Collect all uninitialized skeletons and mark them immediately.
 *   2. Group by `data-product-cards-url` (the batch endpoint URL stored on each skeleton).
 *   3. For each unique URL, fire ONE request: `?ids[]=1&ids[]=2&ids[]=3`.
 *      Response: { "data": { "3": "<html>", "1": "<html>", ... } }
 *   4. Swap each skeleton with the server-rendered card HTML.
 *
 * The card HTML is produced by product-card.liquid (Mode A) on the server --
 * the Liquid template is the single source of truth. JS is only a transport layer.
 *
 * Safe to call multiple times -- guards via `data-initialized`.
 */
export function initProductCardHydrator() {
    hydrateProductCardPrices();

    var pending = Array.from(
        document.querySelectorAll('[data-gl-hydrate-product-id]:not([data-initialized])')
    );

    if (pending.length === 0) return;

    function removeDeadCard(el) {
        if (!el) return null;
        var slide = el.closest('.swiper-slide');
        var swiperContainer = slide ? slide.closest('.swiper') : null;
        if (slide && slide.parentNode) {
            slide.parentNode.removeChild(slide);
            return swiperContainer;
        } else if (el.parentNode) {
            el.parentNode.removeChild(el);
        }
        return null;
    }

    // Mark all as initialised up-front to prevent double-fetch on re-entry
    pending.forEach(function (el) { el.dataset.initialized = 'true'; });

    // Group by batch endpoint URL
    var groups = {};
    pending.forEach(function (el) {
        var url = el.dataset.productCardsUrl || '';
        var id  = el.dataset.glHydrateProductId;
        var orientation = el.dataset.productCardOrientation || 'vertical';
        var actions = el.dataset.productCardActions || 'view,addToCart,wishlist,compare';
        var imageFit = el.dataset.imageFit || el.dataset.productImageFit || '';
        var bgStyle = el.dataset.bgStyle || el.dataset.productCardBgStyle || '';
        if (!url || !id) {
            removeDeadCard(el);
            return;
        }
        var groupKey = url + '::' + orientation + '::' + actions + '::' + imageFit + '::' + bgStyle;
        if (!groups[groupKey]) groups[groupKey] = { url: url, orientation: orientation, actions: actions, imageFit: imageFit, bgStyle: bgStyle, entries: [] };
        groups[groupKey].entries.push({ id: id, el: el });
    });

    // One fetch per unique base URL
    Object.keys(groups).forEach(function (groupKey) {
        var group = groups[groupKey];
        var baseUrl = group.url;
        var entries = group.entries;
        var qs = entries.map(function (e) { return 'ids[]=' + encodeURIComponent(e.id); }).join('&');
        qs += '&orientation=' + encodeURIComponent(group.orientation);
        qs += '&actions=' + encodeURIComponent(group.actions);
        if (group.imageFit) qs += '&image_fit=' + encodeURIComponent(group.imageFit);
        if (group.bgStyle) qs += '&bg_style=' + encodeURIComponent(group.bgStyle);
        var url = baseUrl + (baseUrl.indexOf('?') >= 0 ? '&' : '?') + qs;

        fetch(url, { headers: { 'X-Requested-With': 'XMLHttpRequest' } })
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            })
            .then(function (json) {
                var map = (json && json.data) || {};
                var affectedSwipers = [];

                entries.forEach(function (entry) {
                    var html = map[String(entry.id)];
                    if (html && html.trim() && entry.el.parentNode) {
                        var tmp = document.createElement('div');
                        tmp.innerHTML = html.trim();
                        var newCard = tmp.firstElementChild;
                        if (newCard) {
                            entry.el.parentNode.replaceChild(newCard, entry.el);
                            hydrateProductCardPrices(newCard);
                            return;
                        }
                    }

                    // Product deleted from store / no HTML returned: remove slide wrapper
                    var sw = removeDeadCard(entry.el);
                    if (sw && affectedSwipers.indexOf(sw) === -1) {
                        affectedSwipers.push(sw);
                    }
                });

                affectedSwipers.forEach(function (container) {
                    if (container && container.swiper && typeof container.swiper.update === 'function') {
                        container.swiper.update();
                    }
                });
            })
            .catch(function () {
                var affectedSwipers = [];
                entries.forEach(function (entry) {
                    var sw = removeDeadCard(entry.el);
                    if (sw && affectedSwipers.indexOf(sw) === -1) {
                        affectedSwipers.push(sw);
                    }
                });
                affectedSwipers.forEach(function (container) {
                    if (container && container.swiper && typeof container.swiper.update === 'function') {
                        container.swiper.update();
                    }
                });
            });
    });
}