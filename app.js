/* هاتها — نسخة الويب الثابتة. مفيش تسجيل ولا أسماء ولا حجز: صورة ومكان، واللي يوصل الأول ياخدها. */
(function () {
    'use strict';

    var CFG = window.HATHA_CONFIG || {};
    var REMOTE = !!(CFG.url && CFG.anonKey);
    var API = String(CFG.url || '').replace(/\/+$/, '');
    var STORE_KEY = 'hatha.v1';

    var NEIGHBORHOODS = [
        { name: 'العليا', km: 0.8 },
        { name: 'حطين', km: 1.6 },
        { name: 'الملقا', km: 2.3 },
        { name: 'النرجس', km: 4.1 },
        { name: 'الياسمين', km: 6.2 },
        { name: 'الشفا', km: 11.4 }
    ];

    var SEEDS = [
        { id: 'demo-sofa', neighborhood: 'العليا', distanceKm: 0.8, age: 'قبل 3 ساعات', status: 'available', photo: 'photos/sofa.jpg' },
        { id: 'demo-fridge', neighborhood: 'الملقا', distanceKm: 2.3, age: 'قبل 5 ساعات', status: 'available', photo: 'photos/fridge.jpg' },
        { id: 'demo-books', neighborhood: 'حطين', distanceKm: 1.6, age: 'امبارح', status: 'available', photo: 'photos/books.jpg' },
        { id: 'demo-washer', neighborhood: 'النرجس', distanceKm: 4.1, age: 'امبارح', status: 'available', photo: 'photos/washer.jpg' },
        { id: 'demo-desk', neighborhood: 'الياسمين', distanceKm: 6.2, age: 'قبل يومين', status: 'available', photo: 'photos/desk.jpg' },
        { id: 'demo-bike', neighborhood: 'الشفا', distanceKm: 11.4, age: 'قبل يومين', status: 'available', photo: 'photos/bike.jpg' }
    ];

    var app = document.getElementById('app');
    var draft = { photo: '', neighborhood: '', exact: false, lat: null, lng: null, note: '', error: '' };
    var store = loadStore();
    var storageBroken = false;

    var cache = {};
    var feed = null;
    var mineList = null;
    var loadError = '';
    var actionError = '';
    var busy = false;
    var asked = {};

    function loadStore() {
        try {
            var raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
            return {
                posts: Array.isArray(raw.posts) ? raw.posts : [],
                taken: raw.taken || {},
                mine: Array.isArray(raw.mine) ? raw.mine : [],
                device: typeof raw.device === 'string' ? raw.device : ''
            };
        } catch (error) {
            return { posts: [], taken: {}, mine: [], device: '' };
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

    var ROW_FIELDS = 'id,photo_path,neighborhood,lat,lng,exact_location,status,created_at';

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
        return api('/rest/v1/items?select=' + ROW_FIELDS + '&status=eq.available&order=created_at.desc&limit=60')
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
        var ids = store.mine.slice(-40).map(function (id) { return '"' + id + '"'; }).join(',');
        return api('/rest/v1/items?select=' + ROW_FIELDS + '&id=in.(' + encodeURIComponent(ids) + ')&order=created_at.desc')
            .then(function (rows) {
                mineList = (rows || []).map(function (row) { return mapRow(row, true); });
                loadError = '';
            })
            .catch(function () {
                mineList = mineList || [];
                loadError = 'مقدرناش نجيب إعلاناتك دلوقتي.';
            });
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
        return store.posts.concat(SEEDS).map(function (item) {
            return {
                id: item.id,
                neighborhood: item.neighborhood,
                distanceKm: item.distanceKm,
                age: item.age,
                status: store.taken[item.id] ? 'given' : (item.status || 'available'),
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

    function items() {
        return allItems();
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

    function distanceText(item) {
        if (item.mine) return 'إعلانك إنت';
        if (item.distanceKm === null || item.distanceKm === undefined) return 'المسافة مش معروفة';
        return item.distanceKm + ' كم';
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
        if (item.exact && typeof item.lat === 'number' && typeof item.lng === 'number') {
            return 'https://www.google.com/maps/search/?api=1&query=' + item.lat + ',' + item.lng;
        }
        return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(item.neighborhood + '، الرياض');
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

    function loadingView() {
        return header('لحظة…', '', 'بنجيب الحاجات اللي حواليك.') +
            (loadError ? '<p class="error" role="alert">' + loadError + '</p>' : '');
    }

    function card(item) {
        var photo = item.photo
            ? '<img src="' + item.photo + '" alt="حاجة سايبها حد في ' + item.neighborhood + '" loading="lazy">'
            : '<span class="card-emoji" aria-hidden="true">📦</span>';
        return '<a class="card" href="#/item/' + encodeURIComponent(item.id) + '">' +
            '<div class="card-photo">' + photo +
            '<span class="status is-' + item.status + '">' + statusLabel(item.status) + '</span>' +
            '</div>' +
            '<div class="card-body">' +
            '<div class="card-place">' + item.neighborhood + '</div>' +
            '<div class="card-meta">' + metaText(item) + '</div>' +
            '</div></a>';
    }

    function viewFeed() {
        var real = allItems();
        var all = real.length ? real : (REMOTE ? SEEDS : real);
        var open = all.filter(function (item) { return item.status === 'available'; }).length;
        var empty = REMOTE && !real.length;
        return header(
            'القريب منك',
            itemsLabel(open) + ' متاحة في الرياض',
            'صور ومكان، وخلاص. مفيش أسماء ولا حسابات. شوف حاجة قريبة منك وروح خدها، اللي يوصل الأول ياخدها.'
        ) +
            (loadError ? '<p class="error" role="alert">' + loadError + '</p>' : '') +
            group(photosLabel(all.length), 'الأقرب ليك',
                '<div class="feed">' + all.map(card).join('') + '</div>') +
            group('انشر إنت كمان', null,
                '<p class="intro" style="margin-top:0">عندك حاجة مستغني عنها؟ صوّرها وهي واقفة في مكانها، وحدد الحي.</p>' +
                '<div class="btn-row" style="margin-top:14px"><a class="btn" data-variant="secondary" href="#/post">انشر حاجة</a></div>') +
            (empty
                ? '<section class="group"><div class="note"><p class="note-title">مفيش حاجات حقيقية لسه</p>' +
                  '<p>الصور اللي فوق أمثلة توضيحية. أول ما حد ينشر حاجة، بتظهر هنا للناس كلها.</p></div></section>'
                : '');
    }

    function viewPost() {
        var chips = NEIGHBORHOODS.map(function (hood) {
            return '<button type="button" class="chip" data-hood="' + hood.name + '" aria-pressed="' +
                (draft.neighborhood === hood.name ? 'true' : 'false') + '">' + hood.name + '</button>';
        }).join('');

        var photoBox = '<input type="file" id="photo-input" accept="image/*" class="photo-input" aria-label="صورة الحاجة">' +
            (draft.photo
                ? '<img src="' + draft.photo + '" alt="صورة الحاجة اللي هتنشرها"><span class="photo-hint">دوس تغيّر الصورة</span>'
                : '<span class="photo-empty"><span class="photo-emoji" aria-hidden="true">📷</span>' +
                  '<span class="photo-strong">صوّر الحاجة</span>' +
                  '<span class="photo-hint">من الكاميرا أو من صور الموبايل</span></span>');

        return header('انشر حاجة', 'صورة ومكان، وخلاص',
            'صوّر الحاجة وهي واقفة في مكانها، وحدد الحي. مفيش اسم ولا حساب، ومحدش هيعرف مين نشرها.') +
            group(null, 'الصورة',
                '<label class="photo-box" id="pick-photo">' + photoBox + '</label>' +
                '<p class="caption">صورة واحدة واضحة بتكفي.</p>') +
            group(null, 'المكان',
                '<div class="chips" role="group" aria-label="الحي">' + chips + '</div>' +
                '<div class="btn-row" style="margin-top:14px"><button type="button" class="btn" data-variant="secondary" id="locate">حدد مكانها بالظبط</button></div>' +
                '<p class="caption">' + (draft.note || 'من غير تحديد دقيق، الإعلان بيظهر باسم الحي بس.') + '</p>') +
            group('النشر', null,
                (draft.error ? '<p class="error" role="alert">' + draft.error + '</p>' : '') +
                '<div class="btn-row"><button type="button" class="btn" data-variant="primary" id="publish"' +
                (busy ? ' disabled aria-busy="true"' : '') + '>' + (busy ? 'بننشر…' : 'انشر الحاجة') + '</button></div>' +
                '<p class="caption">الإعلان بيظهر على طول، وأي حد يقدر يشوفه.</p>');
    }

    function viewItem(id) {
        var item = findItem(id);
        if (!item) {
            return header('الحاجة مش موجودة', 'يمكن اتمنحت أو اتشالت', 'الإعلان ده مش متاح دلوقتي.') +
                group(null, null, '<div class="btn-row"><a class="btn" data-variant="secondary" href="#/">شوف الحاجات القريبة</a></div>');
        }

        var photo = item.photo
            ? '<figure class="figure"><img src="' + item.photo + '" alt="حاجة سايبها حد في ' + item.neighborhood + '"></figure>'
            : '<figure class="figure"><div class="figure-empty" aria-hidden="true">📦</div></figure>';

        var facts = '<dl class="facts">' +
            '<div class="fact-row"><dt>الحالة</dt><dd>' + statusLabel(item.status) + '</dd></div>' +
            '<div class="fact-row"><dt>الحي</dt><dd>' + item.neighborhood + '</dd></div>' +
            ((item.mine || item.distanceKm === null || item.distanceKm === undefined) ? '' : '<div class="fact-row"><dt>المسافة</dt><dd>' + distanceText(item) + '</dd></div>') +
            '<div class="fact-row"><dt>نزلت</dt><dd>' + item.age + '</dd></div>' +
            '<div class="fact-row"><dt>دقة المكان</dt><dd>' + (item.exact ? 'المكان بالظبط' : 'الحي بس') + '</dd></div>' +
            '</dl>';

        var actions;
        if (item.status === 'given') {
            actions = group('خلاص', null,
                '<div class="note"><p class="note-title">الحاجة اتمنحت</p><p>الإعلان ده مقفول. شوف الصور التانية القريبة منك.</p></div>' +
                '<div class="btn-row" style="margin-top:14px"><a class="btn" data-variant="secondary" href="#/">شوف حاجات تانية</a></div>');
        } else if (item.mine) {
            actions = group(null, 'إعلانك',
                '<div class="btn-row">' +
                '<button type="button" class="btn" data-variant="primary" data-given="' + item.id + '">حد خدها، علّمها اتمنحت</button>' +
                '<button type="button" class="btn" data-variant="ghost" data-remove="' + item.id + '">شيل الإعلان</button>' +
                '</div><p class="caption">لما تعلّمها اتمنحت، بتقفل الإعلان ومش بتظهر تاني في القايمة.</p>');
        } else {
            actions = group(null, 'روح خدها',
                '<p class="intro" style="margin-top:0">مفيش حجز ولا كلام مع حد. افتح المكان في الخرايط وروح، واللي يوصل الأول ياخدها.</p>' +
                '<div class="btn-row" style="margin-top:14px"><a class="btn" data-variant="primary" href="' + mapsUrl(item) + '" target="_blank" rel="noreferrer">افتح المكان في الخرايط</a></div>' +
                '<p class="caption">الرابط بيفتح جوجل مابس على ' + (item.exact ? 'مكان الحاجة' : 'حي ' + item.neighborhood) + '.</p>');
        }

        return header('حاجة في ' + item.neighborhood, metaText(item),
                item.mine ? 'ده إعلانك إنت. لما حد ياخد الحاجة علّمها إنها اتمنحت.' : '') +
            (actionError ? '<p class="error" role="alert">' + actionError + '</p>' : '') +
            group(null, 'الصورة', photo) +
            group(null, 'المكان', facts) +
            actions;
    }

    function viewMine() {
        var mine = REMOTE ? (mineList || []) : allItems().filter(function (item) { return item.mine; });
        var open = mine.filter(function (item) { return item.status === 'available'; }).length;
        var body;
        if (!mine.length) {
            body = '<p class="intro" style="margin-top:0">لسه معندكش إعلانات. أول صورة تنشرها هتظهر هنا، وتظهر لكل اللي قريب منك.</p>' +
                '<div class="btn-row" style="margin-top:14px"><a class="btn" data-variant="secondary" href="#/post">انشر أول حاجة</a></div>';
        } else {
            body = '<div class="mine-list">' + mine.map(function (item) {
                return '<div class="mine-item">' + card(item) +
                    '<div class="mine-actions">' +
                    (item.status === 'available'
                        ? '<button type="button" class="btn" data-variant="secondary" data-given="' + item.id + '">اتمنحت</button>'
                        : '') +
                    '<button type="button" class="btn" data-variant="ghost" data-remove="' + item.id + '">شيل</button>' +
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
            group(mine.length ? photosLabel(mine.length) : 'من غير صور', 'اللي نزلته', body);
    }

    function render() {
        var hash = (location.hash || '#/').replace(/^#/, '');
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
                app.innerHTML = loadingView();
                fetchItem(id).then(render);
                return;
            }
            app.innerHTML = viewItem(id);
        } else if (hash === '/post') {
            app.innerHTML = viewPost();
            bindPost();
        } else if (hash === '/mine') {
            if (REMOTE && mineList === null) {
                app.innerHTML = loadingView();
                refreshMine().then(render);
                return;
            }
            app.innerHTML = viewMine();
        } else {
            if (REMOTE && feed === null) {
                app.innerHTML = loadingView();
                refreshFeed().then(render);
                return;
            }
            app.innerHTML = viewFeed();
        }
        bindCommon();
        window.scrollTo(0, 0);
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
        var exact = draft.exact && typeof draft.lat === 'number' && typeof draft.lng === 'number';
        fetch(draft.photo).then(function (response) {
            return response.blob();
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
                    lat: exact ? draft.lat : null,
                    lng: exact ? draft.lng : null,
                    exact_location: exact,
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
            draft = { photo: '', neighborhood: '', exact: false, lat: null, lng: null, note: '', error: '' };
            location.hash = '#/item/' + row.id;
            render();
        }).catch(function () {
            busy = false;
            draft.error = 'النشر ماقدرش يكمل. اتأكد من النت وجرّب تاني.';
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

        var locate = document.getElementById('locate');
        if (locate) locate.addEventListener('click', function () {
            if (!navigator.geolocation) {
                draft.note = 'المتصفح ده مش بيدعم تحديد الموقع. اختار الحي وهنشتغل بيه.';
                render();
                return;
            }
            draft.note = 'بندور على موقعك…';
            render();
            navigator.geolocation.getCurrentPosition(function (position) {
                draft.exact = true;
                draft.lat = position.coords.latitude;
                draft.lng = position.coords.longitude;
                draft.note = 'حددنا موقعك. رابط الخرايط هيوصل للمكان بالظبط.';
                render();
            }, function () {
                draft.note = 'المتصفح رفض تحديد الموقع. اختار الحي، والإعلان هيظهر بالحي بس.';
                render();
            }, { timeout: 8000 });
        });

        var publish = document.getElementById('publish');
        if (publish) publish.addEventListener('click', function () {
            if (busy) return;
            if (!draft.photo) {
                draft.error = 'الصورة هي الإعلان. صوّر الحاجة الأول.';
                render();
                return;
            }
            if (!draft.neighborhood) {
                draft.error = 'حدد الحي اللي الحاجة واقفة فيه.';
                render();
                return;
            }
            if (REMOTE) publishRemote();
            else publishLocal();
        });
    }

    app.addEventListener('change', function (event) {
        if (!event.target || event.target.id !== 'photo-input') return;
        var file = event.target.files && event.target.files[0];
        if (!file) return;
        compress(file, 900, 0.7).then(function (dataUrl) {
            draft.photo = dataUrl;
            draft.error = '';
            render();
        }).catch(function () {
            draft.error = 'مقدرناش نقرا الصورة دي. جرّب صورة تانية.';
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
                    if (!context) { resolve(original); return; }
                    context.drawImage(image, 0, 0, canvas.width, canvas.height);
                    try { resolve(canvas.toDataURL('image/jpeg', quality)); }
                    catch (error) { resolve(original); }
                };
                image.onerror = function () { resolve(original); };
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
