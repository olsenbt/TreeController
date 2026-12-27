# Christmas Tree Light Controller

## Current controller

The app is a static site. In iPhone Safari, use **Share → Add to Home Screen** to open it as a standalone app. Select **Connect tree** to sign in. While disconnected, effects run in the on-screen preview.

- **Olympia** is available at `https://api.bennettolsen.us/` with the regular tree password.
- **Seattle** and **Olympia** can both be selected under **Settings → Tree** before signing in. In the hosted app, leave **Seattle controller address** blank to use the Seattle HTTPS link. The app can retry on Seattle Wi-Fi in browsers that permit local network access. **Open Seattle directly** opens the Pi’s HTTP app. Developer access uses each controller's own developer password.
- **Keep me signed in** saves a separate 30-day sign-in for each tree in the current browser. Private browsing can clear saved sign-ins when its session ends. Use **Sign out of this tree** to clear the selected tree's saved sign-in.
- **Effects** shows the current effect and live tree colors when connected to the updated Pi. Tap the tree to open **Tree Studio**. Drag to rotate, pinch to zoom, or switch to Paint to draw on the near side. Rotate the tree to paint the far side. Paint freezes the running effect's frame into a drawing with a brush, eraser, undo, and clear.
- **Effects → Effect Studio** opens a rotating preview. Start with Circuit Pulse for red traces and white pulses, or choose from 11 other patterns. Tap a color pair or pick each color yourself. Set the speed and add an optional layer of Sparkle, Twinkle, Snowfall, Rising Rings, or Spiral. Adjust its color and strength separately. Changes stay in preview until you press **Play on Olympia**. Disconnected users can **Preview in Effects**.
- Give a mix a name and tap **Save**. Under **Saved effects**, tap its name to edit, **Update** to overwrite, or change the name and **Save as new** to keep both. Saved recipes live in this browser on this site. Clearing site data removes them. The tree keeps playing the last uploaded loop when you close the page.
- **Colors** builds a palette of up to five colors. With Live updates on, the wheel and brightness slider apply changes as you move them. **Pokémon** lets you search for a palette or reveal one of three random picks. Reveals play the hosted Pokémon cry and use the Black/White animated battle sprite where available, followed by other hosted sprites or a still when needed. The speaker button mutes reveals. Tap the highlighted ball again to open the confirmation, then choose **Use colors**.
- **Advent** shows the Christmas countdown and the current season's calendar. Tap the countdown to cycle through seven formats. The calendar uses the device's December dates and remembers opened days locally. Opened gifts appear in **Effects** and can still be revisited from their calendar dates. In 2026, December 3 opens the Omnitrix and adds an Omnitrix button to **Effects**. Swipe its dial through all ten classic aliens and press the center to transform, play the sound cue, and start the tree effect. **Effects → 2025 Advent** replays the 2025 collection.
- **December 26 → Ultimatrix** opens five watches. Swipe the dial or use the arrow keys, then press the center. **Database** searches all watches. Selecting a silhouette returns to its dial. Sign in to Olympia to watch clips with their original audio. All 102 forms have their own clips. **Skip to lights** works while the clip is downloading or playing. **Replay clip** leaves the tree running. A separate voice button appears where dialogue is available. **Base voice** identifies a recording shared with the original form. The insignia and the database both hide secrets.
- **Effects → Performances** on Olympia has four full-length shows. **Play all** runs the 9:28 Grand Tour continuously. Each show played individually ends in a gentle moving afterglow. Use **Jump to act** to revisit a scene, or **Replay** to start again. The Pi keeps playing when the app closes.
- December 27 through January 1 unlock six more lighting effects. On Olympia the December 27 gift launches Starfall and also unlocks Polar Orbit. The 2026 calendar stays visible throughout January 2027.
- **December 30 → Super Smash Bros. Ultimate** opens the [fighter selector](assets/readme/smash.png). Turn your phone sideways, then tap a portrait or **?** for Random. Tap a shared tile again or use the arrows in Player 1 to switch fighters. The right panel shows the live LEDs when connected and a local preview otherwise. Drag the tree to rotate it. The speaker toggles the music, selection cue and announcer. Back stops the audio and leaves your last effect running. Champagne Fizz also unlocks in Effects.
- **Effects → Countdown** arms New Year’s Eve on Olympia. The December 31 gift also starts Countdown and unlocks Midnight Chimes. Select it ahead of time and leave it playing. The app can close. Powering off the tree, switching effects or restarting the controller cancels playback.
- **Settings → Developer mode → Test Countdown on Olympia** runs a rehearsal on the physical tree. The full-minute test allows at least five seconds to prepare before 60 appears at the top of a minute. The quick test lands on a quarter-minute boundary. The longer option includes the entire five-minute buildup. Each ends in the party loop. Use **End test and arm midnight** to return to the real schedule.
- **Settings → Developer mode** exposes LED Map Sweep, all-days and individual calendar overrides, and a reset for this device's calendar progress.

