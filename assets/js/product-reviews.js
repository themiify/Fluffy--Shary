function isTrue(value) {
    return value === 'true' || value === '1';
}

function safeUrl(value) {
    if (!value) {
        return '';
    }

    try {
        var parsed = new URL(value, window.location.origin);

        return ['http:', 'https:'].indexOf(parsed.protocol) !== -1 ? parsed.href : '';
    } catch (error) {
        return '';
    }
}

function firstErrorMessage(error, fallback) {
    var data = error && error.data ? error.data : {};
    var errors = data.errors || {};
    var keys = Object.keys(errors);

    if (keys.length) {
        var value = errors[keys[0]];

        return Array.isArray(value) ? String(value[0] || '') : String(value || '');
    }

    return data.message || fallback || '';
}

function getReviewName(review) {
    return String(review && review.name ? review.name : '');
}

function getInitials(name) {
    return name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(function (part) {
            return part.charAt(0).toUpperCase();
        })
        .join('')
        .slice(0, 3);
}

function selectRating(root, rating, focusButton) {
    var input = root.querySelector('[data-review-rating-input]');
    var buttons = root.querySelectorAll('[data-review-rating-value]');
    var selected = Math.min(5, Math.max(1, parseInt(rating, 10) || 5));

    if (input) {
        input.value = String(selected);
    }

    buttons.forEach(function (button) {
        var ratingValue = parseInt(button.getAttribute('data-review-rating-value'), 10);
        var isSelected = ratingValue === selected;
        button.classList.toggle('is-selected', ratingValue <= selected);
        button.setAttribute('aria-checked', isSelected ? 'true' : 'false');
    });

    if (focusButton) {
        focusButton.focus();
    }
}

function setFormMessage(root, message) {
    var messageElement = root.querySelector('[data-review-form-message]');

    if (!messageElement) {
        return;
    }

    messageElement.textContent = message || '';
    messageElement.hidden = !message;
}

function setFormSubmitting(form, submitting) {
    var submitButton = form.querySelector('[data-review-submit]');

    if (!submitButton) {
        return;
    }

    if (submitting) {
        if (!submitButton.dataset.originalLabel) {
            submitButton.dataset.originalLabel = submitButton.textContent;
        }

        submitButton.disabled = true;
        submitButton.setAttribute('aria-busy', 'true');
        submitButton.textContent = form.closest('[data-product-reviews]')?.dataset.reviewLoadingLabel || submitButton.dataset.originalLabel;
    } else {
        submitButton.disabled = false;
        submitButton.setAttribute('aria-busy', 'false');

        if (submitButton.dataset.originalLabel) {
            submitButton.textContent = submitButton.dataset.originalLabel;
        }
    }
}

function getEffectiveAuth(state) {
    if (state && state.auth && state.auth.is_logged_in) {
        return state.auth;
    }
    var dyn = window.__themeMarketplaceDynamic;
    var dynData = (dyn && dyn.data && typeof dyn.data === 'object' && ('auth' in dyn.data || 'cart' in dyn.data)) ? dyn.data : dyn;
    if (dynData && dynData.auth && dynData.auth.is_logged_in) {
        return dynData.auth;
    }
    if (window.glamourTheme && window.glamourTheme.state && window.glamourTheme.state.auth && window.glamourTheme.state.auth.is_logged_in) {
        return window.glamourTheme.state.auth;
    }
    return (state && state.auth) || (dynData && dynData.auth) || null;
}

function canSubmitReview(root, state) {
    var reviewEnabledAttr = root.dataset.reviewEnabled;
    // Default to enabled unless explicitly set to false
    var settingsEnabled = reviewEnabledAttr !== 'false';
    var guestEnabled = isTrue(root.dataset.reviewGuestEnabled);
    var auth = getEffectiveAuth(state);
    var isLoggedIn = !!(auth && auth.is_logged_in);

    return settingsEnabled && (guestEnabled || isLoggedIn);
}

