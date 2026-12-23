/**
 * Booking Products Module
 * Handles Default, Appointment, Table, Event, and Rental (Hourly & Daily) booking forms.
 */

export function initializeBookingForms(apiClient, showToast, unwrapPayload) {
    document.querySelectorAll('[data-booking-slot-root]').forEach(function (root) {
        if (root.dataset.bookingBound === '1') {
            return;
        }

        root.dataset.bookingBound = '1';

        if (root.getAttribute('data-booking-mode') === 'rental') {
            bindRentalBooking(root, apiClient, showToast, unwrapPayload);
            return;
        }

        bindStandardBooking(root, apiClient, showToast, unwrapPayload);
        bindTableBooking(root);
    });
}

/* ==========================================================================
   1. TABLE BOOKINGS
   ========================================================================== */

function bindTableBooking(root) {
    var summary = root.querySelector('[data-booking-table-summary]');
    var guestsInput = root.querySelector('[data-booking-guests]');

    if (!summary || !guestsInput) {
        return;
    }

    var update = function () {
        var guests = Math.max(parseInt(guestsInput.value, 10) || 0, 0);
        var guestLimit = Math.max(parseInt(summary.getAttribute('data-guest-limit'), 10) || 1, 1);
        var units = summary.getAttribute('data-price-type') === 'table'
            ? Math.ceil(guests / guestLimit)
            : guests;
        var price = parseFloat(summary.getAttribute('data-price')) || 0;

        if (guests <= 0) {
            summary.textContent = '';
            return;
        }

        var totalLabel = summary.getAttribute('data-total-label') + ': ' + (price * units).toFixed(2);
        var tableLabel = summary.getAttribute('data-price-type') === 'table'
            ? summary.getAttribute('data-tables-label') + ': ' + Math.ceil(guests / guestLimit) + ' | '
            : '';

        summary.textContent = tableLabel + totalLabel;
    };

    guestsInput.addEventListener('input', update);
    update();
}

/* ==========================================================================
   2. STANDARD & APPOINTMENT BOOKINGS
   ========================================================================== */

function bindStandardBooking(root, apiClient, showToast, unwrapPayload) {
    var dateInput = root.querySelector('[data-booking-date-input]');

    if (!dateInput) {
        return;
    }

    dateInput.addEventListener('change', function () {
        loadStandardBookingSlots(root, apiClient, showToast, unwrapPayload);
    });

    if (dateInput.value) {
        loadStandardBookingSlots(root, apiClient, showToast, unwrapPayload);
    }
}

function loadStandardBookingSlots(root, apiClient, showToast, unwrapPayload) {
    var url = root.getAttribute('data-booking-slots-url');
    var dateInput = root.querySelector('[data-booking-date-input]');
    var slotSelect = root.querySelector('[data-booking-slot-select]');

    if (!url || !dateInput || !slotSelect || !dateInput.value) {
        return;
    }

    var requestedDate = dateInput.value;

    var todayStatus = root.querySelector('[data-booking-today-status]');
    if (todayStatus) {
        var d = new Date();
        var yyyy = d.getFullYear();
        var mm = String(d.getMonth() + 1).padStart(2, '0');
        var dd = String(d.getDate()).padStart(2, '0');
        var todayStr = yyyy + '-' + mm + '-' + dd;

        if (requestedDate !== todayStr) {
            todayStatus.style.display = 'none';
        } else {
            todayStatus.style.display = '';
        }
    }

    // Cache hit: use cached slots for this exact date to prevent duplicate server requests
    if (root._glSlotsCache && root._glSlotsCache[requestedDate]) {
        populateSelect(slotSelect, root._glSlotsCache[requestedDate], root.getAttribute('data-empty-label'));
        return;
    }

    var requestId = (root._glBookingRequestId || 0) + 1;
    root._glBookingRequestId = requestId;

    setSelectLoading(slotSelect, root.getAttribute('data-loading-label'));

    apiClient.get(url, {
        date: requestedDate,
        booking_type: root.getAttribute('data-booking-type') || undefined,
    })
        .then(function (responseData) {
            if (root._glBookingRequestId !== requestId) return;

            var payload = unwrapPayload(responseData) || [];
            var slots = Array.isArray(payload) ? payload : [];

            var options = slots.map(function (slot) {
                return {
                    value: slot.timestamp || slot.from_timestamp || slot.from || '',
                    label: formatAvailabilityLabel(root, [slot.from, slot.to].filter(Boolean).join(' - '), slot),
                    disabled: slot.is_available === false,
                };
            });

            root._glSlotsCache = root._glSlotsCache || {};
            root._glSlotsCache[requestedDate] = options;

            populateSelect(slotSelect, options, root.getAttribute('data-empty-label'));
        })
        .catch(function () {
            if (root._glBookingRequestId !== requestId) return;
            populateSelect(slotSelect, [], root.getAttribute('data-empty-label'));
            showToast('error', root.getAttribute('data-error-label') || 'Unable to load booking slots.');
        });
}

