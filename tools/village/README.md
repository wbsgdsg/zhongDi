# 芽爪农场的庄园模型

[查看模型图册](models.png)。图册中的模型按格子单独缩放，实际尺寸见 `tools/models/source/village.json` 中的 `size`。

本项目使用提供的 `Village Assets.fbx` 和同目录下的 `Village Assets.fbm/Gradients.png`。转换程序选取 FBX 中已三角化的副本，去除重叠模型，把渐变色采样到顶点，合并属性相同的顶点。Creator 场景和预制体直接引用 `assets/art/village.glb` 的网格，运行时无需原始 FBX、色板或 JSON。

## 在场景里使用

把 `assets/prefabs` 下的预制体拖到场景里即可布置庄园。若要使用图册中的其他模型，在 Creator 资源管理器展开 `assets/art/village.glb`，将其中的网格赋给节点的 `MeshRenderer`，并使用 `assets/art/Orchard.mtl` 材质。模型坐标和颜色的源数据字段如下。

| 字段 | 数据 |
| --- | --- |
| size | 宽、高、深，以米为单位 |
| p | 顶点位置，按 x、y、z 顺序平铺 |
| n | 单位法线，按 x、y、z 顺序平铺 |
| c | 顶点颜色，每点三个 0–255 的 sRGB 值 |
| i | 从 0 开始的顶点索引，每三项一个正面逆时针三角形 |

建筑入口朝向 +Z，+Y 向上，原点位于底面中心。风车叶片 `Windmill_Blades` 单独以旋转轴为原点。把叶片放在塔身 `Windmill` 的局部位置 `(0.031, 3.89, 1.27)`，绕叶片自身 Z 轴旋转。

`Farm_Soil` 是空地，`Farm_Carrot`、`Farm_Cabbage`、`Farm_Wheat` 自带土壤。若想表现单株生长，可在空地上单独放置 `Carrot`、`Cabbage`、`Wheat`。地块的原始尺寸约一米见方。麦田保留每个十厘米网格内最高的一株，三角面数从 14,524 降到 5,394。

## 从原素材重新生成

只有更改模型转换方式时才需要运行。使用 Python 3.12，从项目根目录运行以下 PowerShell 命令。脚本的物件名、风车拆分位置及作物筛选逻辑适用于此 FBX。

```powershell
python -m venv temp/village-env
.\temp\village-env\Scripts\python.exe -m pip install ufbx==0.0.13 numpy==2.5.3 Pillow==12.3.0
.\temp\village-env\Scripts\python.exe tools/village/extract.py 'D:\资源\village assets\Village Assets.fbx'
node tools/models/export.cjs
```

Python 脚本只读取原素材，默认写入 `tools/models/source/village.json`，可加 `--output temp/village-check.json` 导出用于比较的副本。Node 脚本把源数据转换为 [Creator 模型](../models/README.md)。
