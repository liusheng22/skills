"""Inspect original sticker bytes without transcoding or external dependencies."""
import struct


def image_info(raw):
    if raw.startswith((b"GIF87a", b"GIF89a")) and len(raw) >= 13:
        pos = 13 + (3 * (2 ** ((raw[10] & 7) + 1)) if raw[10] & 128 else 0)
        frames = 0
        while pos < len(raw):
            kind = raw[pos]
            pos += 1
            if kind == 0x3B:
                return {"mime": "image/gif", "frame_count": frames, "animated": frames > 1} if frames else None
            if kind == 0x2C:
                if pos + 9 > len(raw):
                    return None
                packed = raw[pos + 8]
                pos += 9 + (3 * (2 ** ((packed & 7) + 1)) if packed & 128 else 0)
                pos += 1  # LZW minimum code size
                frames += 1
            elif kind == 0x21:
                pos += 1  # extension label
            else:
                return None
            while pos < len(raw):
                size = raw[pos]
                pos += 1
                if size == 0:
                    break
                pos += size
        return None
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        pos, frames = 8, 1
        while pos + 12 <= len(raw):
            size = struct.unpack_from(">I", raw, pos)[0]
            kind = raw[pos + 4:pos + 8]
            if pos + 12 + size > len(raw):
                return None
            if kind == b"acTL" and size == 8:
                frames = struct.unpack_from(">I", raw, pos + 8)[0]
            pos += 12 + size
            if kind == b"IEND":
                return {"mime": "image/png", "frame_count": frames, "animated": frames > 1}
        return None
    if raw.startswith(b"RIFF") and raw[8:12] == b"WEBP":
        pos, frames = 12, 0
        while pos + 8 <= len(raw):
            size = struct.unpack_from("<I", raw, pos + 4)[0]
            if pos + 8 + size > len(raw):
                return None
            if raw[pos:pos + 4] == b"ANMF":
                frames += 1
            pos += 8 + size + (size & 1)
        return {"mime": "image/webp", "frame_count": max(1, frames), "animated": frames > 1}
    if raw.startswith(b"\xff\xd8\xff") and raw.endswith(b"\xff\xd9"):
        return {"mime": "image/jpeg", "frame_count": 1, "animated": False}
    return None
