/* هاتها — نسخة الويب الثابتة. مفيش تسجيل ولا أسماء ولا حجز: صورة ومكان، واللي يوصل الأول ياخدها. */
(function () {
    'use strict';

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
    var photoInput = document.getElementById('photo-input');
    var draft = { photo: '', neighborhood: '', exact: false, lat: null, lng: null, note: '', error: '' };
    var store = loadStore();
    var storageBroken = false;

    function loadStore() {
        try {
            var raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
            return { posts: Array.isArray(raw.posts) ? raw.posts : [], taken: raw.taken || {} };
        } catch (error) {
            return { posts: [], taken: {} };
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

    function items() {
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

    function statusLabel(status) {
        return status === 'given' ? 'اتمنحت' : 'متاحة';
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

    function findItem(id) {
        var all = items();
        for (var index = 0; index < all.length; index += 1) {
            if (all[index].id === id) return all[index];
        }
        return null;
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
            '<div class="card-meta">' + distanceText(item) + ' · ' + item.age + '</div>' +
            '</div></a>';
    }

    function viewFeed() {
        var all = items();
        var open = all.filter(function (item) { return item.status === 'available'; }).length;
        return header(
            'القريب منك',
            itemsLabel(open) + ' متاحة في الرياض',
            'صور ومكان، وخلاص. مفيش أسماء ولا حسابات. شوف حاجة قريبة منك وروح خدها، اللي يوصل الأول ياخدها.'
        ) +
            group(photosLabel(all.length), 'الأقرب ليك',
                '<div class="feed">' + all.map(card).join('') + '</div>') +
            group('انشر إنت كمان', null,
                '<p class="intro" style="margin-top:0">عندك حاجة مستغني عنها؟ صوّرها وهي واقفة في مكانها، وحدد الحي.</p>' +
                '<div class="btn-row" style="margin-top:14px"><a class="btn" data-variant="secondary" href="#/post">انشر حاجة</a></div>') +
            '<section class="group"><div class="note"><p class="note-title">دي نسخة تجريبية</p>' +
            '<p>الصور الستة دي أمثلة توضيحية، مش إعلانات حقيقية. المسافات محسوبة من العليا في الرياض كموقع تجريبي.</p></div></section>';
    }

    function viewPost() {
        var chips = NEIGHBORHOODS.map(function (hood) {
            return '<button type="button" class="chip" data-hood="' + hood.name + '" aria-pressed="' +
                (draft.neighborhood === hood.name ? 'true' : 'false') + '">' + hood.name + '</button>';
        }).join('');

        var photoBox = draft.photo
            ? '<img src="' + draft.photo + '" alt="صورة الحاجة اللي هتنشرها"><span class="photo-hint">دوس تغيّر الصورة</span>'
            : '<span class="photo-empty"><span class="photo-emoji" aria-hidden="true">📷</span>' +
              '<span class="photo-strong">صوّر الحاجة</span>' +
              '<span class="photo-hint">من الكاميرا أو من صور الموبايل</span></span>';

        return header('انشر حاجة', 'صورة ومكان، وخلاص',
            'صوّر الحاجة وهي واقفة في مكانها، وحدد الحي. مفيش اسم ولا حساب، ومحدش هيعرف مين نشرها.') +
            group(null, 'الصورة',
                '<button type="button" class="photo-box" id="pick-photo">' + photoBox + '</button>' +
                '<p class="caption">صورة واحدة واضحة بتكفي.</p>') +
            group(null, 'المكان',
                '<div class="chips" role="group" aria-label="الحي">' + chips + '</div>' +
                '<div class="btn-row" style="margin-top:14px"><button type="button" class="btn" data-variant="secondary" id="locate">حدد مكانها بالظبط</button></div>' +
                '<p class="caption">' + (draft.note || 'من غير تحديد دقيق، الإعلان بيظهر باسم الحي بس.') + '</p>') +
            group('النشر', null,
                (draft.error ? '<p class="error" role="alert">' + draft.error + '</p>' : '') +
                '<div class="btn-row"><button type="button" class="btn" data-variant="primary" id="publish">انشر الحاجة</button></div>' +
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
            (item.mine ? '' : '<div class="fact-row"><dt>المسافة</dt><dd>' + distanceText(item) + '</dd></div>') +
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

        return header('حاجة في ' + item.neighborhood, distanceText(item) + ' · ' + item.age,
                item.mine ? 'ده إعلانك إنت. لما حد ياخد الحاجة علّمها إنها اتمنحت.' : '') +
            group(null, 'الصورة', photo) +
            group(null, 'المكان', facts) +
            actions;
    }

    function viewMine() {
        var mine = items().filter(function (item) { return item.mine; });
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
                'اللي نشرته من الجهاز ده. مفيش حساب، فالقايمة دي محفوظة هنا بس.' +
                (storageBroken ? ' المتصفح رفض يحفظ آخر إعلان، فممكن يضيع لو قفلت الصفحة.' : '')) +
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
            app.innerHTML = viewItem(decodeURIComponent(hash.slice('/item/'.length)));
        } else if (hash === '/post') {
            app.innerHTML = viewPost();
            bindPost();
        } else if (hash === '/mine') {
            app.innerHTML = viewMine();
        } else {
            app.innerHTML = viewFeed();
        }
        bindCommon();
        window.scrollTo(0, 0);
    }

    function bindCommon() {
        app.querySelectorAll('[data-given]').forEach(function (button) {
            button.addEventListener('click', function () {
                store.taken[button.getAttribute('data-given')] = true;
                saveStore();
                render();
            });
        });
        app.querySelectorAll('[data-remove]').forEach(function (button) {
            button.addEventListener('click', function () {
                var id = button.getAttribute('data-remove');
                store.posts = store.posts.filter(function (post) { return post.id !== id; });
                saveStore();
                if (location.hash.indexOf('/item/') === 0) location.hash = '#/mine';
                else render();
            });
        });
    }

    function bindPost() {
        var pick = document.getElementById('pick-photo');
        if (pick) pick.addEventListener('click', function () { photoInput.click(); });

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
            photoInput.value = '';
            location.hash = '#/item/' + id;
        });
    }

    photoInput.addEventListener('change', function () {
        var file = photoInput.files && photoInput.files[0];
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

    window.addEventListener('hashchange', render);
    render();
}());
