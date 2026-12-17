/* لقطة — نسخة الويب الثابتة. مفيش تسجيل ولا أسماء ولا حجز: صورة ومكان، واللي يوصل الأول ياخدها. */
(function () {
    'use strict';

    var CFG = window.HATHA_CONFIG || {};
    var REMOTE = !!(CFG.url && CFG.anonKey);
    var API = String(CFG.url || '').replace(/\/+$/, '');
    var STORE_KEY = 'laqta.v1';

    var NEIGHBORHOODS = ['العليا', 'حطين', 'الملقا', 'النرجس', 'الياسمين', 'الشفا'];

    var app = document.getElementById('app');
    var draft = { photo: '', neighborhood: '', exact: false, lat: null, lng: null, note: '', error: '',
        locating: false, located: false, hideExact: false, manual: false, locNote: '', category: 'أخرى' };

    var DEFAULT_CATS = ['أثاث', 'إلكترونيات', 'ملابس', 'أدوات منزلية', 'ألعاب', 'أخرى'];
    var cats = null;
    var filterCat = null;
    var fb = { text: '', state: 'idle', error: '' };

    var HOODS = [
        { name: 'العليا', lat: 24.6925, lng: 46.6850 },
        { name: 'حطين', lat: 24.7750, lng: 46.6000 },
        { name: 'الملقا', lat: 24.7900, lng: 46.6100 },
        { name: 'النرجس', lat: 24.8300, lng: 46.6600 },
        { name: 'الياسمين', lat: 24.8400, lng: 46.6900 },
        { name: 'الشفا', lat: 24.5600, lng: 46.6000 },
        { name: 'العقيق', lat: 24.7900, lng: 46.6300 },
        { name: 'الورود', lat: 24.7200, lng: 46.6600 },
        { name: 'المروج', lat: 24.7400, lng: 46.6600 },
        { name: 'الربيع', lat: 24.7600, lng: 46.6500 },
        { name: 'الملز', lat: 24.6600, lng: 46.7000 },
        { name: 'النخيل', lat: 24.7600, lng: 46.6300 },
        { name: 'الصحافة', lat: 24.8100, lng: 46.6300 },
        { name: 'الدرعية', lat: 24.7300, lng: 46.5700 }
    ];

    function distanceKm(a, b, c, d) {
        var R = 6371, dLat = (c - a) * Math.PI / 180, dLng = (d - b) * Math.PI / 180;
        var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(a * Math.PI / 180) * Math.cos(c * Math.PI / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * R * Math.asin(Math.sqrt(x));
    }

    function nearestHood(lat, lng) {
        var best = null, bestKm = 1e9;
        HOODS.forEach(function (hood) {
            var km = distanceKm(lat, lng, hood.lat, hood.lng);
            if (km < bestKm) { bestKm = km; best = hood.name; }
        });
        return best;
    }

    function locateMe() {
        if (!navigator.geolocation) {
            draft.locating = false;
            draft.manual = true;
            draft.locNote = 'المتصفح ده مش بيدعم تحديد الموقع. اختار الحي من القايمة.';
            render();
            return;
        }
        draft.locating = true;
        draft.locNote = '';
        render();
        navigator.geolocation.getCurrentPosition(function (position) {
            draft.lat = position.coords.latitude;
            draft.lng = position.coords.longitude;
            draft.located = true;
            draft.locating = false;
            draft.neighborhood = nearestHood(draft.lat, draft.lng) || 'الرياض';
            render();
            refineName(draft.lat, draft.lng);
        }, function () {
            draft.locating = false;
            draft.manual = true;
            draft.locNote = 'المتصفح رفض تحديد الموقع. اختار الحي من القايمة، أو اسمح بالموقع من إعدادات المتصفح.';
            render();
        }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    }

    function refineName(lat, lng) {
        var url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&accept-language=ar&lat=' + lat + '&lon=' + lng;
        fetch(url).then(function (response) { return response.json(); }).then(function (data) {
            var address = (data && data.address) || {};
            var name = address.suburb || address.neighbourhood || address.city_district || address.quarter || address.village;
            if (name && name !== draft.neighborhood) {
                draft.neighborhood = name;
                render();
            }
        }).catch(function () {});
    }
    var store = loadStore();
    var storageBroken = false;

    var cache = {};
    var feed = null;
    var mineList = null;
    var loadError = '';
    var actionError = '';
    var actionNote = '';
    var busy = false;
    var asked = {};
    var lastRoute = null;
    var lastPage = '#/';

    var ICONS = {
        pin: '<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
        camera: '<path d="M4 8.5h3l1.4-2h7.2L17 8.5h3v10H4z"/><circle cx="12" cy="13" r="3.2"/>',
        check: '<path d="M20 7L9.5 17.5 4 12"/>',
        trash: '<path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6.5 7l1 13h9l1-13"/>',
        box: '<path d="M4 9l8-4 8 4v6l-8 4-8-4z"/><path d="M4 9l8 4 8-4"/><path d="M12 13v6"/>',
        map: '<path d="M9 4L4 6v14l5-2 6 2 5-2V4l-5 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
        flag: '<path d="M6 21V4h11l-2 4 2 4H6"/>',
        share: '<circle cx="18" cy="6" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="M8.3 10.8l7.4-3.6M8.3 13.2l7.4 3.6"/>'
    };

    function icon(name, size) {
        return '<svg viewBox="0 0 24 24" width="' + (size || 20) + '" height="' + (size || 20) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
    }

    function loadStore() {
        try {
            var raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
            return {
                posts: Array.isArray(raw.posts) ? raw.posts : [],
                taken: raw.taken || {},
                mine: Array.isArray(raw.mine) ? raw.mine : [],
                reports: Array.isArray(raw.reports) ? raw.reports : [],
                device: typeof raw.device === 'string' ? raw.device : ''
            };
        } catch (error) {
            return { posts: [], taken: {}, mine: [], reports: [], device: '' };
        }
    }

    function saveStore() {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(store));
            storageBroken = false;
        } catch (error) {
            storageBroken = true;
        }
    }

    function deviceKey() {
        if (!store.device) {
            store.device = 'd-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
            saveStore();
        }
        return store.device;
    }

    /* ---------- السيرفر ---------- */

    function api(path, options) {
        var settings = options || {};
        var headers = { apikey: CFG.anonKey, Authorization: 'Bearer ' + CFG.anonKey };
        var extra = settings.headers || {};
        Object.keys(extra).forEach(function (name) { headers[name] = extra[name]; });
        if (settings.body) headers['Content-Type'] = 'application/json';
        return fetch(API + path, {
            method: settings.method || 'GET',
            headers: headers,
            body: settings.body
        }).then(function (response) {
            if (!response.ok) {
                return response.text().then(function (text) {
                    throw new Error(response.status + ' ' + text.slice(0, 200));
                });
            }
            if (response.status === 204) return null;
            return response.text().then(function (text) { return text ? JSON.parse(text) : null; });
        });
    }

    var ROW_FIELDS = 'id,photo_path,neighborhood,lat,lng,exact_location,status,created_at,category';

    function ageText(iso) {
        var time = Date.parse(iso);
        if (!time) return 'الآن';
        var mins = Math.max(0, Math.round((Date.now() - time) / 60000));
        if (mins < 2) return 'الآن';
        if (mins < 60) return 'قبل ' + mins + ' دقيقة';
        var hours = Math.round(mins / 60);
        if (hours < 24) return 'قبل ' + hours + ' ساعة';
        var days = Math.round(hours / 24);
        if (days === 1) return 'امبارح';
        return 'قبل ' + days + ' يوم';
    }

    function mapRow(row, forceMine) {
        var item = {
            id: row.id,
            neighborhood: row.neighborhood,
            distanceKm: null,
            age: ageText(row.created_at),
            status: row.status === 'gone' ? 'given' : 'available',
            category: row.category || 'أخرى',
            photo: row.photo_path,
            mine: forceMine === true || store.mine.indexOf(row.id) >= 0,
            exact: !!row.exact_location,
            lat: row.lat,
            lng: row.lng
        };
        cache[row.id] = item;
        return item;
    }

    function refreshFeed() {
        api('/rest/v1/rpc/expire_old', { method: 'POST', body: '{}' }).catch(function () {});
        var since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
        return api('/rest/v1/items?select=' + ROW_FIELDS + '&status=eq.available&hidden=eq.false&created_at=gte.' + encodeURIComponent(since) + '&order=created_at.desc&limit=60')
            .then(function (rows) {
                feed = (rows || []).map(function (row) { return mapRow(row); });
                loadError = '';
            })
            .catch(function () {
                feed = feed || [];
                loadError = 'مقدرناش نجيب الحاجات دلوقتي. اتأكد من النت وجرّب تاني.';
            });
    }

    function refreshMine() {
        if (!store.mine.length) {
            mineList = [];
            return Promise.resolve();
        }
        var ids = store.mine.slice(-40).join(',');
        return api('/rest/v1/items?select=' + ROW_FIELDS + '&id=in.(' + ids + ')&order=created_at.desc')
            .then(function (rows) {
                mineList = (rows || []).map(function (row) { return mapRow(row, true); });
                loadError = '';
            })
            .catch(function () {
                mineList = mineList || [];
                loadError = 'مقدرناش نجيب إعلاناتك دلوقتي.';
            });
    }

    function loadCats() {
        if (cats !== null) return Promise.resolve();
        return api('/rest/v1/categories?select=name&order=created_at.asc')
            .then(function (rows) {
                var names = (rows || []).map(function (row) { return row.name; });
                cats = names.length ? names : DEFAULT_CATS.slice();
            })
            .catch(function () { cats = cats || DEFAULT_CATS.slice(); });
    }

    function addCat(name) {
        var clean = String(name || '').trim().slice(0, 24);
        if (clean.length < 2) return;
        if (cats && cats.indexOf(clean) < 0) cats.push(clean);
        draft.category = clean;
        render();
        api('/rest/v1/categories', {
            method: 'POST',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify([{ name: clean }])
        }).catch(function () {});
    }

    function fetchItem(id) {
        return api('/rest/v1/items?select=' + ROW_FIELDS + '&id=eq.' + encodeURIComponent(id))
            .then(function (rows) {
                if (rows && rows[0]) mapRow(rows[0]);
            })
            .catch(function () { loadError = 'مقدرناش نجيب الإعلان ده.'; });
    }

    /* ---------- البيانات ---------- */

    function localItems() {
        return store.posts.map(function (item) {
            return {
                id: item.id,
                neighborhood: item.neighborhood,
                distanceKm: null,
                age: item.age,
                status: store.taken[item.id] ? 'given' : (item.status || 'available'),
                category: item.category || 'أخرى',
                photo: item.photo,
                mine: !!item.mine,
                exact: !!item.exact,
                lat: item.lat,
                lng: item.lng
            };
        });
    }

    function allItems() {
        return REMOTE ? (feed || []) : localItems();
    }

    function findItem(id) {
        if (cache[id]) return cache[id];
        var all = allItems();
        for (var index = 0; index < all.length; index += 1) {
            if (all[index].id === id) return all[index];
        }
        return null;
    }

    function statusLabel(status) {
        return status === 'given' ? 'اتمنحت' : 'متاحة';
    }

    function metaText(item) {
        if (item.mine) return 'إعلانك إنت · ' + item.age;
        if (item.distanceKm === null || item.distanceKm === undefined) return item.age;
        return item.distanceKm + ' كم · ' + item.age;
    }

    function photosLabel(count) {
        if (count === 1) return 'صورة واحدة';
        if (count === 2) return 'صورتين';
        if (count >= 3 && count <= 10) return count + ' صور';
        return count + ' صورة';
    }

    function itemsLabel(count) {
        if (count === 0) return 'مفيش حاجات';
        if (count === 1) return 'حاجة واحدة';
        if (count === 2) return 'حاجتين';
        if (count >= 3 && count <= 10) return count + ' حاجات';
        return count + ' حاجة';
    }

    function mapsUrl(item) {
        if (typeof item.lat === 'number' && typeof item.lng === 'number') {
            return 'https://www.google.com/maps?q=' + item.lat + ',' + item.lng;
        }
        return 'https://www.google.com/maps?q=' + encodeURIComponent((item.neighborhood || 'الرياض') + '، الرياض');
    }

    function header(title, fact, intro) {
        return '<header class="head">' +
            '<h1 class="title">' + title + '</h1>' +
            (fact ? '<p class="fact">' + fact + '</p>' : '') +
            (intro ? '<p class="intro">' + intro + '</p>' : '') +
            '</header>';
    }

    function group(label, heading, body) {
        return '<section class="group">' +
            (label ? '<p class="group-label">' + label + '</p>' : '') +
            (heading ? '<h2 class="group-head">' + heading + '</h2>' : '') +
            body +
            '</section>';
    }

    function skeleton() {
        return header('القريب منك', '', 'بنجيب الحاجات اللي حواليك…') +
            '<div class="feed" style="margin-top:18px">' +
            '<div class="skeleton"><div class="sk-photo"></div><div class="sk-line"></div><div class="sk-line short"></div></div>' +
            '<div class="skeleton"><div class="sk-photo"></div><div class="sk-line"></div><div class="sk-line short"></div></div>' +
            '</div>';
    }

    function emptyState() {
        return '<div class="empty">' +
            '<div class="empty-icon">' + icon('box', 28) + '</div>' +
            '<h2>مفيش حاجات لسه</h2>' +
            '<p>أول حاجة تنشرها هتظهر هنا لكل اللي حواليك. صورة ومكان، وخلاص.</p>' +
            '<a class="btn" data-variant="primary" href="#/post">' + icon('camera', 18) + 'انشر أول حاجة</a>' +
            '</div>';
    }

    function card(item) {
        var photo = item.photo
            ? '<img src="' + item.photo + '" alt="حاجة سايبها حد في ' + item.neighborhood + '" loading="lazy">'
            : '<div class="figure-empty">' + icon('box', 40) + '</div>';
        return '<a class="card" href="#/item/' + encodeURIComponent(item.id) + '">' +
            '<div class="card-photo">' + photo +
            '<span class="status is-' + item.status + '">' + statusLabel(item.status) + '</span>' +
            '</div>' +
            '<div class="card-body">' +
            '<div class="card-place">' + item.neighborhood + '</div>' +
            '<div class="card-meta">' + (item.category || 'أخرى') + ' · ' + metaText(item) + '</div>' +
            '</div></a>';
    }

    function viewFeed() {
        var everything = allItems();
        var present = [];
        everything.forEach(function (item) {
            if (item.category && present.indexOf(item.category) < 0) present.push(item.category);
        });
        var all = filterCat ? everything.filter(function (item) { return item.category === filterCat; }) : everything;
        var open = all.filter(function (item) { return item.status === 'available'; }).length;
        var filters = '';
        if (present.length > 1 || (present.length === 1 && present[0] !== 'أخرى')) {
            var chips = ['الكل'].concat(present).map(function (name) {
                var value = name === 'الكل' ? null : name;
                var active = (value === null && !filterCat) || value === filterCat;
                return '<button type="button" class="chip chip-sm" data-filter="' + (value || '') + '" aria-pressed="' + (active ? 'true' : 'false') + '">' + name + '</button>';
            }).join('');
            filters = '<div class="chips filter-row" role="group" aria-label="تصفية بالنوع">' + chips + '</div>';
        }
        return header(
            'القريب منك',
            open ? itemsLabel(open) + ' متاحة في الرياض' : 'لسه مفيش حاجات متاحة',
            'صور ومكان، وخلاص. مفيش أسماء ولا حسابات. شوف حاجة قريبة منك وروح خدها، اللي يوصل الأول ياخدها.'
        ) +
            (loadError ? '<p class="error" role="alert">' + loadError + '</p>' : '') +
            filters +
            (all.length
                ? group(photosLabel(all.length), 'الأقرب ليك', '<div class="feed">' + all.map(card).join('') + '</div>') +
                  group('انشر إنت كمان', null,
                    '<p class="intro" style="margin-top:0">عندك حاجة مستغني عنها؟ صوّرها وهي واقفة في مكانها، وحدد الحي.</p>' +
                    '<div class="btn-row"><a class="btn btn-block" data-variant="secondary" href="#/post">' + icon('camera', 18) + 'انشر حاجة</a></div>')
                : '<section class="group">' + (filterCat
                    ? '<div class="empty"><div class="empty-icon">' + icon('box', 28) + '</div><h2>مفيش في ' + filterCat + ' دلوقتي</h2><p>جرّب نوع تاني، أو شوف الكل.</p><button type="button" class="btn" data-variant="secondary" data-filter="">شوف الكل</button></div>'
                    : emptyState()) + '</section>');
    }

    function viewPost() {
        var chips = NEIGHBORHOODS.map(function (hood) {
            return '<button type="button" class="chip" data-hood="' + hood + '" aria-pressed="' +
                (draft.neighborhood === hood ? 'true' : 'false') + '">' + hood + '</button>';
        }).join('');

        var photoBox = '<label class="photo-box" for="camera-input">' +
            '<input type="file" id="camera-input" accept="image/*" capture="environment" class="photo-input" aria-label="صوّر الحاجة بالكاميرا">' +
            (draft.photo
                ? '<img src="' + draft.photo + '" alt="صورة الحاجة اللي هتنشرها">' +
                  '<span class="photo-chip">دوس تصوّر صورة تانية</span>'
                : '<span class="photo-empty">' +
                  '<span class="photo-icon">' + icon('camera', 24) + '</span>' +
                  '<span class="photo-strong">صوّر الحاجة</span>' +
                  '<span class="photo-hint">دوس هنا وهتفتح الكاميرا على طول</span>' +
                  '</span>') +
            '</label>' +
            '<div class="photo-actions">' +
            '<label class="btn btn-block" data-variant="primary" for="camera-input">' +
            icon('camera', 18) + (draft.photo ? 'صورة تانية بالكاميرا' : 'صوّر الحاجة') +
            '</label>' +
            '<label class="btn btn-block" data-variant="secondary">' +
            '<input type="file" id="gallery-input" accept="image/*" class="file-cover" aria-label="اختار صورة من الموبايل">' +
            (draft.photo ? 'غيّرها من الصور' : 'من صور الموبايل') +
            '</label>' +
            '</div>';

        var catChips = (cats || DEFAULT_CATS).map(function (name) {
            return '<button type="button" class="chip chip-sm" data-cat="' + name + '" aria-pressed="' +
                (draft.category === name ? 'true' : 'false') + '">' + name + '</button>';
        }).join('');

        return header('انشر حاجة', 'صورة ومكان، وخلاص',
            'صوّر الحاجة وهي واقفة في مكانها، وحدد الحي. مفيش اسم ولا حساب، ومحدش هيعرف مين نشرها.') +
            group(null, 'الصورة',
                photoBox +
                '<p class="caption">صورة واحدة واضحة بتكفي.</p>') +
            group(null, 'النوع',
                '<div class="chips" role="group" aria-label="نوع الحاجة">' + catChips +
                '<button type="button" class="chip chip-sm chip-add" id="add-cat" aria-label="ضيف نوع جديد">+ نوع جديد</button>' +
                '</div>') +
            group(null, 'المكان',
                '<div class="loc">' +
                '<span class="loc-icon">' + icon('pin', 20) + '</span>' +
                '<span class="loc-text">' +
                (draft.locating
                    ? 'بندور على موقعك…'
                    : (draft.located
                        ? 'موقعك الحالي: <strong>' + (draft.neighborhood || 'الرياض') + '</strong>'
                        : (draft.manual ? 'اختار الحي من القايمة' : 'مفيش موقع لسه'))) +
                '</span>' +
                '<button type="button" class="btn btn-small" data-variant="ghost" id="locate">' +
                (draft.located ? 'حدّث' : 'استخدم موقعي') + '</button>' +
                '</div>' +
                (draft.located
                    ? '<label class="switch"><input type="checkbox" id="hide-exact"' + (draft.hideExact ? ' checked' : '') + '>' +
                      '<span>إظهار الحي بس من غير المكان بالظبط</span></label>'
                    : '') +
                (draft.locNote ? '<p class="caption">' + draft.locNote + '</p>' : '') +
                (draft.manual ? '<div class="chips" role="group" aria-label="الحي" style="margin-top:12px">' + chips + '</div>' : '') +
                (draft.located
                    ? '<p class="caption">الإعلان بيظهر بالحي. المكان بالظبط بيتفتح في الخرايط للي يحب يروح.</p>'
                    : '<p class="caption">' + (draft.manual ? 'اختار الحي اللي الحاجة واقفة فيه.' : 'بناخد مكانك من الموبايل تلقائي.') + '</p>')) +
            group('النشر', null,
                '<div class="note" style="margin-bottom:14px"><p class="note-title">قبل ما تنشر</p>' +
                '<p>صوّر الحاجة من بره البيت. متحطش في الصورة أوراق فيها اسمك أو عنوانك، ولا صور فيها حد من أهلك.</p></div>' +
                (draft.error ? '<p class="error" role="alert">' + draft.error + '</p>' : '') +
                '<button type="button" class="btn btn-block" data-variant="primary" id="publish"' +
                (busy ? ' disabled aria-busy="true"' : '') + '>' + (busy ? 'بننشر…' : 'انشر الحاجة') + '</button>' +
                '<p class="caption">الإعلان بيظهر على طول، وأي حد يقدر يشوفه.</p>');
    }

    function viewItem(id) {
        var item = findItem(id);
        if (!item) {
            return header('الحاجة مش موجودة', 'يمكن اتمنحت أو اتشالت', 'الإعلان ده مش متاح دلوقتي.') +
                '<div class="btn-row"><a class="btn btn-block" data-variant="secondary" href="#/">شوف الحاجات القريبة</a></div>';
        }

        var photo = item.photo
            ? '<figure class="figure"><a href="' + item.photo + '" target="_blank" rel="noreferrer" aria-label="افتح الصورة بحجمها"><img src="' + item.photo + '" alt="حاجة سايبها حد في ' + item.neighborhood + '"></a></figure>'
            : '<figure class="figure"><div class="figure-empty">' + icon('box', 44) + '</div></figure>';

        var facts = '<dl class="facts">' +
            '<div class="fact-row"><dt>الحالة</dt><dd>' + statusLabel(item.status) + '</dd></div>' +
            '<div class="fact-row"><dt>النوع</dt><dd>' + (item.category || 'أخرى') + '</dd></div>' +
            '<div class="fact-row"><dt>المكان</dt><dd>' + (item.neighborhood || 'الرياض') + '</dd></div>' +
            ((item.mine || item.distanceKm === null || item.distanceKm === undefined) ? '' :
                '<div class="fact-row"><dt>المسافة</dt><dd>' + item.distanceKm + ' كم</dd></div>') +
            '<div class="fact-row"><dt>نزلت</dt><dd>' + item.age + '</dd></div>' +
            '<div class="fact-row"><dt>دقة المكان</dt><dd>' + (item.exact ? 'المكان بالظبط' : 'الحي بس') + '</dd></div>' +
            '</dl>';

        var actions;
        if (item.status === 'given') {
            actions = group('خلاص', null,
                '<div class="note"><p class="note-title">الحاجة اتمنحت</p><p>الإعلان ده مقفول. شوف الصور التانية القريبة منك.</p></div>' +
                '<div class="btn-row"><a class="btn btn-block" data-variant="secondary" href="#/">شوف حاجات تانية</a></div>');
        } else if (item.mine) {
            actions = group(null, 'إعلانك',
                '<div class="btn-row">' +
                '<a class="btn btn-block" data-variant="secondary" href="' + mapsUrl(item) + '" target="_blank" rel="noreferrer">' + icon('map', 18) + 'لوكيشن</a>' +
                '<button type="button" class="btn btn-block" data-variant="primary" data-given="' + item.id + '">' + icon('check', 18) + 'حد خدها، علّمها اتمنحت</button>' +
                '<button type="button" class="btn btn-block" data-variant="ghost" data-remove="' + item.id + '">' + icon('trash', 18) + 'شيل الإعلان</button>' +
                '</div><p class="caption">لما تعلّمها اتمنحت، بتقفل الإعلان ومش بتظهر تاني في القايمة.</p>');
        } else {
            var reported = store.reports.indexOf(item.id) >= 0;
            actions = group(null, 'روح خدها',
                '<p class="intro" style="margin-top:0">مفيش حجز ولا كلام مع حد. افتح المكان في الخرايط وروح، واللي يوصل الأول ياخدها.</p>' +
                '<div class="btn-row"><a class="btn btn-block" data-variant="primary" href="' + mapsUrl(item) + '" target="_blank" rel="noreferrer">' + icon('map', 18) + 'لوكيشن</a></div>' +
                '<p class="caption">' + (item.exact
                    ? 'الزرار بيفتح المكان بالظبط على جوجل مابس.'
                    : 'الزرار بيفتح منطقة الحي على جوجل مابس، من غير العنوان بالظبط.') + '</p>' +
                '<div class="btn-row"><button type="button" class="btn btn-block" data-variant="secondary" data-share="' + item.id + '">' + icon('share', 18) + 'شاركها مع حد</button>' +
                '<button type="button" class="btn btn-block" data-variant="ghost" data-report="' + item.id + '"' + (reported ? ' disabled' : '') + '>' + icon('flag', 18) + (reported ? 'اتبلّغ عنه' : 'بلّغ عن الإعلان') + '</button></div>') +
                group('خد بالك', null,
                    '<div class="note"><p class="note-title">قبل ما تروح</p>' +
                    '<p>روح في النهار وخد حد معاك، ومتخشش بيت حد. الحاجة سايبها صاحبها بره البيت.</p>' +
                    '<p style="margin-top:6px">لو الإعلان باين إنه مش حقيقي أو فيه حاجة غلط، بلّغ عنه.</p></div>');
        }

        return header('حاجة في ' + item.neighborhood, metaText(item),
                item.mine ? 'ده إعلانك إنت. لما حد ياخد الحاجة علّمها إنها اتمنحت.' : '') +
            (actionError ? '<p class="error" role="alert">' + actionError + '</p>' : '') +
            (actionNote ? '<p class="note">' + actionNote + '</p>' : '') +
            group(null, null, photo) +
            group(null, 'المكان', facts) +
            actions;
    }

    function viewMine() {
        var mine = REMOTE ? (mineList || []) : allItems().filter(function (item) { return item.mine; });
        var open = mine.filter(function (item) { return item.status === 'available'; }).length;
        var body;
        if (!mine.length) {
            body = '<div class="empty">' +
                '<div class="empty-icon">' + icon('camera', 28) + '</div>' +
                '<h2>لسه منشرتش حاجة</h2>' +
                '<p>أول صورة تنشرها هتظهر هنا، وتظهر لكل اللي قريب منك.</p>' +
                '<a class="btn" data-variant="primary" href="#/post">انشر أول حاجة</a>' +
                '</div>';
        } else {
            body = '<div class="mine-list">' + mine.map(function (item) {
                return '<div class="mine-item">' + card(item) +
                    '<div class="mine-actions">' +
                    (item.status === 'available'
                        ? '<button type="button" class="btn" data-variant="secondary" data-given="' + item.id + '">' + icon('check', 16) + 'اتمنحت</button>'
                        : '') +
                    '<button type="button" class="btn" data-variant="ghost" data-remove="' + item.id + '">' + icon('trash', 16) + 'شيل</button>' +
                    '</div></div>';
            }).join('') + '</div>';
        }
        return header('إعلاناتي',
                mine.length ? photosLabel(mine.length) + ' · ' + itemsLabel(open) + ' لسه متاحة' : 'لسه منشرتش حاجة',
                (REMOTE
                    ? 'الإعلانات اللي نشرتها من الجهاز ده. مفيش حساب، فالقايمة دي محفوظة في المتصفح ده بس.'
                    : 'اللي نشرته من الجهاز ده. مفيش حساب، فالقايمة دي محفوظة هنا بس.') +
                (storageBroken ? ' المتصفح رفض يحفظ آخر إعلان، فممكن يضيع لو قفلت الصفحة.' : '')) +
            (loadError ? '<p class="error" role="alert">' + loadError + '</p>' : '') +
            group(mine.length ? photosLabel(mine.length) : null, mine.length ? 'اللي نزلته' : null, body);
    }

    function viewFeedback() {
        var body;
        if (fb.state === 'sent') {
            body = '<div class="empty">' +
                '<div class="empty-icon">' + icon('check', 28) + '</div>' +
                '<h2>وصلت</h2>' +
                '<p>شكراً، كلمتك وصلت. بنقراها كلها.</p>' +
                '<a class="btn" data-variant="secondary" href="#/">ارجع للحاجات</a>' +
                '</div>';
        } else {
            body = '<div class="field-wrap">' +
                '<textarea id="fb-text" class="field" rows="5" maxlength="2000" placeholder="اكتب اقتراحك أو شكوتك…">' + fb.text + '</textarea>' +
                '<p class="caption">مفيش أسماء ولا حسابات. بنشوف الكلام بس، ومعاه الصفحة اللي كنت فيها ووقت الإرسال.</p>' +
                (fb.error ? '<p class="error" role="alert">' + fb.error + '</p>' : '') +
                '<button type="button" class="btn btn-block" data-variant="primary" id="fb-send"' +
                (fb.state === 'sending' ? ' disabled' : '') + '>' + (fb.state === 'sending' ? 'بنبعت…' : 'ابعت') + '</button>' +
                '</div>';
        }
        return header('اقتراح أو شكوى', 'كلمة منك بتفرق', 'حاجة مش شغالة؟ حاجة ناقصة؟ اكتبها هنا.') + group(null, null, body);
    }

    function sendFeedback() {
        var text = String(fb.text || '').trim();
        if (text.length < 2) {
            fb.error = 'اكتب كلمتك الأول.';
            render();
            return;
        }
        fb.state = 'sending';
        fb.error = '';
        render();
        api('/rest/v1/feedback', {
            method: 'POST',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify([{
                message: text.slice(0, 2000),
                page: lastPage || '#/',
                device_key: deviceKey()
            }])
        }).then(function () {
            fb = { text: '', state: 'sent', error: '' };
            render();
        }).catch(function () {
            fb.state = 'idle';
            fb.error = 'مقدرناش نبعت دلوقتي. اتأكد من النت وجرّب تاني.';
            render();
        });
    }

    function render() {
        var hash = (location.hash || '#/').replace(/^#/, '');
        if (hash !== '/feedback') lastPage = hash;
        var tab = '/';
        if (hash.indexOf('/post') === 0) tab = '/post';
        else if (hash.indexOf('/mine') === 0) tab = '/mine';

        document.querySelectorAll('.tab').forEach(function (link) {
            if (link.getAttribute('data-tab') === tab) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });

        if (hash.indexOf('/item/') === 0) {
            var id = decodeURIComponent(hash.slice('/item/'.length));
            if (REMOTE && !findItem(id) && !asked[id]) {
                asked[id] = true;
                app.innerHTML = skeleton();
                fetchItem(id).then(render);
                return;
            }
            app.innerHTML = viewItem(id);
        } else if (hash === '/post') {
            if (cats === null) {
                app.innerHTML = viewPost();
                loadCats().then(render);
            } else {
                app.innerHTML = viewPost();
            }
            bindPost();
        } else if (hash === '/feedback') {
            app.innerHTML = viewFeedback();
            var box = document.getElementById('fb-text');
            if (box) {
                box.addEventListener('input', function () { fb.text = box.value; });
            }
            var send = document.getElementById('fb-send');
            if (send) send.addEventListener('click', sendFeedback);
        } else if (hash === '/mine') {
            if (REMOTE && mineList === null) {
                app.innerHTML = skeleton();
                refreshMine().then(render);
                return;
            }
            app.innerHTML = viewMine();
        } else {
            if (REMOTE && feed === null) {
                app.innerHTML = skeleton();
                refreshFeed().then(render);
                return;
            }
            app.innerHTML = viewFeed();
        }
        bindCommon();
        var key = hash.indexOf('/item/') === 0 ? '/item' : hash;
        if (key !== lastRoute) {
            lastRoute = key;
            window.scrollTo(0, 0);
        }
    }

    function markGone(id) {
        actionError = '';
        if (!REMOTE) {
            store.taken[id] = true;
            saveStore();
            render();
            return;
        }
        api('/rest/v1/items?id=eq.' + encodeURIComponent(id), {
            method: 'PATCH',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({ status: 'gone' })
        }).then(function () {
            if (cache[id]) cache[id].status = 'given';
            feed = null;
            mineList = null;
            render();
        }).catch(function () {
            actionError = 'مقدرناش نعلّمها اتمنحت. جرّب تاني.';
            render();
        });
    }

    function removeItem(id) {
        actionError = '';
        var drop = function () {
            store.mine = store.mine.filter(function (value) { return value !== id; });
            store.posts = store.posts.filter(function (post) { return post.id !== id; });
            saveStore();
            delete cache[id];
            feed = null;
            mineList = null;
            if (location.hash.indexOf('/item/') === 0) location.hash = '#/mine';
            else render();
        };
        if (!REMOTE) { drop(); return; }
        api('/rest/v1/items?id=eq.' + encodeURIComponent(id), {
            method: 'PATCH',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify({ status: 'gone' })
        }).then(drop).catch(function () {
            actionError = 'مقدرناش نشيل الإعلان. جرّب تاني.';
            render();
        });
    }

    function reportItem(id) {
        if (store.reports.indexOf(id) >= 0) return;
        actionError = '';
        api('/rest/v1/reports', {
            method: 'POST',
            headers: { Prefer: 'return=minimal' },
            body: JSON.stringify([{ item_id: id, device_key: deviceKey() }])
        }).then(function () {
            store.reports.push(id);
            saveStore();
            actionNote = 'شكراً، البلاغ وصل. لو الإعلان اتبلّغ عنه كتير بيتشال من القايمة لوحده.';
            render();
        }).catch(function () {
            store.reports.push(id);
            saveStore();
            actionNote = 'البلاغ اتسجل على الجهاز.';
            render();
        });
    }

    function shareItem(item) {
        var url = location.origin + location.pathname + '#/item/' + encodeURIComponent(item.id);
        var text = 'حاجة سايبها حد في ' + item.neighborhood + ' — ' + url;
        actionError = '';
        if (navigator.share) {
            navigator.share({ title: 'لقطة', text: text }).catch(function () {});
            return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(function () {
                actionNote = 'الرابط اتنسخ. ابعته لأي حد.';
                render();
            }).catch(function () {
                actionNote = url;
                render();
            });
            return;
        }
        actionNote = url;
        render();
    }

    function bindCommon() {
        app.querySelectorAll('[data-given]').forEach(function (button) {
            button.addEventListener('click', function () {
                markGone(button.getAttribute('data-given'));
            });
        });
        app.querySelectorAll('[data-remove]').forEach(function (button) {
            button.addEventListener('click', function () {
                removeItem(button.getAttribute('data-remove'));
            });
        });
        app.querySelectorAll('[data-filter]').forEach(function (button) {
            button.addEventListener('click', function () {
                var value = button.getAttribute('data-filter');
                filterCat = value ? value : null;
                render();
            });
        });
        app.querySelectorAll('[data-report]').forEach(function (button) {
            button.addEventListener('click', function () {
                reportItem(button.getAttribute('data-report'));
            });
        });
        app.querySelectorAll('[data-share]').forEach(function (button) {
            button.addEventListener('click', function () {
                var item = findItem(button.getAttribute('data-share'));
                if (item) shareItem(item);
            });
        });
    }

    function publishLocal() {
        var id = 'p-' + Date.now().toString(36);
        store.posts.unshift({
            id: id,
            neighborhood: draft.neighborhood,
            distanceKm: null,
            age: 'الآن',
            status: 'available',
            photo: draft.photo,
            mine: true,
            exact: draft.exact && typeof draft.lat === 'number',
            lat: draft.lat,
            lng: draft.lng
        });
        saveStore();
        draft = { photo: '', neighborhood: '', exact: false, lat: null, lng: null, note: '', error: '' };
        location.hash = '#/item/' + id;
    }

    function publishRemote() {
        busy = true;
        draft.error = '';
        render();
        var key = deviceKey();
        var path = key + '/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) + '.jpg';
        var exact = !draft.hideExact && typeof draft.lat === 'number' && typeof draft.lng === 'number';
        var lat = typeof draft.lat === 'number' ? (exact ? draft.lat : Math.round(draft.lat * 100) / 100) : null;
        var lng = typeof draft.lng === 'number' ? (exact ? draft.lng : Math.round(draft.lng * 100) / 100) : null;
        var photoBytes = 0;
        fetch(draft.photo).then(function (response) {
            return response.blob();
        }).then(function (blob) {
            photoBytes = blob.size;
            return api('/rest/v1/rpc/make_room', { method: 'POST', body: JSON.stringify({ needed: blob.size }) })
                .then(function (room) {
                    if (room !== true) throw new Error('no_space');
                    return blob;
                });
        }).then(function (blob) {
            return fetch(API + '/storage/v1/object/photos/' + path, {
                method: 'POST',
                headers: {
                    apikey: CFG.anonKey,
                    Authorization: 'Bearer ' + CFG.anonKey,
                    'Content-Type': 'image/jpeg'
                },
                body: blob
            }).then(function (response) {
                if (!response.ok) throw new Error('upload ' + response.status);
                return API + '/storage/v1/object/public/photos/' + path;
            });
        }).then(function (publicUrl) {
            return api('/rest/v1/items', {
                method: 'POST',
                headers: { Prefer: 'return=representation' },
                body: JSON.stringify([{
                    photo_path: publicUrl,
                    neighborhood: draft.neighborhood,
                    lat: lat,
                    lng: lng,
                    category: draft.category || 'أخرى',
                    exact_location: exact,
                    photo_bytes: photoBytes,
                    device_key: key
                }])
            });
        }).then(function (rows) {
            var row = rows && rows[0];
            if (!row) throw new Error('no row');
            store.mine.push(row.id);
            saveStore();
            mapRow(row, true);
            feed = null;
            mineList = null;
            busy = false;
            draft = { photo: '', neighborhood: draft.neighborhood, exact: false, lat: draft.lat, lng: draft.lng,
                note: '', error: '', locating: false, located: draft.located, hideExact: draft.hideExact, manual: draft.manual, locNote: '',
                category: draft.category };
            location.hash = '#/item/' + row.id;
            render();
        }).catch(function (error) {
            busy = false;
            draft.error = (error && error.message === 'no_space')
                ? 'مساحة السيرفر امتلت ومقدرناش نفضي مكان دلوقتي. جرّب تاني بعد شوية.'
                : 'النشر ماقدرش يكمل. اتأكد من النت وجرّب تاني.';
            render();
        });
    }

    function bindPost() {
        app.querySelectorAll('[data-hood]').forEach(function (chip) {
            chip.addEventListener('click', function () {
                draft.neighborhood = chip.getAttribute('data-hood');
                draft.error = '';
                render();
            });
        });

        app.querySelectorAll('[data-cat]').forEach(function (chip) {
            chip.addEventListener('click', function () {
                draft.category = chip.getAttribute('data-cat');
                render();
            });
        });

        var addCatBtn = document.getElementById('add-cat');
        if (addCatBtn) addCatBtn.addEventListener('click', function () {
            var name = window.prompt('اسم النوع الجديد');
            if (name) addCat(name);
        });

        var locateBtn = document.getElementById('locate');
        if (locateBtn) locateBtn.addEventListener('click', function () {
            draft.located = false;
            draft.manual = false;
            locateMe();
        });

        var hideExact = document.getElementById('hide-exact');
        if (hideExact) hideExact.addEventListener('change', function () {
            draft.hideExact = hideExact.checked;
        });

        if (!draft.located && !draft.locating && !draft.manual) locateMe();

        var publish = document.getElementById('publish');
        if (publish) publish.addEventListener('click', function () {
            if (busy) return;
            if (!draft.photo) {
                draft.error = 'الصورة هي الإعلان. صوّر الحاجة الأول.';
                render();
                return;
            }
            if (!draft.located && !draft.neighborhood) {
                draft.error = 'محتاجين مكان الحاجة. اسمح للمتصفح بموقعك، أو اختار الحي.';
                render();
                return;
            }
            if (REMOTE) publishRemote();
            else publishLocal();
        });
    }

    app.addEventListener('change', function (event) {
        if (!event.target || (event.target.id !== 'camera-input' && event.target.id !== 'gallery-input')) return;
        var file = event.target.files && event.target.files[0];
        if (!file) return;
        compress(file, 900, 0.7).then(function (dataUrl) {
            draft.photo = dataUrl;
            draft.error = '';
            render();
        }).catch(function () {
            draft.error = 'مقدرناش نجهّز الصورة دي. جرّب صورة تانية من الكاميرا أو من الصور.';
            render();
        });
    });

    function compress(file, maxSide, quality) {
        return new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onload = function () {
                var original = String(reader.result || '');
                var image = new Image();
                image.onload = function () {
                    var scale = Math.min(1, maxSide / Math.max(image.width, image.height));
                    var canvas = document.createElement('canvas');
                    canvas.width = Math.max(1, Math.round(image.width * scale));
                    canvas.height = Math.max(1, Math.round(image.height * scale));
                    var context = canvas.getContext('2d');
                    if (!context) { reject(new Error('no canvas')); return; }
                    context.drawImage(image, 0, 0, canvas.width, canvas.height);
                    try { resolve(canvas.toDataURL('image/jpeg', quality)); }
                    catch (error) { reject(new Error('encode failed')); }
                };
                image.onerror = function () { reject(new Error('decode failed')); };
                image.src = original;
            };
            reader.onerror = function () { reject(new Error('read failed')); };
            reader.readAsDataURL(file);
        });
    }

    var closing = document.getElementById('closing');
    if (closing) {
        closing.textContent = REMOTE
            ? 'مفيش تسجيل ولا أسماء. اللي بتنشره بيظهر لكل الناس، واللي يوصل الأول ياخد الحاجة.'
            : 'نسخة أولى شغالة على المتصفح: مفيش تسجيل ولا أسماء، وكل حاجة بتنشرها بتتحفظ على الجهاز ده.';
    }

    window.addEventListener('hashchange', render);
    render();
}());
