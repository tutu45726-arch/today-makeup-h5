# 第三方组件说明

本原型包含 Google MediaPipe Tasks Vision 浏览器运行文件与 Face Landmarker 模型，用于在用户设备本地提取面部关键点。

- 项目：https://github.com/google-ai-edge/mediapipe
- 官方文档：https://developers.google.com/edge/mediapipe/solutions/vision/face_landmarker/web_js
- 许可：Apache License 2.0

MediaPipe 仅提供关键点检测能力。本项目中的脸型分类、评分规则、妆容与发型建议由本原型自行实现，不代表 Google 或 MediaPipe 的诊断结论。

## Transformers.js

本原型包含 Hugging Face Transformers.js 浏览器运行文件，用于在用户主动开启后进行教程文本语义匹配。

- 项目：https://github.com/huggingface/transformers.js
- 官方文档：https://huggingface.co/docs/transformers.js/
- 许可：Apache License 2.0
- 许可全文：`vendor/transformers/LICENSE`

语义模型首次启用时从 Hugging Face 下载并由浏览器缓存。用户输入的需求文字在设备本地推理，不发送给本项目服务器；若模型无法加载，系统自动使用规则推荐。
