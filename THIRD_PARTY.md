# 依赖与素材清单

以 package-lock.json 和本次 npm ci 安装结果为准。仓库不分发 node_modules 或预构建文件。

|项目|版本及权利说明|使用范围|
|---|---|---|
|[Three.js](https://github.com/mrdoob/three.js)|0.187.0，© 2010–2026 three.js authors，[MIT 全文](THREE-LICENSE.txt)|运行库及同包 RoundedBoxGeometry、BufferGeometryUtils、XRHandModelFactory。构建时嵌入许可并保留法律注释|
|[esbuild](https://github.com/evanw/esbuild)|0.25.12，© 2020 Evan Wallace，MIT|仅打包，许可见安装包 LICENSE.md|
|@esbuild 各平台可选包|0.25.12，MIT，同一 esbuild 项目|按平台选用编译器，本次为 darwin-arm64，不进入网页|
|[playwright-core](https://github.com/microsoft/playwright)|1.59.1，© Microsoft Corporation，Apache-2.0|浏览器测试工具，含源自 Puppeteer 等的组件，详见安装包 LICENSE、NOTICE、ThirdPartyNotices.txt，不进入网页|

- 鱼体和体表由 fish.js、fish-skin.js 等生成。礁石、珊瑚、海水、水母、环廊、木杖与光效为程序几何、材质及着色器。界面用内联 SVG 与系统字体。未附第三方照片、模型、字体文件或烘焙贴图。
- 手部使用 Three.js 的 spheres 关节模式。库内还包含其他模式的通用手模型 CDN 地址，本项目没有选择外部模型模式，也未分发该模型。
- sound-bank.js 和 soundscape.js 等用 Web Audio 合成声效。没有导入配乐、配音或采样录音。
- README 中逐项链接的博物馆、水族馆及鱼类数据库仅作尺寸资料参考。相关网页、照片和插图未随附。
- 浏览器、Node.js、ADB、头显系统由使用者自行安装。若另行分发开发工具或增加素材，应重新检查其许可和通知要求。
