"""Tests for runner_probe's command helpers (code-scanning #1564)."""
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import runner_probe  # noqa: E402


class ShTest(unittest.TestCase):
    def test_runs_argv_without_a_shell(self):
        with mock.patch.object(runner_probe.subprocess, "run") as run:
            run.return_value.stdout = " v22.1.0\n"
            self.assertEqual(runner_probe._sh("node", "--version"), "v22.1.0")
        args, kwargs = run.call_args
        self.assertEqual(args[0], ["node", "--version"])
        self.assertNotIn("shell", kwargs)

    def test_shell_metacharacters_are_literal(self):
        # Under a shell this would print "a" then "b"; as argv it is one word.
        self.assertEqual(runner_probe._sh("echo", "a; echo b"), "a; echo b")

    def test_missing_command_reads_as_empty(self):
        self.assertEqual(runner_probe._sh("no-such-command-xyz"), "")


class GpuLinesTest(unittest.TestCase):
    def test_filters_lspci_to_display_devices_and_lists_nodes(self):
        lspci = "00:02.0 VGA compatible controller: Intel\n00:1f.0 ISA bridge: Intel\n01:00.0 3D controller: NVIDIA"
        with mock.patch.object(runner_probe.glob, "glob", return_value=["/dev/nvidia0"]), \
                mock.patch.object(runner_probe, "_sh", return_value=lspci):
            out = runner_probe._gpu_lines().splitlines()
        self.assertEqual(out, ["/dev/nvidia0", "00:02.0 VGA compatible controller: Intel",
                               "01:00.0 3D controller: NVIDIA"])

    def test_nothing_found_is_empty(self):
        with mock.patch.object(runner_probe.glob, "glob", return_value=[]), \
                mock.patch.object(runner_probe, "_sh", return_value=""):
            self.assertEqual(runner_probe._gpu_lines(), "")


if __name__ == "__main__":
    unittest.main()
