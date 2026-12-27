"""Cut the household's Ben 10 sources into private watch clips and dialogue."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess


def manifest(name):
    return json.loads(Path(__file__).with_name(name + ".json").read_text())


def jobs(source, extras_only):
    if not extras_only:
        original = source / "ben10transformations.mp4" if source.is_dir() else source
        for kind, name in (("film", "transformations"), ("line", "voice_lines")):
            for key, interval in manifest(name).items():
                yield original, key, kind, interval

    if source.is_dir():
        for filename, forms in manifest("extra_transformations").items():
            for key, clips in forms.items():
                for kind, interval in clips.items():
                    yield source / filename, key, kind, interval


def encode(output, item):
    source, key, kind, (start, end) = item
    film = kind == "film"
    duration = round(end - start, 3)
    path = output / (key + (".mp4" if film else ".mp3"))
    temporary = path.with_suffix(".tmp" + path.suffix)
    fade_in, fade_out = (.05, .12) if film else (.02, .04)
    audio = (f"loudnorm=I=-18:TP=-2:LRA=8,afade=t=in:d={fade_in},"
             f"afade=t=out:st={duration-fade_out}:d={fade_out}")
    # Bound the size of the authenticated downloads on a Pi Zero.
    codec = [
        "-vf", "scale='min(854,iw)':-2,setsar=1", "-c:v", "libx264", "-preset", "fast",
        "-crf", "23", "-maxrate", "1250k", "-bufsize", "2000k", "-threads", "3",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-ac", "2", "-c:a", "aac",
    ] if film else ["-vn", "-ac", "1", "-c:a", "libmp3lame"]
    subprocess.run([
        "ffmpeg", "-v", "error", "-nostdin", "-y", "-ss", str(start), "-t", str(duration),
        "-threads", "3", "-i", str(source), "-map_metadata", "-1", *codec, "-af", audio,
        "-ar", "44100", "-b:a", "96k", str(temporary),
    ], check=True)
    temporary.replace(path)
    print(path.name, duration, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Original compilation or folder containing all eleven videos")
    parser.add_argument("output", type=Path)
    parser.add_argument("--extras-only", action="store_true", help="Process just the ten supplemental videos")
    args = parser.parse_args()
    if args.extras_only and not args.source.is_dir():
        parser.error("--extras-only requires a source directory")
    tasks = list(jobs(args.source, args.extras_only))
    for source in {task[0] for task in tasks}:
        if source.parent.resolve() == args.output.resolve():
            parser.error("Choose a separate output folder to avoid overwriting source footage")
        if not source.is_file():
            parser.error(f"Missing source {source}")
    args.output.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as workers:
        list(workers.map(lambda item: encode(args.output, item), tasks))


if __name__ == "__main__":
    main()
