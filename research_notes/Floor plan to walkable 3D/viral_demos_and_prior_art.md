# Viral demos and prior art: floor plan to walkable 3D web page (2026)

Research date: 2026-12-07. How each source was read:

- X posts: x.com returned HTTP 402 to direct fetch, so post text and counts were read through the public mirror `api.fxtwitter.com`. Counts are a 2026-12-07 snapshot. Replies under the posts could not be read.
- YouTube: title, channel, date, views and description were parsed from the watch page. No transcript could be retrieved for any video (caption endpoint returned empty), so nothing below comes from spoken content.
- GitHub: READMEs and source files were read from `raw.githubusercontent.com`; repo stats from the GitHub API.
- Hacker News: full thread read through the Algolia HN API.
- Could not open: the Tripo3D prompt page (HTTP 403), the pasqualepillitteri.it guide (empty response), the paid half of the Substack post.

## 1. What did the best-known demos actually do?

### Takeaway
The two posts that drove the wave both appeared on 2026-10-13: Samnang Aing's scroll-driven "Casa Serra" (three.js + GSAP + Lenis, about 70 prompts over two weeks, an invented house with no input plan) and @everestchris6's "floor plan + photos to walkable three.js site" prompt with a builder/critic loop. Several of the other links in the brief are not floor-plan-to-web demos at all: Higgsfield is a Blender ray-traced video, the @Oluwaphilemon1 posts are generic scroll-site recipes, and the "3D Warehouse App" is a React Three Fiber dashboard.

### Cited Findings

