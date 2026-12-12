#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把站点同步到腾讯云 COS（增量上传，只传有变化的文件）。

用法：
    python deploy.py             上传有变化的文件
    python deploy.py --dry-run   只打印将要上传的文件，不实际执行
    python deploy.py --prune     上传后删除桶里已不存在的站点文件（谨慎）

首次使用：
    1. 安装依赖（只需一次）：
           python -m pip install cos-python-sdk-v5
    2. 在 https://console.cloud.tencent.com/cam/capi 创建 API 密钥。
       建议用子账号，只授予该存储桶的数据读写权限，别用主账号密钥。
    3. 在本文件同目录新建 .cos.env（已在 .gitignore 里，不会被提交）：
           COS_SECRET_ID=AKIDxxxxxxxxxxxxxxxx
           COS_SECRET_KEY=xxxxxxxxxxxxxxxx
           COS_BUCKET=luhun-1328995398
           COS_REGION=ap-hongkong

    环境变量 COS_SECRET_ID / COS_SECRET_KEY / COS_BUCKET / COS_REGION
    优先级高于 .cos.env，适合临时切换。

上传规则：
    - 只传 index.html、posts.json、404.html 和 assets/、posts/ 下的文件；
      new_post.py、.git、*.md 等不会上传。
    - 上传前比对本地 MD5 与远端 ETag，内容没变就跳过。
    - Content-Type 按扩展名设置，HTML/JSON 带 utf-8，避免浏览器把页面当文件下载。
    - Cache-Control 统一 no-cache：改完立刻生效，不必等浏览器缓存过期。

发新文章后：
    python new_post.py "标题" "摘要"    # 写正文、更新 posts.json
    python deploy.py                   # 只上传新文章和 posts.json
"""
import hashlib
import os
import sys
from pathlib import Path

try:
    from qcloud_cos import CosConfig, CosS3Client
    from qcloud_cos.cos_exception import CosClientError, CosServiceError
except ImportError:
    sys.exit("缺少依赖，先运行：python -m pip install cos-python-sdk-v5")

ROOT = Path(__file__).resolve().parent
ENV_FILE = ROOT / ".cos.env"

DEFAULT_BUCKET = "luhun-1328995398"
DEFAULT_REGION = "ap-hongkong"

SITE_FILES = ["index.html", "posts.json", "404.html"]
SITE_DIRS = ["assets", "posts"]
CACHE_CONTROL = "no-cache"

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".pdf": "application/pdf",
}


def load_conf():
    """.cos.env 打底，环境变量覆盖。"""
    conf = {}
    if ENV_FILE.is_file():
        for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            conf[key.strip()] = value.strip()

    for key in ("COS_SECRET_ID", "COS_SECRET_KEY", "COS_BUCKET", "COS_REGION"):
        value = os.environ.get(key)
        if value:
            conf[key] = value
    return conf


def collect_files():
    files = []
    for name in SITE_FILES:
        path = ROOT / name
        if path.is_file():
            files.append(path)
    for folder in SITE_DIRS:
        base = ROOT / folder
        if not base.is_dir():
            continue
        files.extend(sorted(p for p in base.rglob("*") if p.is_file()))
    return files


def key_of(path):
    return path.relative_to(ROOT).as_posix()


def md5_of(path):
    digest = hashlib.md5()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(256 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def content_type_of(path):
    return CONTENT_TYPES.get(path.suffix.lower(), "application/octet-stream")


def delete_stale(client, bucket, expected):
    removed = 0
    marker = ""
    while True:
        response = client.list_objects(Bucket=bucket, Marker=marker, MaxKeys=1000)
        contents = response.get("Contents") or []
        if isinstance(contents, dict):
            contents = [contents]

        for item in contents:
            key = item.get("Key", "")
            if key and key not in expected:
                client.delete_object(Bucket=bucket, Key=key)
                print(f"[del ] {key}")
                removed += 1

        if str(response.get("IsTruncated", "")).lower() == "true":
            marker = response.get("NextMarker", "")
            if not marker:
                break
        else:
            break
    return removed


def main():
    args = set(sys.argv[1:])
    dry_run = "--dry-run" in args
    prune = "--prune" in args

    files = collect_files()
    if not files:
        sys.exit("没有找到要上传的文件，确认是在项目根目录运行。")

    print(f"站点文件 {len(files)} 个：")
    for path in files:
        print(f"  {key_of(path):<45} {path.stat().st_size / 1024:>7.1f} KB")

    if dry_run:
        print("\n--dry-run：以上文件会被上传（内容变化的才真正传），未执行。")
        return

    conf = load_conf()
    secret_id = conf.get("COS_SECRET_ID", "")
    secret_key = conf.get("COS_SECRET_KEY", "")
    bucket = conf.get("COS_BUCKET", DEFAULT_BUCKET)
    region = conf.get("COS_REGION", DEFAULT_REGION)

    if not secret_id or not secret_key:
        sys.exit(
            "缺少密钥。在本目录新建 .cos.env，写入：\n"
            "  COS_SECRET_ID=你的SecretId\n"
            "  COS_SECRET_KEY=你的SecretKey\n"
            "密钥在 https://console.cloud.tencent.com/cam/capi 创建。"
        )

    client = CosS3Client(
        CosConfig(Region=region, SecretId=secret_id, SecretKey=secret_key, Scheme="https")
    )

    uploaded = 0
    skipped = 0
    try:
        for path in files:
            key = key_of(path)
            local_md5 = md5_of(path)

            remote_md5 = ""
            try:
                head = client.head_object(Bucket=bucket, Key=key)
                remote_md5 = (head.get("ETag") or "").strip('"')
            except CosServiceError as err:
                if err.get_status_code() != 404:
                    raise

            if remote_md5 and remote_md5 == local_md5:
                print(f"[skip] {key}")
                skipped += 1
                continue

            body = path.read_bytes()
            client.put_object(
                Bucket=bucket,
                Key=key,
                Body=body,
                ContentType=content_type_of(path),
                CacheControl=CACHE_CONTROL,
                ContentDisposition="inline",
            )
            print(f"[put ] {key}  {len(body) / 1024:.1f} KB")
            uploaded += 1
    except CosServiceError as err:
        print(f"\n上传失败：{err.get_error_code()} - {err.get_error_msg()}")
        print("排查：桶名与地域是否匹配；密钥是否拥有该桶的写权限；密钥是否已启用。")
        sys.exit(1)
    except CosClientError as err:
        print(f"\n请求失败：{err}")
        print("排查：网络是否可达、地域是否正确（ap-hongkong）。")
        sys.exit(1)

    removed = 0
    if prune:
        expected = {key_of(path) for path in files}
        removed = delete_stale(client, bucket, expected)

    print(f"\n完成：上传 {uploaded}，跳过 {skipped}，删除 {removed}")
    print(f"桶：{bucket}（{region}）")


if __name__ == "__main__":
    main()
