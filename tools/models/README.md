# 庄园与伙伴模型

使用 Cocos Creator 3.8.8 打开 `assets/Farm.scene` 即可调整场景。模型和材质均已保存在工程里。移动、旋转或缩放已有节点时，无需执行本目录的脚本。

| 资源 | 内容 | 材质 |
| --- | --- | --- |
| `assets/art/village.glb` | 43 个庄园网格，包括建筑、树、地块与单株作物 | `Orchard.mtl` |
| `assets/art/buddy.glb` | 怪兽的头、眼、芽、躯干、双臂、双脚和尾巴，共 9 个网格 | `Orchard.mtl` |
| `assets/art/custom.glb` | 地面、田垄、近景植物、远景树林、锅、汤和阴影等 20 个网格 | 地面用 `Grass.mtl`，`SoftShadow` 与 `Haze` 用 `OrchardAlpha.mtl`，其余用 `Orchard.mtl` |

每个 GLB 集合中的网格都有独立的 UUID。若要把某个模型加入场景，优先拖动 `assets/prefabs` 或 `assets/resources/prefabs` 中的预制体。也可以展开 GLB，为单个节点的 `MeshRenderer` 指定网格和上表中的材质。直接拖动整个 GLB 会把该集合的多个网格放到同一原点。

## 横屏性能与透明阴影

`Orchard.mtl` 和 `OrchardAlpha.mtl` 均启用了 GPU 实例化。多个节点共用同一网格和同一材质时，Creator 可合并提交绘制命令。仍可在编辑器里逐个移动、旋转或缩放它们。请尽量复用已有共享材质。设备不支持实例化时，Creator 会自动改用普通绘制。

开发时在桌面 Chrome 模拟 844 × 390 横屏，关闭性能面板，比较了相同镜头和相同网格的 WebGL 绘制命令数。静态场景从每帧 264 次降至 38 次。再放入各一份动态预制体后，从 289 次降至 55 次。这是场景对照测试，实际游戏的作物数量、镜头和特效都会影响结果。该测试没有测量实体手机的帧率。

半透明软影和薄雾重叠时，实例化可能改变混色顺序，出现细微色差。若为场景添加需要严格前后排序的半透明物件，请给它们单独使用关闭实例化的材质。

## 修改模型

- [庄园提取说明](../village/README.md) 和 [模型图册](../village/models.png) 介绍了原始 FBX 及风车旋转轴。
- 伙伴外形由 `tools/buddy/make_buddy.py` 生成。九个部件共用脚下原点和 +Z 朝向。修改部件时请保留原名称。若需要调整部件的相对位置，可以直接编辑 `assets/resources/prefabs/Buddy.prefab`。
- `source/custom.json` 中的网格已经烘焙了颜色和明暗。颜色数组每个顶点使用 RGB 或 RGBA，各通道范围 0–255。地面另有 `uv` 数组，左上为 (0, 0)。

要调整伙伴几何并同步头像，在项目根目录使用 Python 3.12 和 Node.js 22 或更高版本运行以下命令。第一条命令会写入 `tools/models/source/buddy.json` 和 `assets/resources/portrait.json`。

```powershell
python tools/buddy/make_buddy.py --portrait
node tools/models/export.cjs
```

导出脚本把 `source` 下三个 JSON 文件写入对应的 GLB。它会保留现有材质和 `.meta`，不会重写场景或预制体。庄园和伙伴的光照在模型空间烘焙到顶点色，旋转节点时明暗会随模型一起旋转。

如新增、删除或重命名网格，请等待 Creator 完成重新导入，再执行一次 `node tools/models/export.cjs`，刷新 `temp/mesh-map.json`。该文件仅用于离线查找 UUID。已放置的对象若更换了网格名称，需在对应的预制体里重新指定网格。
