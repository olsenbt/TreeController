import json
import time
import board
import neopixel
import random
import math

# LED config
from led_map import PIXEL_COUNT
BRIGHTNESS = 0.35
FPS = 60
DELAY = 1.0 / FPS

# Flame tuning
FIRE_HEIGHT = 250        # how high the main fire glow reaches
FLICKER_INTENSITY = 0.35 # random flicker amount
FIRE_RADIUS = 380        # horizontal radius of intense fire
FIRE_FALLOFF = 0.0022    # how quickly fire dims outward

# Ember tuning
EMBER_SPAWN_CHANCE = 0.05  # chance an ember spawns each frame
EMBER_SPEED = 4.0          # movement speed per frame
EMBER_LIFETIME = 2300      # max lifetime in ms
EMBER_FADE = 0.005         # fade per frame
EMBER_COLORS = [
    (255, 120, 0),   # hot orange
    (255, 200, 40),  # yellow-orange
    (255, 80, 0),    # deeper ember red-orange
]

# GRB for WS2811!
def GRB(r, g, b):
    return (g, r, b)

pixels = neopixel.NeoPixel(board.D18, PIXEL_COUNT, auto_write=False, brightness=BRIGHTNESS)

# Load 3D coordinates
with open("led_positions.json", "r") as f:
    led_positions = json.load(f)

min_y = min(pos["y"] for pos in led_positions.values())
max_y = max(pos["y"] for pos in led_positions.values())

# Normalize Y height for fire gradient
def normalized_height(y):
    return (y - min_y) / (max_y - min_y + 1)

# Ember objects -----------------------------------------------------
class Ember:
    def __init__(self, idx, pos):
        self.idx = idx
        self.x = pos["x"]
        self.y = pos["y"]
        self.z = pos["z"]
        self.color = random.choice(EMBER_COLORS)
        self.life = EMBER_LIFETIME

    def update(self):
        # Embers drift upward with slight wobble
        self.y += EMBER_SPEED
        self.x += random.uniform(-1.2, 1.2)
        self.z += random.uniform(-1.2, 1.2)
        self.life -= (DELAY * 1000)
        return self.life > 0

    def get_color(self):
        fade = max(0, self.life / EMBER_LIFETIME)
        r = int(self.color[0] * fade)
        g = int(self.color[1] * fade)
        b = int(self.color[2] * fade)
        return GRB(r, g, b)

embers = []


# Main fire function ------------------------------------------------
def fire_color_for_led(pos):
    y = pos["y"]
    x = pos["x"]
    z = pos["z"]

    # Normalized vertical position 0.0–1.0
    ny = normalized_height(y)

    # fire intensity diminishes with height
    base_intensity = max(0, 1.0 - (ny * 8))
    if y - min_y > FIRE_HEIGHT:
        base_intensity *= 0.25

    # radial falloff (makes a glowing cone)
    dist = math.sqrt(x*x + z*z)
    radial = math.exp(-FIRE_FALLOFF * (dist - FIRE_RADIUS))

    flame = base_intensity * radial

    # flicker
    flame += random.uniform(-FLICKER_INTENSITY, FLICKER_INTENSITY)
    flame = max(0, min(flame, 1))

    # Fire gradient from red → orange → yellow
    if flame > 0.7:
        color = (255, 180, 40)   # yellow-orange
    elif flame > 0.4:
        color = (255, 90, 0)     # orange
    else:
        color = (180, 10, 0)     # deep red

    r = int(color[0] * flame)
    g = int(color[1] * flame)
    b = int(color[2] * flame)

    return GRB(r, g, b)


# Main loop ---------------------------------------------------------
try:
    while True:
        frame_time = time.time()

        # Update embers
        new_embers = []
        for ember in embers:
            if ember.update():
                new_embers.append(ember)
        embers = new_embers

        # Spawn new embers near the base
        if random.random() < EMBER_SPAWN_CHANCE:
            # choose a random LED near base (lowest 10% Y)
            low_leds = [i for i, p in led_positions.items() if p["y"] < (min_y + (max_y-min_y)*0.12)]
            if low_leds:
                idx = int(random.choice(low_leds))
                embers.append(Ember(idx, led_positions[str(idx)]))

        # Draw the fire glow + embers
        for i in range(PIXEL_COUNT):
            pos = led_positions[str(i)]
            pixels[i] = fire_color_for_led(pos)

        # Overlay embers (brighter than background)
        for ember in embers:
            # Find nearest LED to ember's (x,y,z)
            # fast approximate by direct index of its origin point
            idx = ember.idx
            if 0 <= idx < PIXEL_COUNT:
                pixels[idx] = ember.get_color()

        pixels.show()

        # target framerate
        dt = time.time() - frame_time
        if dt < DELAY:
            time.sleep(DELAY - dt)

except KeyboardInterrupt:
    pixels.fill((0, 0, 0))
    pixels.show()
