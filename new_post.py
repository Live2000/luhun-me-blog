#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""新建博客文章：生成 HTML 骨架并自动更新 posts.json 索引。

用法：
    python new_post.py "文章标题" "一句话摘要"
    python new_post.py "文章标题"                # 摘要可省略

文件名优先用英文标题生成 slug；没有可用英文时用日期时间命名。
生成后打开 posts/ 下新生成的 HTML 文件，在 <div class="post-content"> 里写正文即可。
"""
import json
import re
import sys
from datetime import datetime
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

ROOT = Path(__file__).resolve().parent
POSTS_DIR = ROOT / "posts"
INDEX = ROOT / "posts.json"


def slugify(text):
    s = re.sub(r"[^a-z0-9]+", "-", text.strip().lower())
    return s.strip("-")[:48]


def build_filename(title, now):
    slug = slugify(title)
    if slug and not slug.isdigit():
        base = f"{now:%Y-%m-%d}-{slug}"
    else:
        base = now.strftime("%Y-%m-%d-%H%M%S")

    filename = base + ".html"
    i = 2
    while (POSTS_DIR / filename).exists():
        filename = f"{base}-{i}.html"
        i += 1
    return filename


def build_html(title, today, summary):
    summary_html = (
        '            <p class="post-summary">{}</p>\n'.format(summary)
        if summary else ""
    )
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{title} - 午后</title>
  <meta name="description" content="{summary or title}">
  <link rel="stylesheet" href="../assets/style.css">
</head>
<body>
  <div class="container">
    <header class="topbar">
      <a class="brand" href="../">
        <span class="brand-title">
          <span class="brand-name">午后</span>
          <span class="brand-latin">p.m.</span>
        </span>
        <span class="brand-tagline">一些记录和思考</span>
      </a>
    </header>

    <main class="article-main">
      <div class="article-layout">
        <aside class="article-meta">
          <a class="back-link" href="../">← 全部文章</a>
          <time class="post-date" datetime="{today}">{today}</time>
        </aside>

        <article class="article-body">
          <header class="post-header">
            <h1>{title}</h1>
          </header>

          <div class="post-content">
{summary_html}            <!-- 在这里写正文：直接用 <p>、<h2>、<ul> 等 HTML 标签 -->
            <p>开始写吧。</p>
          </div>

          <div class="comments" id="comments">
            <!-- 评论预留区：以后接 Twikoo 时启用 -->
          </div>
        </article>
      </div>
    </main>

    <footer class="site-footer">
      <span>© {today[:4]} 午后</span>
    </footer>
  </div>
</body>
</html>
"""


def main():
    if len(sys.argv) < 2:
        print('用法：python new_post.py "文章标题" [摘要]')
        sys.exit(1)

    title = sys.argv[1].strip()
    if not title:
        print("标题不能为空")
        sys.exit(1)
    summary = sys.argv[2].strip() if len(sys.argv) > 2 else ""

    now = datetime.now()
    today = now.date().isoformat()
    filename = build_filename(title, now)

    (POSTS_DIR / filename).write_text(build_html(title, today, summary), encoding="utf-8")

    posts = json.loads(INDEX.read_text(encoding="utf-8"))
    posts.append(
        {"date": today, "title": title, "file": f"posts/{filename}", "summary": summary}
    )
    INDEX.write_text(
        json.dumps(posts, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    print(f"已创建：posts/{filename}")
    print("已更新：posts.json")
    print("下一步：打开该文件，在 <div class=\"post-content\"> 里写正文。")


if __name__ == "__main__":
    main()
