# Campus data and experiment

## What the model represents

The campus sits in Växjö, Sweden. The [university campus map](https://moodle.lnu.se/pluginfile.php/10106491/mod_resource/content/1/Karta_vaxjo_campus.pdf), [booking information](https://www.lnu.se/en/student/during-your-studies/bookable-work-places/) and [library study zones](https://www.lnu.se/en/library/about-the-library/study-environment/) provide context. Check the university's own services for actual spaces and access rules.

A fixed seed produces the same synthetic students across strategies. With mixed departures, the model cycles through K, H, M, D and N. Each student leaves during the first 45 seconds after noon and walks at 60–90 m/min. The designated fraction who follow advice is rounded to a whole person. A fixed shuffle sets the order, including assignment tie breaks. Others choose the nearest open destination.

| Scenario | Library (UB) | B | G |
| --- | ---: | ---: | ---: |
| Quiet | 50 | 30 | 40 |
| Typical | 35 | 21 | 28 |
| Exam week | 20 | 12 | 16 |

All values are hypothetical starting vacancies. A closure removes every modeled seat at one site. Individual study and group-room capacities are treated as interchangeable for this experiment. It does not model usage rules, bookings, actual class changes, indoor walking, stairs, temporary barriers or accessibility.

The shared strategy picks the largest open pool once. The nearest strategy minimizes each person's walk independently. The coordinated strategy builds a rectangular matrix of walking distances to individual slots, in decimetres. It uses the Hungarian algorithm to minimize total walking distance assuming everyone follows advice. If demand exceeds capacity, overflow slots cost the walk to the nearest open building. After adoption decisions, actual arrivals compete in time order. Advice confers no priority. Students who miss a seat do not try a second time. Mean distance includes every first walk, even an unsuccessful one.

The map counts current arrivals in Student routes mode. Final demand shows all students sent to each building compared with its original vacancies. The sidebar always compares final outcomes. Simulation results are conditional on this one cohort. A single run does not estimate a population effect.

## Planning a break

The planner models a separate visitor or group leaving at noon. The six scenario settings describe the surrounding crowd. Choosing a study stop does not change the crowd, place a reservation or contribute another arrival. The visitor picks a starting building, next class, break length, type of space, walking speed and early arrival buffer. There is no timetable connection.

Each option uses two walks on the same undirected campus graph as the simulation. The second follows the route from the next class to the study building in reverse. Each leg rounds up to whole minutes. Study minutes equal the break length minus both walks and the early arrival buffer, with a lower bound of zero. Indoor travel, checking in, searching for a seat and trying a second location take no time in this calculation.

For each building the planner evaluates the 256 noon forecast samples at the estimated arrival minute. It checks the fixed illustrative seating order for a matching desk. Quiet accepts quiet or silent rooms. Pairs need neighboring desks in the same row and on the same side of the aisle in a social room. Teams of three need three places in one social room. Buildings B and G have no assigned noise zones.

In this model nobody leaves. A seat with zero-based order *k* remains free when at most *k* new students have been seated. For a pair the smaller of the two orders determines the last count at which both remain open. The room that remains suitable longest therefore covers every simulated arrival count in which any room in that building is suitable. This shortcut depends on the fixed fill order and makes no claim about real seating behavior.

Expected study time is available study minutes multiplied by the fraction of samples with space. A failed visit contributes zero minutes. Ties favor a higher chance of space, then a shorter total walk. Closed or unsuitable buildings and options with zero time or zero successes receive no recommendation. The room check shows a separate replay, which can disagree with the forecast. If the replay ends before arrival, its final occupancy persists.

A v9 link adds the two buildings, break length, preference, speed, buffer and selected alternative (or `auto`). A replay check adds `replay` and the room lighting. The planner always departs at noon. The replay clock in the link preserves the point being inspected in the simulation. The browser retains the samples for this calculation without changing the public forecast API.

## Follow a student

The three plans use the same student IDs, starting buildings, departures and speeds. The replay looks up the selected ID separately in each plan. Each result uses the actual destination after the decision to follow advice. It counts earlier arrivals there, breaking exact ties by ascending ID. Vacancies immediately before arrival are the initial capacity minus the number ahead, with a minimum of zero. Arrival times use full precision internally. The clock displays whole seconds.

The camera follows the existing route at a simulated height of 1.62 m. It looks along a chord from 4 m behind to 7 m ahead with both ends bounded by the route. Nearby walking figures exclude the selected student. Browsers without WebGL 2 draw the same route with a simplified perspective projection, flat ground, building outlines and illustrative windows. The overhead view and inset are north-up.

Selecting another plan preserves the fraction of the walk completed. At the destination, switching plans jumps to that student's new arrival time. A successful arrival highlights the desk that changes state between consecutive occupancy counts in the existing illustrative seating order. This does not model seat selection or indoor navigation. Explanations use the simulated arrival order and compare alternative group decisions. They are separate from the noon forecast and require no external AI service.

A v4 link records the scenario, campus preset, layer, exact replay time, student ID, camera, speed and lighting. Earlier links still open their original views.

## Library square

The six-point library footprint anchors the model. The south edge runs from (6591, 7731) to (6639, 7725) in the local map coordinates. [An entrance photograph](https://commons.wikimedia.org/wiki/File:LNU_University_Library.JPG) and [a winter view of the corner](https://commons.wikimedia.org/wiki/File:LNU_Library_-_winter.jpg) informed the dark façade, glazing, white roof fins and canopy. Neither reference photograph is bundled with the project. Heights, spacing, roof details, furniture, landscape and colours are artistic estimates. Daylight, low sun and overcast are illustrative light settings. They do not measure actual sun position or weather.

The outdoor approach shows simulated library-bound walkers within x = 6583–6658 and y = 7729–7756. The camera may show only part of this area. For legibility the walking figures have lateral offsets up to 0.825 m, tapering to zero at the meeting point. Their positions along the route, stride phase and removal on arrival all use the same timeline as the map. The figures have no link to real individuals. This is a visualization of independent trips with no collision or queue model.

The **Watch library arrivals** shortcut scans the selected replay at one-second intervals and starts three seconds before the first maximum number on the approach. It is hidden for scenarios with no library arrivals. This retrospective selection does not feed the forecast. Reduced-motion mode opens the replay paused. Campus links include the view, layer, time, lighting and speed. Older v1 and v2 links remain readable.

### Fixed cameras

On browsers without WebGL 2, the square uses two empty backgrounds rendered by the project itself. The browser projects the animated figures from the same joint positions onto those views using Canvas 2D. This keeps the selected time, entrances and occupancy in sync with the map. The fixed views have simpler shading and no depth test against street furniture. Only the chosen background loads on demand.

To regenerate either WebP, select **Library square** or **Eye level · Library**, then **Campus model** and **Low sun** in a WebGL 2 browser. Use a landscape viewport with the map wider than it is tall, reset the camera by reselecting the location, and export the underlying canvas without the labels layer. The two included renders use a 1415 × 1080 canvas, a horizontal span of 61 m and WebP quality 0.86.

## Interiors and forecasts

The [Växjö library study-zone diagram](https://www.lnu.se/globalassets/dokument---gemensamma/bibliotek/pa-biblioteket/aktivitetszoner-ubvaxjo.pdf) supplies seven zone names and their study types. Lugnet is silent. Balkongen, Paradiset, Magasinet and Underlandet are quiet. Torget and Entrén are social areas. The cutaways, desk counts and furniture are illustrative. All room names and layouts in B and G are hypothetical. The diagram is unsuitable for navigation.

Each destination starts with an illustrative desk pool of 50, 30 or 40 places. A fixed shuffle sets the order that desks are filled. Reducing the initial supply marks desks as occupied before the simulation starts. Arrivals fill the remaining desks. Rewinding restores their earlier states exactly. Predictions refer to the whole building, even when viewing a single level.

### Walking through a room

The walkable model uses two rows of desks per area, a central aisle and a 1.59 m camera height. Each area is a separate scene with illustrative windows and furnishings. A camera with a 0.22 m clearance moves in steps of at most 0.08 m, sliding along obstacles. These dimensions govern the camera only. Switching rooms or using **Find free desk** moves the viewpoint instantly and does not change travel times, recommendations or seat counts.

For each building, the replay orders successful arrivals by time and student ID. It maps each arrival to the next vacant desk in the same fixed shuffle as the cutaway. The chair appears occupied at the precise arrival time, including fractions of a second. The clock displays whole seconds. A gold chair marks the selected student or the available desk under inspection. The camera, room lighting and selection have no effect on the forecast.

The square includes illustrative bicycle parking, planting beds and library lettering. These additions are visual details only. The route network and entrance coordinates are unchanged.

### Lighting and characters

In the square, the sky and reflections follow the viewing direction. Under daylight or low sun, WebGL projects each moving figure onto the plane of the terrain triangle beneath their feet. Sampling the unoccupied scene keeps overlapping limbs from darkening the same pixel twice. Overcast light leaves a small contact shadow. The fixed views use a low-sun backdrop and project simpler outlines. The projected shadows approximate the ground locally and cannot wrap around walls, curbs or steps.

Both room renderers draw textured triangles and test depth. The WebGL 2 renderer uses a linear lighting calculation with a GGX microfacet distribution, Schlick Fresnel and Smith masking. Oak, metal, upholstery and knit fabric have different roughness values. The window reflection and ceiling light pools are approximations. The coefficients were selected visually. The model cannot estimate actual illuminance or validate building design.

Daylight and low sun project the geometry towards the window along different directions. The nearest surface to the window at each point is stored in a 768 × 768 shadow map. Window frames, blinds, desks and people can block sunlight. Evening skips this pass. The software renderer uses the same shadow map with simpler diffuse shading and a lower resolution during motion. The three presets are independent of the clock.

The outdoor and seated figures share a body model. Seated figures use more detailed arms, hands and heads. A local mesh defines the forehead, nose, cheeks and jaw. The skin texture follows the front of the mesh. The glasses, ears and hair use additional geometry. Swept strips follow the curve of the scalp. Cross sections turn through the elbows into ribbed cuffs. The selected student uses finer curves and individual nail surfaces that move with the fingers. The other desks use simpler meshes to limit the cost of redrawing the room. Four fictional adult faces repeat across the simulation. The number in the replay indicates which simulated arrival you are following. A face cannot identify a student.

Movement is procedural. Each student number gives a phase and pace for simulated typing bursts, reading pauses, blinks and changes of posture. Each frame starts from the original mesh. Fingers move independently, wrists follow the forearms and the head turns at the neck. Curved eyelids close under the glasses. The window shadow map retains a fixed layer for the room and draws the posed figures over it each frame. The simulated clock drives all these changes. They have no effect on recommendations, routes, or seating and make no claims about real student behavior.

Two original AI-generated texture sheets are loaded for the interior. [Library textures](public/library.webp) contains the oak veneer, bookshelf spines and illustrative courtyard backdrop. [Portrait textures](public/portraits.webp) contains the four fictional faces. Neither sheet records real students or the actual campus. The browser builds the remaining surfaces, including fabric, signs, shadows and screens. If a sheet is unavailable, the room falls back to procedural materials or a simpler head.

Room links (v5) store the six experimental settings, campus view, layer, exact replay time, building, zero-based room index, lighting and optional student number. Zero opens the entrance. A matching seated student opens their desk. A v6 link adds the `across` preset to face a seated student. A v7 link uses `typing` to look over their shoulder at the keyboard. A v8 link uses `close` for the close-up available from **Across desk**. Room links open paused with playback set to 1×. If that student has no chair at the specified time and location, the view opens at the entrance. Free-desk selections and manual camera movements stay local. The offline report captures the current viewpoint. The earlier v1–v4 links still load.

### Forecast inputs

At noon the model knows initial vacancies, the number following advice and each origin and recommendation. It excludes realized destinations, individual adoption, arrival order and travel times. The user can set the adoption rate. It is an assumption, not a learned estimate.

1. With seed 730425, generate 4,096 independent synthetic route lengths from 20 to 400 m, walking speeds from 60 to 90 m/min and departure delays from 0 to 45 seconds. All three are uniform. Retain the total time from noon to arrival.
2. For each mapped walk, find the 128 training examples closest in distance. The model samples from these times. No student observations were used.
3. With seed 834729, draw 256 possible outcomes. Each time, randomly choose the specified number of followers without replacement. Others try the nearest available building. Draw a time per student and count arrivals in five-second steps, capped at initial vacancies. The replay has a separate seed. Under partial adoption the replay also uses its shuffle to break assignment ties, so exchangeability is an approximation.
4. Report the nearest-rank 10th, 50th and 90th percentiles and the fraction of trials in which a building is full. A closed building has no such probability. The API covers a fixed 450 seconds. The chart and CSV stop at the end of the simulation. The green trace shows the replay up to the selected time. The forecast remains fixed.

## Testing the forecast

Run `node scripts/validate.mjs` to reproduce the following synthetic benchmark. For each adoption rate, 36 cohorts cross four group sizes (48, 96, 144, 192), three starting vacancy levels and three seeds per combination. The five origins are mixed and all sites are open. Cohort seeds are 292913 + 2029 × i, for i from 0 to 35. The same cohorts are reused across policies and adoption rates. Each rate covers 108 plans × 3 destinations × 10 timestamps, every 30 seconds from 30 to 300 seconds.

The baseline uses 75 m/min plus a 22.5-second delay. It blends the counts arriving under advice and nearest-building choices according to the given adoption rate, rounds and caps them at available seats. MAE is the mean absolute difference from the replay in newly occupied seats. Coverage is the share of replay values in the inclusive 10th–90th percentile interval.

| Following advice | Time points | Observations | Forecast MAE | Fixed-speed MAE | Coverage |
| --- | --- | ---: | ---: | ---: | ---: |
| 100% | All | 3,240 | 0.26 | 0.98 | 97.8% |
| 100% | While filling | 701 | 1.14 | 4.19 | 90.3% |
| 50% | All | 3,240 | 0.53 | 1.27 | 96.5% |
| 50% | While filling | 792 | 1.41 | 4.32 | 89.4% |

Many observations are easy to predict because nobody has arrived or all eventual arrivals are already seated. “While filling” selects only times after the first seat is taken and before the last successful arrival at that building. This is a retrospective diagnostic. The model never receives this selection. Repeated observations of a plan are correlated. The training sample and separate evaluation cohorts share assumptions about speed and departure. This measures performance within the simulator only.

## Local API

Start the local server with Node 24. POST a complete scenario to the loopback endpoint.

```sh
curl -H 'Origin: http://127.0.0.1:4173' -H 'Content-Type: application/json' \
  -d '{"students":96,"origin":"mixed","load":"typical","closed":"none","follow":100,"policy":"coordinated"}' \
  http://127.0.0.1:4173/api/simulate
```

The response includes the replay duration in seconds, number of followers, starting seats, and aggregate results for all three plans. Use the same headers and body with `POST /api/forecast` to obtain the selected policy, initial seats, step in seconds, horizon, trial count and a forecast for each destination. Each point has `second`, `low`, `median`, `high` and `full`. The last is a fraction from 0 to 1, or null for a closed building. The hosted portfolio computes both results locally in the browser.

## Rebuilding the campus extract

[public/campus.bin](public/campus.bin) is gzip-compressed JSON. The campus extract contains 892 footprints, 2,509 graph points and 3,063 pedestrian links. Paths use a filtered bidirectional graph and approximate entrances. Building heights, roof details and vegetation are illustrative. Relief affects rendering only.

1. Download vaxjo.bin, buildings.bin and relief.bin from the [pinned Walkspan snapshot](https://github.com/nabilalharethi/portfolio/tree/03ba4f2dcfeed2efdddcf50ecd6e6066a56eb5d9/public/research/walkspan). The [upstream preparation scripts](https://github.com/nabilalharethi/portfolio/tree/03ba4f2dcfeed2efdddcf50ecd6e6066a56eb5d9/scripts/vaxjo) document the original downloads.
2. With Python 3.12, NetworkX 3 and Shapely 2 installed, run `python scripts/crop.py /path/to/inputs` and review the printed distances to approximate access points. The generator replaces public/campus.bin. Geometry serialization may vary by dependency version.
3. Run the tests before using a new extraction. The renderer uses local metres relative to SWEREF 99 TM, EPSG 3006. Easting = 483000 + x and northing = 6309000 − y. The crop spans x 5600–7680 and y 6760–8840. The terrain is a padded 54 by 54 grid sampled every 40 m.

## Attribution and reuse

The database derived from OpenStreetMap in campus.bin is available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The source snapshot is from 1 January 2027. The grid field is separate elevation data subject to the Copernicus terms below. No population records or personal schedules are included.

Elevation data in the grid field were produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The licensors and bodies responsible for the Copernicus programme have no liability for use of these data. See [Copernicus DEM data and licence](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM).
