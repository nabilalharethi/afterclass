# AfterClass

**Can a good recommendation create its own crowd?**

[Open the 3D campus](https://www.nabil.se/research/afterclass/index.html) · [Inside the library](https://www.nabil.se/research/afterclass/index.html#v2/96/mixed/typical/none/100/coordinated/campus/routes/85/inside/UB/all) · [Seat forecast](https://www.nabil.se/research/afterclass/index.html#v2/96/mixed/typical/none/100/coordinated/campus/routes/135/forecast/UB/all) · [Read the case study](https://www.nabil.se/projects/afterclass) · [Data and method](DATA.md)

![A 3D view of the Växjö campus with routes from lectures to three study areas](preview.webp)

A lecture ends at noon. Ninety-six students need somewhere to study. The library has the most free seats. What happens when everyone gets that recommendation?

AfterClass replays this decision at Linnaeus University's Växjö campus. Paths come from a real map. People, schedules and seat counts are simulated. This is an independent research prototype by Nabil Al-Harethi.

## Try it in a minute

1. Open **Compare plans**. Select **Most free seats** to replay the lecture changeover. Watch how many students arrive after the library fills up.
2. Open **Compare plans** again and select **25%** in the lower table. Students who ignore the recommendation try the nearest open building.
3. Switch **Advice** to **Coordinated**. Try closing one study area or setting **Initial seats** to **Exam week**.
4. Switch to **Interiors**. Pick a level to enlarge it. Green seats are free, grey ones were already taken and blue ones show arrivals since noon.
5. Switch to **Forecast**. Drag across the chart or use the timeline. Compare the blue forecast to the green replay as it unfolds. **Export** saves a shareable link, a CSV or an offline report of the current view.

Drag to pan. Shift-drag to rotate and tilt. Scroll or pinch to zoom. Keyboard controls include the arrows, Q, E, + and −. Use **Study areas** to inspect destinations without a pointer. Browsers without WebGL 2 get a flat map.

![The simulated library at 12:01:25 alongside occupancy curves for the library and Buildings B and G](study-spaces.webp)

At 12:01:25, the library still has 18 of its 35 starting vacancies. The names of its seven study zones come from the university. The layout and seating are illustrative.

## One experiment

With 84 open seats and all 96 students following advice, the default simulation gives these first-arrival outcomes.

| Strategy | Seated | Missed | Mean walk |
| --- | ---: | ---: | ---: |
| Most free seats | 35 | 61 | 203 m |
| Nearest building | 66 | 30 | 143 m |
| Coordinated | 84 | 12 | 155 m |

When only 25% follow the shared suggestion, 74 students get a seat. At full adoption that number drops to 35. This illustrates how acting on a prediction can change the outcome. It says nothing about actual student behavior or current library occupancy.

## How fast will seats fill?

The model learns travel times from 4,096 synthetic walks. At noon it samples 256 possible outcomes from the recommendations and the number of people expected to follow them. It never sees the replay’s individual decisions or arrival times.

In a test with everyone following advice, the forecast was off by **1.14 seats** on average while spaces were filling. A simple fixed-speed estimate missed by **4.19 seats**. Both methods used the same advice. These figures come from 701 observations in a simulation. Real campus accuracy remains unknown. [See the benchmark, including partial adoption](DATA.md#testing-the-forecast).

## Try a walking trial

[Open the pilot worksheet](https://www.nabil.se/research/afterclass/pilot.html) and select **Try practice data**. The worksheet compares two forecasts with cumulative arrivals at three checkpoints. Practice data are simulated. The blank version supports a proposed 18-person walk and accepts aggregate counts only. You can also open `public/pilot.html` offline and export the comparison as CSV. [Read the proposed protocol](PILOT.md).

## Run locally

Use Node.js 24. No package installation or API key is needed for the simulation.

```sh
node --test tests/*.test.mjs
node scripts/validate.mjs
node server.mjs
```

Open [127.0.0.1:4173](http://127.0.0.1:4173/). To export all three demand levels, five adoption rates and three strategies, run the following command.

```sh
node scripts/experiment.mjs > comparison.csv
```

### Optional DeepSeek review

Set `ORCAROUTER_API_KEY` in the server environment before starting the server. Keep it out of the browser and source control. Restrict the key and spending at the provider. The service uses a fixed model, checks the catalog for zero request pricing and rejects requests if the price cannot be verified. Limits are per running instance.

Try “Send 120 students from K and close building G.” **Review changes** sends only the brief and current six settings to DeepSeek via OrcaRouter. Edit or discard the returned values before applying them. The solver performs the assignment and computes walks independently. Use non-sensitive examples.

## Project structure

- [Simulation](public/simulation.mjs) computes network distances, assignments and seat outcomes. The browser, CLI and local API share this code.
- [Forecast](public/forecast.mjs) estimates arrivals and [the chart](public/outlook.mjs) compares them with the replay. [Interiors](public/interior.mjs) assigns the same counts to desks for display.
- [Campus rendering](public/map.mjs) draws the routes and labels. [WebGL geometry](public/model.mjs) and [ground layers](public/streets.mjs) adapt the map renderer from [Walkspan](https://github.com/nabilalharethi/portfolio/tree/03ba4f2dcfeed2efdddcf50ecd6e6066a56eb5d9/public/research/walkspan).
- [Local server](server.mjs) serves the app and [simulation and forecast APIs](DATA.md#local-api) on loopback. [AI service](ai.ts) validates proposals.
- [Tests](tests/simulation.test.mjs) check route distances, assignment optimality on small cases, capacity, replay consistency and the model boundary.

The portfolio hosts a static build and a compatible AI endpoint. To make a static build, run `node scripts/bundle.mjs /path/to/rolldown` with Rolldown 1.2.1. Serve the resulting dist directory over HTTP. Static-only hosts support all manual controls. The optional review requires a same-origin handler for `/api/research/ai`.

## Research context

This prototype explores feedback in recommendations, inspired by [Perdomo et al., Performative Prediction, ICML 2020](https://proceedings.mlr.press/v119/perdomo20a.html). It uses a behavioral simulation and an empirical forecast. It has no live university integration. A future study could compare the forecasts with aggregate counts of occupied seats and test whether coordinated suggestions reduce the time it takes to find a seat.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Terrain from Copernicus GLO-30. [Attribution, data reuse and limitations](DATA.md).
