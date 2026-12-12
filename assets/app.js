(function () {
  'use strict';

  var TIMELINE = document.getElementById('timeline');
  var YEAR_SPAN = document.getElementById('year');

  if (YEAR_SPAN) YEAR_SPAN.textContent = new Date().getFullYear();

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function render(posts) {
    if (!Array.isArray(posts) || posts.length === 0) {
      TIMELINE.innerHTML = '<p class="empty">还没有文章。</p>';
      return;
    }

    posts.forEach(function (post, i) { post._order = i; });
    posts.sort(function (a, b) {
      var byDate = String(b.date || '').localeCompare(String(a.date || ''));
      return byDate !== 0 ? byDate : b._order - a._order;
    });

    var html = '';
    var currentPeriod = null;

    posts.forEach(function (post) {
      var rawDate = String(post.date || '');
      var year = rawDate.slice(0, 4);
      var month = rawDate.slice(5, 7);
      var period = year && month ? year + '-' + month : '未分类';
      if (period !== currentPeriod) {
        if (currentPeriod !== null) html += '</div>';
        currentPeriod = period;
        var label = year && month
          ? Number(year) + ' 年 ' + Number(month) + ' 月'
          : '未分类';
        html += '<h2 class="year">' + escapeHtml(label) + '</h2><div class="year-group">';
      }

      var title = escapeHtml(post.title || '无标题');
      var date = escapeHtml(post.date || '');
      var summary = post.summary ? '<p class="summary">' + escapeHtml(post.summary) + '</p>' : '';
      var href = escapeHtml(post.file || '#');

      html +=
        '<article class="entry">' +
          '<time class="entry-date">' + date + '</time>' +
          '<div class="entry-body">' +
            '<h3 class="entry-title"><a href="./' + href + '">' + title + '</a></h3>' +
            summary +
            '<p class="preview" data-file="' + href + '"></p>' +
          '</div>' +
        '</article>';
    });

    if (currentPeriod !== null) html += '</div>';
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

  fetch('./posts.json')
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    })
    .then(render)
    .catch(function (err) {
      TIMELINE.innerHTML =
        '<p class="empty">文章列表加载失败。如果你是用浏览器直接打开 index.html，' +
        '请改用本地 HTTP 服务（例如 <code>python -m http.server</code>）访问。</p>';
      console.error(err);
    });
})();