function setQuickRating(root, rating) {
    var form = root.querySelector('[data-review-quick-form]');
    if (!form) return;
    var ratingInput = form.querySelector('[data-review-quick-rating-input]');
    var val = Math.min(5, Math.max(1, parseInt(rating, 10) || 5));
    if (ratingInput) {
        ratingInput.value = String(val);
    }
    var stars = form.querySelectorAll('[data-rating-value]');
    stars.forEach(function (star) {
        var sVal = parseInt(star.getAttribute('data-rating-value'), 10);
        star.classList.toggle('is-selected', sVal <= val);
        star.setAttribute('aria-checked', sVal === val ? 'true' : 'false');
    });
}

function updateEmptyReviewAction(root) {
    var list = root.querySelector('[data-review-list]');
    var emptyAction = root.querySelector('[data-review-empty-action]');
    var summaryAction = root.querySelector('[data-review-summary-action]');
    var writeButton = root.querySelector('[data-review-write]');
    var canReview = writeButton && !writeButton.hidden;
    var hasReviews = !!(list && list.children.length);

    if (emptyAction) {
        emptyAction.hidden = hasReviews || !canReview;
    }

    if (summaryAction) {
        summaryAction.hidden = !hasReviews || !canReview;
    }
}

function syncReviewAccess(root, state) {
    var guestEnabled = isTrue(root.dataset.reviewGuestEnabled);
    var auth = getEffectiveAuth(state);
    var isLoggedIn = !!(auth && auth.is_logged_in);
    var canReview = canSubmitReview(root, state);
    var form = root.querySelector('[data-review-form]');
    var nameField = root.querySelector('[data-review-guest-name-field]');
    var nameInput = root.querySelector('[data-review-guest-name-input]');
    var quickTextarea = root.querySelector('[data-review-quick-textarea]');
    var quickSubmit = root.querySelector('[data-review-quick-submit]');

    root.querySelectorAll('[data-review-write]').forEach(function (button) {
        button.hidden = !canReview;
    });

    root.querySelectorAll('[data-review-guest-name-field]').forEach(function (field) {
        field.hidden = !guestEnabled || isLoggedIn;
    });

    root.querySelectorAll('[data-review-guest-name-input]').forEach(function (input) {
        input.required = guestEnabled && !isLoggedIn;
    });

    if (!canReview && form) {
        form.hidden = true;
        var content = root.querySelector('[data-review-content]');
        if (content) {
            content.hidden = false;
        }
    }

    var isRtl = document.documentElement.dir === 'rtl' || document.documentElement.lang === 'ar';

    if (!canReview) {
        if (quickTextarea) {
            quickTextarea.disabled = false;
            quickTextarea.readOnly = true;
            quickTextarea.placeholder = isRtl
                ? 'يرجى تسجيل الدخول لكتابة تقييم'
                : 'Please log in to write a review';
        }
        if (quickSubmit) {
            quickSubmit.disabled = false;
        }
    } else {
        if (quickTextarea) {
            quickTextarea.disabled = false;
            quickTextarea.readOnly = false;
            quickTextarea.placeholder = isRtl
                ? 'أضف تعليقك.....'
                : 'Add your comment.....';
        }
        if (quickSubmit) {
            quickSubmit.disabled = false;
        }
    }

    updateEmptyReviewAction(root);
}

function createAvatar(review) {
    var name = getReviewName(review);
    var profile = safeUrl(review && (review.profile || review.avatar));

    var wrapper = document.createElement('div');
    wrapper.className = 'gl-review-avatar';

    if (profile) {
        var image = document.createElement('img');
        image.src = profile;
        image.alt = name;
        image.loading = 'lazy';
        wrapper.appendChild(image);
        return wrapper;
    }

    var placeholder = document.createElement('div');
    placeholder.className = 'gl-review-avatar-placeholder';
    placeholder.textContent = getInitials(name);
    placeholder.setAttribute('aria-hidden', 'true');
    wrapper.appendChild(placeholder);

    return wrapper;
}

