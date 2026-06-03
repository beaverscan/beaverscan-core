# About BeaverScan

Last updated: 2026-06-03

## What is BeaverScan?

BeaverScan is a free, browser-based analysis tool for [Timberborn](https://timberborn.net), the city-building survival game by Mechanistry.

It answers the questions your colony throws at you: Why is food running out? Will we survive the next drought? What collapsed the power grid? BeaverScan reads your save file and gives you a visual dashboard with answers.

Key things BeaverScan does:

- **Production balance** — shows which goods are in surplus, which are in deficit, and which buildings are idle.
- **Drought survival projection** — calculates how many days of water and food reserves you have under different drought scenarios.
- **Power network analysis** — maps your mechanical power networks and identifies generators at risk of going offline in a drought.
- **Postmortem** — if your colony has died, reconstructs a timeline and proposes the most likely cause.
- **Share your colony** — generates a public link with a preview image you can post to Reddit, Discord, or share with friends.

## Privacy first

BeaverScan parses your `.timber` file entirely in your browser. The raw save file is never sent to our servers. All computation happens locally.

If you choose to share a colony, we upload a derived, privacy-reduced version of the analysis results — not the raw save file. Settlement names and timestamps are omitted by default. You can inspect exactly what is included in the Share dialog before confirming.

The derivation logic is open source and auditable (see below).

## Open source

The analysis engine, parser, and frontend are open source under the MIT license:

**https://github.com/dinacode/beaverscan-core**

The MIT license is the same licence used by Mechanistry's official modding toolkit, which aligns with the Timberborn modding community's culture of open collaboration.

Contributions are welcome. If you find a bug, notice that a building is missing from the catalog, or want to add support for a new game version, open an issue or pull request.

## Not official

BeaverScan is an independent fan project. It is not affiliated with, endorsed by, or sponsored by Mechanistry.

Timberborn is a registered trademark of Mechanistry sp. z o.o.

## Who made this?

[[TODO: Decide how you want to identify yourself here. Options: (a) your real name, (b) a pseudonym/handle you use publicly in the Timberborn community, (c) something generic like "an independent developer and Timberborn fan". This is your choice — insert whichever you prefer. The legal notice (/legal) requires the real operator identity for compliance, but this About page is the public-facing description and can use whatever attribution feels right.]]

## Contact

For bug reports and feature requests: open an issue on GitHub at https://github.com/dinacode/beaverscan-core

For legal, privacy, or takedown requests: **[[TODO: contact email]]**
