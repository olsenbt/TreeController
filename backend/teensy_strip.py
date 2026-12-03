"""NeoPixel-compatible output to the Teensy 4.x USB frame receiver."""

from binascii import crc_hqx
import os
import time

from led_map import PIXEL_COUNT

RGB = "RGB"
GRB = "GRB"


class NeoPixel:
    def __init__(self, pin, n, *, auto_write=True, brightness=1, pixel_order=GRB):
        import serial

        if n != PIXEL_COUNT or sorted(pixel_order) != list("BGR"):
            raise ValueError("The effect must use the configured strand length and three RGB channels.")
        endpoint = os.environ.get("TREE_SERIAL_PORT", "/dev/ttyACM0")
        self.port = serial.Serial(endpoint, baudrate=115200, timeout=.65, write_timeout=.65, exclusive=True)
        self.port.reset_input_buffer()
        self.colors = [(0, 0, 0)] * n
        self.order = tuple(RGB.index(channel) for channel in pixel_order)
        self.auto_write = auto_write
        self.brightness = brightness
        self.last_frame = 0

    def __len__(self):
        return len(self.colors)

    def __getitem__(self, index):
        return self.colors[index]

    def __setitem__(self, index, value):
        self.colors[index] = value
        if self.auto_write:
            self.show()

    def fill(self, color):
        self.colors[:] = [color] * len(self.colors)
        if self.auto_write:
            self.show()

    def show(self):
        buffer = bytes(int(color[index] * self.brightness) for color in self.colors for index in self.order)
        self._transmit(buffer)

    def _transmit(self, buffer):
        # Limit tight legacy effect loops to the serial receiver's useful frame rate.
        time.sleep(max(0, 1 / 35 - (time.monotonic() - self.last_frame)))
        # TreeReceiver sends GRB on the wire, but Seattle's strand reads RGB.
        # Compensate in the USB payload and keep the sampled RGB frame intact.
        payload = bytearray(buffer)
        payload[0::3] = buffer[1::3]
        payload[1::3] = buffer[0::3]
        packet = b"XLED" + payload + crc_hqx(payload, 0xFFFF).to_bytes(2, "big")
        self.port.write(packet)
        if self.port.read(1) != b"K":
            raise RuntimeError("The Teensy did not acknowledge a frame. Check the USB cable and TreeReceiver firmware.")
        self.last_frame = time.monotonic()
