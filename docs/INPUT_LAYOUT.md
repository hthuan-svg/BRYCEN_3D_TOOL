# Configurable input folder layouts

The tool can read image and LiDAR files from folders that do not use the
standard `camera_image_0`, `camera_image_1`, and `lidar_point_cloud_0` names.
This Markdown file is only a guide; do not add each new sequence here. When
possible, **Open folder** creates a per-sequence `brycen-input.json`
automatically. For layouts it cannot identify safely, copy
`examples/brycen-input.json` into the sequence folder and edit its relative
paths. If another sequence uses the same layout, reuse the paths and change
`name` to its folder name. Then open the sequence root, or its parent folder
if you want the tool to discover nested sequences. Automatic detection
recognizes image and LiDAR files under direct sensor `data` folders (such as
`FCM30_undist/data`) and under `Camera/<sensor>/data` plus
`OD/<sensor>/data`. It creates a config only when it finds one LiDAR mapping
and one or two camera mappings with overlapping numeric frames. Ambiguous
folders are left untouched; configure those manually using the examples below.

Each configured file path must contain exactly one `{frame}` placeholder.
The placeholder matches a numeric filename portion, including zero padding.
Paths are relative to the folder containing the setup file. The supported
`paths` keys are:

- `lidar` (required): `.pcd` or Denso `.BIN` point cloud.
- `camera_0` and `camera_1` (optional): `.jpg`, `.jpeg`, `.png`, `.bmp`, or
  `.webp` images.
- `result` (optional): existing annotation JSON files. If omitted, annotations
  continue to use the tool's normal local edit storage.

Example for the provided source layout:

```json
{
  "schemaVersion": 1,
  "name": "Denso FCM/PVM + VLS BIN",
  "paths": {
    "camera_0": "Camera/FCM_undist_79/data/{frame}.jpg",
    "camera_1": "Camera/PVM_mp4_f/data/{frame}.jpg",
    "lidar": "OD/VLS_sync_FCM/data/{frame}.BIN"
  }
}
```

For the `FCM30_undist`, `FCM128_undist`, and `VLS_sync_FCM128` source, place
`brycen-input.json` in the
`20261116_054953_000001_0000000001` folder and use paths relative to that
folder:

```json
{
  "schemaVersion": 1,
  "name": "FCM30/FCM128 + VLS",
  "paths": {
    "camera_0": "FCM30_undist/data/{frame}.jpg",
    "camera_1": "FCM128_undist/data/{frame}.jpg",
    "lidar": "VLS_sync_FCM128/data/{frame}.bin"
  }
}
```

In this sequence, the three files use the same 10-digit frame name:
`0000000000.jpg`, `0000000000.jpg`, and `0000000000.bin`. They are all read as
frame 0. The `{frame}` placeholder supports the full numeric filename, including
its leading zeroes.

For the `261126\604\20261117_010407_000004_0000000001` sequence, use the same
three sensor paths and set `name` to `20261117_010407_000004_0000000001` so the
scene title matches the sequence folder. This folder contains frames 0–255.
Its POS and `label_object_sync` text files are not JSON result annotations, so
omit `result` unless compatible annotation JSON files are available.

For `C:\01.Duan\08.Denso_OD_12th\01.Data\Xuly\1`, the sequence is the child
folder `20261116_055159_000001_0000000002`. Put `brycen-input.json` inside that
child folder, use the same `FCM30_undist`, `FCM128_undist`, and
`VLS_sync_FCM128` paths, and set `name` to the child folder name. Opening the
parent `Xuly\1` folder will discover the configured child. It contains frames
0–426.

For the `BIN_ORG\Test\149\259` tree, put the config in its child sequence
`20230906_044531_000006_0000000058`, not in `259`. Use the `Camera/FCM_undist_79`,
`Camera/PVM_mp4_f`, and `OD/VLS_sync_FCM` paths from the first example, and set
`name` to `20230906_044531_000006_0000000058`. Its matched frames are 209–384.

For `BIN_ORG\138\182\20230825_214203_000042_0000000594`, use those same
`Camera` and `OD` paths, with `name` set to
`20230825_214203_000042_0000000594`. Its matched frames are 249–345.

Changing the folder, filename, or extension in a path supports another input
layout without code changes. A frame's number is taken from the `{frame}`
portion; leading zeroes are preserved when locating the source files. Input
paths must remain inside the sequence folder.

