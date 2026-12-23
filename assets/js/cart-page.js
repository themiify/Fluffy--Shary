console.log("theme cart-page.js loaded");

var _cartI18n = (function () {
  var el = document.getElementById("gl-cart-i18n");
  try {
    return el ? JSON.parse(el.textContent) : {};
  } catch (e) {
    return {};
  }
})();

var _docListenersAttached = false;
var _cartLoadFn = null;

export function initCartPage(apiClient, showToastFn, updateCartCountFn) {
  var page = document.getElementById("gl-cart-page");
  if (!page) return;

  if (_docListenersAttached) {
    if (_cartLoadFn) {
      var lEl = document.getElementById("gl-cart-loading");
      if (lEl && lEl.style.display !== "none") _cartLoadFn();
    }
    return;
  }

  function getRoutes() {
    var el = document.getElementById("gl-cart-page");
    return el
      ? {
          index: el.dataset.apiCart,
          update: el.dataset.apiCartUpdate,
          destroy: el.dataset.apiCartDestroy,
          couponApply: el.dataset.apiCouponApply,
          couponRemove: el.dataset.apiCouponRemove,
        }
      : {};
  }

  var t = _cartI18n;
  var debounceTimers = {};

  function loadingEl() {
    return document.getElementById("gl-cart-loading");
  }
  function contentEl() {
    return document.getElementById("gl-cart-content");
  }
  function emptyEl() {
    return document.getElementById("gl-cart-empty");
  }

  function esc(str) {
    var div = document.createElement("div");
    div.textContent = str || "";
    return div.innerHTML;
  }

  function getImageUrl(baseImage) {
    if (!baseImage) return "";
    if (typeof baseImage === "string") return baseImage;
    return (
      baseImage.medium_image_url ||
      baseImage.large_image_url ||
      baseImage.small_image_url ||
      baseImage.original_image_url ||
      ""
    );
  }

  function unwrapCart(response) {
    var payload =
      response && response.data !== undefined ? response.data : response;
    if (
      payload &&
      typeof payload === "object" &&
      payload.data !== undefined &&
      payload.items === undefined
    ) {
      return payload.data;
    }
    return payload;
  }

  function stripZeros(str) {
    if (str == null) return "";
    return String(str)
      .replace(
        /([0-9\u0660-\u0669]+)[.,\u066B\u066C](00|\u0660\u0660)(?!\d|\u0660|\u0661|\u0662|\u0663|\u0664|\u0665|\u0666|\u0667|\u0668|\u0669)/g,
        "$1"
      )
      .replace(
        /([0-9\u0660-\u0669]+)[.,\u066B\u066C](0|\u0660)(?!\d|\u0660|\u0661|\u0662|\u0663|\u0664|\u0665|\u0666|\u0667|\u0668|\u0669)/g,
        "$1"
      );
  }

  function show(el) {
    if (el) el.style.display = "";
  }
  function hide(el) {
    if (el) el.style.display = "none";
  }

  function renderCart(cart) {
    var loading = loadingEl();
    var content = contentEl();
    var empty = emptyEl();

    var items = [];

    if (cart && cart.items) {
      items = Array.isArray(cart.items)
        ? cart.items
        : Array.isArray(cart.items.data)
        ? cart.items.data
        : [];
    }

    if (!cart || items.length === 0) {
      hide(content);
      hide(loading);
      show(empty);
      if (typeof updateCartCountFn === "function") updateCartCountFn(0);
      return;
    }

    hide(loading);
    hide(empty);
    show(content);
    if (typeof updateCartCountFn === "function") {
      updateCartCountFn(cart.items_count || items.length);
    }

    // ─── Render Items List ───────────────────────────────────────────────
    var itemsHtml = items
      .map(function (item) {
        var imgUrl = getImageUrl(item.base_image);

        // Determine old price if any discount exists
        var oldPrice = "";
        if (item.product) {
          if (
            item.product.regular_price &&
            item.product.price &&
            item.product.regular_price > item.product.price
          ) {
            oldPrice =
              item.product.formatted_regular_price ||
              item.product.regular_price + " " + (item.currency || "");
          }
        } else if (
          item.regular_price &&
          item.price &&
          item.regular_price > item.price
        ) {
          oldPrice = item.formatted_regular_price;
        }

        var oldPriceHtml = oldPrice
          ? '<span class="gl-cart-item-old-price">' +
            esc(stripZeros(oldPrice)) +
            "</span>"
          : "";

        return (
          '<div class="gl-cart-item" data-cart-item-id="' +
          item.id +
          '">' +
          // ── Column 1: Image Thumbnail (Inline-start / Right in RTL) ──
          '<div class="gl-cart-item-image-col">' +
          '<div class="gl-cart-item-image">' +
          (imgUrl
            ? '<img src="' +
              esc(imgUrl) +
              '" alt="' +
              esc(item.name) +
              '" loading="lazy">'
            : '<div class="gl-cart-item-image-placeholder"></div>') +
          "</div>" +
          "</div>" +
          // ── Column 2: Name & Unit Price ──
          '<div class="gl-cart-item-details-col">' +
          '<a href="/' +
          esc(item.product_url_key || (item.product && item.product.slug) || "") +
          '" class="gl-cart-item-name">' +
          esc(item.name) +
          "</a>" +
          '<div class="gl-cart-item-pricing">' +
          '<span class="gl-cart-item-unit-price">' +
          esc(
            stripZeros(
              item.formatted_price ||
                item.formatted_price_incl_tax ||
                item.formatted_total
            )
          ) +
          "</span>" +
          oldPriceHtml +
          "</div>" +
          "</div>" +
          // ── Column 3: Actions (Remove Button, Line Total, Quantity) ──
          '<div class="gl-cart-item-actions-col">' +
          '<div class="gl-cart-item-top-actions">' +
          '<span class="gl-cart-item-total-price">' +
          esc(stripZeros(item.formatted_total)) +
          "</span>" +
          '<button class="btn-remove" type="button" data-cart-remove="' +
          item.id +
          '" title="' +
          esc(t.remove) +
          '" aria-label="' +
          esc(t.remove) +
          '">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
          '<circle cx="12" cy="12" r="10"></circle>' +
          '<line x1="15" y1="9" x2="9" y2="15"></line>' +
          '<line x1="9" y1="9" x2="15" y2="15"></line>' +
          "</svg>" +
          "</button>" +
          "</div>" +
          '<div class="gl-cart-item-qty">' +
          '<div class="gl-product-quantity">' +
          '<button type="button" class="qty-btn qty-plus" data-cart-qty-plus="' +
          item.id +
          '" aria-label="Increase quantity">+</button>' +
          '<span class="qty-divider"></span>' +
          '<input type="number" class="qty-input" value="' +
          item.quantity +
          '" min="1" data-cart-qty-input="' +
          item.id +
          '" aria-label="Quantity">' +
          '<span class="qty-divider"></span>' +
          '<button type="button" class="qty-btn qty-minus" data-cart-qty-minus="' +
          item.id +
          '" aria-label="Decrease quantity">−</button>' +
          "</div>" +
          "</div>" +
          "</div>" +
          "</div>"
        );
      })
      .join("");

    // ─── Render Order Summary ────────────────────────────────────────────
    var discountRow = "";
    if (cart.discount_amount && cart.discount_amount !== 0) {
      discountRow =
        '<div class="gl-cart-summary-row discount">' +
        '<span class="summary-label">' +
        esc(t.discount || "الخصم") +
        "</span>" +
        '<span class="summary-value discount-val">-' +
        esc(stripZeros(cart.formatted_discount_amount)) +
        "</span>" +
        "</div>" +
        '<div class="gl-summary-divider"></div>';
    }

    var couponHtml = "";
    var showCoupon = t.show_coupon !== "false";

    if (showCoupon) {
      if (cart.coupon_code) {
        couponHtml =
          '<div class="gl-cart-coupon-applied">' +
          '<div class="coupon-badge">' +
          '<span class="coupon-icon">🎟</span>' +
          '<span class="coupon-code">' +
          esc(cart.coupon_code) +
          "</span>" +
          "</div>" +
          '<button type="button" class="coupon-remove" data-coupon-remove title="' +
          esc(t.remove || "إزالة") +
          '">' +
          esc(t.remove || "إزالة") +
          "</button>" +
          "</div>";
      } else {
        couponHtml =
          '<div class="gl-cart-coupon-input-wrap">' +
          '<input type="text" id="gl-coupon-input" placeholder="' +
          esc(t.coupon_placeholder || "ادخل كوبون الخصم") +
          '" class="gl-coupon-field">' +
          '<button type="button" class="gl-coupon-check-btn" data-coupon-apply aria-label="' +
          esc(t.apply || "تطبيق") +
          '" title="' +
          esc(t.apply || "تطبيق") +
          '">' +
          '<svg class="gl-coupon-check-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
          '<polyline points="20 6 9 17 4 12"></polyline>' +
          '</svg>' +
          "</button>" +
          "</div>";
      }
    }

    if (content) {
      content.innerHTML =
        '<div class="gl-cart-layout">' +
        // Items Wrapper
        '<div class="gl-cart-items-wrapper">' +
        '<div class="gl-cart-items">' +
        itemsHtml +
        "</div>" +
        "</div>" +
        // Order Summary
        '<div class="gl-cart-summary">' +
        '<h2 class="gl-cart-summary-title">' +
        esc(t.order_summary || "ملخص الطلب") +
        "</h2>" +
        '<div class="gl-summary-divider"></div>' +
        // Subtotal row
        '<div class="gl-cart-summary-row subtotal">' +
        '<span class="summary-label">' +
        esc(t.subtotal || "مجموع المنتجات") +
        "</span>" +
        '<span class="summary-value">' +
        esc(stripZeros(cart.formatted_sub_total)) +
        "</span>" +
        "</div>" +
        '<div class="gl-summary-divider"></div>' +
        // Coupon Section (Delivery/shipping estimate omitted per user instruction)
        (showCoupon
          ? '<div class="gl-cart-coupon-section">' +
            '<div class="gl-coupon-title">' +
            esc(t.coupon_title || "كود كوبون الخصم") +
            "</div>" +
            couponHtml +
            "</div>" +
            '<div class="gl-summary-divider"></div>'
          : "") +
        discountRow +
        // Total row
        '<div class="gl-cart-summary-row total">' +
        '<span class="summary-total-label">' +
        esc(t.grand_total || "الاجمالي:") +
        "</span>" +
        '<span class="summary-total-value">' +
        esc(stripZeros(cart.formatted_grand_total)) +
        "</span>" +
        "</div>" +
        '<p class="gl-cart-tax-note">' +
        esc(t.tax_shipping_note || "شامل الضريبة وحساب الشحن عند الخروج") +
        "</p>" +
        // Complete Purchase button
        '<a href="/checkout/onepage" class="gl-btn-checkout" id="gl-cart-checkout-btn">' +
        '<span class="btn-text">' +
        esc(t.proceed_checkout || "اتمام الشراء") +
        "</span>" +
        '<svg class="checkout-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>' +
        '<line x1="3" y1="6" x2="21" y2="6"></line>' +
        '<path d="M16 10a4 4 0 0 1-8 0"></path>' +
        "</svg>" +
        "</a>" +
       
        // Continue Shopping button
        '<a href="/search?new=1&sort=created_at-desc" class="gl-btn-continue-shopping">' +
        '<span class="btn-text">' +
        esc(t.continue_shopping || "استمر في التسوق") +
        "</span>" +
        '<svg class="cart-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="9" cy="21" r="1"></circle>' +
        '<circle cx="20" cy="21" r="1"></circle>' +
        '<path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>' +
        "</svg>" +
        "</a>" +
        "</div>" +
        "</div>";
    }
  }

  function loadCart(options) {
    var silent = options && options.silent;

    if (!silent) {
      show(loadingEl());
      hide(contentEl());
      hide(emptyEl());
    }

    apiClient
      .get(getRoutes().index)
      .then(function (response) {
        renderCart(unwrapCart(response));
      })
      .catch(function (err) {
        console.error("[cart-page] loadCart failed", err);
        if (!silent) hide(loadingEl());
        show(emptyEl());
      });
  }

  function applyCartResponse(response) {
    var cart = unwrapCart(response);

    if (
      cart &&
      typeof cart === "object" &&
      (Array.isArray(cart.items) || cart.items_count !== undefined)
    ) {
      renderCart(cart);
      return true;
    }

    if (cart === null || cart === undefined) {
      renderCart(null);
      return true;
    }

    return false;
  }

  function updateQuantity(itemId, qty) {
    if (qty < 1) return;

    var qtyPayload = {};
    qtyPayload[itemId] = qty;

    apiClient
      .sendJson(getRoutes().update, { qty: qtyPayload }, { method: "PUT" })
      .then(function (response) {
        if (response && response.message)
          showToastFn("success", response.message);
        if (!applyCartResponse(response)) loadCart({ silent: true });
      })
      .catch(function (err) {
        console.error("[cart-page] updateQuantity failed", err);
        showToastFn("error", t.update_error || "Unable to update cart");
        loadCart({ silent: true });
      });
  }

  function removeItem(itemId) {
    var row = document.querySelector('[data-cart-item-id="' + itemId + '"]');
    if (row) row.style.opacity = "0.4";

    apiClient
      .sendJson(
        getRoutes().destroy,
        { cart_item_id: Number(itemId) },
        { method: "DELETE" }
      )
      .then(function (response) {
        if (response && response.message)
          showToastFn("success", response.message);
        if (!applyCartResponse(response)) loadCart({ silent: true });
      })
      .catch(function (err) {
        console.error("[cart-page] removeItem failed", err);
        showToastFn("error", t.remove_error || "Unable to remove item");
        if (row) row.style.opacity = "";
      });
  }

  function applyCoupon(code) {
    apiClient
      .sendJson(getRoutes().couponApply, { code: code }, { method: "POST" })
      .then(function (response) {
        if (response && response.message)
          showToastFn("success", response.message);
        if (!applyCartResponse(response)) loadCart({ silent: true });
      })
      .catch(function (error) {
        console.error("[cart-page] applyCoupon failed", error);
        var msg =
          (error && error.data && error.data.message) ||
          t.update_error ||
          "Unable to apply coupon";
        showToastFn("error", msg);
      });
  }

  function removeCoupon() {
    apiClient
      .sendJson(getRoutes().couponRemove, {}, { method: "DELETE" })
      .then(function (response) {
        if (response && response.message)
          showToastFn("success", response.message);
        if (!applyCartResponse(response)) loadCart({ silent: true });
      })
      .catch(function (error) {
        console.error("[cart-page] removeCoupon failed", error);
        var msg =
          (error && error.data && error.data.message) ||
          t.update_error ||
          "Unable to remove coupon";
        showToastFn("error", msg);
      });
  }

  if (!_docListenersAttached) {
    _docListenersAttached = true;

    // Click delegations
    document.addEventListener("click", function (event) {
      if (!event.target.closest("#gl-cart-page")) return;

      var target = event.target;

      // Plus Quantity
      var plusBtn = target.closest("[data-cart-qty-plus]");
      if (plusBtn) {
        var itemId = plusBtn.dataset.cartQtyPlus;
        var input = document.querySelector(
          '[data-cart-qty-input="' + itemId + '"]'
        );
        if (input) {
          var newQty = parseInt(input.value, 10) + 1;
          input.value = newQty;
          clearTimeout(debounceTimers[itemId]);
          debounceTimers[itemId] = setTimeout(function () {
            updateQuantity(itemId, newQty);
          }, 400);
        }
        return;
      }

      // Minus Quantity
      var minusBtn = target.closest("[data-cart-qty-minus]");
      if (minusBtn) {
        var itemId = minusBtn.dataset.cartQtyMinus;
        var input = document.querySelector(
          '[data-cart-qty-input="' + itemId + '"]'
        );
        if (input) {
          var newQty = Math.max(1, parseInt(input.value, 10) - 1);
          input.value = newQty;
          clearTimeout(debounceTimers[itemId]);
          debounceTimers[itemId] = setTimeout(function () {
            updateQuantity(itemId, newQty);
          }, 400);
        }
        return;
      }

      // Remove Item
      var removeBtn = target.closest("[data-cart-remove]");
      if (removeBtn) {
        removeItem(removeBtn.dataset.cartRemove);
        return;
      }

      // Apply Coupon
      if (target.closest("[data-coupon-apply]")) {
        var couponInput = document.getElementById("gl-coupon-input");
        if (couponInput && couponInput.value.trim()) {
          applyCoupon(couponInput.value.trim());
        }
        return;
      }

      // Remove Coupon
      if (target.closest("[data-coupon-remove]")) {
        removeCoupon();
        return;
      }
    });

    // Change delegations
    document.addEventListener("change", function (event) {
      if (!event.target.closest("#gl-cart-page")) return;

      // Quantity Input Change
      var input = event.target.closest("[data-cart-qty-input]");
      if (input) {
        var itemId = input.dataset.cartQtyInput;
        var newQty = Math.max(1, parseInt(input.value, 10) || 1);
        input.value = newQty;
        clearTimeout(debounceTimers[itemId]);
        debounceTimers[itemId] = setTimeout(function () {
          updateQuantity(itemId, newQty);
        }, 400);
        return;
      }
    });

  

    // Keydown delegation for Enter key on coupon input
    document.addEventListener("keydown", function (event) {
      if (!event.target.closest("#gl-cart-page")) return;
      if (event.key === "Enter" && event.target.id === "gl-coupon-input") {
        event.preventDefault();
        var val = event.target.value.trim();
        if (val) applyCoupon(val);
      }
    });

    // Custom reload events
    document.addEventListener("gl:reload-cart", function () {
      if (_cartLoadFn && document.getElementById("gl-cart-page")) _cartLoadFn();
    });

    window.addEventListener("theme-marketplace:dynamic", function () {
      if (_cartLoadFn) {
        var dynLEl = document.getElementById("gl-cart-loading");
        if (dynLEl && dynLEl.style.display !== "none") _cartLoadFn();
      }
    });
  }

  _cartLoadFn = loadCart;
  loadCart();
}
