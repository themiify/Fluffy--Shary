// Taste Storefront Entry
import { createStorefrontState, loadStoredCompareItems } from './state.js';
import { createApiClient, unwrapPayload } from './api.js';
import {
    initThemeUi,
    initPageLoader,
    showToast,
    setButtonLoading,
    updateCartCount,
    updateWishlistCount,
    updateQuantityInput,
    activateProductTab,
    activateGalleryThumb,
    updateCompareUI,
    openCompareModal,
    closeCompareModal,
    renderCompareModal,
    removeCompareItem,
    openMobileMenu,
    closeMobileMenu,
    toggleMobileMenu,
} from './ui.js';
import { validateProductForm } from './product-form.js';
import { initializeBookingForms } from './booking.js';
import { createStorefrontActions } from './actions.js';
import { initConfigurableProduct } from './configurable.js';
import { initCartPage } from './cart-page.js';
import { initCrossSell } from './cross-sell.js';
import { initPopupCart } from './popup-cart.js';
import { initPriceTotals } from './price-totals.js';
import { initProductGrid } from './product-grid.js';
import { initProductSpotlight } from './product-spotlight.js';
import { initProductCardHydrator, hydrateProductCardPrices, formatCardPrice } from './product-card.js';
import { initializeContactForms } from './contact-form.js';
import { initializeProductReviews } from './product-reviews.js';

import sal from './sal.js';

console.log('theme index.js loaded');


// ── bootstrap ────────────────────────────────────────────────────────────

var storefrontState = createStorefrontState();
var apiClient = createApiClient();

var storefrontActions = createStorefrontActions({
    state: storefrontState,
    apiClient: apiClient,
    showToast: showToast,
    setButtonLoading: setButtonLoading,
    updateCartCount: updateCartCount,
    updateWishlistCount: updateWishlistCount,
    validateProductForm: function (form) {
        return validateProductForm(form, showToast);
    },
});

try {
    sal({
        threshold: 0.05,
        once: true,
    });
} catch (salErr) {
    // sal fallback
}

// Clean cross-tab / cross-script storage synchronization
window.addEventListener('storage', function (event) {
    if (event.key === 'compare_items') {
        var items = loadStoredCompareItems();
        if (storefrontState) {
            storefrontState.compareItems = new Set(items);
        }
        updateCompareUI(items);
    }
});

function extractDynamicPayload(source) {
    if (!source || typeof source !== 'object') return {};
    if (source.data && typeof source.data === 'object' && ('auth' in source.data || 'cart' in source.data || 'wishlist' in source.data)) {
        return source.data;
    }
    return source;
}

function resolveCustomerAuth() {
    // 1. Check window.__themeMarketplaceDynamic
    var dyn = extractDynamicPayload(window.__themeMarketplaceDynamic);
    if (dyn && dyn.auth) {
        return dyn.auth;
    }
    // 2. Check window.auth
    if (window.auth && typeof window.auth === 'object') {
        return window.auth;
    }
    // 3. Check Liquid rendered script tag
    var el = document.getElementById('gl-customer-data');
    if (el && el.textContent) {
        try {
            var parsed = JSON.parse(el.textContent);
            if (parsed && (parsed.is_logged_in || (parsed.customer && parsed.customer.id))) {
                return parsed;
            }
        } catch (e) {}
    }
    // 4. Check DOM for Liquid pre-rendered logged-in state
    var loggedInToggle = document.querySelector('.user-dropdown-toggle.is-logged-in');
    if (loggedInToggle) {
        var nameSpan = document.querySelector('[data-gl-auth-customer-name]');
        var emailP = document.querySelector('[data-gl-auth-customer-email]');
        var rawName = nameSpan ? nameSpan.textContent.replace(/^[\s,]+/, '').trim() : '';
        var rawEmail = emailP ? emailP.textContent.trim() : '';
        return {
            is_logged_in: true,
            name: rawName,
            customer: {
                name: rawName,
                email: rawEmail
            }
        };
    }
    return null;
}