/* ==========================================================================
   3. RENTAL BOOKINGS (Hourly & Daily)
   ========================================================================== */

function bindRentalBooking(root, apiClient, showToast, unwrapPayload) {
    var dateInput = root.querySelector('[data-booking-rental-date]');
    var slotSelect = root.querySelector('[data-booking-rental-slot-select]');
    var fromSelect = root.querySelector('[data-booking-rental-from]');
    var toSelect = root.querySelector('[data-booking-rental-to]');
    var dailyFrom = root.querySelector('[name="booking[date_from]"]');
    var dailyTo = root.querySelector('[name="booking[date_to]"]');

    // Hourly / Daily Switcher
    root.querySelectorAll('[data-booking-renting-type]').forEach(function (input) {
        input.addEventListener('change', function () {
            toggleRentalMode(root);
            updateRentalPriceSummary(root);
        });
    });

    // Date & Slot Selection
    if (dateInput && slotSelect) {
        dateInput.addEventListener('change', function () {
            loadRentalBookingSlots(root, apiClient, showToast, unwrapPayload);
        });

        slotSelect.addEventListener('change', function () {
            populateRentalTimeSlots(root);
        });
    }

    // End Time & Daily Date Pickers
    [toSelect, dailyFrom, dailyTo].forEach(function (input) {
        if (input) {
            input.addEventListener('change', function () {
                updateRentalPriceSummary(root);
            });
        }
    });

    // Start Time Selection
    if (fromSelect) {
        fromSelect.addEventListener('change', function () {
            populateRentalEndSlots(root);
            updateRentalPriceSummary(root);
        });
    }

    toggleRentalMode(root);
    updateRentalPriceSummary(root);
}

function toggleRentalMode(root) {
    var selectedType = root.querySelector('[data-booking-renting-type]:checked');
    var fixedType = root.querySelector('[name="booking[renting_type]"]:not([data-booking-renting-type])');
    var mode = selectedType ? selectedType.value : (fixedType ? fixedType.value : 'hourly');

    var dailyFields = root.querySelector('[data-booking-rental-daily-fields]');
    var hourlyFields = root.querySelector('[data-booking-rental-hourly-fields]');

    if (dailyFields) {
        var isDaily = mode === 'daily';
        dailyFields.hidden = !isDaily;
        dailyFields.querySelectorAll('[data-booking-rental-daily-input]').forEach(function (input) {
            input.disabled = !isDaily;
        });
    }

    if (hourlyFields) {
        var isHourly = mode === 'hourly';
        hourlyFields.hidden = !isHourly;
        hourlyFields.querySelectorAll('[data-booking-rental-hourly-input]').forEach(function (input) {
            input.disabled = !isHourly;
        });
    }
}

