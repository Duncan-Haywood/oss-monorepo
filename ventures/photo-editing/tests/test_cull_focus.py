"""Focus at review size (quality audit r5, defect 2:
portfolio/quality/audits/2026-11-30-photo-editing-r5.json).

Sharpness is read on a 320 x 180 downscale, where a soft frame still looks
crisp: a sigma-6 Gaussian blur of a 1200 x 800 photo read 0.31, above the
cull's 0.2 blur line, and was written as a 2-star alternate. ``focus`` reads
the busiest cell at review size and the cull rejects a still under
FOCUS_BLURRY_BELOW."""

import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from shootflow.cull import BLURRY_BELOW, FOCUS_BLURRY_BELOW, cull_folder, result_to_dict
from shootflow.ffmpeg_media import find_ffmpeg_tools
from shootflow.frame_analysis import (
    FOCUS_GRID,
    FOCUS_PATCH,
    FrameMetrics,
    _laplacian_variance,
    _read_pgm,
    analyze_media,
    focus_from_frame,
    noise_sigma_from_frame,
)

FFMPEG = shutil.which("ffmpeg")


def _metrics(dhash: str, focus: float | None, sharpness: float = 0.8) -> FrameMetrics:
    return FrameMetrics(
        sharpness=sharpness, exposure=0.8, contrast=0.5, motion=0.0, framing=0.5,
        subject_x=0.5, subject_y=0.5, mean_luma=128.0, clipped_shadows=0.0, clipped_highlights=0.0,
        dhash=dhash, tilt_degrees=0.0, tilt_confidence=0.0, noise_sigma=1.0, frames_sampled=1,
        duration_seconds=None, focus=focus,
    )