In 2026, December 4 unlocks the S.H.I.E.L.D. archive in Advent and Effects. Search for dossiers, play archive recordings, preview the mapped lighting or start Avengers Assemble. The terminal includes a sound toggle, emergency gamma restoration and a reset. [Day 4 artwork and sound sources](assets/marvel/SOURCES.md)

December 19, 2026 unlocks **Jurassic Park: Night Shift**. Append `#park` to the app URL to open it directly. Survive the winter closure from the South Outpost with two shutters, interlocked hall lights, eleven CCTV channels, and a shared battery. The campaign has five shifts, four recorded calls and an unlockable overtime shift. Finish overtime to configure the four predators independently in Custom Night. The standard shift lasts nine minutes, with shorter and longer options in the roster. Free Play offers an event sandbox, and the Dinosaur Database holds fourteen specimen records. Sign in to Olympia or Seattle for mapped tree lighting. Tree brightness and reduced flashes are in Night Shift settings. [Night Shift verification](assets/jurassic/night/verification.md) · [Music, effects and specimen credits](assets/jurassic/SOURCES.md)

December 10 unlocks **The Gathering**. Sign in to the tree, enter the workshop, and swipe the kyber ring to preview crystals. Choose a family, install the hilt components, tune the blade, and review the build before the first ignition ceremony. In **Wield**, enable motion on the HTTPS page and hold the phone in a comfortable position for calibration. The saber tracks your wrist, and each strike shows when the selected tree accepts it. Swipes, taps, and strike buttons also work on the local HTTP app. **Force Training** lets you cast by touch or complete three repetitions of the selected motion drill. For **Duel**, connect both devices to the same tree, share the room code, and ready up to start the countdown. **Activate display** keeps the saber on the tree after you leave. Saved sabers stay in the browser and can sync to the household vault on a connected controller.

**The Binding of Isaac** character art, typography and sounds load from the published site. The physical character effects run from `backend/isaac/` when the original private install is absent. The Gathering includes original Star Wars recordings and has a sensitivity slider and recording overrides under its workshop settings. [Artwork and recordings](assets/gathering/SOURCES.md)

