"""Extract the labeled transformations from the household's 19:09.85 compilation."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("compilation", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    times = json.loads(Path(__file__).with_name("transformations.json").read_text())

    lines = json.loads(Path(__file__).with_name("voice_lines.json").read_text())

    def encode(item):
        key, (start, end) = item
        length = round(end - start, 3)
        path = args.output / (key + ".mp4")
        temporary = path.with_suffix(".tmp.mp4")
        subprocess.run([
            "ffmpeg", "-v", "error", "-nostdin", "-y", "-ss", str(start), "-t", str(length),
            "-i", str(args.compilation), "-map_metadata", "-1", "-c:v", "libx264", "-preset", "fast",
            "-crf", "23", "-threads", "3", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            "-af", f"loudnorm=I=-18:TP=-2:LRA=8,afade=t=in:d=0.05,afade=t=out:st={length-.12}:d=0.12",
            "-ac", "2", "-ar", "44100", "-c:a", "aac", "-b:a", "96k", str(temporary),
        ], check=True)
        temporary.replace(path)
        if key in lines:
            begin, finish = lines[key]
            duration = round(finish - begin, 3)
            voice = args.output / (key + ".mp3")
            subprocess.run([
                "ffmpeg", "-v", "error", "-nostdin", "-y", "-ss", str(begin), "-t", str(duration),
                "-i", str(args.compilation), "-map_metadata", "-1", "-vn",
                "-af", f"loudnorm=I=-18:TP=-2:LRA=8,afade=t=in:d=0.02,afade=t=out:st={duration-.04}:d=0.04",
                "-ac", "1", "-ar", "44100", "-b:a", "96k", str(voice),
            ], check=True)
        print(key, length, flush=True)

    with ThreadPoolExecutor(max_workers=3) as workers:
        list(workers.map(encode, times.items()))


if __name__ == "__main__":
    main()