function appendReviewStars(container, rating) {
    var parsedRating = Math.min(5, Math.max(0, parseInt(rating, 10) || 0));

    for (var index = 1; index <= 5; index += 1) {
        var star = document.createElement('span');
        star.textContent = '★';
        star.className = index <= parsedRating ? 'is-filled' : '';
        star.setAttribute('aria-hidden', 'true');
        container.appendChild(star);
    }
}

function appendReviewAttachments(card, review) {
    var attachments = Array.isArray(review && review.images) ? review.images : [];
    var validAttachments = attachments.filter(function (file) {
        return file && safeUrl(file.url);
    });

    if (!validAttachments.length) {
        return;
    }

    var wrapper = document.createElement('div');
    wrapper.className = 'gl-product-review-attachments-list';

    validAttachments.forEach(function (file) {
        var link = document.createElement('a');
        var url = safeUrl(file.url);

        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        if (file.type === 'image') {
            var image = document.createElement('img');
            image.src = url;
            image.alt = getReviewName(review);
            image.loading = 'lazy';
            link.appendChild(image);
        } else {
            var video = document.createElement('video');
            video.src = url;
            video.controls = true;
            video.preload = 'metadata';
            video.setAttribute('aria-label', getReviewName(review));
            link.appendChild(video);
        }

        wrapper.appendChild(link);
    });

    card.appendChild(wrapper);
}

function translateReview(root, review, button, apiClient, showToast) {
    var template = root.dataset.reviewTranslateUrl || '';
    var url = template.replace(':reviewId', encodeURIComponent(review.id));
    var translatingLabel = root.dataset.reviewTranslatingLabel || '';
    var translateLabel = root.dataset.reviewTranslateLabel || '';
    var errorLabel = root.dataset.reviewTranslationErrorLabel || '';

    if (!url || !review.id || button.disabled) {
        return;
    }

    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = translatingLabel;

    apiClient.get(url)
        .then(function (responseData) {
            var content = responseData && responseData.content
                ? responseData.content
                : responseData && responseData.data
                    ? responseData.data.content
                    : '';
            var comment = button.closest('[data-review-card]')?.querySelector('[data-review-comment]');

            if (comment && content) {
                comment.textContent = content;
            }
        })
        .catch(function (error) {
            var message = firstErrorMessage(error, errorLabel);

            if (typeof showToast === 'function' && message) {
                showToast('error', message);
            }
        })
        .finally(function () {
            button.disabled = false;
            button.setAttribute('aria-busy', 'false');
            button.textContent = translateLabel;
        });
}

function sortReviewCards(list, sortVal) {
    if (!list) return;
    var cards = Array.from(list.querySelectorAll('.gl-product-review-card'));
    if (cards.length < 2) return;

    cards.sort(function (a, b) {
        var rA = parseInt(a.getAttribute('data-rating') || '5', 10);
        var rB = parseInt(b.getAttribute('data-rating') || '5', 10);
        return sortVal === 'lowest' ? (rA - rB) : (rB - rA);
    });

    cards.forEach(function (card) {
        list.appendChild(card);
    });
}

function cleanExistingReviewCards(root) {
    if (!root) return;
    var cards = root.querySelectorAll('[data-review-card], [data-review-server-card], .gl-product-review-card');
    cards.forEach(function (card) {
        var titleEl = card.querySelector('.gl-review-address, .gl-review-title, h5');
        var commentEl = card.querySelector('.gl-review-comment, .gl-product-review-comment, [data-review-comment], p');
        if (titleEl) {
            var titleText = (titleEl.textContent || '').trim();
            var commentText = (commentEl ? commentEl.textContent || '' : '').trim();
            if (!titleText || titleText.toLowerCase() === commentText.toLowerCase()) {
                titleEl.remove();
            }
        }
    });
}

