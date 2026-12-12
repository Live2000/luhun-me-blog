(function () {
  'use strict';

  var TIMELINE = document.getElementById('timeline');
  var YEAR_SPAN = document.getElementById('year');
  var TOPBAR_META = document.getElementById('topbar-meta');

  if (YEAR_SPAN) YEAR_SPAN.textContent = new Date().getFullYear();

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function postMarkup(post) {
    var title = escapeHtml(post.title || '无标题');
    var date = escapeHtml(post.date || '');
    var href = escapeHtml(post.file || '#');
    var excerpt = post.summary
      ? '<p class="summary">' + escapeHtml(post.summary) + '</p>'
      : '<p class="preview" data-file="' + href + '"></p>';

    return '<article class="entry">' +
      '<a class="entry-link" href="./' + href + '">' +
        '<div class="entry-head">' +
          '<h3 class="entry-title">' + title + '</h3>' +
          '<time class="entry-date">' + date + '</time>' +
        '</div>' +
        excerpt +
      '</a>' +
    '</article>';
  }

  function render(posts) {
    if (!Array.isArray(posts) || posts.length === 0) {
      TIMELINE.innerHTML = '<p class="empty">还没有文章。</p>';
      return;
    }

    var visible = posts.slice();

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
      var head = group.year && group.month
        ? '<span class="month-num">' + escapeHtml(group.year) + '</span>' +
          '<span class="month-meta">' + Number(group.month) + ' 月 · ' + group.posts.length + ' 篇</span>'
        : '<span class="month-num">未分类</span>';

      return '<section class="month-group">' +
        '<div class="month-head">' +
          '<h2 class="month-title">' + head + '</h2>' +
        '</div>' +
        '<div class="entries">' + group.posts.map(postMarkup).join('') + '</div>' +
      '</section>';
    }).join('');

    TIMELINE.innerHTML = html;

    if (TOPBAR_META) {
      var newest = String(visible[0].date || '').slice(0, 4);
      TOPBAR_META.textContent = (newest ? newest + ' · ' : '') + visible.length + ' 篇';
    }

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

  fetch('./posts.json')
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(function (posts) {
      render(posts);
    })
    .catch(function (err) {
      TIMELINE.innerHTML =
        '<p class="empty">文章列表加载失败。如果你是用浏览器直接打开 index.html，' +
        '请改用本地 HTTP 服务（例如 <code>python -m http.server</code>）访问。</p>';
      console.error(err);
    });
})();
