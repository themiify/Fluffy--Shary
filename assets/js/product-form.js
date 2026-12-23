export function validateProductForm(form, showToast) {
    if (typeof form.reportValidity === 'function' && !form.reportValidity()) {
        return false;
    }

    var requiredGroups = form.querySelectorAll('[data-gl-required-option="1"]');

    for (var groupIndex = 0; groupIndex < requiredGroups.length; groupIndex += 1) {
        var group = requiredGroups[groupIndex];

        if (groupHasValue(group)) {
            continue;
        }

        var optionLabel = group.getAttribute('data-gl-option-label') || 'This option';
        var firstControl = group.querySelector('input, select, textarea');

        showToast('error', optionLabel + ' is required.');

        if (firstControl && typeof firstControl.focus === 'function') {
            firstControl.focus();
        }

        return false;
    }

    // Event tickets validation: ensure at least one ticket is selected if the form contains ticket inputs
    var ticketInputs = form.querySelectorAll('input[name^="booking[qty]"]');
    if (ticketInputs.length > 0) {
        var totalTicketsSelected = 0;
        for (var i = 0; i < ticketInputs.length; i += 1) {
            totalTicketsSelected += parseInt(ticketInputs[i].value, 10) || 0;
        }

        if (totalTicketsSelected === 0) {
            var isRtl = document.documentElement.dir === 'rtl' || document.body.dir === 'rtl' || document.documentElement.lang === 'ar';
            var msg = isRtl ? 'يرجى تحديد تذكرة واحدة على الأقل.' : 'Please select at least one ticket.';
            showToast('error', msg);
            return false;
        }
    }

    // Rental booking validation
    var rentalRoot = form.querySelector('[data-booking-slot-root][data-booking-mode="rental"]');
    if (rentalRoot) {
        var isRtl = document.documentElement.dir === 'rtl' || document.body.dir === 'rtl' || document.documentElement.lang === 'ar';
        var typeInput = rentalRoot.querySelector('input[name="booking[renting_type]"]:checked') || rentalRoot.querySelector('input[type="hidden"][name="booking[renting_type]"]');
        var isHourly = !typeInput || typeInput.value === 'hourly';

        if (isHourly) {
            var dateInput = rentalRoot.querySelector('[data-booking-rental-date]');
            var fromInput = rentalRoot.querySelector('[data-booking-rental-from]');
            var toInput = rentalRoot.querySelector('[data-booking-rental-to]');

            if (dateInput && !dateInput.disabled && !dateInput.value) {
                showToast('error', isRtl ? 'يرجى تحديد التاريخ.' : 'Please select a date.');
                if (typeof dateInput.focus === 'function') dateInput.focus();
                return false;
            }

            if (fromInput && !fromInput.disabled && !fromInput.value) {
                showToast('error', isRtl ? 'يرجى تحديد وقت البدء.' : 'Please select a start time.');
                if (typeof fromInput.focus === 'function') fromInput.focus();
                return false;
            }

            if (toInput && !toInput.disabled && !toInput.value) {
                showToast('error', isRtl ? 'يرجى تحديد وقت الانتهاء.' : 'Please select an end time.');
                if (typeof toInput.focus === 'function') toInput.focus();
                return false;
            }
        } else {
            var dailyFrom = rentalRoot.querySelector('[data-booking-rental-daily-from]') || rentalRoot.querySelector('[name="booking[date_from]"]');
            var dailyTo = rentalRoot.querySelector('[data-booking-rental-daily-to]') || rentalRoot.querySelector('[name="booking[date_to]"]');

            if (dailyFrom && !dailyFrom.disabled && !dailyFrom.value) {
                showToast('error', isRtl ? 'يرجى تحديد تاريخ البدء.' : 'Please select a start date.');
                if (typeof dailyFrom.focus === 'function') dailyFrom.focus();
                return false;
            }

            if (dailyTo && !dailyTo.disabled && !dailyTo.value) {
                showToast('error', isRtl ? 'يرجى تحديد تاريخ الانتهاء.' : 'Please select an end date.');
                if (typeof dailyTo.focus === 'function') dailyTo.focus();
                return false;
            }

            if (dailyFrom && dailyTo && dailyFrom.value && dailyTo.value && dailyTo.value < dailyFrom.value) {
                showToast('error', isRtl ? 'يجب أن يكون تاريخ الانتهاء بعد تاريخ البدء.' : 'End date must be after start date.');
                if (typeof dailyTo.focus === 'function') dailyTo.focus();
                return false;
            }
        }
    }

    return true;
}

function groupHasValue(group) {
    var controls = group.querySelectorAll('input, select, textarea');

    for (var index = 0; index < controls.length; index += 1) {
        var control = controls[index];

        if (control.disabled) {
            continue;
        }

        if (control.type === 'checkbox' || control.type === 'radio') {
            if (control.checked) {
                return true;
            }

            continue;
        }

        if (control.tagName === 'SELECT' && control.multiple) {
            if (control.selectedOptions && control.selectedOptions.length > 0) {
                return true;
            }

            continue;
        }

        if (String(control.value || '').trim() !== '') {
            return true;
        }
    }

    return false;
}