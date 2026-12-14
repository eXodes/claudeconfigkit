# Changelog

## [0.4.1](https://github.com/eXodes/claudeconfigkit/compare/v0.4.0...v0.4.1) (2026-12-14)


### Bug Fixes

* **ask,tree:** hold batch proposal actions until the turn ends, name failed tool calls and expose the selected tree row ([#44](https://github.com/eXodes/claudeconfigkit/issues/44)) ([8556a17](https://github.com/eXodes/claudeconfigkit/commit/8556a177cbc66e8195845794d584bf2906a4d407))
* **home:** show a spinner while an action runs ([#41](https://github.com/eXodes/claudeconfigkit/issues/41)) ([a901abb](https://github.com/eXodes/claudeconfigkit/commit/a901abb7ee4a3fa8689f7e81eeea173568f9cacb))
* **skills:** publish live from the release commit when a fork has no release or tags ([#40](https://github.com/eXodes/claudeconfigkit/issues/40)) ([3f30075](https://github.com/eXodes/claudeconfigkit/commit/3f30075520e4235fa6519fd7f4451116314329a4))

## [0.4.0](https://github.com/eXodes/claudeconfigkit/compare/v0.3.0...v0.4.0) (2026-12-11)


### Features

* **design:** layer identity and a stronger DESIGN.md ([#29](https://github.com/eXodes/claudeconfigkit/issues/29)) ([3f20df3](https://github.com/eXodes/claudeconfigkit/commit/3f20df37d29e75ef78ee9c87d0566197f715de17))
* **effective:** soft winner fill, per-line owners in the expanded row, slide ([#32](https://github.com/eXodes/claudeconfigkit/issues/32)) ([9c60863](https://github.com/eXodes/claudeconfigkit/commit/9c608631672e820039f2387a054f818bc65153fa))
* **map:** follow source relationships, fold plugin contents and animate the map ([#33](https://github.com/eXodes/claudeconfigkit/issues/33)) ([2c2eb86](https://github.com/eXodes/claudeconfigkit/commit/2c2eb8634d90690af99778cbd3dc5d6802fffa63))
* **pages:** layer marks and motion on Overview, Timeline, Ask and Preferences ([#35](https://github.com/eXodes/claudeconfigkit/issues/35)) ([91edeb5](https://github.com/eXodes/claudeconfigkit/commit/91edeb5b7315f9bd5cb3a3443f58bcd8401aa8f7))


### Bug Fixes

* **home:** layer marks say applies from in the tree and stored in in the inspector ([#37](https://github.com/eXodes/claudeconfigkit/issues/37)) ([c9f4969](https://github.com/eXodes/claudeconfigkit/commit/c9f4969ad72884a78b936ce49bec41103ba32d32))
* **plugins:** toggle a plugin at user scope ([#31](https://github.com/eXodes/claudeconfigkit/issues/31)) ([7612af4](https://github.com/eXodes/claudeconfigkit/commit/7612af4ada6c4d2398c23f2328245c232266138a))
* **ui:** Find config in the sidebar, Title Case kinds, pointer cursors and uppercase group labels ([#36](https://github.com/eXodes/claudeconfigkit/issues/36)) ([fb68d4e](https://github.com/eXodes/claudeconfigkit/commit/fb68d4ebea2a904792064d72d453d0a1addc2dfd))

## [0.3.0](https://github.com/eXodes/claudeconfigkit/compare/v0.2.0...v0.3.0) (2026-12-09)


### Features

* **effective:** show the applied value instead of conflict flags ([#21](https://github.com/eXodes/claudeconfigkit/issues/21)) ([c085b77](https://github.com/eXodes/claudeconfigkit/commit/c085b7703ad1b99fd9476007c84d0309fc0f05c3))
* **inspector:** show details for every item kind ([#26](https://github.com/eXodes/claudeconfigkit/issues/26)) ([d67bb3c](https://github.com/eXodes/claudeconfigkit/commit/d67bb3c32e2be26caea69d495fb27b1c6bc8adad))
* **tree:** show and toggle what each project actually loads ([#25](https://github.com/eXodes/claudeconfigkit/issues/25)) ([38b904c](https://github.com/eXodes/claudeconfigkit/commit/38b904c29a3eed100befd3c53d6032dfe3fd4ffa))


### Bug Fixes

* **landing:** open the installed app and refresh stale copy ([#23](https://github.com/eXodes/claudeconfigkit/issues/23)) ([d7953d1](https://github.com/eXodes/claudeconfigkit/commit/d7953d1e8fd3e7d9c99d3227c87935754c8e01ed))
* transparent screenshot, self-updating bundle badge, publish without gh ([#24](https://github.com/eXodes/claudeconfigkit/issues/24)) ([b2f7586](https://github.com/eXodes/claudeconfigkit/commit/b2f75869321de999ca15ef7e8ba328437866dc5b))
* **tree:** align plugin labels and group chevron gap ([#27](https://github.com/eXodes/claudeconfigkit/issues/27)) ([94843b1](https://github.com/eXodes/claudeconfigkit/commit/94843b17a625a6c47c3cc48293cbdbec1b6228d5))
* **tree:** start collapsed and label the toggle from what is open ([#28](https://github.com/eXodes/claudeconfigkit/issues/28)) ([e578ba2](https://github.com/eXodes/claudeconfigkit/commit/e578ba23e7f399b4a11739f6327597ecc517f22f))

## [0.2.0](https://github.com/eXodes/claudeconfigkit/compare/v0.1.0...v0.2.0) (2026-12-07)


### Features

* **design:** design system, motion and UI polish ([#18](https://github.com/eXodes/claudeconfigkit/issues/18)) ([67f9aea](https://github.com/eXodes/claudeconfigkit/commit/67f9aeaeb1150d923ae270c650bd3e640ecde963))
* **editor:** typed inputs for settings.json keys ([#20](https://github.com/eXodes/claudeconfigkit/issues/20)) ([fc1702f](https://github.com/eXodes/claudeconfigkit/commit/fc1702f930beeed2e217f4b9d08f9efd500595fa))
* Home view improvements ([#12](https://github.com/eXodes/claudeconfigkit/issues/12)) ([071f97d](https://github.com/eXodes/claudeconfigkit/commit/071f97d9db58d652630b984e1ba57a465e4e9806))
* **home:** one tree node per plugin, with shared on/off state ([#17](https://github.com/eXodes/claudeconfigkit/issues/17)) ([5c65e50](https://github.com/eXodes/claudeconfigkit/commit/5c65e50cb0aba8a1ece211e37499b880d5b750e8))
* **map:** column-flow map with trace, search and conflict highlighting ([#15](https://github.com/eXodes/claudeconfigkit/issues/15)) ([079855a](https://github.com/eXodes/claudeconfigkit/commit/079855aad9f4ff3d59be68915d2680e869d54cb7))
* **map:** project lens with inherited and disabled items ([#16](https://github.com/eXodes/claudeconfigkit/issues/16)) ([d57b636](https://github.com/eXodes/claudeconfigkit/commit/d57b636be9638b0d9fb80f9826d8cecf70582342))
* preferences tabs and standard form fields ([#13](https://github.com/eXodes/claudeconfigkit/issues/13)) ([6ba9fe0](https://github.com/eXodes/claudeconfigkit/commit/6ba9fe056f178356dc11c33235806093b814408d))
* richer Ask Claude, grouped approvals and full connector coverage ([#10](https://github.com/eXodes/claudeconfigkit/issues/10)) ([ddc0e1c](https://github.com/eXodes/claudeconfigkit/commit/ddc0e1cbeebe2dc3202cf3d71a842ec52402a3d6))


### Bug Fixes

* declare capabilities on publish and simplify publishing for forks ([#19](https://github.com/eXodes/claudeconfigkit/issues/19)) ([fe38020](https://github.com/eXodes/claudeconfigkit/commit/fe380209e31302220ffa841e1c5e5ef24dfe824b))
* **home:** keep manual tree toggles across refreshes ([#14](https://github.com/eXodes/claudeconfigkit/issues/14)) ([fb1504a](https://github.com/eXodes/claudeconfigkit/commit/fb1504adef69f8bf1f1b9a4a51104aacb304b2cc))

## 0.1.0 (2026-12-06)


### Features

* ClaudeConfigKit v1: config viewer, editor and time machine ([176e21c](https://github.com/eXodes/claudeconfigkit/commit/176e21c4e154b0ebbb746bd7279e6a9be09582f2))
* project names, labels and hiding, worktree exclusion, releases and MIT license ([#3](https://github.com/eXodes/claudeconfigkit/issues/3)) ([9b70236](https://github.com/eXodes/claudeconfigkit/commit/9b7023680ef4f11bf64003b0edba5e0f823e0c95))
* **ui:** warm design system, home health overview and cmd+k quick open ([#2](https://github.com/eXodes/claudeconfigkit/issues/2)) ([b9cf499](https://github.com/eXodes/claudeconfigkit/commit/b9cf4997f58a035e7cc28001ee23f79eb90cb05d))
