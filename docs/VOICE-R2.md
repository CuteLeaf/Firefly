# 角色语音配置与 R2 部署

在 `src/config/voiceConfig.ts` 中设置 `enable: true`，访客即可在音乐播放器下方开启语音。当前 `characters` 数组包含芙宁娜（5 条）、流萤（7 条）和哥伦比娅（5 条）的直链语音。

新增角色时向 `characters` 追加一项，填写 `id`、`name`、`avatar`、`defaultEnabled` 和 `source`。建议用 `furina` 这类稳定且在站点内唯一的标识作为 `id`。访客偏好按 ID 保存，改名或调整数组顺序时保留原 ID。

同一个站点可以混用直链和远程索引。直链填写 `source.voices`，台词包含 `id`、`text`、`src`、`tags` 和 `weight`，其中 `src` 为完整音频 URL。远程索引填写 `source.manifest`。旧版顶层 `character` 与 `source` 仍可用，会作为 ID 为 `default`、默认加入语音池的单角色处理。

| 配置或状态 | 含义 |
| --- | --- |
| `voiceConfig.enable` | 站长是否提供语音功能及播放器入口 |
| `playback.defaultEnabled` | 访客尚未保存选择时，语音总开关的默认值 |
| `character.defaultEnabled` | 访客尚未为该角色保存选择时，角色开关的默认值 |
| `state.enabled` | 访客当前的语音总开关状态 |
| `characterState.enabled` | 访客当前的单角色开关状态 |

语音总开关沿用 LocalStorage 的 `firefly-voice-enabled`，值为字符串 `"true"` 或 `"false"`。各角色的开关统一保存在 `firefly-voice-characters`，例如 `{"furina":true,"march7th":false}`。已保存的布尔值优先于配置，新角色或没有有效偏好的角色使用自身的 `defaultEnabled`。关闭语音总开关时，角色偏好继续保留。

访客可展开音乐播放器下方的「角色列表」，查看台词条数并单独启用或关闭角色。远程索引加载后才会显示对应的条数。

`setCharacterEnabled(characterId, enabled)` 和 `toggleCharacter(characterId)` 会保存访客选择。`fv:character` 通知单个角色的开关变化，`fv:characters` 在资源加载状态变化时提供完整角色列表。`getState().characters` 可以读取同一份数据。每个角色的 `loadStatus` 可为 `idle`、`loading`、`ready` 或 `error`。资源未就绪时 `voiceCount` 为 `null`，已就绪的空清单显示为 `0` 条。

手动播放可用 `playRandom(characterId)` 或 `playById(characterId, lineId)` 指定角色。只配置一个角色时，旧调用 `playById(lineId)` 仍可使用。标签触发也可用 `trigger(tag, characterId)` 限定角色。

去重记录使用 `JSON.stringify([characterId, id])` 作为复合键，角色 ID 和台词 ID 中的冒号或引号都可以保留。`getState()` 和 `fv:playback` 提供 `currentCharacterId`、`currentId` 和 `currentKey`，`fv:play`、`fv:end` 和 `fv:error` 提供 `characterId`、`id` 和 `key`。台词尚未匹配时，错误事件的 `key` 为 `null`，例如远程索引加载失败或多角色配置下点播时缺少角色 ID。

每个角色独立加载和缓存语音资源。某个远程索引加载失败时，其他已就绪角色仍可播放。语音总开关开启时，可关闭再开启失败角色的开关，或对该角色发起点播来重试加载。

关闭语音总开关会停止当前台词、清除倒计时并恢复音乐音量，角色选择继续保存。关闭当前角色只停止该角色的台词，剩余角色可继续自动调度。关闭所有角色会取消倒计时。重新启用首个角色时，语音总开关和自动随机播放都开启才会启动倒计时。关闭自动随机播放后仍可手动播放。

开启总开关时有已启用角色，`playOnEnable` 会尝试播放一句。`pauseWhenHidden` 会在页面隐藏时暂停台词和倒计时，页面恢复可见后从原处继续。浏览器拦截有声播放时，播放器会提示访客点击页面，并在角色仍启用时重试同一句台词。

导航栏和侧边栏共用一个 `window.__fireflyVoice`。所有角色通过同一个音频元素播放，并共享随机倒计时、近期台词记录和音乐音量避让。随机播报先从已启用、已就绪且有随机台词的角色中等概率选一个，再在该角色内排除近期台词并按权重抽取。角色只有一条符合条件的台词时，仍可抽中该角色并播放这条台词。`trigger(event)` 使用对应标签筛选角色及台词，再以同样的顺序抽取。每句结束后重新计算全局间隔，Swup 切页沿用当前倒计时。

使用 R2 时，把专用语音桶绑定到自定义域名，例如 `audio.example.com`。先上传音频，再上传 `voices/firefly/manifest.json`，其中包含 `version`、`character`、`language` 和 `voices`。把对应角色的 `source` 设为 `{ manifest: "https://audio.example.com/voices/firefly/manifest.json" }`。索引里的 `daily/001.mp3` 会解析为同域下的 `/voices/firefly/daily/001.mp3`。`random` 标签用于随机播放，其余标签可由 `trigger()` 匹配。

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
