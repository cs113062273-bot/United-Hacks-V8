# What changes when the audience stands?

A plan passes when **all four** wheelchair spaces have a clear view of **both** target rectangles in **both** crowd postures. Any intersection fails that target, even along an edge. The metric is intentionally strict. It measures modeled occlusion. There is no measured threshold for understanding sign language here.

Run `npm run evaluate` with Node.js 24. [The experiment](evaluation.mjs) uses deterministic synthetic halls. It needs no network or rendering engine.

## A decision an event crew can reproduce

Open Graduation hall with a 10 cm allowance on each side of each stage mark and a +2 cm crowd height buffer. Both allowances are illustrative and require on-site verification. All four spaces initially fail at least one check. Changing the volunteer budget changes the answer.

| New volunteers available | Empty with original marks | Empty with movable marks | Speaker / interpreter, meters from center |
|---|---:|---:|---|
| 0 | 14 | 9 | −0.49 / +0.95 |
| 4 | 10 | 5 | −0.49 / +0.95 |
| No cap | 3 with 11 volunteers | 1 with 12 volunteers | −0.90 / +1.35 |

Negative is left when facing the stage. On this example, the planner reduced 67,962 valid pairs of marks to 396 pairs of obstruction profiles. Direct enumeration without grouping found the same minimum cost. Releasing any single new assignment at those chosen marks breaks at least one check in each of the six plans.

**When the answer changes.** Lock D6 and D7 so their guests are free to stand. No allowed mark pair clears every view. With those locks removed, change eye levels from 1.16 m to 1.12, 1.25, 1.06 and 1.22 m in B1, B12, E6 and E7 order. The original 12-volunteer solution fails. Replanning keeps all places with 13 volunteers.

## Matched comparisons

We crossed row count (5, 7, 9), seats per side (4, 6), aisle width (1.25, 1.75 m), platform height (0.45, 0.80 m), eye level (1.06, 1.22 m) and standing height (1.68, 1.88 m). Other settings follow Graduation hall with both movement and height buffer set to zero for this table. All 96 halls start with at least one obstruction. All six strategies pass the full check in all 96 after intervention. Counts below are **totals across halls**. A hold leaves one seat empty, a volunteer keeps it occupied by agreement.

| Strategy | Holds | Volunteers | Halls with zero holds |
|---|---:|---:|---:|
| Fixed marks, no volunteers | 1,447 | 0 | 0 |
| 1 cm grid, no volunteers | 809 | 0 | 0 |
| 1 cm grid, up to four volunteers | 448 | 366 | 2 |
| Fixed marks, uncapped | 312 | 1,135 | 20 |
| 30 cm grid, uncapped | 150 | 997 | 24 |
| 1 cm grid, uncapped | **110** | **976** | **24** |

With zero volunteers, changing marks saved 638 seat holds (44.1%) relative to fixed marks. These comparisons isolate algorithm choices within the same model. They give no estimate of demand, consent rates or performance against commercial software.

**Two ways to get a misleading pass**

- Replace each rectangle by its center point. The optimizer clears every center in all 96 cases. All 96 plans still have some occlusion in the signing area and some on the face, potentially for different viewers. A small edge contact counts as a failure.
- Optimize for stationary presenters, then widen both targets by 10 cm on each side. None of the 96 fine-grid plans passes unchanged. Choosing the shortest move among tied plans can leave a mark very close to an obstruction boundary. Replanning for that movement clears 96/96 at a total of 138 holds and 1,098 volunteers. The 30 cm grid uses 180 and 1,130 under the same allowance.

## Rehearsing height changes

Keep ±10 cm of lateral movement. First solve with no height buffer and no volunteer cap. Freeze the seats and stage marks, then test each plan with progressively taller crowds. Only 9 of 96 plans still pass at +1 cm, 8 at +2 cm and 4 at +5 cm. Strict edge contact counts as failure. These counts describe sensitivity to model inputs. They cannot estimate real-world failure rates.

