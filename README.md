# AfterClass

**Can a good recommendation create its own crowd?**

[Open the 3D campus](https://www.nabil.se/research/afterclass/index.html) · [Read the case study](https://www.nabil.se/projects/afterclass) · [Data and method](DATA.md)

![A 3D view of the Växjö campus with routes from lectures to three study areas](preview.webp)

A lecture ends at noon. Ninety-six students need somewhere to study. The library has the most free seats. What happens when everyone gets that recommendation?

AfterClass replays this decision at Linnaeus University's Växjö campus. Paths come from a real map. People, schedules and seat counts are simulated. This is an independent research prototype by Nabil Al-Harethi.

## Try it in a minute

1. Open **Compare plans**. Select **Most free seats** to replay the lecture changeover. Watch how many students arrive after the library fills up.
2. Open **Compare plans** again and select **25%** in the lower table. Students who ignore the recommendation try the nearest open building.
3. Switch **Advice** to **Coordinated**. Try closing one study area or setting **Initial seats** to **Exam week**.
4. Select a building label to inspect the arrivals. Use **Export** for a replay link, CSV or offline report.

Drag to pan. Shift-drag to rotate and tilt. Scroll or pinch to zoom. Keyboard controls include the arrows, Q, E, + and −. Use **Study areas** to inspect destinations without a pointer. Browsers without WebGL 2 get a flat map.

## One experiment

With 84 open seats and all 96 students following advice, the default simulation gives these first-arrival outcomes.

| Strategy | Seated | Missed | Mean walk |
| --- | ---: | ---: | ---: |
| Most free seats | 35 | 61 | 203 m |
| Nearest building | 66 | 30 | 143 m |
| Coordinated | 84 | 12 | 155 m |

When only 25% follow the shared suggestion, 74 students get a seat. At full adoption that number drops to 35. This illustrates how acting on a prediction can change the outcome. It says nothing about actual student behavior or current library occupancy.

## Run locally

Use Node.js 24. No package installation or API key is needed for the simulation.

```sh
node --test tests/*.test.mjs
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
- [Campus rendering](public/map.mjs) draws the routes and labels. [WebGL geometry](public/model.mjs) and [ground layers](public/streets.mjs) adapt the map renderer from [Walkspan](https://github.com/nabilalharethi/portfolio/tree/03ba4f2dcfeed2efdddcf50ecd6e6066a56eb5d9/public/research/walkspan).
- [Local server](server.mjs) serves the app and simulation API on loopback. [AI service](ai.ts) validates proposals.
- [Tests](tests/simulation.test.mjs) check route distances, assignment optimality on small cases, capacity, replay consistency and the model boundary.

The portfolio hosts a static build and a compatible AI endpoint. To make a static build, run `node scripts/bundle.mjs /path/to/rolldown` with Rolldown 1.2.1. Serve the resulting dist directory over HTTP. Static-only hosts support all manual controls. The optional review requires a same-origin handler for `/api/research/ai`.

## Research context

This prototype explores feedback in recommendations, inspired by [Perdomo et al., Performative Prediction, ICML 2020](https://proceedings.mlr.press/v119/perdomo20a.html). It uses a fixed behavioral simulation. It has no trained occupancy forecaster or live university integration. A future study could compare a static vacancy display with coordinated suggestions, measuring time to find a seat, extra walking and willingness to accept a longer route.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Terrain from Copernicus GLO-30. [Attribution, data reuse and limitations](DATA.md).
