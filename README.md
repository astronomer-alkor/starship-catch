# Starship tower catch

On 22 December 2026 SpaceX caught a Starship ship with the arms of its launch tower. Here Claude Opus 5.6 got a simplified simulator of that landing and had to write the autopilot and this page from a single prompt.

**[Open the page](https://astronomer-alkor.github.io/starship-catch/)** and start a new flight. It works on a phone too.

![Fall, engine failure, catch and a crash in a hurricane](preview.jpg)

## What you can do

- Fly in calm air, in wind, with a failed engine or with little propellant. Every flight is different.
- Watch it from the broadcast camera, from the tower, from the ship or from any angle.
- Choose "Beyond limits" to see it fail: hurricane wind or nearly empty tanks.

## The result

The autopilot caught the ship in 1000 of 1000 flights with numbers it had not seen. They include wind up to 16 m/s before gusts, engines that do not start or shut down in flight, low propellant and noisy sensors.

In a harsher set outside the conditions it was built for, it caught 85% of 1400 flights.

You can repeat the test with Node.js. This runs 1000 flights starting from number 5000:

```
node bench.mjs pilot.js 1000 5000
```

## How it works

- `sim.js` is the simulator: rigid body physics at 200 steps per second. It was written before the test and the model could not change it.
- `pilot.js` is the autopilot. It gets noisy sensor readings 50 times a second and commands the engines, flaps, thrusters and tower arms. It does not know the flight number or conditions.
- The page runs the same two files in the browser, so the flights are not recorded.

The masses, propellant, aerodynamics and catch limits are assumptions, because SpaceX does not publish them. The page lists what comes from public data. Catching a ship here says nothing about catching a real one.

The page is plain WebGL 2 with no dependencies. To run it locally:

```
python3 -m http.server
```

The [prompt](prompt.md) is in Russian. The English version (`en.js`) was added later, also with Claude.

## License

[MIT](LICENSE). This is an independent project, not affiliated with SpaceX.
