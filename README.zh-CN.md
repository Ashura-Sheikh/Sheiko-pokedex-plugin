# Sheiko Pokedex

【[English](README.md) | 简体中文】

一款把完成任务变成捕捉宝可梦的 Obsidian 插件。在 [TaskNotes](https://github.com/callumalpass/tasknotes) 中关闭任务，每关闭 4–7 个任务就能随机捕获一只宝可梦；一天内关闭的任务越多，遇到稀有宝可梦的几率越高。选择一只伙伴宝可梦，用你的工作成果把它升级、让它进化，并填满你的图鉴。第 1 世代一开始就开放；**第 2 世代会随着你的游玩逐步解锁**。

![图鉴视图：上方是伙伴卡片（绿毛虫，Lv 11，经验条，招式），下方是统计数量、进化石，以及由已捕获宝可梦和 ??? 卡片组成的网格，全部以占位徽标绘制](docs/images/pokedex-view.png)

> **非官方同人项目。** 与 Nintendo、Game Freak、Creatures Inc. 或 The Pokémon Company 没有任何关联，也未获得其认可或赞助。Pokémon 及各类宝可梦名称均为各自所有者的商标。**本仓库不包含任何宝可梦美术素材。** 除非你自己下载像素图（见[像素图（可选）](#像素图可选)），否则所有宝可梦都以彩色占位徽标的形式绘制。

- **第一次使用？** [用户指南](docs/USER-GUIDE.md)（英文）配有截图，带你了解会看到什么。
- **想看具体规则？** [工作原理](docs/HOW-IT-WORKS.md)（英文）列出了几率、经验值、上限和时间规则。

## 目录

- [需求](#需求) · [安装](#安装)
- [捕获](#捕获) · [浏览图鉴](#浏览图鉴) · [世代](#世代)
- [伙伴与进化](#伙伴与进化) · [进化石与贸易道具](#进化石与贸易道具) · [新手礼包](#新手礼包)
- [像素图](#像素图可选) · [隐私](#隐私)
- [数据](#数据) · [开发](#开发) · [已知限制](#已知限制) · [支持](#支持)
- [致谢与许可](#致谢与许可) · [第三方声明](#第三方声明)

## 需求

- Obsidian 桌面版 **1.13 或更高版本**（仅限桌面端）。插件设置可在 Obsidian 的设置搜索中找到。
- [TaskNotes](https://github.com/callumalpass/tasknotes)，已启用
- [Sheiko Task Lifecycle](https://github.com/Ashura-Sheikh/Sheiko-obsidian-plugin)，已启用

## 安装

**从 Obsidian 安装（推荐）。** Sheiko Pokedex 已上架 Obsidian 社区插件目录（[页面](https://community.obsidian.md/plugins/sheiko-pokedex)）。

1. 进入 **设置 → 第三方插件**，如果「限制模式」已开启，请先关闭。
2. 选择 **浏览**，搜索 **Sheiko Pokedex**，然后点击 **安装** 并 **启用**。
3. 如果还没有安装 TaskNotes 和 Sheiko Task Lifecycle，也用同样方式安装并启用。

**从 Release 安装。** 从[最新版本](https://github.com/Ashura-Sheikh/Sheiko-pokedex-plugin/releases/latest)下载 `main.js`、`manifest.json` 和 `styles.css` 到 `<你的库>/.obsidian/plugins/sheiko-pokedex/`，然后在 **设置 → 第三方插件** 中刷新列表并启用 **Sheiko Pokedex**。

![设置 → 第三方插件，已安装并启用 Sheiko Pokedex v2.0.0](docs/images/install-plugins.png)

**从源码安装。** 需要安装 [Node.js](https://nodejs.org/)。

```
git clone https://github.com/Ashura-Sheikh/Sheiko-pokedex-plugin.git
cd Sheiko-pokedex-plugin
npm install
npm run build
```

然后把同样的 3 个文件复制到插件文件夹，并按上面的方法启用。

**如果你的库使用 git 管理，** 请把 `.obsidian/plugins/sheiko-pokedex/` 加入 `.gitignore`，避免捕获数据进入库的版本历史。

## 捕获

- **关闭任务，推进进度。** Obsidian 运行时，每次**计入**的任务关闭都会让你离下一次捕获更近一步。目标数字是 4 到 7 之间的隐藏数值。插件启动前就已经完成的任务不会计入。
- **关闭得越漂亮，几率越高。** 高优先级任务、在 SLA 目标时间内关闭的任务得分更高，一天内关闭更多任务同样加分。得分越高，遇到少见、稀有和传说宝可梦的几率越大。任务的 `contexts` 会限制可能出现的属性；属性映射可以在设置中修改。
- **不是每次关闭都计入。** 同一个任务只计一次，即使之后重新打开、重命名或归档移动过。以 `closeReason: superseded` 或 `parked` 关闭的任务不计入。短时间内集中大量关闭会按较低权重计算。
- **每日捕获上限**（默认 5 次，可在设置中修改）。超过上限的关闭只给伙伴增加经验值。
- **从 1.3.0 或更早版本升级，且上限为 3 时：** 在你做出选择之前，上限保持为 3。会有通知提示现在默认值是 5，**设置 → Sheiko Pokedex** 中会显示 **改为 5** 和 **保留 3** 两个按钮，直到你选择其中一个或手动输入新的上限。你设置过的其他上限会保留，也不会再询问你。

分数、几率与批量关闭规则：[工作原理 → 捕获](docs/HOW-IT-WORKS.md#catching)。

## 浏览图鉴

网格上方有一排工具栏：

- **全部 · 已捕获 · 未捕获：** 选择要显示哪些宝可梦。打开视图时默认选中 **全部**。
- **搜索**（不区分大小写）：可以输入已捕获宝可梦名字的一部分，或输入图鉴编号（`25`、`025` 或 `#025`）。
- **世代**、**属性** 和 **稀有度** 筛选，每项都有 *任意*。视图会显示每个世代的数量。
- **排序：** 图鉴编号（默认）、名字、等级（从高到低）、捕获次数（从多到少），或 **加入日期**（最新或最早优先）。加入日期也包含进化和新手礼包获得的宝可梦。
- **清空：** 恢复为「全部」、无搜索、任意属性、任意稀有度、按图鉴编号排序。
- **空状态：** 还没捕获任何宝可梦时，「已捕获」会提供 **显示全部宝可梦**；筛选结果为空时提供 **清除筛选**。

**不剧透。** 按名字搜索只会匹配已捕获的宝可梦。开启属性或稀有度筛选时，即使按编号搜索也只显示已捕获的宝可梦。使用编号以外的排序时，已捕获的宝可梦排在前面，**`???`** 卡片按图鉴顺序排在后面。这样任何操作都不会提前泄露你还没捕获的宝可梦。

工具栏的设置只在当前视图打开期间保留，捕获后刷新也不会重置。它们不会被保存，浏览也绝不会修改你的数据。

## 世代

**第 1 世代**（#1–151）一开始就开放。**第 2 世代**（#152–251，共 100 只宝可梦，包括雷公、炎帝、水君、洛奇亚、凤王和时拉比）会在你**捕获 3 只宝可梦，并把一只宝可梦升 2 级，或让任意一只宝可梦进化**后解锁。

- **解锁之前，** 第 2 世代的卡片显示为**锁定**状态（只有一个编号、一把锁和「已锁定」，没有其他内容），网格上方会显示一个面板展示你的进度。未解锁的世代在数量统计中显示为「已锁定」。
- **解锁时，** 会有通知提示。第 2 世代的宝可梦可以被捕获，新的进化和道具也会开放。
- **从 1.x 升级：** 如果你已经满足解锁条件，第 2 世代会立刻解锁。
- **解锁带来的第 1 世代新增内容：**
  - **8 种幼年形态：** 皮卡丘（皮丘）、皮皮（皮宝宝）、胖丁（宝宝丁）、飞腿郎和快拳郎（巴尔郎）、迷唇姐（迷唇娃）、电击兽（电击怪）、鸭嘴火兽（鸭嘴宝宝）。
  - **10 种新进化：** 大嘴蝠 → 叉字蝠、伊布 → 太阳伊布和月亮伊布、吉利蛋 → 幸福蛋、臭臭花 → 美丽花、蚊香君 → 蚊香蛙皇、呆呆兽 → 呆呆王、大岩蛇 → 大钢蛇、飞天螳螂 → 巨钳螳螂、海刺龙 → 刺龙王、多边兽 → 多边兽Ⅱ。
- **接下来：** 更多世代会逐个推出，每一代都用同样的方式解锁。没有确定日期。

![第 2 世代解锁前的图鉴视图：解锁第 2 世代面板（捕获 3 只宝可梦 (0/3) 并把一只升 2 级 (0/2)，或让任意宝可梦进化），数量统计中第 2 世代显示为已锁定，以及带世代筛选的工具栏](docs/images/gen2-unlock-panel.png)

![解锁前筛选到第 2 世代的网格：显示 100 个，每张卡片都是一把锁、编号和已锁定](docs/images/gen2-locked.png)

解锁细节与第 1 世代的取舍：[工作原理 → 解锁世代](docs/HOW-IT-WORKS.md#unlocking-gens)。

## 伙伴与进化

- **选择伙伴**：从已捕获的宝可梦中选一只——图鉴视图里的 **选择伙伴**、宝可梦详情里的 **设为伙伴**，或 **选择伙伴** 命令。**必须先有伙伴才能获得经验值**：选伙伴之前关闭的任务不会给任何宝可梦经验。
- **伙伴卡片：** 图鉴视图顶部的大卡片，显示 2 倍大小的像素图或徽标、等级和经验条、当前招式、下一个招式以及它的进化条件（等级、进化石或已完全进化）。
- **伙伴动画：** 鼠标悬停或将焦点移到卡片上时，会播放一小段动画。可在 **设置 → Sheiko Pokedex → 伙伴动画** 中选择：
  - **柔和**（默认）：伙伴属性颜色的柔和光辉。
  - **完整**：一次位移动作（弹跳、抖动、漂浮……）加上主属性的小型 CSS 特效：火属性是火焰、水属性是水花、电属性是电火花、草属性是树叶、冰属性是冰霜，其余每个属性也都有对应特效。不用图片，也不用下载。
  - **关闭**：不播放任何效果。

  感谢 @DiditaDeliaAndreea 提出的点子（#31）。
- **状态栏：** 显示伙伴及其等级（例如「火恐龙 Lv 17」），旁边带一个小图标（占位徽标，或下载了像素图后的像素图）。
  - **计入一次关闭时：** 小图标会跳一下。捕获宝可梦时（在你关闭奖励窗口后）它会跳得更高并冒出几个小点。超过每日上限的关闭，以及不计入的关闭，都不会让它移动。连续关闭一批任务只动一次。
  - **状态栏伙伴** 设置：**动画**（默认）、**静止**（显示但不移动）或 **隐藏**（只显示名字和等级，与 2.1.0 之前相同）。它也会决定奖励窗口里的伙伴：设为「动画」时会随捕获的宝可梦跳跃，「静止」时不动，「隐藏」时不显示。当系统要求减少动态效果时，「动画」会按「静止」处理。
  - **悬停：** 查看经验值（例如「140 / 170 经验」）以及是否可以进化。
  - **点击：** 打开图鉴；如果还没有伙伴，则打开伙伴选择器。
  - **右键单击：** 打开图鉴、选择伙伴，以及伙伴达到进化等级后（包括取消过进化后）出现的 **立即进化**。
- **经验值与等级：** 每次计入的关闭，以及超过每日上限的关闭，都会给伙伴增加经验值，任务越大经验越多；重复捕获也会额外加成。每只宝可梦各自保留自己的等级（从 5 级到 100 级），所以更换伙伴不会损失任何进度。
- **招式：** 第 1 世代采用《红/蓝》的升级招式表，第 2 世代采用《X/Y》的招式表。每张卡片会列出它当前会的招式；详情窗口会显示完整列表、对应等级和下一个招式。升级时，经验值通知和奖励窗口会显示「学会了火焰拳！」之类的内容。
- **进化：** 伙伴达到进化等级时，会播放**进化场景**：在原创的绿色屏幕上响起「什么？火恐龙正在进化！」，节奏与《红/蓝》一致。按 **B 键**（或点 **停止**，或关闭窗口）可以中止进化；下一次升级时还会再次询问。进化后的形态会保留等级并成为你的伙伴，**两种形态都会保留在已捕获中**。开启 **平缓进化动画** 设置后，闪烁效果会替换为缓慢淡入淡出。

经验公式、等级所需经验以及场景时间：[工作原理](docs/HOW-IT-WORKS.md#partner-xp-and-levels)。

## 进化石与贸易道具

**进化石：** 每 25 次捕获中会有 1 次额外找到一块与捕获宝可梦属性对应的进化石：

| 捕获的属性 | 进化石 |
|---|---|
| 火 | 火之石 |
| 水、冰 | 水之石 |
| 电 | 雷之石 |
| 草 | 叶之石；解锁第 2 世代后，随机为叶之石或 **日之石** |
| 虫 | 叶之石 |
| 妖精、一般、毒 | 月之石 |
| 超能力、格斗、岩石、地面、幽灵 | 通信石 |
| 其他任何属性 | 已解锁世代中的任意一种随机进化石 |

**贸易道具**（解锁第 2 世代后）用于不靠等级或进化石完成的进化。它们会在伙伴升级和关闭任务时作为奖励出现；由你的**伙伴**的第一属性决定会找到哪一种：

| 伙伴的属性 | 贸易道具 | 用途 |
|---|---|---|
| 水、超能力 | 王者之证 | 蚊香蛙皇、呆呆王 |
| 钢、虫、岩石、地面 | 金属膜 | 大钢蛇、巨钳螳螂 |
| 龙、冰 | 龙之鳞片 | 刺龙王 |
| 电 | 升级数据 | 多边兽Ⅱ |
| 一般、妖精、毒、飞行 | 友情之证 | 皮丘、皮宝宝、宝宝丁、波克比、大嘴蝠、吉利蛋、伊布（太阳伊布、月亮伊布） |
| 格斗、火、草、幽灵、恶 | 贸易道具 | 巴尔郎（飞腿郎、快拳郎、战舞郎） |

**使用方法：** 在图鉴中点击那只宝可梦并选择对应选项。**通信石** 可以代替所有原本需要通信交换的进化（勇基拉、豪力、隆隆石、鬼斯通）。伊布的进化形态取决于使用的进化石（水之石、雷之石或火之石），或解锁第 2 世代后使用友情之证（太阳伊布或月亮伊布，由你选择）。

掉落几率：[工作原理 → 进化石与贸易道具](docs/HOW-IT-WORKS.md#stones-and-trade-items)。

## 新手礼包

每次安装一次性的奖励，可在 **设置 → Sheiko Pokedex → 新手礼包** 中使用，也有对应命令：

- **每种进化石各一块：** 火之石、水之石、雷之石、叶之石、月之石和通信石各一块（没有日之石，也没有贸易道具）。
- **选择一只宝可梦：** 任意一只你还没捕获过的第 1 世代宝可梦，包括传说的宝可梦。它会以 5 级加入并计入你的图鉴，但不算作一次任务关闭，也不算作一次捕获。插件数据中会把它标记为来自新手礼包。
- **为伙伴增加 500 点经验值，共 3 次：** 每次都会给当时选中的伙伴，你可以分开使用也可以叠加。大约 3 次可以把一只 5 级的小火龙升到 16 级。如果没有伙伴，或伙伴已经是 100 级，则不会消耗次数。

使用任何一项之前都会先让你确认。某一部分一旦用掉，对这次安装来说就永久消失了：更新、重载和更改设置都不会补充。已用完的部分对应的命令会从命令列表中消失。

## 像素图（可选）

在下载像素图之前，每只宝可梦都是彩色的占位徽标。未发现的宝可梦显示为黑色剪影；**未解锁**的只显示一把锁，绝不会显示它的像素图。

如果想看到经典的 96×96 像素图，请前往 **设置 → Sheiko Pokedex → 像素图**，点击对应的 **下载** 按钮。每个分组各有一个按钮：**第 1 世代**（151 只）和 **第 2–4 世代**（目前 100 只；第 3、4 世代发布后会加入这个分组）。按钮只会下载你还没有的像素图，所以更新后可以再次点击。

- **默认关闭。** 不点击按钮就不会下载任何东西。
- **有校验：** 每张图片都必须是尺寸正确的有效 PNG，只有整个分组全部通过校验才会保存。下载细节：[工作原理 → 像素图下载](docs/HOW-IT-WORKS.md#sprite-download)。
- **保存在本地：** 存放在插件的 `sprites/` 文件夹中，里面有自己的 `.gitignore`。
- **想换回徽标，** 在同一个位置点击 **移除像素图**，它会删除这个文件夹。
- **版权归属：** 美术素材属于 Nintendo / Game Freak，不在本插件许可或 PokeAPI 许可的覆盖范围内。**像素图仅供个人使用：请不要提交、分享或再次分发。**

**本仓库及其 Release 永远不会包含宝可梦美术素材，测试会强制保证这一点。** 如果在 `docs/images/` 以外的任何位置提交图片文件、提交任何 96×96 的 PNG（像素图的尺寸），或提交内嵌图片数据，CI 都会失败。如果 `main.js` 包含图片数据，发布工作流也会失败。`docs/images/` 中的截图不包含像素图。

## 隐私

- **绝不写入你的笔记。** 它只在 Sheiko 处理完任务后读取任务的前置属性（frontmatter）；所有图鉴状态都保存在插件自己的 `data.json` 中。
- **下载像素图是唯一的网络请求，** 而且只在你点击按钮时发生。
- **库的枚举：** 启动时插件会从 Obsidian 缓存中读取每个 Markdown 文件的前置属性一次，用来判断哪些任务已经完成（TaskNotes 可以在任意位置把一篇笔记标记为任务）。社区目录的扫描所报告的正是这一点。不会写入或发送任何内容。

## 数据

`src/data/pokedex.ts` 由 `scripts/build_species_data.py` 从 [PokeAPI 的 CSV 数据](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv) 生成。它包含名字、属性、捕获率、每个物种所在的世代、进化关系（以及对应的进化石或贸易道具）和升级招式：第 1–151 号采用《红/蓝》招式表（去掉重复后 989 个），第 152–251 号采用《X/Y》招式表（1,476 个）。不包含任何图片。

- **稀有度**（#1–251）：传说的／幻之宝可梦（11 只）；其余按捕获率划分：≤ 45 为稀有（95 只），≤ 120 为少见（76 只），其余为常见（69 只）。
- **进化方式：** 等级、进化石、普通通信交换（通信石）或贸易道具。携带道具通信交换使用对应道具；亲密度、羁绊值和美丽度使用友情之证；其他所有条件（能力值、时间段、性别……）使用通用的贸易道具。
- **属性** 采用 PokeAPI 当前的数据，因此皮皮是妖精属性，小磁怪是电／钢属性。

重新生成（需要 `pokemon_species`、`pokemon_species_names`、`pokemon_types`、`types`、`pokemon_evolution`、`items`、`pokemon_moves`、`move_names` 和 `moves` 这些 CSV）：

```
python3 -I scripts/build_species_data.py <存放 CSV 文件的目录>
```

## 开发

```
npm install
npm run build   # type-check + bundle to main.js (the release build)
npm run dev     # development build, rebuilds on change; includes the test tools below
npm test        # Node's built-in test runner, obsidian mocked; no network, no real images
npm run lint
```

- **测试工具（仅开发版）：** 用 `npm run dev` 构建的版本会多出一个 **测试工具** 设置项，其中的命令不限次数：给伙伴 500 点经验、给每种进化石和贸易道具各一个、添加任意宝可梦。正式版构建（`npm run build`，发布工作流用的就是它）不包含这些工具，并且有测试会构建正式包并检查这一点。
- **CI：** `.github/workflows/ci.yml` 会在每个提交到 `main` 的 Pull Request 和每次推送到 `main` 时，在 Node 20、22 和 24 上运行构建、lint 和测试。
- **发布：** 推送版本标签（例如 `1.0.1`）会运行 `.github/workflows/release.yml`。它会检查标签与 `manifest.json` 是否一致，执行构建和测试，**在 `main.js` 包含任何图片数据时失败**，然后创建一个名为 `v<tag>` 的草稿 Release，附上 3 个文件。同一个标签的运行会排队逐个执行；如果该标签已经有 Release，则不会重复创建草稿。仓库公开后会添加构建溯源信息。每个版本的说明都在对应的 GitHub Release 页面上。
- 如果你直接把本仓库文件夹当作 Obsidian 测试库打开，它的 `.obsidian/`、`TaskNotes/` 和截图文件夹都已被 git 忽略。

## 已知限制

- **只统计实时关闭。** Obsidian 关闭期间完成的关闭，或从其他设备同步来的关闭，都不会被记录。
- **SLA 目标时间是固定的**，写在 `src/rarity.ts` 中，不会从你的库中读取。
- **新手礼包是每次安装一次，而不是每人一次。** 它和你的图鉴一起记录在插件的 `data.json` 中。全新的 `data.json` 会带有一份完整的新手礼包和一个空图鉴。
- **Sheiko 检查使用了一个 Obsidian 内部 API。** 它读取的 `app.plugins.enabledPlugins` 并不属于公开文档中的 API。

## 支持

尽力而为，不保证响应时间。请在 [GitHub](https://github.com/Ashura-Sheikh/Sheiko-pokedex-plugin/issues) 上反馈问题；Bug 报告和 Pull Request 的说明见 [CONTRIBUTING.md](CONTRIBUTING.md)。开发时对照的版本是 TaskNotes 4.13.8 和 Sheiko Task Lifecycle 0.2.2。

## 致谢与许可

- 宝可梦数据（名字、属性、进化、招式）来自 [PokeAPI](https://pokeapi.co/)。可选的像素图下载自 [PokeAPI 的精灵图仓库](https://github.com/PokeAPI/sprites)。
- 为配合 [TaskNotes](https://github.com/callumalpass/tasknotes) 和 [Sheiko Task Lifecycle](https://github.com/Ashura-Sheikh/Sheiko-obsidian-plugin) 而构建。
- **许可：** [MIT](LICENSE)，© 2026 Sheikh M Sahil。它覆盖本插件自身的代码和文档。
  - 不覆盖宝可梦名称、招式名称或其他宝可梦内容。这些内容属于各自的所有者，本项目未对其授权。
  - 不覆盖由 PokeAPI 衍生的数据，这些数据适用 PokeAPI 自己的许可，全文复述在[第三方声明](#第三方声明)中。
  - 不覆盖像素图。其美术版权属于 Nintendo / Game Freak；PokeAPI 的精灵图仓库也明确说明了这一点（"All image contents within are Copyright The Pokémon Company"）。插件从不内置像素图；你下载的像素图仅供个人使用。

## 第三方声明

`src/data/pokedex.ts`（以及由此生成的 `main.js`）包含根据 [PokeAPI](https://github.com/PokeAPI/pokeapi) 的 CSV 文件生成的数据。按照 PokeAPI 许可的第二项条件，其许可全文复述如下。每个构建出的 `main.js` 末尾也带有同样的声明，因此从 Release 安装的用户同样能看到。

```text
Copyright (c) © 2013–2023 Paul Hallett and PokéAPI contributors (https://github.com/PokeAPI/pokeapi#contributing). Pokémon and Pokémon character names are trademarks of Nintendo.

All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

* Neither the name of PokéAPI nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