def _stripes(width: int, height: int) -> bytes:
    row = bytes((200 if (x // 4) % 2 else 60) for x in range(width))
    return row * height


class FocusFromFrameTests(unittest.TestCase):
    def test_flat_frame_has_zero_focus(self) -> None:
        self.assertEqual(focus_from_frame(bytes([120]) * (1600 * 1000), 1600, 1000), 0.0)

    def test_stripes_score_variance_over_variance_plus_sixty(self) -> None:
        # Worked from the documented formula on one patch, not read back from a cell.
        patch = _stripes(FOCUS_PATCH, FOCUS_PATCH)
        sigma = noise_sigma_from_frame(patch, FOCUS_PATCH, FOCUS_PATCH)
        v = _laplacian_variance(patch, FOCUS_PATCH, FOCUS_PATCH) - 20.0 * sigma * sigma
        self.assertGreater(v, 0.0)
        self.assertAlmostEqual(focus_from_frame(_stripes(1600, 1000), 1600, 1000), round(v / (v + 60.0), 6), places=6)

    def test_one_sharp_cell_on_a_flat_frame_is_enough(self) -> None:
        width, height = 1600, 1000
        frame = bytearray([120]) * (width * height)
        stripes = _stripes(width, height)
        # Copy stripes into the cell at grid (2, 1) only.
        x0, x1 = 2 * width // FOCUS_GRID, 3 * width // FOCUS_GRID
        for y in range(height // FOCUS_GRID, 2 * height // FOCUS_GRID):
            frame[y * width + x0 : y * width + x1] = stripes[y * width + x0 : y * width + x1]
        self.assertAlmostEqual(
            focus_from_frame(bytes(frame), width, height), focus_from_frame(stripes, width, height), places=6
        )

    def test_read_pgm(self) -> None:
        self.assertEqual(_read_pgm(b"P5\n4 3\n255\n" + bytes(range(12))), (bytes(range(12)), 4, 3))
        self.assertIsNone(_read_pgm(b"P5\n4 3\n255\n" + bytes(11)))  # truncated
        self.assertIsNone(_read_pgm(b"P5\n4 3\n65535\n" + bytes(24)))  # 16-bit
        self.assertIsNone(_read_pgm(b"P6\n4 3\n255\n" + bytes(36)))  # colour


class CullFocusGateTests(unittest.TestCase):
    def _roles(self, focus: float | None, sharpness: float = 0.8) -> tuple[str, tuple[str, ...]]:
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "a.jpg").write_bytes(b"x")
            result = cull_folder(Path(tmp), analyzer=lambda _p: (_metrics("0" * 16, focus, sharpness), None))
            (item,) = result.items
            self.assertEqual(result_to_dict(result)["items"][0]["focus"], focus)
            return item.role, item.reasons

    def test_soft_at_review_size_is_a_reject_even_when_the_thumbnail_looks_sharp(self) -> None:
        self.assertEqual(self._roles(0.09), ("reject", ("blurry",)))

    def test_threshold_boundary(self) -> None:
        self.assertEqual(self._roles(FOCUS_BLURRY_BELOW)[0], "keeper")
        self.assertEqual(self._roles(FOCUS_BLURRY_BELOW - 0.0001), ("reject", ("blurry",)))
        self.assertEqual(FOCUS_BLURRY_BELOW, 0.25)

    def test_unmeasured_focus_falls_back_to_sharpness(self) -> None:
        self.assertEqual(self._roles(None)[0], "keeper")
        self.assertEqual(self._roles(None, sharpness=BLURRY_BELOW - 0.01), ("reject", ("blurry",)))


@unittest.skipUnless(FFMPEG, "ffmpeg is required")
class ReviewSizeDecodeTests(unittest.TestCase):
    def _make(self, directory: Path, name: str, source: str) -> Path:
        path = directory / name
        subprocess.run(
            [FFMPEG, "-hide_banner", "-loglevel", "error", "-nostdin", "-f", "lavfi", "-i", source,
             "-frames:v", "1", "-q:v", "2", str(path)],
            check=True,
        )
        return path

    def test_the_audit_case_sigma_6_on_1200x800_is_rejected(self) -> None:
        tools = find_ffmpeg_tools()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sharp = self._make(root, "sharp.jpg", "testsrc2=size=1200x800")
            soft = self._make(root, "soft.jpg", "testsrc2=size=1200x800,gblur=sigma=6")
            sharp_m = analyze_media(tools, sharp, media_type="photo")
            soft_m = analyze_media(tools, soft, media_type="photo")
            # The gap the audit found: the thumbnail reading alone passes the soft frame.
            self.assertGreater(soft_m.sharpness, BLURRY_BELOW)
            assert sharp_m.focus is not None and soft_m.focus is not None
            self.assertGreater(sharp_m.focus, 0.9)
            self.assertLess(soft_m.focus, FOCUS_BLURRY_BELOW)
            # The analysis frame is the same one as before the review-size decode.
            self.assertEqual(sharp_m.frames_sampled, 1)
            result = cull_folder(root, analyzer=lambda p: (analyze_media(tools, p, media_type="photo"), None))
            roles = {i.path: (i.role, i.reasons) for i in result.items}
            self.assertEqual(roles["soft.jpg"], ("reject", ("blurry",)))
            self.assertEqual(roles["sharp.jpg"][0], "keeper")

    def test_portrait_frame_keeps_its_shape_and_video_has_no_focus(self) -> None:
        tools = find_ffmpeg_tools()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            tall = self._make(root, "tall.jpg", "testsrc2=size=800x2400")
            m = analyze_media(tools, tall, media_type="photo")
            assert m.focus is not None
            self.assertGreater(m.focus, 0.9)
            clip = root / "clip.mp4"
            subprocess.run(
                [FFMPEG, "-hide_banner", "-loglevel", "error", "-nostdin", "-f", "lavfi", "-i",
                 "testsrc2=size=320x180:rate=10", "-t", "1", "-pix_fmt", "yuv420p", str(clip)],
                check=True,
            )
            self.assertIsNone(analyze_media(tools, clip, media_type="video").focus)


if __name__ == "__main__":
    unittest.main()