The Omnitrix uses the [silhouette gallery by u/L00king4memez](https://www.reddit.com/r/Ben10/comments/13zcyii/all_62_aliens_silhouettes_part_1/), [classic transparent character artwork hosted by OmniGuesser](https://omniguesser.com/alien-names/), and short excerpts from the original TV transformations. [Transformation audio sources](https://www.dailymotion.com/user/ben10club)

### Raspberry Pi update

Copy the files in `backend/` over the corresponding files in the existing Pi controller directory. For a fresh install, also copy `effect_runner.py`, `frame_output.py`, `live_input.py`, `set_colors.py`, `stop.py`, `gradient.py`, `rainbow_stripes.py`, and the existing effect scripts from `tree24/tree24`. On Olympia, keep `captures_26/led_positions.json` in the controller directory. Copy the effect scripts from `XmasCode25` into an `Xmas25` subdirectory of the Pi's controller directory. Existing sibling `Xmas25` directories and the `TREE_2025_DIR` override are also supported.

Set `TREE_PASSWORD` to your controller password in the Pi service environment, or store it in a private `.tree_password` file (mode `600`) next to `app.py`. The environment variable takes precedence. The service needs the existing Flask, Flask-CORS, Blinka, and NeoPixel libraries in its Python environment. If needed, set `TREE_PYTHON` to the Python executable used for effects and `TREE_LED_POSITIONS` to the current 1,000-LED map. Running `app.py` directly uses the existing TLS paths and port 5000.

The Pi 5 runs with `TREE_HARDWARE=teensy`, `TREE_PIXEL_COUNT=100`, the Teensy's persistent USB serial path in `TREE_SERIAL_PORT`, and a private `.tree_admin_password` file. It serves the local app on port 8000 and reads `led_positions_100.json`. The Pi's `teensy_strip.py` adapter compensates for the `TreeReceiver` firmware's GRB output when driving Seattle's RGB strand. Stop the capture server before handing its serial port to the controller.

### Seattle HTTPS link

The hosted app sends Seattle requests to `/seattle/` on the existing Olympia HTTPS origin. The Seattle Pi opens an outbound HTTPS connection and forwards those requests to its controller on `127.0.0.1:8000`. Seattle still verifies its own sign-in for every protected operation. This works with Safari even when it blocks the hosted page from calling the LAN HTTP address directly. Keep Olympia's Flask server threaded so it can handle link polling and tree requests together.

Copy `backend/seattle_link.py` to both controller directories. Put the same randomly generated 64-character lowercase hex key in a private `.seattle_link_key` file beside `app.py` on both Pis, readable by their service users. Restart Olympia's `tree-controller-origin.service` to enable the HTTPS routes. On Seattle, install `backend/seattle-link.service` in `/etc/systemd/system/`, then run `sudo systemctl daemon-reload` and `sudo systemctl enable --now seattle-link.service`. The regular Seattle controller keeps serving port 8000. When the link is connected, `https://api.bennettolsen.us/seattle/status?format=json` reports Seattle's configured LED count.

For Jurassic Park, install `backend/jurassic_effect.py` and `backend/jurassic_session.py` beside the controller app and install `assets/jurassic/park.json` in the same directory as `jurassic_data.json`. Update `seattle_link.py` on both machines and restart the Seattle connector so the park and speaker routes are available from GitHub Pages.

The Pi samples the latest RGB bytes sent to the strand up to 12 times a second. For precomputed effects, authenticated `/frame?window=1` requests return 1.5 seconds of the actual RGB loop with a 20-byte big-endian header (`RGB1`, uint32 FPS, uint32 player PID, float64 fractional tick). The browser aligns each update to the playback clock and interpolates at display refresh. Dynamic effects and older controllers return one raw sample at a time. The browser blends between those samples and holds the last frame if data stops arriving. Plain `/frame` still returns the latest raw sample. Sign-in returns the current effect and configured LED positions together, so Tree Studio can place the live pixels on the right layout. A single LED worker applies paint and palette batches, so dragging doesn't restart an effect process for each touch. The drawing persists while the API process runs. The spatial renderer targets 22 FPS on the long Olympia strand and 30 FPS on the Seattle strand.

The historical list uses the `rainbow` command for both December 22 and December 25. The Pi uses your `rainbow.py` if present, with a rainbow-sparkle implementation for installations without that file. Rainbow Stripes similarly uses your `rainbowMove.py` if present or the included 1,000-pixel `rainbow_stripes.py`.

Olympia plays pre-rendered spatial and legacy loops to stay within the Pi Zero's frame budget. Generate spatial loops on a computer using the installation's scan and `TREE_PIXEL_COUNT`, then copy `spatial_frames/` next to `spatial_effects.py`. For legacy loops, use the original controller and archive scripts from the Pi and copy the resulting `legacy_frames/` directory to the controller. The recorder preserves the original palettes, interpolates between frames, and fades across each loop's seam. Repeat after changing the scan, effect source, or renderer. The controller can play the original effect when its loop is unavailable or out of date.

```sh
python3 spatial_effects.py --positions captures_26/led_positions.json --bake-dir spatial_frames
python3 advent_effects.py --positions captures_26/led_positions.json --bake-dir advent_frames
python3 bake_legacy.py --controller-dir /path/to/controller --positions /path/to/led_positions.json --bake-dir legacy_frames
python3 alien_effects.py --positions captures_26/led_positions.json --bake-dir alien_frames
python3 marvel_effects.py --positions captures_26/led_positions.json --bake-dir marvel_frames
python3 marvel_telemetry.py --positions captures_26/led_positions.json --destination web/assets/marvel
```

To inspect a generated RGB frame without GPIO, run this from the Pi code directory.

```sh
python3 spatial_effects.py aurora_curtain --positions captures_26/led_positions.json --preview-frame 3
```

The seasonal renderer also needs a bake after a change to `spatial_effects.py`. Rebuild all five dependent sets (spatial, Advent, alien, Marvel and seasonal) against the same map and deploy them with their matching sources. Legacy loops have separate keys.

```sh
python3 seasonal_effects.py --positions captures_26/led_positions.json --bake-dir seasonal_frames
```

Effect Studio renders a 4, 8 or 12 second loop in the browser using the connected layout. The authenticated `POST /studio` accepts raw RGB at the controller frame rate in strand order. The Pi applies the same 28% brightness scale as the spatial effects and plays one temporary clip with the existing frame player. After a service restart, play a saved mix again to rebuild that clip. For Seattle over HTTPS, update `app.py` on Seattle and `seattle_link.py` on both controllers, then restart the controllers and Seattle connector.

### Scan the 100-LED tree

The Pi 5 capture server listens on port 5000 and sends one LED at a time over USB to the Teensy running `TreeReceiver`. Run the camera and reconstruction scripts on the Mac. Use views 1 through 4 after repositioning the camera for each view.

```sh
python3 take_pic_26.py 1 --pi-ip 10.0.0.145 --led-count 100 --capture-dir captures_26_100
python3 process_pics_26.py --led-count 100 --capture-dir captures_26_100 --output-dir captures_26_100
scp captures_26_100/led_positions.json bennettolsen@10.0.0.145:Desktop/Xmas26/led_positions_100.json
```

### Demo Video
[![Christmas Tree Light Controller Demo](https://img.youtube.com/vi/4Ud3u6gmLVs/0.jpg)](https://www.youtube.com/watch?v=4Ud3u6gmLVs&ab_channel=BennettOlsen)



## Introduction
For Christmas 2023, I built a webapp to control the lights on my Christmas Tree.

I used a Raspberry Pi to control 550 LED lights on the tree. To command the Raspberry Pi, I used a Flask server to host the backend API. This web app sends commands to the Flask server to run programs that control the lights.

# Setup
<img src="Assets/readme/webapp_diagram.svg" alt="Home Page" width="600"/>

#### Webapp
The webapp acts as a user interface that allows the user to control the current effect on the tree.

#### Flask Server
The Flask server is run from the Raspberry Pi and contains several API endpoints that control the effects on the tree.


# Features
## Effects Page
<img src="Assets/readme/homepage.png" alt="Home Page" width="300"/>

The homepage of my webapp contains several buttons that run preprogrammed effects on my christmas tree. 

At the top of the app is a power button which turns off all lights on the tree.

##### Flask server provides the current state of the tree
When a button is selected, the color changes to light blue to indicate that it is currently selected. When loading the app there is a call made to the flask server which returns the current status of the tree. This status update allows for the app to always display what the current effect is on the tree even if a different user opens up the app.

## Color Wheel
<img src="Assets/readme/colorwheel.png" alt="Color Wheel" width="300"/>

The color of the tree can be set directly using a color wheel. The color wheel specifies the hue, while the slider below adjusts the brightness of the tree. The best results are achieved when the brightness is high, as a tree with no brightness means all the LEDs are turned off.

## Pokemon Page
<img src="Assets/readme/pokemon.png" alt="Pokemon Page" width="300"/>

One of my favorite features of the webapp is the ability to set the tree's color based off of the color of a pokemon. 

This effect is achieved by taking the pokemon's three most prominent colors and setting the bulbs on the tree to feature those three colors.

The "?" button in the top right corner of the page randomly selects a pokemon and displays it to the user to select.


# Reflection
Building this Christmas tree light controller was a rewarding experience that combined my interests in web development, hardware programming, and creative lighting design. Throughout the project, I faced several challenges and gained valuable skills.

## Challenges
#### 1. Hardware Integration
One of the primary challenges was interfacing the Raspberry Pi with the Neopixel LEDs. Ensuring that the LEDs responded correctly to commands and troubleshooting hardware issues required a deep understanding of the hardware-software interaction.

#### 2. Flask Server Configuration
Setting up the Flask server to handle multiple API endpoints securely and efficiently was another significant hurdle. It was also a challenge to ensure that the API endpoints were secure by requiring authentication to be included in the API calls in order to be successful.

#### 3. Real-time Updates: 
Implementing real-time updates in the web app to reflect the current state of the tree was challenging. It required efficient handling of asynchronous requests and state management to ensure the app remained responsive and accurate.

## Skills Learned
#### Hardware Programming: 
I gained practical experience in programming Neopixel LEDs and integrating them with a Raspberry Pi. Understanding the intricacies of LED control and hardware timing was crucial for this project.

#### Web Development: 
Developing the web app enhanced my skills in front-end development using HTML, CSS, and JavaScript. Creating a user-friendly interface that effectively communicated with the Flask server was a key part of the project.

#### Backend Development: 
Working with Flask to create a robust backend server improved my skills in backend development and API design. I learned how to handle authentication, manage processes, and ensure secure communication between the client and server.

#### Image Processing: 
Implementing the Pokémon color feature required me to learn about image processing techniques, including working with the Pillow library to manipulate and analyze images. This was a new area for me and provided a valuable learning experience.

----

Overall, this project was a great opportunity to combine creativity with technical skills, resulting in a fun and interactive way to control my Christmas tree lights. The challenges I faced and the skills I learned will undoubtedly be valuable in future projects.


## December 30 media and lighting

The 86 fighter tiles cover 101 lighting choices including the alternate fighters in the supplied recording. Each eight-second loop in [smash-fighters.js](js/smash-fighters.js) uses the current LED layout and the existing Effect Studio upload route. The roster follows the supplied grid and [Nintendo’s fighter list](https://www.smashbros.com/en_US/fighter/index.html). The patterns draw on the [special moves by fighter](https://www.jetpunk.com/user-quizzes/1271385/ssbu-special-moves) and [Mii move sets](https://www.ssbwiki.com/List_of_custom_moves_%28SSBU%29).

Run `node tools/cut_smash.mjs` with FFmpeg and cwebp installed to rebuild the media. It reads `../ssbu.mp4` for the grid, 98 settled P1 panels and matching voice clips, and `../smash-menu-theme.mp3` for the menu loop. The three individual Pokémon share the Trainer panel and call. The selection impact is synthesized in [smash.js](js/smash.js). Run `node --test tests/smash.test.mjs` to check the roster, media and loops.

## Preparing the private Ultimatrix footage

Place the original compilation and the ten additional MP4 files in the parent folder of the repository. The filenames for the supplemental footage are in `tools/extra_transformations.json`. Run this from the repository root with FFmpeg on the path.

```sh
python3 tools/cut_transformations.py .. ../transformations
```

Use `--extras-only` to process just the ten newer files. Passing `../ben10transformations.mp4` as the first argument instead of the directory rebuilds just the first compilation.

The JSON files in `tools/` specify start and end times in seconds. A voice excerpt may come from later in the same scene. The two Jetray upgrades use adjacent sections of `omnikix.mp4` so the second activation starts with the armored form already on screen.

Copy the resulting MP4 and MP3 files to `private_advent/media/transforms/` beside the Pi’s `app.py`. Keep the sources and extracted clips outside the web directory and repository. The app requests them with the current Olympia session and retains the selected clip for replay until the user leaves the result. The service worker does not cache them.


## Pacific midnight timing

The Pi computes midnight in `America/Los_Angeles`, independent of the browser or Pi system time zone. The aurora gives way to moving clock hands at 11:55 pm. At 11:59 pm the tree displays 60 through 1 on opposite sides, with a shrinking ring at the base. A gold burst marks midnight. The next 90 seconds include fireworks, color sweeps and golden rain, followed by a repeating party loop. Starting Countdown again before 6 am on January 1 rejoins that show.

The Pi schedules each frame against its synchronized wall clock, compensating for measured driver duration. If the process stalls it skips expired frames. Developer diagnostics compare the Pi and browser clocks using the network round trip and show the LED driver’s return time relative to each beat. **Zero** preserves the measured finish offset at midnight or rehearsal zero. This estimates software timing. A camera or light sensor would be needed to measure when the LEDs actually illuminate.

Run the following after a change to the choreography or Olympia scan, using the map in strand order. Copy the resulting file beside `backend/countdown.py` on the controller. The binary stays off the static site.

```sh
node tools/bake_countdown.mjs assets/led-preview.json /tmp/countdown.rgb
```


## Olympia performances

| Show | Running time | Highlights |
| --- | --- | --- |
| Starfall | 2:24 | Orbiting moons, eclipse, supernova and a firework finale |
| Undertow | 1:52 | Refracted sunlight, drifting jellyfish, a whirlpool and breaking waves |
| Glass Cathedral | 2:00 | Stained glass, organ pipes, rose window and shafts of light |
| Firebird | 2:08 | Coals, wings of fire and ice, fountains and a golden crown |

Each show has a 16-second afterglow. The tour includes all four afterglows. Its player and Live Tree use the same frame ranges, with a monotonic clock on the Pi. The preview and offline renderer share the score in `js/performances.js`.

To rebuild after a choreography or LED map change, use the measured coordinates in strand order.

```sh
node tools/bake_performances.mjs assets/led-preview.json /tmp/performances.rgb
```

Install both `performances.rgb` and `performances.rgb.json` beside `backend/frame_clips.py` on the controller. The 22 FPS file for Olympia contains 12,496 frames with the existing 28% brightness cap. Keep the generated files off the public site.
