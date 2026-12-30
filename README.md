# Rowlight

Can a wheelchair user still see the interpreter when the room stands up? Rowlight helps event crews test a seating plan, compare the least disruptive fixes and print the seat assignments needed for a clear view.

**[Open Rowlight](https://cs113062273-bot.github.io/United-Hacks-V8/)** in a desktop browser. No account needed.

![Graduation hall with the four spectators obstructing the view from E6 highlighted in orange](docs/venue.png)

## Try a standing ovation

1. Select **Graduation hall** from the venue menu to load a fresh example. Open **Seat view** at E6 and switch between seated and standing. Four guests hide the speaker and the interpreter.
2. Choose **Find a clear view**. Moving the two stage marks keeps 71 of 72 places and needs 13 guests to stay seated. Rowlight also checks other wheelchair rows. Rows A and D keep all 72 places with 6 volunteers, and the pairs stay three rows apart.
3. Open **Wheelchair rows** to compare every distance, or set volunteers to zero. The current rows then need 9 empty seats, rows A and D need 5.
4. Preview **Before** and **Proposed**, apply, then open **Rehearse this plan** to see which view fails first if guests are taller than planned.
5. Lock D6 in the original layout and plan again. No stage marks clear every view, so Rowlight shows the seven of eight views it can save and the rows that would clear all of them.
6. Export the crew sheet. It lists the moves, the seated volunteers each view depends on and what to do when one declines.

![Proposed plan seen from D6 with the speaker and interpreter in clear view](docs/review.png)

## Run locally

Use Node.js 24. Run `npm ci` and `npm run dev`. Use `npm run build` to make a self-contained `dist/index.html` that opens offline in a desktop browser. WebGL 2 enables 3D. The seating map and solver also work without it. No API key or account is required.

Run `npm run evaluate` for the [96 simulated halls, direct enumeration and limitations](EVALUATION.md). This is a flat-floor planning tool. Geometry alone cannot verify signing legibility, accessibility compliance or real audience behavior.

Built with Three.js, Lucide, DM Sans and Manrope. OpenAI Codex and Claude assisted with research, design, implementation, testing and documentation. See [license](LICENSE).