function runInit() {
    initThemeUi();
    initPageLoader();
    initHeaderDropdowns();
    watchStickyHeaderHeight();
    initCategoriesDropdown();
    initializeBookingForms(apiClient, showToast, unwrapPayload);
    initPopupCart(apiClient, showToast, updateCartCount);

    var auth = storefrontState.auth || resolveCustomerAuth();
    if (auth) {
        storefrontState.auth = auth;
        hydrateHeaderAuth(auth);
        if (auth.is_logged_in) {
            storefrontActions.loadWishlistState();
            storefrontActions.loadCompareState(true);
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runInit);
} else {
    runInit();
}

var initialDynamic = resolveCustomerAuth();
if (initialDynamic) {
    storefrontState.auth = initialDynamic;
    hydrateHeaderAuth(initialDynamic);
}

window.addEventListener('theme-marketplace:dynamic', function (event) {
    var rawDetail = (event && event.detail) || {};
    var detail = extractDynamicPayload(rawDetail);

    if (detail.auth) {
        storefrontState.auth = detail.auth;
        hydrateHeaderAuth(detail.auth);
        initializeProductReviews(apiClient, showToast, storefrontState);
        if (detail.auth.is_logged_in) {
            storefrontActions.loadWishlistState();
            storefrontActions.loadCompareState(true);
        }
    }

    // Skip updating the cart badge when the cart page itself is open —
    // initCartPage() calls loadCart() which calls updateCartCount() after
    // fetching live data. Updating here would race and could reset the badge to 0.
    if (detail.cart && detail.cart.items_count !== undefined && !document.getElementById('gl-cart-page')) {
        updateCartCount(Number(detail.cart.items_count));
    }

    if (detail.wishlist && detail.wishlist.items_count !== undefined) {
        updateWishlistCount(Number(detail.wishlist.items_count));
    }
});

// Re-run hydrator and state loaders whenever content might have changed (e.g. navigation / tab change)
document.addEventListener('theme-marketplace:content-updated', function () {
    storefrontActions.hydrateActionButtons();
    storefrontActions.loadWishlistState();
    storefrontActions.loadCompareState();
    initializeBookingForms(apiClient, showToast, unwrapPayload);
    initConfigurableProduct();
    initCartPage(apiClient, showToast, updateCartCount);
    initPopupCart(apiClient, showToast, updateCartCount);
    initCrossSell(apiClient, showToast, updateCartCount);
    initPriceTotals();
    initProductGrid(apiClient, showToast, storefrontActions);
    initProductSpotlight();
    initProductCardHydrator();
    initializeContactForms(showToast);
    initializeProductReviews(apiClient, showToast, storefrontState);
});

storefrontActions.hydrateActionButtons();
storefrontActions.loadWishlistState();
if (storefrontState.wishlistItems && storefrontState.wishlistItems.size > 0) {
    updateWishlistCount(storefrontState.wishlistItems.size);
}
storefrontActions.loadCompareState();
initializeBookingForms(apiClient, showToast, unwrapPayload);
initConfigurableProduct();
initCartPage(apiClient, showToast, updateCartCount);
initPopupCart(apiClient, showToast, updateCartCount);
initCrossSell(apiClient, showToast, updateCartCount);
initPriceTotals();
initProductGrid(apiClient, showToast, storefrontActions);
initProductSpotlight();
initProductCardHydrator();
initializeContactForms(showToast);
initializeProductReviews(apiClient, showToast, storefrontState);

window.glamourTheme = {
    state: storefrontState,
    actions: storefrontActions,
    apiClient: apiClient,
    initProductCardHydrator: initProductCardHydrator,
    hydrateProductCardPrices: hydrateProductCardPrices,
    formatCardPrice: formatCardPrice,
    ui: {
        updateCompareUI: updateCompareUI,
        openCompareModal: openCompareModal,
        closeCompareModal: closeCompareModal,
        renderCompareModal: renderCompareModal,
        removeCompareItem: removeCompareItem,
        openMobileMenu: openMobileMenu,
        closeMobileMenu: closeMobileMenu,
        toggleMobileMenu: toggleMobileMenu,
    }
};

window.initProductCardHydrator = initProductCardHydrator;
window.hydrateProductCardPrices = hydrateProductCardPrices;
window.formatCardPrice = formatCardPrice;
window.openMobileMenu = openMobileMenu;
window.closeMobileMenu = closeMobileMenu;
window.toggleMobileMenu = toggleMobileMenu;

function getUserInitials(name, email) {
    var raw = (name || '').trim();
    if (!raw && email) {
        raw = String(email).split('@')[0].trim();
    }
    if (!raw) return 'U';

    var parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        var first = Array.from(parts[0])[0] || '';
        var last = Array.from(parts[parts.length - 1])[0] || '';
        return (first + last).toUpperCase();
    } else {
        var chars = Array.from(raw);
        if (chars.length >= 2 && /^[a-zA-Z0-9]/.test(raw)) {
            return (chars[0] + chars[1]).toUpperCase();
        }
        return (chars[0] || 'U').toUpperCase();
    }
}