function createReviewCard(root, review, apiClient, showToast, cardIndex) {
    var card = document.createElement('article');
    var layout = document.createElement('div');
    var contentCol = document.createElement('div');
    var topRow = document.createElement('div');
    var nameRating = document.createElement('div');
    var name = document.createElement('h4');
    var date = document.createElement('time');
    var stars = document.createElement('div');
    var comment = document.createElement('p');
    var reviewName = getReviewName(review);
    var reviewRating = parseInt(review && review.rating ? review.rating : 5, 10);

    card.className = 'gl-product-review-card';
    card.setAttribute('data-review-card', '');
    card.setAttribute('data-rating', String(reviewRating));
    if (review && review.id) {
        card.setAttribute('data-review-id', String(review.id));
    }
    if (review && review.created_at) {
        card.setAttribute('data-date', String(review.created_at));
    }
    if (cardIndex !== undefined) {
        card.setAttribute('data-index', String(cardIndex));
    }

    layout.className = 'gl-product-review-card-layout';
    contentCol.className = 'gl-review-content-col';
    topRow.className = 'gl-product-review-card-top';
    nameRating.className = 'gl-review-name-rating';

    name.className = 'gl-review-author-name';
    name.textContent = reviewName;

    stars.className = 'gl-product-review-card-stars';
    stars.setAttribute('aria-label', String(reviewRating) + ' ' + (root.dataset.reviewRatingLabel || ''));
    appendReviewStars(stars, reviewRating);

    nameRating.appendChild(name);
    nameRating.appendChild(stars);

    date.className = 'gl-review-date';
    date.textContent = review && review.created_at ? String(review.created_at) : '';
    date.hidden = !date.textContent;

    topRow.appendChild(nameRating);
    topRow.appendChild(date);
    contentCol.appendChild(topRow);

    var commentVal = (review && review.comment ? String(review.comment).trim() : '');
    var addressVal = (review && review.title ? String(review.title).trim() : '');
    if (addressVal && addressVal.toLowerCase() !== commentVal.toLowerCase()) {
        var address = document.createElement('h5');
        address.className = 'gl-review-address';
        address.textContent = addressVal;
        contentCol.appendChild(address);
    }

    comment.className = 'gl-review-comment';
    comment.textContent = review && review.comment ? String(review.comment) : '';
    comment.setAttribute('data-review-comment', '');
    contentCol.appendChild(comment);

    appendReviewAttachments(contentCol, review);

    layout.appendChild(createAvatar(review));
    layout.appendChild(contentCol);
    card.appendChild(layout);

    return card;
}

function updateReviewStats(root, total, average) {
    var isRtl = document.documentElement.dir === 'rtl' || document.documentElement.lang === 'ar';
    var totalNum = parseInt(total, 10);
    if (isNaN(totalNum)) totalNum = 0;

    // 1. Update feedback text e.g. "4 تقييمات للمنتج"
    var feedbackEl = root.querySelector('[data-review-feedback]');
    if (feedbackEl) {
        var feedbackLabel = root.dataset.reviewFeedbackLabel || (isRtl ? 'تقييمات للمنتج' : 'product reviews');
        feedbackEl.innerHTML = '<span data-review-count>' + totalNum + '</span> ' + feedbackLabel;
    }

    // 2. Update any data-review-count elements
    root.querySelectorAll('[data-review-count]').forEach(function (el) {
        el.textContent = String(totalNum);
    });

    // 3. Update tab button count: #tab-reviews-btn or [data-reviews-tab-count]
    document.querySelectorAll('[data-reviews-tab-count]').forEach(function (el) {
        el.textContent = String(totalNum);
    });
    var tabBtn = document.getElementById('tab-reviews-btn');
    if (tabBtn && !tabBtn.querySelector('[data-reviews-tab-count]')) {
        tabBtn.textContent = tabBtn.textContent.replace(/\(\d+\)/, '(' + totalNum + ')');
    }

    // 4. Update average score & stars if average is available
    var avgVal = parseFloat(average);
    if (!isNaN(avgVal) && avgVal > 0) {
        var avgFormatted = (Math.round(avgVal * 10) / 10).toFixed(1);
        var avgEl = root.querySelector('[data-review-average]');
        if (avgEl) {
            avgEl.textContent = avgFormatted;
        }

        var starsRow = root.querySelector('.gl-reviews-stars-row');
        if (starsRow) {
            starsRow.setAttribute('aria-label', avgFormatted);
            var stars = starsRow.querySelectorAll('span');
            var rounded = Math.round(avgVal);
            stars.forEach(function (star, idx) {
                star.classList.toggle('is-filled', idx < rounded);
            });
        }
    }
}

