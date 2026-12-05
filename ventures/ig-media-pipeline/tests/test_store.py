import pytest

from igmp.store import TABLES, Store, sql


def test_round_trip_through_prepared_statements(tmp_path):
    store = Store(tmp_path / "state.db")
    store.put("assets", "a1", {"path": "/x"})
    store.put_many("assets", [("a2", {"path": "/y"}), ("a3", {"path": "/x/z"})])
    assert store.get("assets", "a1") == {"path": "/x"}
    assert store.has("assets", "a2") and not store.has("assets", "nope")
    assert [k for k, _ in store.all("assets")] == ["a1", "a2", "a3"]
    store.delete("assets", "a2")
    assert not store.has("assets", "a2")
    rows = store.db.execute(sql("assets", "containing"), ("/x",)).fetchall()
    assert sorted(k for k, _ in rows) == ["a1", "a3"]
    assert store.db.execute(sql("assets", "count")).fetchone()[0] == 2


@pytest.mark.parametrize("table", ["assets; DROP TABLE assets", "nope", 'assets" --'])
def test_a_table_name_outside_the_list_is_refused(tmp_path, table):
    store = Store(tmp_path / "state.db")
    with pytest.raises(ValueError):
        store.put(table, "k", {})
    with pytest.raises(ValueError):
        store.get(table, "k")
    assert store.db.execute(sql("assets", "count")).fetchone()[0] == 0


def test_every_table_has_every_statement():
    for t in TABLES:
        for op in ("create", "put", "get", "has", "all", "delete", "containing", "count", "count_shipped"):
            assert t in sql(t, op)
    with pytest.raises(ValueError):
        sql("assets", "drop")
