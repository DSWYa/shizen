from conftest import SRT

from shizen_media.subtitles import detect_format, parse_ass, parse_subtitles, parse_text, parse_timestamp, parse_vtt, to_srt


def test_timestamps():
    assert parse_timestamp("00:01:02,345") == 62345
    assert parse_timestamp("01:02.345") == 62345
    assert parse_timestamp("0:00:01.50") == 1500
    assert parse_timestamp("x") is None


def test_srt_bom_crlf_tags_speaker():
    segs, fmt = parse_subtitles(SRT, "ep.ja.srt")
    assert fmt == "srt"
    assert [s["text"] for s in segs] == ["おはよう！", "今日はラーメンを\n食べました。", "［拍手］"]
    assert segs[0]["speaker"] == "太郎"
    assert segs[1]["start_ms"] == 4000


def test_vtt_settings_voice_ruby():
    vtt = "WEBVTT\n\nNOTE x\n\n1\n00:01.000 --> 00:02.000 line:0\n<v 先生><ruby>漢字<rt>かんじ</rt></ruby>&amp;\n"
    segs = parse_vtt(vtt)
    assert segs == [{"idx": 0, "start_ms": 1000, "end_ms": 2000, "text": "漢字&", "speaker": "先生"}]


def test_ass_overrides_and_newlines():
    ass = (
        "[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
        "Dialogue: 0,0:00:01.00,0:00:02.00,Default,太郎,0,0,0,,{\\an8}{\\i1}行こう{\\i0}、\\N早く！\n"
        "Comment: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,no\n"
    )
    segs = parse_ass(ass)
    assert [s["text"] for s in segs] == ["行こう、\n早く！"]
    assert segs[0]["speaker"] == "太郎"
    assert detect_format(ass) == "ass"


def test_text_sentences():
    segs = parse_text("おはよう。元気？\nはい")
    assert [s["text"] for s in segs] == ["おはよう。", "元気？", "はい"]
    assert segs[0]["start_ms"] is None


def test_to_srt_roundtrip():
    segs, _ = parse_subtitles(SRT)
    again, _ = parse_subtitles(to_srt(segs))
    assert [s["text"] for s in again] == [s["text"] for s in segs]


def test_closed_caption_labels_and_kaomoji_leave_the_text():
    from shizen_media.subtitles import clean_cue

    assert clean_cue("（車内アナウンス）\n次は田端 田端") == ("次は田端 田端", None)  # an announcement is a cue, not a character
    assert clean_cue("（遮断機の警報音）") == ("", None)
    assert clean_cue("（桜備）\nこれがうわさの…\n悪魔の足跡か") == ("これがうわさの…\n悪魔の足跡か", "桜備")
    assert clean_cue("（笑い声）そうだね") == ("そうだね", None)
    assert clean_cue("そうだね（笑）")[0] == "そうだね"
    assert clean_cue("みんなのカフェ o(*≧▽≦)ツ")[0] == "みんなのカフェ"
    assert clean_cue("寝かせて（ ^ω^）")[0] == "寝かせて"
    assert clean_cue("漢字（かんじ）です")[0] == "漢字です"  # ruby still stripped, not treated as a cue
    assert clean_cue("旦那 何しやしょうか(｀・ω・´)")[0] == "旦那 何しやしょうか"
    assert clean_cue("やってみたいなあ パンダカフェ（～o￣▽￣)～o")[0] == "やってみたいなあ パンダカフェ"
    assert clean_cue("０８１０(マルハチヒトマル) 鎮魂")[0] == "０８１０(マルハチヒトマル) 鎮魂"


def test_fansub_credits_are_dropped():
    from shizen_media.subtitles import parse_subtitles

    srt = "1\n00:00:01,000 --> 00:00:02,000\n本字幕由諸神字幕組出品 www.example.org\n\n2\n00:00:03,000 --> 00:00:04,000\nいらっしゃいませ\n"
    segs, _ = parse_subtitles(srt, "x.srt")
    assert [s["text"] for s in segs] == ["いらっしゃいませ"]
