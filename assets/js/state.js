export function createStorefrontState() {
    return {
        auth: {
            is_logged_in: false,
        },
        wishlistItems: new Set(loadStoredWishlistItems()),
        compareItems: new Set(loadStoredCompareItems()),
        wishlistLoaded: false,
        compareLoaded: false,
    };
}

export function loadStoredWishlistItems() {
    try {
        var stored = localStorage.getItem('wishlist_items');
        var parsed = stored ? JSON.parse(stored) : [];
        return Array.isArray(parsed)
            ? parsed.map(function (item) { return parseInt(item, 10); }).filter(Boolean)
            : [];
    } catch (e) {
        return [];
    }
}

export function storeWishlistItems(wishlistItems) {
    try {
        var idsArray = Array.from(wishlistItems || [])
            .map(function (item) { return parseInt(item, 10); })
            .filter(Boolean);
        localStorage.setItem('wishlist_items', JSON.stringify(idsArray));
    } catch (e) {
        // Ignore storage failures.
    }
}

export function getStoredCompareMap() {
    try {
        var raw = localStorage.getItem('compare_products_map');
        return raw ? JSON.parse(raw) : {};
    } catch (e) {
        return {};
    }
}

export function storeCompareMap(map) {
    try {
        localStorage.setItem('compare_products_map', JSON.stringify(map || {}));
    } catch (e) {
        // Ignore storage failures.
    }
}

export function loadStoredCompareItems() {
    try {
        var stored = localStorage.getItem('compare_items');
        var parsed = stored ? JSON.parse(stored) : [];
        var ids = Array.isArray(parsed)
            ? parsed.map(function (item) { return parseInt(item, 10); }).filter(Boolean)
            : [];

        // Deduplicate and enforce max limit of 4
        var uniqueIds = Array.from(new Set(ids)).slice(0, 4);

        // Keep localStorage compare_items clean, unique, and synchronized
        var serialized = JSON.stringify(uniqueIds);
        if (stored !== serialized) {
            localStorage.setItem('compare_items', serialized);
        }

        return uniqueIds;
    } catch (error) {
        return [];
    }
}

export function storeCompareItems(compareItems, optionalMap) {
    try {
        var idsArray = Array.from(compareItems || [])
            .map(function (item) { return parseInt(item, 10); })
            .filter(Boolean);
        var uniqueIds = Array.from(new Set(idsArray)).slice(0, 4);

        localStorage.setItem('compare_items', JSON.stringify(uniqueIds));

        // Sync compare_products_map: prune removed entries
        var map = optionalMap || getStoredCompareMap();
        var idSet = new Set(uniqueIds.map(String));
        var mapModified = false;

        Object.keys(map).forEach(function (key) {
            if (!idSet.has(key)) {
                delete map[key];
                mapModified = true;
            }
        });

        if (optionalMap || mapModified) {
            storeCompareMap(map);
        }
    } catch (error) {
        // Ignore storage failures.
    }
}