function updateReviewState(root, state) {
    var list = root.querySelector('[data-review-list]');
    var empty = root.querySelector('[data-review-empty]');
    var loadMore = root.querySelector('[data-review-load-more]');

    if (empty) {
        empty.hidden = !!(list && list.children.length);
    }

    if (loadMore) {
        loadMore.hidden = !state.nextUrl;
    }

    updateEmptyReviewAction(root);
}

function loadReviews(root, state, apiClient, showToast) {
    if (!state.nextUrl || state.loading) {
        return;
    }

    var list = root.querySelector('[data-review-list]');
    var loading = root.querySelector('[data-review-loading]');
    var loadMore = root.querySelector('[data-review-load-more]');
    var isInitialLoad = !state.hasLoaded;

    state.loading = true;

    if (loading) {
        loading.hidden = false;
    }

    if (isInitialLoad) {
        var empty = root.querySelector('[data-review-empty]');

        if (empty) {
            empty.hidden = true;
        }
    }

    if (loadMore) {
        loadMore.disabled = true;
        loadMore.setAttribute('aria-busy', 'true');
        loadMore.textContent = root.dataset.reviewLoadingLabel || loadMore.textContent;
    }

    apiClient.get(state.nextUrl)
        .then(function (responseData) {
            var items = responseData && Array.isArray(responseData.data) ? responseData.data : [];

            if (items.length > 0) {
                if (isInitialLoad && list) {
                    list.replaceChildren();
                }

                var existingCount = list ? list.children.length : 0;
                items.forEach(function (review, idx) {
                    if (list) {
                        list.appendChild(createReviewCard(root, review, apiClient, showToast, existingCount + idx));
                    }
                });

                var sortSelect = root.querySelector('[data-review-sort-select]');
                if (sortSelect && sortSelect.value) {
                    sortReviewCards(list, sortSelect.value);
                }
            }

            state.nextUrl = responseData && responseData.links ? responseData.links.next || '' : '';
            state.hasLoaded = true;

            var totalReviews = 0;
            if (responseData && responseData.meta && responseData.meta.total !== undefined) {
                totalReviews = parseInt(responseData.meta.total, 10);
            } else if (items.length > 0) {
                totalReviews = items.length;
            } else if (list) {
                totalReviews = list.children.length;
            }

            var avgScore = 0;
            if (responseData && responseData.meta && responseData.meta.average !== undefined) {
                avgScore = parseFloat(responseData.meta.average);
            } else if (items.length > 0) {
                var totalRating = items.reduce(function (sum, item) {
                    return sum + (parseInt(item.rating, 10) || 5);
                }, 0);
                avgScore = totalRating / items.length;
            }

            if (totalReviews > 0 || isInitialLoad) {
                updateReviewStats(root, totalReviews, avgScore);
            }

            updateReviewState(root, state);
        })
        .catch(function (error) {
            if (!isInitialLoad) {
                var message = firstErrorMessage(error, root.dataset.reviewLoadErrorLabel || '');

                if (typeof showToast === 'function' && message) {
                    showToast('error', message);
                }
            }
        })
        .finally(function () {
            state.loading = false;

            if (loading) {
                loading.hidden = true;
            }

            if (loadMore) {
                loadMore.disabled = false;
                loadMore.setAttribute('aria-busy', 'false');
                loadMore.textContent = root.dataset.reviewLoadMoreLabel || loadMore.textContent;
            }
        });
}

