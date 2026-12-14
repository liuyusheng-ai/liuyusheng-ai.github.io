# liuyusheng-ai.github.io

刘雨生的个人作品集网站：AI Agent / 大模型应用开发。

- 纯静态页面，没有构建步骤，也不依赖外部 CDN。
- **首页 `index.html`：实时 3D**。原创镂空机械表和雨景，模型在 Blender 里用脚本建好后导出（`rt/atelier.glb`），浏览器里用 three.js r180（`vendor/three-r180`，MIT 许可证）实时渲染：齿轮传动、擒纵跳动、雨滴、涟漪和水冠都是实时计算的。手机上自动减少雨滴、降低分辨率；开启"减少动态效果"或不支持 WebGL2 时只显示一张静帧（`rt/still.webp`）。
- **完整作品集 `full.html`**：项目详情、实习经历和简历下载。滚动动画是 Blender 渲染的帧序列（`assets/seq/desktop`、`assets/seq/mobile`）；简洁模式和"减少动态效果"时只显示 6 张静帧（`assets/stills`）。
- 页面数字均出自本人简历；实习项目只展示架构与设计决策，不包含公司代码、数据或截图。
- `resume.pdf` 是网站版简历，不含手机号。

本地预览：

```bash
python3 -m http.server 8000
```

然后打开 http://127.0.0.1:8000 。
