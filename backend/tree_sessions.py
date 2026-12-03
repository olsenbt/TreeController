"""Remembered sign-ins signed by the individual tree controller."""

from functools import lru_cache
from hashlib import sha256
import hmac
import os
from pathlib import Path
from secrets import token_bytes
from tempfile import NamedTemporaryFile

from itsdangerous import BadData, URLSafeTimedSerializer

PREFIX = "tree-session"
MAX_AGE = 30 * 24 * 60 * 60


@lru_cache(maxsize=2)
def signing_key(path):
    try:
        key = path.read_bytes()
    except FileNotFoundError:
        # Publish a complete private key even if two requests reach a fresh install together.
        with NamedTemporaryFile(dir=path.parent, delete=False) as output:
            staged = Path(output.name)
            key = token_bytes(32)
            try:
                output.write(key)
                output.close()
                os.link(staged, path)
            except FileExistsError:
                key = path.read_bytes()
            finally:
                staged.unlink()
    if len(key) != 32:
        raise ValueError("Invalid tree session signing key")
    return key


def serializer(path, role, password):
    scoped_key = hmac.digest(signing_key(path), (role + "\0" + password).encode("utf-8"), "sha256")
    return URLSafeTimedSerializer(scoped_key, salt="tree-remember-v1", signer_kwargs={"digest_method": sha256})


def issue(path, role, password):
    return f"{PREFIX}.{role}.{serializer(path, role, password).dumps('remembered')}"


def read(path, token, passwords):
    parts = token.split(".", 2)
    if len(parts) != 3 or parts[0] != PREFIX:
        return None
    _, role, signed = parts
    password = passwords.get(role)
    if password:
        try:
            if serializer(path, role, password).loads(signed, max_age=MAX_AGE) == "remembered":
                return role
        except BadData:
            pass
    return None
