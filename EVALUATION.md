# What changes when the audience stands?

A plan passes when **all four** wheelchair spaces have a clear view of **both** target rectangles in **both** crowd postures. Any contact fails that target, even along an edge. The metric is intentionally strict. It measures modeled occlusion. There is no measured threshold for understanding sign language here.

Run `npm run evaluate` with Node.js 24. [The experiment](evaluation.mjs) uses deterministic synthetic halls. It needs no network or rendering engine.

Every plan below allows for three kinds of movement at once. Each presenter can drift 10 cm to either side of a mark. Each guest can be up to 2 cm taller than entered and sway 3 cm to either side. These allowances are illustrative and need on-site checks.

## A decision an event crew can reproduce

Open Graduation hall. All four spaces initially fail at least one check. The wheelchair pairs sit in rows B and E, three rows apart. Rows A and D have the same spacing.

| New volunteers | Rows B and E, original marks | Rows B and E, movable marks | Rows A and D, movable marks |
|---|---:|---:|---:|
| None | 14 empty | 9 empty | **5 empty** |
| Up to 4 | 10 empty, 4 volunteers | 5 empty, 4 volunteers | **1 empty, 4 volunteers** |
| As many as needed | 4 empty, 10 volunteers | 1 empty, 13 volunteers | **0 empty, 6 volunteers** |

The best rows for each distance between the outer and aisle pairs all keep 72 places.

| Rows apart | 1 | 2 | 3 | 4 | 5 |
|---|---:|---:|---:|---:|---:|
| Rows | A and B | A and C | A and D | A and E | A and F |
| Seated volunteers | 2 | 4 | 6 | 8 | 10 |

Greater distance costs more volunteers. The table leaves that choice to the venue and its guests.

## When a volunteer stands

Keep every ticket, wheelchair row, empty place and motion allowance. For A and D, switch the speaker to 0.89 m right and the interpreter to 1.90 m left. If A5, A7, B5 and B7 agree to sit with C6 and C7, all of A6, A8, B6 and B8 can stand together. Keeping the original stage order lets A6 and B6 stand with three new requests. A withdrawal at C6 or C7 requires changing the seating constraints.

The backup search discards any pair of marks requiring a new empty place or a locked seat. For a selected withdrawal and standby limit, it covers as many original agreements as possible, then minimizes new requests and movement. The order filter runs before equivalent positions are grouped. On both graduation layouts the evaluation checks every volunteer at every integer standby limit against direct enumeration, with and without the order filter.

Across the 96 synthetic halls, the primary plans with movable rows and marks required 671 seated agreements. Each was withdrawn separately. Every withdrawal broke a view. One preselected backup per hall could cover **249 of 671** cases. Choosing the marks after identifying the seat covered **260 of 671** with unlimited standby requests. The other 411 cases had no replacement within these constraints. Both searches allow switching stage order.

For each resulting obstruction, the checker recovers a specific body position, height and point on the target from the intersection calculation. A separate segment predicate checks that the ray hits that body. The ring on the diagram identifies one possible contact. Orange samples can come from different poses.

**When a ticket cannot change.** Lock D6 so its guest is free to stand. None of the 67,962 mark pairs clears every view in rows B and E. The closest plan clears seven of eight views with 2 empty seats and 7 volunteers. E6 loses the speaker and keeps the interpreter. Moving the pairs to rows D and A clears everything with all 72 places and 9 volunteers.

**When the viewers change.** With eye levels of 1.12, 1.25, 1.06 and 1.22 m in B1, B12, E6 and E7 order, the plan made for 1.16 m fails. Replanning needs 1 empty seat and 12 volunteers.

## Matched comparisons

We crossed row count (5, 7, 9), seats per side (4, 6), aisle width (1.25, 1.75 m), platform height (0.45, 0.80 m), eye level (1.06, 1.22 m) and standing height (1.68, 1.88 m). Wheelchair pairs start in row B and the second row from the back. None of the 96 halls is clear at the start. Row changes must keep the pairs at least as far apart as before.

Fixed marks have no plan in two halls because a companion or wheelchair space is in the way. Totals cover the 94 halls that every strategy solves.

| Strategy | Empty seats | Volunteers | Halls with no empty seat |
|---|---:|---:|---:|
| Fixed marks, no volunteers | 1,523 | 0 | 0 |
| Movable marks, no volunteers | 958 | 0 | 0 |
| Movable marks and rows, no volunteers | **550** | 0 | 0 |
| Fixed marks, volunteers | 480 | 1,043 | 16 |
| Movable marks, volunteers | 250 | 1,075 | 16 |
| Movable marks and rows, volunteers | **100** | **648** | **52** |