**Samnang Aing, "Opus 5.5 Turned a Flat Floor Plan Into a Walkable 3D House" (Casa Serra)**
- Channel "Samnang Aing | Build with AI", published 2026-10-12 23:13 PT, 485 s long, 195,470 views on 2026-12-07 — [YouTube](https://www.youtube.com/watch?v=rKv4PrtBkb8)
- Description: "At first it looks like a regular 2D plan. Then you scroll, the walls rise out of the drawing, and the camera walks through every room. Everything is built in code and drawn live in your browser. It's still a work in progress." — [YouTube](https://www.youtube.com/watch?v=rKv4PrtBkb8)
- Tools listed: "claude.ai (Claude Code 5X plan with Opus 5.5 Extra)", "three.js, GSAP and Lenis", "Textures from Poly Haven (CC0)" — [YouTube](https://www.youtube.com/watch?v=rKv4PrtBkb8)
- Method as described by the author: "I directed it without any detailed prompt. I react to what I see, I ask for options as videos, and I score each room out of ten." — [YouTube](https://www.youtube.com/watch?v=rKv4PrtBkb8)
- Links published with it: live demo https://sam1983aing.github.io/casa-serra/ , starter prompt https://sam1983aing.github.io/casa-serra/prompt/ , repo https://github.com/Sam1983Aing/casa-serra , and a one-prompt replication, live https://sam1983aing.github.io/casa-larga/ with code https://github.com/Sam1983Aing/casa-larga — [YouTube](https://www.youtube.com/watch?v=rKv4PrtBkb8)
- "There is no single prompt. It took about 70 prompts over two weeks and four full versions, with Claude Code and Opus 5.5. It started from a short video of an old game site I liked. The floor plan idea only showed up four days in." — [casa-serra README](https://github.com/Sam1983Aing/casa-serra/blob/HEAD/README.md)
- "The floor plan is not a picture. It is the real 3D model, cut at 1.2 m and seen from straight above through a very long lens. Scrolling raises the cut, and that is the walls growing. Every room stays a line drawing until the camera gets there." — [casa-serra README](https://github.com/Sam1983Aing/casa-serra/blob/HEAD/README.md)
- "Everything you see is geometry made in code. No Blender on this one." About 39 MB of textures on a laptop and 13 MB on a phone; devices that cannot run it get a still and a clip. The published scripts are minified. — [casa-serra README](https://github.com/Sam1983Aing/casa-serra/blob/HEAD/README.md)
- Repo stats on 2026-12-07: casa-serra 527 stars, 117 forks, no licence file; casa-larga 39 stars, 19 forks, no licence file — [GitHub API casa-serra](https://api.github.com/repos/Sam1983Aing/casa-serra), [GitHub API casa-larga](https://api.github.com/repos/Sam1983Aing/casa-larga)

**@everestchris6 (Chris), "claude opus 5.5 completely solved three.js"**
- Posted 2026-10-13 15:53 UTC; 326,274 views, 4,278 likes, 5,717 bookmarks, 116 replies; a 14-second video — [X post](https://x.com/everestchris6/status/2110036224320884998)
- Claim: "it took a floor plan and turned it into a 3d house you can walk through ... home builders pay $5k to $10k per floor plan for this". The pitch is a client-acquisition scheme: scrape builder sites, give "the plan and their photos to opus 5.5", send the builder their own plan. — [X post](https://x.com/everestchris6/status/2110036224320884998)
- Input is a floor plan plus photos of the finished house; the prompt (quoted in section 2) is one paragraph. No repo, live link or iteration count was published in the post. — [X post](https://x.com/everestchris6/status/2110036224320884998)

**Mother Using AI (Yevheniya), "How to Turn a Floor Plan Into a 3D House With Claude"**
- Published 17 Oct (2026), paid post. Free part: she gave Claude Opus 5.5 a public-domain Historic American Buildings Survey plan (9791 State Route 124, Braselton, Georgia; five rooms, a hall, a porch, three fireplaces; about 32 by 40 feet) with every interior room size painted out, leaving "only the outside dimensions and the scale bar". — [Substack](https://motherusingai.substack.com/p/floor-plan-to-3d-house-claude)
- Result claimed: "In 34 minutes it built the whole house in the browser, porch, fireplaces and kitchen sink included, and measured every room from the outside walls alone. 10 of its 12 room sides were within an inch and a half of the real drawing, it missed two, and it found a mistake on the drawing itself." — [Substack](https://motherusingai.substack.com/p/floor-plan-to-3d-house-claude)
- She describes it as "one prompt, no code". The prompt, the wall-by-wall table, the furniture test ("does a queen bed fit?") and the screen recordings are behind the paywall. — [Substack](https://motherusingai.substack.com/p/floor-plan-to-3d-house-claude)
- On the price claim in the viral post: "I could not confirm that number. The one public price list I found, from a company that makes these tours for builders, starts at $1,495 per plan for a single-family house." — [Substack](https://motherusingai.substack.com/p/floor-plan-to-3d-house-claude)

**@rubendominguez (Ruben)**
- Posted 2026-11-12; 404 views, 1 like, 0 replies; a 10-second clip. Full text: "Claude Fable 5.2 can take a 2D floor plan and build a 3D walkthrough you can tour. this clip walks through a house laid out from the blueprint in the corner. builders, architects and developers often pay thousands of dollars for a traditional walkthrough of a single plan". No prompt, stack, repo or method. — [X post](https://x.com/rubendominguez/status/2120881166886592821)

**Higgsfield AI**
- Posted 2026-09-03; 59,460 views, 757 likes, 365 bookmarks; 26-second video. Full text: "GPT-6 Astra turned a single floor plan into a full 3D walkthrough. It reconstructed the layout in Blender, furnished every room, lit the scene with natural light, and rendered the tour with ray tracing. Made end to end on Higgsfield Supercomputer." — [X post](https://x.com/higgsfield_ai/status/2095628352254284042)
- This is a Blender render pipeline producing a video, a vendor post, with no prompt or files published in the post. — [X post](https://x.com/higgsfield_ai/status/2095628352254284042)

**@Oluwaphilemon1 (FHILY) scroll-site posts**
- 2026-05-11 post (398,611 views, 2,994 bookmarks): "I created this using Claude + 3D animation: 1. Ask Claude for a scroll-based cinematic animation pla 2. Generate prompts for depth, parallax, and camera movement 3. Install Three.js + GSAP + ScrollTrigger 4. Use scroll to control zoom, scale, and scene transitions 5. Add" (the post text ends there, cut by the character limit). No floor plan involved. — [X post](https://x.com/Oluwaphilemon1/status/2053773794288751009)
- 2026-06-09 post (350,909 views, 3,034 bookmarks): "How I built with Claude 1. Prompt: "Build a storytelling website where each scroll section reveals a new chapter with fluid color transitions" 2. Use Three.js for the painted texture background that reacts to cursor 3. Prompt: "Add GSAP ScrollTrigger so each section" (cut off at the same point). No floor plan involved. — [X post](https://x.com/Oluwaphilemon1/status/2064368803006337114)

**"Claude Opus 5.5 Built a 3D Warehouse App That Looks Like a Game" (WareTrack)**
- Channel "o0o0o0o", published 2026-10-05, 72 s, 895,919 views. "Built primarily with Claude Opus 5.5, React, and React Three Fiber—no Unity or game engine." "The 3D view is simply another way to visualize that data, so you can change the interface without changing the underlying data structure." Not a floor plan demo. — [YouTube](https://www.youtube.com/watch?v=Cv5RSFlfPSM)
- A follow-up tutorial (2026-10-08, 17,311 views) published the five prompts; see section 2. — [YouTube](https://www.youtube.com/watch?v=QtvvVMICqqE)

**Other 2026 demos found**
- @aayush4soni, 2026-09-27 (528 views): gave Opus 5.5 "the 5-page floor-plan PDF and one reference image for the front of the house"; it "rebuilt every floor: walls, doors, windows and stairs", "Where a printed size didn't match the drawn wall, it flagged it (15 places) instead of quietly guessing", furnished "500+ pieces", runs in three.js with "No Blender, no game engine", "~37k lines of JavaScript, 185 unit tests, 56 browser tests, and deterministic video capture (render the same frame twice, get identical pixels)", "It split the work across sub-agents. Start to finish took about two days." — [X post](https://x.com/aayush4soni/status/2104181266459644283)
- @akokoi1, 2026-09-28 (375,347 views, 916 bookmarks), in Chinese: one floor-plan image in, about one hour, a single-file 2D editor plus three.js 3D view with bird's-eye and first-person roaming. Prompt in section 2. — [X post](https://x.com/akokoi1/status/2104520072014508316)
- nik132-eng/walkthrough-3d (repo created 2026-11-14): plan image traced into `data/plan.json`, Blender Python builds and bakes lighting, three.js viewer shows it; live at https://walkthrough-3d.vercel.app — [README](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/README.md)
- AliceGITAlaskaTOP/Floorplan2Walkthru (repo created 2026-10-02): CubiCasa-format floor plan SVG to a three.js walkthrough, mesh generated in under 1 s, described as "demo / PoC, vibe-coded in a few days. Contains bugs" — [README](https://github.com/AliceGITAlaskaTOP/Floorplan2Walkthru/blob/HEAD/README.md)
- Tutelia (three.js forum showcase, 2026-10-19): a product where you draw a plan in 2D and walk it in 3D, three.js r185; "Walls are lines with a thickness. Every time the plan changes, the house is rebuilt from them: wall joins, door and window openings, curved walls, floor slabs, and stairs". The post does not say it was built with an AI agent. — [three.js forum](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545)

### Inferences
- The post the Substack author calls "this post [that] went around" on "Tuesday" with "303,000 views and 5,600 saves in three days" is almost certainly the @everestchris6 post: same date (2026-10-13), same $5k to $10k claim, and counts that match its current 326K views and 5.7K bookmarks. The embed's author name was not visible in the text I could extract.
- Casa Serra and Casa Larga are invented houses: the starter prompt asks the model to "propose the layout of the building", so neither tests fidelity to a supplied plan. Their value for a prompt writer is the plan-is-the-model technique and the scroll camera, not plan reading.
- The @rubendominguez post has almost no reach and no method; it is evidence that the trend continued into November with a newer model name, nothing more.

### Gaps
- No transcript for the Casa Serra video, so the spoken account of what went wrong during the 70 prompts is not captured here. Only the description and READMEs were read.
- The replies under the @everestchris6, Higgsfield and @rubendominguez posts could not be read, so any critique posted there is missing.
- The Substack prompt, the two missed room sides and the furniture test are paywalled.
- The unminified Casa Serra source is not published; only the Casa Larga checkpoint is readable.

## 2. What prompts or prompt structures did they publish?

### Takeaway
Six full prompts or prompt sets were published verbatim. The repeated structures are: read the plan into a table and wait for approval; build an empty shell before furniture; state a fixed unit; split the house into rooms with a builder and a fresh-context critic; ask for a list of everything guessed or unmatched; build in checkpoints and stop.

### Cited Findings

**Samnang Aing's starter prompt** (identical text in three places) — [starter-prompt.md](https://github.com/Sam1983Aing/casa-serra/blob/HEAD/starter-prompt.md), [prompt page](https://sam1983aing.github.io/casa-serra/prompt/), [casa-larga README](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/README.md)

```text
I want to build a scroll-driven landing page for [an architecture studio, a house, a
hotel, your subject].

The idea: the page opens on a flat floor plan, like a sheet an architect prints. Black
ink on paper, room names, dimensions. Nothing looks 3D. When the visitor scrolls, the
walls rise out of the drawing, the camera comes down to the front door and walks through
[the rooms you want, in order] at eye height. Each room stays a line drawing until the
camera gets there, then the real materials sweep across it.

What I care about:
- The floor plan is not a picture. It is the real 3D model, cut at about 1.2 m and seen
  from straight above through a very long lens. The drawing and the building are the
  same thing.
- The camera travels deep into the space, room after room. It does not orbit the
  building from outside.
- It should feel like [a house that costs millions, your level of ambition]: big rooms,
  real furniture, late afternoon light.
- three.js, GSAP ScrollTrigger and Lenis, plain files, no build step. Free CC0 materials
  for the textures.

Before you write any code, propose the layout of the building with sizes I can picture,
and the camera path stop by stop. Give me two or three directions to choose from and
wait for my answer. Then build in checkpoints. First checkpoint only: the plan sheet,
the walls rising, and the walk to the first room. Record it and show me before you go
further.
```

- Author's note on it: "The last paragraph matters as much as the idea. Without it you get a finished page you did not choose." and "It won't give you this page. It gets you a first version of the idea, and then the real work starts." — [casa-serra README](https://github.com/Sam1983Aing/casa-serra/blob/HEAD/README.md)
- His one follow-up message in the test run: "A. The palette is right. Invent a name and a place." Bracket values used: "a house, the entrance hall, the living room, the kitchen and the courtyard, a house that costs millions." — [casa-larga README](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/README.md)

**@everestchris6's prompt** — [X post](https://x.com/everestchris6/status/2110036224320884998)

```text
here's a floor plan and photos for one house. build it as a three.js site i can walk through in the browser, to scale from the plan, with every room, finish and piece of furniture matched to the photos. the bar is the photos themselves. split the house into pieces you can judge separately, and give each one a builder and a separate critic with fresh context. the critic compares a screenshot of our room with the matching photo, picks the better one, names the biggest gap, and sends it back. keep looping until ours wins or i stop you, and tell me anything you couldn't match.
```

**Pathwise Academy's rewrite of that prompt** (by Alan Brown, credits the @everestchris6 post) — [Pathwise Academy](https://pathwiseacademy.co/prompts/floor-plan-to-walkable-3d-house)

```text
Here is a floor plan and some photos of one house: ___ (attach them). Build it as a Three.js website I can walk through in the browser.
Rules:
1. Build everything to scale from the floor plan. If a dimension is missing, ask me instead of guessing, one question at a time.
2. Match each room's layout, finishes and furniture to the photos. Where you have no photo, keep the room plain and say so.
3. Split the house into rooms. For each room, act as two roles: a builder who makes it, and a critic who compares a screenshot of the room with the matching photo, names the biggest difference, and sends it back. Repeat up to 3 times per room.
4. Add simple walk controls (WASD or arrow keys plus mouse look) and a small map showing where I am.
5. At the end, list what you could not match and why.
Keep it as one HTML file I can open locally, and tell me how to run it.
```

**Swayam AI Labs, prompts 1 to 5 of 7** (prompts 6 and 7 are style buttons and a sales DM) — [Swayam AI Labs](https://swayamapp.com/guides/floor-plan-to-3d-model-ai)

```text
1. Here is a floor plan of an apartment. Read it carefully and list every room with its size in square feet and meters, where each door and window is, and which rooms connect. Note the total area, the ceiling height if shown and anything unclear. Then draw a simple top-down map of the plan in text so I can check it. Wait for my OK before you build anything.

2. Now build this apartment as a 3D model in one HTML file. Use three.js loaded from a CDN link and draw everything with code, no image files. Use the exact room sizes from the plan, walls 9 feet high, gaps for every door and window. Show it like a dollhouse from above with the roof cut away. Let me rotate and zoom with the mouse.

3. Furnish every room in a warm Scandinavian style: a sofa and coffee table in the living room, a dining table for 6, a full kitchen along the wall, beds and wardrobes in each bedroom, plants and lamps. Build all furniture from simple shapes in code with real sizes. Keep at least 3 feet of walking space between pieces and never block a door or window.

4. Make it look real: light oak floors, soft white walls, light green kitchen cabinets, linen curtains. Add warm daylight coming through every window with soft shadows, plus warm lamps in the evening. Add small details like books, a vase, a rug and a bowl of fruit on the table. Show it from above first, then from inside the living room. Keep it smooth at 60 fps on a normal laptop.

5. Add a Walk button that drops the camera inside at eye level. Let me move with the arrow keys and look around with the mouse, with walls I can't walk through. Add a Tour button that flies the camera slowly through every room in 30 seconds, from the front door to the living room, kitchen and bedrooms, with the room name shown at the bottom.
```

**fal.ai guide (John Ozuysal, updated 2026-11-19), the three core build prompts** (steps 4 to 7 add furniture, a time-of-day slider, a guided tour and a client wrapper) — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)

```text
Step 2: You're working with me to turn the attached 2D floor plan into a 3D sales tour for a home builder. Before any code, read the drawing closely and give me a room schedule as a table with the room name, its width and length in feet, the walls that hold doors or windows, and the rooms it connects to. Tell me where the front door is and the ceiling height you plan to model (9 feet unless the plan says otherwise). Flag any label you can't read and any dimension that doesn't agree with the rooms around it, and ask me about those first. Then propose a build plan with a finish palette per room and the order a buyer should see the rooms in, starting at the entry. Hold off on code until I approve the plan.

Step 3: The plan is approved. Build the home in a single HTML file that loads Three.js from a CDN and keeps everything else inline, at a scale of 1 unit to 1 foot and the ceiling height from the schedule. Place each wall and opening where the room schedule puts it, and give the floors and walls simple realistic materials. Leave the rooms empty for now. I want two ways to explore it: a first-person walk (WASD to move and the mouse to look, with collision so I can't pass through walls) and an overhead dollhouse view that hides the roof and lets me orbit the house. A single button in the top corner should switch between them, and the walk should start at the front door.

Step 7 (last sentences): Finally, compare the build with the floor plan room by room and report any size or opening that's off. Correct those before you hand over the final file.
```

- From the same guide's furniture prompt: "Size the furniture to real dimensions so nothing clips into a wall or blocks a doorway. Generate the textures in code so the file needs no image assets". From the lighting prompt: "use the north arrow on the plan to orient the house (or assuming the front faces south if there isn't one) ... limit the number of shadow-casting lights and lower shadow quality on phones." — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)

**Michael Saif's planner prompt** (The Rundown community, posted Oct 30; he says "I got the prompt by asking Claude the best way to build it"; build "took less than an hour") — [The Rundown community](https://app.therundown.ai/community/posts/686a461b-668c-4149-ab0f-1883bf17e0a8)

```text
- Output is an accurate 3D render, not a photo. Dimensions from the floor plan must never change.
- Single artifact page. Three.js for 3D, pdf.js to render PDF pages to images.
- Upload a PDF. Render each page. Send the page image to Claude asking for strict JSON:
 rooms (name, outline polygon in metres, wall lengths), doors and windows (which wall, distance from corner, width, height, sill height), internal vs external walls, north direction if shown.
- Work out scale from the dimension labels on the plan. If there are none, ask me for one known measurement.
- Let me rename rooms, correct dimensions, add/move/delete doors and windows, set ceiling height (default 2.4 m), and confirm each room.
- A room can't be designed until confirmed. Show walls labelled North/South/East/West.
- Build the room in 3D from the confirmed geometry: walls, floor, ceiling, door and window openings.
- Views: orbit, top-down, and eye-level "stand in the room" (1.6 m). Toggle to show dimensions on walls.
- If a request conflicts with the plan (window on an internal wall, furniture that won't fit, blocking a door), warn me and ask. Never alter room dimensions.
```
(Three bullets about the text-to-design-spec box and procedural materials are omitted here; they are on the source page.)

**@akokoi1's prompt** (Chinese, 259 characters; taken from the creator's reply under the post as reproduced by a prompt library that says it copies prompts verbatim) — [jasonzhu.ai](https://jasonzhu.ai/en/prompts/claude-opus-5-5/2104520072014508316)

```text
根据这张户型图，写一个单文件 HTML 装修设计工具：
1、2D 平面：按图上的尺寸标注（mm）还原墙体、门窗和房间，承重墙和普通墙分开画，四周标注尺寸，并自动算出房间面积。
2、家具：放好一套默认布置，家具按真实尺寸绘制，可以拖动、旋转、改尺寸，靠近墙面自动吸附。
4、交互：测量工具、拆改非承重墙、更换地面材料、撤销/重做、保存到本地、导出图片。
4、3D：用 three.js 生成同一套方案的 3D 场景，支持鸟瞰和第一人称漫游。
5、切换：2D/3D 在同一页面切换，要有流畅的过渡动画，两边数据实时同步。
```
(Numbering "1, 2, 4, 4, 5" is as published. In short: rebuild walls, doors, windows and rooms from the mm dimensions on the plan; real-size draggable furniture that snaps to walls; measure, demolish non-load-bearing walls, undo/redo; a three.js scene of the same data with bird's-eye and first-person modes; animated 2D/3D switch with both views in sync.)

**"BluePrint3D" prompt from the Kimi K3 vs Fable 5 build-off** (Ramanpal Singh, 2026-07-20). Key lines — [Promptslove](https://promptslove.com/blog/kimi-k3-vs-claude-fable-5/)

```text
DELIVER self-contained blueprint3d.html. Three.js r128 + GSAP + Google Fonts via CDN allowed.
 - WALLS: extruded from wall segments, with door GAPS and window openings cut in
 - View presets: Top-down (true floor-plan view), Dollhouse (angled), and a per-room
 "walkthrough" framing when a room is selected
 - Toggle: walls full-height vs cutaway/short (so top-down reads like a plan)
DATA STRUCTURE: define rooms as data (name, floor polygon points, height, floor_type,
 windows, area, description, furniture[]) and BUILD the 3D from that data — so hover/
 click can map a mesh back to its room record for the detail panel.
VERIFY: full home renders in 3D with distinct rooms + furniture; orbit/zoom/pan work; ...
Output the complete file, no truncation.
```

**ChatPRD "How I AI" workflow (Felix Rieseberg), four prompts.** The first and third — [ChatPRD](https://www.chatprd.ai/how-i-ai/workflows/how-to-create-an-interactive-3d-house-model-from-a-floor-plan-using-ai)

```text
This folder contains a floor plan plus permits and disclosures for the same house. Find a reliable measurement in the documents, identify where it appears on the floor plan, calculate the scale, and create a new labeled floor plan with dimensions. List the source document and measurement you used.

Convert the verified 2D planner into an interactive 3D walkthrough. Extrude the walls from the existing geometry, preserve every door and opening, keep furniture movable, and add both an overhead view and a first-person navigation mode.
```

**WareTrack tutorial (not a floor plan, but a published five-prompt pattern).** Pattern: "Context: tell the model what you are building. Goal: say exactly what you want right now. Constraints: name the tools and the rules. Output: describe the files you expect. Verify: ask the model to check its own work." Prompt 1 is data only ("First, design only the data layer. No UI yet."); prompt 2 builds the scene "positioned from the data" with "Do not change the data files."; prompt 5 ends "Fix what you find, then run the build and the type check, and show me the results. Do not add new features." Recovery advice: "Paste the exact error message. Say what you expected to happen. Change one thing at a time. Ask for the cause, then the fix. Commit after every working step." — [YouTube](https://www.youtube.com/watch?v=QtvvVMICqqE)

### Inferences
- Every prompt that reports a good first result contains a stop: "wait for my answer", "Wait for my OK before you build anything", "Hold off on code until I approve the plan", "A room can't be designed until confirmed". The viral one-paragraph prompt has no stop and relies on a critic loop instead.
- Two different critic designs are in circulation: compare a screenshot with a photo of the real house (@everestchris6, Pathwise), and compare the build with the approved room schedule (fal step 7). Only the second checks dimensions.

### Gaps
- The Mother Using AI prompt is paywalled.
- The Tripo3D "Scroll-driven 3D architectural floor-plan walkthrough" prompt page returned HTTP 403. A search snippet describes it as "tested in a fresh Claude Code session, where the floor plan and the walkable building are the same model", which matches Samnang Aing's starter prompt, but that is second-hand and unverified.
- Higgsfield, @rubendominguez and @aayush4soni published no prompt.

## 3. What stack did the generated code use?

### Takeaway
Vanilla three.js is the default: either one HTML file loading three.js from a CDN (chat-artifact guides) or plain ES-module files with no build step (Casa Serra/Larga). React Three Fiber, Blender and image/video models appear only in adjacent demos.

### Cited Findings
- Casa Larga: "Plain files, no build step." "three.js 0.170, GSAP 3.12.5 and Lenis 1.1.14 load from jsDelivr. The twelve texture maps in `assets/textures/` are CC0 scans from Poly Haven". Needs a local server (`python3 -m http.server 8231`) "because browsers block modules and textures from a double-clicked file." — [casa-larga README](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/README.md)
- Casa Larga is seven modules: `plan.js` (numbers), `solid.js` (box solid modeller), `house.js` (model), `materials.js`, `sheet.js` (annotations), `rig.js` (camera path), `main.js` (renderer, light, scroll) — [casa-larga repo](https://github.com/Sam1983Aing/casa-larga)
- three.js is loaded by import map; GSAP, ScrollTrigger and Lenis by script tags; fonts IBM Plex Mono and Instrument Serif from Google Fonts — [index.html](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/index.html)
- Renderer settings in the generated code: `ACESFilmicToneMapping`, `localClippingEnabled = true`, `PCFSoftShadowMap` with `shadowMap.autoUpdate = false`, pixel ratio capped at 2, `RoomEnvironment` through `PMREMGenerator` at `environmentIntensity = 0.3` — [main.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/main.js)
- Casa Serra ships a Poly Haven HDR sky (`qwantani_late_afternoon_puresky_1k.hdr`) and 13 PBR texture sets in 1k and full sizes, each as `diff`/`nor`/`arm` maps — [casa-serra repo tree](https://github.com/Sam1983Aing/casa-serra)
- fal.ai guide: "one Three.js HTML file", "loads Three.js from a CDN and keeps everything else inline", textures generated in code, music through the Web Audio API; opens in the chat's artifact preview — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)
- Swayam: "one HTML file", "three.js loaded from a CDN link and draw everything with code, no image files" — [Swayam AI Labs](https://swayamapp.com/guides/floor-plan-to-3d-model-ai)
- Saif: "Single artifact page. Three.js for 3D, pdf.js to render PDF pages to images." — [The Rundown community](https://app.therundown.ai/community/posts/686a461b-668c-4149-ab0f-1883bf17e0a8)
- @aayush4soni: three.js, "No Blender, no game engine", "~37k lines of JavaScript, 185 unit tests, 56 browser tests" — [X post](https://x.com/aayush4soni/status/2104181266459644283)
- BluePrint3D test prompt pinned "Three.js r128 + GSAP" in one self-contained file — [Promptslove](https://promptslove.com/blog/kimi-k3-vs-claude-fable-5/)
- WareTrack: React, React Three Fiber, drei, Zustand, TypeScript — [YouTube](https://www.youtube.com/watch?v=QtvvVMICqqE)
- Blender routes: Higgsfield (Blender plus ray tracing, video out) — [X post](https://x.com/higgsfield_ai/status/2095628352254284042); AI Parabellum (Claude writes one Python script, runs `blender -b -P build_house.py`, saves `.blend` and `.glb`) — [AI Parabellum](https://aiparabellum.com/claude-blender-floor-plan-to-3d-model-tested/); Sidharth Satapathy, 2026-06-08 (Blender MCP with `execute_blender_code` and `get_viewport_screenshot`, about two days) — [sidharthsatapathy.com](https://www.sidharthsatapathy.com/blog/claude-blender-mcp-floor-plan-to-3d-house/)
- Hybrid: walkthrough-3d builds and light-bakes in Blender (Cycles lightmaps, OpenImageDenoise), ships Draco glTF and KTX2 textures to a three.js viewer; payload "14.5 MB against a 30 MB budget" — [walkthrough-3d README](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/README.md)
- Gaussian splats: Floorplan2Walkthru tried per-room panoramas restyled with Nano Banana 2 then turned into splats with World Labs Marble; "Splats have difficulty handling entryways and secluded objects" and the image model "doesn't strictly preserve geometry" — [Floorplan2Walkthru README](https://github.com/AliceGITAlaskaTOP/Floorplan2Walkthru/blob/HEAD/README.md)
- Image/video models: fal.ai uses Nano Banana 2.1 Edit for a photoreal still per room and FLUX 3 Max to walk between stills; it warns "the model sometimes moves a window or adds a doorway" and "the spaces between them, like the hallway here, are filled in by the model, so the walkthrough is a sales visual and not a record of the plan." — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)

### Inferences
- "Single HTML file" comes from guides written for the chat artifact preview. The two projects built in Claude Code over days (Casa Serra, @aayush4soni's house) are multi-file projects, and the one with a recorded test suite is the largest.
- No demo found used Babylon.js.

### Gaps
- The stack of the @everestchris6 and @rubendominguez builds beyond "three.js" is not published.
- No 2026 Reddit thread (r/ClaudeAI, r/threejs, r/webdev) on this was found; two searches returned none. This is a search limit, not proof none exist.

## 4. How did they give the model the plan, and was there an intermediate structured-data step?

### Takeaway
The input is almost always an image or PDF of the plan, sometimes with photos. The builds that report dimensional accuracy all insert a structured step between image and 3D: a room schedule table, strict JSON, a traced `plan.json`, or a verified 2D plan. Scale is pinned by one known measurement or the written overall dimensions.

### Cited Findings
- fal.ai: attach the PNG, get "a room schedule as a table" and approve it. "I treat the room schedule as the spec for everything after it". "this is the cheapest moment to settle Claude's questions and fix any size that looks wrong, and a one-line reply such as 'the dining room is 12 by 11, not 11 by 12' is enough." Scale fixed at "1 unit to 1 foot". PDF plans also work. — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)
- Swayam: upload a photo or screenshot; prompt 1 produces sizes, doors, windows, connections and "a simple top-down map of the plan in text so I can check it". — [Swayam AI Labs](https://swayamapp.com/guides/floor-plan-to-3d-model-ai)
- Saif: page image to "strict JSON: rooms (name, outline polygon in metres, wall lengths), doors and windows (which wall, distance from corner, width, height, sill height), internal vs external walls, north direction if shown", then a human confirms each room. — [The Rundown community](https://app.therundown.ai/community/posts/686a461b-668c-4149-ab0f-1883bf17e0a8)
- ChatPRD/Rieseberg: a "dimensionless realtor floor plan" plus permits; Claude finds one known measurement (for example garage dimensions in a permit), computes scale, returns a labeled 2D plan. "Verify the scaled 2D outline before asking for 3D. Geometry errors are easier to spot and fix in a flat plan." — [ChatPRD](https://www.chatprd.ai/how-i-ai/workflows/how-to-create-an-interactive-3d-house-model-from-a-floor-plan-using-ai)
- walkthrough-3d: "Walls, doors, windows, rooms, stair and verandah in `data/plan.json`, in metres. Scale from the written 32'3" x 35'3". `docs/overlay.png` shows the trace on the drawing: 95.9% of the traced wall outline lies within 3 px of the plan's lines." `data/plan.json` holds "walls, openings, rooms, stairs, furniture boxes, lights, jump points". Its trace editor sets scale by "tap two points on a known length, then type it" and snaps to OpenCV-detected lines and a 5 cm grid. — [walkthrough-3d README](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/README.md)
- Sidharth Satapathy: the plan was a pixel-scaled SVG with north pointing down and dimensions in feet; "the first move wasn't modelling — it was a conversion function" (`PX_PER_FT = 16.5`, feet to metres), after which "every wall is just a segment in pixel space; door and window openings are gaps left in the list". — [sidharthsatapathy.com](https://www.sidharthsatapathy.com/blog/claude-blender-mcp-floor-plan-to-3d-house/)
- Mother Using AI: image with outside dimensions and scale bar only; interior sizes withheld as a test. — [Substack](https://motherusingai.substack.com/p/floor-plan-to-3d-house-claude)
- @everestchris6 and Pathwise: plan plus photos, no explicit extraction step in the original; Pathwise adds "If a dimension is missing, ask me instead of guessing, one question at a time." — [X post](https://x.com/everestchris6/status/2110036224320884998), [Pathwise Academy](https://pathwiseacademy.co/prompts/floor-plan-to-walkable-3d-house)
- @aayush4soni: a 5-page PDF plus one exterior reference image. — [X post](https://x.com/aayush4soni/status/2104181266459644283)
- Floorplan2Walkthru: an SVG in CubiCasa5K format, parsed directly. "Half-walls and railings are parsed as windows." — [Floorplan2Walkthru README](https://github.com/AliceGITAlaskaTOP/Floorplan2Walkthru/blob/HEAD/README.md)
- Casa Larga: no input plan. The generated code keeps the plan as data in one file: metres throughout; "x runs east, n runs north from the inside face of the front wall. In three.js that is (x, y up, z = -n)"; rooms as rectangles "to the centre lines of their walls so that together they tile the plan", each with a separate `clear` size; doors as hinge point plus open and closed angles; constants `CUT_PLAN = 1.2`, `CUT_OPEN = 5.4`, `EYE = 1.6`; sun elevation 17 degrees. — [plan.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/plan.js)
- HN, user roel_v (Codex, Blender): input was phone video plus "a few reference measurements"; "some of the furniture ... is from IKEA. If you recognize those, look on the IKEA website and you can use the dimensions for reference". — [HN comment](https://news.ycombinator.com/item?id=50748474), [HN comment](https://news.ycombinator.com/item?id=50750134)
- HN, user rpastuszak: "Opus is quite decent at reconstructing plans from a screenshots and then cleaning them up". — [HN comment](https://news.ycombinator.com/item?id=50752748)

### Inferences
- A reusable pipeline emerges from the sources: (1) image to structured plan data in one unit with one stated axis convention; (2) pin scale from a written dimension; (3) render a flat 2D check, ideally overlaid on the source image, and get sign-off; (4) build the empty shell from the data only; (5) furniture last, as data in the same file.
- Storing rooms to wall centre lines (so they tile) while also storing clear sizes, as Casa Larga does, is the same distinction ArchLang makes (`area_m2` to centre lines, `net_area_m2` clear). Mixing the two conventions is a likely source of the "rooms a wall-thickness too big or small" class of error.

### Gaps
- No source measured how often image-to-structured-data extraction itself is wrong, beyond single anecdotes.
- How @everestchris6's build handled scale ("to scale from the plan") is not documented anywhere I could read.

## 5. Which honest reviews or replications tested the claims, and what went wrong?

### Takeaway
Measured tests are few. With written dimensions or a scale bar, results were close (10 of 12 room sides within 1.5 inches in one test; an exact match in a Blender test); without a scale, about plus or minus 15%. The recurring failures are furniture (outside the room, through walls, blocking doors), openings (missing, on the wrong face, invented), the camera (stuck outside walls, behind doors), and lighting (sun flooding a roofless model, blown-out fixtures, white voids outside windows).

### Cited Findings

**Scale and dimensional accuracy**
- "10 of its 12 room sides were within an inch and a half of the real drawing, it missed two, and it found a mistake on the drawing itself." Built in 34 minutes from outside dimensions and a scale bar only. — [Substack](https://motherusingai.substack.com/p/floor-plan-to-3d-house-claude)
- No-scale plan: "Claude estimated sizes from the drawn furniture (a 6-seat dining table is about 6 ft long), flagged them as ±15%, and listed 8 open questions before building." — [Swayam AI Labs](https://swayamapp.com/guides/floor-plan-to-3d-model-ai)
- RoomSketcher (published 2026-05-13, updated 2026-07-30; a floor-plan software vendor), Claude turning its own 2D bedroom plan into 3D: "The proportions no longer matched the original 2D layout. The room felt squeezed together, furniture started overlapping, and the spacing between objects changed noticeably compared to the original plan. The most obvious issue was the desk chair, which ended up placed completely outside the room." — [RoomSketcher](https://www.roomsketcher.com/blog/can-claude-create-floor-plans/)
- Same test, sketch to digital plan: "Furniture proportions were completely off, a staircase was suddenly added in the middle of the layout, and several rooms had no doors at all. In one of the bedrooms, the bed stretched across two separate rooms." Iterative edit: asked to move a desk along a wall, Claude "moved the desk to a completely different wall". — [RoomSketcher](https://www.roomsketcher.com/blog/can-claude-create-floor-plans/)
- AI Parabellum Blender test with three dimensioned sheets: "Everything we measured matched. The footprint, floor height, wall height, ridge, roof pitch and overhangs are exact, and all 11 exterior openings sit at the right spot with the right width and sill." Undimensioned interior doors: "I took them from room sizes and by scaling the plan, so they could be off by about 2″." First build took 6 minutes 26 seconds. — [AI Parabellum](https://aiparabellum.com/claude-blender-floor-plan-to-3d-model-tested/)
- walkthrough-3d: "Scale error | under 0.5%, about 11 mm per wall face | 1 px of tracing". — [human-check.md](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/docs/human-check.md)
- @aayush4soni: printed size disagreed with the drawn wall in 15 places, flagged. — [X post](https://x.com/aayush4soni/status/2104181266459644283)
- HN roel_v on a video-derived model: "within a few cm, I'm fine relying on them for buying furniture ... For anything that's a tight fit, I'd double check." — [HN comment](https://news.ycombinator.com/item?id=50759950)
- fal.ai: "The 3D model is as accurate as the dimensions Claude Fable 5.2 reads off the plan." — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)

**Walls, doors and windows**
- "When a wall or doorway lands in the wrong place, my fix is to point Claude to that row of the schedule with a request to rebuild only that room." — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)
- Unflagged guesses: "Where a door or the bath entry wasn't drawn, Claude made a call and told us. Examples: fireplace instead of bay window, pantry door off the back hall." — [Swayam AI Labs](https://swayamapp.com/guides/floor-plan-to-3d-model-ai)
- Claude caught "a wall a few inches proud, a door on the wrong face" by comparing a top-down render with the plan. "Left alone, an agent will confidently straighten things and move a door to where it thinks it goes." Instruction that mattered most: "the plan is the source of truth — flag conflicts, don't silently 'improve' them." Also "room labels that disagreed with the rectangles actually drawn". — [sidharthsatapathy.com](https://www.sidharthsatapathy.com/blog/claude-blender-mcp-floor-plan-to-3d-house/)
- AI Parabellum self-found bugs: "No window or door openings showed up" (boolean cuts failed on flipped box faces; fixed and "logged all 17 cuts"); "The top view hid every interior doorway" (fixed by making "a true plan view, cut 4 feet above the floor"). — [AI Parabellum](https://aiparabellum.com/claude-blender-floor-plan-to-3d-model-tested/)
- Floorplan2Walkthru known issues: "Wall generation over-extrusion"; "Bird's-eye view sometimes shows assets with the wrong rotation"; hardcoded heights (ceiling 2.2 m, doors 2 m, windows 1 m tall at 0.8 m). — [Floorplan2Walkthru README](https://github.com/AliceGITAlaskaTOP/Floorplan2Walkthru/blob/HEAD/README.md)
- walkthrough-3d critic log: "black cubes at the top corners of door frames" (two overlapping pieces); "bedroom door leaf seems to float" (leaves now start 4 mm above the floor); a toilet door that showed no leaf; "The plan note reads '16c' but 18 risers are drawn". — [critic-log.md](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/docs/critic-log.md), [human-check.md](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/docs/human-check.md)
- ArchLang's own 3D preview, per an HN commenter: "3d render seems borked, windows/doors show as flat void floating in space." — [HN comment](https://news.ycombinator.com/item?id=50747091)

**Furniture**
- "This step usually takes me a follow-up reply or two, as furniture scale and finishes tend to need a second pass." — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)
- "Without visual feedback, Claude sometimes clips furniture through walls or misjudges scale." Proposed fix: let the agent call the bird's-eye renderer "so the agent could see what it just placed and iterate", plus placement presets. — [Floorplan2Walkthru README](https://github.com/AliceGITAlaskaTOP/Floorplan2Walkthru/blob/HEAD/README.md)
- "Empty rooms are easy to fill badly — sofas through walls, a table you can't walk around. The trick was handing Claude the constraints a real designer carries: ~3 ft walkways, ~2.5 ft to pull out a chair, keep door swings clear." — [sidharthsatapathy.com](https://www.sidharthsatapathy.com/blog/claude-blender-mcp-floor-plan-to-3d-house/)
- walkthrough-3d critic round 1 (2 of 10 rooms passed): "desk chair jammed against the bed foot"; "headboard ran into the west window"; "plant and pouf in the walking route"; "wall shelf juts into a 1.5 m wide room"; "armchair and lamp in front of the south window". — [critic-log.md](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/docs/critic-log.md)
- The same project's placement rules for moving furniture refuse a spot that is "outside its room, inside a wall, in a doorway or a door's swing, on top of another piece, in front of a window (for solid pieces), or anywhere that leaves less than 0.68 m to walk". A path check confirms "Every room is reachable on foot with at least 0.68 m clear width". — [walkthrough-3d README](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/README.md)
- ArchLang's validator caught, in a 2026-11-15 Claude Code run: "the swing needs 800 mm of clear radius but 'bathtub' is 775 mm from the hinge (25 mm short)." The reviewer's comment: "A 25 mm clash is invisible on a picture and real in a bathroom." (MeltFlex sells a 3D product and discloses it.) — [MeltFlex AI](https://www.meltflexai.com/blog/claude-floor-plan-skill)

**Camera and collision**
- Blind build-off, 2026-07-20, same prompt and plan image: "One model's walkthrough camera stayed stuck outside the walls. I could not step into a room." The working one was Kimi K3; the article implies the stuck one was Claude Fable 5 (run at medium effort). Single pass, no iteration. — [Promptslove](https://promptslove.com/blog/kimi-k3-vs-claude-fable-5/)
- walkthrough-3d critic log: "camera half behind the door"; "camera never shows wardrobe, door or north window"; "the basin alcove is not in the picture". — [critic-log.md](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/docs/critic-log.md)
- fal.ai's capture step: put the camera "in a doorway or corner at eye height, framing the room's main furniture and a window" and "Skip any room where the camera only sees a blank wall". — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)
- Casa Larga's generated rig handles near-plane clipping explicitly: "keep the depth buffer tight: from far above, everything sits in a thin slab", with `near = Math.max(0.08, (o.y - 7) * 0.6)`; walk FOV is 50, 58 or 76 degrees by aspect ratio, "wide enough to feel the room, never fisheye". — [rig.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/rig.js)

**Lighting and performance**
- "A roof-less dollhouse lets the sun flood every room. The fix is a ceiling that you can only see from inside, so it blocks the sun and the light enters only through the windows, with real shadows." — [Swayam AI Labs](https://swayamapp.com/guides/floor-plan-to-3d-model-ai)
- "A furnished flat is hundreds of boxes. Merging them into about 40 draw calls and rendering shadows once keeps it smooth on an ordinary laptop." — [Swayam AI Labs](https://swayamapp.com/guides/floor-plan-to-3d-model-ai)
- @aayush4soni: "It even tracked down a bug of its own: a room's lighting changed depending on which room you walked in from." — [X post](https://x.com/aayush4soni/status/2104181266459644283)
- Tutelia: "changing the number of active lights recompiles every material, and that once froze the walk for about two seconds halfway up a staircase"; fix is a fixed pool of lights dimmed to intensity 0. — [three.js forum](https://discourse.threejs.org/t/tutelia-from-a-2d-floor-plan-to-a-3d-house-you-can-walk-through-in-the-browser/95545)
- walkthrough-3d critic log: "outside view is a white void"; "windows show a grey void"; "everything is the same beige"; "backlit panel overexposed, reads as a second window"; "bright strip floating across the window glass". — [critic-log.md](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/docs/critic-log.md)
- AI Parabellum: "The fixtures came out pure white in the plan view, because the sun reflected straight into the overhead camera, so it tilted the sun for that view only." — [AI Parabellum](https://aiparabellum.com/claude-blender-floor-plan-to-3d-model-tested/)
- Casa Larga's lighting recipe: one warm directional sun (intensity 11, 4096 shadow map, `bias = -0.0002`, `normalBias = 0.015`), a hemisphere light at 0.72, and "light bounced off the sunlit floor and the oak wall, faked with small lamps" (three point lights); shadows re-rendered only when a room's reveal changes. — [main.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/main.js)
- "Three.js with postprocessing has a ceiling and looks like a video game at best." — [Floorplan2Walkthru README](https://github.com/AliceGITAlaskaTOP/Floorplan2Walkthru/blob/HEAD/README.md)

**Iterations and time, as reported**
- Casa Serra: "about 70 prompts over two weeks and four full versions". One-prompt run: three proposed layouts, one line of reply, "About an hour later" a first checkpoint that "stops inside the front door". — [casa-serra README](https://github.com/Sam1983Aing/casa-serra/blob/HEAD/README.md), [casa-larga README](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/README.md)
- Mother Using AI: 34 minutes, one prompt — [Substack](https://motherusingai.substack.com/p/floor-plan-to-3d-house-claude). @akokoi1: one hour — [X post](https://x.com/akokoi1/status/2104520072014508316). Saif: under an hour in four stages — [The Rundown community](https://app.therundown.ai/community/posts/686a461b-668c-4149-ab0f-1883bf17e0a8). @aayush4soni: about two days with sub-agents — [X post](https://x.com/aayush4soni/status/2104181266459644283). Satapathy: about two days — [sidharthsatapathy.com](https://www.sidharthsatapathy.com/blog/claude-blender-mcp-floor-plan-to-3d-house/).
- walkthrough-3d: "Critic rounds 1-6. Fresh reviewers, one per room, until all ten rooms said yes, then a whole-home pass". Each reviewer "gets only the renders of one room, the plan crop for that room and the owner's exterior render", answers yes or no, and lists "at most five ranked problems with numeric fixes". "Every claim was checked against `data/plan.json` before acting". — [critic-log.md](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/docs/critic-log.md), [walkthrough-3d README](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/README.md)
- Limits stated by guide authors: "It's a creator's demo, not a builder's product yet." — [Pathwise Academy](https://pathwiseacademy.co/prompts/floor-plan-to-walkable-3d-house); "The finished file is a sales visual for buyers and doesn't replace stamped construction drawings or a BIM file." — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)

### Inferences
- Accuracy tracks input quality, not model hype: dimensioned sheets gave exact or near-exact shells; a plan with only a scale bar gave about 83% of sides within 1.5 inches; a plan with no scale gave about plus or minus 15%; a free-form 2D-to-3D conversion in chat with no data step gave a chair outside the room.
- Furniture is the weakest stage in every source that discusses it. The fixes that worked are all mechanical: real dimensions, stated clearances (about 0.9 m walkways; 0.68 m minimum in one project), a containment and collision check in code, and a top-down screenshot the agent looks at.
- A critic that only sees screenshots tends to raise style issues. walkthrough-3d's rule that each critic claim is checked against `plan.json` before acting is the guard against a critic talking the builder out of the plan.
- The RoomSketcher test predates Opus 5.5 and does not state the model version in the text I extracted; it is from a competitor. It shows the failure mode, not the current failure rate.

### Gaps
- No independent replication of the @everestchris6 prompt with measured results was found other than the paywalled Substack test, whose prompt may differ from his.
- No source reported walls failing to meet at corners in a three.js build specifically; the nearest are "wall a few inches proud" (Blender) and "over-extrusion" (Floorplan2Walkthru). Casa Larga avoids the issue by building all walls as one watertight solid.
- AI Parabellum's publication date was not captured.

## 6. What is ArchLang?

### Takeaway
ArchLang is an MIT-licensed text DSL and compiler for floor plans, aimed at AI agents: `.arch` source compiles deterministically to SVG, DXF and PDF (also PNG, ASCII text and Plan JSON), with a linter whose errors carry machine-applicable fixes. It has a machine-readable output (`arch describe --json`, Plan JSON) and a separate `archlang-3d` package that extrudes the plan to a GLB preview, so it can serve as the source for 3D, with the limits that heights are assumed and HN users found the 3D openings rough.

### Cited Findings
- Show HN "ArchLang – floor plans as code, compiled to SVG/DXF/PDF", by chanmeng, 2026-11-30, 273 points; linked to https://playground.archlang.uk/ — [HN](https://news.ycombinator.com/item?id=50706368), [HN API record](https://hn.algolia.com/api/v1/items/50706368)
- Author's description: "You write plain-text `.arch` source describing walls, rooms, doors, windows and furniture, and it compiles — deterministically — to SVG, DXF and PDF. Same source in, byte-identical bytes out. ... it's a compiler with a linter and a geometric validator, and `compile()` never throws. Errors come back as data, each with a byte span and, where the fix is mechanical, the edit that fixes it." — [HN comment](https://news.ycombinator.com/item?id=50706380)
- Example diagnostic: `"code": "E_ATTACH_POS_RANGE"`, message `Door "d1" attachment position 30000 mm is outside the wall run (0…18000)`, with a machine-applicable fix edit. `arch fix` applies these. — [HN comment](https://news.ycombinator.com/item?id=50706380)
- Machine-readable output: "`arch describe --json` gives rooms, exact areas, adjacency and an access graph; `arch lint --json` gives soundness warnings like `W_ROOM_DISCONNECTED`". The hosted MCP server "returns SVG, text and Plan JSON, while DXF and PDF come from the CLI". — [HN comment](https://news.ycombinator.com/item?id=50706380)
- CLI: `arch compile` renders "to SVG/DXF/TXT/PDF/PNG, or to Plan JSON"; `arch ast` prints a span-bearing AST as JSON; `arch import` converts "an OpenPlan3D plan (JSON) to .arch source"; every command takes `--json`. — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- Playground export menu: SVG, PNG, PDF, DXF, TXT, GLB; tabs Code, Plan, 3D, Facts, Checks — [ArchLang playground](https://playground.archlang.uk/)
- Syntax rules from the one-page spec: "Units are millimetres"; "Origin is top-left; +x goes right, +y goes DOWN"; sizes are `WxH`; "Doors and windows must lie ON a wall segment"; "Everything is expand-time and pure" (`let`/`for`/`if`/functions). — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- Example that "compiles and lints clean" — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md):

```arch
plan "Room graph" {
  units mm
  grid 100
  room id=living at (0,0) size 4000x4000 uses living
  room id=hall right-of living size 1500x4000 uses hall
  room id=bedroom right-of hall size 3000x4000 uses bedroom
  walls from rooms exterior 200 partition 100 { open between living and hall }
  door on hall.bottom at center width 900 swing into hall
  door between hall and bedroom at 800 from start width 800 swing into bedroom
  window on living.left width 1500
  window on bedroom.right width 1200
  furniture bed in bedroom anchor bottom-right flush size 1500x2000
}
```

- Heights exist but draw nothing in 2D: defaults "3000 storey, 2100 door head, 900/2100 window sill/head"; `describe --json` reports heights only once a height clause is written. Areas: "`net_area_m2`; `area_m2` runs to wall centrelines". — [spec.llm.md](https://raw.githubusercontent.com/chanmeng666/archlang/HEAD/spec.llm.md)
- 3D: "A separate package, archlang-3d, extrudes the compiled plan (walls, openings, floors, stairs, furniture, outdoor surfaces and fences in flat colours), checks it against the plan, and you can download it as a GLB ... It's a preview of the plan, not a renderer: ... there are no pitched roofs or balcony railings yet, and no sections, elevations or BIM." — [HN comment](https://news.ycombinator.com/item?id=50706380)
- "every 3D element comes from the plan's elements, and every solid is closed"; "Heights are assumed where the plan does not state them, and the roof is a flat slab, hidden." Sample GLBs are 542 kB to 1,203 kB. — [archlang.uk/3d](https://archlang.uk/3d)
- Stated limits: "No BIM, no IFC, no round-trip. DXF export is one-way"; "No structural, no MEP, no code compliance"; "Clear widths and walk distances are computed on a coarse grid and are explicitly advisory"; "This is a concept/schematic tool, not a permit set." — [HN comment](https://news.ycombinator.com/item?id=50706380)
- Licence and status: "Solo maintainer, MIT-licensed, 97 GitHub stars" at posting; 322 stars, 31 forks, MIT, created 2026-06-24 on 2026-12-07. Install: `npx @chanmeng666/archlang compile plan.arch`; MCP `npx -y @chanmeng666/archlang-mcp` or hosted `https://mcp.archlang.uk/mcp`. The author also runs a commercial product on top (ArchCanvas). — [HN comment](https://news.ycombinator.com/item?id=50706380), [GitHub API](https://api.github.com/repos/chanmeng666/archlang), [ArchLang playground](https://playground.archlang.uk/)
- Independent run (2026-11-15, Claude Code 2.1.325 with Opus 5.5): a 45-line plan for an 80 m² flat in "19 turns and 1 minute 52 seconds", "$0.73 at API prices"; dimension chains summed to 10,250 mm; Codex did the same brief in 2 minutes 2 seconds for about $2.07. Reviewer's caution: "a valid plan is not a good plan" (front door straight into the living room, a 10 m by 3.6 m strip living room). — [MeltFlex AI](https://www.meltflexai.com/blog/claude-floor-plan-skill)
- The same review ran an image-model floor plan skill three times: one plan's "top dimensions add to 9.5 m, bottom to 10.8 m"; another showed "Dimensions of 21 m, 24 m and 47 m on a 9.8 m building". — [MeltFlex AI](https://www.meltflexai.com/blog/claude-floor-plan-skill)

**What HN commenters said**
- CyLith: "less useful for reconstructing an as-built ... It's odd to me that rooms are measured from the centerline of the wall, rather than edge to edge, which is what you'd measure with a tape measure". Author's reply: "rooms are defined by wall centrelines ... `dim clear` labels the clear face-to-face distance between walls ... You can't yet define a room directly from clear dimensions you measured with a tape". — [HN comment](https://news.ycombinator.com/item?id=50747519), [HN reply](https://news.ycombinator.com/item?id=50791665)
- Hasz: "3d render seems borked, windows/doors show as flat void floating in space"; wants source-to-render highlighting, MEP, multiple floors. — [HN comment](https://news.ycombinator.com/item?id=50747091)
- sheepscreek: "have LLM write it in code, then adding a 3D walkthrough becomes trivial. You've already done 95% of the work for it!" — [HN comment](https://news.ycombinator.com/item?id=50749323)
- asibahi: "I expected some sort of solver ... This is just good old drawing by text." — [HN comment](https://news.ycombinator.com/item?id=50748415)
- rpastuszak: brother built "a hyperrealistic visualisation of his new flat using three.js + Claude ... exact shape/dimensions, materials, light, raytraced rendering for screenshots. You can walk around (FPP)"; "I would lean towards keeping the plans in dsl because it's easier for me to tweak". — [HN comment](https://news.ycombinator.com/item?id=50752748)
- roel_v: phone video plus reference measurements, Codex drove Blender through a custom extension, per-room PDFs; "it's very easy to spin up multiple agents (one per room, each working on separate files)"; needed the $200 plan. — [HN comment](https://news.ycombinator.com/item?id=50748474), [HN comment](https://news.ycombinator.com/item?id=50752820)
- maxdo: "i sent to codex an ugly 20y.o. floor plan with writings i barely can read myself, as an output i had 3d model, shopping list with prices." — [HN comment](https://news.ycombinator.com/item?id=50752778)
- js8: "like half of my coworkers vibecoded their own home planning application; must be the most popular use case." — [HN comment](https://news.ycombinator.com/item?id=50748449)
- hasbot asked for imperial units and HVAC elements; speps reported a visible offset between levels 1 and 2 of the "Riverside House" sample; jstanley and mllev15 said the author's intro read as LLM-written; darccio said the code "looks generated with Codex/OpenAI models" and called it "a really cool execution". — [HN comment](https://news.ycombinator.com/item?id=50760197), [HN comment](https://news.ycombinator.com/item?id=50748973), [HN comment](https://news.ycombinator.com/item?id=50746495), [HN comment](https://news.ycombinator.com/item?id=50748153)

### Inferences
- For a floor-plan-to-walkable-page build, ArchLang is usable as the "extract to structured data first" layer: the agent writes `.arch`, the compiler lints it (doors off walls, unreachable rooms, swing clashes), the SVG is the human sign-off view, and `describe --json` or Plan JSON feeds a custom three.js builder. Its own GLB is a flat-colour preview and would need a separate materials and lighting pass.
- Two conversions must be handled when using it as a 3D source: millimetres to metres, and its y-down origin-top-left plan frame to three.js (Casa Larga's equivalent mapping is z = -n).
- The spec says imperial suffixes fold to mm (`12ft6in` = 3810) while an HN user asked for imperial support, so input in feet is accepted but output and thinking are metric.

### Gaps
- I did not read the Plan JSON schema itself or run the CLI, so the exact fields available for 3D (wall polylines with thickness, opening sill and head, furniture boxes) are inferred from the spec text, not verified.
- Version numbers conflict between sources (search results cited v1.3.x in AGENTS.md and 1.24.0 on npm); not resolved.
- The HN thread's comment count (about 70) comes from the page summary, not a count I verified.

## 7. Did anyone combine a floor plan with a scroll-driven "top-down to walkthrough" camera?

### Takeaway
Yes: Casa Serra and its one-prompt sibling Casa Larga are exactly this, and Casa Larga's readable source shows the full technique. The plan view is the real model clipped at 1.2 m and viewed through a 2-degree lens; scroll raises the clip plane, opens the lens and brings the camera down to eye height in one continuous move. No other scroll-driven example was confirmed.

### Cited Findings
- Live pages: https://sam1983aing.github.io/casa-serra/ (full walk) and https://sam1983aing.github.io/casa-larga/ (first checkpoint, "It stops inside the front door"). — [casa-serra README](https://github.com/Sam1983Aing/casa-serra/blob/HEAD/README.md), [casa-larga README](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/README.md)
- One camera for everything: "One perspective camera does the whole page. On the sheet it hangs far above the house with a lens of 2 degrees, which flattens perspective until the model reads as a drawing. Coming down, the lens opens and the distance shrinks together, so there is never a cut." — [rig.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/rig.js)
- Scroll stops as fractions of progress: sheet 0.00 to 0.06; "the lift 0.06 - 0.34 walls rise, camera tips back"; "the descent 0.34 - 0.58 roofs close, camera lands"; forecourt 0.58 to 0.64; door and hall 0.64 to 1.00. — [rig.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/rig.js)
- Camera elevation keys 90 to 33 to 0 degrees, with "tip early, so the walls are seen rising rather than only seen risen". FOV and frame size are interpolated in log space (`L(T(2))` to `L(T(4.6))` to `L(T(fovWalk))`), and distance is derived as frame / (2 tan(fov/2)). — [rig.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/rig.js)
- Clip plane track: 1.2 m, to 2.64, to 2.69, to 5.4 ("above the highest parapet: nothing is cut"), with "walls first; the roofs only close in the last stretch of the descent". Fog near/far also animate from 4000/9000 to 26/92. — [rig.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/rig.js), [plan.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/plan.js)
- Walking uses a monotone cubic through position keys: "Smooth curve through keys that never overshoots ... Used for walking so the pace never stops dead." Camera height 1.45 m rising 0.15 m for "one step up onto the landing"; the door swings open and the room's material sweep starts "as the camera reaches the threshold". — [rig.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/rig.js)
- Why the top-down view looks like an ink plan: walls and slab are one solid built by adding and subtracting axis-aligned boxes; "build() returns the surface of the resulting solid (one watertight skin, no faces hidden inside it) and its true edges ... Because the skin is watertight, anything you see through the cut is the inside of a wall, and painting insides black gives the solid black walls of an architect's plan with no extra geometry." — [solid.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/solid.js)
- "One clipping plane shared by everything. Keeps what is below `constant`." Each surface has two looks, ink and material, blended by one shader per room sweep; ink lines behind the sweep front are removed by per-room clipping planes. — [materials.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/materials.js)
- Plan annotations are 3D objects: "room names, dimension strings, door swings, floor joints, the centre line, the border and the title block. All of it lies flat on the floor and the ground of the 3D model, so it is still there when the camera comes down." Ink lines are fat lines (`LineSegments2`); "tree crowns are above the cut, so a plan shows them dashed". — [sheet.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/sheet.js), [main.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/main.js)
- Scroll wiring: a paused GSAP timeline tweens a proxy `{ s: 0 → 1 }`; `ScrollTrigger.create({ trigger: '#track', start: 'top top', end: 'bottom bottom', scrub: 0.8, animation: tl })`; Lenis at `lerp: 0.085`; a frame is drawn only when `s` changes; HTML captions fade in at set progress values. — [main.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/main.js)
- Built-in verification hooks: a `?capture` URL mode ("frame-by-frame recording: no smoothing, no intro") exposing `window.__frame(s)` to render one exact scroll position, `window.__state()` returning camera state, error count, draw calls and triangles, and `window.__errors`. — [main.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/main.js)
- Portrait handling: on a phone the sheet frame is 82 m tall instead of 60 m and the walk FOV is 76 degrees. — [rig.js](https://github.com/Sam1983Aing/casa-larga/blob/HEAD/js/rig.js)
- A related video-model version of the same idea: fal.ai's step 9 prompt, "The camera starts directly above the floor plan on white paper and holds for a beat. Then the drawn lines rise off the page and grow into full-height walls ... The camera slowly tilts down and drifts back until it frames the finished home as a roof-off cutaway at about 45 degrees". This is a 10-second FLUX 3 Max clip, not scroll-driven and not a walk. — [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude)
- ArchLang ships a non-interactive "drafting-order replay" that "draws the plan, then raises it into the 3D preview" as an MP4. — [archlang.uk/3d](https://archlang.uk/3d)
- Non-scroll tours: Swayam's "Tour button that flies the camera slowly through every room in 30 seconds"; fal's Start Tour that ends by lifting "the camera out through the open roof to the overhead dollhouse view"; walkthrough-3d's auto tour, "about 30 seconds in total" at "about 2.9 m/s", which the author calls fast and suggests 45 s. — [Swayam AI Labs](https://swayamapp.com/guides/floor-plan-to-3d-model-ai), [fal.ai](https://fal.ai/learn/tools/floor-plan-to-3d-home-with-claude), [walkthrough-3d README](https://github.com/nik132-eng/walkthrough-3d/blob/HEAD/README.md)

### Inferences
- The HUD's opening "HEIGHT 1 718 m" in Casa Larga's HTML follows from the rig: a 60 m tall frame through a 2-degree lens needs a distance of 60 / (2 tan 1°), about 1,719 m. This is why near and far planes and fog must be animated with the camera; a fixed near/far would either clip the model from that height or lose depth precision at eye height.
- The `?capture` hook plus "Record it and show me" in the starter prompt is what lets the agent review its own scroll animation as frames or video. @aayush4soni's "deterministic video capture" is the same idea. A prompt for this kind of page should ask for a deterministic scroll-position render hook up front.
- The technique assumes right-angled walls: `solid.js` is "a small solid modeller for right-angled buildings". A real plan with angled or curved walls would need a different wall builder (polygon extrusion with capped tops) for the black-poché cut to work.
- Nobody found has yet combined the two halves: a supplied real floor plan (sections 4 and 5) driving a scroll-driven plan-to-walk page (this section). Casa Serra invents its house; the plan-reading demos use WASD or a tour button.

### Gaps
- Casa Serra's own source is minified, so its later-stage solutions (multi-room walk with turns, the "light-options" and "hero-options" files, the fallback gate for weak devices) were not read.
- The Tripo3D page that may republish this prompt could not be opened (HTTP 403).
- The @Oluwaphilemon1 posts show scroll-driven three.js + GSAP ScrollTrigger sites built with Claude but contain no floor plan and no camera-path detail.
