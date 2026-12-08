# 角色语音配置与 R2 部署

在 `src/config/voiceConfig.ts` 中设置 `enable: true`，访客即可在音乐播放器下方开启语音。默认队列包含五条芙宁娜试播语音。站长可以在 `source.voices` 中配置自己的台词，每条包含唯一的 `id`、`text`、`src`、`tags` 和 `weight`，并在 `src` 中填写完整的音频 URL。

`playOnEnable` 会在每次开启语音后尝试播放一句。`pauseWhenHidden` 会在页面隐藏时暂停台词和倒计时，页面恢复可见后从原处继续。浏览器拦截有声播放时，播放器会提示访客点击页面，并重试同一句台词。

使用 R2 时，把专用语音桶绑定到自定义域名，例如 `audio.example.com`。先上传音频，再上传 `voices/firefly/manifest.json`，其中包含 `version`、`character`、`language` 和 `voices`。在配置中将 `source` 改成 `{ manifest: "https://audio.example.com/voices/firefly/manifest.json" }`。索引里的 `daily/001.mp3` 会解析为同域下的 `/voices/firefly/daily/001.mp3`。`random` 标签用于随机播放，其余标签可由 `trigger()` 匹配。

| 对象 | Content-Type | Cache-Control |
| --- | --- | --- |
| `manifest.json` | `application/json; charset=utf-8` | `public, max-age=60, s-maxage=300` |
| 文件名或路径带版本的 MP3 | `audio/mpeg` | `public, max-age=31536000, immutable` |

如果音频沿用可覆盖的文件名，使用较短的 TTL，例如 `public, max-age=3600, s-maxage=86400`。在 Cloudflare Cache Rules 中将此自定义域下的 `/voices/*/manifest.json` 设为可缓存，并按源站的 Cache-Control 处理 Edge TTL。Cloudflare 默认已将 MP3 列入可缓存的文件类型。[R2 缓存](https://developers.cloudflare.com/cache/interaction-cloudflare-products/r2/) · [默认缓存行为](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/)

在 R2 桶的 CORS Policy 中配置生产站点。预览环境需要跨域访问时，加入对应来源。

```json
[
  {
    "AllowedOrigins": ["https://blog.example.com"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["Range"],
    "MaxAgeSeconds": 3600
  }
]
```

修改 CORS 后清理该域名的旧缓存。验证时在请求里带上站点的 `Origin`，确认 manifest 返回 JSON 和正确的 `Access-Control-Allow-Origin`。对音频发出 `Range: bytes=0-1023` 请求，确认返回 `206 Partial Content`、`Content-Range` 和 `audio/mpeg`。[R2 CORS](https://developers.cloudflare.com/r2/buckets/cors/)
