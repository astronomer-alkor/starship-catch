# Starship tower catch

A browser game: you land a Starship ship between the arms of its launch tower. Written by Claude Opus 5.6, one prompt per stage.

**[Play it](https://astronomer-alkor.github.io/starship-catch/)** on a computer or a phone. There is nothing to install.

![Falling belly down, flipping in a storm, approaching the tower at night, caught](preview.jpg)

## How to play

The ship falls belly down from three kilometres. Steer it towards the tower, light the engines so that it flips upright, bring it between the arms and close them.

| | Keyboard | Phone |
|---|---|---|
| Steer | WASD or arrows | stick |
| Descent speed or thrust | Shift / Ctrl or Q / E | slider |
| Light the engines | Space | button |
| Close the arms | F | button |
| Shut down one engine | X | button |
| Try again | R | button |

On Easy the stick sets the sideways speed and the slider sets the descent speed. On Hard the stick tilts the ship, the slider is the throttle, and you shut the engines down yourself.

There are six kinds of weather: calm, wind, gusts, storm, fog and night. You can combine any of them with one of ten malfunctions:

- a throttle stuck at one level
- a weak engine
- an engine jammed sideways
- only one engine lights
- a fuel leak
- a flap torn off
- dead attitude thrusters
- navigation drift
- a sensor blackout
- tower arms that close three times slower

After each flight the game shows how the autopilot handled the same one, and you can watch it.

## The autopilot

The first prompt asked for an autopilot and a 3D page. On 1000 flights with numbers the model had not seen, the autopilot caught the ship every time.

The second prompt added the ten malfunctions. The autopilot has to work out from noisy sensors what broke. Claude Opus 5.6 and Opus 5.5 got the same prompt, one attempt each, and each started from its own first autopilot. This is how many ships they caught out of 100 unseen flights per malfunction:

| Malfunction | Opus 5.6 | Opus 5.5 |
|---|---|---|
| Throttle stuck | 100 | 99 |
| Weak engine | 100 | 98 |
| Engine jammed sideways | 100 | 99 |
| Only one engine lights | 98 | 94 |
| Fuel leak | 99 | 77 |
| Flap torn off | 100 | 99 |
| Dead attitude thrusters | 99 | 52 |
| Navigation drift | 100 | 100 |
| Sensor blackout | 100 | 99 |
| Slow tower arms | 100 | 98 |
| **Total of 1000** | **996** | **915** |

To repeat the test with Node.js:

```
node faults.mjs pilot.js 100 150962766
node faults.mjs compare/opus-5.5.js 100 150962766
```

`node bench.mjs pilot.js 1000 5000` runs ordinary flights without malfunctions, and `bot.mjs` plays the game like a slow and imprecise human.

## How it works

- `sim.js` is the simulator: rigid body physics at 200 steps per second. It was written before the test and the models could not change it.
- `pilot.js` is the autopilot. It reads the sensors 50 times a second and commands the engines, flaps, thrusters and tower arms. It is not told the flight number or what broke.
- `manual.js` turns your controls into the same commands, so you fly the same ship with the same limits.
- The page is plain WebGL 2 with no dependencies.

SpaceX does not publish the masses, propellant, aerodynamics or catch limits, so these are assumptions. The engines throttle between 40% and 100% in the simulator. Real Raptors throttle during landing too, but their minimum is not public. Catching a ship here says nothing about catching a real one.

To run it locally:

```
python3 -m http.server
```

The [prompts](prompts) are in Russian. After the third one, a few small text and layout fixes were added, also with Claude.

## License

[MIT](LICENSE). This is an independent project, not affiliated with SpaceX.
