import math
import random
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from shootflow.analysis import group_near_duplicates
from shootflow.ffmpeg_media import find_ffmpeg_tools
from shootflow.frame_analysis import (
    FRAME_HEIGHT,
    FRAME_WIDTH,
    analyze_media,
    crop_dhashes,
    crop_distance,
    dhash_hex,
    framing_from_frame,
    hamming_distance,
    metrics_from_frames,
    noise_sigma_from_frame,
    pan_distance,
    pan_other_distance,
    tilt_from_frame,
    zoom_dhashes,
    zoom_distance,
)
from shootflow.frame_analysis import _aspect_from_banner
from shootflow.story import AssetAnalysis

FFMPEG = shutil.which("ffmpeg")
SIZE = FRAME_WIDTH * FRAME_HEIGHT


def _checker(low: int, high: int, cell: int = 8) -> bytes:
    return bytes(
        high if ((x // cell) + (y // cell)) % 2 else low
        for y in range(FRAME_HEIGHT)
        for x in range(FRAME_WIDTH)
    )


def _gradient() -> bytes:
    return bytes(int(x * 255 / (FRAME_WIDTH - 1)) for _ in range(FRAME_HEIGHT) for x in range(FRAME_WIDTH))


def _patch(cx: int, cy: int, half: int = 20) -> bytes:
    """Flat grey frame with one checkered patch centred on (cx, cy) pixels."""

    return bytes(
        200 if (abs(x - cx) < half and abs(y - cy) < half and ((x // 4) + (y // 4)) % 2) else 100
        for y in range(FRAME_HEIGHT)
        for x in range(FRAME_WIDTH)
    )


def _horizon(degrees: float) -> bytes:
    """Dark ground under a bright sky; the boundary leans ``degrees`` (right side lower)."""

    slope = math.tan(math.radians(degrees))
    # A soft edge (a 10 px ramp), as a lens renders it; a hard staircase has no angle to read.
    norm = math.sqrt(1.0 + slope * slope)
    return bytes(
        round(125 - 75 * max(-1.0, min(1.0, (y - FRAME_HEIGHT / 2 - (x - FRAME_WIDTH / 2) * slope) / norm / 5.0)))
        for y in range(FRAME_HEIGHT)
        for x in range(FRAME_WIDTH)
    )


class TiltTests(unittest.TestCase):
    def test_level_horizon_has_no_tilt(self) -> None:
        tilt, confidence = tilt_from_frame(_horizon(0))
        self.assertAlmostEqual(tilt, 0.0, delta=0.3)
        self.assertGreater(confidence, 0.8)

    def test_leaning_horizon_is_measured_with_its_sign(self) -> None:
        for degrees in (-4.0, 3.0, 6.0):
            tilt, _ = tilt_from_frame(_horizon(degrees))
            self.assertAlmostEqual(tilt, degrees, delta=1.0, msg=f"{degrees}")

    def test_squashed_frame_is_read_back_with_the_pictures_own_aspect(self) -> None:
        # A 4:3 picture stretched into the 16:9 frame: a 6 degree lean (tan 0.105)
        # is drawn with tan 0.105 * 0.75, about 4.5 degrees.
        squashed = _horizon(math.degrees(math.atan(math.tan(math.radians(6.0)) * 0.75)))
        raw, _ = tilt_from_frame(squashed)
        fixed, _ = tilt_from_frame(squashed, stretch=(4 / 3) / (16 / 9))
        self.assertAlmostEqual(raw, 4.5, delta=0.6)
        self.assertAlmostEqual(fixed, 6.0, delta=0.6)

    def test_grain_and_texture_do_not_vote(self) -> None:
        rng = random.Random(3)
        noise = bytes(rng.randrange(60, 200) for _ in range(SIZE))
        _, confidence = tilt_from_frame(noise)
        self.assertLess(confidence, 0.1)  # chance (3/30) is subtracted, so noise reads about 0

    def test_aspect_comes_from_the_ffmpeg_banner(self) -> None:
        line = "  Stream #0:0: Video: mjpeg (Baseline), yuvj420p, {size} [SAR {sar} DAR 4:3], 25 fps"
        self.assertAlmostEqual(_aspect_from_banner(line.format(size="640x480", sar="1:1")), 4 / 3)
        self.assertAlmostEqual(_aspect_from_banner(line.format(size="1440x1080", sar="4:3")), 16 / 9)
        sideways = line.format(size="4000x3000", sar="1:1") + "\n displaymatrix: rotation of -90.00 degrees"
        self.assertAlmostEqual(_aspect_from_banner(sideways), 3 / 4)
        self.assertIsNone(_aspect_from_banner("no video here"))

    def test_flat_frame_and_diagonals_are_not_penalised(self) -> None:
        self.assertEqual(tilt_from_frame(bytes([120]) * SIZE), (0.0, 0.0))
        diagonal = bytes(200 if (x + y) % 40 < 20 else 50 for y in range(FRAME_HEIGHT) for x in range(FRAME_WIDTH))
        _, confidence = tilt_from_frame(diagonal)
        self.assertLess(confidence, 0.1)

    def test_crooked_horizon_loses_story_score(self) -> None:
        level = metrics_from_frames([_horizon(0)])
        crooked = metrics_from_frames([_horizon(5)])
        self.assertEqual(level.level, 1.0)
        self.assertLess(crooked.level, 0.2)
        self.assertLess(crooked.story_score, level.story_score)


def _noisy(base: bytes, sigma: float, seed: int = 7) -> bytes:
    rng = random.Random(seed)
    return bytes(max(0, min(255, round(v + rng.gauss(0.0, sigma)))) for v in base)


class NoiseTests(unittest.TestCase):
    def test_clean_frames_read_zero_and_gradients_are_not_grain(self) -> None:
        self.assertEqual(noise_sigma_from_frame(bytes([120]) * SIZE), 0.0)
        self.assertLess(noise_sigma_from_frame(_gradient()), 0.5)
        self.assertLess(noise_sigma_from_frame(_checker(40, 200)), 0.5)

    def test_added_grain_is_recovered_within_a_fifth(self) -> None:
        for sigma in (4.0, 8.0, 12.0):
            measured = noise_sigma_from_frame(_noisy(bytes([128]) * SIZE, sigma))
            self.assertAlmostEqual(measured, sigma, delta=0.2 * sigma, msg=f"{sigma}")

    def test_grain_does_not_pass_for_sharpness(self) -> None:
        flat = metrics_from_frames([bytes([128]) * SIZE])
        grainy = metrics_from_frames([_noisy(bytes([128]) * SIZE, 10.0)])
        self.assertLess(grainy.sharpness, 0.5)  # raw Laplacian variance would score about 0.97
        self.assertGreater(grainy.noise, 0.5)
        self.assertLess(flat.noise, 0.01)

    def test_grain_on_a_sharp_frame_costs_technical_score(self) -> None:
        clean = metrics_from_frames([_checker(40, 200)])
        grainy = metrics_from_frames([_noisy(_checker(40, 200), 12.0)])
        self.assertEqual(clean.noise, 0.0)
        self.assertGreater(grainy.noise, 0.8)
        self.assertLess(grainy.technical_score, clean.technical_score)


class FramingTests(unittest.TestCase):
    def test_flat_frame_is_neutral(self) -> None:
        self.assertEqual(framing_from_frame(bytes([120]) * SIZE), (0.5, 0.5, 0.5))

    def test_subject_on_a_thirds_point_beats_one_in_the_corner(self) -> None:
        thirds, x, y = framing_from_frame(_patch(FRAME_WIDTH // 3, FRAME_HEIGHT // 3))
        corner, _, _ = framing_from_frame(_patch(24, 24))
        self.assertAlmostEqual(x, 1 / 3, delta=0.05)
        self.assertAlmostEqual(y, 1 / 3, delta=0.05)
        self.assertGreater(thirds, 0.8)
        self.assertGreater(thirds, corner + 0.3)

    def test_isolated_subject_beats_even_texture_at_the_centre(self) -> None:
        isolated, _, _ = framing_from_frame(_patch(FRAME_WIDTH // 2, FRAME_HEIGHT // 2))
        texture, _, _ = framing_from_frame(_checker(40, 200))
        self.assertGreater(isolated, texture)

    def test_metrics_carry_framing_into_story_score(self) -> None:
        good = metrics_from_frames([_patch(FRAME_WIDTH // 3, FRAME_HEIGHT // 3)])
        bad = metrics_from_frames([_patch(24, 24)])
        self.assertGreater(good.framing, bad.framing)
        self.assertGreater(good.story_score, bad.story_score)


class MetricsFromFramesTests(unittest.TestCase):
    def test_flat_frame_is_unsharp_and_sharp_frame_scores_higher(self) -> None:
        flat = metrics_from_frames([bytes([120]) * SIZE])
        sharp = metrics_from_frames([_checker(40, 200)])
        self.assertEqual(flat.sharpness, 0.0)
        self.assertGreater(sharp.sharpness, 0.9)
        self.assertGreater(sharp.technical_score, flat.technical_score)

    def test_exposure_penalises_dark_and_blown_frames(self) -> None:
        good = metrics_from_frames([_gradient()])
        dark = metrics_from_frames([bytes([3]) * SIZE])
        blown = metrics_from_frames([bytes([252]) * SIZE])
        self.assertGreater(good.exposure, 0.6)
        self.assertEqual(dark.exposure, 0.0)
        self.assertEqual(blown.exposure, 0.0)
        self.assertEqual(dark.clipped_shadows, 1.0)
        self.assertEqual(blown.clipped_highlights, 1.0)

    def test_motion_is_zero_for_one_frame_and_grows_with_change(self) -> None:
        still = metrics_from_frames([bytes([100]) * SIZE] * 3)
        moving = metrics_from_frames([bytes([20]) * SIZE, bytes([120]) * SIZE, bytes([20]) * SIZE])
        self.assertEqual(metrics_from_frames([bytes([100]) * SIZE]).motion, 0.0)
        self.assertEqual(still.motion, 0.0)
        self.assertEqual(moving.motion, 1.0)

    def test_scores_stay_in_unit_range(self) -> None:
        for frame in (bytes(SIZE), bytes([255]) * SIZE, _checker(0, 255), _gradient()):
            m = metrics_from_frames([frame])
            for score in (m.technical_score, m.aesthetic_score, m.story_score, m.sharpness, m.exposure):
                self.assertTrue(0.0 <= score <= 1.0)

    def test_dhash_separates_different_layouts_and_ignores_brightness(self) -> None:
        gradient = _gradient()
        brighter = bytes(min(255, v + 20) for v in gradient)
        reversed_gradient = bytes(255 - v for v in gradient)
        self.assertEqual(hamming_distance(dhash_hex(gradient), dhash_hex(brighter)), 0)
        self.assertGreater(hamming_distance(dhash_hex(gradient), dhash_hex(reversed_gradient)), 40)


def _scene(seed: int):
    """A smooth random scene, f(u, v) for u, v in 0..1, made of a few sinusoids."""

    rng = random.Random(seed)
    waves = [
        (rng.uniform(1, 6), rng.uniform(1, 6), rng.uniform(0, 2 * math.pi), rng.uniform(20, 60))
        for _ in range(6)
    ]

    def value(u: float, v: float) -> float:
        return 128 + sum(a * math.sin(2 * math.pi * (fx * u + fy * v) + ph) for fx, fy, ph, a in waves) / 3

    return value


def _view(scene, x0: float, y0: float, size: float) -> bytes:
    """Render the window [x0, x0 + size] x [y0, y0 + size] of a scene to a frame."""

    out = bytearray(SIZE)
    for y in range(FRAME_HEIGHT):
        v = y0 + size * (y + 0.5) / FRAME_HEIGHT
        for x in range(FRAME_WIDTH):
            out[y * FRAME_WIDTH + x] = max(0, min(255, int(scene(x0 + size * (x + 0.5) / FRAME_WIDTH, v))))
    return bytes(out)


def _ints(hashes: tuple[str, ...]) -> tuple[int, ...]:
    return tuple(int(h, 16) for h in hashes)


class CropHashTests(unittest.TestCase):
    def test_nine_windows_and_metrics_carry_them(self) -> None:
        frame = _view(_scene(1), 0.0, 0.0, 1.0)
        crops = crop_dhashes(frame)
        self.assertEqual(len(crops), 25)
        self.assertTrue(all(len(h) == 16 for h in crops))
        self.assertEqual(metrics_from_frames([frame]).dhash_crops, crops)

    def test_identical_frames_have_zero_crop_distance(self) -> None:
        crops = _ints(crop_dhashes(_view(_scene(2), 0.0, 0.0, 1.0)))
        self.assertEqual(crop_distance(crops, crops), 0)

    def test_a_pan_matches_in_the_windows_not_the_whole_frame(self) -> None:
        scene = _scene(3)
        left, right = _view(scene, 0.0, 0.0, 0.92), _view(scene, 0.04, 0.02, 0.92)
        whole = hamming_distance(dhash_hex(left), dhash_hex(right))
        shifted = crop_distance(_ints(crop_dhashes(left)), _ints(crop_dhashes(right)))
        self.assertGreater(whole, 8)
        self.assertLessEqual(shifted, 4)
        self.assertLess(shifted, whole)

    def test_missing_crops_never_match(self) -> None:
        crops = _ints(crop_dhashes(_view(_scene(4), 0.0, 0.0, 1.0)))
        self.assertEqual(crop_distance((), crops), 64)
        self.assertEqual(crop_distance(crops, crops[:4]), 64)


class PanWindowTests(unittest.TestCase):
    def test_a_ten_percent_pan_matches_off_centre_windows(self) -> None:
        # A 10% pan moves the content 11.1% of the frame, past the 6% the centre window reaches.
        scene = _scene(8)
        left, right = _view(scene, 0.0, 0.05, 0.9), _view(scene, 0.1, 0.05, 0.9)
        crops_l, crops_r = _ints(crop_dhashes(left)), _ints(crop_dhashes(right))
        panned = pan_distance(crops_l, crops_r)
        self.assertLessEqual(panned, 4)
        self.assertLess(panned, crop_distance(crops_l, crops_r))
        self.assertEqual(panned, pan_distance(crops_r, crops_l))

    def test_missing_crops_never_match(self) -> None:
        crops = _ints(crop_dhashes(_view(_scene(9), 0.0, 0.0, 1.0)))
        self.assertEqual(pan_distance((), crops), 64)
        self.assertEqual(pan_distance(crops, crops[:4]), 64)

    def test_every_far_offset_has_one_pair(self) -> None:
        from shootflow.frame_analysis import CROP_STEPS, _PAN_PAIRS

        n, c = CROP_STEPS, CROP_STEPS // 2
        offsets = {(a % n - b % n, a // n - b // n) for a, b in _PAN_PAIRS}
        self.assertEqual(len(offsets), len(_PAN_PAIRS))
        self.assertEqual(len(offsets), (2 * n - 1) ** 2 - (2 * c + 1) ** 2)
        self.assertTrue(all(abs(dx) > c or abs(dy) > c for dx, dy in offsets))


class FineOffsetTests(unittest.TestCase):
    def test_marks_cover_every_whole_percent_offset(self) -> None:
        from shootflow.frame_analysis import _FINE_GRID, _FINE_N, _FINE_PAIRS, FINE_MARKS

        self.assertEqual({a - b for a in FINE_MARKS for b in FINE_MARKS}, set(range(-12, 13)))
        n = _FINE_N
        offsets = {(FINE_MARKS[a % n] - FINE_MARKS[b % n], FINE_MARKS[a // n] - FINE_MARKS[b // n]) for a, b in _FINE_PAIRS}
        self.assertEqual(len(offsets), len(_FINE_PAIRS))
        self.assertEqual(len(offsets), 25 * 25 - 9 * 9)  # every offset off the 3% lattice
        self.assertEqual(sorted(set(_FINE_GRID)), list(range(49)))

    def test_fine_windows_extend_the_crop_grid(self) -> None:
        from shootflow.frame_analysis import _FINE_EXTRA, fine_dhashes, metrics_from_frames

        frame = _view(_scene(12), 0.0, 0.0, 1.0)
        fine = fine_dhashes(frame)
        self.assertEqual(len(fine), len(_FINE_EXTRA))
        self.assertEqual(len(fine), 24)
        self.assertEqual(metrics_from_frames([frame]).dhash_fine, fine)

    def test_a_pan_between_the_crop_steps_lines_up(self) -> None:
        # A 7% pan moves the content 7.5% of the frame: 1.5% from the crop grid's
        # 6% and 9%, 0.5% from the fine grid's 7% and 8%.
        from shootflow.frame_analysis import fine_dhashes, fine_distance

        scene = _scene(13)
        left, right = _view(scene, 0.0, 0.0, 0.93), _view(scene, 0.07, 0.07, 0.93)
        cl, cr = _ints(crop_dhashes(left)), _ints(crop_dhashes(right))
        fl, fr = _ints(fine_dhashes(left)), _ints(fine_dhashes(right))
        coarse = min(crop_distance(cl, cr), pan_distance(cl, cr))
        fine = fine_distance(cl, fl, cr, fr)
        self.assertLessEqual(fine, 3)
        self.assertLess(fine, coarse)

    def test_packed_check_agrees_and_old_rows_never_match(self) -> None:
        from shootflow.frame_analysis import fine_distance, fine_pack, fine_within

        rng = random.Random(14)
        for _ in range(400):
            ca = tuple(rng.getrandbits(64) for _ in range(25))
            fa = tuple(rng.getrandbits(64) for _ in range(24))
            pool = ca + fa
            cb = tuple(pool[rng.randrange(49)] ^ rng.getrandbits(64) & rng.getrandbits(64) & rng.getrandbits(64)
                       for _ in range(25))
            fb = tuple(pool[rng.randrange(49)] ^ rng.getrandbits(64) & rng.getrandbits(64) & rng.getrandbits(64)
                       for _ in range(24))
            d = fine_distance(ca, fa, cb, fb)
            pa, pb = fine_pack(ca, fa), fine_pack(cb, fb)
            for limit in (d - 1, d, d + 1):
                self.assertEqual(fine_within(pa, pb, limit), 0 <= limit and d <= limit, (d, limit))
        self.assertEqual(fine_distance(ca, (), cb, fb), 64)
        self.assertEqual(fine_pack(ca, ()), ())
        self.assertFalse(fine_within((), fine_pack(cb, fb), 63))


class PackedWindowTests(unittest.TestCase):
    def test_packed_check_agrees_with_both_distances(self) -> None:
        from shootflow.frame_analysis import other_pack, other_within, window_pack, windows_within

        rng = random.Random(11)
        for _ in range(1500):
            a = tuple(rng.getrandbits(64) for _ in range(25))
            # Some windows of b sit a few bits from windows of a, so both kinds come near their limits.
            b = tuple(a[rng.randrange(25)] ^ rng.getrandbits(64) & rng.getrandbits(64) & rng.getrandbits(64)
                      for _ in range(25))
            crop, pan, other = crop_distance(a, b), pan_distance(a, b), pan_other_distance(a, b)
            pa, pb = window_pack(a), window_pack(b)
            for cl, pl in ((crop, -1), (crop - 1, -1), (-1, pan), (-1, pan - 1), (crop - 1, pan - 1), (crop, pan), (63, -5)):
                want = (cl >= 0 and crop <= cl) or (pl >= 0 and pan <= pl)
                self.assertEqual(windows_within(pa, pb, cl, pl), want, (crop, pan, cl, pl))
            oa, ob = other_pack(a), other_pack(b)
            for ol in (other, other - 1, -1, 63, 70):
                self.assertEqual(other_within(oa, ob, ol), ol >= 0 and other <= ol, (other, ol))

    def test_other_pan_pairs_fill_every_far_offset(self) -> None:
        from shootflow.frame_analysis import _PAN_OTHER_PAIRS, _PAN_PAIRS, CROP_STEPS

        n, c = CROP_STEPS, CROP_STEPS // 2
        both = set(_PAN_PAIRS) | set(_PAN_OTHER_PAIRS)
        self.assertEqual(len(both), len(_PAN_PAIRS) + len(_PAN_OTHER_PAIRS))
        want = {
            (ay * n + ax, by * n + bx)
            for ay in range(n) for ax in range(n) for by in range(n) for bx in range(n)
            if abs(ax - bx) > c or abs(ay - by) > c
        }
        self.assertEqual(both, want)
        self.assertEqual(len(both), 264)

    def test_missing_crops_never_match_packed(self) -> None:
        from shootflow.frame_analysis import window_pack, windows_within

        crops = _ints(crop_dhashes(_view(_scene(9), 0.0, 0.0, 1.0)))
        self.assertEqual(window_pack(crops[:4]), ())
        self.assertFalse(windows_within((), window_pack(crops), 63, 63))
        self.assertTrue(windows_within(window_pack(crops), window_pack(crops), 0, -1))


class ZoomHashTests(unittest.TestCase):
    def test_hundred_windows_and_metrics_carry_them(self) -> None:
        frame = _view(_scene(5), 0.0, 0.0, 1.0)
        zooms = zoom_dhashes(frame)
        self.assertEqual(len(zooms), 100)
        self.assertTrue(all(len(h) == 16 for h in zooms))
        self.assertEqual(metrics_from_frames([frame]).dhash_zooms, zooms)

    def test_a_corner_zoom_matches_a_zoom_window_better_than_the_crop_windows(self) -> None:
        scene = _scene(6)
        wide, tight = _view(scene, 0.0, 0.0, 1.0), _view(scene, 0.0, 0.0, 0.9)
        whole = hamming_distance(dhash_hex(wide), dhash_hex(tight))
        zoomed = zoom_distance(
            int(dhash_hex(wide), 16), _ints(zoom_dhashes(wide)), int(dhash_hex(tight), 16), _ints(zoom_dhashes(tight))
        )
        shifted = crop_distance(_ints(crop_dhashes(wide)), _ints(crop_dhashes(tight)))
        self.assertGreater(whole, 8)
        self.assertLessEqual(zoomed, 2)
        self.assertLess(zoomed, shifted)
        # Symmetric: which frame is the tighter one does not matter.
        self.assertEqual(
            zoomed,
            zoom_distance(
                int(dhash_hex(tight), 16), _ints(zoom_dhashes(tight)), int(dhash_hex(wide), 16), _ints(zoom_dhashes(wide))
            ),
        )

    def test_missing_zooms_never_match(self) -> None:
        frame = _view(_scene(7), 0.0, 0.0, 1.0)
        h, zooms = int(dhash_hex(frame), 16), _ints(zoom_dhashes(frame))
        self.assertEqual(zoom_distance(h, (), h, zooms), 64)
        self.assertEqual(zoom_distance(h, zooms, h, zooms[:25]), 64)


class NearDuplicateGroupingTests(unittest.TestCase):
    def _asset(self, name: str, phash: str | None, media: str = "photo") -> AssetAnalysis:
        return AssetAnalysis(
            asset_path=f"graded/{name}",
            media_type=media,  # type: ignore[arg-type]
            scene_label=f"frame_{name}",
            aesthetic_score=0.5,
            story_score=0.5,
            technical_score=0.5,
            motion_score=0.0,
            perceptual_hash=phash,
        )

    def test_close_hashes_share_the_first_assets_label_transitively(self) -> None:
        a = self._asset("a.jpg", "0000000000000000")
        b = self._asset("b.jpg", "00000000000000ff")  # 8 bits from a
        c = self._asset("c.jpg", "000000000000ffff")  # 8 bits from b, 16 from a
        far = self._asset("z.jpg", "ffffffffffffffff")
        grouped = {item.asset_path: item.scene_label for item in group_near_duplicates([c, far, b, a])}
        self.assertEqual(grouped["graded/b.jpg"], "frame_a.jpg")
        self.assertEqual(grouped["graded/c.jpg"], "frame_a.jpg")
        self.assertEqual(grouped["graded/z.jpg"], "frame_z.jpg")

    def test_assets_without_hashes_and_videos_are_untouched(self) -> None:
        plain = self._asset("a.jpg", None)
        video = self._asset("b.mp4", "0000000000000000", media="video")
        other = self._asset("c.jpg", "0000000000000000")
        grouped = group_near_duplicates([plain, video, other])
        self.assertEqual([item.scene_label for item in grouped], ["frame_a.jpg", "frame_b.mp4", "frame_c.jpg"])

    def test_indexed_grouping_matches_the_all_pairs_scan(self) -> None:
        # The grouping searches a pigeonhole index instead of comparing every
        # pair; pin it against the plain all-pairs single-linkage it replaced,
        # on burst-heavy shoots, a shoot of identical frames, distances right at
        # the threshold and short hashes (fewer bits than index blocks).
        def all_pairs(analyses: list[AssetAnalysis]) -> dict[str, str]:
            hashed = sorted(
                (item for item in analyses if item.perceptual_hash and item.media_type == "photo"),
                key=lambda item: item.asset_path,
            )
            parent = list(range(len(hashed)))

            def find(index: int) -> int:
                while parent[index] != index:
                    index = parent[index]
                return index

            for i in range(len(hashed)):
                for j in range(i + 1, len(hashed)):
                    if hamming_distance(hashed[i].perceptual_hash or "", hashed[j].perceptual_hash or "") <= 8:
                        root_i, root_j = find(i), find(j)
                        if root_i != root_j:
                            parent[max(root_i, root_j)] = min(root_i, root_j)
            labels = {item.asset_path: hashed[find(index)].scene_label for index, item in enumerate(hashed)}
            return {item.asset_path: labels.get(item.asset_path, item.scene_label) for item in analyses}

        def shoot(seed: int, count: int, *, digits: int = 16, burst: float = 0.5, flips: int = 10) -> list[AssetAnalysis]:
            rng = random.Random(seed)
            bits = digits * 4
            assets: list[AssetAnalysis] = []
            previous: int | None = None
            for index in range(count):
                if previous is not None and rng.random() < burst:
                    value = previous
                    for _ in range(rng.randint(0, flips)):
                        value ^= 1 << rng.randrange(bits)
                else:
                    value = rng.getrandbits(bits)
                previous = value
                media = "video" if rng.random() < 0.05 else "photo"
                phash = None if rng.random() < 0.05 else f"{value:0{digits}x}"
                assets.append(self._asset(f"IMG_{index:04d}.JPG", phash, media))
            rng.shuffle(assets)
            return assets

        cases = [shoot(seed, 300) for seed in range(6)]
        cases.append(shoot(10, 200, burst=0.9, flips=3))
        cases.append(shoot(11, 60, burst=1.0, flips=0))
        cases.append(shoot(12, 120, digits=1, burst=0.3))
        cases.append(shoot(13, 120, digits=2))
        threshold = [
            self._asset("t0.jpg", "0000000000000000"),
            self._asset("t1.jpg", "00000000000001ff"),  # 9 bits: not close
            self._asset("t2.jpg", "8040201008040201"),  # 8 bits spread one per byte
            self._asset("t3.jpg", "ffffffffffffffff"),
            self._asset("t4.jpg", "FFFFFFFFFFFFFF00"),  # upper case, 8 bits from t3
        ]
        cases.append(threshold)
        for analyses in cases:
            grouped = {item.asset_path: item.scene_label for item in group_near_duplicates(analyses)}
            self.assertEqual(grouped, all_pairs(analyses))
        grouped = {item.asset_path: item.scene_label for item in group_near_duplicates(threshold)}
        self.assertEqual(grouped["graded/t1.jpg"], "frame_t1.jpg")
        self.assertEqual(grouped["graded/t2.jpg"], "frame_t0.jpg")
        self.assertEqual(grouped["graded/t4.jpg"], "frame_t3.jpg")


@unittest.skipUnless(FFMPEG, "ffmpeg is required")
class AnalyzeMediaTests(unittest.TestCase):
    def _make(self, directory: Path, name: str, *args: str) -> Path:
        path = directory / name
        subprocess.run(
            [FFMPEG, "-hide_banner", "-loglevel", "error", "-nostdin", *args, str(path)],
            check=True,
        )
        return path

    def test_real_photo_blur_and_exposure_and_video_duration(self) -> None:
        tools = find_ffmpeg_tools()
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            sharp = self._make(root, "sharp.png", "-f", "lavfi", "-i", "testsrc2=size=640x360", "-frames:v", "1")
            blurred = self._make(
                root, "blur.png", "-f", "lavfi", "-i", "testsrc2=size=640x360,gblur=sigma=12", "-frames:v", "1"
            )
            dark = self._make(
                root, "dark.png", "-f", "lavfi", "-i", "testsrc2=size=640x360,eq=brightness=-0.9", "-frames:v", "1"
            )
            clip = self._make(
                root, "clip.mp4", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=10", "-t", "3",
                "-pix_fmt", "yuv420p",
            )
            sharp_m = analyze_media(tools, sharp, media_type="photo")
            self.assertGreater(sharp_m.sharpness, analyze_media(tools, blurred, media_type="photo").sharpness)
            self.assertLess(analyze_media(tools, dark, media_type="photo").exposure, sharp_m.exposure)
            clip_m = analyze_media(tools, clip, media_type="video")
            self.assertAlmostEqual(clip_m.duration_seconds or 0.0, 3.0, delta=0.2)
            self.assertGreater(clip_m.frames_sampled, 1)
            self.assertGreater(clip_m.motion, 0.0)
            # The blurred copy is the same shot, so it lands within the grouping radius.
            self.assertLessEqual(
                hamming_distance(sharp_m.dhash, analyze_media(tools, blurred, media_type="photo").dhash), 8
            )


if __name__ == "__main__":
    unittest.main()


@unittest.skipUnless(FFMPEG, "ffmpeg is required")
class LumaWeightTests(unittest.TestCase):
    """Cull luma is Rec. 709 / sRGB, not ffmpeg's BT.601 ``format=gray`` default.

    Expected levels are 255 x the Rec. 709 weights (ITU-R BT.709-6, item 3.2:
    Y' = 0.2126 R' + 0.7152 G' + 0.0722 B'): red 54, green 182, blue 18. BT.601
    would give 76, 149 and 29. Audit 2026-11-19-photo-editing-r4.json, defect 1.
    """

    def _mean_luma(self, colour: str, suffix: str, *extra: str) -> float:
        tools = find_ffmpeg_tools()
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / f"swatch{suffix}"
            subprocess.run(
                [FFMPEG, "-hide_banner", "-loglevel", "error", "-nostdin", "-f", "lavfi",
                 "-i", f"color=c={colour}:s=640x360", "-frames:v", "1", *extra, str(path)],
                check=True,
            )
            return analyze_media(tools, path, media_type="photo").mean_luma

    def test_primaries_read_with_rec709_weights(self) -> None:
        for colour, expected in (("0xFF0000", 54), ("0x00FF00", 182), ("0x0000FF", 18)):
            with self.subTest(colour=colour):
                self.assertAlmostEqual(self._mean_luma(colour, ".png"), expected, delta=1.5)

    def test_yuv_sources_agree_with_rgb_sources(self) -> None:
        # A JPEG stores YCbCr with the BT.601 matrix; it is decoded to RGB first,
        # so a red JPEG still reads as Rec. 709 luma, not its stored Y plane (~76).
        self.assertAlmostEqual(self._mean_luma("0xFF0000", ".jpg", "-q:v", "1"), 54, delta=3)
        self.assertAlmostEqual(self._mean_luma("0x787878", ".jpg", "-q:v", "1"), 120, delta=2)
