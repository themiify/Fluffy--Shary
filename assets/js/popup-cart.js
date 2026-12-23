/**
 * popup-cart.js — Header popup cart / mobile bottom-sheet
 *
 * Completely independent from cart-page.js.
 * All selectors are namespaced with gl-popup-cart-* to avoid any conflicts.
 * Uses data-popup-cart-* attributes for actions so they won't interfere
 * with the page cart's data-cart-* listeners.
 */

var _popupCartInitialized = false;

export function initPopupCart(apiClient, showToastFn, updateCartCountFn) {
    var wrapper = document.querySelector('[data-popup-cart-wrapper="true"]');
    if (!wrapper) return; // popup_cart_enabled is false or cart icon is hidden
    if (_popupCartInitialized) return;
    _popupCartInitialized = true;

    var popup        = document.getElementById('gl-popup-cart');
    var backdrop     = document.getElementById('gl-popup-cart-backdrop');
    var cartIcon     = document.getElementById('gl-header-cart-icon');
    var closeBtn     = document.getElementById('gl-popup-cart-close-btn');
    var itemsList    = document.getElementById('gl-popup-cart-items-list');
    var subtotalEl   = document.getElementById('gl-popup-cart-subtotal-val');

    if (!popup || !cartIcon) return;

    var isOpen      = false;
    var isLoading   = false;
    var debounceMap = {};

    // ── Route helpers ────────────────────────────────────────────────────────
    function getCartUrl()    { return popup.dataset.apiCartUrl    || '/api/checkout/cart'; }
    function getUpdateUrl()  { return popup.dataset.apiCartUpdateUrl  || '/api/checkout/cart'; }
    function getDestroyUrl() { return popup.dataset.apiCartDestroyUrl || '/api/checkout/cart'; }

    // ── Escape html ──────────────────────────────────────────────────────────
    function esc(str) {
        var d = document.createElement('div');
        d.textContent = str || '';
        return d.innerHTML;
    }

    // ── Image helper ─────────────────────────────────────────────────────────
    function getImg(baseImage) {
        if (!baseImage) return '';
        if (typeof baseImage === 'string') return baseImage;
        return (
            baseImage.medium_image_url ||
            baseImage.large_image_url  ||
            baseImage.small_image_url  ||
            baseImage.original_image_url || ''
        );
    }

    // ── Unwrap Bagisto double-wrapped responses ───────────────────────────────
    function unwrap(response) {
        var payload = response && response.data !== undefined ? response.data : response;
        if (payload && typeof payload === 'object' && payload.data !== undefined && payload.items === undefined) {
            return payload.data;
        }
        return payload;
    }

    // ── Strip trailing zero decimals (.00 / ٫٠٠ / ,00) ───────────────────────
    function stripZeros(str) {
        if (str == null) return '';
        return String(str)
            .replace(/([0-9\u0660-\u0669]+)[.,\u066B\u066C](00|\u0660\u0660)(?!\d|\u0660|\u0661|\u0662|\u0663|\u0664|\u0665|\u0666|\u0667|\u0668|\u0669)/g, '$1')
            .replace(/([0-9\u0660-\u0669]+)[.,\u066B\u066C](0|\u0660)(?!\d|\u0660|\u0661|\u0662|\u0663|\u0664|\u0665|\u0666|\u0667|\u0668|\u0669)/g, '$1');
    }

    // ── Show / Hide helpers ──────────────────────────────────────────────────
    function showEl(el)  { if (el) el.classList.remove('hidden'); }
    function hideEl(el)  { if (el) el.classList.add('hidden'); }

    function getEmptyEl()   { return popup.querySelector('.gl-popup-cart-empty'); }
    function getLoadingEl() { return popup.querySelector('.gl-popup-cart-loading'); }
    function getFooterEl()  { return popup.querySelector('.gl-popup-cart-footer'); }

    // ── Render items ─────────────────────────────────────────────────────────
    function renderItems(cart) {
        var items = [];
        if (cart && cart.items) {
            items = Array.isArray(cart.items)
                ? cart.items
                : Array.isArray(cart.items.data) ? cart.items.data : [];
        }

        hideEl(getLoadingEl());

        if (!cart || items.length === 0) {
            showEl(getEmptyEl());
            hideEl(getFooterEl());
            if (itemsList) itemsList.innerHTML = '';
            if (subtotalEl) subtotalEl.textContent = '0 SAR';
            updateCartCountFn(0);
            return;
        }

        hideEl(getEmptyEl());
        showEl(getFooterEl());
        updateCartCountFn(cart.items_count || items.length);
        if (subtotalEl) subtotalEl.textContent = stripZeros(cart.formatted_sub_total) || '0 SAR';

        if (!itemsList) return;

        itemsList.innerHTML = items.map(function(item) {
            var imgUrl = getImg(item.base_image);

            var optHtml = '';
            if (item.options && item.options.length > 0) {
                optHtml = '<span class="gl-popup-cart-item-options">' +
                    item.options.map(function(o) {
                        return esc(o.attribute_name) + ': ' + esc(o.option_label || o.option_value);
                    }).join(' · ') +
                '</span>';
            }

            return (
                '<div class="gl-popup-cart-item" data-popup-item-id="' + item.id + '">' +

                    // Image
                    '<div class="gl-popup-cart-item-image">' +
                        (imgUrl
                            ? '<img src="' + esc(imgUrl) + '" alt="' + esc(item.name) + '" loading="lazy">'
                            : '<div class="gl-popup-cart-item-image-placeholder"></div>'
                        ) +
                    '</div>' +

                    // Info column
                    '<div class="gl-popup-cart-item-info">' +
                        '<a href="/' + esc(item.product_url_key) + '" class="gl-popup-cart-item-name">' + esc(item.name) + '</a>' +
                        optHtml +
                        '<div class="gl-popup-cart-item-price-qty">' +
                            '<span class="gl-popup-cart-item-price">' + esc(stripZeros(item.formatted_price)) + '</span>' +
                            // Compact qty controls
                            '<div class="gl-popup-cart-qty-ctrl">' +
                                '<button type="button" data-popup-qty-minus="' + item.id + '" aria-label="Decrease qty">' +
                                    '<i class="fa-solid fa-minus"></i>' +
                                '</button>' +
                                '<input type="number" value="' + item.quantity + '" min="1" data-popup-qty-input="' + item.id + '" aria-label="Quantity">' +
                                '<button type="button" data-popup-qty-plus="' + item.id + '" aria-label="Increase qty">' +
                                    '<i class="fa-solid fa-plus"></i>' +
                                '</button>' +
                            '</div>' +
                        '</div>' +
                    '</div>' +

                    // Actions column (total + remove)
                    '<div class="gl-popup-cart-item-actions">' +
                        '<button type="button" class="gl-popup-cart-item-remove" data-popup-remove="' + item.id + '" title="Remove item" aria-label="Remove item">' +
                            '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">' +
                                '<path d="M12 4L4 12M4 4L12 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
                            '</svg>' +
                        '</button>' +
                        '<span class="gl-popup-cart-item-total">' + esc(stripZeros(item.formatted_total)) + '</span>' +
                    '</div>' +

                '</div>'
            );
        }).join('');
    }

    // ── Fetch cart ───────────────────────────────────────────────────────────
    function loadCart() {
        if (isLoading) return;
        isLoading = true;
        hideEl(getEmptyEl());
        hideEl(getFooterEl());
        if (itemsList) itemsList.innerHTML = '';
        showEl(getLoadingEl());

        apiClient.get(getCartUrl())
            .then(function(response) {
                isLoading = false;
                renderItems(unwrap(response));
            })
            .catch(function(err) {
                isLoading = false;
                console.warn('[popup-cart] loadCart failed', err);
                hideEl(getLoadingEl());
                showEl(getEmptyEl());
                hideEl(getFooterEl());
            });
    }

    // ── Update cart after mutation ────────────────────────────────────────────
    function applyResponse(response) {
        var cart = unwrap(response);
        if (cart && typeof cart === 'object' && (Array.isArray(cart.items) || cart.items_count !== undefined)) {
            renderItems(cart);
            return true;
        }
        if (cart === null || cart === undefined) {
            renderItems(null);
            return true;
        }
        return false;
    }

    // ── Qty update ───────────────────────────────────────────────────────────
    function updateQty(itemId, qty) {
        if (qty < 1) return;
        var payload = {};
        payload[itemId] = qty;

        apiClient.sendJson(getUpdateUrl(), { qty: payload }, { method: 'PUT' })
            .then(function(response) {
                if (response && response.message) showToastFn('success', response.message);
                if (!applyResponse(response)) loadCart();
            })
            .catch(function(err) {
                console.warn('[popup-cart] updateQty failed', err);
                loadCart();
            });
    }

    // ── Remove item ──────────────────────────────────────────────────────────
    function removeItem(itemId) {
        var row = itemsList && itemsList.querySelector('[data-popup-item-id="' + itemId + '"]');
        if (row) row.style.opacity = '0.4';

        apiClient.sendJson(getDestroyUrl(), { cart_item_id: Number(itemId) }, { method: 'DELETE' })
            .then(function(response) {
                if (response && response.message) showToastFn('success', response.message);
                if (!applyResponse(response)) loadCart();
            })
            .catch(function(err) {
                console.warn('[popup-cart] removeItem failed', err);
                if (row) row.style.opacity = '';
                loadCart();
            });
    }

    // ── Mobile viewport location sync ─────────────────────────────────────────
    // On mobile, the popup is a fixed bottom sheet. Moving it to document.body
    // ensures it is never trapped by any sticky header containing block
    // (transform, backdrop-filter, will-change, etc).
    function syncPopupLocation() {
        if (!popup || !wrapper) return;
        var isMobile = window.innerWidth <= 767;
        if (isMobile) {
            if (popup.parentElement !== document.body) {
                document.body.appendChild(popup);
            }
            if (backdrop && backdrop.parentElement !== document.body) {
                document.body.appendChild(backdrop);
            }
        } else {
            if (popup.parentElement !== wrapper) {
                wrapper.appendChild(popup);
            }
        }
    }

    if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'gl-popup-cart-backdrop';
        backdrop.className = 'gl-popup-cart-backdrop hidden';
        document.body.appendChild(backdrop);
    }

    backdrop.addEventListener('click', function(e) {
        e.stopPropagation();
        closePopup();
    });

    window.addEventListener('resize', syncPopupLocation);
    syncPopupLocation();

    // ── Open / Close ─────────────────────────────────────────────────────────
    function openPopup() {
        if (isOpen) return;
        isOpen = true;
        syncPopupLocation();
        popup.classList.remove('hidden');
        if (backdrop) backdrop.classList.remove('hidden');

        // Trigger animation next frame
        requestAnimationFrame(function() {
            popup.classList.add('show');
            if (backdrop) backdrop.classList.add('show');
        });

        if (window.innerWidth <= 767) {
            document.body.style.overflow = 'hidden';
        }
        loadCart();
    }

    function closePopup() {
        if (!isOpen) return;
        isOpen = false;
        popup.classList.remove('show');
        if (backdrop) backdrop.classList.remove('show');

        // Wait for CSS transition before hiding
        var onEnd = function() {
            popup.classList.add('hidden');
            if (backdrop) backdrop.classList.add('hidden');
            popup.removeEventListener('transitionend', onEnd);
        };
        popup.addEventListener('transitionend', onEnd, { once: true });
        document.body.style.overflow = '';
    }

    // ── Cart icon click → intercept navigation ───────────────────────────────
    cartIcon.addEventListener('click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (isOpen) {
            closePopup();
        } else {
            openPopup();
        }
    });

    // ── Close button ─────────────────────────────────────────────────────────
    if (closeBtn) {
        closeBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            closePopup();
        });
    }

    // ── Click outside to close ───────────────────────────────────────────────
    document.addEventListener('click', function(e) {
        if (!isOpen) return;
        if (!e.target.closest('[data-popup-cart-wrapper="true"]') && !e.target.closest('#gl-popup-cart')) {
            closePopup();
        }
    });

    // ── ESC key ──────────────────────────────────────────────────────────────
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && isOpen) closePopup();
    });

    // ── Delegated click events (qty / remove) — scoped to popup ─────────────
    document.addEventListener('click', function(e) {
        if (!popup || !isOpen) return;
        if (!e.target.closest('#gl-popup-cart')) return;

        var target = e.target;

        // Minus
        var minusBtn = target.closest('[data-popup-qty-minus]');
        if (minusBtn) {
            var id = minusBtn.dataset.popupQtyMinus;
            var inp = popup.querySelector('[data-popup-qty-input="' + id + '"]');
            if (inp) {
                var newQty = Math.max(1, parseInt(inp.value, 10) - 1);
                inp.value = newQty;
                clearTimeout(debounceMap[id]);
                debounceMap[id] = setTimeout(function() { updateQty(id, newQty); }, 500);
            }
            return;
        }

        // Plus
        var plusBtn = target.closest('[data-popup-qty-plus]');
        if (plusBtn) {
            var id = plusBtn.dataset.popupQtyPlus;
            var inp = popup.querySelector('[data-popup-qty-input="' + id + '"]');
            if (inp) {
                var newQty = parseInt(inp.value, 10) + 1;
                inp.value = newQty;
                clearTimeout(debounceMap[id]);
                debounceMap[id] = setTimeout(function() { updateQty(id, newQty); }, 500);
            }
            return;
        }

        // Remove
        var removeBtn = target.closest('[data-popup-remove]');
        if (removeBtn) {
            removeItem(removeBtn.dataset.popupRemove);
            return;
        }
    });

    // ── Input change (manual qty entry) ──────────────────────────────────────
    document.addEventListener('change', function(e) {
        if (!popup || !isOpen) return;
        var inp = e.target.closest('[data-popup-qty-input]');
        if (!inp || !inp.closest('#gl-popup-cart')) return;
        var id = inp.dataset.popupQtyInput;
        var newQty = Math.max(1, parseInt(inp.value, 10) || 1);
        inp.value = newQty;
        clearTimeout(debounceMap[id]);
        debounceMap[id] = setTimeout(function() { updateQty(id, newQty); }, 400);
    });

    // ── Refresh when cart is updated externally (add-to-cart, etc.) ──────────
    window.addEventListener('theme-marketplace:dynamic', function(event) {
        var detail = (event && event.detail) || {};
        // Update badge from dynamic data if popup is closed (to avoid race)
        if (detail.cart && detail.cart.items_count !== undefined && !isOpen) {
            updateCartCountFn(Number(detail.cart.items_count));
        }
        // If popup is open, refresh its contents
        if (isOpen) {
            loadCart();
        }
    });

    // ── Listen for add-to-cart success: open/refresh popup ───────────────────
    document.addEventListener('gl:cart-updated', function() {
        if (isOpen) {
            loadCart();
        } else {
            openPopup();
        }
    });
}
