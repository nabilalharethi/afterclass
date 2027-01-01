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

## Local API

Start the local server with Node 24. POST a complete scenario to the loopback endpoint.

```sh
curl -H 'Origin: http://127.0.0.1:4173' -H 'Content-Type: application/json' \
  -d '{"students":96,"origin":"mixed","load":"typical","closed":"none","follow":100,"policy":"coordinated"}' \
  http://127.0.0.1:4173/api/simulate
```

The response includes the replay duration in seconds, number of followers, starting seats, and aggregate results for all three plans. The hosted portfolio computes these locally in the browser.

## Rebuilding the campus extract

[public/campus.bin](public/campus.bin) is gzip-compressed JSON. The campus extract contains 892 footprints, 2,509 graph points and 3,063 pedestrian links. Paths use a filtered bidirectional graph and approximate entrances. Building heights, roof details and vegetation are illustrative. Relief affects rendering only.

1. Download vaxjo.bin, buildings.bin and relief.bin from the [pinned Walkspan snapshot](https://github.com/nabilalharethi/portfolio/tree/03ba4f2dcfeed2efdddcf50ecd6e6066a56eb5d9/public/research/walkspan). The [upstream preparation scripts](https://github.com/nabilalharethi/portfolio/tree/03ba4f2dcfeed2efdddcf50ecd6e6066a56eb5d9/scripts/vaxjo) document the original downloads.
2. With Python 3.12, NetworkX 3 and Shapely 2 installed, run `python scripts/crop.py /path/to/inputs` and review the printed distances to approximate access points. The generator replaces public/campus.bin. Geometry serialization may vary by dependency version.
3. Run the tests before using a new extraction. The renderer uses local metres relative to SWEREF 99 TM, EPSG 3006. Easting = 483000 + x and northing = 6309000 − y. The crop spans x 5600–7680 and y 6760–8840. The terrain is a padded 54 by 54 grid sampled every 40 m.

## Attribution and reuse

The database derived from OpenStreetMap in campus.bin is available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The source snapshot is from 1 January 2027. The grid field is separate elevation data subject to the Copernicus terms below. No population records or personal schedules are included.

Elevation data in the grid field were produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The licensors and bodies responsible for the Copernicus programme have no liability for use of these data. See [Copernicus DEM data and licence](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM).
