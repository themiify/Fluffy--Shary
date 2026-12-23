import { storeCompareItems, loadStoredCompareItems, getStoredCompareMap, storeCompareMap, storeWishlistItems, loadStoredWishlistItems } from './state.js';
import { updateCompareUI } from './ui.js';

console.log('theme actions.js loaded');

export function createStorefrontActions(config) {
    var state = config.state;
    var apiClient = config.apiClient;
    var showToast = config.showToast;
    var setButtonLoading = config.setButtonLoading;
    var updateCartCount = config.updateCartCount;
    var updateWishlistCount = config.updateWishlistCount;
    var validateProductForm = config.validateProductForm;

    return {
        submitCartForm: submitCartForm,
        toggleWishlist: toggleWishlist,
        toggleCompare: toggleCompare,
        loadWishlistState: loadWishlistState,
        loadCompareState: loadCompareState,
        hydrateActionButtons: hydrateActionButtons,
        deleteCompareItemFromServer: deleteCompareItemFromServer,
        addCompareItemToServer: addCompareItemToServer,
        clearCompareItemsOnServer: clearCompareItemsOnServer,
    };

    function submitCartForm(form, isBuyNow) {
        var rawFormData = new FormData(form);
        var formData = new FormData();

        rawFormData.forEach(function (value, key) {
            // 1. Skip zero-quantity event tickets (e.g. booking[qty][3] = "0")
            if (key.indexOf('booking[qty]') === 0 && value === '0') {
                return;
            }

            // 2. Skip empty optional notes (e.g. booking[note] = "")
            if (key === 'booking[note]' && typeof value === 'string' && value.trim() === '') {
                return;
            }

            formData.append(key, value);
        });

        var submitButton = form.querySelector('button[type="submit"]');

        if (!validateProductForm(form)) {
            return;
        }

        if (!formData.get('quantity')) {
            formData.set('quantity', '1');
        }

        if (isBuyNow) {
            formData.set('is_buy_now', '1');
        }

        var rentalRoot = form.querySelector('[data-booking-slot-root][data-booking-mode="rental"]');
        if (rentalRoot) {
            var fromSelect = rentalRoot.querySelector('[name="booking[slot][from]"], [data-booking-rental-from]');
            var toSelect = rentalRoot.querySelector('[name="booking[slot][to]"], [data-booking-rental-to]');

            if (fromSelect && toSelect && fromSelect.selectedIndex >= 0 && toSelect.selectedIndex >= 0) {
                var fromOpt = fromSelect.options[fromSelect.selectedIndex];
                var toOpt = toSelect.options[toSelect.selectedIndex];
                var fromTime = fromOpt && fromOpt.value ? (fromOpt.getAttribute('data-time-label') || fromOpt.textContent.split(' — ')[0].trim()) : '';
                var toTime = toOpt && toOpt.value ? (toOpt.getAttribute('data-time-label') || toOpt.textContent.split(' — ')[0].trim()) : '';
                var fromTs = fromSelect.value || '';
                var toTs = toSelect.value || '';

                if (fromTime && toTime) {
                    formData.set('booking[slot][from_time]', fromTime);
                    formData.set('booking[slot][to_time]', toTime);
                    formData.set('booking[slot][from_title]', fromTime);
                    formData.set('booking[slot][to_title]', toTime);
                    formData.set('booking[from]', fromTime);
                    formData.set('booking[to]', toTime);
                    if (fromTs) formData.set('booking[slot][from_timestamp]', fromTs);
                    if (toTs) formData.set('booking[slot][to_timestamp]', toTs);
                    formData.set('booking[slot][time]', fromTime + ' - ' + toTime);
                }
            }
        }

        setButtonLoading(submitButton, true);

        apiClient.sendForm(form.getAttribute('action'), formData)
            .then(function (responseData) {
                var payload = unwrapPayload(responseData) || {};
                var cartPayload = unwrapPayload(payload.data) || payload.data || {};
                var message = payload.message || responseData.message;

                if (message) {
                    showToast('success', message);
                }

                // Check both unwrap levels — Bagisto may return items_count at
                // payload level { items_count } or nested cartPayload level.
                var newCount = (cartPayload && cartPayload.items_count !== undefined)
                    ? cartPayload.items_count
                    : (payload && payload.items_count !== undefined ? payload.items_count : null);

                if (newCount !== null) {
                    updateCartCount(Number(newCount));
                }

                document.dispatchEvent(new CustomEvent('gl:cart-updated'));

                if (payload.redirect || responseData.redirect) {
                    window.location.href = payload.redirect || responseData.redirect;
                }
            })
            .catch(function (error) {
                var errorData = error && error.data ? error.data : {};
                var message = errorData.message || errorData.error || 'Unable to add product to cart.';

                if (errorData.errors && typeof errorData.errors === 'object') {
                    var errorMessages = [];
                    Object.keys(errorData.errors).forEach(function (k) {
                        var errVal = errorData.errors[k];
                        if (Array.isArray(errVal)) {
                            errorMessages.push(errVal.join(', '));
                        } else if (typeof errVal === 'string') {
                            errorMessages.push(errVal);
                        }
                    });
                    if (errorMessages.length > 0) {
                        message = errorMessages.join(' | ');
                    }
                }

                showToast('error', message);

                if (errorData.redirect_uri && (error.status === 401 || errorData.redirect_uri.indexOf('/login') !== -1)) {
                    window.location.href = errorData.redirect_uri;
                }
            })
            .finally(function () {
                setButtonLoading(submitButton, false);
            });
    }

    function toggleWishlist(button) {
        var rawId = button.getAttribute('data-product-id');
        var productId = parseInt(rawId, 10);
        if (isNaN(productId) && rawId) {
            // Hash string IDs like "fb-1" to consistent positive integer
            var hash = 0;
            for (var i = 0; i < rawId.length; i++) {
                hash = ((hash << 5) - hash) + rawId.charCodeAt(i);
                hash |= 0;
            }
            productId = Math.abs(hash) || 1;
        }

        var wishlistUrl = button.getAttribute('data-wishlist-url') || '/api/customers/account/wishlist';
        var loginUrl = button.getAttribute('data-login-url');

        if (!productId) {
            return;
        }

        setButtonLoading(button, true);

        var isRtl = document.documentElement.dir === 'rtl' || document.body.dir === 'rtl' || document.documentElement.lang === 'ar';
        var addedMsg = button.getAttribute('data-added-message') || (isRtl ? 'تمت إضافة المنتج إلى المفضلة' : 'Product added to wishlist');
        var removedMsg = button.getAttribute('data-removed-message') || (isRtl ? 'تمت إزالة المنتج من المفضلة' : 'Product removed from wishlist');

        if (!state.auth || !state.auth.is_logged_in) {
            // Guest mode / preview mode: toggle locally in state and localStorage
            setTimeout(function () {
                var isActive = !state.wishlistItems.has(productId);

                if (isActive) {
                    state.wishlistItems.add(productId);
                    showToast('success', addedMsg);
                } else {
                    state.wishlistItems.delete(productId);
                    showToast('info', removedMsg);
                }

                storeWishlistItems(state.wishlistItems);
                setButtonLoading(button, false);
                hydrateActionButtons();
                if (typeof updateWishlistCount === 'function') {
                    updateWishlistCount(state.wishlistItems.size);
                }
            }, 300);
            return;
        }

        var formData = new FormData();
        formData.set('product_id', String(productId));

        apiClient.sendForm(wishlistUrl, formData)
            .then(function (responseData) {
                var payload = unwrapPayload(responseData) || {};
                var message = payload.message || responseData.message;
                var isActive = !state.wishlistItems.has(productId);

                if (isActive) {
                    state.wishlistItems.add(productId);
                } else {
                    state.wishlistItems.delete(productId);
                }

                storeWishlistItems(state.wishlistItems);
                if (typeof updateWishlistCount === 'function') {
                    updateWishlistCount(state.wishlistItems.size);
                }
                showToast('success', message || (isActive ? addedMsg : removedMsg));
            })
            .catch(function (error) {
                var errorData = error && error.data ? error.data : {};
                if (error.status === 401 && loginUrl) {
                    window.location.href = loginUrl;
                    return;
                }

                // Fallback toggle locally
                var isActive = !state.wishlistItems.has(productId);
                if (isActive) {
                    state.wishlistItems.add(productId);
                    showToast('success', addedMsg);
                } else {
                    state.wishlistItems.delete(productId);
                    showToast('info', removedMsg);
                }
                storeWishlistItems(state.wishlistItems);
                if (typeof updateWishlistCount === 'function') {
                    updateWishlistCount(state.wishlistItems.size);
                }
            })
            .finally(function () {
                setButtonLoading(button, false);
                hydrateActionButtons();
            });
    }

    function resolveNumericProductId(button) {
        var rawId = button.getAttribute('data-product-id');
        var productId = parseInt(rawId, 10);
        if (isNaN(productId) && rawId) {
            var hash = 0;
            for (var i = 0; i < rawId.length; i++) {
                hash = ((hash << 5) - hash) + rawId.charCodeAt(i);
                hash |= 0;
            }
            productId = Math.abs(hash) || 1;
        }
        return productId;
    }

    function extractProductCardData(button, productId) {
        var cardEl = button.closest('.gl-product-card') ||
            button.closest('.gl-product-card-vertical-custom') ||
            button.closest('.gl-product-card-horizontal-custom') ||
            button.closest('.rt-offer-card') ||
            button.closest('.rt-product-card') ||
            button.closest('.rt-sp-product-slide') ||
            button.closest('.product-card') ||
            button.closest('.product-single') ||
            button.closest('.product-detail');

        var titleEl = cardEl ? cardEl.querySelector('.gl-product-card-title a, .rt-offer-card-title a, .rt-offer-card-title, .rt-sp-card-title a, .rt-sp-card-title, .rt-card-title a, .rt-card-title, .product-title, h1, h2, h3') : null;
        var productName = button.getAttribute('data-product-name') || (titleEl ? titleEl.textContent.trim() : '') || ('Product #' + productId);

        var linkEl = cardEl ? cardEl.querySelector('a[href]') : null;
        var productUrl = button.getAttribute('data-product-url') || (linkEl ? linkEl.getAttribute('href') : '') || '#';

        var imgEl = cardEl ? cardEl.querySelector('.gl-product-card-image img, img') : null;
        var productImage = button.getAttribute('data-product-image') || (imgEl ? imgEl.getAttribute('src') : '') || '';

        var priceEl = cardEl ? (cardEl.querySelector('.gl-product-card-price .current') || cardEl.querySelector('.rt-offer-card-price, .rt-sp-card-price, .rt-card-price') || cardEl.querySelector('[data-product-price-current]') || cardEl.querySelector('.price') || cardEl.querySelector('[data-product-price]')) : null;
        var productPrice = button.getAttribute('data-product-price') || (priceEl ? priceEl.textContent.trim() : '');

        var inStockAttr = button.getAttribute('data-product-in-stock');
        var inStock = inStockAttr !== null && inStockAttr !== undefined
            ? (inStockAttr === 'true' || inStockAttr === '1' || inStockAttr === true)
            : true;

        return {
            id: productId,
            name: productName,
            url: productUrl,
            image: productImage,
            price: productPrice,
            rating: button.getAttribute('data-product-rating') || '0',
            label: button.getAttribute('data-product-label') || '',
            type: button.getAttribute('data-product-type') || 'simple',
            status: button.getAttribute('data-product-status') || '',
            in_stock: inStock
        };
    }

    function addCompareItemToServer(productId) {
        if (!productId || !state.auth || !state.auth.is_logged_in) return;

        var formData = new FormData();
        formData.set('product_id', String(productId));

        apiClient.sendForm('/api/compare-items', formData, { method: 'POST' }).catch(function () {});
    }

    function deleteCompareItemFromServer(productId) {
        if (!productId || !state.auth || !state.auth.is_logged_in) return;

        var formData = new FormData();
        formData.set('product_id', String(productId));
        formData.set('_method', 'DELETE');

        apiClient.sendForm('/api/compare-items', formData, { method: 'POST' }).catch(function () {
            apiClient.sendJson('/api/compare-items/' + productId, 'DELETE').catch(function () {});
        });
    }

    function clearCompareItemsOnServer() {
        if (!state.auth || !state.auth.is_logged_in) return;

        var formData = new FormData();
        formData.set('_method', 'DELETE');

        apiClient.sendForm('/api/compare-items/all', formData, { method: 'POST' }).catch(function () {
            apiClient.sendJson('/api/compare-items', 'DELETE').catch(function () {});
        });
    }

    function toggleCompare(button) {
        var productId = resolveNumericProductId(button);
        if (!productId) {
            return;
        }

        var isActive = state.compareItems.has(productId);
        var addedMessage = button.getAttribute('data-added-message') || 'Product added to compare.';
        var removedMessage = button.getAttribute('data-removed-message') || 'Product removed from compare.';

        var map = getStoredCompareMap();

        if (isActive) {
            state.compareItems.delete(productId);
            delete map[productId];
            showToast('info', removedMessage);
            deleteCompareItemFromServer(productId, button);
        } else {
            if (state.compareItems.size >= 4) {
                var isRtl = document.documentElement.dir === 'rtl' || document.body.dir === 'rtl' || document.documentElement.lang === 'ar';
                var limitMsg = isRtl ? 'لا يمكنك مقارنة أكثر من 4 منتجات' : 'You cannot compare more than 4 products';
                showToast('error', limitMsg);
                return;
            }

            state.compareItems.add(productId);
            map[productId] = extractProductCardData(button, productId);
            showToast('success', addedMessage);

            // Sync addition with backend
            addCompareItemToServer(productId, button);
        }

        storeCompareItems(state.compareItems, map);
        hydrateActionButtons();
    }

    function loadWishlistState() {
        var wishlistButtons = document.querySelectorAll('[data-gl-action="wishlist-toggle"]');

        if (!wishlistButtons.length || state.wishlistLoaded || !state.auth.is_logged_in) {
            return;
        }

        var sampleButton = wishlistButtons[0];
        var indexUrl = sampleButton.getAttribute('data-wishlist-index-url');

        if (!indexUrl) {
            return;
        }

        apiClient.get(indexUrl).then(function (responseData) {
            var payload = unwrapPayload(responseData) || [];
            var items = Array.isArray(payload) ? payload : [];

            state.wishlistItems = new Set(items.map(function (item) {
                return parseInt(item.product && item.product.id ? item.product.id : item.product_id, 10);
            }).filter(Boolean));

            state.wishlistLoaded = true;
            hydrateActionButtons();
        }).catch(function () {
            state.wishlistLoaded = true;
        });
    }

    function extractCompareItemsArray(responseData) {
        if (!responseData) return [];
        if (Array.isArray(responseData)) return responseData;

        var cur = responseData;
        for (var i = 0; i < 3; i++) {
            if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, 'data')) {
                cur = cur.data;
                if (Array.isArray(cur)) return cur;
            } else {
                break;
            }
        }

        if (Array.isArray(cur)) return cur;

        if (cur && typeof cur === 'object') {
            if (Array.isArray(cur.items)) return cur.items;
            if (Array.isArray(cur.compare_items)) return cur.compare_items;
            if (Array.isArray(cur.products)) return cur.products;
            var values = Object.values ? Object.values(cur) : Object.keys(cur).map(function (k) { return cur[k]; });
            if (values.length > 0 && typeof values[0] === 'object' && values[0] !== null) {
                return values;
            }
        }

        return [];
    }

    function loadCompareState(force) {
        if ((state.compareLoaded && !force) || state.compareLoading) {
            return;
        }

        // Guests store compare items purely client-side in localStorage — zero server requests
        if (!state.auth || !state.auth.is_logged_in) {
            state.compareLoaded = true;
            hydrateActionButtons();
            updateCompareUI(state.compareItems);
            return;
        }

        state.compareLoading = true;

        apiClient.get('/api/compare-items').then(function (responseData) {
            var items = extractCompareItemsArray(responseData);
            var serverIds = [];
            var map = getStoredCompareMap();

            items.forEach(function (item) {
                if (!item) return;
                var prod = item.product || item.product_flat || item;
                var id = parseInt((item.product && item.product.id) || item.product_id || prod.id, 10);
                if (!id) return;

                serverIds.push(id);

                var pName = prod.name || prod.title || (item.product && item.product.name);
                if (pName) {
                    var pUrl = prod.url || (prod.slug ? ('/products/' + prod.slug) : (prod.url_key ? ('/' + prod.url_key) : ('/products/' + id)));
                    var pImg = '';
                    if (typeof prod.image === 'string' && prod.image) {
                        pImg = prod.image;
                    } else if (prod.image && prod.image.url) {
                        pImg = prod.image.url;
                    } else if (prod.base_image) {
                        pImg = typeof prod.base_image === 'string' ? prod.base_image : (prod.base_image.medium_image_url || prod.base_image.url || prod.base_image.original_image_url || prod.base_image.path || '');
                    }
                    if (!pImg && Array.isArray(prod.images) && prod.images.length > 0) {
                        var first = prod.images[0];
                        pImg = typeof first === 'string' ? first : (first.medium_image_url || first.url || first.path || '');
                    }

                    var pPrice = prod.formatted_price || prod.price_html || prod.price || (prod.prices && prod.prices.final && prod.prices.final.formatted_price) || '';
                    var pRating = String(prod.avg_rating || prod.rating || (prod.ratings && prod.ratings.average) || '0');
                    var pInStock = prod.in_stock !== false && prod.in_stock !== 0 && prod.in_stock !== 'false' && prod.status !== 'out_of_stock';

                    map[id] = {
                        id: id,
                        name: pName,
                        url: pUrl,
                        image: pImg,
                        price: pPrice,
                        rating: pRating,
                        label: prod.label || '',
                        type: prod.type || 'simple',
                        status: prod.status || '',
                        in_stock: pInStock
                    };
                } else if (!map[id]) {
                    var cardBtn = document.querySelector('[data-gl-action="compare-toggle"][data-product-id="' + id + '"]');
                    if (cardBtn) {
                        map[id] = extractProductCardData(cardBtn, id);
                    } else {
                        map[id] = {
                            id: id,
                            name: 'Product #' + id,
                            url: '/products/' + id,
                            image: '',
                            price: '',
                            rating: '0',
                            label: '',
                            type: 'simple',
                            status: '',
                            in_stock: true
                        };
                    }
                }
            });

            // When authenticated, serverIds from /api/compare-items is the authoritative source of truth.
            // Prune any deleted items from map so deleted items never linger in modal
            var serverIdSet = new Set(serverIds);
            Object.keys(map).forEach(function (k) {
                var numKey = parseInt(k, 10);
                if (!serverIdSet.has(numKey)) {
                    delete map[k];
                }
            });

            state.compareItems = new Set(serverIds.slice(0, 4));
            storeCompareItems(state.compareItems, map);

            state.compareLoaded = true;
            hydrateActionButtons();
            updateCompareUI(state.compareItems);
        }).catch(function () {
            state.compareLoaded = true;
            hydrateActionButtons();
            updateCompareUI(state.compareItems);
        }).finally(function () {
            state.compareLoading = false;
        });
    }

    function hydrateActionButtons() {
        document.querySelectorAll('[data-gl-action="wishlist-toggle"]').forEach(function (button) {
            var rawId = button.getAttribute('data-product-id');
            var productId = parseInt(rawId, 10);
            if (isNaN(productId) && rawId) {
                var hash = 0;
                for (var i = 0; i < rawId.length; i++) {
                    hash = ((hash << 5) - hash) + rawId.charCodeAt(i);
                    hash |= 0;
                }
                productId = Math.abs(hash) || 1;
            }

            var isActive = state.wishlistItems.has(productId);
            var svg = button.querySelector('svg');
            var activeLabel = button.getAttribute('data-active-label') || button.getAttribute('aria-label') || 'Wishlist';
            var inactiveLabel = button.getAttribute('data-inactive-label') || button.getAttribute('aria-label') || 'Wishlist';

            button.classList.toggle('is-active', isActive);
            button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            button.setAttribute('aria-label', isActive ? activeLabel : inactiveLabel);

            if (svg) {
                var isTactile = button.classList.contains('rt-btn-tactile');
                if (isActive) {
                    svg.setAttribute('fill', isTactile ? '#ffffff' : '#ef4444');
                    svg.setAttribute('stroke', isTactile ? '#ffffff' : '#ef4444');
                } else {
                    svg.setAttribute('fill', 'none');
                    svg.setAttribute('stroke', isTactile ? '#ffffff' : 'currentColor');
                }
            }
        });

        document.querySelectorAll('[data-gl-action="compare-toggle"]').forEach(function (button) {
            var productId = resolveNumericProductId(button);
            var isActive = state.compareItems.has(productId);
            var svg = button.querySelector('svg');
            var activeLabel = button.getAttribute('data-active-label') || button.getAttribute('aria-label') || 'Compare';
            var inactiveLabel = button.getAttribute('data-inactive-label') || button.getAttribute('aria-label') || 'Compare';

            button.classList.toggle('is-active', isActive);
            button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            button.setAttribute('aria-label', isActive ? activeLabel : inactiveLabel);

            if (svg) {
                svg.setAttribute('fill', 'none');
            }
        });

        if (typeof updateCompareUI === 'function') {
            updateCompareUI(state.compareItems);
        } else if (window.glamourTheme && window.glamourTheme.ui && typeof window.glamourTheme.ui.updateCompareUI === 'function') {
            window.glamourTheme.ui.updateCompareUI(state.compareItems);
        }
    }
}

function unwrapPayload(responseData) {
    if (!responseData || typeof responseData !== 'object') {
        return responseData;
    }

    return Object.prototype.hasOwnProperty.call(responseData, 'data') ? responseData.data : responseData;
}