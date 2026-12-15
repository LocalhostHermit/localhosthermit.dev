---
title: Almost Arc
site: https://almostarc.net
repo: https://github.com/LocalhostHermit/Almost-Arc
description: Makes Zen Browser look and behave like Arc.
weight: 2
---
Almost Arc is a free mod that makes [Zen Browser](https://zen-browser.app) look and feel almost like Arc: a centered URL pill, a toolbar tinted to each page, Arc's pop-out sidebar, and Arc-style Picture-in-Picture. It's built and tested on Zen 1.24.1b (Firefox 159) on macOS 13 or later. Linux mostly works; Windows isn't supported.

## Features
- **Arc's toolbar:** the toolbar is the top of the page card, and takes the color of each page's top edge once it loads.
- **Centered URL pill:** sized to the address, with the domain bright and the path dimmed. Click it for Zen's floating address bar, like Arc's command bar.
- **Arc's sidebar:** frosted essentials tiles, and a compact mode where the sidebar pops out full height.
- **Auto Picture-in-Picture:** a playing video pops out when you switch tabs, minimize, or switch desktops or apps, and goes back when you return. Arc's PiP controls come with it, and you can fling the window into a corner.
- **Cmd+Z for tabs and themes:** reopens closed tabs, puts moved, pinned or unpinned tabs back, and undoes theme changes, with safeguards so it only undoes what you did.
- **Arc's color wheel and saved themes** in Zen's space theme picker. Saved themes can be exported and imported between computers.
- **Peeks like Arc:** links opened as a peek get their own small toolbar.
- **Easels:** a tab to draw and write in, with a pen, text, shapes, arrows and undo. It saves as you draw.
- **Updates from inside Zen:** a bar with an **Update** button when a new version is out.

## Install
On a Mac, download the installer (**Almost-Arc-for-Zen-X.Y.Z.pkg**) from the [latest release](https://github.com/LocalhostHermit/Almost-Arc/releases/latest) and open it. It isn't signed by Apple yet, so the first time, allow it under **System Settings → Privacy & Security → Open Anyway**. If Zen isn't installed, the installer downloads the official Zen first.

With Homebrew:

```bash
brew install localhosthermit/tap/almost-arc
almost-arc install
```

It also installs with [Sine](https://github.com/CosmoCreeper/Sine), or from the repo with `./install.sh`, which also works on Linux. Removing it puts everything back, including Zen's own icon.

The [README](https://github.com/LocalhostHermit/Almost-Arc#readme) covers every setting, the undo safeguards and the known limitations. Almost Arc is licensed under the MPL 2.0, and isn't affiliated with Zen, The Browser Company or Arc.
