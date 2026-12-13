# liuyusheng-ai.github.io

刘雨生的个人作品集网站：AI Agent / 大模型应用开发。

- 纯静态页面：`index.html`、`styles.css`、`main.js`，没有构建步骤，也不依赖外部 CDN。
- 首屏和滚动动画是用 Blender 渲染的帧序列（`assets/seq/desktop`、`assets/seq/mobile`），滚动时逐帧播放。简洁模式和开启"减少动态效果"时不加载帧序列，只显示 6 张静帧（`assets/stills`，WebP，共约 163 KB）。
- 页面数字均出自本人简历；实习项目只展示架构与设计决策，不包含公司代码、数据或截图。
- `resume.pdf` 是网站版简历，不含手机号。

本地预览：

```bash
python3 -m http.server 8000
```

然后打开 http://127.0.0.1:8000 。
