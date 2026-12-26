"""Corpse-light moth: a small pale moth that shines a sick green, the kind seen over fresh graves."""
import rune_moth


def model():
    return rune_moth.model('glow_moth', k=0.85, hover=2.5, size=0.58, palette=((0x1a2a0c, 0x6c8a48, 0xc4dc98), (0x14200a, 0x4c6830, 0x94ae68), (0x4a8a10, 0xc8ff70, 0xf0ffd0)), tris=2000)
