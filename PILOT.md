# A proposed trial of arrival times

[Try the worksheet](https://www.nabil.se/research/afterclass/pilot.html) or open [public/pilot.html](public/pilot.html) in a browser after downloading the project. It works offline. Select **Try practice data** to score a synthetic walk. Choose **Clear** to start a blank sheet.

This is a proposal for a small, controlled walking exercise. No field study has taken place. The immediate question is whether the model predicts cumulative arrivals better than a constant walking speed when the routes and group sizes are known. Even successful results would leave actual seat availability, indoor travel, voluntary adoption and the effects of giving recommendations untested.

## Before collecting counts

1. Discuss the proposed exercise with the university. Confirm arrangements, consent, accessibility and safe checkpoints with the host and volunteers before starting. Participation should be voluntary. Agree beforehand how observations will be handled.
2. Walk the routes to check the start and end points. AfterClass uses approximate entrances. Confirm that the mapped paths and proposed locations match. If they differ, revise the model and save a new worksheet before the trial. A checkpoint is a finish line outside the destination. Nobody needs to occupy a desk.
3. Save a copy of the blank worksheet and note the source commit. The same file contains fixed predictions and a fixed-speed comparison. Give observers blank printed sheets to keep predictions out of view. If possible, use a separate team to run the practice exercise.
4. This version assumes 18 volunteers, six from each origin with the following assignments. Keep groups and checkpoints fixed. A change to this allocation needs a new forecast.

| Start | University Library (UB) | B | G |
| --- | ---: | ---: | ---: |
| H | 3 | 0 | 3 |
| D | 3 | 3 | 0 |
| M | 0 | 3 | 3 |

## During a walk

Use the same start signal for everyone. Allow participants to leave over the first 45 seconds. Everyone walks at a comfortable pace. Have one observer at each destination count participating arrivals only. Count each walker once. At 30-second intervals up to 5 minutes 30 seconds record the cumulative total so far, including arrivals exactly on the boundary. Do not record names, individual times, photos or device identifiers.

Write a zero if nobody has arrived. Leave a missed observation blank. A total cannot drop below an earlier one or exceed six. If people change routes or the test is interrupted, document the deviation without personal details. Keep incomplete or changed trials separate from the planned comparison.

## Reading the results

Enter the three columns of counts in one blank worksheet. Select **Compare counts**, then **Save CSV**. Editing any count clears the result until the worksheet is scored again. The page makes no requests to save counts. Closing it can lose the entries. Save exports outside the repository.

Each row contains one checkpoint and elapsed time. The forecast is the median across 256 simulations. The fixed-speed alternative uses the same routes with a 22.5-second delay and 75 m/min walking speed. Mean absolute error is measured in arrivals. Smaller values mean closer estimates. The interval column records whether the count lies between the 10th and 90th percentiles inclusive. Blank entries stay blank and do not enter either average.

The export marks every row as `synthetic_practice` or `manual_unverified`. A manual label cannot prove observations were collected on campus. Never pool practice rows with trial results. Report missingness and both errors even if the baseline wins. The 33 counts share participants, routes and time, so they cannot be treated as independent field trials. Treat a single walk as a feasibility check.

## Rebuilding

Run `node scripts/pilot.mjs` to regenerate the self-contained page, then `node --test tests/*.test.mjs`. The generator uses the same mapped distances and synthetic travel-time model as the simulator. The practice walk uses its own seed. The scoring code, page template and interaction code live in [pilot](pilot/).