function hydrateHeaderAuth(auth) {
    var isLoggedIn = !!(auth && auth.is_logged_in);
    var customer = auth && auth.customer ? auth.customer : {};
    var name = customer.name || (auth && auth.name) || '';
    var email = customer.email || (auth && auth.email) || '';
    var avatarUrl = customer.avatar_url || customer.avatar || customer.image || customer.profile_image || (auth && (auth.avatar || auth.image || auth.avatar_url)) || '';
    var initials = getUserInitials(name, email);

    // 1. Update user toggle button (avatar image / initials vs guest icon)
    document.querySelectorAll('.user-dropdown-toggle, [data-gl-auth-toggle]').forEach(function (toggle) {
        var guestIcon = toggle.querySelector('[data-gl-auth-guest-icon]');
        var customerAvatar = toggle.querySelector('[data-gl-auth-customer-avatar]');
        var avatarImg = toggle.querySelector('[data-gl-auth-avatar-img]');
        var initialsEl = toggle.querySelector('[data-gl-auth-initials]');

        if (isLoggedIn) {
            toggle.classList.add('is-logged-in');
            toggle.setAttribute('aria-label', name ? ('Account: ' + name) : 'User menu');
            if (guestIcon) guestIcon.style.display = 'none';
            if (customerAvatar) customerAvatar.style.display = 'flex';

            if (initialsEl) {
                initialsEl.textContent = initials;
                initialsEl.style.display = 'flex';
            }

            if (avatarImg && avatarUrl) {
                avatarImg.src = avatarUrl;
                avatarImg.onload = function () {
                    avatarImg.style.display = 'block';
                    if (initialsEl) initialsEl.style.display = 'none';
                };
                avatarImg.onerror = function () {
                    avatarImg.style.display = 'none';
                    if (initialsEl) initialsEl.style.display = 'flex';
                };
            } else if (avatarImg) {
                avatarImg.style.display = 'none';
            }
        } else {
            toggle.classList.remove('is-logged-in');
            toggle.setAttribute('aria-label', 'User menu');
            if (guestIcon) guestIcon.style.display = '';
            if (customerAvatar) customerAvatar.style.display = 'none';
            if (avatarImg) {
                avatarImg.style.display = 'none';
                avatarImg.removeAttribute('src');
            }
        }
    });

    // 2. Update user dropdown menu panes
    document.querySelectorAll('[data-gl-auth-menu]').forEach(function (menu) {
        var guestEl = menu.querySelector('[data-gl-auth-guest]');
        var customerEl = menu.querySelector('[data-gl-auth-customer]');
        var nameEl = menu.querySelector('[data-gl-auth-customer-name]');
        var emailEl = menu.querySelector('[data-gl-auth-customer-email]');
        var dropdownInitialsEl = menu.querySelector('[data-gl-auth-initials]');
        var dropdownAvatarImg = menu.querySelector('[data-gl-auth-avatar-img]');

        if (guestEl) {
            guestEl.style.display = isLoggedIn ? 'none' : '';
        }

        if (customerEl) {
            customerEl.style.display = isLoggedIn ? '' : 'none';
        }

        if (nameEl) {
            nameEl.textContent = name ? ', ' + name : '';
        }

        if (emailEl && email) {
            emailEl.textContent = email;
        }

        if (dropdownInitialsEl) {
            dropdownInitialsEl.textContent = initials;
            dropdownInitialsEl.style.display = 'flex';
        }

        if (dropdownAvatarImg && avatarUrl) {
            dropdownAvatarImg.src = avatarUrl;
            dropdownAvatarImg.onload = function () {
                dropdownAvatarImg.style.display = 'block';
                if (dropdownInitialsEl) dropdownInitialsEl.style.display = 'none';
            };
            dropdownAvatarImg.onerror = function () {
                dropdownAvatarImg.style.display = 'none';
                if (dropdownInitialsEl) dropdownInitialsEl.style.display = 'flex';
            };
        } else if (dropdownAvatarImg) {
            dropdownAvatarImg.style.display = 'none';
        }
    });

    // 3. Update auth hrefs (e.g. wishlist link guest vs customer)
    document.querySelectorAll('[data-gl-auth-href]').forEach(function (link) {
        var guestHref = link.getAttribute('data-auth-href-guest') || link.getAttribute('href') || '#';
        var authHref = link.getAttribute('data-auth-href-auth') || guestHref;
        link.setAttribute('href', isLoggedIn ? authHref : guestHref);
    });
}