function updateRentalPriceSummary(root) {
    var summary = root.querySelector('[data-booking-rental-price-summary]');

    if (!summary) {
        return;
    }

    var selectedType = root.querySelector('[data-booking-renting-type]:checked');
    var fixedType = root.querySelector('[name="booking[renting_type]"]');
    var mode = selectedType ? selectedType.value : (fixedType ? fixedType.value : 'hourly');
    var amount = 0;
    var duration = '';

    if (mode === 'daily') {
        var fromEl = root.querySelector('[name="booking[date_from]"]');
        var toEl = root.querySelector('[name="booking[date_to]"]');
        var from = fromEl ? fromEl.value : '';
        var to = toEl ? toEl.value : '';

        if (from && to) {
            var start = new Date(from + 'T00:00:00');
            var end = new Date(to + 'T00:00:00');
            var days = Math.floor((end - start) / 86400000) + 1;

            if (days > 0) {
                amount = (parseFloat(summary.getAttribute('data-daily-price')) || 0) * days;
                duration = days + ' days';
            }
        }
    } else {
        var fromHourlyEl = root.querySelector('[data-booking-rental-from]');
        var toHourlyEl = root.querySelector('[data-booking-rental-to]');
        var hourlyFrom = fromHourlyEl ? (parseInt(fromHourlyEl.value, 10) || 0) : 0;
        var hourlyTo = toHourlyEl ? (parseInt(toHourlyEl.value, 10) || 0) : 0;
        var hours = (hourlyTo - hourlyFrom) / 3600;

        if (hours > 0) {
            amount = (parseFloat(summary.getAttribute('data-hourly-price')) || 0) * hours;
            duration = hours + ' hours';
        }
    }

    summary.textContent = amount > 0
        ? summary.getAttribute('data-total-label') + ': ' + amount.toFixed(2) + ' (' + duration + ')'
        : '';
}

function loadRentalBookingSlots(root, apiClient, showToast, unwrapPayload) {
    var url = root.getAttribute('data-booking-slots-url');
    var dateInput = root.querySelector('[data-booking-rental-date]');
    var slotSelect = root.querySelector('[data-booking-rental-slot-select]');
    var fromSelect = root.querySelector('[data-booking-rental-from]');
    var toSelect = root.querySelector('[data-booking-rental-to]');

    if (!url || !dateInput || !slotSelect || !dateInput.value) {
        return;
    }

    var requestId = (root._glRentalRequestId || 0) + 1;
    root._glRentalRequestId = requestId;

    root._glRentalSlots = [];
    setSelectLoading(slotSelect, root.getAttribute('data-loading-label'));
    if (fromSelect) setSelectLoading(fromSelect, root.getAttribute('data-loading-label'));
    if (toSelect) setSelectLoading(toSelect, root.getAttribute('data-loading-label'));

    apiClient.get(url, {
        date: dateInput.value,
        booking_type: root.getAttribute('data-booking-type') || undefined,
    })
        .then(function (responseData) {
            if (root._glRentalRequestId !== requestId) return;

            root._glRentalSlots = normalizeSlotTimestamps(extractSlots(responseData, unwrapPayload), dateInput.value);

            var firstAvailableIndex = -1;
            var options = root._glRentalSlots.map(function (slot, index) {
                var labelText = slot.time || (Array.isArray(slot.slots) && slot.slots.length ? [slot.slots[0].from, slot.slots[slot.slots.length - 1].to].filter(Boolean).join(' - ') : '');
                var isAvailable = slot.is_available !== false;
                if (isAvailable && firstAvailableIndex === -1) {
                    firstAvailableIndex = index;
                }

                return {
                    value: String(index),
                    label: formatAvailabilityLabel(root, labelText, slot),
                    disabled: !isAvailable,
                };
            });

            populateSelect(slotSelect, options, root.getAttribute('data-empty-label'));

            if (options.length === 1 && firstAvailableIndex !== -1) {
                slotSelect.value = String(firstAvailableIndex);
            }

            populateRentalTimeSlots(root);
        })
        .catch(function () {
            if (root._glRentalRequestId !== requestId) return;
            root._glRentalSlots = [];
            populateSelect(slotSelect, [], root.getAttribute('data-empty-label'));
            populateRentalTimeSlots(root);
            showToast('error', root.getAttribute('data-error-label') || 'Unable to load booking slots.');
        });
}

