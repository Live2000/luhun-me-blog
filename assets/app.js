(function () {
  'use strict';

  var TIMELINE = document.getElementById('timeline');
  var YEAR_SPAN = document.getElementById('year');
  var MONTH_FILTER = document.getElementById('month-filter');
  var ALL_POSTS_LINK = document.getElementById('all-posts');

  var ALL_POSTS = [];
  var activeMonth = '';

  if (YEAR_SPAN) YEAR_SPAN.textContent = new Date().getFullYear();

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function updateNavState() {
    if (!ALL_POSTS_LINK) return;
    if (activeMonth) {
      ALL_POSTS_LINK.classList.remove('is-active');
    } else {
      ALL_POSTS_LINK.classList.add('is-active');
    }
  }

  function buildMonthOptions(posts) {
    if (!MONTH_FILTER) return;

    var seen = {};
    var months = [];

    posts.forEach(function (post) {
      var month = String(post.date || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(month) || seen[month]) return;
      seen[month] = true;
      months.push(month);
    });

    months.sort().reverse();

    months.forEach(function (month) {
      var option = document.createElement('option');
      option.value = month;
      option.textContent = Number(month.slice(0, 4)) + ' 年 ' + Number(month.slice(5, 7)) + ' 月';
      MONTH_FILTER.appendChild(option);
    });
  }

  function postMarkup(post) {
    var title = escapeHtml(post.title || '无标题');
    var date = escapeHtml(post.date || '');
    var summary = post.summary ? '<p class="summary">' + escapeHtml(post.summary) + '</p>' : '';
    var href = escapeHtml(post.file || '#');

    return '<article class="entry">' +
      '<a class="entry-link" href="./' + href + '">' +
        '<div class="entry-head">' +
          '<h3 class="entry-title">' + title + '</h3>' +
          '<time class="entry-date">' + date + '</time>' +
        '</div>' +
        summary +
        '<p class="preview" data-file="' + href + '"></p>' +
      '</a>' +
    '</article>';
  }

  function render(posts) {
    if (!Array.isArray(posts) || posts.length === 0) {
      TIMELINE.innerHTML = '<p class="empty">还没有文章。</p>';
      return;
    }

    var visible = activeMonth
      ? posts.filter(function (post) {
          return String(post.date || '').slice(0, 7) === activeMonth;
        })
      : posts.slice();

    if (visible.length === 0) {
      TIMELINE.innerHTML = '<p class="empty">这个月份还没有文章。</p>';
      return;
    }

    visible.forEach(function (post, i) { post._order = i; });
    visible.sort(function (a, b) {
      var byDate = String(b.date || '').localeCompare(String(a.date || ''));
      return byDate !== 0 ? byDate : b._order - a._order;
    });

    var groups = [];
    visible.forEach(function (post) {
      var rawDate = String(post.date || '');
      var year = rawDate.slice(0, 4);
      var month = rawDate.slice(5, 7);
      var key = year && month ? year + '-' + month : '未分类';
      var group = groups[groups.length - 1];

      if (!group || group.key !== key) {
        group = { key: key, year: year, month: month, posts: [] };
        groups.push(group);
      }
      group.posts.push(post);
    });

    var html = groups.map(function (group) {
      var label = group.year && group.month
        ? Number(group.year) + ' 年 ' + Number(group.month) + ' 月'
        : '未分类';

      return '<section class="month-group">' +
        '<div class="month-head">' +
          '<h2 class="month-title">' + escapeHtml(label) + '</h2>' +
          '<span class="month-count">' + group.posts.length + ' 篇</span>' +
        '</div>' +
        '<div class="entries">' + group.posts.map(postMarkup).join('') + '</div>' +
      '</section>';
    }).join('');

    TIMELINE.innerHTML = html;
    loadPreviews();
  }

  function loadPreviews() {
    var nodes = TIMELINE.querySelectorAll('.preview');
    Array.prototype.forEach.call(nodes, function (el) {
      var file = el.getAttribute('data-file');
      if (!file) return;
      fetch('./' + file)
        .then(function (res) { return res.text(); })
        .then(function (html) {
          var doc = new DOMParser().parseFromString(html, 'text/html');
          var content = doc.querySelector('.post-content');
          if (!content) return;
          var dup = content.querySelector('.post-summary');
          if (dup) dup.parentNode.removeChild(dup);
          var text = (content.textContent || '').replace(/\s+/g, ' ').trim();
          el.textContent = text.slice(0, 200) + (text.length > 200 ? '…' : '');
        })
        .catch(function () { el.textContent = ''; });
    });
  }

  if (MONTH_FILTER) {
    MONTH_FILTER.addEventListener('change', function () {
      activeMonth = MONTH_FILTER.value;
      updateNavState();
      render(ALL_POSTS);
    });
  }

  if (ALL_POSTS_LINK) {
    ALL_POSTS_LINK.addEventListener('click', function () {
      if (MONTH_FILTER) MONTH_FILTER.value = '';
      activeMonth = '';
      updateNavState();
      render(ALL_POSTS);
    });
  }

  fetch('./posts.json')
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(function (posts) {
      ALL_POSTS = posts;
      buildMonthOptions(posts);
      updateNavState();
      render(posts);
    })
    .catch(function (err) {
      TIMELINE.innerHTML =
        '<p class="empty">文章列表加载失败。如果你是用浏览器直接打开 index.html，' +
        '请改用本地 HTTP 服务（例如 <code>python -m http.server</code>）访问。</p>';
      console.error(err);
    });
})();