function initHeaderDropdowns() {
    document.querySelectorAll('.gl-lang-dropdown').forEach(function (dropdown) {
        var toggle = dropdown.querySelector('.gl-lang-dropdown-toggle');
        if (!toggle || toggle.dataset.dropdownInitialized) return;
        toggle.dataset.dropdownInitialized = 'true';

        toggle.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();

            var expanded = toggle.getAttribute('aria-expanded') === 'true';
            closeHeaderDropdowns();
            toggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
        });
    });

    document.querySelectorAll('.user-dropdown-wrapper').forEach(function (wrapper) {
        var toggle = wrapper.querySelector('.user-dropdown-toggle');
        var menu = wrapper.querySelector('.user-dropdown-menu');
        if (!toggle || !menu || toggle.dataset.dropdownInitialized) return;
        toggle.dataset.dropdownInitialized = 'true';

        toggle.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();

            var isOpen = menu.classList.contains('show');
            closeHeaderDropdowns();
            menu.classList.toggle('show', !isOpen);
        });
    });

    if (!document.documentElement.dataset.headerDropdownsInitialized) {
        document.documentElement.dataset.headerDropdownsInitialized = 'true';
        document.addEventListener('click', closeHeaderDropdowns);
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') {
                closeHeaderDropdowns();
            }
        });
    }
}
function watchStickyHeaderHeight() {
    const headerElement = document.querySelector('.gl-header');
    if (!headerElement) return;

    function updateHeaderHeight() {
        const headerHeight = headerElement.offsetHeight;
        if (headerHeight > 0) {
            document.documentElement.style.setProperty('--header-height', headerHeight + 'px');
        }
    }

    if (window.ResizeObserver) {
        new ResizeObserver(updateHeaderHeight).observe(headerElement);
    } else {
        window.addEventListener('resize', updateHeaderHeight, { passive: true });
    }

    updateHeaderHeight();
}


(function () {
    try {
        localStorage.removeItem('theme');
        document.documentElement.classList.remove('dark');
    } catch(e) {}
})();