Without volunteers, moving marks avoids 37.1% of the empty seats and moving rows as well avoids 63.9%. The gain depends on where the wheelchair pairs start. These counts compare choices inside one model. They give no estimate of consent rates or performance against commercial software.

**Exact plans are fragile.** Plan the same 96 halls for motionless people of exactly the entered height, then add one kind of movement. With 10 cm of stage drift, none stays clear. With 1 cm of sway, none stays clear. With 2 cm of extra height, 15 do. The shortest move often leaves a mark right beside an obstruction, so the allowances are part of the search.

**Changing an accepted plan.** Accept a plan, then raise the height buffer to 5 cm while keeping earlier suggestions. All 96 halls can be replanned. The planner identifies 86 volunteers and 46 empty seats that no longer protect any view and returns them to standard seating.

## What was checked

- **Optimal choice.** On Graduation hall, every one of 67,962 mark pairs was scored without grouping, for rows B and E and for rows A and D. Both minimum costs match the planner.
- **No idle assignments.** In every plan and every replan, releasing any one suggested seat breaks at least one view.
- **Separate ray test.** A second predicate traced 5,018,112 rays through the movable-mark and movable-row plans. Each guest had their own height and sideways position within the allowance. No ray was blocked.
- **Sweep test.** Fixed bodies were sampled inside the height and sway range for 30,000 random rays. All 2,264 blocked rays were also reported by the continuous check. One targeted case passes at the lowest and highest head position and is blocked in between.

The ray and sweep tests use separate formulas with the same body sizes and coordinates. They cannot validate those assumptions.

## How the solver works

[Geometry](src/engine.js) uses one eye point per space. The face measures 18 × 20 cm and the signing area 64 × 68 cm, centered 1.61 and 1.38 m above the stage. Drift widens both rectangles. A head is an ellipsoid with radii 10.5, 13.5 and 10.5 cm over an elliptical torso with horizontal radii 21.8 and 12.9 cm. The height buffer sweeps the head vertically and sway sweeps the whole body sideways. These dimensions are modeling assumptions.

At each depth the rays from the eye fill a rectangle. The nearest point to a potential blocker changes formula only when the rectangle crosses a body axis or torso boundary. On each interval the squared scaled distance is quadratic, so the algorithm checks its constrained minimum. The 13 × 13 screen map illustrates the outcome. The verdict covers the continuous target.

[Planning](src/planner.js) tests speaker marks within ±1.20 m and interpreter marks within ±2.70 m in 1 cm steps, preserving 1.10 m between them plus both drift allowances. It groups marks by which seats block in each posture and keeps the least movement for each admissible pair of groups.

A seated obstruction forces an empty seat. A standing-only obstruction can use a volunteer instead. A clash with a locked ticket, manual agreement, companion or wheelchair space rules out a placement. The solver minimizes net empty seats, then net volunteers, then movement. Earlier suggestions stay while they still protect a view. Manual decisions never change.

For wheelchair rows, the same search runs for every pair of outer and aisle rows used on both sides. Columns stay fixed. If no complete plan exists, the solver drops as few of the eight views as possible and names them. Optimality applies to this grid, these symmetric row choices and interchangeable volunteers.

## What a venue still needs to check

[US Access Board section 221.2.3](https://www.access-board.gov/ada/chapter/ch02/) asks for wheelchair spaces at varying distances, with an exception for some rooms of 300 seats or fewer. [Section 802](https://www.access-board.gov/ada/chapter/ch08/) distinguishes seated and standing sightlines. [US ticketing guidance](https://www.ada.gov/resources/ticket-sales/) says venues should not steer people with disabilities to particular locations. The row comparison therefore shows the distance each option keeps and asks for the guests' agreement. [UN Geneva's interpreting guidance](https://www.ungeneva.org/sites/default/files/2023-01/Sign-language-interpretation.pdf) adds distance, lighting and reciprocal visibility. The 10 m prompt is advisory. The solver does not certify compliance.

The model assumes a flat floor with two regular seating blocks, four wheelchair spaces, adjacent seated companions and common baseline heights per posture. It excludes structural obstructions, chairs as obstacles, onstage occlusion, hats, raised phones, forward movement and routes. The render is illustrative. Before opening, measure the site, confirm agreements, review lighting and signing distance with the interpreter, and rehearse from each space. No user study or field validation has been conducted.
