// Gallery: reads photos.json, shows a justified grid of thumbnails (photos/thumbs/),
// and opens a full-screen viewer (arrows, swipe, keyboard, camera-info button).
// Photos whose files are missing are skipped, so the site never shows broken images.
(function () {
  var grid = document.getElementById('grid');
  var empty = document.getElementById('empty');
  var box = document.getElementById('lightbox');
  var main = document.getElementById('main');
  var title = document.getElementById('title');
  var count = document.getElementById('count');
  var prev = document.getElementById('prev');
  var next = document.getElementById('next');
  var closeBtn = document.getElementById('close');
  var infoBtn = document.getElementById('info-btn');
  var info = document.getElementById('info');
  var filtersEl = document.getElementById('filters');
  var items = [];   // every photo that loaded
  var view = [];    // the photos currently shown (after filtering)
  var TAG_ORDER = ['Street', 'Landscape', 'Architecture'];
  var cur = 0;
  var opener = null;
  var baseUrl = null;   // the grid's address, restored when the viewer closes

  // Each photo's own page is /<slug> (made by tools/build_pages.py; must match slug_of there).
  function slugOf(p) {
    return (p.slug || p.file.replace(/\.[^.]+$/, '')).toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function setUrl(path, push) {
    try { history[push ? 'pushState' : 'replaceState']({ lb: true }, '', path); } catch (e) {}
  }

  // Find a loadable image for each entry: its thumbnail, else the full photo.
  function probe(p) {
    function load(src) {
      return new Promise(function (resolve) {
        var im = new Image();
        im.onload = function () { resolve({ src: src, w: im.naturalWidth, h: im.naturalHeight }); };
        im.onerror = function () { resolve(null); };
        im.src = src;
      });
    }
    return load('photos/thumbs/' + p.file).then(function (r) {
      return r || load('photos/' + p.file);
    }).then(function (r) {
      if (!r) return null;
      p.thumb = r.src;
      p.ar = (r.w / r.h).toFixed(4);
      return p;
    });
  }

  // ----- camera details -----
  function setInfo(open) {
    infoBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    info.hidden = !open;
  }

  function renderInfo(p) {
    info.textContent = '';
    var keys = p.info ? Object.keys(p.info) : [];
    keys.forEach(function (k) {
      var dt = document.createElement('dt');
      var dd = document.createElement('dd');
      dt.textContent = k;
      dd.textContent = p.info[k];
      info.appendChild(dt);
      info.appendChild(dd);
    });
    infoBtn.hidden = !keys.length;
    if (!keys.length) setInfo(false);
  }

  // ----- full-screen viewer -----
  function show(i) {
    cur = (i + view.length) % view.length;
    var p = view[cur];
    main.classList.remove('in');
    main.onload = function () { main.classList.add('in'); };
    main.src = 'photos/' + p.file;
    main.alt = p.alt || p.title;
    title.textContent = p.title;
    renderInfo(p);
    count.textContent = view.length > 1 ? (cur + 1) + ' / ' + view.length : '';
    if (baseUrl !== null) setUrl('/' + slugOf(p));   // address bar = shareable link
    if (main.complete && main.naturalWidth) main.classList.add('in');
    [cur + 1, cur - 1].forEach(function (k) {   // warm the neighbours
      new Image().src = 'photos/' + view[(k + view.length) % view.length].file;
    });
  }

  function openBox(i, from, noPush) {
    opener = from || null;
    if (baseUrl === null) baseUrl = noPush ? '/' : location.href;
    if (!noPush) setUrl('/' + slugOf(view[(i + view.length) % view.length]), true);
    prev.hidden = next.hidden = view.length < 2;
    box.hidden = false;
    document.body.style.overflow = 'hidden';
    show(i);
    closeBtn.focus();
  }

  // Close via the back stack when we added an entry, so Back and the close button agree.
  function requestClose() {
    if (box.hidden) return;
    if (history.state && history.state.lb) history.back(); else closeBox();
  }

  function closeBox() {
    if (box.hidden) return;
    if (baseUrl !== null && history.state && history.state.lb) {
      try { history.replaceState(null, '', baseUrl); } catch (e) {}
    }
    baseUrl = null;
    box.hidden = true;
    setInfo(false);
    main.removeAttribute('src');
    document.body.style.overflow = '';
    if (opener) opener.focus();
  }

  // ----- grid + filters -----
  // Tiles are real links to each photo's page; a plain click opens the viewer instead.
  function wire(a, k) {
    a.addEventListener('click', function (ev) {
      if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      ev.preventDefault();
      openBox(k, a);
    });
  }

  function render(tag, first) {
    view = tag === 'All' ? items.slice() : items.filter(function (p) {
      return p.tags && p.tags.indexOf(tag) > -1;
    });
    // On first load, reuse the grid already written into the page if it matches.
    var pre = grid.querySelectorAll('a.tile[data-file]');
    var same = first && tag === 'All' && pre.length === view.length &&
      Array.prototype.every.call(pre, function (a, k) { return a.getAttribute('data-file') === view[k].file; });
    if (same) Array.prototype.forEach.call(pre, wire);
    else grid.textContent = '';
    if (!same) view.forEach(function (p, k) {
      var li = document.createElement('li');
      li.style.setProperty('--ar', p.ar);
      if (p.ar < 1) li.className = 'tall';
      var b = document.createElement('a');
      b.className = 'tile';
      b.href = '/' + slugOf(p);
      b.setAttribute('data-file', p.file);
      b.setAttribute('aria-label', 'View ' + p.title);
      var im = new Image();
      im.alt = p.alt || p.title;
      im.onload = function () { im.classList.add('in'); };
      im.src = p.thumb;
      if (im.complete) im.classList.add('in');
      var t = document.createElement('span');
      t.className = 't';
      t.textContent = p.title;
      b.appendChild(im);
      b.appendChild(t);
      wire(b, k);
      li.appendChild(b);
      grid.appendChild(li);
    });
    Array.prototype.forEach.call(filtersEl.children, function (btn) {
      btn.setAttribute('aria-pressed', btn.textContent === tag ? 'true' : 'false');
    });
    try {
      var u = new URL(location.href);
      if (tag === 'All') u.searchParams.delete('c'); else u.searchParams.set('c', tag.toLowerCase());
      history.replaceState(null, '', u);
    } catch (e) {}
  }

  function buildFilters() {
    var seen = {};
    items.forEach(function (p) { (p.tags || []).forEach(function (t) { seen[t] = true; }); });
    var tags = Object.keys(seen).sort(function (a, b) {
      var ia = TAG_ORDER.indexOf(a), ib = TAG_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    });
    if (!tags.length) return;
    ['All'].concat(tags).forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { render(t); });
      filtersEl.appendChild(b);
    });
    filtersEl.hidden = false;
  }

  function build() {
    if (!items.length) {
      grid.hidden = true;
      empty.hidden = false;
      return;
    }
    buildFilters();
    var want = (new URLSearchParams(location.search).get('c') || '').toLowerCase();
    var start = 'All';
    Array.prototype.forEach.call(filtersEl.children, function (btn) {
      if (btn.textContent.toLowerCase() === want) start = btn.textContent;
    });
    render(start, true);
  }

  closeBtn.addEventListener('click', requestClose);

  // Back closes the viewer; Forward reopens the photo it was showing.
  window.addEventListener('popstate', function (ev) {
    if (ev.state && ev.state.lb) {
      var slug = location.pathname.replace(/^\/+/, '');
      for (var k = 0; k < view.length; k++) {
        if (slugOf(view[k]) === slug) { if (box.hidden) openBox(k, null, true); else show(k); return; }
      }
    } else if (!box.hidden) {
      baseUrl = null;
      closeBox();
    }
  });
  infoBtn.addEventListener('click', function () { setInfo(info.hidden); });
  prev.addEventListener('click', function () { show(cur - 1); });
  next.addEventListener('click', function () { show(cur + 1); });

  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') { if (!info.hidden) setInfo(false); else requestClose(); }
    else if (e.key === 'ArrowLeft' && view.length > 1) show(cur - 1);
    else if (e.key === 'ArrowRight' && view.length > 1) show(cur + 1);
    else if (e.key === 'Tab') {                    // keep focus inside the viewer
      var f = Array.prototype.filter.call(box.querySelectorAll('button'), function (el) { return !el.hidden; });
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  var x0 = null;
  main.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  main.addEventListener('touchend', function (e) {
    if (x0 === null || view.length < 2) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1));
    x0 = null;
  });

  fetch('photos.json')
    .then(function (r) { return r.json(); })
    .then(function (list) { return Promise.all(list.map(probe)); })
    .then(function (res) { items = res.filter(Boolean); build(); })
    .catch(function () { build(); });
})();

// Contact address: assembled here so it is not sitting in the page source for scrapers.
(function () {
  var a = document.getElementById('mail');
  if (!a) return;
  var addr = ['photos', 'elowe.co'].join(String.fromCharCode(64));
  a.href = 'mailto:' + addr;
  a.textContent = addr;
  a.hidden = false;
})();