function populateRentalTimeSlots(root) {
    var slotSelect = root.querySelector('[data-booking-rental-slot-select]');
    var fromSelect = root.querySelector('[data-booking-rental-from]');
    var toSelect = root.querySelector('[data-booking-rental-to]');
    var slots = root._glRentalSlots || [];
    var selectedIndex = parseInt(slotSelect && slotSelect.value, 10);
    var selectedSlot = !isNaN(selectedIndex) ? slots[selectedIndex] : null;
    var timeSlots = selectedSlot && Array.isArray(selectedSlot.slots)
        ? selectedSlot.slots
        : [];

    var availableTimeSlots = timeSlots.filter(function (s) { return s.is_available !== false; });

    populateSelect(fromSelect, timeSlots.map(function (slot) {
        var label = slot.from || '';
        if (slot.is_available === false) {
            label += ' — ' + (root.getAttribute('data-sold-out-label') || 'Sold out');
        }

        return {
            value: slot.from_timestamp != null ? String(slot.from_timestamp) : (slot.from || ''),
            label: label,
            timeLabel: slot.from || '',
            disabled: slot.is_available === false,
        };
    }), root.getAttribute('data-select-time-label'));

    if (fromSelect && availableTimeSlots.length === 1) {
        var onlySlot = availableTimeSlots[0];
        fromSelect.value = onlySlot.from_timestamp != null ? String(onlySlot.from_timestamp) : (onlySlot.from || '');
    }

    populateRentalEndSlots(root, timeSlots);
}

function populateRentalEndSlots(root, availableSlots) {
    var slotSelect = root.querySelector('[data-booking-rental-slot-select]');
    var fromSelect = root.querySelector('[data-booking-rental-from]');
    var toSelect = root.querySelector('[data-booking-rental-to]');
    var slots = root._glRentalSlots || [];
    var selectedIndex = parseInt(slotSelect && slotSelect.value, 10);
    var selectedSlot = !isNaN(selectedIndex) ? slots[selectedIndex] : null;
    var timeSlots = (availableSlots || (selectedSlot && Array.isArray(selectedSlot.slots)
        ? selectedSlot.slots
        : [])).filter(function (slot) { return slot.is_available !== false; });
    var from = parseInt(fromSelect && fromSelect.value, 10) || 0;

    var endOptions = timeSlots
        .filter(function (slot) {
            var slotToTimestamp = Number(slot.to_timestamp);
            return from > 0 && slotToTimestamp > from && isContiguousRange(timeSlots, from, slotToTimestamp);
        })
        .map(function (slot) {
            var label = slot.to || '';
            if (slot.is_available === false) {
                label += ' — ' + (root.getAttribute('data-sold-out-label') || 'Sold out');
            }

            return {
                value: slot.to_timestamp != null ? String(slot.to_timestamp) : (slot.to || ''),
                label: label,
                timeLabel: slot.to || '',
            };
        });

    populateSelect(toSelect, endOptions, root.getAttribute('data-select-time-label'));

    if (toSelect && endOptions.length === 1) {
        toSelect.value = endOptions[0].value;
    }

    updateRentalPriceSummary(root);
}

/* ==========================================================================
   4. HELPER UTILITIES
   ========================================================================== */

function extractSlots(responseData, unwrapPayload) {
    var payload = typeof unwrapPayload === 'function' ? unwrapPayload(responseData) : responseData;

    if (Array.isArray(payload)) {
        return payload;
    }

    if (payload && Array.isArray(payload.data)) {
        return payload.data;
    }

    if (payload && payload.data && Array.isArray(payload.data.data)) {
        return payload.data.data;
    }

    if (responseData && Array.isArray(responseData.data)) {
        return responseData.data;
    }

    return [];
}

