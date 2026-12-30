# Rowlight

Can a wheelchair user still see the interpreter when the room stands up? Rowlight helps event crews test a seating plan, move two stage marks and print the exact seat assignments needed for a clear view.

![Graduation hall with the four spectators obstructing the view from E6 highlighted in orange](docs/venue.png)

## Try a standing ovation

1. Open **Seat view** at E6 in Graduation hall. Switch between seated and standing. Select the interpreter to see which parts of the signing area disappear.
2. Choose **Find a clear view**. Keep ±10 cm of movement and try zero volunteers. Moving the marks reduces empty places from 14 to 9. With 11 volunteers, all 72 places can remain available in this model.
3. Preview **Before** and **Proposed**. Apply, check what happens if D6 stands, then export a crew sheet. Confirm the plan on site with the people using it.

![View from E6 after shifting both stage marks and assigning seated volunteers](docs/review.png)

## Run locally

Use Node.js 24. Run `npm ci` and `npm run dev`. Use `npm run build` to make a self-contained `dist/index.html` that opens offline in a desktop browser. WebGL 2 enables 3D. The seating map and solver also work without it. No API key or account is required.

Run `npm run evaluate` for the [96 simulated halls, direct enumeration and limitations](EVALUATION.md). This is a flat-floor planning tool. Geometry alone cannot verify signing legibility, accessibility compliance or real audience behavior.

Built with Three.js, Lucide, DM Sans and Manrope. OpenAI Codex assisted with research, design, implementation, testing and documentation. See [license](LICENSE).
