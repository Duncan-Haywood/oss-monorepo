"""harmonize.read_table loads Parquet or CSV lens tables and never unpickles a file."""
import pickle
import sys
from pathlib import Path

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import harmonize  # noqa: E402


FRAME = pd.DataFrame({'age_at_marriage': [22.0, 31.5], 'same_sex_marriage': [False, False]})


def test_reads_csv(tmp_path):
    path = tmp_path / 'marriages.csv'
    FRAME.to_csv(path, index=False)
    pd.testing.assert_frame_equal(harmonize.read_table(path), FRAME)


def test_reads_parquet(tmp_path):
    pytest.importorskip('pyarrow')
    path = tmp_path / 'marriages.parquet'
    FRAME.to_parquet(path, index=False)
    pd.testing.assert_frame_equal(harmonize.read_table(path), FRAME)


class _Payload:
    ran = False

    def __reduce__(self):
        return (_mark_ran, ())


def _mark_ran():
    _Payload.ran = True
    return FRAME


@pytest.mark.parametrize('name', ['marriages.pkl', 'first_marriages.pickle', 'marriages'])
def test_refuses_pickles_without_loading(tmp_path, name):
    path = tmp_path / name
    path.write_bytes(pickle.dumps(_Payload()))
    with pytest.raises(ValueError, match='parquet or .csv'):
        harmonize.read_table(path)
    assert not _Payload.ran