function resetReviewForm(root, state) {
    var form = root.querySelector('[data-review-form]');

    if (form) {
        form.reset();
    }

    selectRating(root, 5);
    setFormMessage(root, '');
    syncReviewAccess(root, state);
}

function bindReviewRoot(root, state, apiClient, showToast) {
    if (root.dataset.reviewInitialized === 'true') {
        syncReviewAccess(root, state);
        return;
    }

    root.dataset.reviewInitialized = 'true';

    var reviewState = {
        nextUrl: root.dataset.reviewIndexUrl || '',
        loading: false,
        hasLoaded: false,
    };
    var content = root.querySelector('[data-review-content]');
    var form = root.querySelector('[data-review-form]');

    root.querySelectorAll('[data-review-write]').forEach(function (button) {
        button.addEventListener('click', function () {
            if (!canSubmitReview(root, state) || !form || !content) {
                return;
            }

            content.hidden = true;
            form.hidden = false;
            setFormMessage(root, '');

            var firstField = form.querySelector('input:not([type="hidden"]), textarea');
            if (firstField) {
                firstField.focus();
            }
        });
    });

    var cancelButton = root.querySelector('[data-review-cancel]');
    if (cancelButton) {
        cancelButton.addEventListener('click', function () {
            if (form && content) {
                resetReviewForm(root, state);
                form.hidden = true;
                content.hidden = false;
            }
        });
    }

    root.querySelectorAll('[data-review-rating-value]').forEach(function (button) {
        button.addEventListener('click', function () {
            selectRating(root, button.getAttribute('data-review-rating-value'));
        });

        button.addEventListener('keydown', function (event) {
            var buttons = Array.from(root.querySelectorAll('[data-review-rating-value]'));
            var index = buttons.indexOf(button);
            var isRtl = document.documentElement.dir === 'rtl';
            var nextIndex = index;

            if (event.key === 'Home') {
                nextIndex = 0;
            } else if (event.key === 'End') {
                nextIndex = buttons.length - 1;
            } else if (event.key === 'ArrowRight') {
                nextIndex = isRtl ? index - 1 : index + 1;
            } else if (event.key === 'ArrowLeft') {
                nextIndex = isRtl ? index + 1 : index - 1;
            } else {
                return;
            }

            event.preventDefault();
            nextIndex = Math.min(buttons.length - 1, Math.max(0, nextIndex));
            selectRating(root, buttons[nextIndex].getAttribute('data-review-rating-value'), buttons[nextIndex]);
        });
    });

    if (form) {
        form.addEventListener('submit', function (event) {
            event.preventDefault();

            if (!form.checkValidity()) {
                form.reportValidity();
                return;
            }

            setFormMessage(root, '');
            setFormSubmitting(form, true);

            apiClient.sendForm(
                form.getAttribute('action') || root.dataset.reviewStoreUrl,
                new FormData(form)
            )
                .then(function (responseData) {
                    var payload = responseData && responseData.data ? responseData.data : responseData;
                    var message = responseData && responseData.message
                        ? responseData.message
                        : payload && payload.message
                            ? payload.message
                            : root.dataset.reviewSuccessLabel || '';

                    if (typeof showToast === 'function' && message) {
                        showToast('success', message);
                    }

                    resetReviewForm(root, state);
                    form.hidden = true;
                    if (content) {
                        content.hidden = false;
                    }
                })
                .catch(function (error) {
                    var message = firstErrorMessage(
                        error,
                        root.dataset.reviewErrorLabel || root.dataset.reviewFailedUploadLabel || ''
                    );

                    setFormMessage(root, message);

                    if (typeof showToast === 'function' && message) {
                        showToast('error', message);
                    }
                })
                .finally(function () {
                    setFormSubmitting(form, false);
                });
        });
    }

    // Star rating picker for quick review form
    var quickPicker = root.querySelector('[data-quick-rating-picker]');
    if (quickPicker) {
        var starButtons = quickPicker.querySelectorAll('[data-rating-value]');
        starButtons.forEach(function (starBtn) {
            starBtn.addEventListener('click', function (e) {
                e.preventDefault();
                var val = starBtn.getAttribute('data-rating-value');
                setQuickRating(root, val);
            });
            starBtn.addEventListener('mouseenter', function () {
                var hoverVal = parseInt(starBtn.getAttribute('data-rating-value'), 10);
                starButtons.forEach(function (btn) {
                    var bVal = parseInt(btn.getAttribute('data-rating-value'), 10);
                    btn.classList.toggle('is-selected', bVal <= hoverVal);
                });
            });
        });
        quickPicker.addEventListener('mouseleave', function () {
            var input = root.querySelector('[data-review-quick-rating-input]');
            var curVal = input ? (parseInt(input.value, 10) || 5) : 5;
            setQuickRating(root, curVal);
        });
    }

    var quickTextarea = root.querySelector('[data-review-quick-textarea]');
    if (quickTextarea) {
        quickTextarea.addEventListener('click', function () {
            if (!canSubmitReview(root, state)) {
                var loginUrl = root.dataset.loginUrl || '/customer/login';
                window.location.href = loginUrl;
            }
        });
    }

    var quickForm = root.querySelector('[data-review-quick-form]');
    var fileInput = quickForm ? quickForm.querySelector('[data-review-attachments]') : null;
    var fileLabel = quickForm ? quickForm.querySelector('[data-file-label]') : null;
    var originalFileLabelText = fileLabel ? fileLabel.textContent : '';

    if (fileInput && fileLabel) {
        fileInput.addEventListener('change', function () {
            if (fileInput.files && fileInput.files.length > 0) {
                var isRtl = document.documentElement.dir === 'rtl' || document.documentElement.lang === 'ar';
                if (fileInput.files.length === 1) {
                    fileLabel.textContent = fileInput.files[0].name;
                } else {
                    fileLabel.textContent = isRtl
                        ? ('تم اختيار ' + fileInput.files.length + ' ملفات')
                        : (fileInput.files.length + ' files selected');
                }
            } else {
                fileLabel.textContent = originalFileLabelText;
            }
        });
    }

    if (quickForm) {
        quickForm.addEventListener('submit', function (event) {
            event.preventDefault();

            if (!canSubmitReview(root, state)) {
                var loginUrl = root.dataset.loginUrl || '/customer/login';
                window.location.href = loginUrl;
                return;
            }

            var textarea = quickForm.querySelector('[data-review-quick-textarea]');
            var commentVal = (textarea ? textarea.value : '').trim();
            if (!commentVal) {
                if (textarea) textarea.focus();
                return;
            }

            var isRtl = document.documentElement.dir === 'rtl' || document.documentElement.lang === 'ar';
            var submitBtn = quickForm.querySelector('[data-review-quick-submit]');
            if (submitBtn) {
                if (!submitBtn.dataset.originalLabel) {
                    submitBtn.dataset.originalLabel = submitBtn.textContent;
                }
                submitBtn.disabled = true;
                submitBtn.textContent = root.dataset.reviewLoadingLabel || (isRtl ? 'جاري الإرسال...' : 'Submitting...');
            }

            var productId = root.dataset.productId || '';
            var defaultStoreUrl = productId ? ('/api/product/' + productId + '/review') : '';
            var actionUrl = quickForm.getAttribute('action') || root.dataset.reviewStoreUrl || defaultStoreUrl;
            var formData = new FormData(quickForm);

            // Ensure comment
            formData.set('comment', commentVal);

            // Ensure title
            var titleInput = quickForm.querySelector('[data-review-quick-title-input]');
            var titleVal = (titleInput && titleInput.value ? titleInput.value : '').trim();
            formData.set('title', titleVal);

            // Ensure rating
            var ratingInput = quickForm.querySelector('[data-review-quick-rating-input]');
            var ratingVal = (ratingInput && ratingInput.value ? ratingInput.value : '5');
            formData.set('rating', ratingVal);

            // Ensure customer name if logged in
            var effectiveAuth = getEffectiveAuth(state);
            var customerName = (effectiveAuth && (effectiveAuth.name || (effectiveAuth.customer && effectiveAuth.customer.name))) || '';
            if (!formData.get('name') && customerName) {
                formData.set('name', customerName);
            }

            apiClient.sendForm(actionUrl, formData)
                .then(function (responseData) {
                    var payload = responseData && responseData.data ? responseData.data : responseData;
                    var message = responseData && responseData.message
                        ? responseData.message
                        : payload && payload.message
                            ? payload.message
                            : root.dataset.reviewSuccessLabel || (isRtl ? 'تم إرسال المراجعة بنجاح وسيتم نشرها بعد المراجعة.' : 'Review submitted successfully and will be published after review.');

                    if (typeof showToast === 'function' && message) {
                        showToast('success', message);
                    }

                    quickForm.reset();
                    if (fileLabel) {
                        fileLabel.textContent = originalFileLabelText;
                    }
                    setQuickRating(root, 5);
                })
                .catch(function (error) {
                    var message = firstErrorMessage(
                        error,
                        root.dataset.reviewErrorLabel || root.dataset.reviewFailedUploadLabel || (isRtl ? 'تعذر إرسال تقييمك.' : 'Unable to submit review.')
                    );

                    if (typeof showToast === 'function' && message) {
                        showToast('error', message);
                    }
                })
                .finally(function () {
                    if (submitBtn) {
                        if (submitBtn.dataset.originalLabel) {
                            submitBtn.textContent = submitBtn.dataset.originalLabel;
                        }
                        if (canSubmitReview(root, state)) {
                            submitBtn.disabled = false;
                        }
                    }
                });
        });
    }

    // Set index on server-rendered cards & initialize stats if cards exist
    var initialCards = root.querySelectorAll('[data-review-list] .gl-product-review-card');
    if (initialCards.length > 0) {
        var initTotal = initialCards.length;
        var initRatingSum = 0;
        initialCards.forEach(function (card, i) {
            if (!card.hasAttribute('data-index')) {
                card.setAttribute('data-index', String(i));
            }
            initRatingSum += parseInt(card.getAttribute('data-rating') || '5', 10);
        });
        updateReviewStats(root, initTotal, initRatingSum / initTotal);
    }

    var sortSelect = root.querySelector('[data-review-sort-select]');
    if (sortSelect) {
        sortSelect.addEventListener('change', function () {
            var list = root.querySelector('[data-review-list]');
            if (!list) return;
            sortReviewCards(list, sortSelect.value);
        });
    }

    var loadMore = root.querySelector('[data-review-load-more]');
    if (loadMore) {
        loadMore.addEventListener('click', function () {
            loadReviews(root, reviewState, apiClient, showToast);
        });
    }

    syncReviewAccess(root, state);
    selectRating(root, 5);
    setQuickRating(root, 5);
    updateReviewState(root, reviewState);
    loadReviews(root, reviewState, apiClient, showToast);
}

// Global listener for platform dynamic auth events to reactively update reviews access
if (typeof window !== 'undefined') {
    window.addEventListener('theme-marketplace:dynamic', function (event) {
        var raw = (event && event.detail) || {};
        var data = (raw.data && typeof raw.data === 'object' && ('auth' in raw.data || 'cart' in raw.data)) ? raw.data : raw;
        if (data.auth) {
            document.querySelectorAll('[data-product-reviews]').forEach(function (root) {
                syncReviewAccess(root, { auth: data.auth });
            });
        }
    });
}

export function initializeProductReviews(apiClient, showToast, state) {
    document.querySelectorAll('[data-product-reviews]').forEach(function (root) {
        bindReviewRoot(root, state, apiClient, showToast);
    });
}