(function () {
    if (window.__joFlashSaleCountdownInit) {
        window.__joFlashSaleCountdownInit(document);
        return;
    }

    var activeTimers = new WeakMap();

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function parseEndDate(raw) {
        if (!raw) return null;
        // "2026-07-15T11:11" has no seconds/timezone; append seconds so
        // Date can parse it reliably. Treated as local/shop time.
        var iso = raw.length === 16 ? raw + ':00' : raw;
        var d = new Date(iso);
        return isNaN(d.getTime()) ? null : d;
    }

    function tick(el) {
        var endDate = el.__joEndDate;
        if (!endDate) return;

        var distance = endDate.getTime() - Date.now();

        if (distance <= 0) {
            el.style.display = 'none';
            var t = activeTimers.get(el);
            if (t) {
                clearInterval(t);
                activeTimers.delete(el);
            }
            return;
        }

        el.style.display = 'flex';

        var days = Math.floor(distance / 86400000);
        var hours = Math.floor((distance % 86400000) / 3600000);
        var minutes = Math.floor((distance % 3600000) / 60000);
        var seconds = Math.floor((distance % 60000) / 1000);

        var elDays = el.querySelector('[data-cd="days"]');
        var elHours = el.querySelector('[data-cd="hours"]');
        var elMinutes = el.querySelector('[data-cd="minutes"]');
        var elSeconds = el.querySelector('[data-cd="seconds"]');

        if (elDays) elDays.textContent = pad(days);
        if (elHours) elHours.textContent = pad(hours);
        if (elMinutes) elMinutes.textContent = pad(minutes);
        if (elSeconds) elSeconds.textContent = pad(seconds);
    }

    function initCountdowns(root) {
        var scope = root || document;
        var wrappers = scope.querySelectorAll('.countdown-wrapper[data-countdown-end]');

        wrappers.forEach(function (el) {
            if (activeTimers.has(el)) return;

            var endDate = parseEndDate(el.getAttribute('data-countdown-end'));
            if (!endDate) {
                console.warn('Invalid flash_sale_ends_at value:', el.getAttribute('data-countdown-end'));
                return;
            }

            el.__joEndDate = endDate;
            tick(el);
            var interval = setInterval(function () { tick(el); }, 1000);
            activeTimers.set(el, interval);
        });
    }

    function teardownCountdowns(root) {
        var scope = root || document;
        var wrappers = scope.querySelectorAll('.countdown-wrapper[data-countdown-end]');
        wrappers.forEach(function (el) {
            var t = activeTimers.get(el);
            if (t) {
                clearInterval(t);
                activeTimers.delete(el);
            }
        });
    }

    window.__joFlashSaleCountdownInit = initCountdowns;

    initCountdowns(document);
})();



function closeHeaderDropdowns() {
    document.querySelectorAll('.gl-lang-dropdown-toggle[aria-expanded="true"]').forEach(function (toggle) {
        toggle.setAttribute('aria-expanded', 'false');
    });

    document.querySelectorAll('.user-dropdown-menu.show').forEach(function (menu) {
        menu.classList.remove('show');
    });
}
function initCategoriesDropdown() {
    const dropdownButtons = document.querySelectorAll(".my-dropbtn");
    if (!dropdownButtons.length) return;

    dropdownButtons.forEach((button) => {
        button.addEventListener("click", function (event) {
            event.stopPropagation(); // prevent the document click handler from firing immediately

            const dropdown = this.nextElementSibling;
            const arrow = this.querySelector(".arrow-icon");

            // Close all other dropdowns first
            document.querySelectorAll(".dropdown-visible").forEach((d) => {
                if (d !== dropdown) d.classList.remove("dropdown-visible");
            });
            document.querySelectorAll(".arrow-icon.rotated").forEach((a) => {
                if (a !== arrow) a.classList.remove("rotated");
            });

            // Toggle this one
            if (dropdown) dropdown.classList.toggle("dropdown-visible");
            if (arrow) arrow.classList.toggle("rotated");
        });
    });

    // Close dropdowns when clicking anywhere else
    document.addEventListener("click", () => {
        document
            .querySelectorAll(".dropdown-visible")
            .forEach((d) => d.classList.remove("dropdown-visible"));
        document
            .querySelectorAll(".arrow-icon.rotated")
            .forEach((a) => a.classList.remove("rotated"));
    });
}

document.addEventListener('submit', function (event) {
    var form = event.target.closest('form[data-gl-action="add-to-cart"]');

    if (!form) {
        return;
    }

    event.preventDefault();
    storefrontActions.submitCartForm(form, false);
});

