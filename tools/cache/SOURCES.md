# Kit source cache

`tools/import_kit.py` reads CC0 glTF from `tools/cache/village/glTF` and `tools/cache/nature/glTF`. If those folders are missing it also accepts `/tmp/assets/village/glTF` and `/tmp/assets/nature/glTF`. A missing pack stops the script before it replaces `public/models/kit.glb`.

| Pack | License | Source |
| --- | --- | --- |
| Medieval Village MegaKit, standard | CC0 1.0, Quaternius | https://quaternius.com/packs/medievalvillagemegakit.html |
| Stylized Nature MegaKit, standard | CC0 1.0, Quaternius | https://quaternius.com/packs/stylizednaturemegakit.html |

Download the standard glTF zip from Quaternius, unzip it, and place the `glTF` directory at `tools/cache/village/glTF` or `tools/cache/nature/glTF`. Original pieces (corners, clips, steps, mountains, cliff faces, arched glass) are built in the script and do not need those files.
