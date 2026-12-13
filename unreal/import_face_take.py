"""AnimationEngine: import an embedded facial take through Epic's CSV importer.

Run the downloaded file using Unreal: Tools > Execute Python Script.
Requires Live Link, LiveLinkFaceImporter and Python Editor Script Plugin.
Creates a NEW Level Sequence; does not modify actors, rigs or existing assets.
"""
import csv
import io
import math
import os
import re

CSV_TEXT = "__ANIMATIONENGINE_CSV__"


def validate_csv(text):
    if not isinstance(text, str) or len(text) > 3_000_000:
        raise ValueError("Facial CSV is missing or too large.")
    rows = list(csv.reader(io.StringIO(text)))
    if not rows or rows[0][:2] != ["Timecode", "BlendShapeCount"] or len(rows[0]) != 63:
        raise ValueError("Expected a Live Link Face CSV with 61 channels.")
    if len(set(rows[0])) != 63 or not 2 <= len(rows) - 1 <= 3601:
        raise ValueError("Invalid channel names or sample count.")
    for frame, row in enumerate(rows[1:]):
        if len(row) != 63 or row[1] != "61":
            raise ValueError("Invalid facial row width or channel count.")
        match = re.fullmatch(r"00:(\d{2}):(\d{2}):(\d{2})\.000", row[0])
        if not match:
            raise ValueError("Invalid facial timecode.")
        minute, second, subframe = map(int, match.groups())
        if second >= 60 or subframe >= 60 or (minute * 60 + second) * 60 + subframe != frame:
            raise ValueError("Expected contiguous samples at 60 fps starting at zero.")
        if any(not math.isfinite(float(v)) or not 0 <= float(v) <= 1 for v in row[2:]):
            raise ValueError("Invalid expression coefficient.")
    return len(rows) - 1


def import_take(csv_text=CSV_TEXT, open_editor=True):
    count = validate_csv(csv_text)
    import unreal
    if not hasattr(unreal, "LiveLinkFaceImporterFactory"):
        raise RuntimeError("Enable Live Link and LiveLinkFaceImporter in Edit > Plugins, then restart Unreal.")
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    package, name = tools.create_unique_asset_name("/Game/AnimationEngine/Facial/AE_Face", "")
    # Keep the source CSV next to the project for future reimport; no private
    # footage or original character data is embedded in this generated script.
    directory = os.path.join(unreal.Paths.project_saved_dir(), "AnimationEngine", "Facial")
    os.makedirs(directory, exist_ok=True)
    source = os.path.abspath(os.path.join(directory, name + ".csv"))
    # Do not overwrite an old source even if its Unreal asset was removed.
    suffix = 1
    while os.path.exists(source):
        source = os.path.abspath(os.path.join(directory, name + "_source_" + str(suffix) + ".csv"))
        suffix += 1
    with open(source, "x", encoding="utf-8", newline="") as output:
        output.write(csv_text)
    task = unreal.AssetImportTask()
    for key, value in {
        "filename": source, "destination_path": package.rsplit("/", 1)[0],
        "destination_name": name, "automated": True, "replace_existing": False,
        "save": True, "factory": unreal.LiveLinkFaceImporterFactory()
    }.items():
        task.set_editor_property(key, value)
    tools.import_asset_tasks([task])
    objects = list(task.get_objects())
    sequences = [obj for obj in objects if isinstance(obj, unreal.LevelSequence)]
    if len(sequences) != 1:
        raise RuntimeError("Unreal did not produce one Level Sequence. Check Output Log / LiveLinkFaceImporter. CSV retained: " + source)
    sequence = sequences[0]
    unreal.log("AnimationEngine facial import: " + sequence.get_path_name() + " | " + str(count) + " samples at 60 fps.")
    unreal.log("Open the sequence and connect its Live Link subject to your MetaHuman's ARKit face input. This is not a MetaHuman Animator performance or a body animation.")
    if open_editor:
        unreal.get_editor_subsystem(unreal.AssetEditorSubsystem).open_editor_for_assets([sequence])
    return sequence


if __name__ == "__main__":
    import_take()
