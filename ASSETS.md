# Third-party assets

Every file under `public/assets/ph/` comes from [Poly Haven](https://polyhaven.com) and is licensed
[CC0 1.0](https://polyhaven.com/license): public domain, no attribution required (credited here anyway).
`node scripts/fetch-assets.mjs` downloads them from the Poly Haven API; the files are committed so the site
never depends on Poly Haven at run time. The sky HDRIs download to `assets-src/hdri/` instead, and
`npx tsx scripts/encode-skies.ts` (needs cwebp) re-packs each into two lossless WebP images in
`public/assets/ph/hdri/`, which the site turns back into the identical half-float image. Everything else (geometry, the rug, the backdrop, labels, ink) is
made in code.

## Textures (diffuse, OpenGL normal, packed AO/roughness/metal)
| Asset | Res. | Used for |
|---|---|---|
| [herringbone_parquet](https://polyhaven.com/a/herringbone_parquet) | 2k | living and bedroom floor |
| [painted_plaster_wall](https://polyhaven.com/a/painted_plaster_wall) | 2k | walls (re-coloured) |
| [long_white_tiles](https://polyhaven.com/a/long_white_tiles) | 2k | bathroom wall tiles |
| [terrazzo_tiles](https://polyhaven.com/a/terrazzo_tiles) | 2k | hall and bathroom floor |
| [marble_01](https://polyhaven.com/a/marble_01) | 2k | counter and table tops |
| [poly_wool_herringbone](https://polyhaven.com/a/poly_wool_herringbone) | 2k | sofa and headboard (re-coloured) |
| [velour_velvet](https://polyhaven.com/a/velour_velvet) | 1k | armchair, cushions (re-coloured) |
| [rough_linen](https://polyhaven.com/a/rough_linen) | 2k | bed linen (re-coloured) |
| [waffle_pique_cotton](https://polyhaven.com/a/waffle_pique_cotton) | 1k | duvet (re-coloured) |
| [knitted_fleece](https://polyhaven.com/a/knitted_fleece) | 1k | throw (re-coloured) |
| [oak_veneer_01](https://polyhaven.com/a/oak_veneer_01) | 2k | oak furniture, doors |
| [walnut_veneer](https://polyhaven.com/a/walnut_veneer) | 1k | walnut furniture |
| [leafy_grass](https://polyhaven.com/a/leafy_grass) | 2k | lawn (re-coloured) |
| [patio_tiles](https://polyhaven.com/a/patio_tiles) | 2k | path and terrace |
| [bark_willow](https://polyhaven.com/a/bark_willow) | 1k | tree trunks |

## Skies (HDRI)
| Asset | Res. | Used for |
|---|---|---|
| [table_mountain_2_puresky](https://polyhaven.com/a/table_mountain_2_puresky) | 2k + 4k | "golden" mood: lighting (2k) and visible sky (4k, upper half only) |
| [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | 2k + 4k | "day" mood (`?mood=day`) |
| [qwantani_night_puresky](https://polyhaven.com/a/qwantani_night_puresky) | 2k | "night" mood (lighting and sky) |

## Models (glTF)
Furniture models are fitted into their plan.json boxes (per-axis scale to the exact plan size); accessories
keep their proportions.
| Asset | Res. | Used for |
|---|---|---|
| [modern_arm_chair_01](https://polyhaven.com/a/modern_arm_chair_01) | 2k | armchair |
| [dining_chair_02](https://polyhaven.com/a/dining_chair_02) | 2k | the four dining chairs |
| [modern_coffee_table_01](https://polyhaven.com/a/modern_coffee_table_01) | 2k | coffee table |
| [potted_plant_01](https://polyhaven.com/a/potted_plant_01) | 2k | living-room plant |
| [side_table_01](https://polyhaven.com/a/side_table_01) | 2k | both bedside tables |
| [throw_pillows_01](https://polyhaven.com/a/throw_pillows_01) | 2k | cushions on the sofa and bed |
| [modern_ceiling_lamp_01](https://polyhaven.com/a/modern_ceiling_lamp_01) | 1k | pendant over the dining table |
| [hanging_picture_frame_02](https://polyhaven.com/a/hanging_picture_frame_02) | 1k | picture over the bed |
| [standing_picture_frame_01](https://polyhaven.com/a/standing_picture_frame_01) | 1k | photo on the dresser |
| [ceramic_vase_01](https://polyhaven.com/a/ceramic_vase_01) | 1k | vase on the dining table |
| [ceramic_vase_03](https://polyhaven.com/a/ceramic_vase_03) | 1k | vases on the coffee table and console |
| [potted_plant_04](https://polyhaven.com/a/potted_plant_04) | 1k | succulents on the dresser, worktop and vanity |