document.addEventListener('click', function (event) {
    var openCompareBtn = event.target.closest('.open-compare-modal') || event.target.closest('#compareFloatBtn');
    if (openCompareBtn) {
        event.preventDefault();
        openCompareModal();
        return;
    }

    var closeCompareBtn = event.target.closest('#close-compare-modal') || event.target.closest('#compareModalClose') || event.target.closest('.gl-compare-modal-close');
    if (closeCompareBtn) {
        event.preventDefault();
        closeCompareModal();
        return;
    }

    var clearBtn = event.target.closest('#compareClearBtn');
    if (clearBtn) {
        event.preventDefault();

        if (storefrontState && storefrontState.auth && storefrontState.auth.is_logged_in) {
            if (storefrontActions && storefrontActions.clearCompareItemsOnServer) {
                storefrontActions.clearCompareItemsOnServer();
            }
        }

        if (storefrontState) {
            storefrontState.compareItems = new Set();
        }

        try {
            localStorage.setItem('compare_items', '[]');
            localStorage.removeItem('compare_products_map');
        } catch (e) {}

        updateCompareUI(storefrontState ? storefrontState.compareItems : new Set());
        if (storefrontActions && storefrontActions.hydrateActionButtons) {
            storefrontActions.hydrateActionButtons();
        }
        renderCompareModal();
        return;
    }



    var actionElement = event.target.closest('[data-gl-action]');

    if (!actionElement) {
        return;
    }

    var action = actionElement.getAttribute('data-gl-action');

    if (action === 'buy-now') {
        var form = actionElement.closest('form[data-gl-action="add-to-cart"]');

        if (!form) {
            return;
        }

        event.preventDefault();
        storefrontActions.submitCartForm(form, true);

        return;
    }

    if (action === 'wishlist-toggle') {
        event.preventDefault();
        storefrontActions.toggleWishlist(actionElement);

        return;
    }

    if (action === 'compare-toggle') {
        event.preventDefault();
        storefrontActions.toggleCompare(actionElement);

        return;
    }

    if (action === 'quick-add') {
        event.preventDefault();
        var productId = actionElement.getAttribute('data-product-id');
        var addToCartUrl = actionElement.getAttribute('data-add-to-cart-url');

        if (!productId || !addToCartUrl) {
            return;
        }

        if (String(productId).indexOf('fb-') === 0) {
            setButtonLoading(actionElement, true);
            setTimeout(function () {
                var isRtl = document.documentElement.dir === 'rtl' || document.body.dir === 'rtl' || document.documentElement.lang === 'ar';
                showToast('success', isRtl ? 'تمت إضافة المنتج إلى السلة' : 'Product added to cart');
                setButtonLoading(actionElement, false);
                document.dispatchEvent(new CustomEvent('gl:cart-updated'));
            }, 300);
            return;
        }

        // Get quantity from data-quantity attribute (set by quick view modal)
        var quantity = actionElement.getAttribute('data-quantity') || '1';

        var formData = new FormData();
        formData.set('product_id', productId);
        formData.set('quantity', quantity);

        setButtonLoading(actionElement, true);

        apiClient.sendForm(addToCartUrl, formData)
            .then(function (responseData) {
                var payload = unwrapPayload(responseData) || {};
                var cartPayload = unwrapPayload(payload.data) || payload.data || {};
                var message = payload.message || responseData.message;

                if (message) {
                    showToast('success', message);
                }

                if (cartPayload && cartPayload.items_count !== undefined) {
                    updateCartCount(Number(cartPayload.items_count));
                } else if (payload && payload.items_count !== undefined) {
                    updateCartCount(Number(payload.items_count));
                }

                document.dispatchEvent(new CustomEvent('gl:cart-updated'));
            })
            .catch(function (error) {
                var errorData = error && error.data ? error.data : {};
                var message = errorData.message || 'Unable to add product to cart.';

                showToast('error', message);

                if (errorData.redirect_uri && (error.status === 401 || errorData.redirect_uri.indexOf('/login') !== -1)) {
                    window.location.href = errorData.redirect_uri;
                }
            })
            .finally(function () {
                setButtonLoading(actionElement, false);
            });
    }
});

document.addEventListener('click', function (event) {
    var quantityButton = event.target.closest('[data-qty-minus], [data-qty-plus]');

    if (quantityButton) {
        event.preventDefault();
        updateQuantityInput(quantityButton);

        return;
    }

    var tabButton = event.target.closest('.gl-product-tabs-nav button');

    if (tabButton) {
        event.preventDefault();
        activateProductTab(tabButton);

        return;
    }

    var galleryThumb = event.target.closest('.gl-product-gallery-thumbs img, .rt-gallery-thumbs img, .rt-thumb-card-wrapper');

    if (galleryThumb) {
        event.preventDefault();
        activateGalleryThumb(galleryThumb);
    }
});