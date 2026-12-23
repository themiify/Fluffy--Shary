function firstValidationError(payload) {
    var errors = payload && payload.errors ? payload.errors : {};
    var keys = Object.keys(errors);

    if (!keys.length) return '';

    var value = errors[keys[0]];
    return Array.isArray(value) ? String(value[0] || '') : String(value || '');
}

function setFeedback(form, type, message) {
    var feedback = form.closest('[data-sharry-contact-section]')?.querySelector('[data-sharry-contact-feedback]');

    if (!feedback) return;

    feedback.hidden = !message;
    feedback.textContent = message || '';
    feedback.classList.toggle('is-success', type === 'success');
    feedback.classList.toggle('is-error', type === 'error');
}

function setSubmitting(form, submitting) {
    var button = form.querySelector('[data-sharry-contact-submit]');

    if (!button) return;

    button.disabled = submitting;
    button.setAttribute('aria-busy', submitting ? 'true' : 'false');
}

function initializeCatalogPicker(form, picker) {
    var search = picker.querySelector('[data-sharry-catalog-search]');
    var value = picker.querySelector('[data-sharry-catalog-value]');
    var selected = picker.querySelector('[data-sharry-catalog-selected]');
    var results = picker.querySelector('[data-sharry-catalog-results]');
    var url = picker.getAttribute('data-picker-url') || '';
    var required = Boolean(search && search.required);
    var timer = null;
    var requestId = 0;

    if (!search || !value || !selected || !results || !url) return;

    function clear() {
        value.value = '';
        search.value = '';
        search.hidden = false;
        search.required = required;
        selected.hidden = true;
        selected.replaceChildren();
        results.hidden = true;
        results.replaceChildren();
    }

    function selectEntity(entity) {
        value.value = String(entity.id || '');
        search.hidden = true;
        search.required = false;
        selected.hidden = false;
        selected.replaceChildren();

        if (entity.image) {
            var image = document.createElement('img');
            image.src = entity.image;
            image.alt = entity.name || '';
            selected.appendChild(image);
        }

        var name = document.createElement('span');
        name.textContent = entity.name || '';
        selected.appendChild(name);

        var change = document.createElement('button');
        change.type = 'button';
        change.textContent = form.getAttribute('data-sharry-catalog-change') || 'Change';
        change.addEventListener('click', clear);
        selected.appendChild(change);

        results.hidden = true;
        results.replaceChildren();
    }

    function render(items, message) {
        results.replaceChildren();

        if (message) {
            var status = document.createElement('p');
            status.textContent = message;
            results.appendChild(status);
            results.hidden = false;
            return;
        }

        items.forEach(function (entity) {
            var option = document.createElement('button');
            option.type = 'button';

            if (entity.image) {
                var image = document.createElement('img');
                image.src = entity.image;
                image.alt = entity.name || '';
                option.appendChild(image);
            }

            var name = document.createElement('span');
            name.textContent = entity.name || '';
            option.appendChild(name);

            if (entity.sku) {
                var sku = document.createElement('small');
                sku.textContent = entity.sku;
                option.appendChild(sku);
            }

            option.addEventListener('click', function () {
                selectEntity(entity);
            });
            results.appendChild(option);
        });

        results.hidden = items.length === 0;
    }

    var activeController = null;

    function searchEntities(immediate) {
        if (timer) window.clearTimeout(timer);
        var query = search.value.trim();

        if (query.length < 2) {
            if (activeController) {
                activeController.abort();
                activeController = null;
            }
            render([], '');
            results.hidden = true;
            return;
        }

        var currentRequest = ++requestId;
        var execute = async function () {
            if (activeController) {
                activeController.abort();
            }
            if (typeof AbortController !== 'undefined') {
                activeController = new AbortController();
            }

            render([], form.getAttribute('data-sharry-catalog-searching') || 'Searching…');

            try {
                var params = new URLSearchParams({ query: query, limit: '20' });
                var options = {
                    headers: { Accept: 'application/json' },
                    credentials: 'same-origin',
                };
                if (activeController) {
                    options.signal = activeController.signal;
                }
                var response = await fetch(url + '?' + params.toString(), options);
                var payload = await response.json();
                if (currentRequest !== requestId) return;
                var items = response.ok && Array.isArray(payload.data) ? payload.data : [];
                render(items, items.length ? '' : (form.getAttribute('data-sharry-catalog-empty') || 'No matching results.'));
            } catch (error) {
                if (error && error.name === 'AbortError') return;
                if (currentRequest === requestId) {
                    render([], form.getAttribute('data-sharry-catalog-empty') || 'No matching results.');
                }
            }
        };

        timer = immediate ? null : window.setTimeout(execute, 400);
        if (immediate) execute();
    }

    search.addEventListener('input', function () {
        searchEntities(false);
    });
    search.addEventListener('focus', function () {
        if (search.value.trim().length >= 2) {
            searchEntities(true);
        }
    });
    picker._resetCatalog = clear;
}

export function initializeContactForms(showToast) {
    document.querySelectorAll('[data-sharry-contact-form]').forEach(function (form) {
        if (form.dataset.contactInitialized === 'true') return;
        form.dataset.contactInitialized = 'true';
        form.querySelectorAll('[data-sharry-catalog-picker]').forEach(function (picker) {
            initializeCatalogPicker(form, picker);
        });

        form.addEventListener('submit', async function (event) {
            event.preventDefault();

            if (!form.checkValidity()) {
                form.reportValidity();
                return;
            }

            setFeedback(form, '', '');
            setSubmitting(form, true);

            try {
                var response = await fetch(
                    form.getAttribute('data-sharry-contact-action') || form.getAttribute('action'),
                    {
                        method: 'POST',
                        headers: {
                            Accept: 'application/json',
                            'X-CSRF-TOKEN': form.querySelector('input[name="_token"]')?.value || '',
                        },
                        body: new FormData(form),
                        credentials: 'same-origin',
                    }
                );
                var payload = await response.json();

                if (!response.ok) {
                    throw new Error(
                        firstValidationError(payload)
                        || payload.message
                        || form.getAttribute('data-sharry-contact-failed')
                        || 'Unable to submit the inquiry.'
                    );
                }

                var message = payload.message
                    || form.getAttribute('data-sharry-contact-success')
                    || '';

                setFeedback(form, 'success', message);
                if (typeof showToast === 'function' && message) showToast('success', message);

                form.reset();
                form.querySelectorAll('[data-sharry-catalog-picker]').forEach(function (picker) {
                    if (typeof picker._resetCatalog === 'function') picker._resetCatalog();
                });

                if (payload.redirect_url) {
                    window.setTimeout(function () {
                        window.location.assign(payload.redirect_url);
                    }, 1200);
                } else {
                    setSubmitting(form, false);
                }
            } catch (error) {
                var message = error && error.message
                    ? error.message
                    : form.getAttribute('data-sharry-contact-failed');

                setFeedback(form, 'error', message);
                if (typeof showToast === 'function' && message) showToast('error', message);
                setSubmitting(form, false);
            }
        });
    });
}