function normalizeSlotTimestamps(slots, dateStr) {
    if (!dateStr || !Array.isArray(slots)) {
        return slots;
    }

    var parts = dateStr.split('-');
    if (parts.length !== 3) {
        return slots;
    }

    var year = parseInt(parts[0], 10);
    var month = parseInt(parts[1], 10);
    var day = parseInt(parts[2], 10);

    if (isNaN(year) || isNaN(month) || isNaN(day)) {
        return slots;
    }

    var targetMidnightUtc = Math.floor(Date.UTC(year, month - 1, day) / 1000);

    return slots.map(function (slot) {
        var normalizedSlot = Object.assign({}, slot);

        if (Array.isArray(slot.slots)) {
            normalizedSlot.slots = slot.slots.map(function (sub) {
                var normalizedSub = Object.assign({}, sub);

                if (sub.from_timestamp != null) {
                    var fromNum = Number(sub.from_timestamp);
                    if (!isNaN(fromNum)) {
                        var fromTimeOfDay = ((fromNum % 86400) + 86400) % 86400;
                        normalizedSub.from_timestamp = targetMidnightUtc + fromTimeOfDay;
                    }
                }

                if (sub.to_timestamp != null) {
                    var toNum = Number(sub.to_timestamp);
                    if (!isNaN(toNum)) {
                        var toTimeOfDay = ((toNum % 86400) + 86400) % 86400;
                        normalizedSub.to_timestamp = targetMidnightUtc + toTimeOfDay;
                    }
                }

                return normalizedSub;
            });
        }

        return normalizedSlot;
    });
}

function formatAvailabilityLabel(root, label, slot) {
    if (slot.is_available === false) {
        return label + ' — ' + (root.getAttribute('data-sold-out-label') || 'Sold out');
    }

    if (slot.remaining_qty) {
        return label + ' — ' + slot.remaining_qty + ' ' + (root.getAttribute('data-remaining-label') || 'remaining');
    }

    return label;
}

function isContiguousRange(slots, from, to) {
    var cursor = from;

    while (cursor < to) {
        var segment = slots.find(function (slot) {
            return Number(slot.from_timestamp) === cursor;
        });

        if (!segment) {
            return false;
        }

        cursor = Number(segment.to_timestamp);
    }

    return cursor === to;
}

function setSelectLoading(select, loadingLabel) {
    populateSelect(select, [], loadingLabel || 'Loading...');
}

function populateSelect(select, options, placeholder) {
    if (!select) {
        return;
    }

    select.innerHTML = '';

    var defaultOption = document.createElement('option');
    defaultOption.value = '';

    var isArabic = document.documentElement.lang === 'ar';
    // If options are available, ensure placeholder indicates selection, not "no slots available"
    if (options && options.length > 0) {
        if (!placeholder || placeholder.includes('لا توجد') || placeholder.toLowerCase().includes('no available') || placeholder.toLowerCase().includes('no slot')) {
            defaultOption.textContent = isArabic ? 'اختر الوقت المناسب' : 'Select a time slot';
        } else {
            defaultOption.textContent = placeholder;
        }
    } else {
        defaultOption.textContent = placeholder || (isArabic ? 'لا توجد مواعيد متاحة' : 'No available slots');
    }

    select.appendChild(defaultOption);

    if (!options || !options.length) {
        return;
    }

    options.forEach(function (optionConfig) {
        var option = document.createElement('option');
        option.value = optionConfig.value;
        option.textContent = optionConfig.label;
        option.disabled = optionConfig.disabled === true;
        if (optionConfig.timeLabel) {
            option.setAttribute('data-time-label', optionConfig.timeLabel);
        }
        select.appendChild(option);
    });
}
