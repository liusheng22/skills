import importlib.util
import json
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("annual_extensions", ROOT / "scripts/annual_extensions.py")
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
collect = module.collect
FIRST = 1767196800  # 2026-01-01 00:00:00 +08:00
LAST = 1798732799   # 2026-12-31 23:59:59 +08:00


def interaction_query(*args):
    if args[:2] != ("sns", "list"):
        return synthetic_query(*args)
    if "--with-comments" not in args:
        return synthetic_query(*args)
    def notice(kind, sender, seconds, local=1, deleted=0):
        return {"kind": kind, "from_username": sender, "from_nickname": "测试互动姓名" + sender[-1],
                "create_time": FIRST + seconds, "local_id": local, "del_status": deleted,
                "to_username": "my-id", "content": "PRIVATE COMMENT"}
    return {"items": [
        {"feed_id": "18446744073709551600", "username": "my-id", "create_time": FIRST,
         "text": "PRIVATE POST", "media": [], "comments": [
             notice("like", "person-a", 10), notice("like", "person-a", 10, 99),
             notice("like", "person-b", 11), notice("like", "person-b", 12, 2, 1),
             notice("like", "my-id", 13),
             notice("comment", "person-a", 20), notice("comment", "person-a", 20, 99),
             notice("comment", "person-b", 21), notice("comment", "person-b", 22, 3, 1),
             notice("comment", "person-c", -1)]},
        {"feed_id": "18446744073709551601", "username": "my-id", "create_time": FIRST + 86400,
         "text": "PRIVATE POST", "media": [], "comments": [
             notice("like", "person-a", 86410), notice("comment", "person-b", 86420)]}],
        "cache_status": {"xml_error_count": 0, "skipped_notification_tables": []}}


def synthetic_query(*args):
    command = args[:2]
    if command == ("messages", "search"):
        return {"messages": [
            {"chat_username": "private-id", "server_id": 1, "msg_type": "voice", "create_time": FIRST,
             "sender_role": "self", "content": "PRIVATE CONTENT", "sender_name": "PRIVATE NAME"},
            {"chat_username": "private-id", "server_id": 2, "msg_type": "voice", "create_time": LAST,
             "sender_role": "other"},
            {"chat_username": "private-id", "server_id": 3, "msg_type": "voice", "create_time": LAST,
             "sender_role": "unknown", "is_self": False}], "has_more": False,
             "skipped_shards": [], "decode_error_count": 0}
    if command == ("sns", "list"):
        return {"items": [
            {"feed_id": "1", "username": "my-id", "create_time": FIRST, "text": "PRIVATE CONTENT",
             "media": [{"url": "https://private.example/image"}], "link_url": "https://private.example"},
            {"feed_id": "2", "username": "my-id", "create_time": LAST, "text": "", "media": []}],
            "cache_status": {"xml_error_count": 0}}
    if command == ("favorites", "list"):
        return [{"local_id": 1, "update_time": FIRST, "fav_type": "article", "title": "PRIVATE TITLE"},
                {"local_id": 2, "update_time": LAST, "fav_type": "file", "tags": ["PRIVATE TAG"]}]
    if command == ("extras", "files"):
        return {"count": 3, "sent": 1, "received": 1, "unknown_sender": 1,
                "known_total_bytes": 3145728, "unknown_size_count": 1, "chat_history_cards": 2,
                "by_ext": [{"fileext": "pdf", "count": 2}, {"fileext": "zip", "count": 1}],
                "largest_files": [{"title": "PRIVATE FILE"}], "by_sender": [{"sender_name": "PRIVATE NAME"}],
                "skipped_shards": [], "decode_error_count": 0}
    raise AssertionError(args)


