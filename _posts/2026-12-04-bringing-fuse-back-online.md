---
layout: post
title: "Bringing Fuse back online with RestlessMoon"
tags: [Preservation, Personal projects]
---

*Fuse* (Insomniac Games, 2013) was built around four-player co-op. When EA shut down the online servers it used, that co-op went with them. RestlessMoon is my replacement server: with it, Fuse's online play works again on real PS3 hardware.

<!-- more -->

## What it does

RestlessMoon re-implements the parts of EA's **Blaze** server that Fuse talks to: login, user sessions, parties, the friends list, game creation and joining, stats and game reports. Gameplay traffic still goes directly between the consoles, so the server is light enough for a small VPS or a Raspberry Pi.

Tested on two real consoles, at home and over the internet, the following all work:

- Going online, with PSN ticket login
- Parties, the friends list and PSN invites
- Campaign stages and Echelon mode, through to the end of a match
- Host migration, including when the host pulls the cable
- A built-in DNS server, and a web admin site for lobbies, players, bans and live logs

## The tricky part: ProtoSSL

Fuse connects through EA's old *ProtoSSL* library over SSLv3. Rather than modify consoles, RestlessMoon carries its own small SSLv3 implementation and presents a certificate built around a known signature-check flaw in old ProtoSSL versions. The console accepts it as-is.

## What's next

Matchmaking with strangers (quick match and public games), leaderboards as an admin opt-in, a move to .NET 10, and checking the RPCS3 and Xbox 360 versions.

RestlessMoon is an independent, non-commercial preservation project. It's not affiliated with EA, Insomniac or Sony, and it contains no game files, keys or EA/Sony code. You need your own copy of Fuse.

The source is on [GitHub](https://github.com/KazeEternal/RestlessMoon).
