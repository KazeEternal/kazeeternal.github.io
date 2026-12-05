---
layout: post
title: "Rebuilding this site (with a little help)"
tags: [AI development, Personal projects]
---

My old portfolio was a WordPress page I hadn't touched in years, and the first pass at this one was a Copilot-generated layout that looked like every other developer site. So I started over.

<!-- more -->

The new site borrows its look from **Pond**, the home platform I run for my family: glossy pill buttons, bright gradient banners, cards with coloured edges. On a desktop with a decent GPU you land in a small 3D world instead, and you can drive the whole thing with a controller. That felt right for someone who has spent a career building games and the tools behind them.

## How it's built

- Plain HTML, CSS and JavaScript, hosted on GitHub Pages. No build step for the site itself.
- The 3D view is three.js, loaded only when your browser can handle it.
- Blog posts are Markdown files. GitHub Pages turns them into pages and a JSON list the site reads.
- Trophy stats come from a nightly GitHub Action that pulls from Steam, PlayStation and Xbox.

## Working with an AI assistant

I paired with an AI coding assistant for a lot of this, the same way I've been using one on RestlessMoon. I'll write more about that, because the interesting part isn't that it can write code. It's how the job shifts toward describing intent, reviewing carefully, and knowing when to say no.

More soon.