Solve again with a +2 cm height buffer. All 96 pass within that range. The trade-off across the suite is 198 empty seats and 1,079 volunteers, compared with 138 empty seats and 1,098 volunteers at zero buffer. With no volunteers and a +2 cm buffer, fixed marks conflict with protected seat B7 in two cases. On the 94 cases where both methods work, moving marks reduces holds from 1,500 to 919 (38.7%).

In Graduation hall the uncapped choices are 72 places and 11 volunteers at +0 cm, 71 and 12 at +2 cm, 70 and 11 at +5 cm, and 70 and 11 at +8 cm. A wider buffer can change the marks and which guests need to stay seated. Rehearsing the default +2 cm plan in 1 cm increments first detects contact at +3 cm. C7 clips the signing area for E7 at just one of 625 display points. This says nothing about whether a person could understand the interpreter.

**Independent calculation within the model.** A finite-segment predicate checked a 33 × 33 grid per target for both postures and four spaces in three uncapped fine-grid runs. The first two have no height buffer and test stationary and moving targets. The third uses moving targets and a +2 cm buffer with mixed spectator heights at 0, 1 and 2 cm above baseline. It found zero blocked samples on 5,018,112 rays. This cross-check shares the same assumed bodies and coordinates. It cannot validate those assumptions or prove the absence of contact between samples.

## How the solver works

[Geometry](src/engine.js) uses one eye point per space. The face measures 18 × 20 cm and the signing area 64 × 68 cm, centered 1.61 and 1.38 m above the stage respectively. Horizontal movement sweeps each rectangle into a wider rectangle. A head is an ellipsoid with radii 10.5, 13.5 and 10.5 cm over an elliptical torso with horizontal radii 21.8 and 12.9 cm. The buffer sweeps each non-wheelchair spectator's head vertically from the entered height to that height plus the buffer. The torso extends to its highest modeled shoulder level. A targeted test includes a ray missed by both endpoint ellipsoids that hits at an intermediate height. These dimensions are modeling assumptions. Body shape stays fixed when height changes.

At each depth the rays from the eye fill a rectangle. The nearest point to a potential blocker changes formula only when the rectangle crosses a body axis or torso boundary. On each interval the squared scaled distance is quadratic. The algorithm checks its constrained minimum for a head or torso intersection. The 13 × 13 screen map illustrates the outcome. The optimizer checks the continuous target.

[Planning](src/planner.js) tests speaker marks within ±1.20 m and interpreter marks within ±2.70 m, preserving 1.10 m horizontal separation plus both movement allowances. It groups marks by which seats block in each posture and keeps the least movement for each admissible pair of groups. Moving a spectator cannot uncover an untested blocker because the algorithm records every intersecting body along the path.

A seated intersection forces a hold. A standing-only obstruction can instead use a volunteer. Combining across all views counts each seat once. A clash with a locked ticket, retained seated agreement, companion or wheelchair space excludes a placement. Among feasible plans the solver minimizes added holds, new volunteers and total absolute movement in that order. This optimality applies to the specified grid, fixed existing assignments and interchangeable new volunteers. Previously suggested assignments stay fixed until the operator explicitly enables reassignment. Manual decisions remain protected.

## What a venue still needs to check

[US Access Board section 802](https://www.access-board.gov/ada/chapter/ch08/) distinguishes seated and standing sightlines. [UN Geneva's interpreting guidance](https://www.ungeneva.org/sites/default/files/2023-01/Sign-language-interpretation.pdf) adds distance, lighting and reciprocal visibility. The 10 m prompt is advisory. The solver does not optimize distance or certify compliance. [Hudson and Westlake](https://www.researchgate.net/publication/334521360_Simulating_Human_Visual_Experience_in_Stadiums) describe projected visibility analysis. The experiment here studies changes to stage marks and seating agreements.

The model assumes a flat floor with two regular seating blocks, four fixed wheelchair spaces, adjacent seated companions and common baseline heights per posture with independent upward variation within the chosen range. It excludes structural obstructions, chairs as obstacles, onstage occlusion, head turns, raised phones, forward movement and routes. The render is illustrative. Before opening, measure the site, confirm agreements, review lighting and signing distance with the interpreter, and rehearse from each space with attendees. No user study or field validation has been conducted.