class AnnualExtensions(unittest.TestCase):
    def test_four_sections_use_fixed_year_and_strip_private_fields(self):
        calls = []
        def query(*args):
            calls.append(args)
            self.assertIn("2026-01-01T00:00:00+08:00", args)
            self.assertIn("2026-12-31T23:59:59+08:00", args)
            self.assertNotIn("--raw", args)
            return synthetic_query(*args)
        result = collect(query, 2026, "+08:00", {"voice", "sns", "favorites", "files"}, sns_user="my-id")
        sections = result["sections"]
        self.assertEqual({k: v["count"] for k, v in sections.items()}, {"voice": 3, "sns": 2, "favorites": 2, "files": 3})
        self.assertEqual(sections["voice"]["monthly"], [1] + [0] * 10 + [2])
        self.assertEqual(sections["voice"]["unknown_sender"], 1)
        self.assertIsNone(sections["voice"]["duration_seconds"])
        self.assertEqual(sections["sns"]["types"], {"with_text": 1, "with_media": 1, "with_link": 1})
        self.assertEqual(sections["favorites"]["time_basis"], "update_time")
        self.assertEqual(sections["files"]["chat_history_cards"], 2)
        encoded = json.dumps(result)
        for value in ("PRIVATE", "private-id", "my-id", "https:", "sender_name", "title", "tags"):
            self.assertNotIn(value, encoded)
        self.assertEqual(len(calls), 4)

    def test_sns_requires_exact_self_user_and_rejects_other_authors(self):
        def forbidden(*args):
            self.fail("must not query all authors")
        self.assertEqual(collect(forbidden, 2026, "+08:00", {"sns"})["sections"]["sns"]["reason"], "self_user_required")
        data = synthetic_query("sns", "list")
        data["items"][0]["username"] = "someone-else"
        result = collect(lambda *a: data, 2026, "+08:00", {"sns"}, sns_user="my-id")["sections"]["sns"]
        self.assertEqual(result["count"], 1)
        self.assertEqual(result["status"], "partial")

    def test_voice_cursor_keeps_filters_and_detects_repeat(self):
        calls = []
        def query(*args):
            calls.append(args)
            rows = synthetic_query("messages", "search")["messages"]
            return {"messages": [rows[0] if len(calls) == 1 else rows[1]], "has_more": True, "next_cursor": "same"}
        result = collect(query, 2026, "+08:00", {"voice"})["sections"]["voice"]
        self.assertEqual(result["count"], 2)
        self.assertEqual(result["status"], "partial")
        self.assertEqual(calls[0], calls[1][:-2])
        self.assertEqual(calls[1][-2:], ("--cursor", "same"))

    def test_offset_pagination_and_duplicate_page(self):
        source = synthetic_query("favorites", "list")
        offsets = []
        def query(*args):
            offset = int(args[args.index("--offset") + 1])
            offsets.append(offset)
            return source[offset:offset+1]
        result = collect(query, 2026, "+08:00", {"favorites"}, page_size=1)["sections"]["favorites"]
        self.assertEqual(offsets, [0, 1, 2])
        self.assertEqual(result["status"], "ok")
        repeat = collect(lambda *a: source[:1], 2026, "+08:00", {"favorites"}, page_size=1)["sections"]["favorites"]
        self.assertEqual(repeat["count"], 1)
        self.assertEqual(repeat["status"], "partial")

    def test_year_boundaries_and_page_cap(self):
        rows = synthetic_query("favorites", "list")
        rows.append({"local_id": 3, "update_time": LAST + 1, "fav_type": "file"})
        result = collect(lambda *a: rows, 2026, "+08:00", {"favorites"})["sections"]["favorites"]
        self.assertEqual(result["count"], 2)
        self.assertEqual(result["invalid_rows"], 1)
        cap = collect(lambda *a: rows[:1], 2026, "+08:00", {"favorites"}, page_size=1, max_pages=1)["sections"]["favorites"]
        self.assertEqual(cap["status"], "partial")

    def test_unavailable_is_not_empty_and_no_error_details_escape(self):
        def fail(*args):
            raise RuntimeError("PRIVATE PATH / PRIVATE ACCOUNT")
        result = collect(fail, 2026, "+08:00", {"voice", "files", "favorites"})
        for item in result["sections"].values():
            self.assertEqual(item, {"status": "unavailable", "reason": "query_failed"})
        empty = collect(lambda *a: [], 2026, "+08:00", {"favorites"})["sections"]["favorites"]
        self.assertEqual(empty["count"], 0)
        self.assertEqual(empty["status"], "ok")

    def test_callback_contract_errors_stop_instead_of_marking_data_unavailable(self):
        wrappers = [lambda data: (data, "PRIVATE STDERR"),
                    lambda data: json.dumps(data),
                    lambda data: subprocess.CompletedProcess(["PRIVATE ACCOUNT"], 0, json.dumps(data)),
                    lambda data: None]
        for section in ("voice", "files", "favorites", "sns"):
            for wrap in wrappers:
                with self.subTest(section=section, wrapper=wrappers.index(wrap)):
                    with self.assertRaises(module.QueryContractError) as error:
                        collect(lambda *args: wrap(synthetic_query(*args)), 2026, "+08:00", {section}, sns_user="my-id")
                    self.assertIn("json.loads(stdout)", str(error.exception))
                    self.assertNotIn("PRIVATE", str(error.exception))

    def test_tuple_callback_reproduction_and_explicit_adapter(self):
        calls = []
        def query_with_stderr(*args):
            calls.append(args)
            return synthetic_query(*args), "PRIVATE STDERR"
        sections = {"voice", "files", "favorites", "sns"}
        with self.assertRaises(module.QueryContractError):
            collect(query_with_stderr, 2026, "+08:00", sections, sns_user="my-id")
        self.assertEqual(len(calls), 1)
        result = collect(lambda *args: query_with_stderr(*args)[0], 2026, "+08:00", sections, sns_user="my-id")
        self.assertTrue(all(row["status"] == "ok" for row in result["sections"].values()))
        self.assertNotIn("PRIVATE", json.dumps(result))

    def test_decode_errors_and_shard_gaps_remain_partial(self):
        voice = synthetic_query("messages", "search")
        voice["decode_error_count"] = 1
        result = collect(lambda *a: voice, 2026, "+08:00", {"voice"})["sections"]["voice"]
        self.assertEqual(result["status"], "partial")
        files = synthetic_query("extras", "files")
        files["skipped_shards"] = ["PRIVATE SHARD"]
        result = collect(lambda *a: files, 2026, "+08:00", {"files"})["sections"]["files"]
        self.assertEqual(result["status"], "partial")
        self.assertNotIn("PRIVATE", json.dumps(result))

    def test_malformed_file_totals_not_reported_as_valid(self):
        files = synthetic_query("extras", "files")
        files["sent"] = 99
        result = collect(lambda *a: files, 2026, "+08:00", {"files"})["sections"]["files"]
        self.assertEqual(result["status"], "unavailable")

    def test_different_query_snapshot_is_not_called_complete(self):
        result = collect(synthetic_query, 2026, "+08:00", {"voice", "files"}, report={"by_type": {"voice": 4, "file": 3}})["sections"]
        self.assertTrue(result["voice"]["report_count_mismatch"])
        self.assertEqual(result["voice"]["status"], "partial")
        self.assertEqual(result["files"]["status"], "ok")

    def test_interactions_deduplicate_exclude_self_deleted_and_cross_year(self):
        result = collect(interaction_query, 2026, "+08:00", {"sns"}, sns_user="my-id", sns_interactions=True)["sections"]["sns"]["interactions"]
        self.assertEqual(result["status"], "ok")
        self.assertEqual((result["likes"], result["comments"], result["people_count"]), (2, 3, 2))
        self.assertEqual(result["posts_with_interactions"], 2)
        self.assertEqual(result["most_liked"]["tied_count"], 2)
        self.assertEqual(result["most_commented"]["count"], 2)
        self.assertEqual(result["most_commented"]["tied_count"], 1)
        self.assertEqual([p["posts"] for p in result["top_people"]], [2, 2])
        self.assertEqual([p["rank"] for p in result["top_people"]], [1, 1])
        encoded = json.dumps(result)
        for forbidden in ("PRIVATE", "person-", "my-id", "18446744073709551600"):
            self.assertNotIn(forbidden, encoded)
        self.assertEqual(result["top_people"][0]["name"], "测试互动姓名a")

    def test_interactions_missing_tables_unknown_identity_and_missing_lists(self):
        response = interaction_query("sns", "list", "--with-comments")
        response["cache_status"]["skipped_notification_tables"] = ["PRIVATE TABLE"]
        response["items"][0]["comments"].append({"kind":"like", "from_username":"", "create_time":FIRST+30,"del_status":0})
        result = collect(lambda *a: response, 2026, "+08:00", {"sns"}, sns_user="my-id", sns_interactions=True)["sections"]["sns"]["interactions"]
        self.assertEqual(result["status"], "partial")
        self.assertEqual(result["invalid_notifications"], 1)
        self.assertNotIn("PRIVATE", json.dumps(result))
        for row in response["items"]:
            del row["comments"]
        result = collect(lambda *a: response, 2026, "+08:00", {"sns"}, sns_user="my-id", sns_interactions=True)["sections"]["sns"]["interactions"]
        self.assertEqual(result["status"], "unavailable")

    def test_all_zero_interactions_have_no_winners(self):
        response = interaction_query("sns", "list", "--with-comments")
        for row in response["items"]:
            row["comments"] = []
        result = collect(lambda *a: response, 2026, "+08:00", {"sns"}, sns_user="my-id", sns_interactions=True)["sections"]["sns"]["interactions"]
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["most_liked"], {"count":0,"tied_count":0,"posts":[]})
        self.assertEqual(result["top_people"], [])

    def test_comment_deletion_wins_equal_timestamp_duplicates(self):
        response = interaction_query("sns", "list", "--with-comments")
        notice = dict(response["items"][0]["comments"][5], del_status=1)
        response["items"][0]["comments"].append(notice)
        result = collect(lambda *a: response, 2026, "+08:00", {"sns"}, sns_user="my-id", sns_interactions=True)["sections"]["sns"]["interactions"]
        self.assertEqual(result["comments"], 2)


if __name__ == "__main__":
    unittest.main()
