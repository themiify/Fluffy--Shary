'use strict';

import { getProductImageUrl } from './product-card.js';

/**
 * product-spotlight.js
 *
 * Hydrates the Product Spotlight section by fetching a single product from
 * api_routes.products_index and injecting the image + details into the DOM.
 *
 * All API URLs are read from data-* attributes pre-baked by Liquid — no
 * hard-coding. Buttons use data-gl-action so glamour-pro.js event delegation
 * handles cart and wishlist actions with zero extra wiring here.
 */

const SVG_CART = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>';
const SVG_WISHLIST = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>';

export function initProductSpotlight() {
    document.querySelectorAll('[data-section="product-spotlight"]').forEach(function (sectionEl) {
        var productId = parseInt(sectionEl.dataset.productId, 10);
        var productsUrl = sectionEl.dataset.productsUrl;

        if (!productId || !productsUrl) return;

        var addToCartUrl = sectionEl.dataset.addToCartUrl || '';
        var wishlistUrl = sectionEl.dataset.wishlistUrl || '';
        var wishlistIndexUrl = sectionEl.dataset.wishlistIndexUrl || '';
        var loginUrl = sectionEl.dataset.loginUrl || '';
        var showRating = sectionEl.dataset.showRating !== 'false';
        var showDescription = sectionEl.dataset.showDescription !== 'false';
        var ctaLabel = sectionEl.dataset.ctaLabel || 'Shop Now';
        var addToCartLabel = sectionEl.dataset.addToCartLabel || 'Add to Cart';
        var addToWishlist = sectionEl.dataset.addToWishlistLabel || 'Add to Wishlist';
        var removeFromWishlist = sectionEl.dataset.removeFromWishlistLabel || 'Remove from Wishlist';

        fetch(productsUrl + '?id[]=' + productId, {
            headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        })
            .then(function (r) { return r.json(); })
            .then(function (json) {
                // Bagisto shop API: { data: [...] } (id[] filtered) or { data: { data: [...] } } (paginated)
                var list = (json.data && Array.isArray(json.data.data))
                    ? json.data.data
                    : (Array.isArray(json.data) ? json.data : []);
                var p = list.find(function (x) { return Number(x.id) === productId; });
                if (!p) return;

                var imgWrap = sectionEl.querySelector('.gl-spotlight-media-wrap');
                var contentEl = sectionEl.querySelector('.gl-spotlight-content');

                // ── Image ──
                if (imgWrap) {
                    var imageUrl = getProductImageUrl(p);
                    if (imageUrl) {
                        var placeholder = imgWrap.querySelector('.gl-spotlight-img-placeholder');
                        if (placeholder) placeholder.remove();
                        var img = document.createElement('img');
                        img.src = imageUrl;
                        img.alt = p.name || '';
                        img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
                        imgWrap.insertBefore(img, imgWrap.firstChild);
                    }
                }

                // ── Details ──
                if (!contentEl) return;

                var sku = p.sku ? '<p class="gl-spotlight-product-sku">SKU: ' + p.sku + '</p>' : '';

                var currentPrice = p.formated_price || p.formatted_price || (p.prices && p.prices.final && p.prices.final.formatted_price) || p.price || '';
                var regularPrice = p.formated_regular_price || p.formatted_regular_price || (p.prices && p.prices.regular && p.prices.regular.formatted_price) || '';

                var price = '<div class="gl-spotlight-product-price"><span class="current">'
                    + currentPrice + '</span>';
                if (p.special_price || regularPrice) {
                    price += '<span class="original">' + regularPrice + '</span>';
                }
                price += '</div>';

                var stars = '';
                if (showRating && p.reviews && p.reviews.average_rating > 0) {
                    var avg = Math.round(p.reviews.average_rating);
                    for (var s = 1; s <= 5; s++) {
                        stars += '<span class="gl-star' + (s <= avg ? ' filled' : '') + '">' + (s <= avg ? '★' : '☆') + '</span>';
                    }
                    stars = '<div class="gl-spotlight-product-rating">' + stars
                        + '<span style="font-size:0.8rem;color:var(--gl-muted,#9e8e95);">(' + (p.reviews.total || 0) + ')</span></div>';
                }

                var description = '';
                if (showDescription && p.short_description) {
                    description = '<p class="gl-spotlight-product-description">'
                        + p.short_description.replace(/<[^>]+>/g, '') + '</p>';
                }

                // Buttons — data-gl-action handled by glamour-pro.js event delegation
                var isSimple = !p.type || p.type === 'simple' || p.type === 'virtual';
                var cartBtn;
                if (isSimple) {
                    cartBtn = '<button type="button" class="gl-btn gl-btn-primary"'
                        + ' data-gl-action="quick-add"'
                        + ' data-product-id="' + p.id + '"'
                        + ' data-add-to-cart-url="' + addToCartUrl + '"'
                        + ' aria-label="' + addToCartLabel + '">'
                        + SVG_CART + ' ' + addToCartLabel
                        + '</button>';
                } else {
                    cartBtn = '<a href="' + (p.url || '#') + '" class="gl-btn gl-btn-primary">' + ctaLabel + '</a>';
                }

                var wishlistBtn = '<button type="button" class="gl-product-card-action-btn"'
                    + ' data-gl-action="wishlist-toggle"'
                    + ' data-product-id="' + p.id + '"'
                    + ' data-wishlist-url="' + wishlistUrl + '"'
                    + ' data-wishlist-index-url="' + wishlistIndexUrl + '"'
                    + ' data-login-url="' + loginUrl + '"'
                    + ' data-active-label="' + removeFromWishlist + '"'
                    + ' data-inactive-label="' + addToWishlist + '"'
                    + ' aria-label="' + addToWishlist + '"'
                    + ' aria-pressed="false">'
                    + SVG_WISHLIST
                    + '</button>';

                contentEl.innerHTML = sku
                    + '<h3 class="gl-spotlight-product-name">' + (p.name || '') + '</h3>'
                    + price
                    + stars
                    + description
                    + '<div class="gl-spotlight-actions">' + cartBtn + wishlistBtn + '</div>';
            })
            .catch(function () {
                // Fail silently — skeleton remains visible
            });
    });
}